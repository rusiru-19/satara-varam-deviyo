"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  authenticatedFetch,
  clearAuthSession,
  getAuthToken,
} from "./lib/firebase/auth-client";

export default function Home() {
  const router = useRouter();
  const [authenticated, setAuthenticated] = useState(false);
  const [installations, setInstallations] = useState([]);
  const [repositories, setRepositories] = useState([]);
  const [selectedInstallation, setSelectedInstallation] = useState("");
  const [selectedRepo, setSelectedRepo] = useState("");
  const [loadingAccounts, setLoadingAccounts] = useState(true);
  const [loadingRepos, setLoadingRepos] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!getAuthToken()) {
      router.replace("/login");
      return;
    }

    setAuthenticated(true);
    async function getInstallations() {
      try {
        const res = await authenticatedFetch("/api/github/installations");
        if (!res.ok) throw new Error("Unable to load GitHub accounts.");
        const data = await res.json();
        setInstallations(data.data ?? []);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Something went wrong.");
      } finally {
        setLoadingAccounts(false);
      }
    }
    getInstallations();
  }, [router]);

  useEffect(() => {
    if (!selectedInstallation) {
      setRepositories([]);
      setSelectedRepo("");
      return;
    }

    const controller = new AbortController();
    async function getRepositories() {
      setLoadingRepos(true);
      setRepositories([]);
      setSelectedRepo("");
      setError("");

      try {
        const res = await authenticatedFetch(
          `/api/github/repositories?installation_id=${selectedInstallation}`,
          { signal: controller.signal }
        );
        if (!res.ok) throw new Error("Unable to load repositories.");
        const data = await res.json();
        setRepositories(data.repositories ?? []);
      } catch (err) {
        if (err instanceof Error && err.name !== "AbortError") setError(err.message);
      } finally {
        if (!controller.signal.aborted) setLoadingRepos(false);
      }
    }

    getRepositories();
    return () => controller.abort();
  }, [selectedInstallation]);

  const selectedRepository = repositories.find((repo) => repo.fullName === selectedRepo);

  function logout() {
    clearAuthSession();
    router.replace("/login");
  }

  if (!authenticated) {
    return <main className="min-h-screen bg-zinc-950" />;
  }

  return (
    <main className="min-h-screen bg-zinc-950 px-6 py-12 text-white">
      <div className="mx-auto max-w-3xl">
        <header className="mb-10 flex items-start justify-between gap-4">
          <div>
            <p className="mb-3 text-sm font-medium tracking-widest text-emerald-400">DEPENDENCY GUARDIAN</p>
            <h1 className="text-3xl font-bold tracking-tight">Repository Scanner</h1>
            <p className="mt-2 text-zinc-400">Inspect GitHub dependencies for known vulnerabilities.</p>
          </div>
          <button onClick={logout} className="rounded-lg border border-zinc-700 px-4 py-2 text-sm text-zinc-300 hover:border-zinc-500 hover:text-white">Sign out</button>
        </header>

        <section className="space-y-6 rounded-xl border border-zinc-800 bg-zinc-900 p-6">
          <div>
            <label className="mb-2 block text-sm font-medium text-zinc-300">GitHub account</label>
            <select value={selectedInstallation} onChange={(event) => setSelectedInstallation(event.target.value)} disabled={loadingAccounts || installations.length === 0} className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-4 py-3 text-white outline-none focus:border-emerald-500 disabled:opacity-50">
              <option value="">{loadingAccounts ? "Loading accounts..." : installations.length ? "Select a GitHub account" : "No installations found"}</option>
              {installations.map((installation) => (
                <option key={installation.id} value={installation.id}>{installation.account} ({installation.accountType})</option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-zinc-300">Repository</label>
            <select value={selectedRepo} onChange={(event) => setSelectedRepo(event.target.value)} disabled={!selectedInstallation || loadingRepos} className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-4 py-3 text-white outline-none focus:border-emerald-500 disabled:opacity-50">
              <option value="">{!selectedInstallation ? "Select an account first" : loadingRepos ? "Loading repositories..." : repositories.length ? "Select a repository" : "No repositories found"}</option>
              {repositories.map((repo) => (
                <option key={repo.id} value={repo.fullName}>{repo.fullName} {repo.private ? "(Private)" : "(Public)"}</option>
              ))}
            </select>
          </div>

          {error && <p role="alert" className="text-sm text-red-400">{error}</p>}

          {selectedRepository && (
            <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-4">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-semibold">{selectedRepository.fullName}</h2>
                <span className="text-xs text-emerald-400">Selected</span>
              </div>
              <div className="mt-3 flex flex-wrap gap-3 text-sm text-zinc-400">
                <span>Branch: {selectedRepository.defaultBranch}</span>
                <span>Language: {selectedRepository.language ?? "Unknown"}</span>
                <span>{selectedRepository.private ? "Private" : "Public"}</span>
              </div>
              <a href={selectedRepository.url} target="_blank" rel="noopener noreferrer" className="mt-4 inline-block text-sm text-emerald-400 hover:underline">View on GitHub ↗</a>
            </div>
          )}
        </section>
        <p className="mt-5 text-center text-xs text-zinc-600">Powered by GitHub App integration</p>
      </div>
    </main>
  );
}
