"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  authenticatedFetch,
  clearAuthSession,
  getAuthToken,
} from "./lib/firebase/auth-client";
import './ui.css'
const NAV_ITEMS = [
  { id: "overview", label: "Dewalaya", icon: "◈" },
  { id: "repositories", label: "Repositories", icon: "⌘" },
  { id: "findings", label: "Threats", icon: "⌁" },
  { id: "history", label: "Chronicle", icon: "◷" },
  { id: "schedule", label: "Cronjobs", icon: "◴" },
  { id: "settings", label: "Settings", icon: "⚙" },
];

const SEVERITY_ORDER = ["CRITICAL", "HIGH", "MEDIUM", "LOW", "UNKNOWN"];

function severityOf(vulnerability) {
  const label = String(
    vulnerability.severity?.databaseSeverity ||
    vulnerability.severity?.score ||
    ""
  ).toUpperCase();

  if (label.includes("CRITICAL")) return "CRITICAL";
  if (label.includes("HIGH")) return "HIGH";
  if (label.includes("MODERATE") || label.includes("MEDIUM")) return "MEDIUM";
  if (label.includes("LOW")) return "LOW";

  const score = Number.parseFloat(label);
  if (Number.isFinite(score)) {
    if (score >= 9) return "CRITICAL";
    if (score >= 7) return "HIGH";
    if (score >= 4) return "MEDIUM";
    if (score > 0) return "LOW";
  }
  return "UNKNOWN";
}

function formatDate(value) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function Metric({ label, value, detail, icon, accent = false }) {
  return (
    <div className="dg-metric">
      <div className="flex items-center justify-between">
        <span className="dg-muted text-xs font-medium">{label}</span>
        <span className={`dg-metric-icon ${accent ? "dg-accent" : ""}`}>{icon}</span>
      </div>
      <div className="mt-4 text-3xl font-semibold tracking-tight">{value}</div>
      <p className="dg-muted mt-1 text-xs">{detail}</p>
    </div>
  );
}

function SeverityPill({ severity }) {
  return <span className={`dg-severity dg-severity-${severity.toLowerCase()}`}>{severity}</span>;
}

function EmptyState({ title, description }) {
  return (
    <div className="dg-empty">
      <div className="mb-3 text-2xl text-emerald-400">◇</div>
      <h3 className="font-medium text-zinc-100">{title}</h3>
      <p className="dg-muted mt-1 max-w-md text-sm">{description}</p>
    </div>
  );
}

export default function Home() {
  const router = useRouter();
  const [authenticated, setAuthenticated] = useState(false);
  const [user, setUser] = useState(null);
  const [activeTab, setActiveTab] = useState("overview");
  const [installations, setInstallations] = useState([]);
  const [repositories, setRepositories] = useState([]);
  const [selectedInstallation, setSelectedInstallation] = useState("");
  const [selectedRepositories, setSelectedRepositories] = useState([]);
  const [scanResults, setScanResults] = useState([]);
  const [scanHistory, setScanHistory] = useState([]);
  const [loadingAccounts, setLoadingAccounts] = useState(true);
  const [loadingRepos, setLoadingRepos] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [visibility, setVisibility] = useState("all");
  const [severityFilter, setSeverityFilter] = useState("ALL");
  const [scanMode, setScanMode] = useState("all");
  const [scheduleEnabled, setScheduleEnabled] = useState(true);
  const [scheduleDay, setScheduleDay] = useState("MONDAY");
  const [scheduleHour, setScheduleHour] = useState("2");
  const [discordWebhook, setDiscordWebhook] = useState("");
  const [discordConfigured, setDiscordConfigured] = useState(false);
  const [discordEnabled, setDiscordEnabled] = useState(true);
  const [discordLoading, setDiscordLoading] = useState(false);
  const [discordBusy, setDiscordBusy] = useState(false);

  const loadInstallations = useCallback(async () => {
    setLoadingAccounts(true);
    setError("");
    try {
      const response = await authenticatedFetch("/api/github/installations");
      if (!response.ok) throw new Error("Could not load GitHub installations.");
      const data = await response.json();
      setInstallations(data.data ?? []);
      if (!selectedInstallation && data.data?.length) {
        setSelectedInstallation(String(data.data[0].id));
      }
    } catch (err) {
      if (err instanceof Error) setError(err.message);
    } finally {
      setLoadingAccounts(false);
    }
  }, [selectedInstallation]);

  useEffect(() => {
    if (!getAuthToken()) {
      router.replace("/login");
      return;
    }

    setAuthenticated(true);
    try {
      const savedUser = sessionStorage.getItem("firebase_user");
      if (savedUser) setUser(JSON.parse(savedUser));
      const savedSchedule = localStorage.getItem("dg_schedule");
      if (savedSchedule) {
        const settings = JSON.parse(savedSchedule);
        setScheduleEnabled(Boolean(settings.enabled));
        setScheduleDay(settings.day || "MONDAY");
        setScheduleHour(String(settings.hour ?? 2));
        setScanMode(settings.scanMode || "all");
      }
    } catch {
      // Ignore malformed optional browser preferences.
    }
  }, [router]);

  useEffect(() => {
    if (authenticated) loadInstallations();
  }, [authenticated, loadInstallations]);

  useEffect(() => {
    if (!authenticated) return;
    let cancelled = false;
    async function loadDiscord() {
      setDiscordLoading(true);
      try {
        const response = await authenticatedFetch("/api/settings/discord");
        if (!response.ok) throw new Error("Could not load Discord settings.");
        const data = await response.json();
        if (!cancelled) {
          setDiscordConfigured(Boolean(data.configured));
          setDiscordEnabled(data.enabled !== false);
        }
      } catch (err) {
        if (!cancelled) setError(err.message || "Could not load Discord settings.");
      } finally {
        if (!cancelled) setDiscordLoading(false);
      }
    }
    loadDiscord();
    return () => { cancelled = true; };
  }, [authenticated]);

  useEffect(() => {
    if (!selectedInstallation) {
      setRepositories([]);
      setSelectedRepositories([]);
      return;
    }

    const controller = new AbortController();
    async function loadRepositories() {
      setLoadingRepos(true);
      setError("");
      try {
        const response = await authenticatedFetch(
          `/api/github/repositories?installation_id=${encodeURIComponent(selectedInstallation)}`,
          { signal: controller.signal }
        );
        if (!response.ok) throw new Error("Could not load repositories for this installation.");
        const data = await response.json();
        setRepositories(data.repositories ?? []);
        setSelectedRepositories([]);
      } catch (err) {
        if (err instanceof Error && err.name !== "AbortError") setError(err.message);
      } finally {
        if (!controller.signal.aborted) setLoadingRepos(false);
      }
    }

    loadRepositories();
    return () => controller.abort();
  }, [selectedInstallation]);

  const selectedAccount = installations.find(
    (item) => String(item.id) === String(selectedInstallation)
  );

  const allFindings = useMemo(() => scanResults.flatMap((scan) => {
    const packages = scan.result?.vulnerabilityScan?.findings ?? [];
    return packages.flatMap((dependency) => (dependency.vulnerabilities ?? []).map((vulnerability) => ({
      ...vulnerability,
      packageName: dependency.name,
      packageVersion: dependency.version,
      ecosystem: dependency.ecosystem,
      repository: scan.repository?.fullName || scan.result?.repository?.fullName,
      scanId: scan.id,
    })));
  }), [scanResults]);

  const severityCounts = useMemo(() => {
    const counts = { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0, UNKNOWN: 0 };
    allFindings.forEach((finding) => { counts[severityOf(finding)] += 1; });
    return counts;
  }, [allFindings]);

  const filteredRepositories = useMemo(() => repositories.filter((repo) => {
    const matchesSearch = repo.fullName.toLowerCase().includes(search.toLowerCase());
    const matchesVisibility = visibility === "all" || (visibility === "private" ? repo.private : !repo.private);
    return matchesSearch && matchesVisibility;
  }), [repositories, search, visibility]);

  const filteredFindings = useMemo(() => allFindings.filter((finding) =>
    severityFilter === "ALL" || severityOf(finding) === severityFilter
  ), [allFindings, severityFilter]);

  const scannedRepositoryIds = useMemo(
    () => new Set(scanResults.map((scan) => String(scan.repository?.id || scan.result?.repository?.id))),
    [scanResults]
  );

  function toggleRepository(id) {
    setSelectedRepositories((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id]
    );
  }

  function selectVisibleRepositories() {
    const visibleIds = filteredRepositories.map((repo) => repo.id);
    setSelectedRepositories((current) => {
      const allSelected = visibleIds.every((id) => current.includes(id));
      return allSelected
        ? current.filter((id) => !visibleIds.includes(id))
        : [...new Set([...current, ...visibleIds])];
    });
  }

  async function runScans(repositoryList) {
    if (!selectedInstallation || !repositoryList.length || scanning) return;
    setScanning(true);
    setError("");
    setNotice("");
    const completed = [];

    try {
      for (let index = 0; index < repositoryList.length; index += 1) {
        const repo = repositoryList[index];
        setScanProgress(`Scanning ${index + 1} of ${repositoryList.length}: ${repo.fullName}`);
        const startedAt = new Date().toISOString();
        const response = await authenticatedFetch(
          `/api/github/scan?installation_id=${selectedInstallation}&repository_id=${repo.id}`
        );
        const result = await response.json();
        if (!response.ok || !result.success) {
          throw new Error(result.error || `Scan failed for ${repo.fullName}`);
        }

        const record = {
          id: `${repo.id}-${Date.now()}-${index}`,
          repository: { id: repo.id, fullName: repo.fullName },
          result,
          startedAt,
          completedAt: new Date().toISOString(),
          status: result.summary?.totalErrors || result.vulnerabilityScan?.errors?.length ? "partial" : "completed",
        };
        completed.push(record);
        setScanResults((current) => [record, ...current.filter((item) => item.repository.id !== repo.id)]);
        setScanHistory((current) => [record, ...current]);
      }
      setNotice(`Finished scanning ${completed.length} repositor${completed.length === 1 ? "y" : "ies"}.`);
      setActiveTab("overview");
    } catch (err) {
      setError(err instanceof Error ? err.message : "The scan could not be completed.");
      if (completed.length) setNotice(`Completed ${completed.length} scan(s) before the error.`);
    } finally {
      setScanning(false);
      setScanProgress("");
    }
  }

  function saveSchedule() {
    const settings = {
      enabled: scheduleEnabled,
      day: scheduleDay,
      hour: Number(scheduleHour),
      scanMode,
    };
    localStorage.setItem("dg_schedule", JSON.stringify(settings));
    setNotice("Preferences saved in this browser. The weekly server scheduler is not connected yet.");
  }

  async function saveDiscord() {
    setDiscordBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await authenticatedFetch("/api/settings/discord", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ webhookUrl: discordWebhook.trim(), enabled: discordEnabled }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save Discord settings.");
      setDiscordConfigured(true);
      setDiscordWebhook("");
      setNotice("Discord alert settings saved securely.");
    } catch (err) {
      setError(err.message || "Could not save Discord settings.");
    } finally {
      setDiscordBusy(false);
    }
  }

  async function testDiscord() {
    setDiscordBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await authenticatedFetch("/api/settings/discord", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "test" }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Discord test failed.");
      setNotice("Test message sent to your Discord channel.");
    } catch (err) {
      setError(err.message || "Discord test failed.");
    } finally {
      setDiscordBusy(false);
    }
  }

  async function removeDiscord() {
    if (!window.confirm("Remove the saved Discord webhook?")) return;
    setDiscordBusy(true);
    setError("");
    try {
      const response = await authenticatedFetch("/api/settings/discord", { method: "DELETE" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not remove webhook.");
      setDiscordConfigured(false);
      setDiscordWebhook("");
      setNotice("Discord webhook removed.");
    } catch (err) {
      setError(err.message || "Could not remove webhook.");
    } finally {
      setDiscordBusy(false);
    }
  }

  function logout() {
    clearAuthSession();
    router.replace("/login");
  }

  if (!authenticated) return <main className="dg-shell min-h-screen" />;

  const totalDependencies = scanResults.reduce((sum, scan) => sum + (scan.result?.summary?.totalDependencies || 0), 0);
  const totalScanned = scanResults.length;
  const selectedCount = selectedRepositories.length;

  return (
    <main className="dg-shell min-h-screen text-zinc-100">
      <div className="dg-layout">
        <aside className="dg-sidebar">
          <a href="/" className="dg-brand">
            <span className="dg-brand-mark"><i>✦</i><i>✧</i><i>✧</i><i>✦</i></span>
            <span><strong>satara varam</strong><small>DEVIYO · SECURITY</small></span>
          </a>

          <div className="dg-workspace-label">WORKSPACE</div>
          <div className="dg-account-switch">
            <div className="dg-avatar">{(selectedAccount?.account || "G").slice(0, 1).toUpperCase()}</div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{selectedAccount?.account || "GitHub workspace"}</p>
              <p className="dg-muted text-xs">{selectedAccount?.accountType || "Connect an installation"}</p>
            </div>
            <span className="text-zinc-500">⌄</span>
          </div>

          <div className="dg-workspace-label mt-8">MONITOR</div>
          <nav className="space-y-1">
            {NAV_ITEMS.map((item) => (
              <button key={item.id} onClick={() => setActiveTab(item.id)} className={`dg-nav-item ${activeTab === item.id ? "active" : ""}`}>
                <span className="w-5 text-center text-base">{item.icon}</span>{item.label}
                {item.id === "findings" && allFindings.length > 0 && <span className="dg-nav-count">{allFindings.length}</span>}
              </button>
            ))}
          </nav>

          <div className="dg-sidebar-bottom">
            <div className="dg-connection-card">
              <span className="dg-live-dot" />
              <div><p className="text-xs font-medium">GitHub App</p><p className="dg-muted text-[11px]">Connection ready</p></div>
            </div>
            <button onClick={logout} className="dg-nav-item w-full"><span className="w-5">↪</span>Sign out</button>
            <div className="mt-3 truncate px-3 text-[11px] text-zinc-600">{user?.email || "Signed in"}</div>
          </div>
        </aside>

        <section className="dg-main">
          <header className="dg-topbar">
            <div className="flex items-center gap-2 text-xs text-zinc-500"><span>Workspace</span><span>/</span><span className="text-zinc-300">{NAV_ITEMS.find((item) => item.id === activeTab)?.label}</span></div>
            <div className="flex items-center gap-3">
              <span className="hidden text-xs text-zinc-500 sm:inline">Asia/Colombo</span>
              <div className="dg-user-avatar">{(user?.email || "U").slice(0, 1).toUpperCase()}</div>
            </div>
          </header>

          <div className="dg-content">
            {(error || notice) && (
              <div className={`dg-alert ${error ? "dg-alert-error" : "dg-alert-success"}`}>
                <span>{error || notice}</span>
                <button onClick={() => { setError(""); setNotice(""); }} aria-label="Dismiss">×</button>
              </div>
            )}

            {scanning && (
              <div className="dg-scan-banner"><span className="dg-spinner" />{scanProgress || "Scanning repositories..."}</div>
            )}

            {activeTab === "overview" && (
              <>
                <div className="dg-page-heading">
                  <div><p className="dg-eyebrow">Dewalaya</p><h1 className="text-xl font-bold">Satara Varam Devi Pihitay!.</h1><p className="dg-muted mt-2 text-sm text-black">A clear view of the repositories under your protection.</p></div>
                  <button disabled={!repositories.length || scanning} onClick={() => runScans(scanMode === "selected" ? repositories.filter((repo) => selectedRepositories.includes(repo.id)) : repositories)} className="dg-primary-button"><span>↻</span> Scan {scanMode === "selected" ? "selected" : "all"} repositories</button>
                </div>

                <div className="dg-stat-grid">
                  <Metric label="INSTALLATIONS" value={installations.length} detail="Connected GitHub accounts" icon="⌘" />
                  <Metric label="REPOSITORIES" value={repositories.length} detail="Available to this installation" icon="▤" />
                  <Metric label="SCANNED THIS SESSION" value={totalScanned} detail={`${totalDependencies} dependencies inspected`} icon="◷" />
                  <Metric label="VULNERABILITIES" value={allFindings.length} detail="Findings from completed scans" icon="⚑" accent />
                </div>

                <div className="dg-section-grid">
                  <div className="dg-panel">
                    <div className="dg-panel-heading"><div><h2>Vulnerability exposure</h2><p className="dg-muted text-xs">Severity breakdown from this session's scans</p></div><button onClick={() => setActiveTab("findings")} className="dg-text-button">View findings →</button></div>
                    {allFindings.length ? (
                      <div className="space-y-4 pt-5">
                        {SEVERITY_ORDER.filter((level) => level !== "UNKNOWN").map((level) => {
                          const count = severityCounts[level];
                          const width = allFindings.length ? (count / allFindings.length) * 100 : 0;
                          return <div key={level} className="dg-severity-row"><div className="flex w-24 justify-between text-xs"><SeverityPill severity={level} /></div><div className="dg-bar-track"><div className={`dg-bar-fill dg-bar-${level.toLowerCase()}`} style={{ width: `${width}%` }} /></div><span className="w-6 text-right text-xs text-zinc-400">{count}</span></div>;
                        })}
                      </div>
                    ) : <EmptyState title="No scan findings yet" description="Run a repository scan to check exact dependency versions against OSV.dev advisories." />}
                  </div>

                  <div className="dg-panel">
                    <div className="dg-panel-heading"><div><h2>Connected installations</h2><p className="dg-muted text-xs">GitHub App access</p></div><span className="dg-status"><span className="dg-live-dot" />{installations.length} active</span></div>
                    <div className="mt-4 space-y-2">
                      {loadingAccounts ? <p className="dg-muted py-5 text-sm">Loading installations...</p> : installations.length ? installations.map((item) => (
                        <button key={item.id} onClick={() => { setSelectedInstallation(String(item.id)); setActiveTab("repositories"); }} className="dg-installation-row w-full text-left">
                          <span className="dg-avatar">{(item.account || "G").slice(0, 1).toUpperCase()}</span>
                          <span className="min-w-0 flex-1"><strong className="block truncate text-sm">{item.account}</strong><small className="dg-muted">{item.accountType} · {item.repositorySelection} access</small></span>
                          <span className="text-zinc-500">›</span>
                        </button>
                      )) : <EmptyState title="No installations found" description="Install your GitHub App on an account or organization to see repositories here." />}
                    </div>
                  </div>
                </div>

                <div className="dg-panel mt-5">
                  <div className="dg-panel-heading"><div><h2>Recent scan activity</h2><p className="dg-muted text-xs">Results recorded during this browser session</p></div><button onClick={() => setActiveTab("history")} className="dg-text-button">Full history →</button></div>
                  {scanHistory.length ? <div className="dg-table-wrap"><table className="dg-table"><thead><tr><th>REPOSITORY</th><th>DEPENDENCIES</th><th>FINDINGS</th><th>STATUS</th><th>COMPLETED</th></tr></thead><tbody>{scanHistory.slice(0, 5).map((scan) => <tr key={scan.id}><td className="font-medium text-zinc-200">{scan.repository.fullName}</td><td>{scan.result.summary?.totalDependencies ?? 0}</td><td>{scan.result.vulnerabilityScan?.summary?.totalVulnerabilities ?? 0}</td><td><span className="dg-status"><span className="dg-live-dot" />{scan.status}</span></td><td>{formatDate(scan.completedAt)}</td></tr>)}</tbody></table></div> : <EmptyState title="Nothing scanned yet" description="Your recent scan activity will appear here once you run your first scan." />}
                </div>
              </>
            )}

            {activeTab === "repositories" && (
              <>
                <div className="dg-page-heading"><div><p className="dg-eyebrow">YOUR CODEBASE</p><h1>Repositories</h1><p className="dg-muted mt-2 text-sm">Choose repositories and run dependency vulnerability scans.</p></div><button disabled={!selectedRepositories.length || scanning} onClick={() => runScans(repositories.filter((repo) => selectedRepositories.includes(repo.id)))} className="dg-primary-button">↻ Scan selected ({selectedCount})</button></div>
                <div className="dg-toolbar">
                  <select value={selectedInstallation} onChange={(event) => setSelectedInstallation(event.target.value)} className="dg-select">{installations.map((item) => <option key={item.id} value={item.id}>{item.account} · {item.accountType}</option>)}</select>
                  <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search repositories..." className="dg-search" />
                  <select value={visibility} onChange={(event) => setVisibility(event.target.value)} className="dg-select"><option value="all">All repositories</option><option value="private">Private</option><option value="public">Public</option></select>
                </div>
                <div className="dg-panel">
                  <div className="dg-panel-heading"><div><h2>Repository inventory</h2><p className="dg-muted text-xs">{repositories.length} repositories available</p></div><button onClick={selectVisibleRepositories} className="dg-text-button">Select visible</button></div>
                  {loadingRepos ? <div className="py-12 text-center text-sm text-zinc-500">Loading repositories...</div> : filteredRepositories.length ? <div className="dg-repo-list">{filteredRepositories.map((repo) => <div key={repo.id} className="dg-repo-row"><input type="checkbox" checked={selectedRepositories.includes(repo.id)} onChange={() => toggleRepository(repo.id)} className="dg-checkbox" /><div className="dg-repo-icon">{repo.private ? "▣" : "◇"}</div><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium text-zinc-200">{repo.fullName}</p><p className="dg-muted mt-1 text-xs">{repo.defaultBranch || "default branch"} · {repo.language || "Language unknown"}</p></div><span className="dg-tag">{repo.private ? "PRIVATE" : "PUBLIC"}</span>{scannedRepositoryIds.has(String(repo.id)) && <span className="dg-tag dg-tag-green">SCANNED</span>}<a href={repo.url} target="_blank" rel="noreferrer" className="dg-text-button">GitHub ↗</a></div>)}</div> : <EmptyState title="No repositories match" description="Try changing the search or visibility filter, or install the GitHub App on another account." />}
                </div>
              </>
            )}

            {activeTab === "findings" && (
              <>
                <div className="dg-page-heading"><div><p className="dg-eyebrow">RISK MANAGEMENT</p><h1>Vulnerabilities</h1><p className="dg-muted mt-2 text-sm">Known advisories matched against scanned dependency versions.</p></div><span className="dg-tag">{allFindings.length} FINDINGS</span></div>
                <div className="dg-filter-row">{["ALL", ...SEVERITY_ORDER].map((level) => <button key={level} onClick={() => setSeverityFilter(level)} className={`dg-filter-chip ${severityFilter === level ? "active" : ""}`}>{level === "ALL" ? "All severities" : level} {level !== "ALL" && <span>{severityCounts[level]}</span>}</button>)}</div>
                <div className="dg-panel">
                  {filteredFindings.length ? <div className="dg-table-wrap"><table className="dg-table"><thead><tr><th>ADVISORY</th><th>PACKAGE</th><th>SEVERITY</th><th>REPOSITORY</th><th>FIX VERSION</th></tr></thead><tbody>{filteredFindings.map((finding, index) => <tr key={`${finding.id}-${finding.packageName}-${index}`}><td><div className="font-medium text-zinc-200">{finding.id}</div><div className="dg-muted mt-1 max-w-xs truncate text-xs">{finding.summary}</div>{finding.aliases?.slice(0, 2).map((alias) => <span key={alias} className="dg-muted mr-2 text-[10px]">{alias}</span>)}</td><td><div className="font-medium text-zinc-200">{finding.packageName}</div><div className="dg-muted text-xs">{finding.ecosystem} · {finding.packageVersion}</div></td><td><SeverityPill severity={severityOf(finding)} /></td><td>{finding.repository || "—"}</td><td>{finding.fixedVersions?.join(", ") || "No fix listed"}</td></tr>)}</tbody></table></div> : <EmptyState title={allFindings.length ? "No findings at this severity" : "No vulnerability data yet"} description={allFindings.length ? "Choose another severity filter to view matching advisories." : "Scan one or more repositories. Matched OSV advisories will be listed here."} />}
                </div>
              </>
            )}

            {activeTab === "history" && (
              <>
                <div className="dg-page-heading"><div><p className="dg-eyebrow">AUDIT TRAIL</p><h1>Scan history</h1><p className="dg-muted mt-2 text-sm">Review scan outcomes and dependency coverage.</p></div></div>
                <div className="dg-panel">
                  {scanHistory.length ? <div className="dg-table-wrap"><table className="dg-table"><thead><tr><th>REPOSITORY</th><th>BRANCH</th><th>DEPENDENCIES</th><th>VULNERABILITIES</th><th>STATUS</th><th>DATE</th></tr></thead><tbody>{scanHistory.map((scan) => <tr key={scan.id}><td className="font-medium text-zinc-200">{scan.repository.fullName}</td><td>{scan.result.repository?.defaultBranch || "—"}</td><td>{scan.result.summary?.totalDependencies ?? 0}</td><td>{scan.result.vulnerabilityScan?.summary?.totalVulnerabilities ?? 0}</td><td><span className="dg-tag dg-tag-green">{scan.status.toUpperCase()}</span></td><td>{formatDate(scan.completedAt)}</td></tr>)}</tbody></table></div> : <EmptyState title="No scan history yet" description="Scans you run in this browser session will appear here. Persistent Firestore scan history will be connected in the next backend stage." />}
                </div>
              </>
            )}

            {activeTab === "schedule" && (
              <>
                <div className="dg-page-heading"><div><p className="dg-eyebrow">AUTOMATION</p><h1>Scan scheduling</h1><p className="dg-muted mt-2 text-sm">Set your preferred weekly scan policy.</p></div></div>
                <div className="dg-section-grid">
                  <div className="dg-panel">
                    <div className="dg-panel-heading"><div><h2>Weekly scan policy</h2><p className="dg-muted text-xs">Your preferred recurring scan configuration</p></div><span className={`dg-tag ${scheduleEnabled ? "dg-tag-green" : ""}`}>{scheduleEnabled ? "ENABLED" : "PAUSED"}</span></div>
                    <label className="dg-setting-row"><span><strong>Enable weekly scans</strong><small className="dg-muted block">Automatically check your monitored repositories every week.</small></span><input type="checkbox" checked={scheduleEnabled} onChange={(event) => setScheduleEnabled(event.target.checked)} className="dg-toggle" /></label>
                    <div className="dg-setting-row"><span><strong>Scan scope</strong><small className="dg-muted block">Choose which repositories the scheduled job should include.</small></span><select value={scanMode} onChange={(event) => setScanMode(event.target.value)} className="dg-select"><option value="all">All repositories</option><option value="selected">Selected repositories</option></select></div>
                    <div className="dg-setting-row"><span><strong>Day of week</strong><small className="dg-muted block">Preferred day for the weekly run.</small></span><select value={scheduleDay} onChange={(event) => setScheduleDay(event.target.value)} className="dg-select">{["MONDAY","TUESDAY","WEDNESDAY","THURSDAY","FRIDAY","SATURDAY","SUNDAY"].map((day) => <option key={day} value={day}>{day.charAt(0) + day.slice(1).toLowerCase()}</option>)}</select></div>
                    <div className="dg-setting-row"><span><strong>Start hour</strong><small className="dg-muted block">24-hour clock · Asia/Colombo (UTC+05:30).</small></span><select value={scheduleHour} onChange={(event) => setScheduleHour(event.target.value)} className="dg-select">{Array.from({length:24},(_,hour)=><option key={hour} value={hour}>{String(hour).padStart(2,"0")}:00</option>)}</select></div>
                    <div className="mt-5 flex justify-end"><button onClick={saveSchedule} className="dg-primary-button">Save preferences</button></div>
                  </div>
                  <div className="dg-panel">
                    <h2>Scheduler status</h2>
                    <div className="mt-4 rounded-xl border border-amber-900/50 bg-amber-950/20 p-4"><p className="text-sm font-medium text-amber-300">Backend scheduler not connected</p><p className="mt-2 text-xs leading-5 text-amber-100/60">These preferences are saved in this browser for now. A server-side weekly cron and Firestore job worker are required before automatic scans can run.</p></div>
                    <div className="mt-5 space-y-3 text-sm"><div className="flex justify-between"><span className="dg-muted">Timezone</span><span>Asia/Colombo</span></div><div className="flex justify-between"><span className="dg-muted">Preferred schedule</span><span>{scheduleDay.charAt(0) + scheduleDay.slice(1).toLowerCase()} · {String(scheduleHour).padStart(2,"0")}:00</span></div><div className="flex justify-between"><span className="dg-muted">Scope</span><span>{scanMode === "all" ? "All repositories" : "Selected repositories"}</span></div></div>
                  </div>
                </div>
              </>
            )}

            {activeTab === "settings" && (
              <>
                <div className="dg-page-heading"><div><p className="dg-eyebrow">PREFERENCES</p><h1>Settings</h1><p className="dg-muted mt-2 text-sm">Manage your account and connected GitHub workspace.</p></div></div>
                <div className="dg-panel max-w-3xl">
                  <h2>Account</h2>
                  <div className="dg-setting-row"><span><strong>Signed-in email</strong><small className="dg-muted block">Firebase Authentication account</small></span><span className="text-sm text-zinc-300">{user?.email || "Not available"}</span></div>
                  <div className="dg-setting-row"><span><strong>Firebase user ID</strong><small className="dg-muted block">Unique account identifier</small></span><span className="max-w-[220px] truncate font-mono text-xs text-zinc-500">{user?.uid || "—"}</span></div>
                  <div className="dg-setting-row"><span><strong>Connected installations</strong><small className="dg-muted block">GitHub App installations visible to this app</small></span><span className="text-sm">{installations.length}</span></div>
                  <div className="mt-6 flex flex-wrap gap-3"><button onClick={loadInstallations} className="dg-secondary-button">↻ Refresh GitHub data</button><button onClick={logout} className="dg-danger-button">Sign out</button></div>
                </div>
                <div className="dg-panel mt-5 max-w-3xl">
                  <div className="dg-panel-heading">
                    <div><h2>Discord security alerts</h2><p className="dg-muted text-xs">Send HIGH and CRITICAL findings to a private Discord channel.</p></div>
                    <span className={`dg-tag ${discordConfigured ? "dg-tag-green" : ""}`}>{discordConfigured ? "CONNECTED" : "NOT CONNECTED"}</span>
                  </div>
                  <p className="dg-muted mt-4 text-xs leading-5">Create a webhook in Discord channel settings → Integrations → Webhooks, then paste its URL below. The URL is encrypted on the server and is never sent back to this page.</p>
                  <label className="mt-5 block text-xs font-medium text-zinc-300" htmlFor="discord-webhook">Discord webhook URL</label>
                  <input id="discord-webhook" type="password" autoComplete="off" value={discordWebhook} onChange={(event) => setDiscordWebhook(event.target.value)} placeholder={discordConfigured ? "Saved securely · enter a new URL to replace" : "https://discord.com/api/webhooks/..."} className="dg-search mt-2 w-full" />
                  <label className="dg-setting-row mt-3">
                    <span><strong>Send HIGH and CRITICAL alerts</strong><small className="dg-muted block">Only newly detected findings at these severities are queued.</small></span>
                    <input type="checkbox" checked={discordEnabled} onChange={(event) => setDiscordEnabled(event.target.checked)} className="dg-toggle" />
                  </label>
                  <div className="mt-5 flex flex-wrap gap-3">
                    <button disabled={discordBusy || (!discordWebhook.trim() && !discordConfigured)} onClick={saveDiscord} className="dg-primary-button">{discordBusy ? "Saving..." : "Save webhook"}</button>
                    <button disabled={discordBusy || !discordConfigured} onClick={testDiscord} className="dg-secondary-button">Send test message</button>
                    <button disabled={discordBusy || !discordConfigured} onClick={removeDiscord} className="dg-danger-button">Remove</button>
                  </div>
                  {discordLoading && <p className="dg-muted mt-3 text-xs">Loading integration status…</p>}
                </div>
                                <div className="dg-panel mt-5 max-w-3xl"><h2>Platform integrations</h2><div className="dg-setting-row"><span><strong>GitHub App</strong><small className="dg-muted block">Repository metadata and source access</small></span><span className="dg-status"><span className="dg-live-dot" />Connected</span></div><div className="dg-setting-row"><span><strong>OSV.dev</strong><small className="dg-muted block">Open-source vulnerability intelligence</small></span><span className="dg-status"><span className="dg-live-dot" />Available</span></div><div className="dg-setting-row"><span><strong>Firestore persistence</strong><small className="dg-muted block">Saved scans, findings and user preferences</small></span><span className="dg-tag">NOT CONNECTED</span></div></div>
              </>
            )}

            <footer className="dg-footer"><span>SATARA VARAM DEVIYO</span><span>Four guardians. One watchful shield. · GitHub + OSV.dev</span></footer>
          </div>
        </section>
      </div>
    </main>
  );
}
