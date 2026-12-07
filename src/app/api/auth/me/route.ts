

// import { NextResponse } from "next/server";
// import { getCurrentUser } from "@/lib/auth";

// export async function GET() {
//   const user = await getCurrentUser();
//   if (!user) {
//     return NextResponse.json({ user: null }, { status: 401 });
//   }
//   return NextResponse.json({ user });
// }



import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getCurrentUser } from "@/lib/auth";

export async function GET() {
  const cookieStore = await cookies();
  const token = cookieStore.get("clinic_session")?.value;
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json(
      {
        user: null,
        hasCookie: Boolean(token),
        hasAuthSecret: Boolean(process.env.AUTH_SECRET),
        hasJwtSecret: Boolean(process.env.JWT_SECRET),
      },
      { status: 401 }
    );
  }
  return NextResponse.json({ user });
}