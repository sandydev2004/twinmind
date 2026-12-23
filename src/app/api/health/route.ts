import { NextResponse } from "next/server";
import { getIntegrationReadiness } from "@/lib/env";

export async function GET() {
  const readiness = getIntegrationReadiness();
  return NextResponse.json({
    status: readiness.neonDatabase && readiness.neonAuth ? "operational" : "setup_required",
    timestamp: new Date().toISOString(),
    integrations: readiness,
  });
}
