

import crypto from "crypto";
import { cookies } from "next/headers";
import { connectDB } from "@/lib/mongodb";
import { User, type UserRole } from "@/models/User";
import { AUTH_COOKIE_NAME, verifyAuthToken } from "@/lib/jwt";

export interface SessionPayload {
  userId: string;
  name: string;
  email: string;
  phone?: string;
  role: UserRole;
  exp?: number;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, key] = storedHash.split(":");
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuffer = Buffer.from(key, "hex");
  if (derived.length !== keyBuffer.length) return false;
  return crypto.timingSafeEqual(derived, keyBuffer);
}

export async function getCurrentUser(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
  if (!token) return null;

  const verified = await verifyAuthToken(token);
  if (!verified || !verified.userId) return null;

  const baseSession: SessionPayload = {
    userId: verified.userId,
    name: verified.name,
    email: verified.email,
    phone: "",
    role: verified.role,
  };

  try {
    await connectDB();
    const dbUser = await User.findById(verified.userId)
      .select("name email phone role")
      .lean();

    if (!dbUser) return baseSession;

    return {
      ...baseSession,
      name: dbUser.name || baseSession.name,
      email: dbUser.email || baseSession.email,
      phone: dbUser.phone ?? "",
      role: dbUser.role || baseSession.role,
    };
  } catch {
    return baseSession;
  }
}

export function getSessionCookieConfig(token: string) {
  return {
    name: AUTH_COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  };
}

export function getClearSessionCookieConfig() {
  return {
    name: AUTH_COOKIE_NAME,
    value: "",
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  };
}