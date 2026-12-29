import { NextResponse } from "next/server";
import { requireFirebaseUser } from "../../../lib/firebase/verify-token.js";
import { getAdminDb } from "../../../lib/firebase/admin.js";
import { encryptWebhook, validateDiscordWebhook } from "../../../lib/discord/crypto.js";
import { sendDiscordTest } from "../../../lib/discord/alerts.js";

export const runtime = "nodejs";

export async function GET(request) {
  const auth = await requireFirebaseUser(request);
  if (auth.response) return auth.response;
  try {
    const snap = await getAdminDb().doc(`users/${auth.user.uid}/settings/discord`).get();
    return NextResponse.json({ configured: Boolean(snap.exists && snap.data()?.webhook), enabled: snap.exists ? snap.data()?.enabled !== false : true });
  } catch (error) {
    console.error("Discord settings read failed:", error.message);
    return NextResponse.json({ error: "Discord settings are unavailable." }, { status: 503 });
  }
}

export async function POST(request) {
  const auth = await requireFirebaseUser(request);
  if (auth.response) return auth.response;
  try {
    const body = await request.json();
    if (body.action === "test") {
      await sendDiscordTest(auth.user.uid);
      return NextResponse.json({ success: true });
    }
    const settingsRef = getAdminDb().doc(`users/${auth.user.uid}/settings/discord`);
    const webhookUrl = typeof body.webhookUrl === "string" ? body.webhookUrl.trim() : "";
    if (!webhookUrl) {
      const existing = await settingsRef.get();
      if (!existing.exists || !existing.data()?.webhook) {
        return NextResponse.json({ error: "Enter a Discord webhook URL first." }, { status: 400 });
      }
      await settingsRef.set({ enabled: body.enabled !== false, updatedAt: new Date().toISOString() }, { merge: true });
    } else {
      if (!validateDiscordWebhook(webhookUrl)) {
        return NextResponse.json({ error: "Enter a valid HTTPS Discord webhook URL." }, { status: 400 });
      }
      await settingsRef.set({
        webhook: encryptWebhook(webhookUrl),
        enabled: body.enabled !== false,
        updatedAt: new Date().toISOString(),
      }, { merge: true });
    }
    return NextResponse.json({ success: true, configured: true });
  } catch (error) {
    console.error("Discord settings save failed:", error.message);
    return NextResponse.json({ error: error.message || "Could not save Discord settings." }, { status: 400 });
  }
}

export async function DELETE(request) {
  const auth = await requireFirebaseUser(request);
  if (auth.response) return auth.response;
  try {
    await getAdminDb().doc(`users/${auth.user.uid}/settings/discord`).delete();
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Discord settings delete failed:", error.message);
    return NextResponse.json({ error: "Could not remove Discord settings." }, { status: 503 });
  }
}
