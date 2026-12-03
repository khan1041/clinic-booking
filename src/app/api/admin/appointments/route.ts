

import { NextResponse } from "next/server";
import connectDB from "@/lib/mongodb";
import { getCurrentUser } from "@/lib/auth";
import Appointment from "@/models/Appointment";

export async function GET() {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "আগে লগইন করুন।" }, { status: 401 });
  }
  if (currentUser.role !== "admin") {
    return NextResponse.json(
      { error: "শুধুমাত্র অ্যাডমিন এই লিস্ট দেখতে পারবে।" },
      { status: 403 }
    );
  }

  await connectDB();
  const appointments = await Appointment.find().sort({ createdAt: -1 }).lean();
  return NextResponse.json({ appointments });
}