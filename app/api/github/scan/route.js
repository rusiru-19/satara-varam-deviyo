import { NextResponse } from "next/server";
import { scanRepository } from "../../../lib/scanner";
import { requireFirebaseUser } from "../../../lib/firebase/verify-token.js";
import { enqueueDiscordAlerts, processDiscordAlertJobs } from "../../../lib/discord/alerts.js";

export const runtime = "nodejs";

export async function GET(request) {
  const auth = await requireFirebaseUser(request);
  if (auth.response) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const installationId = Number(searchParams.get("installation_id"));
    const repositoryId = Number(searchParams.get("repository_id"));

    if (
      !Number.isSafeInteger(installationId) || installationId <= 0 ||
      !Number.isSafeInteger(repositoryId) || repositoryId <= 0
    ) {
      return NextResponse.json(
        { success: false, error: "Invalid IDs" },
        { status: 400 }
      );
    }

    const result = await scanRepository({ installationId, repositoryId });
    if (result.success) {
      const repositoryName = result.repository?.fullName || result.repository?.name || String(repositoryId);
      try {
        await enqueueDiscordAlerts({
          uid: auth.user.uid,
          repository: repositoryName,
          findings: result.vulnerabilityScan?.findings ?? [],
        });
        // Process immediately after enqueueing. The scheduled worker retries jobs
        // that remain pending if a request is interrupted or Discord is unavailable.
        await processDiscordAlertJobs({ uid: auth.user.uid, limit: 20 });
      } catch (error) {
        // A missing Discord/Firebase Admin configuration must never break a scan.
        console.error("Discord alert processing unavailable:", error.message);
      }
    }
    return NextResponse.json(result);
  } catch (error) {
    console.error("Repository scan failed:", error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Repository scan failed",
      },
      { status: 500 }
    );
  }
}
