

import { z } from "zod";
import { tool } from "@langchain/core/tools";
import { connectDB } from "@/lib/mongodb";
import { Service } from "@/models/Service";
import { Appointment } from "@/models/Appointment";
import { ensureSeedData } from "@/lib/seed";

const DEFAULT_TIME_SLOTS = [
  "10:00",
  "10:30",
  "11:00",
  "11:30",
  "16:00",
  "16:30",
  "17:00",
  "17:30",
  "18:00",
];

interface BookedSlotRecord {
  notes?: string;
}

export const lookupClinicServicesTool = tool(
  async () => {
    await connectDB();
    await ensureSeedData();

    const services = await Service.find({ isActive: true }).lean();
    if (!services.length) {
      return JSON.stringify({
        services: [],
        message: "No active services configured yet.",
      });
    }

    return JSON.stringify({
      services: services.map((s) => ({
        name: s.name,
        category: s.category,
        durationMinutes: s.durationMinutes,
        feeRange: s.feeRange,
        description: s.description,
      })),
    });
  },
  {
    name: "lookup_clinic_services",
    description:
      "Fetch active clinic services, consultation/procedure fee ranges, durations, and descriptions from MongoDB.",
    schema: z.object({}),
  }
);

export const checkAvailableSlotsTool = tool(
  async ({ appointmentDate }) => {
    await connectDB();

    const booked = (await Appointment.find({
      preferredDate: appointmentDate,
      status: { $in: ["pending", "confirmed"] },
    })
      .select("notes")
      .lean()) as BookedSlotRecord[];

    const bookedSet = new Set<string>();
    for (const item of booked) {
      const match = item.notes?.match(/Time:\s*(\d{2}:\d{2})/i);
      if (match?.[1]) {
        bookedSet.add(match[1]);
      }
    }

    const availableSlots = DEFAULT_TIME_SLOTS.filter((slot) => !bookedSet.has(slot));

    return JSON.stringify({
      appointmentDate,
      availableSlots,
      bookedSlots: Array.from(bookedSet),
    });
  },
  {
    name: "check_available_slots",
    description:
      "Check available appointment time slots for a given date (YYYY-MM-DD) after excluding already booked slots.",
    schema: z.object({
      appointmentDate: z
        .string()
        .describe("Target appointment date in YYYY-MM-DD format"),
    }),
  }
);

export const bookAppointmentSlotTool = tool(
  async ({ patientName, phone, serviceName, appointmentDate, appointmentTime, notes }) => {
    await connectDB();

    const safeTime = appointmentTime.replace(/[^0-9:]/g, "");
    const conflict = await Appointment.findOne({
      preferredDate: appointmentDate,
      status: { $in: ["pending", "confirmed"] },
      notes: { $regex: `Time:\\s*${safeTime}`, $options: "i" },
    }).lean();

    if (conflict) {
      return JSON.stringify({
        success: false,
        error: `Slot ${appointmentTime} on ${appointmentDate} is already taken. Please choose another slot.`,
      });
    }

    const bookingCode = `CLN-${Math.floor(100000 + Math.random() * 900000)}`;
    const cleanPhone = phone.trim();
    const combinedNotes = [
      `Code: ${bookingCode}`,
      `Time: ${appointmentTime}`,
      notes?.trim() || "Booked via AI Triage Agent",
    ]
      .filter(Boolean)
      .join(" | ");

    const created = await Appointment.create({
      patientName: patientName.trim(),
      patientEmail: "",
      patientPhone: cleanPhone,
      serviceName: serviceName.trim(),
      preferredDate: appointmentDate,
      status: "pending",
      notes: combinedNotes,
    });

    return JSON.stringify({
      success: true,
      bookingCode,
      appointment: {
        id: String(created._id),
        bookingCode,
        patientName: created.patientName,
        patientPhone: created.patientPhone,
        serviceName: created.serviceName,
        preferredDate: created.preferredDate,
        appointmentTime,
        status: created.status,
      },
    });
  },
  {
    name: "book_appointment_slot",
    description:
      "Create a pending appointment record in MongoDB once patientName, phone, serviceName, appointmentDate, and appointmentTime are known.",
    schema: z.object({
      patientName: z.string().min(2),
      phone: z.string().min(6),
      serviceName: z.string().min(2),
      appointmentDate: z.string().describe("YYYY-MM-DD"),
      appointmentTime: z.string().describe("HH:mm e.g. 10:30 or 17:00"),
      notes: z.string().optional(),
    }),
  }
);

export const clinicAgentTools = [
  lookupClinicServicesTool,
  checkAvailableSlotsTool,
  bookAppointmentSlotTool,
];

