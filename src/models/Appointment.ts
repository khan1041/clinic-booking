


import mongoose, { Document, Model, Schema, Types } from "mongoose";

export type AppointmentStatus = "pending" | "confirmed" | "cancelled";

export interface IAppointment extends Document {
  bookingCode: string | null;
  userId: Types.ObjectId | null;
  patientName: string;
  patientEmail: string;
  patientPhone: string;
  serviceName: string;
  preferredDate: string;
  preferredTime: string | null;
  appointmentDate: string | null;
  appointmentTime: string | null;
  notes: string;
  status: AppointmentStatus;
  serialNumber: string | null;
  reportingTime: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const AppointmentSchema = new Schema<IAppointment>(
  {
    bookingCode: {
      type: String,
      default: null,
      unique: true,
      sparse: true,
      trim: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
    patientName: {
      type: String,
      required: true,
      trim: true,
    },
    patientEmail: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    patientPhone: {
      type: String,
      default: "",
      trim: true,
    },
    serviceName: {
      type: String,
      required: true,
      trim: true,
    },
    preferredDate: {
      type: String,
      required: true,
      trim: true,
    },
    preferredTime: {
      type: String,
      default: null,
      trim: true,
    },
    appointmentDate: {
      type: String,
      default: null,
      trim: true,
    },
    appointmentTime: {
      type: String,
      default: null,
      trim: true,
    },
    notes: {
      type: String,
      default: "",
      trim: true,
    },
    status: {
      type: String,
      enum: ["pending", "confirmed", "cancelled"],
      default: "pending",
    },
    serialNumber: {
      type: String,
      default: null,
    },
    reportingTime: {
      type: String,
      default: null,
    },
  },
  { timestamps: true }
);

export const Appointment: Model<IAppointment> =
  mongoose.models.Appointment ||
  mongoose.model<IAppointment>("Appointment", AppointmentSchema);

export default Appointment;