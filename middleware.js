import { NextResponse } from "next/server";

const STATIC_EXT_REGEX =
  /\.(js|css|png|jpe?g|gif|svg|ico|webp|json|xml|txt|pdf|woff2?|ttf|eot|map)$/i;

export async function middleware(request) {
  const { pathname } = request.nextUrl;

  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api") ||
    STATIC_EXT_REGEX.test(pathname)
  ) {
    return NextResponse.next();
  }

  const apiUrl =
    process.env.NEXT_PUBLIC_API_URL ||
    process.env.NEXT_PUBLIC_API_BASE_URL ||
    "https://www.inxyme.com/api";

  try {
    const response = await fetch(
      `${apiUrl}/redirects/check?path=${encodeURIComponent(pathname)}`,
      {
        method: "GET",
        signal: AbortSignal.timeout(2000),
      },
    );

    if (response.ok) {
      const result = await response.json();
      if (result?.success && result?.data?.targetUrl) {
        const target = new URL(result.data.targetUrl, request.url);
        const statusCode = result.data.statusCode || 301;
        return NextResponse.redirect(target, statusCode);
      }
    }
  } catch (error) {
    // Ignore redirect check errors so normal page rendering is never blocked
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
