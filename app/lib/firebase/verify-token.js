import { NextResponse } from "next/server";

export async function requireFirebaseUser(request) {
  const authorization = request.headers.get("authorization") || "";
  const match = authorization.match(/^Bearer\s+(.+)$/i);

  if (!match) {
    return {
      user: null,
      response: NextResponse.json(
        { success: false, error: "Authentication required" },
        { status: 401 }
      ),
    };
  }

  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  if (!apiKey) {
    console.error("Missing NEXT_PUBLIC_FIREBASE_API_KEY");
    return {
      user: null,
      response: NextResponse.json(
        { success: false, error: "Authentication service is not configured" },
        { status: 500 }
      ),
    };
  }

  try {
    const response = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken: match[1] }),
        cache: "no-store",
      }
    );

    if (!response.ok) {
      return {
        user: null,
        response: NextResponse.json(
          { success: false, error: "Invalid or expired session" },
          { status: 401 }
        ),
      };
    }

    const data = await response.json();
    const account = data.users?.[0];

    if (!account?.localId) {
      return {
        user: null,
        response: NextResponse.json(
          { success: false, error: "Invalid authentication session" },
          { status: 401 }
        ),
      };
    }

    return {
      user: {
        uid: account.localId,
        email: account.email || null,
        emailVerified: Boolean(account.emailVerified),
      },
      response: null,
    };
  } catch (error) {
    console.error("Firebase token verification failed:", error);
    return {
      user: null,
      response: NextResponse.json(
        { success: false, error: "Unable to verify authentication" },
        { status: 503 }
      ),
    };
  }
}
