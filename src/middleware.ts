import { NextResponse } from "next/server";
import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";

const isProtected = createRouteMatcher([
  "/app(.*)",
  "/api/connections(.*)",
  "/api/connect(.*)",
  "/api/overview(.*)",
  "/api/alerts(.*)",
  "/api/usage(.*)",
  "/api/developer(.*)",
  "/api/settings(.*)",
  "/api/admin(.*)",
]);

export default clerkMiddleware(async (auth, req) => {
  if (!isProtected(req)) return;
  const { userId } = await auth();
  if (userId) return;

  if (req.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const url = new URL("/sign-in", req.url);
  url.searchParams.set("redirect_url", req.url);
  return NextResponse.redirect(url);
});

export const config = {
  matcher: ["/((?!_next|.*\\..*).*)", "/(api|trpc)(.*)"],
};
