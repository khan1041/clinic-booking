

import { NextRequest, NextResponse } from "next/server";
import connectDB from "@/lib/mongodb";
import User from "@/models/User";
import { hashPassword, getSessionCookieConfig } from "@/lib/auth";
import { signAuthToken } from "@/lib/jwt";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const phone = String(body.phone || "").trim();
    const password = String(body.password || "");

    if (!name || !email || !password) {
      return NextResponse.json(
        { error: "নাম, ইমেইল এবং পাসওয়ার্ড দেওয়া বাধ্যতামূলক।" },
        { status: 400 }
      );
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return NextResponse.json(
        { error: "সঠিক ইমেইল ঠিকানা দিন।" },
        { status: 400 }
      );
    }

    if (password.length < 6) {
      return NextResponse.json(
        { error: "পাসওয়ার্ড অন্তত ৬ অক্ষরের হতে হবে।" },
        { status: 400 }
      );
    }

    await connectDB();

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return NextResponse.json(
        { error: "এই ইমেইল দিয়ে ইতিমধ্যে একটি অ্যাকাউন্ট আছে।" },
        { status: 409 }
      );
    }

    const user = await User.create({
      name,
      email,
      phone,
      passwordHash: hashPassword(password),
      role: "patient",
    });

    const token = await signAuthToken({
      userId: String(user._id),
      name: user.name,
      email: user.email,
      role: user.role,
    });

    const res = NextResponse.json(
      {
        message: "রেজিস্ট্রেশন সফল হয়েছে।",
        user: {
          id: String(user._id),
          name: user.name,
          email: user.email,
          role: user.role,
        },
      },
      { status: 201 }
    );

    const cookieCfg = getSessionCookieConfig(token);
    res.cookies.set(cookieCfg.name, cookieCfg.value, cookieCfg);
    return res;
  } catch (err) {
    console.error("Register error:", err);
    return NextResponse.json(
      { error: "সার্ভারে সমস্যা হয়েছে।" },
      { status: 500 }
    );
  }
}