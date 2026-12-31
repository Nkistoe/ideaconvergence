import { useEffect, useState } from "react";
import { ExternalLink, KeyRound, Loader2, PlugZap, Save, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { HealthBadge } from "@/components/omni/HealthBadge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { ProviderConfigView, ProviderId, ProviderStatus } from "@shared/types";
import type { ProviderWithConfig } from "@/lib/api";
import { titleCase } from "@/lib/omni";
import { cn } from "@/lib/utils";

interface ProviderCardProps {
  provider: ProviderWithConfig;
  config?: ProviderConfigView | null;
  status?: ProviderStatus | null;
  onTest: (id: ProviderId) => void;
  onSaveConfig: (id: ProviderId, input: { apiKey?: string; baseUrl?: string; defaultModel?: string }) => void;
  onClearConfig: (id: ProviderId) => void;
  testing?: boolean;
  busy?: boolean;
  className?: string;
}

/** A single provider: identity, health, credential entry, and model selector. */
export function ProviderCard({
  provider,
  config,
  status,
  onTest,
  onSaveConfig,
  onClearConfig,
  testing = false,
  busy = false,
  className,
}: ProviderCardProps) {
  const [apiKey, setApiKey] = useState("");
  const [baseUrl, setBaseUrl] = useState(config?.baseUrl ?? provider.defaultBaseUrl ?? "");
  const [defaultModel, setDefaultModel] = useState(config?.defaultModel ?? provider.models[0]?.id ?? "");

  useEffect(() => {
    setBaseUrl(config?.baseUrl ?? provider.defaultBaseUrl ?? "");
    setDefaultModel(config?.defaultModel ?? provider.models[0]?.id ?? "");
  }, [config?.baseUrl, config?.defaultModel, provider.defaultBaseUrl, provider.models]);

  const configured = config?.configured ?? provider.configured;
  const health = status?.health ?? (configured ? "healthy" : "unconfigured");
  const isAgent = provider.kind === "agent";

  const save = () => {
    onSaveConfig(provider.id, {
      apiKey: apiKey.trim() || undefined,
      baseUrl: baseUrl.trim() || undefined,
      defaultModel: defaultModel || undefined,
    });
    setApiKey("");
  };

  return (
    <div className={cn("omni-panel flex flex-col gap-4 p-5", className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2">
            <h3 className="truncate text-sm font-semibold text-white">{provider.name}</h3>
            <span className="rounded-full border border-omni-border/25 bg-omni-violet/10 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-omni-lilac">
              {isAgent ? "Agent" : "Chat"}
            </span>
          </div>
          <p className="text-xs text-omni-muted">
            {provider.vendor} · {provider.models.length} model{provider.models.length === 1 ? "" : "s"}
          </p>
        </div>
        <HealthBadge health={health} detail={status?.detail} retryAfterMs={status?.retryAfterMs} />
      </div>

      {provider.capabilityTags && provider.capabilityTags.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {provider.capabilityTags.map((tag) => (
            <span
              key={tag}
              className="rounded border border-omni-border/20 bg-omni-panel-alt px-1.5 py-0.5 text-[10px] text-omni-muted"
            >
              {titleCase(tag)}
            </span>
          ))}
        </div>
      ) : null}

      {provider.officialApiUnavailable || provider.officialApiNote ? (
        <p className="rounded-lg border border-amber-500/20 bg-amber-500/[0.06] px-3 py-2 text-[11px] leading-relaxed text-amber-200/90">
          {provider.officialApiNote ?? "This vendor offers no officially supported programmatic API."}
        </p>
      ) : null}

      <div className="space-y-3">
        <div className="space-y-1.5">
          <label className="text-[11px] font-medium uppercase tracking-wide text-omni-muted">
            {isAgent ? "API key (optional)" : "API key"}
          </label>
          <Input
            type="password"
            autoComplete="off"
            value={apiKey}
            onChange={(event) => setApiKey(event.target.value)}
            placeholder={configured ? config?.maskedKey ?? "••••••••  (stored)" : "paste key to configure"}
            disabled={busy}
            className="h-9 border-omni-border/25 bg-omni-panel-alt/70 text-xs text-omni-text placeholder:text-omni-muted focus-visible:ring-omni-violet/60"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-[11px] font-medium uppercase tracking-wide text-omni-muted">Base URL</label>
          <Input
            value={baseUrl}
            onChange={(event) => setBaseUrl(event.target.value)}
            placeholder={provider.defaultBaseUrl ?? "no default"}
            disabled={busy}
            className="h-9 border-omni-border/25 bg-omni-panel-alt/70 font-mono text-xs text-omni-text placeholder:text-omni-muted focus-visible:ring-omni-violet/60"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-[11px] font-medium uppercase tracking-wide text-omni-muted">Default model</label>
          <Select value={defaultModel} onValueChange={setDefaultModel} disabled={busy || provider.models.length === 0}>
            <SelectTrigger className="h-9 border-omni-border/25 bg-omni-panel-alt/70 text-xs text-omni-text">
              <SelectValue placeholder="Select a model" />
            </SelectTrigger>
            <SelectContent className="border-omni-border/25 bg-omni-panel">
              {provider.models.map((model) => (
                <SelectItem key={model.id} value={model.id} className="text-xs">
                  {model.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          onClick={save}
          disabled={busy}
          className="h-8 gap-1.5 bg-omni-violet text-white hover:bg-omni-violet/90"
        >
          <Save className="h-3.5 w-3.5" />
          Save
        </Button>

        <Button
          size="sm"
          variant="outline"
          onClick={() => onTest(provider.id)}
          disabled={busy || testing || !configured}
          className="h-8 gap-1.5 border-omni-border/30 bg-transparent text-omni-text hover:bg-omni-violet/10 hover:text-omni-lilac"
        >
          {testing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <PlugZap className="h-3.5 w-3.5" />}
          Test
        </Button>

        {configured ? (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => onClearConfig(provider.id)}
            disabled={busy}
            className="h-8 gap-1.5 text-rose-300 hover:bg-rose-500/10 hover:text-rose-200"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear key
          </Button>
        ) : null}

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              asChild
              size="sm"
              variant="ghost"
              className="ml-auto h-8 gap-1.5 text-omni-muted hover:text-omni-lilac"
            >
              <a href={provider.docsUrl} target="_blank" rel="noreferrer noopener">
                <ExternalLink className="h-3.5 w-3.5" />
                Docs
              </a>
            </Button>
          </TooltipTrigger>
          <TooltipContent side="top" className="text-xs">
            {provider.docsUrl}
          </TooltipContent>
        </Tooltip>
      </div>

      {!configured ? (
        <p className="flex items-center gap-1.5 text-[11px] text-omni-muted">
          <KeyRound className="h-3 w-3" />
          Not configured — add a key and press Save.
        </p>
      ) : null}
    </div>
  );
}
