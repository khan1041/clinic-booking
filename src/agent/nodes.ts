import { z } from "zod";
import { AIMessage, HumanMessage } from "@langchain/core/messages";
import { createAgentModel } from "@/lib/llm";
import {
  BookingDetails,
  ClinicAgentStateType,
  TriageIntent,
  UrgencyLevel,
} from "@/agent/state";
import {
  bookAppointmentSlotTool,
  checkAvailableSlotsTool,
  lookupClinicServicesTool,
} from "@/agent/tools";

const triageExtractionSchema = z.object({
  intent: z.enum([
    "general_faq",
    "book_appointment",
    "reschedule_cancel",
    "urgent_escalation",
  ]),
  urgencyLevel: z.enum(["normal", "urgent_red_flag"]),
  escalationReason: z.string().nullable().optional(),
  extractedDetails: z.object({
    patientName: z.string().nullable().optional(),
    phone: z.string().nullable().optional(),
    serviceName: z.string().nullable().optional(),
    appointmentDate: z.string().nullable().optional(),
    appointmentTime: z.string().nullable().optional(),
  }),
});

const REQUIRED_BOOKING_FIELDS: Array<keyof BookingDetails> = [
  "patientName",
  "phone",
  "serviceName",
  "appointmentDate",
  "appointmentTime",
];

function formatTranscript(state: ClinicAgentStateType): string {
  return state.messages
    .slice(-8)
    .map((m) => {
      const role = m._getType() === "human" ? "Patient/User" : "Assistant";
      const content =
        typeof m.content === "string" ? m.content : JSON.stringify(m.content);
      return `${role}: ${content}`;
    })
    .join("\n");
}

function computeMissingFields(details: BookingDetails): string[] {
  return REQUIRED_BOOKING_FIELDS.filter((field) => {
    const val = details[field];
    return !val || String(val).trim().length === 0;
  });
}

function parseTriageJson(rawText: string) {
  const cleaned = rawText
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
  const jsonString = jsonMatch ? jsonMatch[0] : cleaned;
  const parsed = JSON.parse(jsonString);

  return triageExtractionSchema.parse({
    intent: parsed?.intent ?? "general_faq",
    urgencyLevel: parsed?.urgencyLevel ?? "normal",
    escalationReason: parsed?.escalationReason ?? null,
    extractedDetails: {
      patientName: parsed?.extractedDetails?.patientName ?? null,
      phone: parsed?.extractedDetails?.phone ?? null,
      serviceName: parsed?.extractedDetails?.serviceName ?? null,
      appointmentDate: parsed?.extractedDetails?.appointmentDate ?? null,
      appointmentTime: parsed?.extractedDetails?.appointmentTime ?? null,
    },
  });
}

export async function triageAndExtractNode(
  state: ClinicAgentStateType
): Promise<Partial<ClinicAgentStateType>> {
  const model = createAgentModel(0.1);

  const transcript = formatTranscript(state);
  const currentDetails = state.bookingDetails || {};

  const prompt = `You are a clinic front-desk triage & intake analyzer.
Analyze the conversation and extract structured triage state without giving medical diagnosis.

Rules:
1. Mark urgencyLevel = "urgent_red_flag" and intent = "urgent_escalation" if the user mentions severe/acute red-flag symptoms or emergencies (e.g., severe chest pain, trouble breathing/shortness of breath, stroke/fainting/unconsciousness, severe uncontrolled bleeding, acute severe pain, suicidal thoughts, or urgent medical emergency). Provide a clear brief escalationReason.
2. Otherwise classify intent into: "book_appointment", "reschedule_cancel", or "general_faq".
3. Extract any known booking fields: patientName, phone, serviceName, appointmentDate (YYYY-MM-DD), appointmentTime (HH:mm in 24h format like 10:30 or 17:00). Do NOT guess missing values; use null if not clearly stated.

Return ONLY a valid JSON object matching this exact structure (no markdown, no extra text):
{
  "intent": "general_faq" | "book_appointment" | "reschedule_cancel" | "urgent_escalation",
  "urgencyLevel": "normal" | "urgent_red_flag",
  "escalationReason": string | null,
  "extractedDetails": {
    "patientName": string | null,
    "phone": string | null,
    "serviceName": string | null,
    "appointmentDate": string | null,
    "appointmentTime": string | null
  }
}

Already known booking details:
${JSON.stringify(currentDetails)}

Recent conversation:
${transcript}`;

  const rawMsg = await model.invoke([new HumanMessage(prompt)]);
  const rawText =
    typeof rawMsg.content === "string"
      ? rawMsg.content
      : JSON.stringify(rawMsg.content);

  let extracted;
  try {
    extracted = parseTriageJson(rawText);
  } catch {
    extracted = {
      intent: "general_faq" as const,
      urgencyLevel: "normal" as const,
      escalationReason: null,
      extractedDetails: {
        patientName: null,
        phone: null,
        serviceName: null,
        appointmentDate: null,
        appointmentTime: null,
      },
    };
  }

  const mergedDetails: BookingDetails = {
    ...currentDetails,
    ...(extracted.extractedDetails.patientName
      ? { patientName: extracted.extractedDetails.patientName.trim() }
      : {}),
    ...(extracted.extractedDetails.phone
      ? { phone: extracted.extractedDetails.phone.trim() }
      : {}),
    ...(extracted.extractedDetails.serviceName
      ? { serviceName: extracted.extractedDetails.serviceName.trim() }
      : {}),
    ...(extracted.extractedDetails.appointmentDate
      ? { appointmentDate: extracted.extractedDetails.appointmentDate.trim() }
      : {}),
    ...(extracted.extractedDetails.appointmentTime
      ? { appointmentTime: extracted.extractedDetails.appointmentTime.trim() }
      : {}),
  };

  const intent: TriageIntent =
    extracted.urgencyLevel === "urgent_red_flag"
      ? "urgent_escalation"
      : extracted.intent;

  const urgencyLevel: UrgencyLevel = extracted.urgencyLevel;
  const missingFields =
    intent === "book_appointment" ? computeMissingFields(mergedDetails) : [];

    
  return {
    intent,
    urgencyLevel,
    escalationReason:
      extracted.escalationReason ||
      (urgencyLevel === "urgent_red_flag"
        ? "Urgent red-flag symptom reported by patient"
        : undefined),
    bookingDetails: mergedDetails,
    missingFields,
  };
}

export async function urgentEscalationNode(
  state: ClinicAgentStateType
): Promise<Partial<ClinicAgentStateType>> {
  const reason = state.escalationReason || "Urgent symptom reported";
  const reply = `⚠️ **Urgent Safety Notice:** Based on what you shared (${reason}), please **do not wait for an online appointment**—seek immediate in-person emergency care or call your local emergency medical services right away.

I have also **flagged this session for immediate clinic staff attention** so our team can prioritize outreach and assist you as quickly as possible. If you are with someone nearby, please let them know right away.`;

  return {
    finalResponse: reply,
    messages: [new AIMessage(reply)],
  };
}

export async function executeToolsNode(
  state: ClinicAgentStateType
): Promise<Partial<ClinicAgentStateType>> {
  const details = state.bookingDetails || {};
  const toolOutputs: Record<string, unknown> = {};

  if (state.intent === "general_faq") {
    const rawServices = await lookupClinicServicesTool.invoke({});
    toolOutputs.services = JSON.parse(rawServices);
  }

  if (state.intent === "book_appointment") {
    if (details.appointmentDate) {
      const rawSlots = await checkAvailableSlotsTool.invoke({
        appointmentDate: details.appointmentDate,
      });
      toolOutputs.slots = JSON.parse(rawSlots);
    }

    const missing = computeMissingFields(details);
    if (missing.length === 0) {
      const rawBooking = await bookAppointmentSlotTool.invoke({
        patientName: details.patientName!,
        phone: details.phone!,
        serviceName: details.serviceName!,
        appointmentDate: details.appointmentDate!,
        appointmentTime: details.appointmentTime!,
        notes: `Session ${state.sessionId}`,
      });
      const bookingResult = JSON.parse(rawBooking);
      toolOutputs.booking = bookingResult;

      if (bookingResult.success && bookingResult.bookingCode) {
        return {
          bookingDetails: {
            ...details,
            bookingCode: bookingResult.bookingCode,
          },
          missingFields: [],
          finalResponse: JSON.stringify({ toolOutputs }),
        };
      }
    }
  }

  return {
    finalResponse: JSON.stringify({ toolOutputs }),
  };
}

export async function respondOrClarifyNode(
  state: ClinicAgentStateType
): Promise<Partial<ClinicAgentStateType>> {
  if (state.urgencyLevel === "urgent_red_flag" && state.finalResponse) {
    return {};
  }

  const model = createAgentModel(0.3);
  const transcript = formatTranscript(state);

  let parsedToolData: Record<string, unknown> = {};
  if (state.finalResponse) {
    try {
      parsedToolData = JSON.parse(state.finalResponse);
    } catch {
      parsedToolData = {};
    }
  }

  const prompt = `You are a helpful, calm, and clear Clinic Triage & Appointment Assistant.
Respond concisely and politely. Never provide a medical diagnosis or prescribe medication.

Current state summary:
- Intent: ${state.intent}
- Booking details collected: ${JSON.stringify(state.bookingDetails)}
- Missing booking fields: ${JSON.stringify(state.missingFields)}
- Tool outputs from database: ${JSON.stringify(parsedToolData)}

Recent conversation:
${transcript}

Instructions:
- If booking succeeded (toolOutputs.booking.success === true), confirm the appointment clearly with Booking Code, Patient Name, Service, Date, and Time.
- If booking failed due to slot conflict, mention it politely and share availableSlots if present.
- If intent is "book_appointment" and missingFields is non-empty, ask ONLY for the missing fields clearly and briefly (also share availableSlots if a date was checked).
- If intent is "general_faq", answer using the clinic services data from toolOutputs.services (or general clinic hours/support guidance if asking about hours/location).
- If intent is "reschedule_cancel", explain that rescheduling/cancellation requests can be handled with our clinic reception team and ask for their booking code or phone number so staff can assist.`;

  const aiMsg = await model.invoke([new HumanMessage(prompt)]);
  const text =
    typeof aiMsg.content === "string"
      ? aiMsg.content
      : JSON.stringify(aiMsg.content);

  return {
    finalResponse: text,
    messages: [new AIMessage(text)],
  };
}