import { NextResponse } from "next/server";
import { processDiscordAlertJobs } from "../../../../lib/discord/alerts.js";

export const runtime = "nodejs";

export async function GET(request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const result = await processDiscordAlertJobs({ limit: 30 });
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    console.error("Discord alert worker failed:", error.message);
    return NextResponse.json({ error: "Alert worker failed." }, { status: 500 });
  }
}
