import { useEffect, useState } from "react";

import {
  ChatExecutionLog,
  ChatUsageSummary,
  CodexAuthStatus,
  CodexUsageStatus,
  fetchChatExecutionLogs,
  fetchChatUsageSummary,
  fetchCodexAuthStatus,
  fetchCodexUsageStatus,
  formatDate,
  logoutCodexAuth,
  streamCodexLogin
} from "@/lib/api";
import { useLocalAuth } from "@/lib/local-auth";

const NUMBER = new Intl.NumberFormat();

export default function AccountPage() {
  const { username, signOut } = useLocalAuth();
  const [auth, setAuth] = useState<CodexAuthStatus | null>(null);
  const [usage, setUsage] = useState<CodexUsageStatus | null>(null);
  const [chatUsage, setChatUsage] = useState<ChatUsageSummary | null>(null);
  const [logs, setLogs] = useState<ChatExecutionLog[]>([]);
  const [loginLogs, setLoginLogs] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    setError(null);
    try {
      const [authResult, usageResult, chatUsageResult, logResult] = await Promise.all([
        fetchCodexAuthStatus(),
        fetchCodexUsageStatus(),
        fetchChatUsageSummary(),
        fetchChatExecutionLogs({ limit: 20 })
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
  }, []);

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
