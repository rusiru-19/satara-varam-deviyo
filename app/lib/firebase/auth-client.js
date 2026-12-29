const API_KEY = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;

async function authenticate(action, email, password) {
  if (!API_KEY) {
    throw new Error("Firebase is not configured. Add NEXT_PUBLIC_FIREBASE_API_KEY to .env.local.");
  }

  const response = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:${action}?key=${API_KEY}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: email.trim(),
        password,
        returnSecureToken: true,
      }),
    }
  );

  const data = await response.json();

  if (!response.ok) {
    const code = data?.error?.message;
    const messages = {
      EMAIL_NOT_FOUND: "No account exists with this email address.",
      INVALID_LOGIN_CREDENTIALS: "Email or password is incorrect.",
      INVALID_PASSWORD: "Email or password is incorrect.",
      USER_DISABLED: "This account has been disabled.",
      EMAIL_EXISTS: "An account already exists with this email.",
      WEAK_PASSWORD: "Use a stronger password (at least 6 characters).",
      INVALID_EMAIL: "Enter a valid email address.",
      TOO_MANY_ATTEMPTS_TRY_LATER: "Too many attempts. Try again later.",
    };
    throw new Error(messages[code] || "Authentication failed. Check your details and try again.");
  }

  return data;
}

export function signInWithEmail(email, password) {
  return authenticate("signInWithPassword", email, password);
}

export function createEmailAccount(email, password) {
  return authenticate("signUp", email, password);
}

export function saveAuthSession(data) {
  if (typeof window === "undefined") return;
  sessionStorage.setItem("firebase_id_token", data.idToken);
  sessionStorage.setItem("firebase_refresh_token", data.refreshToken);
  sessionStorage.setItem("firebase_user", JSON.stringify({
    uid: data.localId,
    email: data.email,
  }));
}

export function getAuthToken() {
  if (typeof window === "undefined") return null;
  return sessionStorage.getItem("firebase_id_token");
}

export function clearAuthSession() {
  if (typeof window === "undefined") return;
  sessionStorage.removeItem("firebase_id_token");
  sessionStorage.removeItem("firebase_refresh_token");
  sessionStorage.removeItem("firebase_user");
}

export async function authenticatedFetch(url, options = {}) {
  const token = getAuthToken();
  const headers = new Headers(options.headers || {});
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const response = await fetch(url, { ...options, headers });
  if (response.status === 401 && typeof window !== "undefined") {
    clearAuthSession();
    window.location.assign("/login");
  }
  return response;
}
