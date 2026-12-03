
import mongoose, { Schema, Document, Model } from "mongoose";

export interface IService extends Document {
  name: string;
  category: string;
  durationMinutes: number;
  feeRange: string;
  description: string;
  isActive: boolean;
}

const ServiceSchema = new Schema<IService>(
  {
    name: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true },
    durationMinutes: { type: Number, required: true, default: 30 },
    feeRange: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const Service: Model<IService> =
  mongoose.models.Service || mongoose.model<IService>("Service", ServiceSchema);
  