import { NextResponse } from "next/server";
import { getInstallationClient } from "../../../lib/github/installation.js";
import { requireFirebaseUser } from "../../../lib/firebase/verify-token.js";

export async function GET(request) {
  const auth = await requireFirebaseUser(request);
  if (auth.response) return auth.response;

  const id = request.nextUrl.searchParams.get("installation_id");

  if (!id) {
    return NextResponse.json(
      { error: "Missing installation_id query parameter" },
      { status: 400 }
    );
  }

  if (!Number.isSafeInteger(Number(id)) || Number(id) <= 0) {
    return NextResponse.json(
      { error: "Invalid installation_id query parameter" },
      { status: 400 }
    );
  }

  try {
    const octokit = await getInstallationClient(Number(id));
    const repositories = await octokit.paginate(
      "GET /installation/repositories",
      { per_page: 100 },
      (response) => response.data
    );

    return NextResponse.json({
      success: true,
      total: repositories.length,
      repositories: repositories.map((repo) => ({
        id: repo.id,
        name: repo.name,
        fullName: repo.full_name,
        private: repo.private,
        defaultBranch: repo.default_branch,
        url: repo.html_url,
        language: repo.language,
      })),
    });
  } catch (error) {
    console.error("Failed to fetch repositories:", error);
    return NextResponse.json(
      { error: "Failed to fetch repositories" },
      { status: 500 }
    );
  }
}
