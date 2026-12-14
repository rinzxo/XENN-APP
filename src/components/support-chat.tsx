import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import type { UIMessage, ChatStatus } from "ai";
import { ArrowLeft, Copy, Headphones, Image as ImageIcon, MessageSquare, Plus, Send, X } from "lucide-react";
import { AiImage } from "@/components/ai-image";
import { Button } from "@/components/ui/button";
import {
  Conversation,
  ConversationContent,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import {
  PromptInput,
  PromptInputTextarea,
  PromptInputFooter,
  PromptInputSubmit,
} from "@/components/ai-elements/prompt-input";
import { Shimmer } from "@/components/ai-elements/shimmer";

function AssistantAvatar({ className = "size-9" }: { className?: string }) {
  return (
    <svg aria-hidden="true" className={`support-bot shrink-0 text-foreground ${className}`} viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 10V6m-2-1h4M10 15a5 5 0 015-5h10a5 5 0 015 5v12a5 5 0 01-5 5H15a5 5 0 01-5-5V15zM7 19v6m26-6v6M16 26c2.5 2 5.5 2 8 0" />
      <path className="support-bot-eyes" d="M15 19v2m10-2v2" strokeWidth="3" />
      <path d="M31 5l1 3 3 1-3 1-1 3-1-3-3-1 3-1 1-3z" strokeWidth="1.2" />
    </svg>
  );
}

type Thread = { id: string; title: string; messages: UIMessage[] };
type Contact = { id: string; label: string; url: string };
const threads: Thread[] = [];
function ensureThread(id: string) {
  let thread = threads.find((t) => t.id === id);
  if (!thread) {
    thread = { id, title: "Percakapan baru", messages: [] };
    threads.push(thread);
  }
  return thread;
}
const textOf = (message: UIMessage) =>
  message.parts
    .filter((p) => p.type === "text")
    .map((p) => p.text)
    .join("\n");
function closeWidget() {
  if (window.parent !== window)
    window.parent.postMessage({ type: "xensy-support-close" }, window.location.origin);
  else window.location.assign("/");
}

export function SupportChat({ threadId }: { threadId: string }) {
  const navigate = useNavigate();
  const [messages, setMessages] = useState<UIMessage[]>(() => ensureThread(threadId).messages);
  const [status, setStatus] = useState<ChatStatus>("ready");
  const [input, setInput] = useState("");
  const [error, setError] = useState("");
  const [view, setView] = useState<"chat" | "threads" | "cs" | "image">(() =>
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("view") === "cs"
      ? "cs"
      : "chat",
  );
  const [contacts, setContacts] = useState<Contact[] | null>(null);
  const [contactError, setContactError] = useState("");
  const [showSupport, setShowSupport] = useState(false);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const abort = useRef<AbortController | null>(null);
  const streaming = status === "submitted" || status === "streaming";
  useEffect(() => {
    if (!streaming && view === "chat" && window.matchMedia("(min-width: 768px)").matches)
      textarea.current?.focus();
  }, [streaming, view, threadId]);
  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => {
    function receive(event: MessageEvent) {
      if (event.origin !== location.origin || event.source !== window.parent) return;
      if (event.data?.type === "xensy-support-open")
        setView(event.data.mode === "cs" ? "cs" : "chat");
    }
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, []);
  useEffect(() => {
    if (view !== "cs") return;
    let cancelled = false;
    setContactError("");
    fetch("/api/public/c/support", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("Kontak CS belum berhasil dimuat.");
        const data = await response.json();
        if (!data.ok) throw new Error(data.error);
        if (!cancelled) setContacts(data.contacts);
      })
      .catch(() => {
        if (!cancelled)
          setContactError("Kontak CS belum berhasil dimuat. Silakan buka kembali menu ini.");
      });
    return () => {
      cancelled = true;
    };
  }, [view]);
  function update(next: UIMessage[]) {
    ensureThread(threadId).messages = next;
    setMessages(next);
  }
  async function send(text: string) {
    if (!text.trim() || streaming) return;
    const promptText = text.trim();
    const user: UIMessage = {
      id: crypto.randomUUID(),
      role: "user",
      parts: [{ type: "text", text: promptText }],
    };
    const history = [...messages, user];
    const thread = ensureThread(threadId);
    if (!messages.length) thread.title = promptText.slice(0, 50);
    update(history);
    setInput("");
    setError("");
    setShowSupport(false);
    setStatus("submitted");
    textarea.current?.focus();
    const cancel = new AbortController();
    abort.current = cancel;
    let draft = "";
    const assistantId = crypto.randomUUID();
    try {
      let token = "";
      try {
        token = window.localStorage.getItem("xensy_token") ?? "";
      } catch {
        /* cookie remains available */
      }
      const headers = new Headers({ "content-type": "application/json" });
      if (token) headers.set("authorization", `Bearer ${token}`);
      const response = await fetch("/api/public/support-chat", {
        method: "POST",
        headers,
        signal: cancel.signal,
        body: JSON.stringify({
          messages: history
            .filter((m) => textOf(m))
            .map((m) => ({ role: m.role, content: textOf(m) })),
        }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.error ?? "Jawaban belum berhasil dimuat.");
      }
      const reader = response.body?.getReader();
      if (!reader) throw new Error("Jawaban belum berhasil dimuat.");
      const decoder = new TextDecoder();
      let pending = "";
      let completed = false;
      while (true) {
        const chunk = await reader.read();
        pending += decoder.decode(chunk.value, { stream: !chunk.done });
        const lines = pending.split("\n");
        pending = lines.pop() ?? "";
        for (const line of lines) {
          if (!line) continue;
          const event = JSON.parse(line);
          if (event.type === "error") throw new Error(event.message);
          if (event.type === "support") setShowSupport(true);
          if (event.type === "done") completed = true;
          if (event.type === "text") {
            draft += event.text;
            setStatus("streaming");
            update([
              ...history,
              { id: assistantId, role: "assistant", parts: [{ type: "text", text: draft }] },
            ]);
          }
        }
        if (chunk.done) break;
      }
      if (!completed) throw new Error("Koneksi terputus. Jawaban belum selesai.");
      setStatus("ready");
    } catch (e) {
      if (cancel.signal.aborted) setStatus("ready");
      else {
        setError(e instanceof Error ? e.message : "Koneksi bermasalah.");
        setShowSupport(true);
        setStatus("error");
        setInput(promptText);
      }
    } finally {
      abort.current = null;
      textarea.current?.focus();
    }
  }
  return (
    <div className="flex h-dvh min-h-0 flex-col bg-background text-foreground">
      <header className="flex shrink-0 items-center gap-3 border-b border-border bg-secondary/40 px-3 py-2">
        <AssistantAvatar />
        <div className="min-w-0 flex-1">
          <h1 className="text-base font-bold">Xensyisme Ai</h1>
          <span className="text-xs text-muted-foreground">
            {view === "cs"
              ? "CS Admin · Telegram"
              : view === "image"
                ? "AI Generate Gambar"
                : view === "threads"
                ? "Percakapan"
                : "Asisten Xensyisme"}
          </span>
        </div>
        <Button
          variant="ghost"
          size="icon"
          title="Tutup"
          aria-label="Tutup bantuan"
          onClick={closeWidget}
        >
          <X />
        </Button>
      </header>
      <nav className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-border px-2 py-1 [&>button]:shrink-0 [&>button]:px-2">
        {view !== "chat" && (
          <Button
            size="icon"
            variant="ghost"
            title="Kembali ke chat"
            aria-label="Kembali ke chat"
            onClick={() => setView("chat")}
          >
            <ArrowLeft />
          </Button>
        )}
        <Button
          size="sm"
          variant={view === "threads" ? "secondary" : "ghost"}
          onClick={() => setView("threads")}
          disabled={streaming}
        >
          <MessageSquare />
          Chat
        </Button>
        <Button
          size="sm"
          variant={view === "cs" ? "secondary" : "ghost"}
          onClick={() => setView("cs")}
        >
          <Headphones />
          CS Admin
        </Button>
        <Button
          size="sm"
          variant={view === "image" ? "secondary" : "ghost"}
          onClick={() => setView("image")}
        >
          <ImageIcon />
          Gambar
        </Button>
        <Button
          className="ml-auto"
          variant="ghost"
          size="icon"
          title="Percakapan baru"
          aria-label="Percakapan baru"
          disabled={streaming}
          onClick={() =>
            navigate({ to: "/support/$threadId", params: { threadId: crypto.randomUUID() } })
          }
        >
          <Plus />
        </Button>
      </nav>
      {view === "image" ? (
        <section className="min-h-0 flex-1 overflow-y-auto">
          <AiImage />
        </section>
      ) : view === "cs" ? (
        <section className="min-h-0 flex-1 overflow-y-auto p-5">
          <h2 className="mb-5 text-lg font-bold">Hubungi CS Admin</h2>
          {contactError ? (
            <p role="alert" className="text-sm text-destructive">
              {contactError}
            </p>
          ) : !contacts ? (
            <Shimmer>Memuat CS...</Shimmer>
          ) : !contacts.length ? (
            <p className="text-sm text-muted-foreground">Kontak CS belum ditambahkan oleh admin.</p>
          ) : (
            <div className="space-y-3">
              {contacts.map((contact) => (
                <Button
                  key={contact.id}
                  asChild
                  variant="outline"
                  className="h-14 w-full justify-between"
                >
                  <a href={contact.url} target="_blank" rel="noopener noreferrer">
                    <span className="flex items-center gap-3">
                      <Send />
                      {contact.label}
                    </span>
                    <span className="text-xs text-muted-foreground">Telegram ↗</span>
                  </a>
                </Button>
              ))}
            </div>
          )}
        </section>
      ) : view === "threads" ? (
        <section className="min-h-0 flex-1 overflow-y-auto p-4">
          <div className="space-y-2">
            {threads.map((thread) => (
              <Button
                key={thread.id}
                asChild
                variant={thread.id === threadId ? "secondary" : "ghost"}
                className="h-auto min-h-12 w-full justify-start whitespace-normal break-words text-left"
              >
                <Link to="/support/$threadId" params={{ threadId: thread.id }}>
                  <MessageSquare className="shrink-0" />
                  {thread.title}
                </Link>
              </Button>
            ))}
          </div>
        </section>
      ) : (
        <>
          <div className="flex shrink-0 gap-2 overflow-x-auto border-b border-border px-3 py-1.5">
            {["Cara beli", "Join reseller", "Panduan fitur"].map((text) => (
              <Button
                key={text}
                size="sm"
                variant="outline"
                disabled={streaming}
                onClick={() => send(text)}
              >
                {text}
              </Button>
            ))}
          </div>
          <Conversation className="min-h-0">
            <ConversationContent className="gap-5 p-4">
              {!messages.length && (
                <Message from="assistant" className="support-message-enter">
                  <MessageContent className="bg-transparent">
                    <AssistantAvatar className="mb-2 size-12" />
                    <MessageResponse>
                      Halo, saya **Xensyisme Ai**. Mau tanya cara beli, join reseller, atau fitur
                      toko?
                    </MessageResponse>
                  </MessageContent>
                </Message>
              )}
              {messages.map((message) => (
                <Message key={message.id} from={message.role} className="support-message-enter">
                  <MessageContent
                    className={
                      message.role === "user"
                        ? "bg-primary text-primary-foreground"
                        : "bg-transparent text-foreground"
                    }
                  >
                    {message.parts.map((part, index) =>
                      part.type === "text" ? (
                        <MessageResponse key={index}>{part.text}</MessageResponse>
                      ) : null,
                    )}
                  </MessageContent>
                  {message.role === "assistant" && !streaming && (
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-7"
                      title="Salin jawaban"
                      aria-label="Salin jawaban"
                      onClick={() => navigator.clipboard?.writeText(textOf(message))}
                    >
                      <Copy />
                    </Button>
                  )}
                </Message>
              ))}
              {status === "submitted" && <Shimmer>Menyiapkan jawaban...</Shimmer>}
              {error && (
                <p className="text-sm text-destructive" role="alert">
                  {error}
                </p>
              )}
              {showSupport && (
                <Button variant="outline" className="w-full" onClick={() => setView("cs")}>
                  <Headphones />
                  Hubungi CS Admin via Telegram
                </Button>
              )}
            </ConversationContent>
            <ConversationScrollButton />
          </Conversation>
          <div className="shrink-0 border-t border-border p-2">
            <PromptInput onSubmit={({ text }) => send(text)}>
              <PromptInputTextarea
                ref={textarea}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                maxLength={8000}
                placeholder="Tanya Xensyisme Ai..."
                className="min-h-10 text-base"
              />
              <PromptInputFooter className="justify-end">
                <PromptInputSubmit
                  aria-label={streaming ? "Hentikan jawaban" : "Kirim pesan"}
                  title={streaming ? "Hentikan jawaban" : "Kirim pesan"}
                  status={status}
                  disabled={!streaming && !input.trim()}
                  onStop={() => abort.current?.abort()}
                  className="size-8"
                />
              </PromptInputFooter>
            </PromptInput>
          </div>
        </>
      )}
    </div>
  );
}
