

import { Annotation, MessagesAnnotation } from "@langchain/langgraph";

export type TriageIntent =
  | "general_faq"
  | "book_appointment"
  | "reschedule_cancel"
  | "urgent_escalation";

export type UrgencyLevel = "normal" | "urgent_red_flag";

export interface BookingDetails {
  patientName?: string;
  phone?: string;
  serviceName?: string;
  appointmentDate?: string; // YYYY-MM-DD
  appointmentTime?: string; // HH:mm
  bookingCode?: string;
}

export const ClinicAgentState = Annotation.Root({
  ...MessagesAnnotation.spec,

  sessionId: Annotation<string>({
    reducer: (_prev, next) => next,
    default: () => "",
  }),

  intent: Annotation<TriageIntent>({
    reducer: (_prev, next) => next,
    default: () => "general_faq",
  }),

  urgencyLevel: Annotation<UrgencyLevel>({
    reducer: (_prev, next) => next,
    default: () => "normal",
  }),

  bookingDetails: Annotation<BookingDetails>({
    reducer: (prev, next) => ({ ...prev, ...next }),
    default: () => ({}),
  }),

  missingFields: Annotation<string[]>({
    reducer: (_prev, next) => next,
    default: () => [],
  }),

  escalationReason: Annotation<string | undefined>({
    reducer: (_prev, next) => next,
    default: () => undefined,
  }),

  finalResponse: Annotation<string>({
    reducer: (_prev, next) => next,
    default: () => "",
  }),
});

export type ClinicAgentStateType = typeof ClinicAgentState.State;



