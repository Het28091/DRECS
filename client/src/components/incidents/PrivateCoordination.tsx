"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import api from "@/lib/api";
import { useLiveRefresh } from "@/hooks/useLiveRefresh";
type Message = {
  _id: string;
  senderId: { name: string } | null;
  createdAt: string;
  text: string;
};
const input = "w-full rounded-lg border border-slate-400 bg-white p-2";
export default function PrivateCoordination({
  incidentId,
  personId,
}: {
  incidentId: string;
  personId?: string;
}) {
  const [messages, setMessages] = useState<Message[]>([]),
    [text, setText] = useState(""),
    [error, setError] = useState(""),
    [loadFailed, setLoadFailed] = useState(false),
    [readOnly, setReadOnly] = useState<boolean | null>(null),
    [busy, setBusy] = useState(false);
  const request = useRef({ text: "", key: "" }),
    lock = useRef(false);
  const revision = useRef(0);
  const list = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const load = useCallback(async () => {
    const version = ++revision.current;
    try {
      const { data } = await api.get(`/incidents/${incidentId}/coordination`, {
        params: personId ? { person: personId } : undefined,
      });
      if (version !== revision.current) return;
      setLoadFailed(false);
      setMessages(data.messages);
      setReadOnly(data.readOnly);
    } catch {
      if (version === revision.current) setLoadFailed(true);
    }
  }, [incidentId, personId]);
  useEffect(() => {
    void load();
    return () => { revision.current++; };
  }, [load]);
  useEffect(() => {
    if (follow.current && list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [messages]);
  useLiveRefresh(load, true);
  async function send() {
    if (lock.current || readOnly !== false || !text.trim()) return;
    lock.current = true;
    setBusy(true);
    setError("");
    if (request.current.text !== text)
      request.current = { text, key: crypto.randomUUID() };
    try {
      await api.post(`/incidents/${incidentId}/coordination`, {
        text,
        requestKey: request.current.key,
        personId,
      });
      follow.current = true;
      setText("");
      request.current = { text: "", key: "" };
      await load();
    } catch (e) {
      setError(
        (e as any).response?.data?.message ||
          "Message could not be sent. Retry safely.",
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <section className="space-y-3 rounded-xl border border-slate-300 p-4">
      <h2 className="font-semibold">Private coordination</h2>
      <p className="text-xs text-slate-600">
        Visible to this person and management only. Latest 100 messages.
      </p>
      {error && (
        <p role="alert" className="text-red-700">
          {error}
        </p>
      )}
      {loadFailed && <p role="alert">Unable to refresh messages.{" "}
        <button type="button" className="underline" onClick={() => void load()}>Retry</button>
      </p>}
      <div ref={list} role="log" aria-label="Private messages" className="max-h-80 overflow-auto space-y-3"
        onScroll={({ currentTarget: el }) => {
          follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
        }}>
        {readOnly !== null && !messages.length && <p>No messages yet.</p>}
        {messages.map((m) => (
          <article key={m._id} className="rounded bg-white p-3">
            <p className="text-xs text-slate-600">
              <bdi className="record-name">{m.senderId?.name || "User"}</bdi> ·{" "}
              {new Date(m.createdAt).toLocaleString()}
            </p>
            <p className="whitespace-pre-wrap break-words">{m.text}</p>
          </article>
        ))}
      </div>
      {readOnly === null ? (!loadFailed && <p>Loading messages…</p>) : readOnly ? (
        <p>This conversation is closed.</p>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
          className="space-y-2"
        >
          <label className="block">
            Message
            <textarea
              className={input}
              required
              maxLength={1200}
              value={text}
              onChange={(e) => setText(e.target.value)}
              disabled={busy}
            />
          </label>
          <button
            className="rounded bg-orange-700 text-white px-4 py-2 disabled:opacity-50"
            disabled={busy || !text.trim()}
          >
            Send message
          </button>
        </form>
      )}
    </section>
  );
}
