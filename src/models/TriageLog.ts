

import mongoose, { Schema, Document, Model } from "mongoose";

export type UrgencyLevel = "normal" | "urgent_red_flag";
export type EscalationStatus = "none" | "open" | "resolved";

export interface IMessageItem {
  role: "user" | "assistant";
  content: string;
  timestamp: Date;
}

export interface ITriageLog extends Document {
  sessionId: string;
  patientName?: string;
  phone?: string;
  intent: string;
  urgencyLevel: UrgencyLevel;
  escalationStatus: EscalationStatus;
  escalationReason?: string;
  missingFields: string[];
  messages: IMessageItem[];
  updatedAt: Date;
}

const MessageItemSchema = new Schema<IMessageItem>(
  {
    role: { type: String, enum: ["user", "assistant"], required: true },
    content: { type: String, required: true },
    timestamp: { type: Date, default: Date.now },
  },
  { _id: false }
);

const TriageLogSchema = new Schema<ITriageLog>(
  {
    sessionId: { type: String, required: true, unique: true, index: true },
    patientName: { type: String, trim: true },
    phone: { type: String, trim: true },
    intent: { type: String, default: "general_faq" },
    urgencyLevel: {
      type: String,
      enum: ["normal", "urgent_red_flag"],
      default: "normal",
    },
    escalationStatus: {
      type: String,
      enum: ["none", "open", "resolved"],
      default: "none",
    },
    escalationReason: { type: String, trim: true },
    missingFields: { type: [String], default: [] },
    messages: { type: [MessageItemSchema], default: [] },
  },
  { timestamps: true }
);

export const TriageLog: Model<ITriageLog> =
  mongoose.models.TriageLog || mongoose.model<ITriageLog>("TriageLog", TriageLogSchema);

  