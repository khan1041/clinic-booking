

import { NextResponse } from "next/server";
import { getClearSessionCookieConfig } from "@/lib/auth";

export async function POST() {
  const res = NextResponse.json({ message: "লগআউট সম্পন্ন হয়েছে।" });
  const cfg = getClearSessionCookieConfig();
  res.cookies.set(cfg.name, cfg.value, cfg);
  return res;
}