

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

interface ExtractedBooking {
  patientName?: string;
  phone?: string;
  serviceName?: string;
  appointmentDate?: string;
  appointmentTime?: string;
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
    lowerLatest.includes("বুক") ||
    lowerLatest.includes("অ্যাপয়েন্টমেন্ট") ||
    lowerLatest.includes("সিরিয়াল") ||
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
    /(?:my name is|i am|name:?)\s+([a-zA-Z\u0980-\u09FF][a-zA-Z\u0980-\u09FF\s.]{1,40}?)(?=\s+(?:and|my|phone|mobile|at|on|for|tomorrow|today)\b|[.,!]|$)/i
  );
  if (nameMatch?.[1]) {
    details.patientName = nameMatch[1].trim();
  }

  const phoneMatch = text.match(/(?:\+?\d{10,14}|\b01\d{9}\b)/);
  if (phoneMatch?.[0]) {
    details.phone = phoneMatch[0].trim();
  }

  const timeMatch = text.match(/\b(\d{1,2}(?::\d{2})?\s?(?:AM|PM|am|pm))\b/);
  if (timeMatch?.[1]) {
    details.appointmentTime = timeMatch[1].trim().toUpperCase();
  }

  const lower = text.toLowerCase();
  if (lower.includes("tomorrow") || lower.includes("আগামীকাল")) {
    const tomorrow = new Date(Date.now() + 86400000);
    details.appointmentDate = tomorrow.toISOString().slice(0, 10);
  } else if (lower.includes("today") || lower.includes("আজ")) {
    details.appointmentDate = new Date().toISOString().slice(0, 10);
  } else {
    const dateMatch = text.match(/\b(\d{4}-\d{2}-\d{2})\b/);
    if (dateMatch?.[1]) {
      details.appointmentDate = dateMatch[1];
    }
  }

  if (lower.includes("general consultation") || lower.includes("general")) {
    details.serviceName = "General Consultation";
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
    const parts: string[] = [];
    if (booking.serviceName) parts.push(`Service: ${booking.serviceName}`);
    if (booking.appointmentDate || booking.appointmentTime) {
      parts.push(
        `Slot: ${[booking.appointmentDate, booking.appointmentTime]
          .filter(Boolean)
          .join(" at ")}`
      );
    }
    if (booking.phone) parts.push(`Phone: ${booking.phone}`);

    const summary =
      parts.length > 0 ? ` Captured details — ${parts.join(", ")}.` : "";

    return `I can help set up that appointment request.${summary} You can click "Submit Pending Booking" on the right panel to send it as pending for admin confirmation, or share any missing details (preferred service, date/time, or phone number).`;
  }

  if (intent === "clinic_services_fees") {
    return "We offer General Consultation, Dental Checkup, and Cardiology Consultation. Consultation fees and exact slot times are confirmed when your pending booking is reviewed by the clinic. Which service would you like to book or ask about?";
  }

  if (intent === "symptom_triage") {
    return `Thank you for sharing "${prompt}". How many days have you had these symptoms, and are you experiencing any fever, severe pain, or dizziness? If you'd like to schedule a visit, let me know your preferred service and date.`;
  }

  return `Got it — you asked: "${prompt}". I can help with clinic services, symptom triage, or appointment booking. Let me know what you need next.`;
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
            "HTTP-Referer": process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
            "X-Title": "Clinic Triage & Appointment Agent",
          },
          body: JSON.stringify({
            model,
            temperature: 0.4,
            messages: [
              {
                role: "system",
                content:
                  "You are a helpful, context-aware Clinic Triage & Appointment Assistant. Answer the user's specific message directly without repeating canned phrases. Help with clinic services/fees, initial symptom questions, and appointment slot details without diagnosing medical conditions. If urgent red-flag symptoms appear, clearly advise immediate emergency medical care.",
              },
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