import { NextResponse } from "next/server";
import { getNeonAuth } from "@/lib/auth/server";
import { isNeonAuthConfigured } from "@/lib/env";

type RouteContext = { params: Promise<{ path: string[] }> };

async function dispatch(
  method: "GET" | "POST" | "PUT" | "DELETE" | "PATCH",
  request: Request,
  context: RouteContext
) {
  if (!isNeonAuthConfigured()) {
    return NextResponse.json(
      {
        error:
          "Neon Managed Better Auth is not configured. Set NEON_AUTH_BASE_URL and NEON_AUTH_COOKIE_SECRET (32+ chars).",
        code: "NEON_AUTH_NOT_CONFIGURED",
      },
      { status: 503 }
    );
  }
  const handlers = getNeonAuth().handler();
  return handlers[method](request, context);
}

export async function GET(request: Request, context: RouteContext) {
  return dispatch("GET", request, context);
}
export async function POST(request: Request, context: RouteContext) {
  return dispatch("POST", request, context);
}
export async function PUT(request: Request, context: RouteContext) {
  return dispatch("PUT", request, context);
}
export async function DELETE(request: Request, context: RouteContext) {
  return dispatch("DELETE", request, context);
}
export async function PATCH(request: Request, context: RouteContext) {
  return dispatch("PATCH", request, context);
}
