


import { SignJWT, jwtVerify } from "jose";
import { UserRole } from "@/models/User";

const rawSecret = process.env.JWT_SECRET;
if (!rawSecret) {
  throw new Error("Please define JWT_SECRET inside .env.local");
}

const secretKey = new TextEncoder().encode(rawSecret);
export const AUTH_COOKIE_NAME = "clinic_triage_token";

export interface AuthTokenPayload {
  userId: string;
  name: string;
  email: string;
  role: UserRole;
}

export async function signAuthToken(payload: AuthTokenPayload): Promise<string> {
  return await new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(secretKey);
}

export async function verifyAuthToken(token: string): Promise<AuthTokenPayload | null> {
  try {
    const { payload } = await jwtVerify(token, secretKey);
    const resolvedRole: UserRole = payload.role === "admin" ? "admin" : "patient";
    return {
      userId: String(payload.userId),
      name: String(payload.name),
      email: String(payload.email),
      role: resolvedRole,
    };
  } catch {
    return null;
  }
}