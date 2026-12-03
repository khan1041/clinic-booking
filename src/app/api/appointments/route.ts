

import { NextRequest, NextResponse } from "next/server";
import connectDB from "@/lib/mongodb";
import { getCurrentUser } from "@/lib/auth";
import Appointment from "@/models/Appointment";

export async function GET() {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json({ error: "আগে লগইন করুন।" }, { status: 401 });
    }

    await connectDB();

    const appointments = await Appointment.find({ userId: currentUser.userId })
      .sort({ createdAt: -1 })
      .lean();

    return NextResponse.json({ appointments });
  } catch (err) {
    console.error("Appointments GET error:", err);
    return NextResponse.json(
      { error: "বুকিং লিস্ট লোড করা যায়নি।" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json({ error: "আগে লগইন করুন।" }, { status: 401 });
    }

    const body = await req.json();
    const serviceName = String(body.serviceName || "").trim();
    const preferredDate = String(body.preferredDate || "").trim();
    const patientPhone = String(body.patientPhone || "").trim();
    const notes = String(body.notes || "").trim();

    if (!serviceName || !preferredDate) {
      return NextResponse.json(
        { error: "সার্ভিস এবং পছন্দের তারিখ দেওয়া বাধ্যতামূলক।" },
        { status: 400 }
      );
    }

    await connectDB();

    const appointment = await Appointment.create({
      userId: currentUser.userId,
      patientName: currentUser.name,
      patientEmail: currentUser.email,
      patientPhone,
      serviceName,
      preferredDate,
      notes,
      status: "pending",
      serialNumber: null,
      reportingTime: null,
    });

    return NextResponse.json(
      { message: "বুকিং রিকোয়েস্ট জমা হয়েছে।", appointment },
      { status: 201 }
    );
  } catch (err) {
    console.error("Appointments POST error:", err);
    return NextResponse.json(
      { error: "বুকিং রিকোয়েস্ট তৈরি করা যায়নি।" },
      { status: 500 }
    );
  }
}