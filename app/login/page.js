"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  createEmailAccount,
  saveAuthSession,
  signInWithEmail,
} from "../lib/firebase/auth-client";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setLoading(true);

    try {
      const result = mode === "login"
        ? await signInWithEmail(email, password)
        : await createEmailAccount(email, password);

      saveAuthSession(result);
      router.replace("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#090b0a] px-6 py-16 text-white flex items-center justify-center">
      <div className="w-full max-w-md">
        <div className="mb-8">
          <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-400/10 text-emerald-300 font-bold">DG</div>
          <p className="text-xs font-semibold tracking-[0.22em] text-emerald-400">DEPENDENCY GUARDIAN</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight">{mode === "login" ? "Welcome back" : "Create your account"}</h1>
          <p className="mt-2 text-sm text-zinc-400">
            {mode === "login" ? "Sign in to manage your GitHub dependency scans." : "Create an account to start monitoring your repositories."}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6 shadow-2xl">
          <div>
            <label htmlFor="email" className="mb-2 block text-sm text-zinc-300">Email address</label>
            <input id="email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-4 py-3 text-sm outline-none transition focus:border-emerald-500" />
          </div>
          <div>
            <label htmlFor="password" className="mb-2 block text-sm text-zinc-300">Password</label>
            <input id="password" type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} minLength={6} required value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 6 characters" className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-4 py-3 text-sm outline-none transition focus:border-emerald-500" />
          </div>

          {error && <p role="alert" className="rounded-lg border border-red-900/70 bg-red-950/40 px-3 py-2 text-sm text-red-300">{error}</p>}

          <button type="submit" disabled={loading} className="w-full rounded-lg bg-emerald-400 px-4 py-3 text-sm font-semibold text-zinc-950 transition hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-60">
            {loading ? "Please wait..." : mode === "login" ? "Sign in" : "Create account"}
          </button>

          <p className="text-center text-sm text-zinc-400">
            {mode === "login" ? "New to Dependency Guardian?" : "Already have an account?"}{" "}
            <button type="button" onClick={() => { setMode(mode === "login" ? "register" : "login"); setError(""); }} className="font-medium text-emerald-400 hover:text-emerald-300">
              {mode === "login" ? "Create account" : "Sign in"}
            </button>
          </p>
        </form>
        <p className="mt-6 text-center text-xs text-zinc-600">Secure authentication powered by Firebase</p>
      </div>
    </main>
  );
}
