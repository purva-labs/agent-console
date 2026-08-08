import { useEffect, useState } from "react";

import {
  ChatExecutionLog,
  ChatUsageSummary,
  CodexAuthStatus,
  CodexUsageStatus,
  GitSshPublicKeyStatus,
  GitSshVerification,
  fetchChatExecutionLogs,
  fetchChatUsageSummary,
  fetchCodexAuthStatus,
  fetchCodexUsageStatus,
  fetchGitSshPublicKey,
  formatDate,
  logoutCodexAuth,
  streamCodexLogin,
  verifyGitSshConnection
} from "@/lib/api";
import { useLocalAuth } from "@/lib/local-auth";

const NUMBER = new Intl.NumberFormat();

export default function AccountPage() {
  const { username, signOut } = useLocalAuth();
  const [auth, setAuth] = useState<CodexAuthStatus | null>(null);
  const [usage, setUsage] = useState<CodexUsageStatus | null>(null);
  const [chatUsage, setChatUsage] = useState<ChatUsageSummary | null>(null);
  const [logs, setLogs] = useState<ChatExecutionLog[]>([]);
  const [devMode, setDevMode] = useState(() => {
    try {
      return window.localStorage.getItem("agent-console.dev-mode") === "true";
    } catch {
      return false;
    }
  });
  const [loginLogs, setLoginLogs] = useState("");
  const [gitKey, setGitKey] = useState<GitSshPublicKeyStatus | null>(null);
  const [gitHost, setGitHost] = useState("github.com");
  const [gitUsername, setGitUsername] = useState("git");
  const [gitVerification, setGitVerification] = useState<GitSshVerification | null>(null);
  const [gitBusy, setGitBusy] = useState(false);
  const [gitMessage, setGitMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    setError(null);
    try {
      const [authResult, usageResult, chatUsageResult, logResult] = await Promise.all([
        fetchCodexAuthStatus(),
        fetchCodexUsageStatus(),
        fetchChatUsageSummary(),
        fetchChatExecutionLogs({ limit: devMode ? 1000 : 20 })
      ]);
      setAuth(authResult);
      setUsage(usageResult);
      setChatUsage(chatUsageResult);
      setLogs(logResult);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Unable to load account status");
    }
  }

  useEffect(() => {
    void refresh();
    void loadGitKey();
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem("agent-console.dev-mode", String(devMode));
    } catch {
      // Keep the toggle session-local when browser storage is unavailable.
    }
    void refresh();
  }, [devMode]); // eslint-disable-line react-hooks/exhaustive-deps

  async function loadGitKey() {
    try {
      setGitKey(await fetchGitSshPublicKey());
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Unable to load Git SSH key");
    }
  }

  async function copyGitKey() {
    if (!gitKey?.publicKey) return;
    try {
      await navigator.clipboard.writeText(gitKey.publicKey);
      setGitMessage("Public key copied. Add it to your Git provider, then verify the connection.");
    } catch {
      setGitMessage("Clipboard access was unavailable. Copy the public key manually.");
    }
  }

  async function verifyGitConnection() {
    if (gitBusy) return;
    setGitBusy(true);
    setGitMessage(null);
    try {
      const result = await verifyGitSshConnection(gitHost.trim() || "github.com", gitUsername.trim() || "git");
      setGitVerification(result);
      setGitMessage(result.message);
    } catch (verifyError) {
      setError(verifyError instanceof Error ? verifyError.message : "Unable to verify Git connection");
    } finally {
      setGitBusy(false);
    }
  }

  async function login() {
    setBusy(true);
    setError(null);
    setLoginLogs("");
    try {
      await streamCodexLogin((event) => {
        if (event.type === "log") setLoginLogs((current) => current + event.chunk);
        if (event.type === "done") setLoginLogs(event.logs);
      });
      await refresh();
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : "Unable to start Codex login");
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    setBusy(true);
    try {
      setAuth(await logoutCodexAuth());
      setUsage(null);
    } catch (logoutError) {
      setError(logoutError instanceof Error ? logoutError.message : "Unable to log out");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-muted">Settings</p>
          <h1 className="mt-1 text-2xl font-semibold text-[color:var(--text-main)]">Account and usage</h1>
          <p className="mt-1 text-sm text-muted">Local user: {username ?? "Agent Console User"}</p>
        </div>
        <div className="flex gap-2">
          <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-amber/25 px-3 py-2 text-sm text-muted">
            <input type="checkbox" checked={devMode} onChange={(event) => setDevMode(event.target.checked)} className="accent-amber" />
            Dev mode
          </label>
          <button onClick={() => void refresh()} className="rounded-lg border border-amber/25 px-4 py-2 text-sm">Refresh</button>
          <button onClick={signOut} className="rounded-lg border border-amber/25 px-4 py-2 text-sm">Lock UI</button>
        </div>
      </header>

      {error && <p className="rounded-lg border border-red-400/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">{error}</p>}

      <section className="grid gap-4 md:grid-cols-2">
        <article className="border border-amber/15 bg-black/30 p-5">
          <p className="text-xs uppercase tracking-[0.18em] text-muted">Codex CLI</p>
          <h2 className="mt-2 text-xl font-semibold text-[color:var(--text-main)]">{auth?.loggedIn ? "Connected" : "Not connected"}</h2>
          <p className="mt-2 text-sm text-muted">{auth?.message ?? "Checking authentication status…"}</p>
          {auth?.email && <p className="mt-1 text-sm text-muted">{auth.email}</p>}
          <div className="mt-4 flex gap-2">
            {auth?.loggedIn ? (
              <button disabled={busy} onClick={() => void logout()} className="rounded-lg border border-red-400/35 px-4 py-2 text-sm text-red-200">Log out</button>
            ) : (
              <button disabled={busy} onClick={() => void login()} className="rounded-lg bg-skyline px-4 py-2 text-sm font-semibold text-black">{busy ? "Waiting…" : "Log in"}</button>
            )}
          </div>
          {loginLogs && <pre className="mt-4 max-h-48 overflow-auto whitespace-pre-wrap rounded-lg bg-black/60 p-3 text-xs text-muted">{loginLogs}</pre>}
        </article>

        <article className="border border-amber/15 bg-black/30 p-5">
          <p className="text-xs uppercase tracking-[0.18em] text-muted">Plan status</p>
          <h2 className="mt-2 text-xl font-semibold text-[color:var(--text-main)]">{usage?.planType ?? "Unavailable"}</h2>
          <p className="mt-2 text-sm text-muted">{usage?.message ?? "Usage status appears after the CLI is connected."}</p>
          {usage?.fetchedAt && <p className="mt-2 text-xs text-muted">Updated {formatDate(usage.fetchedAt)}</p>}
        </article>
      </section>

      <section className="border border-amber/15 bg-black/30 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-[0.18em] text-muted">Connect Git</p>
            <h2 className="mt-2 text-xl font-semibold text-[color:var(--text-main)]">
              {gitVerification?.connected ? "Connected" : "SSH repository access"}
            </h2>
            <p className="mt-2 text-sm text-muted">Add this Agent Console SSH key to GitHub or another Git provider, then verify access.</p>
          </div>
          <span className={`rounded-full px-3 py-1 text-xs ${gitVerification?.connected ? "bg-emerald-500/15 text-emerald-200" : "bg-black/45 text-muted"}`}>
            {gitVerification?.connected ? "Connected" : "Not verified"}
          </span>
        </div>

        <div className="mt-4 border border-amber/15 bg-black/35 p-3">
          <p className="text-[10px] uppercase tracking-[0.15em] text-muted">SSH public key</p>
          <pre className="mt-2 max-h-36 overflow-auto whitespace-pre-wrap break-all font-[var(--font-mono)] text-xs text-[color:var(--text-main)]">
            {gitKey?.publicKey ?? "Loading SSH key..."}
          </pre>
          {gitKey?.fingerprint && <p className="mt-2 text-xs text-muted">Fingerprint: {gitKey.fingerprint}</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => void copyGitKey()} disabled={!gitKey?.publicKey} className="btn-primary px-4 py-2 text-sm disabled:opacity-50">Copy public key</button>
            <button type="button" onClick={() => void loadGitKey()} className="btn-ghost px-4 py-2 text-sm">Refresh key</button>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_10rem_auto] sm:items-end">
          <label className="text-xs text-muted">Git host
            <input value={gitHost} onChange={(event) => setGitHost(event.target.value)} className="mt-1 w-full border border-amber/20 bg-black/35 px-3 py-2 text-sm outline-none" placeholder="github.com" />
          </label>
          <label className="text-xs text-muted">SSH username
            <input value={gitUsername} onChange={(event) => setGitUsername(event.target.value)} className="mt-1 w-full border border-amber/20 bg-black/35 px-3 py-2 text-sm outline-none" placeholder="git" />
          </label>
          <button type="button" onClick={() => void verifyGitConnection()} disabled={gitBusy} className="btn-primary px-4 py-2 text-sm disabled:opacity-50">{gitBusy ? "Verifying..." : "Verify connection"}</button>
        </div>
        {gitMessage && <p className="mt-3 text-sm text-muted">{gitMessage}</p>}
        {gitVerification?.logs && <pre className="mt-3 max-h-36 overflow-auto whitespace-pre-wrap border border-amber/10 bg-black/40 p-3 text-xs text-muted">{gitVerification.logs}</pre>}
      </section>

      <section className="border border-amber/15 bg-black/30 p-5">
        <p className="text-xs uppercase tracking-[0.18em] text-muted">Tracked conversations</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Metric label="Requests" value={NUMBER.format(chatUsage?.requestCount ?? 0)} />
          <Metric label="Prompt tokens" value={NUMBER.format(chatUsage?.promptTokens ?? 0)} />
          <Metric label="Completion tokens" value={NUMBER.format(chatUsage?.completionTokens ?? 0)} />
          <Metric label="Rough USD estimate" value={`$${(chatUsage?.costEstimate.usd ?? 0).toFixed(4)}`} />
        </div>
        <p className="mt-3 text-xs text-muted">{chatUsage?.costEstimate.note ?? "Actual billing depends on the selected model and account."}</p>
      </section>

      <section className="border border-amber/15 bg-black/30 p-5">
        <h2 className="text-lg font-semibold text-[color:var(--text-main)]">Recent executions</h2>
        <div className="mt-3 space-y-2">
          {logs.length === 0 ? <p className="text-sm text-muted">No executions recorded yet.</p> : logs.map((log) => (
            <article key={log.id} className="rounded-lg border border-amber/10 bg-black/30 px-3 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                <span>{log.mode.replace("_", " ")} · {log.model ?? "default model"}</span>
                <span>{formatDate(log.createdAt)}</span>
              </div>
              <p className="mt-2 truncate text-sm text-[color:var(--text-main)]">{log.userContent}</p>
              <p className="mt-1 text-xs text-muted">{NUMBER.format(log.totalTokens)} tokens · {log.success ? "completed" : "failed"}</p>
            </article>
          ))}
        </div>
      </section>

      {devMode && (
        <section className="border border-amber/15 bg-black/30 p-5" aria-label="Chat logs">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-[0.18em] text-muted">Developer mode</p>
              <h2 className="mt-1 text-xl font-semibold text-[color:var(--text-main)]">Chat logs</h2>
              <p className="mt-1 text-sm text-muted">Complete stored execution details across all conversations, newest first (up to 1,000 entries).</p>
            </div>
            <button type="button" onClick={() => void refresh()} className="btn-ghost px-4 py-2 text-sm">Refresh logs</button>
          </div>

          <div className="mt-4 max-h-[42rem] space-y-3 overflow-y-auto pr-1">
            {logs.length === 0 ? (
              <p className="border border-amber/10 bg-black/30 px-4 py-5 text-sm text-muted">No chat executions have been recorded yet.</p>
            ) : logs.map((log) => (
              <details key={`dev-${log.id}`} className="border border-amber/12 bg-black/35 p-3">
                <summary className="cursor-pointer text-sm text-[color:var(--text-main)]">
                  {formatDate(log.createdAt)} · {log.mode.replace("_", " ")} · {log.model ?? "default model"} · {log.success ? "completed" : `failed (${log.exitCode})`}
                </summary>
                <div className="mt-3 grid gap-3 xl:grid-cols-2">
                  <div>
                    <p className="text-[10px] uppercase tracking-[0.15em] text-muted">User input</p>
                    <pre className="mt-1 max-h-56 overflow-auto whitespace-pre-wrap break-words bg-black/45 p-3 font-[var(--font-mono)] text-xs leading-5 text-[color:var(--text-main)]">{log.userContent || "No user input captured."}</pre>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-[0.15em] text-muted">Assistant output</p>
                    <pre className="mt-1 max-h-56 overflow-auto whitespace-pre-wrap break-words bg-black/45 p-3 font-[var(--font-mono)] text-xs leading-5 text-[color:var(--text-main)]">{log.assistantContent || "No assistant output captured."}</pre>
                  </div>
                </div>
                <div className="mt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[10px] uppercase tracking-[0.15em] text-muted">Raw execution log</p>
                    <p className="text-[11px] text-muted">{NUMBER.format(log.totalTokens)} tokens · source: {log.tokenSource}</p>
                  </div>
                  <pre className="mt-1 max-h-80 overflow-auto whitespace-pre-wrap break-words bg-black/55 p-3 font-[var(--font-mono)] text-[11px] leading-5 text-muted">{log.rawLogs || "No raw execution output captured."}</pre>
                </div>
              </details>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <article className="rounded-lg border border-amber/10 bg-black/35 px-3 py-3">
      <p className="text-[10px] uppercase tracking-[0.15em] text-muted">{label}</p>
      <p className="mt-1 text-lg font-semibold text-[color:var(--text-main)]">{value}</p>
    </article>
  );
}
