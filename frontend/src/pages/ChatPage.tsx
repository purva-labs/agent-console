import { FormEvent, KeyboardEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";

import ChatMarkdown from "@/components/ChatMarkdown";
import {
  ChatMessage,
  ChatModelOption,
  ChatMode,
  ChatExecutionLog,
  ChatSession,
  ReasoningEffort,
  createChatSession,
  fetchChatMessages,
  fetchChatExecutionLogs,
  fetchChatModels,
  fetchChatSessions,
  formatDate,
  stopChatMessageStream,
  streamChatMessage,
  updateChatSession
} from "@/lib/api";
import { TOOL_BUILDER_TEMPLATES } from "@/lib/tool-builder-templates";

type SelectableMode = Exclude<ChatMode, "pi_operator">;

const MODES: Array<{ value: SelectableMode; label: string; description: string }> = [
  { value: "general", label: "General", description: "Coding questions, explanations, and everyday technical work." },
  { value: "tool_builder", label: "Tool Builder", description: "Plan, generate, test, and launch a small application." },
  { value: "operator", label: "Operator", description: "Work inside the host paths explicitly allowed by your configuration." }
];

const ALL_REASONING_EFFORTS: ReasoningEffort[] = ["none", "low", "medium", "high", "xhigh", "max", "ultra"];

function displayReasoningEffort(effort: ReasoningEffort): string {
  if (effort === "xhigh") return "Extra high";
  return effort.charAt(0).toUpperCase() + effort.slice(1);
}

export default function ChatPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [models, setModels] = useState<string[]>([]);
  const [defaultModel, setDefaultModel] = useState<string | null>(null);
  const [modelOptions, setModelOptions] = useState<ChatModelOption[]>([]);
  const [reasoningEffort, setReasoningEffort] = useState<ReasoningEffort>("medium");
  const [devMode, setDevMode] = useState(() => {
    try {
      return window.localStorage.getItem("agent-console.dev-mode") === "true";
    } catch {
      return false;
    }
  });
  const [chatLogs, setChatLogs] = useState<ChatExecutionLog[]>([]);
  const [chatLogsLoading, setChatLogsLoading] = useState(false);
  const [draft, setDraft] = useState("");
  const [streamedText, setStreamedText] = useState("");
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const handledNewToken = useRef<string | null>(null);
  const activeId = searchParams.get("chatId") ?? searchParams.get("sessionId");
  const newToken = searchParams.get("new");
  const activeSession = useMemo(
    () => sessions.find((session) => session.id === activeId) ?? null,
    [activeId, sessions]
  );
  const selectedMode = activeSession?.mode === "pi_operator" ? "operator" : activeSession?.mode ?? "general";

  const loadSessions = useCallback(async () => {
    const loaded = await fetchChatSessions();
    setSessions(loaded);
    if (!activeId && !newToken && loaded[0]) {
      setSearchParams({ chatId: loaded[0].id }, { replace: true });
    }
  }, [activeId, newToken, setSearchParams]);

  useEffect(() => {
    Promise.all([loadSessions(), fetchChatModels()])
      .then(([, modelResult]) => {
        setModels(modelResult.models);
        setDefaultModel(modelResult.defaultModel);
        setModelOptions(modelResult.modelOptions ?? []);
      })
      .catch((loadError) => setError(loadError instanceof Error ? loadError.message : "Unable to load Agent Console"));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const createSession = useCallback(async (mode: SelectableMode = "general") => {
    setCreating(true);
    setError(null);
    try {
      const created = await createChatSession(undefined, mode, defaultModel);
      setSessions((current) => [created, ...current.filter((session) => session.id !== created.id)]);
      setSearchParams({ chatId: created.id }, { replace: true });
      setMessages([]);
      setStreamedText("");
      setDraft("");
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : "Unable to create chat");
    } finally {
      setCreating(false);
    }
  }, [defaultModel, setSearchParams]);

  const activeModel = activeSession?.model ?? defaultModel;
  const activeModelOption = modelOptions.find((option) => option.slug === activeModel);
  const supportedReasoningEfforts = activeModelOption?.supportedReasoningEfforts?.length
    ? activeModelOption.supportedReasoningEfforts
    : ALL_REASONING_EFFORTS;

  useEffect(() => {
    if (!activeModelOption) return;
    setReasoningEffort((current) => activeModelOption.supportedReasoningEfforts.includes(current)
      ? current
      : activeModelOption.defaultReasoningEffort);
  }, [activeModelOption]);

  useEffect(() => {
    if (!newToken || handledNewToken.current === newToken || creating) return;
    handledNewToken.current = newToken;
    void createSession();
  }, [createSession, creating, newToken]);

  useEffect(() => {
    if (!activeId) {
      setMessages([]);
      return;
    }
    fetchChatMessages(activeId)
      .then(setMessages)
      .catch((loadError) => setError(loadError instanceof Error ? loadError.message : "Unable to load messages"));
  }, [activeId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streamedText]);

  const loadChatLogs = useCallback(async () => {
    if (!devMode || !activeId) {
      setChatLogs([]);
      return;
    }
    setChatLogsLoading(true);
    try {
      setChatLogs(await fetchChatExecutionLogs({ sessionId: activeId, limit: 50 }));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Unable to load chat logs");
    } finally {
      setChatLogsLoading(false);
    }
  }, [activeId, devMode]);

  useEffect(() => {
    try {
      window.localStorage.setItem("agent-console.dev-mode", String(devMode));
    } catch {
      // Keep developer mode session-local when browser storage is unavailable.
    }
    void loadChatLogs();
  }, [devMode, activeId, loadChatLogs]);

  async function changeMode(mode: SelectableMode) {
    if (!activeSession || busy) return;
    try {
      const updated = await updateChatSession(activeSession.id, { mode });
      setSessions((current) => current.map((session) => session.id === updated.id ? updated : session));
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : "Unable to update mode");
    }
  }

  async function changeModel(model: string) {
    if (!activeSession || busy) return;
    try {
      const updated = await updateChatSession(activeSession.id, { model: model || null });
      setSessions((current) => current.map((session) => session.id === updated.id ? updated : session));
      const nextOption = modelOptions.find((option) => option.slug === model);
      if (nextOption) setReasoningEffort(nextOption.defaultReasoningEffort);
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : "Unable to update model");
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const content = draft.trim();
    if (!activeSession || !content || busy) return;

    setBusy(true);
    setError(null);
    setDraft("");
    setStreamedText("");
    try {
      await streamChatMessage(activeSession.id, content, activeSession.model, [], reasoningEffort, (streamEvent) => {
        if (streamEvent.type === "user_message") {
          setMessages((current) => [...current, streamEvent.message]);
        } else if (streamEvent.type === "assistant_delta") {
          setStreamedText((current) => current + streamEvent.delta);
        } else if (streamEvent.type === "assistant_message") {
          setMessages((current) => [...current, streamEvent.message]);
          setStreamedText("");
          setSessions((current) => current.map((session) => session.id === streamEvent.session.id ? streamEvent.session : session));
        } else if (streamEvent.type === "error") {
          setError(streamEvent.error);
        }
      });
      await loadSessions();
      await loadChatLogs();
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : "Unable to send message");
      setDraft(content);
    } finally {
      setBusy(false);
    }
  }

  function handleComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  }

  async function stop() {
    if (!activeSession) return;
    try {
      await stopChatMessageStream(activeSession.id);
    } catch (stopError) {
      setError(stopError instanceof Error ? stopError.message : "Unable to stop the current response");
    }
  }

  return (
    <main className="flex h-full min-h-[calc(100vh-2.5rem)] min-w-0 flex-col overflow-hidden lg:min-h-0">
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-amber/15 px-2 pb-3 lg:px-4">
        <div className="min-w-0">
          <p className="text-[11px] uppercase tracking-[0.18em] text-muted">Chat</p>
          <h1 className="mt-1 truncate text-xl font-medium text-[color:var(--text-main)]">{activeSession?.title ?? "New chat"}</h1>
        </div>
        <div className="flex items-center gap-2">
          <label className="flex cursor-pointer items-center gap-2 rounded-full border border-amber/20 bg-black/35 px-3 py-1 text-xs text-muted">
            <input type="checkbox" checked={devMode} onChange={(event) => setDevMode(event.target.checked)} className="accent-amber" />
            Dev mode
          </label>
          <span className="rounded-full bg-black/45 px-3 py-1 text-xs text-muted">{busy ? "Working" : "Ready"}</span>
          <button type="button" onClick={() => void createSession(selectedMode)} disabled={creating} className="btn-ghost px-3 py-1.5 text-xs">
            {creating ? "Creating..." : "New chat"}
          </button>
        </div>
      </header>

      <section className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="min-w-0 flex-1 overflow-x-hidden overflow-y-auto px-2 pb-4 pt-5 lg:px-4">
          {!activeSession && !creating ? (
            <div className="flex h-full min-h-[46vh] flex-col items-center justify-center text-center">
              <h2 className="text-4xl font-medium tracking-tight text-[color:var(--text-main)] md:text-5xl">What can I help with?</h2>
              <p className="mt-3 max-w-2xl text-sm text-muted">Start a chat and choose the mode, model, and complexity below.</p>
              <button type="button" onClick={() => void createSession()} className="btn-primary mt-5 px-5 py-2.5 text-sm">Start a chat</button>
            </div>
          ) : messages.length === 0 && !streamedText && !busy ? (
            <div className="flex h-full min-h-[46vh] flex-col items-center justify-center text-center">
              <h2 className="text-4xl font-medium tracking-tight text-[color:var(--text-main)] md:text-5xl">
                {selectedMode === "tool_builder" ? "What should we build?" : "What can I help with?"}
              </h2>
              <p className="mt-3 max-w-2xl text-sm text-muted">{MODES.find((mode) => mode.value === selectedMode)?.description}</p>
            </div>
          ) : (
            <div className="mx-auto w-full max-w-4xl space-y-4">
              {messages.filter((message) => message.role !== "system").map((message) => (
                <div key={message.id} className={`flex w-full ${message.role === "user" ? "justify-end" : "justify-start"}`}>
                  <article className={`min-w-0 max-w-[88%] px-3 py-2.5 ${message.role === "user" ? "rounded-3xl bg-amber/15" : ""}`}>
                    <ChatMarkdown content={message.content} isUser={message.role === "user"} />
                  </article>
                </div>
              ))}
              {streamedText && (
                <div className="flex w-full justify-start"><article className="min-w-0 max-w-[88%] px-3 py-2.5"><ChatMarkdown content={streamedText} /></article></div>
              )}
              {busy && !streamedText && <p className="px-3 text-sm text-muted">Thinking...</p>}
              <div ref={bottomRef} />
            </div>
          )}
        </div>

        {devMode && (
          <section className="shrink-0 border-t border-amber/15 bg-black/35 px-3 py-3 lg:px-4" aria-label="Chat logs">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-[color:var(--text-main)]">Chat logs</h2>
                <p className="text-xs text-muted">Execution details for this conversation only.</p>
              </div>
              <button type="button" onClick={() => void loadChatLogs()} disabled={chatLogsLoading || !activeId} className="btn-ghost px-3 py-1.5 text-xs disabled:opacity-50">
                {chatLogsLoading ? "Refreshing..." : "Refresh"}
              </button>
            </div>
            <div className="mt-2 max-h-52 space-y-2 overflow-y-auto pr-1">
              {chatLogs.length === 0 ? (
                <p className="border border-amber/10 bg-black/30 px-3 py-3 text-xs text-muted">{chatLogsLoading ? "Loading chat logs..." : "No executions recorded for this chat yet."}</p>
              ) : chatLogs.map((log) => (
                <details key={log.id} className="border border-amber/10 bg-black/30 px-3 py-2">
                  <summary className="cursor-pointer text-xs text-[color:var(--text-main)]">
                    {formatDate(log.createdAt)} · {log.model ?? "default"} · {log.success ? "completed" : `failed (${log.exitCode})`} · {log.totalTokens} tokens
                  </summary>
                  <p className="mt-2 text-xs text-muted">{log.userContent}</p>
                  <pre className="mt-2 max-h-44 overflow-auto whitespace-pre-wrap break-words bg-black/45 p-2 font-[var(--font-mono)] text-[11px] leading-5 text-muted">{log.rawLogs || "No raw execution output captured."}</pre>
                </details>
              ))}
            </div>
          </section>
        )}

        <form onSubmit={submit} className="shrink-0 border-t border-amber/15 bg-[#0e0d0b]/88 px-2 pb-3 pt-3 backdrop-blur lg:px-4 lg:pb-4">
          <div className="mx-auto w-full max-w-5xl">
            {error && <p className="mb-2 rounded-lg border border-red-400/30 bg-red-500/10 px-3 py-2 text-sm text-red-200">{error}</p>}
            {selectedMode === "tool_builder" && (
              <section className="mb-3" aria-label="Tool Builder templates">
                <div className="mb-2 flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-semibold text-[color:var(--text-main)]">Templates</h2>
                    <p className="text-xs text-muted">Start with a proven build brief, then edit it before sending.</p>
                  </div>
                </div>
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {TOOL_BUILDER_TEMPLATES.map((template) => (
                    <button key={template.id} type="button" onClick={() => setDraft(template.prompt)} disabled={!activeSession || busy} className="min-w-[210px] rounded-2xl border border-amber/15 bg-black/30 p-3 text-left transition hover:border-amber/35 hover:bg-black/45 disabled:opacity-50">
                      <div className="flex flex-wrap gap-1">
                        {template.tags.map((tag) => <span key={`${template.id}-${tag}`} className="rounded-full bg-amber/10 px-2 py-0.5 text-[10px] uppercase tracking-[0.1em] text-muted">{tag}</span>)}
                      </div>
                      <p className="mt-2 text-sm font-medium text-[color:var(--text-main)]">{template.title}</p>
                      <p className="mt-1 text-xs leading-5 text-muted">{template.summary}</p>
                    </button>
                  ))}
                </div>
              </section>
            )}
            <div className="mb-2 flex flex-wrap items-center gap-2">
              {MODES.map((mode) => (
                <button key={mode.value} type="button" onClick={() => void changeMode(mode.value)} disabled={!activeSession || busy} className={`rounded-full px-3 py-1 text-xs font-medium transition ${selectedMode === mode.value ? "bg-amber/20 text-[color:var(--text-main)]" : "bg-black/40 text-muted hover:bg-black/60"} disabled:opacity-50`}>
                  {mode.label}
                </button>
              ))}
              <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
                <label htmlFor="chat-model-select" className="text-[11px] uppercase tracking-[0.14em] text-muted">Model</label>
                <select id="chat-model-select" value={activeSession?.model ?? defaultModel ?? ""} onChange={(event) => void changeModel(event.target.value)} disabled={!activeSession || busy || models.length === 0} className="rounded-full border border-amber/30 bg-black/40 px-3 py-1 text-xs outline-none disabled:opacity-50">
                  {models.map((model) => <option key={model} value={model}>{modelOptions.find((option) => option.slug === model)?.displayName ?? model}</option>)}
                </select>
                <label htmlFor="chat-complexity-select" className="text-[11px] uppercase tracking-[0.14em] text-muted">Complexity</label>
                <select id="chat-complexity-select" value={reasoningEffort} onChange={(event) => setReasoningEffort(event.target.value as ReasoningEffort)} disabled={!activeSession || busy} className="rounded-full border border-amber/30 bg-black/40 px-3 py-1 text-xs outline-none disabled:opacity-50">
                  {supportedReasoningEfforts.map((effort) => <option key={effort} value={effort}>{displayReasoningEffort(effort)}</option>)}
                </select>
              </div>
            </div>
            <div className="flex items-end gap-2 rounded-3xl border border-amber/25 bg-[#1a1813]/90 px-3 py-2 focus-within:border-amber/45">
              <textarea value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={handleComposerKeyDown} rows={2} placeholder="Ask anything" disabled={!activeSession || busy} className="min-h-[52px] flex-1 resize-none bg-transparent px-2 py-2 text-sm outline-none disabled:opacity-50" />
              {busy && <button type="button" onClick={() => void stop()} className="btn-ghost px-4 py-2 text-sm text-red-200">Stop</button>}
              <button type="submit" disabled={!activeSession || busy || !draft.trim()} className="btn-primary px-5 py-2.5 text-sm disabled:opacity-40">Send</button>
            </div>
            <p className="mt-2 text-xs text-muted">Enter to send. Shift + Enter for a new line.</p>
          </div>
        </form>
      </section>
    </main>
  );
}
