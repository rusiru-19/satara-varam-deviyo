import crypto from "node:crypto";
import { getAdminDb } from "../firebase/admin.js";
import { decryptWebhook, validateDiscordWebhook } from "./crypto.js";

function severityOf(item) {
  const severity = String(item.severity?.databaseSeverity || "").toUpperCase();
  if (severity === "CRITICAL" || severity === "HIGH") return severity;
  const score = Number.parseFloat(String(item.severity?.score || ""));
  if (Number.isFinite(score) && score >= 9) return "CRITICAL";
  if (Number.isFinite(score) && score >= 7) return "HIGH";
  return "OTHER";
}

function stableId(value) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

export async function enqueueDiscordAlerts({ uid, repository, findings = [] }) {
  const highFindings = findings.flatMap((dependency) =>
    (dependency.vulnerabilities || []).map((vulnerability) => ({
      severity: severityOf(vulnerability),
      advisory: vulnerability.id || vulnerability.aliases?.[0] || "OSV advisory",
      title: vulnerability.summary || "Dependency vulnerability detected",
      packageName: dependency.name || "unknown",
      packageVersion: dependency.version || "unknown",
      ecosystem: dependency.ecosystem || "unknown",
      fixedVersions: vulnerability.fixedVersions || [],
      repository,
    })).filter((item) => item.severity === "HIGH" || item.severity === "CRITICAL")
  );
  if (!highFindings.length) return 0;

  const adminDb = getAdminDb();
  const settingsRef = adminDb.doc(`users/${uid}/settings/discord`);
  const settingsSnap = await settingsRef.get();
  if (!settingsSnap.exists || settingsSnap.data()?.enabled === false || !settingsSnap.data()?.webhook) return 0;

  let created = 0;
  for (const finding of highFindings) {
    const key = stableId([uid, repository, finding.advisory, finding.packageName, finding.packageVersion].join("|"));
    const ref = adminDb.collection("discordAlertJobs").doc(key);
    const result = await adminDb.runTransaction(async (tx) => {
      const existing = await tx.get(ref);
      if (existing.exists) return false;
      tx.create(ref, {
        uid, finding, status: "pending", attempts: 0,
        createdAt: new Date().toISOString(), sentAt: null, lastError: null,
      });
      return true;
    });
    if (result) created += 1;
  }
  return created;
}

export async function sendDiscordTest(uid) {
  const adminDb = getAdminDb();
  const snap = await adminDb.doc(`users/${uid}/settings/discord`).get();
  if (!snap.exists || !snap.data()?.webhook) throw new Error("Save a Discord webhook before sending a test.");
  const webhook = decryptWebhook(snap.data().webhook);
  if (!validateDiscordWebhook(webhook)) throw new Error("Saved Discord webhook is invalid.");
  const response = await fetch(webhook + "?wait=true", {
    method: "POST", redirect: "error",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ content: "🛡️ **Satara Varam Deviyo** — Discord alert connection test successful." }),
  });
  if (!response.ok) throw new Error(`Discord rejected the test message (HTTP ${response.status}).`);
}

export async function processDiscordAlertJobs({ uid = null, limit = 20 } = {}) {
  const adminDb = getAdminDb();
  const snapshot = await adminDb.collection("discordAlertJobs").where("status", "==", "pending").limit(uid ? Math.max(limit * 5, 100) : limit).get();
  const selectedDocs = uid ? snapshot.docs.filter((doc) => doc.data().uid === uid).slice(0, limit) : snapshot.docs;
  let sent = 0;

  for (const jobDoc of selectedDocs) {
    const job = jobDoc.data();
    try {
      const settingsSnap = await adminDb.doc(`users/${job.uid}/settings/discord`).get();
      const settings = settingsSnap.data();
      if (!settingsSnap.exists || !settings?.webhook || settings.enabled === false) {
        await jobDoc.ref.update({ status: "skipped", lastError: "Discord alerts are not configured or enabled." });
        continue;
      }
      const webhook = decryptWebhook(settings.webhook);
      if (!validateDiscordWebhook(webhook)) throw new Error("Stored Discord webhook is invalid.");
      const finding = job.finding;
      const critical = finding.severity === "CRITICAL";
      const response = await fetch(webhook + "?wait=true", {
        method: "POST", redirect: "error",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: "Satara Varam Deviyo",
          allowed_mentions: { parse: [] },
          embeds: [{
            title: `${finding.severity} · ${String(finding.advisory).slice(0, 200)}`,
            description: String(finding.title).slice(0, 4000),
            color: critical ? 0x9f263c : 0xd18b36,
            fields: [
              { name: "Repository", value: String(finding.repository).slice(0, 1024), inline: false },
              { name: "Package", value: `${finding.packageName}@${finding.packageVersion}`.slice(0, 1024), inline: true },
              { name: "Ecosystem", value: String(finding.ecosystem).slice(0, 1024), inline: true },
              { name: "Fixed version", value: (finding.fixedVersions?.join(", ") || "No fixed version listed").slice(0, 1024), inline: false },
            ],
            footer: { text: "Satara Varam Deviyo · Dependency Security" },
            timestamp: new Date().toISOString(),
          }],
        }),
      });
      if (!response.ok) throw new Error(`Discord webhook returned HTTP ${response.status}`);
      await jobDoc.ref.update({ status: "sent", sentAt: new Date().toISOString(), attempts: (job.attempts || 0) + 1, lastError: null });
      sent += 1;
    } catch (error) {
      const attempts = (job.attempts || 0) + 1;
      await jobDoc.ref.update({
        status: attempts >= 8 ? "failed" : "pending",
        attempts,
        lastError: String(error.message || "Dispatch failed").slice(0, 300),
      });
    }
  }
  return { processed: selectedDocs.length, sent };
}
