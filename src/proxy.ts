import { NextResponse, type NextRequest } from "next/server";

// Fast local cookie gate (0ms); cryptographic auth + role checks run in Server Component layouts via requireAdmin/requireStaff.
export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const protectedArea = path.startsWith("/admin") || path.startsWith("/vendor") || path.startsWith("/staff");
  if (!protectedArea) return NextResponse.next();

  const hasSessionCookie = request.cookies
    .getAll()
    .some((c) => c.name.startsWith("sb-") && c.name.includes("-auth-token"));

  if (!hasSessionCookie) {
    const login = request.nextUrl.clone();
    login.pathname = "/login";
    login.searchParams.set("next", path);
    return NextResponse.redirect(login);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|webp|ico)$).*)"],
};
