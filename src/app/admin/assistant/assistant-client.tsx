"use client";

import { useState } from "react";
import { Check, Loader2, Mic, MicOff, Send, Sparkles, X } from "lucide-react";
import { btn, inputCls } from "@/components/ui";

const SUGGESTED = [
  "Which tasks are overdue?",
  "Show this week's bookings.",
  "Which customers have pending balances?",
  "How much commission is pending?",
  "Which vendors are assigned to upcoming events?",
  "Which employee converted the most enquiries?",
];

type PendingAction = { logId: string; tool: string; input: Record<string, unknown>; resolved?: "approved" | "rejected" };
type Msg = { role: "user" | "assistant"; text: string; actions?: PendingAction[] };

export function AssistantClient({
  initialConversations,
}: {
  initialConversations: { id: string; title: string | null; messages: Msg[] }[];
}) {
  const [conversations] = useState(initialConversations);
  const [convId, setConvId] = useState<string | undefined>(undefined);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);

  async function send(text: string) {
    const trimmed = text.trim();
    if (!trimmed || loading) return;
    setInput("");
    setMessages((m) => [...m, { role: "user", text: trimmed }]);
    setLoading(true);

    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: trimmed, conversationId: convId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessages((m) => [...m, { role: "assistant", text: data.error || "Failed to get response." }]);
      } else {
        if (data.conversationId) setConvId(data.conversationId);
        setMessages((m) => [...m, { role: "assistant", text: data.reply, actions: data.pendingActions }]);
      }
    } catch {
      setMessages((m) => [...m, { role: "assistant", text: "Network error reaching AI service." }]);
    } finally {
      setLoading(false);
    }
  }

  async function decideAction(msgIdx: number, logId: string, decision: "approved" | "rejected") {
    const res = await fetch("/api/ai/approve", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ logId, decision }),
    });
    if (res.ok) {
      setMessages((prev) =>
        prev.map((m, i) =>
          i === msgIdx
            ? { ...m, actions: m.actions?.map((a) => (a.logId === logId ? { ...a, resolved: decision } : a)) }
            : m,
        ),
      );
    }
  }

  function startVoice() {
    const w = window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown };
    const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SR) {
      alert("Voice input is not supported in this browser.");
      return;
    }
    const rec = new SR() as {
      lang: string;
      onresult: (e: { results: { 0: { 0: { transcript: string } } } }) => void;
      onend: () => void;
      start: () => void;
    };
    rec.lang = "en-IN";
    setListening(true);
    rec.onresult = (e) => setInput(e.results[0][0].transcript);
    rec.onend = () => setListening(false);
    rec.start();
  }

  return (
    <div className="grid gap-6 lg:grid-cols-4">
      <aside className="space-y-4 rounded-lg border border-champagne/60 bg-white p-4">
        <button
          type="button"
          onClick={() => { setConvId(undefined); setMessages([]); }}
          className={`${btn.primary} w-full`}
        >
          <Sparkles className="h-4 w-4" />New Conversation
        </button>
        <div>
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">History</p>
          {conversations.length ? (
            <ul className="space-y-1 text-xs">
              {conversations.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => { setConvId(c.id); setMessages(c.messages); }}
                    className="w-full truncate rounded px-2.5 py-2 text-left hover:bg-ivory"
                  >
                    {c.title || "Conversation"}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-muted">No past conversations yet.</p>
          )}
        </div>
      </aside>

      <section className="flex min-h-[540px] flex-col rounded-lg border border-champagne/60 bg-white lg:col-span-3">
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {messages.length === 0 ? (
            <div className="space-y-4 py-6">
              <div className="flex items-center gap-2 text-royal">
                <Sparkles className="h-5 w-5 text-gold-600" />
                <h2 className="font-heading text-xl font-semibold">Ask SMS Party Hall AI</h2>
              </div>
              <p className="text-sm text-muted">
                Query live enquiries, tasks, hall availability, pending balances, and vendor commissions. State-changing actions require your explicit approval.
              </p>
              <div className="flex flex-wrap gap-2">
                {SUGGESTED.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => send(q)}
                    className="rounded-full border border-champagne bg-ivory px-3 py-1.5 text-xs text-plum hover:bg-champagne/30"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m, idx) => (
              <div key={idx} className={m.role === "user" ? "flex justify-end" : "space-y-2"}>
                <div
                  className={
                    m.role === "user"
                      ? "max-w-xl rounded-lg bg-royal px-4 py-2.5 text-sm text-white"
                      : "max-w-2xl rounded-lg border border-champagne/60 bg-ivory px-4 py-3 text-sm text-plum"
                  }
                >
                  <p className="whitespace-pre-wrap">{m.text}</p>
                </div>
                {m.actions?.map((a) => (
                  <div key={a.logId} className="max-w-xl rounded-lg border border-gold bg-gold/10 p-3 text-xs">
                    <p className="font-semibold text-plum">Action Confirmation Required: {a.tool.replace("_", " ")}</p>
                    <pre className="mt-1 overflow-x-auto text-[11px] text-muted">{JSON.stringify(a.input, null, 2)}</pre>
                    {a.resolved ? (
                      <p className="mt-2 font-medium capitalize text-royal">Status: {a.resolved}</p>
                    ) : (
                      <div className="mt-2 flex gap-2">
                        <button onClick={() => decideAction(idx, a.logId, "approved")} className={`${btn.primary} py-1 text-xs`}>
                          <Check className="h-3.5 w-3.5" />Approve & Execute
                        </button>
                        <button onClick={() => decideAction(idx, a.logId, "rejected")} className={`${btn.secondary} py-1 text-xs`}>
                          <X className="h-3.5 w-3.5" />Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ))
          )}
          {loading && (
            <div className="flex items-center gap-2 text-sm text-muted">
              <Loader2 className="h-4 w-4 animate-spin" />Thinking…
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => { e.preventDefault(); send(input); }}
          className="flex items-center gap-2 border-t border-champagne/40 p-3"
        >
          <button
            type="button"
            onClick={startVoice}
            aria-label="Voice input"
            className="rounded-md border border-plum/15 p-2 text-plum hover:bg-ivory"
          >
            {listening ? <MicOff className="h-4 w-4 text-danger" /> : <Mic className="h-4 w-4" />}
          </button>
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about enquiries, hall availability, balances, or tasks…"
            className={inputCls}
          />
          <button disabled={loading || !input.trim()} className={btn.primary}>
            <Send className="h-4 w-4" />
          </button>
        </form>
      </section>
    </div>
  );
}
