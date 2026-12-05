

import { NextRequest, NextResponse } from "next/server";
import connectDB from "@/lib/mongodb";
import { getCurrentUser } from "@/lib/auth";
import ChatMessage from "@/models/ChatMessage";
import { checkAndConsumeChatQuota } from "@/lib/quota";

const RED_FLAG_KEYWORDS = [
  "chest pain",
  "shortness of breath",
  "difficulty breathing",
  "fainting",
  "unconscious",
  "severe bleeding",
  "stroke",
  "numbness",
  "suicidal",
  "heart attack",
  "বুকে ব্যথা",
  "শ্বাসকষ্ট",
  "অজ্ঞান",
  "রক্তপাত",
];

const MONTHS: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
  decembre: 12,
};

interface ExtractedBooking {
  patientName?: string;
  phone?: string;
  serviceName?: string;
  appointmentDate?: string;
  appointmentTime?: string;
}

function getDhakaDateString(offsetDays = 0): string {
  const base = new Date(Date.now() + offsetDays * 86400000);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(base);
}

function formatYearMonthDay(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function parseDateString(text: string): string | undefined {
  const lower = text.toLowerCase();

  if (lower.includes("tomorrow") || lower.includes("আগামীকাল")) {
    return getDhakaDateString(1);
  }
  if (lower.includes("today") || lower.includes("আজ")) {
    return getDhakaDateString(0);
  }

  const isoMatch = text.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (isoMatch?.[1]) {
    return isoMatch[1];
  }

  const todayStr = getDhakaDateString(0);
  const [curYearStr, curMonthStr, curDayStr] = todayStr.split("-");
  let year = Number(curYearStr);
  let month = Number(curMonthStr);
  const currentDay = Number(curDayStr);

  const monthDayMatch = lower.match(
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember|embre)?)\s+(\d{1,2})(?:st|nd|rd|th)?\b/i
  );
  if (monthDayMatch) {
    const m = MONTHS[monthDayMatch[1].toLowerCase()];
    const d = parseInt(monthDayMatch[2], 10);
    if (m && d >= 1 && d <= 31) {
      if (m < month || (m === month && d < currentDay)) year += 1;
      return formatYearMonthDay(year, m, d);
    }
  }

  const dayMonthMatch = lower.match(
    /\b(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember|embre)?)\b/i
  );
  if (dayMonthMatch) {
    const d = parseInt(dayMonthMatch[1], 10);
    const m = MONTHS[dayMonthMatch[2].toLowerCase()];
    if (m && d >= 1 && d <= 31) {
      if (m < month || (m === month && d < currentDay)) year += 1;
      return formatYearMonthDay(year, m, d);
    }
  }

  const dayOnlyMatch =
    lower.match(/\bdate\s*[:=]?\s*(\d{1,2})\b/) ||
    text.match(/\b(\d{1,2})\s*(?:tarikh|তারিখ)\b/i);

  if (dayOnlyMatch) {
    const d = parseInt(dayOnlyMatch[1], 10);
    if (d >= 1 && d <= 31) {
      if (d < currentDay) {
        month += 1;
        if (month > 12) {
          month = 1;
          year += 1;
        }
      }
      return formatYearMonthDay(year, month, d);
    }
  }

  return undefined;
}

function parseTimeString(text: string): string | undefined {
  const amPmMatch = text.match(/\b(\d{1,2})(?::(\d{2}))?\s*(AM|PM|am|pm)\b/);
  if (amPmMatch) {
    let hour = parseInt(amPmMatch[1], 10);
    const minute = amPmMatch[2] || "00";
    const period = amPmMatch[3].toUpperCase();
    if (period === "PM" && hour < 12) hour += 12;
    if (period === "AM" && hour === 12) hour = 0;
    return `${String(hour).padStart(2, "0")}:${minute}`;
  }

  const banglaTimeMatch = text.match(
    /(সকাল|দুপুর|বিকাল|বিকেল|সন্ধ্যা|রাত)\s*(\d{1,2})(?::(\d{2}))?/
  );
  if (banglaTimeMatch) {
    const part = banglaTimeMatch[1];
    let hour = parseInt(banglaTimeMatch[2], 10);
    const minute = banglaTimeMatch[3] || "00";
    if (
      (part === "বিকাল" || part === "বিকেল" || part === "সন্ধ্যা") &&
      hour < 12
    ) {
      hour += 12;
    } else if (part === "রাত" && hour >= 1 && hour < 6) {
      hour += 12;
    } else if (part === "রাত" && hour === 12) {
      hour = 0;
    }
    return `${String(hour).padStart(2, "0")}:${minute}`;
  }

  const twentyFourMatch = text.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
  if (twentyFourMatch) {
    return `${twentyFourMatch[1].padStart(2, "0")}:${twentyFourMatch[2]}`;
  }

  return undefined;
}

function detectUrgency(text: string): "normal" | "urgent_red_flag" {
  const lower = text.toLowerCase();
  const hit = RED_FLAG_KEYWORDS.some((kw) => lower.includes(kw.toLowerCase()));
  return hit ? "urgent_red_flag" : "normal";
}

function detectIntent(
  combinedText: string,
  latestText: string,
  urgency: "normal" | "urgent_red_flag"
): string {
  if (urgency === "urgent_red_flag") return "urgent_triage";

  const lowerLatest = latestText.toLowerCase();
  const lowerAll = combinedText.toLowerCase();

  if (
    lowerLatest.includes("book") ||
    lowerLatest.includes("appointment") ||
    lowerLatest.includes("schedule") ||
    lowerLatest.includes("slot") ||
    lowerLatest.includes("follow-up") ||
    lowerLatest.includes("follow up") ||
    lowerLatest.includes("বুক") ||
    lowerLatest.includes("অ্যাপয়েন্টমেন্ট") ||
    lowerLatest.includes("সিরিয়াল") ||
    lowerAll.includes("appointment")
  ) {
    return "appointment_booking";
  }

  if (
    lowerLatest.includes("symptom") ||
    lowerLatest.includes("fever") ||
    lowerLatest.includes("pain") ||
    lowerLatest.includes("headache") ||
    lowerLatest.includes("cough") ||
    lowerLatest.includes("জ্বর") ||
    lowerLatest.includes("ব্যথা") ||
    lowerLatest.includes("কাশি")
  ) {
    return "symptom_triage";
  }

  if (
    lowerLatest.includes("service") ||
    lowerLatest.includes("fee") ||
    lowerLatest.includes("cost") ||
    lowerLatest.includes("price") ||
    lowerLatest.includes("hour") ||
    lowerLatest.includes("ফি") ||
    lowerLatest.includes("সার্ভিস")
  ) {
    return "clinic_services_fees";
  }

  return "general_faq";
}

function extractBookingDetails(text: string): ExtractedBooking {
  const details: ExtractedBooking = {};

  const nameMatch = text.match(
    /(?:my name is|i am|name:?)\s+([a-zA-Z\u0980-\u09FF][a-zA-Z\u0980-\u09FF\s.]{1,40}?)(?=\s*(?:,|and|my|phone|mobile|number|date|time|at|on|for|tomorrow|today)\b|[.,!]|$)/i
  );
  if (nameMatch?.[1]) {
    details.patientName = nameMatch[1].trim();
  }

  const phoneMatch = text.match(/(?:\+?\d{10,14}|\b01\d{9}\b)/);
  if (phoneMatch?.[0]) {
    details.phone = phoneMatch[0].trim();
  }

  const parsedTime = parseTimeString(text);
  if (parsedTime) {
    details.appointmentTime = parsedTime;
  }

  const parsedDate = parseDateString(text);
  if (parsedDate) {
    details.appointmentDate = parsedDate;
  }

  const lower = text.toLowerCase();
  if (lower.includes("general consultation") || lower.includes("general")) {
    details.serviceName = "General Consultation";
  } else if (
    lower.includes("follow-up") ||
    lower.includes("follow up") ||
    lower.includes("ফলো-আপ") ||
    lower.includes("ফলোআপ")
  ) {
    details.serviceName = "Follow-up";
  } else if (lower.includes("dental") || lower.includes("দাঁত")) {
    details.serviceName = "Dental Checkup";
  } else if (lower.includes("cardio") || lower.includes("heart")) {
    details.serviceName = "Cardiology Consultation";
  } else if (lower.includes("consultation")) {
    details.serviceName = "Consultation";
  }

  return details;
}

function buildSmartFallbackReply(params: {
  prompt: string;
  intent: string;
  urgencyLevel: "normal" | "urgent_red_flag";
  booking: ExtractedBooking;
}): string {
  const { prompt, intent, urgencyLevel, booking } = params;

  if (urgencyLevel === "urgent_red_flag") {
    return "Your message mentions urgent symptoms that may require immediate medical attention. Please seek emergency care right away or visit the nearest emergency department. I have also flagged this session for urgent clinic staff follow-up.";
  }

  if (intent === "appointment_booking") {
    const missing: string[] = [];
    if (!booking.serviceName) missing.push("preferred service");
    if (!booking.appointmentDate) missing.push("date");
    if (!booking.appointmentTime) missing.push("time");
    if (!booking.phone) missing.push("phone number");

    const capturedParts: string[] = [];
    if (booking.serviceName) capturedParts.push(`Service: ${booking.serviceName}`);
    if (booking.appointmentDate) capturedParts.push(`Date: ${booking.appointmentDate}`);
    if (booking.appointmentTime) capturedParts.push(`Time: ${booking.appointmentTime}`);
    if (booking.phone) capturedParts.push(`Phone: ${booking.phone}`);

    const capturedLine =
      capturedParts.length > 0
        ? `Captured so far: ${capturedParts.join(", ")}. `
        : "";

    if (missing.length > 0) {
      return `I can help with that.${capturedLine}To complete your booking, I need your ${missing.join(
        ", "
      )}. Please share your information and let me know which date and time you want to book.`;
    }

    return `I have noted your booking details (${capturedParts.join(
      ", "
    )}). Please review the right panel and click "Submit Pending Booking" to send it for confirmation.`;
  }

  if (intent === "clinic_services_fees") {
    return "We offer General Consultation, Follow-up, Dental Checkup, and Cardiology Consultation. To book, let me know which service you need along with your details and preferred date and time.";
  }

  if (intent === "symptom_triage") {
    return `Thank you for sharing "${prompt}". How many days have you had these symptoms, and are you experiencing any fever, severe pain, or dizziness? If you want to book a visit, share your details and let me know which date and time you prefer.`;
  }

  return `Got it — I can help with clinic services, symptom triage, or appointment booking. Tell me what you need, and if you'd like to book, share your information along with the date and time you want.`;
}

export async function GET() {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json({ error: "Please log in first." }, { status: 401 });
    }

    await connectDB();

    const messages = await ChatMessage.find({ userId: currentUser.userId })
      .sort({ createdAt: 1 })
      .lean();

    return NextResponse.json({ messages });
  } catch (err) {
    console.error("Chat GET error:", err);
    return NextResponse.json(
      { error: "Failed to load chat history." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json({ error: "Please log in first." }, { status: 401 });
    }

    const body = await req.json();
    const prompt = String(body.message || "").trim();

    if (!prompt) {
      return NextResponse.json(
        { error: "Message cannot be empty." },
        { status: 400 }
      );
    }

    if (prompt.length > 1000) {
      return NextResponse.json(
        { error: "Message must be within 1000 characters." },
        { status: 400 }
      );
    }

    const quota = checkAndConsumeChatQuota(currentUser.userId);
    if (!quota.allowed) {
      return NextResponse.json(
        { error: quota.reason, remainingDaily: quota.remainingDaily },
        { status: 429 }
      );
    }

    await connectDB();

    await ChatMessage.create({
      userId: currentUser.userId,
      sender: "user",
      content: prompt,
    });

    const recentHistory = await ChatMessage.find({
      userId: currentUser.userId,
    })
      .sort({ createdAt: -1 })
      .limit(10)
      .lean();

    const orderedHistory = [...recentHistory].reverse();

    const recentUserText = orderedHistory
      .filter((m) => m.sender === "user")
      .map((m) => String(m.content || ""))
      .join(" ");

    const urgencyLevel = detectUrgency(prompt);
    const intent = detectIntent(recentUserText, prompt, urgencyLevel);

    const earlierBooking = extractBookingDetails(recentUserText);
    const currentBooking = extractBookingDetails(prompt);
    const bookingDetails: ExtractedBooking = {
      ...earlierBooking,
      ...currentBooking,
    };

    const apiKey = process.env.OPENROUTER_API_KEY || process.env.OPENAI_API_KEY;
    const baseUrl = (
      process.env.OPENROUTER_BASE_URL ||
      process.env.OPENAI_BASE_URL ||
      "https://openrouter.ai/api/v1"
    ).replace(/\/$/, "");
    const model =
      process.env.OPENROUTER_MODEL ||
      process.env.LLM_MODEL ||
      "meta-llama/llama-3.1-8b-instruct:free";

    let replyText = buildSmartFallbackReply({
      prompt,
      intent,
      urgencyLevel,
      booking: bookingDetails,
    });

    const todayDhaka = getDhakaDateString(0);
    const systemPrompt = `You are a helpful, context-aware Clinic Triage & Appointment Assistant.
Current local date (Asia/Dhaka): ${todayDhaka}.

Follow this conversation flow naturally in the user's language (English or Bengali):
1. First understand what service or help the user needs (e.g. Consultation, Follow-up, Dental Checkup, Cardiology, or Urgent Symptom Check).
2. Clearly state what details are needed for a booking (name, phone/email, service, and preferred date & time).
3. Ask the user to share their information and tell you which date and time they want to book.
If date or time is unclear or missing, ask for the exact date and time instead of guessing. Do not diagnose medical conditions, and advise immediate emergency care for urgent red-flag symptoms.`;

    if (apiKey) {
      try {
        const historyMessages = orderedHistory.slice(-8).map((m) => ({
          role: m.sender === "user" ? ("user" as const) : ("assistant" as const),
          content: String(m.content || ""),
        }));

        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 12000);

        const llmRes = await fetch(`${baseUrl}/chat/completions`, {
          method: "POST",
          signal: controller.signal,
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
            "HTTP-Referer":
              process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
            "X-Title": "Clinic Triage & Appointment Agent",
          },
          body: JSON.stringify({
            model,
            temperature: 0.4,
            messages: [
              { role: "system", content: systemPrompt },
              ...historyMessages,
            ],
          }),
        });

        clearTimeout(timeout);

        if (llmRes.ok) {
          const llmData = await llmRes.json();
          const content = llmData?.choices?.[0]?.message?.content;
          if (typeof content === "string" && content.trim()) {
            replyText = content.trim();
          }
        }
      } catch (llmErr) {
        console.warn("LLM fallback used:", llmErr);
      }
    }

    const savedReply = await ChatMessage.create({
      userId: currentUser.userId,
      sender: "assistant",
      content: replyText,
    });

    return NextResponse.json({
      reply: savedReply.content,
      intent,
      urgencyLevel,
      escalationStatus: urgencyLevel === "urgent_red_flag" ? "open" : "none",
      bookingDetails,
      remainingDaily: quota.remainingDaily,
    });
  } catch (err) {
    console.error("Chat POST error:", err);
    return NextResponse.json(
      { error: "Failed to process chat message." },
      { status: 500 }
    );
  }
}