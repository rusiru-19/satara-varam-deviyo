import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

function serviceAccount() {
  const encoded = process.env.FIREBASE_ADMIN_SERVICE_ACCOUNT_BASE64;
  if (!encoded) throw new Error("Missing FIREBASE_ADMIN_SERVICE_ACCOUNT_BASE64");
  return JSON.parse(Buffer.from(encoded, "base64").toString("utf8"));
}

const app = getApps()[0] || initializeApp({ credential: cert(serviceAccount()) });
export const adminDb = getFirestore(app);
