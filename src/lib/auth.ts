


import crypto from "crypto";
import { cookies } from "next/headers";
import { connectDB } from "@/lib/mongodb";
import { User, type UserRole } from "@/models/User";

const COOKIE_NAME = "clinic_session";
const SECRET =
  process.env.AUTH_SECRET ||
  process.env.JWT_SECRET ||
  "change-this-secret-in-env";

export interface SessionPayload {
  userId: string;
  name: string;
  email: string;
  phone?: string;
  role: UserRole;
  exp: number;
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

function signPayload(payloadBase64: string): string {
  return crypto
    .createHmac("sha256", SECRET)
    .update(payloadBase64)
    .digest("base64url");
}

export function createSessionToken(user: {
  _id: unknown;
  name: string;
  email: string;
  phone?: string;
  role: UserRole;
}): string {
  const payload: SessionPayload = {
    userId: String(user._id),
    name: user.name,
    email: user.email,
    phone: user.phone ?? "",
    role: user.role,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = signPayload(encoded);
  return `${encoded}.${signature}`;
}

export function verifySessionToken(token?: string): SessionPayload | null {
  if (!token || !token.includes(".")) return null;
  const [encoded, signature] = token.split(".");
  const expectedSig = signPayload(encoded);

  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;

  try {
    const payload = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as SessionPayload;
    if (!payload.exp || Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

export async function getCurrentUser(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  const session = verifySessionToken(token);
  if (!session) return null;

  try {
    await connectDB();
    const dbUser = await User.findById(session.userId)
      .select("name email phone role")
      .lean();

    if (!dbUser) return session;

    return {
      ...session,
      name: dbUser.name || session.name,
      email: dbUser.email || session.email,
      phone: dbUser.phone ?? session.phone ?? "",
      role: dbUser.role || session.role,
    };
  } catch {
    return session;
  }
}

export function getSessionCookieConfig(token: string) {
  return {
    name: COOKIE_NAME,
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
    name: COOKIE_NAME,
    value: "",
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  };
}