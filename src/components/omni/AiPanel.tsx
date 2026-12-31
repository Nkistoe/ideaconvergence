import { useEffect, useMemo, useRef, useState } from "react";
import { Bot, Loader2, Send, Sparkles, TriangleAlert, User } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState } from "@/components/omni/EmptyState";
import { ApiError, chatWithProvider, listProviders, type ProviderWithConfig } from "@/lib/api";
import { useAsync } from "@/hooks/use-omni";
import { formatNumber } from "@/lib/omni";
import { cn } from "@/lib/utils";
import type { ChatMessage, ProviderId } from "@shared/types";

interface AiPanelProps {
  projectId?: string;
  className?: string;
}

interface Turn extends ChatMessage {
  id: string;
  usage?: { in: number; out: number };
}

/**
 * The Omni AI assistant panel. It talks to whichever chat provider the user has
 * configured; if none is configured, it says so rather than pretending.
 */
export function AiPanel({ projectId, className }: AiPanelProps) {
  const providers = useAsync<ProviderWithConfig[]>((signal) => listProviders(signal), []);
  const [providerId, setProviderId] = useState<ProviderId | null>(null);
  const [model, setModel] = useState<string>("");
  const [input, setInput] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  const chatProviders = useMemo(
    () => (providers.data ?? []).filter((p) => p.kind === "chat" && p.configured),
    [providers.data],
  );

  // Pick a sensible default provider/model when data arrives.
  useEffect(() => {
    if (providerId || chatProviders.length === 0) return;
    const first = chatProviders[0];
    setProviderId(first.id);
    setModel(first.models[0]?.id ?? "");
  }, [chatProviders, providerId]);

  const activeProvider = chatProviders.find((p) => p.id === providerId) ?? null;
  const models = activeProvider?.models ?? [];

  useEffect(() => {
    if (models.length > 0 && !models.some((m) => m.id === model)) {
      setModel(models[0].id);
    }
  }, [models, model]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [turns, sending]);

  const send = async () => {
    const content = input.trim();
    if (!content || !providerId || sending) return;

    const userTurn: Turn = { id: `u-${Date.now()}`, role: "user", content };
    const history: ChatMessage[] = [...turns, userTurn].map(({ role, content: c }) => ({ role, content: c }));
    setTurns((prev) => [...prev, userTurn]);
    setInput("");
    setSending(true);

    try {
      const result = await chatWithProvider(providerId, { messages: history, model: model || undefined });
      setTurns((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: result.text,
          usage: result.usage,
        },
      ]);
    } catch (err) {
      if (err instanceof ApiError) {
        toast.error(err.isOffline ? "Local backend unreachable" : "The provider request failed", {
          description: err.isOffline ? "Start it with `npm run dev:api`." : err.message,
        });
      } else {
        toast.error("The provider request failed", {
          description: err instanceof Error ? err.message : String(err),
        });
      }
      // Remove the optimistic user turn so the transcript stays honest.
      setTurns((prev) => prev.filter((t) => t.id !== userTurn.id));
      setInput(content);
    } finally {
      setSending(false);
    }
  };

  if (!providers.loading && chatProviders.length === 0) {
    return (
      <div className={cn("flex h-full items-center justify-center p-4", className)}>
        <EmptyState
          icon={Sparkles}
          title="No chat provider configured"
          description={
            providers.error?.isOffline
              ? "Local backend unreachable — start it with `npm run dev:api`."
              : "Add an API key for a chat provider on the Omni AI page to use the assistant here."
          }
        />
      </div>
    );
  }

  return (
    <div className={cn("flex h-full min-h-0 flex-col bg-omni-panel/30", className)}>
      <div className="flex items-center gap-2 border-b border-omni-border/15 px-3 py-2">
        <Sparkles className="h-4 w-4 shrink-0 text-omni-lilac" />
        <span className="text-xs font-semibold text-omni-text">Omni AI</span>
        {projectId ? <span className="truncate text-[10px] text-omni-muted/60">· {projectId.slice(0, 8)}</span> : null}
      </div>

      <div className="flex items-center gap-2 border-b border-omni-border/15 px-3 py-2">
        <Select value={providerId ?? ""} onValueChange={(value) => setProviderId(value as ProviderId)}>
          <SelectTrigger className="h-8 flex-1 border-omni-border/25 bg-omni-panel-alt/70 text-xs text-omni-text">
            <SelectValue placeholder="Provider" />
          </SelectTrigger>
          <SelectContent className="border-omni-border/25 bg-omni-panel">
            {chatProviders.map((p) => (
              <SelectItem key={p.id} value={p.id} className="text-xs">
                {p.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={model} onValueChange={setModel}>
          <SelectTrigger className="h-8 flex-1 border-omni-border/25 bg-omni-panel-alt/70 text-xs text-omni-text">
            <SelectValue placeholder="Model" />
          </SelectTrigger>
          <SelectContent className="border-omni-border/25 bg-omni-panel">
            {models.map((m) => (
              <SelectItem key={m.id} value={m.id} className="text-xs">
                {m.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div ref={scrollRef} className="min-h-0 flex-1 space-y-3 overflow-auto p-3">
        {turns.length === 0 ? (
          <p className="px-1 py-6 text-center text-xs leading-relaxed text-omni-muted">
            Ask Omni AI about your code, architecture, or the next step. Requests go to your configured provider through
            the local backend.
          </p>
        ) : (
          turns.map((turn) => (
            <div key={turn.id} className="flex gap-2.5">
              <span
                className={cn(
                  "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border",
                  turn.role === "user"
                    ? "border-omni-border/30 bg-omni-panel-alt text-omni-muted"
                    : "border-omni-border/40 bg-omni-violet/15 text-omni-lilac",
                )}
              >
                {turn.role === "user" ? <User className="h-3.5 w-3.5" /> : <Bot className="h-3.5 w-3.5" />}
              </span>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="whitespace-pre-wrap break-words rounded-lg border border-omni-border/15 bg-omni-panel/60 px-3 py-2 text-xs leading-relaxed text-omni-text">
                  {turn.content}
                </div>
                {turn.usage ? (
                  <p className="px-1 text-[10px] text-omni-muted/70">
                    {formatNumber(turn.usage.in)} in · {formatNumber(turn.usage.out)} out tokens
                  </p>
                ) : null}
              </div>
            </div>
          ))
        )}
        {sending ? (
          <div className="flex items-center gap-2 px-1 text-xs text-omni-muted">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-omni-lilac" />
            Waiting for {activeProvider?.name ?? "provider"}…
          </div>
        ) : null}
      </div>

      {providers.error && chatProviders.length > 0 ? (
        <div className="flex items-center gap-2 border-t border-omni-border/15 px-3 py-1.5 text-[11px] text-amber-300">
          <TriangleAlert className="h-3.5 w-3.5" />
          {providers.error.isOffline ? "Backend offline — showing yesterday's list." : providers.error.message}
        </div>
      ) : null}

      <div className="border-t border-omni-border/15 p-2">
        <div className="relative">
          <Textarea
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                void send();
              }
            }}
            placeholder="Ask anything…  (Enter to send, Shift+Enter for newline)"
            disabled={sending || !providerId}
            className="min-h-[68px] resize-none border-omni-border/25 bg-omni-panel-alt/70 pr-11 text-xs text-omni-text placeholder:text-omni-muted focus-visible:ring-omni-violet/60"
          />
          <Button
            size="icon"
            onClick={() => void send()}
            disabled={sending || !input.trim() || !providerId}
            className="absolute bottom-2 right-2 h-7 w-7 bg-omni-violet text-white hover:bg-omni-violet/90"
            aria-label="Send"
          >
            {sending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
          </Button>
        </div>
      </div>
    </div>
  );
}
