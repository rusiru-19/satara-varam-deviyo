# Firebase Authentication setup

Dependency Guardian uses Firebase Authentication with the Email/Password provider.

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
