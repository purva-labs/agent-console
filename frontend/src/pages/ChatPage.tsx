import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";

import ChatMarkdown from "@/components/ChatMarkdown";
import {
  ChatMessage,
  ChatMode,
  ChatSession,
  createChatSession,
  fetchChatMessages,
  fetchChatModels,
  fetchChatSessions,
  formatDate,
  stopChatMessageStream,
  streamChatMessage,
  updateChatSession
} from "@/lib/api";

type SelectableMode = Exclude<ChatMode, "pi_operator">;

const MODES: Array<{ value: SelectableMode; label: string; description: string }> = [
  { value: "general", label: "General", description: "Coding questions, explanations, and everyday technical work." },
  { value: "tool_builder", label: "Tool Builder", description: "Plan, generate, test, and launch a small application." },
  { value: "operator", label: "Operator", description: "Work inside the host paths explicitly allowed by your configuration." }
];

export default function ChatPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [models, setModels] = useState<string[]>([]);
  const [defaultModel, setDefaultModel] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [streamedText, setStreamedText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const activeId = searchParams.get("sessionId");
  const activeSession = useMemo(
    () => sessions.find((session) => session.id === activeId) ?? null,
    [activeId, sessions]
  );

  const loadSessions = useCallback(async () => {
    const loaded = await fetchChatSessions();
    setSessions(loaded);
    if (!searchParams.get("sessionId") && loaded[0]) {
      setSearchParams({ sessionId: loaded[0].id }, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    Promise.all([loadSessions(), fetchChatModels()])
      .then(([, modelResult]) => {
        setModels(modelResult.models);
        setDefaultModel(modelResult.defaultModel);
      })
      .catch((loadError) => setError(loadError instanceof Error ? loadError.message : "Unable to load Agent Console"));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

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

  async function createSession(mode: SelectableMode = "general") {
    setError(null);
    try {
      const created = await createChatSession(undefined, mode, defaultModel);
      setSessions((current) => [created, ...current]);
      setSearchParams({ sessionId: created.id });
      setMessages([]);
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : "Unable to create chat");
    }
  }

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
      await streamChatMessage(activeSession.id, content, activeSession.model, [], (streamEvent) => {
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
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : "Unable to send message");
      setDraft(content);
    } finally {
      setBusy(false);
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
    <div className="grid min-h-[calc(100vh-5rem)] gap-4 lg:grid-cols-[18rem_minmax(0,1fr)]">
      <aside className="border border-amber/15 bg-black/30 p-3">
        <button className="w-full rounded-lg bg-skyline px-3 py-2 text-sm font-semibold text-black" onClick={() => void createSession()}>
          New chat
        </button>
        <div className="mt-3 space-y-1">
          {sessions.map((session) => (
            <button
              key={session.id}
              onClick={() => setSearchParams({ sessionId: session.id })}
              className={`w-full rounded-lg border px-3 py-2 text-left ${session.id === activeId ? "border-skyline/60 bg-skyline/10" : "border-transparent hover:border-amber/20 hover:bg-white/5"}`}
            >
              <span className="block truncate text-sm text-[color:var(--text-main)]">{session.title}</span>
              <span className="mt-1 block text-[10px] uppercase tracking-wider text-muted">{session.mode.replace("_", " ")} · {formatDate(session.updatedAt)}</span>
            </button>
          ))}
        </div>
      </aside>

      <section className="flex min-w-0 flex-col border border-amber/15 bg-black/25">
        {activeSession ? (
          <>
            <header className="flex flex-wrap items-center gap-3 border-b border-amber/15 px-4 py-3">
              <div className="min-w-0 flex-1">
                <h1 className="truncate text-lg font-semibold text-[color:var(--text-main)]">{activeSession.title}</h1>
                <p className="text-xs text-muted">{MODES.find((mode) => mode.value === activeSession.mode)?.description}</p>
              </div>
              <select value={activeSession.mode === "pi_operator" ? "operator" : activeSession.mode} onChange={(event) => void changeMode(event.target.value as SelectableMode)} className="rounded-lg border border-amber/20 bg-black/60 px-3 py-2 text-sm">
                {MODES.map((mode) => <option key={mode.value} value={mode.value}>{mode.label}</option>)}
              </select>
              <select value={activeSession.model ?? ""} onChange={(event) => void changeModel(event.target.value)} className="max-w-52 rounded-lg border border-amber/20 bg-black/60 px-3 py-2 text-sm">
                <option value="">Default model</option>
                {models.map((model) => <option key={model} value={model}>{model}</option>)}
              </select>
            </header>

            <div className="flex-1 space-y-4 overflow-y-auto px-4 py-5">
              {messages.length === 0 && !streamedText && (
                <div className="mx-auto mt-16 max-w-xl text-center">
                  <h2 className="text-2xl font-semibold text-[color:var(--text-main)]">What do you want to build?</h2>
                  <p className="mt-2 text-sm text-muted">Choose a mode, describe the outcome, and Agent Console will keep the work in this conversation.</p>
                </div>
              )}
              {messages.filter((message) => message.role !== "system").map((message) => (
                <article key={message.id} className={`max-w-4xl rounded-xl border px-4 py-3 ${message.role === "user" ? "ml-auto border-skyline/25 bg-skyline/10" : "border-amber/15 bg-black/35"}`}>
                  <p className="mb-2 text-[10px] uppercase tracking-[0.16em] text-muted">{message.role}</p>
                  <ChatMarkdown content={message.content} isUser={message.role === "user"} />
                </article>
              ))}
              {streamedText && (
                <article className="max-w-4xl rounded-xl border border-amber/15 bg-black/35 px-4 py-3">
                  <p className="mb-2 text-[10px] uppercase tracking-[0.16em] text-muted">assistant</p>
                  <ChatMarkdown content={streamedText} />
                </article>
              )}
              <div ref={bottomRef} />
            </div>

            <form onSubmit={submit} className="border-t border-amber/15 p-4">
              {error && <p className="mb-2 rounded-lg border border-red-400/30 bg-red-500/10 px-3 py-2 text-sm text-red-200">{error}</p>}
              <textarea value={draft} onChange={(event) => setDraft(event.target.value)} rows={4} placeholder="Describe the outcome, constraints, and anything Agent Console should preserve…" className="w-full resize-y rounded-xl border border-amber/20 bg-black/55 px-4 py-3 text-sm outline-none focus:border-skyline/60" />
              <div className="mt-2 flex justify-end gap-2">
                {busy && <button type="button" onClick={() => void stop()} className="rounded-lg border border-red-400/40 px-4 py-2 text-sm text-red-200">Stop</button>}
                <button type="submit" disabled={busy || !draft.trim()} className="rounded-lg bg-skyline px-5 py-2 text-sm font-semibold text-black disabled:opacity-40">{busy ? "Working…" : "Send"}</button>
              </div>
            </form>
          </>
        ) : (
          <div className="m-auto max-w-md p-8 text-center">
            <h1 className="text-2xl font-semibold text-[color:var(--text-main)]">Start with a new conversation</h1>
            <p className="mt-2 text-sm text-muted">General chat, tool building, and scoped operator work share the same clean interface.</p>
            <button className="mt-5 rounded-lg bg-skyline px-4 py-2 font-semibold text-black" onClick={() => void createSession()}>Create chat</button>
          </div>
        )}
      </section>
    </div>
  );
}
