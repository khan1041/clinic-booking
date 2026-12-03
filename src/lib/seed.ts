
import bcrypt from "bcryptjs";
import { connectDB } from "@/lib/mongodb";
import { User } from "@/models/User";
import { Service } from "@/models/Service";

export async function ensureSeedData() {
  await connectDB();

  const userCount = await User.countDocuments();
  if (userCount === 0) {
    const adminPassword = await bcrypt.hash("Admin@12345", 10);
    const staffPassword = await bcrypt.hash("Staff@12345", 10);

    await User.insertMany([
      {
        name: "Clinic Admin",
        email: "admin@clinic.local",
        password: adminPassword,
        role: "admin",
      },
      {
        name: "Triage Receptionist",
        email: "staff@clinic.local",
        password: staffPassword,
        role: "staff",
      },
    ]);
  }

  const serviceCount = await Service.countDocuments();
  if (serviceCount === 0) {
    await Service.insertMany([
      {
        name: "General Consultation",
        category: "Consultation",
        durationMinutes: 20,
        feeRange: "500 - 800 BDT",
        description: "Initial general health & operational triage consultation.",
        isActive: true,
      },
      {
        name: "Dental Checkup & Scaling",
        category: "Dental",
        durationMinutes: 30,
        feeRange: "1,000 - 1,800 BDT",
        description: "Routine oral examination and teeth cleaning service.",
        isActive: true,
      },
      {
        name: "Follow-Up & Report Review",
        category: "Follow-Up",
        durationMinutes: 15,
        feeRange: "300 - 500 BDT",
        description: "Scheduled follow-up visit and report collection coordination.",
        isActive: true,
      },
    ]);
  }
}