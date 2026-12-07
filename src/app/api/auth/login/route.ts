


import { NextRequest, NextResponse } from "next/server";
import connectDB from "@/lib/mongodb";
import User from "@/models/User";
import { verifyPassword, getSessionCookieConfig } from "@/lib/auth";
import { signAuthToken } from "@/lib/jwt";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");

    if (!email || !password) {
      return NextResponse.json(
        { error: "ইমেইল এবং পাসওয়ার্ড দিন।" },
        { status: 400 }
      );
    }

    await connectDB();

    const user = await User.findOne({ email });
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return NextResponse.json(
        { error: "ইমেইল অথবা পাসওয়ার্ড ভুল।" },
        { status: 401 }
      );
    }

    const token = await signAuthToken({
      userId: String(user._id),
      name: user.name,
      email: user.email,
      role: user.role,
    });

    const res = NextResponse.json({
      user: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        phone: user.phone || "",
        role: user.role,
      },
    });

    const cookieCfg = getSessionCookieConfig(token);
    res.cookies.set(cookieCfg.name, cookieCfg.value, cookieCfg);
    return res;
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json(
      { error: "লগইন করতে সমস্যা হয়েছে।" },
      { status: 500 }
    );
  }
}