import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

let firestore;

function serviceAccount() {
  const encoded = process.env.FIREBASE_ADMIN_SERVICE_ACCOUNT_BASE64;
  if (!encoded) throw new Error("Firebase Admin service account is not configured.");
  return JSON.parse(Buffer.from(encoded, "base64").toString("utf8"));
}

export function getAdminDb() {
  if (firestore) return firestore;
  const app = getApps()[0] || initializeApp({ credential: cert(serviceAccount()) });
  firestore = getFirestore(app);
  return firestore;
}
