

import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import connectDB from "@/lib/mongodb";
import { getCurrentUser } from "@/lib/auth";
import Appointment from "@/models/Appointment";
import { sendBookingStatusEmail } from "@/lib/mailer";

function calculateDefaultReportingTime(serialIndex: number): string {
  const startMinutes = 10 * 60 + (serialIndex - 1) * 15;
  const hours24 = Math.floor(startMinutes / 60);
  const mins = startMinutes % 60;
  const period = hours24 >= 12 ? "PM" : "AM";
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  const paddedMins = String(mins).padStart(2, "0");
  return `${hours12}:${paddedMins} ${period}`;
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json({ error: "আগে লগইন করুন।" }, { status: 401 });
    }
    if (currentUser.role !== "admin") {
      return NextResponse.json(
        { error: "শুধুমাত্র অ্যাডমিন এই অ্যাকশন করতে পারবে।" },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json(
        { error: "ভ্যালিড বুকিং ID দিন।" },
        { status: 400 }
      );
    }

    const body = await req.json();
    const action = body.action as "confirm" | "cancel";
    const customReportingTime =
      typeof body.reportingTime === "string" ? body.reportingTime.trim() : "";

    if (action !== "confirm" && action !== "cancel") {
      return NextResponse.json(
        { error: "ভ্যালিড action ('confirm' বা 'cancel') দিন।" },
        { status: 400 }
      );
    }

    await connectDB();

    const appointment = await Appointment.findById(id);
    if (!appointment) {
      return NextResponse.json(
        { error: "বুকিং পাওয়া যায়নি।" },
        { status: 404 }
      );
    }

    const adminId =
      (currentUser as { _id?: unknown; id?: unknown })._id ??
      (currentUser as { _id?: unknown; id?: unknown }).id;

    const updateFields: Record<string, unknown> = {};

    if (!appointment.userId && adminId) {
      updateFields.userId = new mongoose.Types.ObjectId(String(adminId));
    }

    if (action === "confirm") {
      let serialNumber = appointment.serialNumber;
      let reportingTime = appointment.reportingTime;

      if (!serialNumber) {
        const dateQuery: { preferredDate?: string; status: "confirmed" } =
          appointment.preferredDate
            ? { preferredDate: appointment.preferredDate, status: "confirmed" }
            : { status: "confirmed" };

        const confirmedCount = await Appointment.countDocuments(dateQuery);
        const nextIndex = confirmedCount + 1;
        serialNumber = `SL-${String(nextIndex).padStart(2, "0")}`;
        reportingTime =
          customReportingTime || calculateDefaultReportingTime(nextIndex);
      } else if (customReportingTime) {
        reportingTime = customReportingTime;
      }

      updateFields.status = "confirmed";
      updateFields.serialNumber = serialNumber;
      updateFields.reportingTime = reportingTime;
    } else {
      updateFields.status = "cancelled";
    }

    const updatedAppointment = await Appointment.findByIdAndUpdate(
      id,
      { $set: updateFields },
      { new: true }
    );

    if (!updatedAppointment) {
      return NextResponse.json(
        { error: "বুকিং আপডেট করা যায়নি।" },
        { status: 404 }
      );
    }

    let emailSent = false;
    const recipientEmail =
      updatedAppointment.patientEmail ||
      (currentUser as { email?: string }).email ||
      "";

    if (recipientEmail) {
      try {
        await sendBookingStatusEmail({
          to: recipientEmail,
          patientName: updatedAppointment.patientName || "Patient",
          serviceName: updatedAppointment.serviceName || "General Consultation",
          preferredDate: updatedAppointment.preferredDate || "Not specified",
          status: action === "confirm" ? "confirmed" : "cancelled",
          serialNumber: updatedAppointment.serialNumber,
          reportingTime: updatedAppointment.reportingTime,
        });
        emailSent = true;
      } catch (mailErr) {
        console.error("Status email send failed:", mailErr);
      }
    }

    return NextResponse.json({
      message:
        action === "confirm"
          ? emailSent
            ? "বুকিং কনফার্ম হয়েছে এবং ইমেইল পাঠানো হয়েছে।"
            : "বুকিং কনফার্ম হয়েছে (ইমেইল পাঠানো যায়নি, SMTP লগ চেক করুন)।"
          : emailSent
            ? "বুকিং বাতিল করা হয়েছে এবং ইমেইল আপডেট পাঠানো হয়েছে।"
            : "বুকিং বাতিল করা হয়েছে (ইমেইল পাঠানো যায়নি, SMTP লগ চেক করুন)।",
      emailSent,
      appointment: updatedAppointment,
    });
  } catch (err) {
    console.error("Admin appointment patch error:", err);
    return NextResponse.json(
      { error: "স্ট্যাটাস আপডেট করা যায়নি।" },
      { status: 500 }
    );
  }
}