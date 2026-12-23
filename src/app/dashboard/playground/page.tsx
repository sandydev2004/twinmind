"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  Mic,
  MicOff,
  Paperclip,
  Plus,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { MarkdownMessage } from "@/components/chat/markdown-message";
import { AGENT_LIST } from "@/lib/agents/registry";
import type { AgentType, Conversation, DigitalTwin, SourceReference } from "@/lib/types/database";

interface ChatItem {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: SourceReference[];
  feedback?: "up" | "down" | null;
  tokens?: number;
  costUsd?: number;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function PlaygroundInner() {
  const searchParams = useSearchParams();
  const initialTwinId = searchParams.get("twinId") || "";
  const initialAgent = (searchParams.get("agent") as AgentType | null) || "";

  const [twins, setTwins] = useState<DigitalTwin[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [historyQuery, setHistoryQuery] = useState("");
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [selectedTwinId, setSelectedTwinId] = useState(initialTwinId);
  const [selectedAgent, setSelectedAgent] = useState<string>(initialAgent);
  const [language, setLanguage] = useState<"auto" | "en" | "hi">("auto");
  const [messages, setMessages] = useState<ChatItem[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Attachment context
  const [attachmentName, setAttachmentName] = useState("");
  const [attachmentText, setAttachmentText] = useState("");
  const fileRef = useRef<HTMLInputElement | null>(null);

  // Voice (Web Speech API with graceful fallback)
  const [voiceSupported, setVoiceSupported] = useState({ stt: false, tts: false });
  const [listening, setListening] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceUri, setSelectedVoiceUri] = useState("");
  const recRef = useRef<SpeechRecognitionInstance | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const win = window as unknown as Record<string, unknown>;
    const stt = Boolean(win.SpeechRecognition || win.webkitSpeechRecognition);
    const tts = typeof window !== "undefined" && "speechSynthesis" in window;
    setVoiceSupported({ stt, tts });
    if (tts) {
      const loadVoices = () => {
        const list = window.speechSynthesis.getVoices();
        setVoices(list);
      };
      loadVoices();
      window.speechSynthesis.onvoiceschanged = loadVoices;
    }

    Promise.all([
      fetch("/api/twins").then((r) => (r.ok ? r.json() : { twins: [] })),
      fetch("/api/conversations").then((r) => (r.ok ? r.json() : { conversations: [] })),
    ])
      .then(([tJson, cJson]) => {
        setTwins(tJson.twins || []);
        setConversations(cJson.conversations || []);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streaming]);

  async function loadConversation(id: string) {
    setError("");
    const res = await fetch(`/api/conversations/${id}`);
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || "Could not load conversation.");
      return;
    }
    setActiveConvId(id);
    setMessages(
      ((json.messages || []) as Array<{
        id: string;
        role: string;
        content: string;
        sources?: SourceReference[];
        feedback?: "up" | "down" | null;
      }>)
        .filter((m) => m.role === "user" || m.role === "assistant")
        .map((m) => ({
          id: m.id,
          role: m.role as "user" | "assistant",
          content: m.content,
          sources: m.sources || [],
          feedback: m.feedback || null,
        }))
    );
  }

  function startNewChat() {
    setActiveConvId(null);
    setMessages([]);
    setError("");
    setAttachmentName("");
    setAttachmentText("");
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 512_000) {
      setError("Playground inline attachment must be under 500 KB. Upload larger PDF/DOCX files in Knowledge Base.");
      return;
    }
    const text = await file.text();
    setAttachmentName(file.name);
    setAttachmentText(text.slice(0, 14000));
  }

  async function sendMessage(overrideText?: string) {
    const text = (overrideText ?? input).trim();
    if (!text || streaming) return;

    setError("");
    if (!overrideText) setInput("");

    const userMsg: ChatItem = { id: `u_${Date.now()}`, role: "user", content: text };
    const assistantTempId = `a_${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      userMsg,
      { id: assistantTempId, role: "assistant", content: "", sources: [] },
    ]);
    setStreaming(true);

    try {
      const res = await fetch("/api/chat/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversationId: activeConvId,
          twinId: selectedTwinId || null,
          agentType: selectedAgent || undefined,
          language,
          message: text,
          attachmentText: attachmentText || undefined,
          attachmentName: attachmentName || undefined,
        }),
      });

      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        setError(json.error || "Failed to generate AI response.");
        setMessages((prev) => prev.filter((m) => m.id !== assistantTempId));
        return;
      }

      const reader = res.body?.getReader();
      if (!reader) throw new Error("No streaming response body.");

      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const frames = buffer.split("\n\n");
        buffer = frames.pop() || "";

        for (const frame of frames) {
          const eventMatch = frame.match(/^event:\s*(.+)$/m);
          const dataMatch = frame.match(/^data:\s*(.+)$/m);
          if (!eventMatch || !dataMatch) continue;

          const eventName = eventMatch[1].trim();
          const payload = JSON.parse(dataMatch[1]);

          if (eventName === "meta") {
            if (payload.conversationId) setActiveConvId(payload.conversationId);
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantTempId ? { ...m, sources: payload.sources || [] } : m
              )
            );
          } else if (eventName === "token") {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantTempId
                  ? { ...m, content: m.content + String(payload.delta || "") }
                  : m
              )
            );
          } else if (eventName === "done") {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantTempId
                  ? {
                      ...m,
                      id: payload.assistantMessageId || m.id,
                      sources: payload.sources || m.sources,
                      tokens: payload.tokenUsage?.totalTokens,
                      costUsd: payload.estimatedCostUsd,
                    }
                  : m
              )
            );
            fetch("/api/conversations")
              .then((r) => (r.ok ? r.json() : null))
              .then((j) => {
                if (j?.conversations) setConversations(j.conversations);
              })
              .catch(() => {});
          } else if (eventName === "error") {
            setError(payload.error || "Streaming error.");
          }
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error during chat.");
    } finally {
      setStreaming(false);
    }
  }

  function regenerateLast() {
    const lastUser = [...messages].reverse().find((m) => m.role === "user");
    if (!lastUser || streaming) return;
    sendMessage(lastUser.content);
  }

  function toggleListening() {
    if (!voiceSupported.stt) {
      setError("Speech-to-text is not supported in this browser. Try Chrome or Edge.");
      return;
    }
    if (listening) {
      recRef.current?.stop();
      setListening(false);
      return;
    }
    const win = window as unknown as Record<string, new () => SpeechRecognitionInstance>;
    const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = language === "hi" ? "hi-IN" : "en-US";
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (e) => {
      const transcript = e.results?.[0]?.[0]?.transcript || "";
      if (transcript) setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recRef.current = rec;
    setListening(true);
    rec.start();
  }

  function toggleSpeak(item: ChatItem) {
    if (!voiceSupported.tts) {
      setError("Text-to-speech is not supported in this browser.");
      return;
    }
    if (speakingId === item.id) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(item.content.replace(/[*`#]/g, ""));
    const matchVoice = voices.find((v) => v.voiceURI === selectedVoiceUri);
    if (matchVoice) utter.voice = matchVoice;
    utter.lang = language === "hi" ? "hi-IN" : "en-US";
    utter.onend = () => setSpeakingId(null);
    utter.onerror = () => setSpeakingId(null);
    setSpeakingId(item.id);
    window.speechSynthesis.speak(utter);
  }

  async function sendFeedback(item: ChatItem, feedback: "up" | "down") {
    if (item.id.startsWith("a_")) return;
    const res = await fetch(`/api/messages/${item.id}/feedback`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ feedback }),
    });
    if (res.ok) {
      setMessages((prev) => prev.map((m) => (m.id === item.id ? { ...m, feedback } : m)));
    }
  }

  function exportTranscript() {
    const text = messages
      .map((m) => `[${m.role.toUpperCase()}]\n${m.content}`)
      .join("\n\n---\n\n");
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `twinmind-chat-${Date.now()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const filteredConversations = conversations.filter((c) =>
    (c.title || "").toLowerCase().includes(historyQuery.trim().toLowerCase())
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[var(--ink)] tracking-tight">
            AI Playground &amp; Voice Chat
          </h1>
          <p className="text-sm text-[var(--ink-secondary)] mt-1">
            Real-time streaming responses powered by your Digital Twins, specialized AI agents, and verified knowledge base.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {messages.length > 0 && (
            <Button variant="outline" size="sm" onClick={exportTranscript}>
              <Download className="h-4 w-4" /> Export
            </Button>
          )}
          <Button size="sm" onClick={startNewChat}>
            <Plus className="h-4 w-4" /> New Chat
          </Button>
        </div>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </Alert>
      )}

      <div className="grid gap-4 lg:grid-cols-12 min-h-[65vh]">
        {/* Sessions Sidebar */}
        <Card className="lg:col-span-3 p-3 flex flex-col gap-3 bg-[var(--surface)]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--ink-muted)]" />
            <Input
              className="pl-8 h-9 text-xs"
              value={historyQuery}
              onChange={(e) => setHistoryQuery(e.target.value)}
              placeholder="Search chats..."
            />
          </div>
          <div className="flex-1 overflow-y-auto space-y-1 max-h-36 lg:max-h-[55vh]">
            {filteredConversations.length === 0 ? (
              <p className="text-xs text-[var(--ink-muted)] text-center py-6">No saved sessions yet.</p>
            ) : (
              filteredConversations.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => loadConversation(c.id)}
                  className={`w-full text-left rounded-xl px-3 py-2 text-xs transition-colors border ${
                    activeConvId === c.id
                      ? "bg-[var(--accent-soft)] border-[var(--accent)]/30 text-[var(--accent-ink)]"
                      : "border-transparent text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)]"
                  }`}
                >
                  <p className="truncate font-medium">{c.title || "Untitled session"}</p>
                  <p className="text-[10px] text-[var(--ink-muted)] mt-0.5">{c.message_count} messages</p>
                </button>
              ))
            )}
          </div>
        </Card>

        {/* Main Chat Area */}
        <Card className="lg:col-span-9 flex flex-col bg-[var(--surface)] overflow-hidden">
          {/* Controls Bar */}
          <div className="flex flex-wrap items-center gap-2 border-b border-[var(--line)] p-3">
            <select
              value={selectedTwinId}
              onChange={(e) => setSelectedTwinId(e.target.value)}
              className="h-9 rounded-lg border border-[var(--line-strong)] bg-[var(--canvas)] px-2.5 text-xs text-[var(--ink)]"
            >
              <option value="">Default TwinMind AI</option>
              {twins.map((t) => (
                <option key={t.id} value={t.id}>
                  Twin: {t.name}
                </option>
              ))}
            </select>

            <select
              value={selectedAgent}
              onChange={(e) => setSelectedAgent(e.target.value)}
              className="h-9 rounded-lg border border-[var(--line-strong)] bg-[var(--canvas)] px-2.5 text-xs text-[var(--ink)]"
            >
              <option value="">General Workforce</option>
              {AGENT_LIST.map((a) => (
                <option key={a.type} value={a.type}>
                  {a.name}
                </option>
              ))}
            </select>

            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as "auto" | "en" | "hi")}
              className="h-9 rounded-lg border border-[var(--line-strong)] bg-[var(--canvas)] px-2.5 text-xs text-[var(--ink)]"
            >
              <option value="auto">Auto (EN / HI)</option>
              <option value="en">English</option>
              <option value="hi">Hindi (हिन्दी)</option>
            </select>

            {voiceSupported.tts && voices.length > 0 && (
              <select
                value={selectedVoiceUri}
                onChange={(e) => setSelectedVoiceUri(e.target.value)}
                className="h-9 max-w-[180px] rounded-lg border border-[var(--line-strong)] bg-[var(--canvas)] px-2.5 text-xs text-[var(--ink)]"
                title="Voice output selector"
              >
                <option value="">Default Voice</option>
                {voices.slice(0, 20).map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4 max-h-[55vh] min-h-[320px]">
            {messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-12 space-y-3">
                <Sparkles className="h-9 w-9 text-[var(--accent)]" />
                <p className="text-base font-semibold text-[var(--ink)]">Start a grounded AI session</p>
                <p className="text-xs text-[var(--ink-secondary)] max-w-md">
                  Select a Digital Twin or specialized AI agent, type or speak in English or Hindi, and attach reference text for instant analysis.
                </p>
              </div>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3 space-y-2 ${
                      m.role === "user"
                        ? "bg-[var(--accent)] text-white"
                        : "bg-[var(--surface-subtle)] border border-[var(--line)] text-[var(--ink)]"
                    }`}
                  >
                    {m.role === "assistant" ? (
                      m.content ? (
                        <MarkdownMessage content={m.content} />
                      ) : (
                        <div className="flex items-center gap-2 text-xs text-[var(--ink-secondary)]">
                          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Thinking…
                        </div>
                      )
                    ) : (
                      <p className="text-sm whitespace-pre-wrap">{m.content}</p>
                    )}

                    {m.role === "assistant" && m.sources && m.sources.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[var(--line)]">
                        {m.sources.map((s) => (
                          <a
                            key={s.url}
                            href={s.url.startsWith("http") ? s.url : "#"}
                            target={s.url.startsWith("http") ? "_blank" : undefined}
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-md bg-[var(--accent-soft)] border border-[var(--accent)]/30 px-2 py-0.5 text-[11px] text-[var(--accent-ink)]"
                          >
                            {s.title}
                            {s.url.startsWith("http") && <ExternalLink className="h-2.5 w-2.5" />}
                          </a>
                        ))}
                      </div>
                    )}

                    {m.role === "assistant" && m.content && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[var(--ink-secondary)]">
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(m.content);
                            setCopiedId(m.id);
                            setTimeout(() => setCopiedId(null), 1500);
                          }}
                          className="p-1 rounded hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
                          title="Copy response"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                        {copiedId === m.id && <span className="text-[10px] text-[var(--teal-ink)]">Copied</span>}
                        <button
                          type="button"
                          onClick={() => toggleSpeak(m)}
                          className="p-1 rounded hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
                          title="Speak response"
                        >
                          {speakingId === m.id ? (
                            <VolumeX className="h-3.5 w-3.5 text-[var(--warning)]" />
                          ) : (
                            <Volume2 className="h-3.5 w-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => sendFeedback(m, "up")}
                          className={`p-1 rounded hover:bg-[var(--surface-subtle)] ${m.feedback === "up" ? "text-[var(--teal-ink)]" : ""}`}
                          title="Helpful"
                        >
                          <ThumbsUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => sendFeedback(m, "down")}
                          className={`p-1 rounded hover:bg-[var(--surface-subtle)] ${m.feedback === "down" ? "text-[var(--danger)]" : ""}`}
                          title="Needs improvement"
                        >
                          <ThumbsDown className="h-3.5 w-3.5" />
                        </button>
                        {typeof m.tokens === "number" && (
                          <Badge variant="outline" className="text-[10px] ml-auto">
                            {m.tokens} tok
                          </Badge>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
            <div ref={bottomRef} />
          </div>

          {/* Input Area */}
          <div className="border-t border-[var(--line)] p-3 space-y-2 bg-[var(--canvas)]">
            {attachmentName && (
              <div className="flex items-center justify-between rounded-lg bg-[var(--surface-subtle)] px-3 py-1.5 text-xs text-[var(--accent-ink)]">
                <span>Attached: {attachmentName}</span>
                <button
                  type="button"
                  onClick={() => {
                    setAttachmentName("");
                    setAttachmentText("");
                  }}
                  className="text-[var(--ink-secondary)] hover:text-[var(--ink)]"
                >
                  Remove
                </button>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendMessage();
              }}
              className="flex items-center gap-2"
            >
              <input
                ref={fileRef}
                type="file"
                accept=".txt,.md,.csv,.json"
                className="hidden"
                onChange={handleFileSelect}
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => fileRef.current?.click()}
                title="Attach text file"
              >
                <Paperclip className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant={listening ? "destructive" : "outline"}
                size="icon"
                onClick={toggleListening}
                title={voiceSupported.stt ? "Voice input" : "Voice input unavailable in this browser"}
              >
                {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              </Button>
              <Input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask your AI workforce anything (English or Hindi)..."
                disabled={streaming}
              />
              {messages.length > 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={regenerateLast}
                  disabled={streaming}
                  title="Regenerate last answer"
                >
                  <RefreshCw className="h-4 w-4" />
                </Button>
              )}
              <Button type="submit" disabled={streaming || !input.trim()}>
                {streaming ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              </Button>
            </form>
          </div>
        </Card>
      </div>
    </div>
  );
}

export default function PlaygroundPage() {
  return (
    <Suspense fallback={<p className="text-sm text-[var(--ink-secondary)]">Loading AI Playground…</p>}>
      <PlaygroundInner />
    </Suspense>
  );
}
