
"use client";

import { useEffect, useState } from "react";


export default function Home() {
  const [installations, setInstallations] = useState([]);
  const [repositories, setRepositories] = useState([]);

  const [selectedInstallation, setSelectedInstallation] = useState("");
  const [selectedRepo, setSelectedRepo] = useState("");

  const [loadingAccounts, setLoadingAccounts] = useState(true);
  const [loadingRepos, setLoadingRepos] = useState(false);

  const [error, setError] = useState("");

  // Fetch GitHub installations
  useEffect(() => {
    async function getInstallations() {
      try {
        const res = await fetch("/api/github/installations");

        if (!res.ok) throw new Error("Failed to fetch accounts");

        const data = await res.json();
        console.log(data.data)
        setInstallations(data.data ?? []);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Something went wrong"
        );
      } finally {
        setLoadingAccounts(false);
      }
    }

    getInstallations();
  }, []);

  // Fetch repositories when account changes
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
        const res = await fetch(
          `/api/github/repositories?installation_id=${selectedInstallation}`,
          { signal: controller.signal }
        );

        if (!res.ok) throw new Error("Failed to fetch repositories");

        const data = await res.json();

        setRepositories(data.repositories ?? []);
      } catch (err) {
        if (err instanceof Error && err.name !== "AbortError") {
          setError(err.message);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoadingRepos(false);
        }
      }
    }

    getRepositories();

    return () => controller.abort();
  }, [selectedInstallation]);

  const selectedRepository = repositories.find(
    (repo) => repo.fullName === selectedRepo
  );

  return (
    <main className="min-h-screen bg-zinc-950 text-white px-6 py-16">
      <div className="mx-auto max-w-3xl">

        {/* Header */}
        <div className="mb-10">
          <p className="text-sm font-medium text-emerald-400 mb-3">
            DEPENDENCY GUARDIAN
          </p>

          <h1 className="text-3xl font-bold tracking-tight">
            Repository Scanner
          </h1>

          <p className="mt-2 text-zinc-400">
            Select a GitHub account and repository to inspect
            its dependencies for known vulnerabilities.
          </p>
        </div>

        {/* Selection */}
        <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-6 space-y-6">

          {/* Account dropdown */}
          <div>
            <label className="mb-2 block text-sm font-medium text-zinc-300">
              GitHub Account
            </label>

            <select
              value={selectedInstallation}
              onChange={(e) => setSelectedInstallation(e.target.value)}
              disabled={loadingAccounts || installations.length === 0}
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-4 py-3 text-white outline-none focus:border-emerald-500 disabled:opacity-50"
            >
              <option value="">
                {loadingAccounts
                  ? "Loading accounts..."
                  : installations.length === 0
                    ? "No installations found"
                    : "Select a GitHub account"}
              </option>

              {installations.map((installation) => (
                <option
                  key={installation.id}
                  value={installation.id}
                >
                  {installation.account} ({installation.accountType})
                </option>
              ))}
            </select>
          </div>

          {/* Repository dropdown */}
          <div>
            <label className="mb-2 block text-sm font-medium text-zinc-300">
              Repository
            </label>

            <select
              value={selectedRepo}
              onChange={(e) => setSelectedRepo(e.target.value)}
              disabled={!selectedInstallation || loadingRepos}
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-4 py-3 text-white outline-none focus:border-emerald-500 disabled:opacity-50"
            >
              <option value="">
                {!selectedInstallation
                  ? "Select an account first"
                  : loadingRepos
                    ? "Loading repositories..."
                    : repositories.length === 0
                      ? "No repositories found"
                      : "Select a repository"}
              </option>

              {repositories.map((repo) => (
                <option key={repo.id} value={repo.fullName}>
                  {repo.fullName} {repo.private ? "(Private)" : "(Public)"}
                </option>
              ))}
            </select>
          </div>

          {/* Error */}
          {error && (
            <p className="text-sm text-red-400">{error}</p>
          )}

          {/* Selected repository */}
          {selectedRepository && (
            <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-4">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-semibold">
                  {selectedRepository.fullName}
                </h2>

                <span className="text-xs text-emerald-400">
                  Selected
                </span>
              </div>

              <div className="mt-3 flex flex-wrap gap-3 text-sm text-zinc-400">
                <span>
                  Branch: {selectedRepository.defaultBranch}
                </span>

                <span>
                  Language: {selectedRepository.language ?? "Unknown"}
                </span>

                <span>
                  {selectedRepository.private ? "Private" : "Public"}
                </span>
              </div>

              <a
                href={selectedRepository.url}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-4 inline-block text-sm text-emerald-400 hover:underline"
              >
                View on GitHub ↗
              </a>
            </div>
          )}

        </div>

        {/* Footer */}
        <p className="mt-5 text-center text-xs text-zinc-600">
          Powered by GitHub App integration
        </p>

      </div>
    </main>
  );
}
