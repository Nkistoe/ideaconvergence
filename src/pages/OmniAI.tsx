import { useMemo, useState } from "react";
import { Activity, RefreshCw, Stethoscope } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { HealthBadge } from "@/components/omni/HealthBadge";
import { OfflineBanner } from "@/components/omni/OfflineBanner";
import { OmniHeader } from "@/components/omni/OmniHeader";
import { ProviderCard } from "@/components/omni/ProviderCard";
import {
  ApiError,
  deleteProviderConfig,
  getProviderConfigs,
  listProviderStatuses,
  listProviders,
  putProviderConfig,
  testProvider,
  type ProviderWithConfig,
} from "@/lib/api";
import { useAsync } from "@/hooks/use-omni";
import { formatDate, formatNumber, formatUsd, titleCase } from "@/lib/omni";
import type { ProviderConfigView, ProviderId, ProviderStatus } from "@shared/types";

export default function OmniAI() {
  const providers = useAsync<ProviderWithConfig[]>((signal) => listProviders(signal), []);
  const configs = useAsync<ProviderConfigView[]>((signal) => getProviderConfigs(signal), []);
  const statuses = useAsync<ProviderStatus[]>((signal) => listProviderStatuses(signal), []);
  const [testingId, setTestingId] = useState<ProviderId | null>(null);
  const [busy, setBusy] = useState(false);
  const [checkingAll, setCheckingAll] = useState(false);

  const reloadAll = () => {
    providers.reload();
    configs.reload();
    statuses.reload();
  };

  const configById = useMemo(() => {
    const map = new Map<ProviderId, ProviderConfigView>();
    for (const config of configs.data ?? []) map.set(config.id, config);
    return map;
  }, [configs.data]);

  const statusById = useMemo(() => {
    const map = new Map<ProviderId, ProviderStatus>();
    for (const status of statuses.data ?? []) map.set(status.id, status);
    return map;
  }, [statuses.data]);

  const testOne = async (id: ProviderId) => {
    setTestingId(id);
    try {
      const status = await testProvider(id);
      toast[status.health === "healthy" ? "success" : "warning"](`${id}: ${status.health}`, {
        description: status.detail ?? `Checked at ${formatDate(status.checkedAt)}`,
      });
      statuses.reload();
    } catch (err) {
      if (err instanceof ApiError) {
        toast.error(err.isOffline ? "Local backend unreachable" : `${id} test failed`, {
          description: err.isOffline ? "Start it with `npm run dev:api`." : err.message,
        });
      }
    } finally {
      setTestingId(null);
    }
  };

  const saveConfig = async (id: ProviderId, input: { apiKey?: string; baseUrl?: string; defaultModel?: string }) => {
    setBusy(true);
    try {
      await putProviderConfig(id, input);
      toast.success(`${id} configuration saved`);
      reloadAll();
    } catch (err) {
      toast.error("Could not save configuration", {
        description: err instanceof ApiError ? err.message : String(err),
      });
    } finally {
      setBusy(false);
    }
  };

  const clearConfig = async (id: ProviderId) => {
    setBusy(true);
    try {
      await deleteProviderConfig(id);
      toast.success(`${id} credentials cleared`);
      reloadAll();
    } catch (err) {
      toast.error("Could not clear credentials", {
        description: err instanceof ApiError ? err.message : String(err),
      });
    } finally {
      setBusy(false);
    }
  };

  const runAllChecks = async () => {
    const list = (providers.data ?? []).filter((p) => configById.get(p.id)?.configured);
    if (list.length === 0) {
      toast.info("No configured providers to check.");
      return;
    }
    setCheckingAll(true);
    try {
      for (const provider of list) {
        await testProvider(provider.id).catch(() => undefined);
      }
      statuses.reload();
      toast.success("Health checks complete", { description: `${list.length} provider(s) probed.` });
    } finally {
      setCheckingAll(false);
    }
  };

  const allStatuses = statuses.data ?? [];
  const providerList = providers.data ?? [];

  return (
    <div className="flex min-h-screen flex-col bg-omni-bg">
      <OmniHeader />

      <main className="mx-auto w-full max-w-7xl flex-1 space-y-8 px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-omni-lilac/90">Module 02</p>
            <h1 className="text-2xl font-bold text-white">Omni AI</h1>
            <p className="max-w-2xl text-sm text-omni-muted">
              Configure providers, watch their health, and inspect usage and model capability. Keys are stored by the
              local backend — nothing leaves your machine except the request you make.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={reloadAll}
              className="h-9 gap-1.5 border-omni-border/30 bg-transparent text-omni-text hover:bg-omni-violet/10 hover:text-omni-lilac"
            >
              <RefreshCw className="h-4 w-4" />
              Refresh
            </Button>
            <Button
              size="sm"
              onClick={runAllChecks}
              disabled={checkingAll}
              className="h-9 gap-1.5 bg-omni-violet text-white hover:bg-omni-violet/90"
            >
              <Stethoscope className="h-4 w-4" />
              {checkingAll ? "Checking…" : "Run health checks"}
            </Button>
          </div>
        </div>

        {providers.error ? <OfflineBanner error={providers.error} onRetry={reloadAll} /> : null}

        {/* Provider cards */}
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-omni-text">Providers</h2>
          {providers.loading ? (
            <p className="text-sm text-omni-muted">Loading providers…</p>
          ) : providerList.length === 0 ? (
            <p className="text-sm text-omni-muted">No providers reported by the backend.</p>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {providerList.map((provider) => (
                <ProviderCard
                  key={provider.id}
                  provider={provider}
                  config={configById.get(provider.id) ?? null}
                  status={statusById.get(provider.id) ?? null}
                  onTest={testOne}
                  onSaveConfig={saveConfig}
                  onClearConfig={clearConfig}
                  testing={testingId === provider.id}
                  busy={busy}
                />
              ))}
            </div>
          )}
        </section>

        {/* Status table */}
        <section>
          <Card className="border-omni-border/20 bg-omni-panel">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-sm text-omni-text">
                <Activity className="h-4 w-4 text-omni-lilac" />
                Provider status
              </CardTitle>
            </CardHeader>
            <CardContent>
              {allStatuses.length === 0 ? (
                <p className="text-xs text-omni-muted">No status reported yet — run a health check.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow className="border-omni-border/15 hover:bg-transparent">
                      <TableHead className="text-omni-muted">Provider</TableHead>
                      <TableHead className="text-omni-muted">Health</TableHead>
                      <TableHead className="text-omni-muted">Latency</TableHead>
                      <TableHead className="text-omni-muted">Checked</TableHead>
                      <TableHead className="text-omni-muted">Detail</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {allStatuses.map((status) => (
                      <TableRow key={status.id} className="border-omni-border/10">
                        <TableCell className="font-medium text-omni-text">{status.id}</TableCell>
                        <TableCell>
                          <HealthBadge health={status.health} retryAfterMs={status.retryAfterMs} />
                        </TableCell>
                        <TableCell className="text-omni-muted">
                          {status.latencyMs != null ? `${status.latencyMs} ms` : "—"}
                        </TableCell>
                        <TableCell className="text-omni-muted">{formatDate(status.checkedAt)}</TableCell>
                        <TableCell className="max-w-md truncate text-omni-muted/80">{status.detail ?? "—"}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </section>

        {/* Usage & quota */}
        <section>
          <Card className="border-omni-border/20 bg-omni-panel">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm text-omni-text">Usage &amp; quota</CardTitle>
            </CardHeader>
            <CardContent>
              {allStatuses.every((status) => !status.usage) ? (
                <p className="text-xs text-omni-muted">
                  No usage reported. Vendors that do not publish usage data leave this empty.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow className="border-omni-border/15 hover:bg-transparent">
                      <TableHead className="text-omni-muted">Provider</TableHead>
                      <TableHead className="text-omni-muted">Requests</TableHead>
                      <TableHead className="text-omni-muted">Tokens in</TableHead>
                      <TableHead className="text-omni-muted">Tokens out</TableHead>
                      <TableHead className="text-omni-muted">Cost</TableHead>
                      <TableHead className="text-omni-muted">Quota remaining</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {allStatuses
                      .filter((status) => status.usage)
                      .map((status) => (
                        <TableRow key={status.id} className="border-omni-border/10">
                          <TableCell className="font-medium text-omni-text">{status.id}</TableCell>
                          <TableCell className="text-omni-muted">{formatNumber(status.usage?.requests)}</TableCell>
                          <TableCell className="text-omni-muted">{formatNumber(status.usage?.tokensIn)}</TableCell>
                          <TableCell className="text-omni-muted">{formatNumber(status.usage?.tokensOut)}</TableCell>
                          <TableCell className="text-omni-muted">{formatUsd(status.usage?.costUsd)}</TableCell>
                          <TableCell className="text-omni-muted">
                            {status.usage?.quotaRemainingPct != null
                              ? `${Math.round(status.usage.quotaRemainingPct)}%`
                              : status.usage?.note ?? "—"}
                          </TableCell>
                        </TableRow>
                      ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </section>

        {/* Model catalogue */}
        <section>
          <Card className="border-omni-border/20 bg-omni-panel">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm text-omni-text">Model catalogue</CardTitle>
            </CardHeader>
            <CardContent>
              {providerList.length === 0 ? (
                <p className="text-xs text-omni-muted">No models available.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow className="border-omni-border/15 hover:bg-transparent">
                      <TableHead className="text-omni-muted">Model</TableHead>
                      <TableHead className="text-omni-muted">Provider</TableHead>
                      <TableHead className="text-omni-muted">Context</TableHead>
                      <TableHead className="text-omni-muted">Capabilities</TableHead>
                      <TableHead className="text-omni-muted">Cost / MTok</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {providerList.flatMap((provider) =>
                      provider.models.map((model) => (
                        <TableRow key={`${provider.id}-${model.id}`} className="border-omni-border/10">
                          <TableCell className="font-medium text-omni-text">
                            {model.label}
                            {model.deprecated ? (
                              <span className="ml-2 rounded border border-amber-500/25 bg-amber-500/10 px-1.5 py-0.5 text-[10px] text-amber-300">
                                deprecated
                              </span>
                            ) : null}
                          </TableCell>
                          <TableCell className="text-omni-muted">{provider.name}</TableCell>
                          <TableCell className="text-omni-muted">{formatNumber(model.contextWindow)}</TableCell>
                          <TableCell>
                            <div className="flex flex-wrap gap-1">
                              {model.capabilities.map((cap) => (
                                <span
                                  key={cap}
                                  className="rounded border border-omni-border/20 bg-omni-panel-alt px-1.5 py-0.5 text-[10px] text-omni-muted"
                                >
                                  {titleCase(cap)}
                                </span>
                              ))}
                            </div>
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-omni-muted">
                            {model.costPerMTokIn != null || model.costPerMTokOut != null
                              ? `${formatUsd(model.costPerMTokIn)} / ${formatUsd(model.costPerMTokOut)}`
                              : "—"}
                          </TableCell>
                        </TableRow>
                      )),
                    )}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </section>
      </main>
    </div>
  );
}
