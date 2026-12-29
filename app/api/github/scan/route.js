import { NextResponse } from "next/server";
import { scanRepository } from "../../../lib/scanner";
import { requireFirebaseUser } from "../../../lib/firebase/verify-token.js";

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
