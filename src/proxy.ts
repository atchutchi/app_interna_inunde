import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

export async function proxy(request: NextRequest) {
  if (process.env.INUNDE_DEPOSIT_ONLY === "1") {
    const path = request.nextUrl.pathname;
    if (path === "/") return NextResponse.redirect(new URL("/depositos", request.url));
    if (path !== "/depositos" && !path.startsWith("/depositos/")) return new NextResponse("Não encontrado", {status: 404});
  }
  return await updateSession(request);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
