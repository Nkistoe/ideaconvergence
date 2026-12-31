import { useEffect, useMemo, useState } from "react";
import { Cpu, KeyRound, Save, ScrollText, ShieldCheck, ShieldAlert, Terminal } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { OfflineBanner } from "@/components/omni/OfflineBanner";
import { OmniHeader } from "@/components/omni/OmniHeader";
import {
  ApiError,
  getAuditLog,
  getProviderConfigs,
  getSettings,
  getSystemInfo,
  listProviders,
  updateProject,
} from "@/lib/api";
import { useActiveProject } from "@/hooks/use-project";
import { useAsync } from "@/hooks/use-omni";
import {
  credentialStoreLabel,
  formatDate,
  isAutoApprovalEnabled,
  parseApprovalPolicies,
  titleCase,
} from "@/lib/omni";
import { cn } from "@/lib/utils";
import type { ProviderId } from "@shared/types";

const OUTCOME_STYLES: Record<string, string> = {
  allowed: "text-emerald-300",
  denied: "text-rose-300",
  info: "text-omni-muted",
  error: "text-amber-300",
};

export default function Settings() {
  const { projects, activeId, activeProject, setActiveId } = useActiveProject();
  const system = useAsync((signal) => getSystemInfo(signal), []);
  const settings = useAsync((signal) => getSettings(signal), []);
  const audit = useAsync((signal) => getAuditLog(200, signal), []);
  const configs = useAsync((signal) => getProviderConfigs(signal), []);
  const providers = useAsync((signal) => listProviders(signal), []);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [preferredProvider, setPreferredProvider] = useState<ProviderId | "none">("none");
  const [autoHandoff, setAutoHandoff] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!activeProject) return;
    setName(activeProject.name);
    setDescription(activeProject.description ?? "");
    setPreferredProvider(activeProject.preferredProvider ?? "none");
    setAutoHandoff(activeProject.autoHandoff);
  }, [activeProject]);

  const info = system.data;
  const autoApproval = isAutoApprovalEnabled(settings.data);
  const policies = useMemo(() => parseApprovalPolicies(settings.data), [settings.data]);
  const anyKeychain = (configs.data ?? []).some((config) => config.inKeychain);

  const saveProject = async () => {
    if (!activeId) {
      toast.error("No project selected.");
      return;
    }
    setSaving(true);
    try {
      await updateProject(activeId, {
        name: name.trim() || undefined,
        description: description.trim(),
        preferredProvider: preferredProvider === "none" ? undefined : preferredProvider,
        autoHandoff,
      });
      toast.success("Project settings saved");
      projects.reload();
    } catch (err) {
      toast.error("Could not save project settings", {
        description: err instanceof ApiError ? err.message : String(err),
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-omni-bg">
      <OmniHeader />

      <main className="mx-auto w-full max-w-5xl flex-1 space-y-8 px-4 py-8 sm:px-6 lg:px-8">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-bold text-white">Settings</h1>
          <p className="max-w-2xl text-sm text-omni-muted">
            Project preferences, security policy, and environment compatibility. All state lives on your machine.
          </p>
        </div>

        {system.error ? <OfflineBanner error={system.error} onRetry={system.reload} /> : null}

        {/* Project settings */}
        <Card className="border-omni-border/20 bg-omni-panel">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm text-omni-text">
              <Cpu className="h-4 w-4 text-omni-lilac" />
              Project settings
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {!activeId ? (
              <p className="text-xs text-omni-muted">No project selected. Create one from the dashboard.</p>
            ) : (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-medium uppercase tracking-wide text-omni-muted">Project</label>
                    <Select value={activeId} onValueChange={(value) => setActiveId(value)}>
                      <SelectTrigger className="h-9 border-omni-border/25 bg-omni-panel-alt/70 text-sm text-omni-text">
                        <SelectValue placeholder="Select project" />
                      </SelectTrigger>
                      <SelectContent className="border-omni-border/25 bg-omni-panel">
                        {(projects.data ?? []).map((project) => (
                          <SelectItem key={project.id} value={project.id} className="text-sm">
                            {project.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-medium uppercase tracking-wide text-omni-muted">Name</label>
                    <Input
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      className="h-9 border-omni-border/25 bg-omni-panel-alt/70 text-sm text-omni-text focus-visible:ring-omni-violet/60"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-medium uppercase tracking-wide text-omni-muted">Description</label>
                  <Textarea
                    value={description}
                    onChange={(event) => setDescription(event.target.value)}
                    placeholder="What is this project for?"
                    className="min-h-[64px] resize-none border-omni-border/25 bg-omni-panel-alt/70 text-sm text-omni-text placeholder:text-omni-muted focus-visible:ring-omni-violet/60"
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-medium uppercase tracking-wide text-omni-muted">
                      Preferred provider
                    </label>
                    <Select
                      value={preferredProvider}
                      onValueChange={(value) => setPreferredProvider(value as ProviderId | "none")}
                    >
                      <SelectTrigger className="h-9 border-omni-border/25 bg-omni-panel-alt/70 text-sm text-omni-text">
                        <SelectValue placeholder="None" />
                      </SelectTrigger>
                      <SelectContent className="border-omni-border/25 bg-omni-panel">
                        <SelectItem value="none" className="text-sm">
                          None
                        </SelectItem>
                        {(providers.data ?? []).map((provider) => (
                          <SelectItem key={provider.id} value={provider.id} className="text-sm">
                            {provider.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex items-end">
                    <label className="flex w-full items-center justify-between rounded-lg border border-omni-border/20 bg-omni-panel-alt/50 px-3 py-2">
                      <span className="text-xs text-omni-text">
                        Auto-handoff
                        <span className="ml-2 text-[10px] text-omni-muted">on failure, retry with another provider</span>
                      </span>
                      <Switch checked={autoHandoff} onCheckedChange={setAutoHandoff} />
                    </label>
                  </div>
                </div>

                <div className="flex justify-end">
                  <Button
                    onClick={saveProject}
                    disabled={saving}
                    className="h-9 gap-1.5 bg-omni-violet text-white hover:bg-omni-violet/90"
                  >
                    <Save className="h-4 w-4" />
                    {saving ? "Saving…" : "Save project"}
                  </Button>
                </div>
              </>
            )}
          </CardContent>
        </Card>

        {/* Security settings */}
        <Card className="border-omni-border/20 bg-omni-panel">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm text-omni-text">
              <ShieldCheck className="h-4 w-4 text-omni-lilac" />
              Security
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {autoApproval ? (
              <div
                role="alert"
                className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/[0.08] p-3"
              >
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                <p className="text-xs leading-relaxed text-amber-200/90">
                  Blanket auto-approval is currently enabled. Consequential actions run without a human decision.
                </p>
              </div>
            ) : (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/[0.05] p-3">
                <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-300" />
                <p className="text-xs text-emerald-200/90">
                  Human-in-the-loop is on: consequential actions wait in the Approval centre.
                </p>
              </div>
            )}

            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-omni-muted">Approval policy</p>
              {policies && policies.length > 0 ? (
                <ul className="space-y-1.5">
                  {policies.map((policy, index) => (
                    <li
                      key={policy.id ?? policy.kind ?? index}
                      className="flex items-center gap-3 rounded-lg border border-omni-border/15 bg-omni-panel-alt/40 px-3 py-2"
                    >
                      <span className="text-xs font-medium text-omni-text">
                        {policy.label ?? titleCase(policy.kind ?? "policy")}
                      </span>
                      {policy.description ? (
                        <span className="truncate text-[11px] text-omni-muted">{policy.description}</span>
                      ) : null}
                      <span
                        className={cn(
                          "ml-auto shrink-0 rounded-full border px-2 py-0.5 text-[10px]",
                          policy.autoApprove
                            ? "border-amber-500/30 bg-amber-500/10 text-amber-300"
                            : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
                        )}
                      >
                        {policy.autoApprove ? "Auto-approve" : "Requires approval"}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-omni-muted">
                  The backend did not report an explicit policy list; default policy is to require approval for
                  consequential actions.
                </p>
              )}
            </div>

            <Separator className="bg-omni-border/15" />

            <div className="flex items-center gap-3">
              <KeyRound className="h-4 w-4 text-omni-lilac" />
              <div className="space-y-0.5">
                <p className="text-xs font-medium text-omni-text">Credential storage</p>
                <p className="text-[11px] text-omni-muted">
                  {credentialStoreLabel(anyKeychain, info?.keychainAvailable ?? false)}
                </p>
              </div>
            </div>

            {info && !info.isMacOS ? (
              <div className="rounded-xl border border-omni-border/20 bg-omni-panel-alt/40 p-3">
                <p className="text-[11px] leading-relaxed text-omni-muted">
                  This host is not macOS, so credentials are held in an encrypted file rather than the system
                  Keychain. Treat the Omni state directory as sensitive and keep it off shared volumes.
                </p>
              </div>
            ) : null}
          </CardContent>
        </Card>

        {/* Compatibility */}
        <Card className="border-omni-border/20 bg-omni-panel">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm text-omni-text">
              <Terminal className="h-4 w-4 text-omni-lilac" />
              Compatibility
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {!info ? (
              <p className="text-xs text-omni-muted">{system.loading ? "Reading system info…" : "System info unavailable."}</p>
            ) : (
              <>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
                  <Stat label="App version" value={info.appVersion} />
                  <Stat label="Platform" value={`${info.platform} ${info.platformRelease}`} />
                  <Stat label="Node" value={info.nodeVersion} />
                  <Stat label="macOS host" value={info.isMacOS ? "Yes" : "No"} />
                  <Stat label="Keychain" value={info.keychainAvailable ? "Available" : "Unavailable"} />
                  <Stat label="Uptime" value={`${Math.floor(info.uptimeSec / 60)} min`} />
                  <div className="col-span-2 sm:col-span-3">
                    <Stat label="Workspace root" value={info.workspaceRoot} mono />
                  </div>
                </dl>

                {info.packagingNotice ? (
                  <div className="rounded-xl border border-amber-500/25 bg-amber-500/[0.07] p-3">
                    <p className="text-xs leading-relaxed text-amber-200/90">{info.packagingNotice}</p>
                  </div>
                ) : null}
              </>
            )}
          </CardContent>
        </Card>

        {/* Audit log */}
        <Card className="border-omni-border/20 bg-omni-panel">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm text-omni-text">
              <ScrollText className="h-4 w-4 text-omni-lilac" />
              Audit log
            </CardTitle>
          </CardHeader>
          <CardContent>
            {audit.error ? (
              <OfflineBanner error={audit.error} onRetry={audit.reload} />
            ) : audit.loading ? (
              <p className="text-xs text-omni-muted">Loading audit entries…</p>
            ) : (audit.data ?? []).length === 0 ? (
              <p className="text-xs text-omni-muted">No audit entries recorded yet.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow className="border-omni-border/15 hover:bg-transparent">
                    <TableHead className="text-omni-muted">Time</TableHead>
                    <TableHead className="text-omni-muted">Actor</TableHead>
                    <TableHead className="text-omni-muted">Action</TableHead>
                    <TableHead className="text-omni-muted">Target</TableHead>
                    <TableHead className="text-omni-muted">Outcome</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(audit.data ?? []).map((entry) => (
                    <TableRow key={entry.id} className="border-omni-border/10">
                      <TableCell className="whitespace-nowrap text-omni-muted">{formatDate(entry.at)}</TableCell>
                      <TableCell className="text-omni-text">{entry.actor}</TableCell>
                      <TableCell className="text-omni-text">{entry.action}</TableCell>
                      <TableCell className="max-w-xs truncate font-mono text-[11px] text-omni-muted">
                        {entry.target ?? "—"}
                      </TableCell>
                      <TableCell className={cn("font-medium", OUTCOME_STYLES[entry.outcome] ?? "text-omni-muted")}>
                        {entry.outcome}
                        {entry.detail ? (
                          <span className="block text-[10px] font-normal text-omni-muted/70">{entry.detail}</span>
                        ) : null}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}

function Stat({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="space-y-0.5">
      <dt className="text-[10px] font-semibold uppercase tracking-wide text-omni-muted/70">{label}</dt>
      <dd className={cn("truncate text-xs text-omni-text", mono && "font-mono")} title={value}>
        {value}
      </dd>
    </div>
  );
}
