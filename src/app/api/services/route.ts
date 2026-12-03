
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/mongodb";
import { Service } from "@/models/Service";
import { ensureSeedData } from "@/lib/seed";

const createServiceSchema = z.object({
  name: z.string().min(2),
  category: z.string().min(2),
  durationMinutes: z.number().int().min(5).max(240).default(30),
  feeRange: z.string().min(1),
  description: z.string().min(3),
  isActive: z.boolean().optional().default(true),
});

export async function GET() {
  try {
    await connectDB();
    await ensureSeedData();
    const services = await Service.find().sort({ createdAt: -1 }).lean();
    return NextResponse.json({ services });
  } catch (error) {
    console.error("GET /api/services error:", error);
    return NextResponse.json({ error: "Failed to load services" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    await connectDB();
    const body = await req.json();
    const parsed = createServiceSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid service data", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const created = await Service.create(parsed.data);
    return NextResponse.json({ service: created }, { status: 201 });
  } catch (error) {
    console.error("POST /api/services error:", error);
    return NextResponse.json({ error: "Failed to create service" }, { status: 500 });
  }
}
