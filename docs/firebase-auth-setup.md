# Firebase Authentication setup

Satara Varam Deviyo uses Firebase Authentication with the Email/Password provider.

## 1. Create a Firebase web app

1. Open the Firebase console and select the project used by this repository.
2. Open **Authentication -> Sign-in method**.
3. Enable **Email/Password**.
4. Open **Project settings -> General -> Your apps** and create/register a Web app if one does not exist.
5. Copy the web app configuration values into your local environment.

## 2. Configure environment variables

Copy `.env.example` to `.env.local` and fill in the Firebase web app values and existing GitHub App credentials.

The Firebase API key is a web-app identifier and is expected to be public. Firebase security must come from Authentication and server-side authorization, not from hiding this key. Never expose `GITHUB_PRIVATE_KEY` or other GitHub App credentials to browser code.

## 3. Run the app

```bash
npm install
npm run dev
```

Open `http://localhost:3000/login`. Create an account or sign in with an existing email/password account.

## 4. Authentication behavior

- The login page supports account creation and sign-in.
- The Firebase ID token is kept in the current browser tab's session storage.
- The dashboard redirects unauthenticated visitors to `/login`.
- GitHub installations, repository listing, and scan API routes require a valid Firebase ID token in the Authorization bearer header.
- The API verifies tokens with Firebase Identity Toolkit before serving requests.
- Signing out clears the browser session.

## Important security notes

- Configure Firebase Authentication's authorized domains for your deployed hostname.
- Use HTTPS in production.
- Do not commit `.env.local` or private key files.
- Firestore client rules remain deny-all. Firestore access should be implemented through trusted server code with owner checks.
- This initial authentication layer identifies the signed-in Firebase user. The next authorization step is to link each GitHub App installation to that Firebase UID and verify installation ownership before allowing repository scans.
- The browser session uses an ID token and currently signs the user out when the token expires; refresh-token rotation and secure server cookies can be added as a later hardening step.


## Discord HIGH / CRITICAL alerts

1. In Firebase Console, create a service account for the project and download its JSON key.
2. Base64-encode the complete JSON file and set it as `FIREBASE_ADMIN_SERVICE_ACCOUNT_BASE64`. In Windows PowerShell, run `[Convert]::ToBase64String([IO.File]::ReadAllBytes("service-account.json"))`; on Linux/macOS, run `base64 -w 0 service-account.json`. Do not commit the JSON key.
3. Generate a 32-byte encryption key with `openssl rand -base64 32` and set `DISCORD_WEBHOOK_ENCRYPTION_KEY`.
4. Set a long random `CRON_SECRET` for the retry worker.
5. Deploy the application with these environment variables, then open **Settings → Discord security alerts**.
6. In Discord, open the target channel's **Edit Channel → Integrations → Webhooks**, create a webhook, copy its URL and paste it into the app. Save it, then use **Send test message**.
7. A completed repository scan queues only newly detected HIGH and CRITICAL findings. The server sends an embed with repository, advisory, package, installed version and known fixed versions. Jobs are deduplicated per user/repository/advisory/package/version.

The webhook is encrypted with AES-256-GCM in Firestore and is never returned to the browser. Only HTTPS Discord webhook endpoints are accepted. The worker at `/api/jobs/discord-alerts` retries pending jobs; protect it with the `CRON_SECRET` bearer header. The included `vercel.json` schedules a daily retry on Vercel. On other hosts, configure an equivalent cron request.

Install dependencies after pulling:

```bash
npm install
```

**Important:** This notification pipeline uses Firebase Admin SDK and therefore requires the service-account and encryption environment variables above. Keep them private and rotate them if exposed.
