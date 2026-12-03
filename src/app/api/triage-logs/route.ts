

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/mongodb";
import { TriageLog } from "@/models/TriageLog";

const updateLogSchema = z.object({
  id: z.string().min(1),
  escalationStatus: z.enum(["none", "open", "resolved"]),
});

export async function GET(req: NextRequest) {
  try {
    await connectDB();
    const { searchParams } = new URL(req.url);
    const urgency = searchParams.get("urgency");

    const filter: Record<string, unknown> = {};
    if (urgency && urgency !== "all") {
      filter.urgencyLevel = urgency;
    }

    const logs = await TriageLog.find(filter).sort({ updatedAt: -1 }).lean();
    return NextResponse.json({ logs });
  } catch (error) {
    console.error("GET /api/triage-logs error:", error);
    return NextResponse.json(
      { error: "Failed to load triage logs" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    await connectDB();
    const body = await req.json();
    const parsed = updateLogSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid triage log update payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const updated = await TriageLog.findByIdAndUpdate(
      parsed.data.id,
      { escalationStatus: parsed.data.escalationStatus },
      { new: true }
    ).lean();

    if (!updated) {
      return NextResponse.json({ error: "Triage log not found" }, { status: 404 });
    }

    return NextResponse.json({ log: updated });
  } catch (error) {
    console.error("PATCH /api/triage-logs error:", error);
    return NextResponse.json(
      { error: "Failed to update triage log" },
      { status: 500 }
    );
  }
}


