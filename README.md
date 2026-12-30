# 🛡️ Satara Varam Deviyo

**Four Guardians. One Watchful Shield.**

Satara Varam Deviyo is a GitHub-based dependency security monitoring platform designed to identify known vulnerabilities in software dependencies.

It connects to GitHub repositories through a GitHub App, analyses dependency lockfiles, checks packages against vulnerability databases, and alerts developers about HIGH and CRITICAL security findings through Discord.

The project takes inspiration from the four mythical guardian deities of Sri Lanka, representing protection, vigilance and security.

---

## ✨ Features

### 🔐 GitHub Integration
- GitHub App authentication using installation tokens.
- Connect personal GitHub accounts and organizations.
- Retrieve installed repositories.
- Access repository metadata and dependency lockfiles.
- Support private and public repositories.

### 🔍 Dependency Scanning
- Automatically detect supported dependency ecosystems.
- Extract package names and installed versions.
- Identify direct and transitive dependencies where supported.
- Analyse dependency manifests and lockfiles.
- Check known vulnerabilities using [OSV.dev](https://osv.dev/).

### 🚨 Vulnerability Detection
- Identify known security vulnerabilities.
- Display CVE and GHSA advisory identifiers where available.
- Report vulnerability severity.
- Show affected package versions.
- Display available fixed versions.
- Identify dependencies that could not be analysed.

### 💬 Discord Notifications
Receive Discord notifications when HIGH or CRITICAL vulnerabilities are detected.

- Secure Discord webhook configuration.
- Encrypted webhook storage using AES-256-GCM.
- Automatic notification job creation.
- Duplicate alert prevention.
- Retry handling for failed notifications.
- Test Discord connection directly from the dashboard.

### 📊 Security Dashboard
- Connected GitHub installations.
- Repository inventory.
- Manual repository scanning.
- Vulnerability overview.
- Scan results and findings.
- Scan history.
- Discord integration settings.

### ⏰ Scheduled Jobs
- Firestore-based notification job queue.
- Server-side notification processing.
- Protected scheduled worker endpoint.
- Vercel Cron integration for retrying pending jobs.

---

## 🧰 Technology Stack

| Technology | Purpose |
|---|---|
| Next.js | Application framework |
| React | User interface |
| JavaScript | Application development |
| Tailwind CSS | Styling |
| GitHub App | Repository integration |
| Octokit | GitHub API communication |
| Firebase Authentication | User authentication |
| Firebase Admin SDK | Server-side Firestore access |
| Cloud Firestore | Discord settings and notification jobs |
| OSV.dev | Vulnerability intelligence |
| Discord Webhooks | Security notifications |
| Vercel Cron | Scheduled job execution |

---

## 🏗️ Architecture

```mermaid
flowchart TD
    A[Developer] --> B[Satara Varam Deviyo Dashboard]
    B --> C[Firebase Authentication]
    B --> D[GitHub App]
    D --> E[GitHub Repositories]
    E --> F[Dependency Scanner]
    F --> G[Lockfile Extraction]
    G --> H[OSV.dev API]
    H --> I[Vulnerability Analysis]
    I --> J{HIGH or CRITICAL?}
    J -->|Yes| K[Firestore Alert Queue]
    J -->|No| L[Dashboard Results]
    K --> M[Discord Alert Worker]
    M --> N[Discord Webhook]
    N --> O[Discord Channel]
    I --> L
```

---

## 📁 Project Structure

```text
satara-varam-deviyo/
│
├── app/
│   ├── api/
│   │   ├── github/
│   │   │   ├── installations/
│   │   │   ├── repositories/
│   │   │   └── scan/
│   │   │
│   │   ├── settings/
│   │   │   └── discord/
│   │   │
│   │   └── jobs/
│   │       └── discord-alerts/
│   │
│   ├── lib/
│   │   ├── github/
│   │   ├── scanner/
│   │   ├── firebase/
│   │   └── discord/
│   │
│   ├── login/
│   ├── globals.css
│   ├── layout.js
│   └── page.js
│
├── docs/
│   ├── firebase-auth-setup.md
│   └── firestore-schema.md
│
├── public/
├── .env.example
├── firestore.rules
├── vercel.json
├── package.json
└── README.md
```

---

## 🚀 Getting Started

### 1. Clone the repository

```bash
git clone https://github.com/rusiru-19/satara-varam-deviyo.git

cd satara-varam-deviyo
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Create a `.env.local` file in the project root.

Start by copying `.env.example`:

```bash
cp .env.example .env.local
```

Configure the following variables:

```env
# Firebase Web Configuration
NEXT_PUBLIC_FIREBASE_API_KEY=
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=
NEXT_PUBLIC_FIREBASE_PROJECT_ID=
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=
NEXT_PUBLIC_FIREBASE_APP_ID=

# GitHub App
GITHUB_APP_ID=
GITHUB_PRIVATE_KEY=

# Application URL
NEXT_PUBLIC_APP_URL=http://localhost:3000

# Firebase Admin SDK
FIREBASE_ADMIN_SERVICE_ACCOUNT_BASE64=

# Discord Webhook Encryption
DISCORD_WEBHOOK_ENCRYPTION_KEY=

# Scheduled Job Security
CRON_SECRET=
```

**Important:** Never commit `.env.local`, Firebase service-account JSON files, GitHub private keys or Discord webhook URLs to Git.

---

## 🔥 Firebase Setup

1. Create a project in [Firebase Console](https://console.firebase.google.com/).
2. Register a Web App.
3. Copy the Firebase configuration values into `.env.local`.
4. Navigate to **Authentication → Sign-in method**.
5. Enable Email/Password authentication.
6. Create a Firebase Admin service account.
7. Download its JSON key.

Encode the service-account JSON file as Base64.

**Windows PowerShell:**

```powershell
[Convert]::ToBase64String(
  [IO.File]::ReadAllBytes("service-account.json")
)
```

**Linux/macOS:**

```bash
base64 -w 0 service-account.json
```

Set the resulting value as:

```env
FIREBASE_ADMIN_SERVICE_ACCOUNT_BASE64=your_base64_value
```

Keep the service-account file private.

---

## 🐙 GitHub App Setup

Create a GitHub App from:

[GitHub Developer Settings](https://github.com/settings/apps)

Configure the following repository permissions:

| Permission | Access |
|---|---|
| Metadata | Read-only |
| Contents | Read-only |
| Pull Requests | Read-only |
| Checks | Read and write |

Subscribe to these events:

- Installation
- Installation repositories
- Push
- Pull request

After creating the GitHub App:

1. Copy the App ID.
2. Generate and download a private key.
3. Install the app on your GitHub account or organization.
4. Select the repositories you want the application to access.
5. Configure `GITHUB_APP_ID` and `GITHUB_PRIVATE_KEY`.

The private key must remain server-side.

---

## 💬 Discord Integration

Satara Varam Deviyo can send Discord notifications for newly detected HIGH and CRITICAL vulnerabilities.

### 1. Generate an encryption key

Run:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Add the generated value to:

```env
DISCORD_WEBHOOK_ENCRYPTION_KEY=your_generated_key
```

### 2. Generate a cron secret

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Configure:

```env
CRON_SECRET=your_generated_secret
```

### 3. Create a Discord webhook

1. Open your Discord server.
2. Navigate to the target channel.
3. Open **Edit Channel → Integrations → Webhooks**.
4. Create a webhook.
5. Copy its URL.

### 4. Connect it to Satara Varam Deviyo

1. Sign in to the application.
2. Navigate to Settings.
3. Find Discord Security Alerts.
4. Paste the webhook URL.
5. Save the configuration.
6. Send a test message.

The webhook is encrypted before being stored in Firestore. It is never returned to the frontend.

### Notification workflow

```text
Repository Scan
      |
      v
Vulnerability Analysis
      |
      v
HIGH / CRITICAL Finding?
      |
      v
Create Alert Job
      |
      v
Discord Alert Worker
      |
      v
Send Discord Embed
      |
      v
Mark Job as Sent
```

Repeated findings are deduplicated using the user, repository, advisory, package and installed version.

---

## ⏰ Scheduled Jobs

The project includes a protected notification worker:

```text
GET /api/jobs/discord-alerts
```

It requires the following authorization header:

```http
Authorization: Bearer YOUR_CRON_SECRET
```

The `vercel.json` configuration schedules the worker daily.

```json
{
  "crons": [
    {
      "path": "/api/jobs/discord-alerts",
      "schedule": "0 0 * * *"
    }
  ]
}
```

The worker processes pending Discord notification jobs and retries unsuccessful deliveries, up to the configured retry limit.

**Note:** This scheduled worker handles Discord notification retries. It does not yet implement automatic weekly repository scanning.

---

## ▶️ Run Locally

After configuring the environment variables:

```bash
npm run dev
```

Open:

```text
http://localhost:3000
```

For a production build:

```bash
npm run build
npm start
```

---

## 🔒 Security Considerations

- GitHub private keys must never be exposed to client-side code.
- Discord webhook URLs are encrypted using AES-256-GCM.
- Discord webhook URLs are restricted to HTTPS Discord webhook endpoints.
- Firebase ID tokens are verified on protected API routes.
- Firestore client rules deny direct client access.
- Scheduled workers require a secret bearer token.
- Discord notification jobs are deduplicated.

**Deployment consideration:** Before enabling access for multiple unrelated users, GitHub App installations must be explicitly associated with Firebase user IDs, and every repository operation must verify installation ownership.

---

## 🗺️ Roadmap

- [x] GitHub App integration
- [x] Firebase Authentication
- [x] Repository discovery
- [x] Dependency extraction
- [x] OSV.dev vulnerability scanning
- [x] Security dashboard
- [x] Discord webhook configuration
- [x] HIGH / CRITICAL alert generation
- [x] Notification job queue
- [x] Scheduled notification retry worker
- [ ] Firestore-backed scan history and findings
- [ ] Weekly automated repository scans
- [ ] Installation ownership enforcement
- [ ] Additional ecosystem-specific scanners
- [ ] GitHub Checks integration
- [ ] Automated pull request security comments
- [ ] Email notifications
- [ ] Security reports and export functionality

---

## 🤝 Contributing

Contributions are welcome!

1. Fork the repository.
2. Create a feature branch.
3. Implement your changes.
4. Test your implementation.
5. Submit a pull request.

Please keep contributions focused, documented and easy to review.

---

## 📜 License

This project is licensed under the MIT License.
See the [LICENSE](LICENSE) file for details.
---

<div align="center">

**SATARA VARAM DEVIYO**


Built to protect the open-source ecosystem. 🛡️

</div>