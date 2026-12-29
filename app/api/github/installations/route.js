import { NextResponse } from "next/server";
import { githubApp } from "../../../lib/github/app.js";
import { requireFirebaseUser } from "../../../lib/firebase/verify-token.js";

export async function GET(request) {
  const auth = await requireFirebaseUser(request);
  if (auth.response) return auth.response;

  try {
    const { data } = await githubApp.octokit.request("GET /app/installations", {
      per_page: 100,
    });

    return NextResponse.json({
      status: 200,
      data: data.map((installation) => ({
        id: installation.id,
        account: installation.account?.login,
        accountType: installation.target_type,
        repositorySelection: installation.repository_selection,
        createdAt: installation.created_at,
      })),
    });
  } catch (error) {
    console.error("Failed to fetch GitHub installations:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch GitHub App installations" },
      { status: 500 }
    );
  }
}
