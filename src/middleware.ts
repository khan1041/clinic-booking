import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";

const SESSION_COOKIE_NAME = "clinic_session";

function getSecretKey(): Uint8Array | null {
  const secret = (process.env.AUTH_SECRET || process.env.JWT_SECRET || "").trim();
  if (!secret) return null;
  return new TextEncoder().encode(secret);
}

async function verifySessionToken(token: string) {
  const key = getSecretKey();
  if (!key) return null;

  try {
    const { payload } = await jwtVerify(token, key);
    return {
      userId: String(payload.userId || payload.sub || payload.id || ""),
      role: String(payload.role || "user"),
      name: String(payload.name || ""),
    };
  } catch {
    return null;
  }
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  const isDashboardRoute = pathname.startsWith("/dashboard");
  const isProtectedApi =
    pathname.startsWith("/api/appointments") ||
    pathname.startsWith("/api/triage-logs") ||
    (pathname.startsWith("/api/services") && req.method !== "GET");

  if (!isDashboardRoute && !isProtectedApi) {
    return NextResponse.next();
  }

  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const user = token ? await verifySessionToken(token) : null;

  if (!user || !user.userId) {
    if (isProtectedApi) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const loginUrl = new URL("/login", req.url);
    loginUrl.searchParams.set("callbackUrl", pathname);
    return NextResponse.redirect(loginUrl);
  }

  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-user-id", user.userId);
  requestHeaders.set("x-user-role", user.role);
  requestHeaders.set("x-user-name", user.name);

  return NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/api/appointments/:path*",
    "/api/triage-logs/:path*",
    "/api/services/:path*",
  ],
};