import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import {
  apiLimiter,
  authLimiter,
  attemptLimiter,
  mutationLimiter,
  questionFormatLimiter,
  rateLimitConfigured,
} from "@/lib/rate-limit";

function getClientIp(request: NextRequest) {
  if (process.env.TRUST_CF_PROXY_IP === "true") {
    const cloudflareIp = request.headers.get("cf-connecting-ip");
    if (cloudflareIp) return cloudflareIp.trim();
  }

  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;

  return "unknown";
}

export async function proxy(request: NextRequest) {
  if (!rateLimitConfigured) {
    if (process.env.NODE_ENV === "production") {
      return NextResponse.json(
        { error: "Rate limiting is not configured" },
        { status: 503 },
      );
    }
    return NextResponse.next();
  }

  const pathname = request.nextUrl.pathname;
  const method = request.method.toUpperCase();
  const ip = getClientIp(request);

  let limiter = apiLimiter;
  let key = `api:${ip}`;

  if (
    pathname === "/api/auth/signin" ||
    pathname.startsWith("/api/auth/signin/")
  ) {
    limiter = authLimiter;
    key = `auth:${ip}`;
  } else if (pathname.endsWith("/questions/format")) {
    limiter = questionFormatLimiter;
    key = `question-format:${ip}`;
  } else if (pathname.includes("/attempts/") && pathname.endsWith("/answers")) {
    limiter = attemptLimiter;
    key = `attempt:${ip}:${pathname}`;
  } else if (method !== "GET" && method !== "HEAD" && method !== "OPTIONS") {
    limiter = mutationLimiter;
    key = `mutation:${ip}`;
  }

  if (!limiter) {
    return NextResponse.json(
      { error: "Rate limiting is unavailable" },
      { status: 503 },
    );
  }

  try {
    const { success, limit, remaining, reset } = await limiter.limit(key);

    if (!success) {
      const retryAfter = Math.max(1, Math.ceil((reset - Date.now()) / 1000));
      return NextResponse.json(
        { error: "Too many requests" },
        {
          status: 429,
          headers: {
            "Retry-After": String(retryAfter),
            "X-RateLimit-Limit": String(limit),
            "X-RateLimit-Remaining": "0",
            "X-RateLimit-Reset": String(Math.ceil(reset / 1000)),
          },
        },
      );
    }

    const response = NextResponse.next();
    response.headers.set("X-RateLimit-Limit", String(limit));
    response.headers.set("X-RateLimit-Remaining", String(remaining));
    response.headers.set("X-RateLimit-Reset", String(Math.ceil(reset / 1000)));
    return response;
  } catch {
    return NextResponse.json(
      { error: "Rate limiting is temporarily unavailable" },
      { status: 503 },
    );
  }
}

export const config = {
  matcher: "/api/:path*",
};
