"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ChevronRight, CalendarCheck, ShieldAlert } from "lucide-react";
import { useStore, empName } from "@/lib/store";
import { useNow, useT } from "@/lib/hooks";
import { useQc, useQcBoot, useQcTasks, type QcTask } from "@/lib/qc";
import { QC_ITEMS, SRC_JIG, TAB_LABEL, TAB_ORDER, type Tab } from "@/lib/jig";
import { cn, fmtDate, startOfDay } from "@/lib/utils";
import { Chip, Empty, PageHeader, SearchField, Button, inputCls } from "@/components/ui/Glass";
import { ExpandCard, ExpandGroup } from "@/components/ui/Expand";
import { DueBadge, Src, Warn } from "@/components/features/qc/bits";
import { TaskDetail, freqText } from "@/components/features/qc/TaskDetail";

const COLS = "lg:grid lg:grid-cols-[2.2fr_.9fr_.8fr_1fr_.9fr_1fr_.7fr_1.1fr_.9fr_.2fr] lg:items-center lg:gap-2";
const ORDER = { overdue: 0, due: 1, soon: 2, unset: 3, current: 4 } as const;
type SF = "all" | "overdue" | "due" | "soon" | "current";

export default function RoutineQcPage() {
  const ready = useQcBoot(); const t = useT();
  const now = useNow(60000);
  const employees = useStore((s) => s.employees); const lang = useStore((s) => s.lang); const locations = useStore((s) => s.locations); const activeLoc = useStore((s) => s.activeLocation); const role = useStore((s) => s.role);
  const openKey = useSearchParams().get("open");
  const tasks = useQcTasks(Math.floor(now / 60000) * 60000);
  const qcRecs = useQc((s) => s.qcRecs); const confirmed = useQc((s) => s.confirmed);
  const [tab, setTab] = useState<Tab | "all">("daily"); const [q, setQ] = useState(""); const [loc, setLoc] = useState("all"); const [cat, setCat] = useState("all"); const [sf, setSf] = useState<SF>("all"); const [lim, setLim] = useState(50);
  const location = activeLoc !== "all" ? activeLoc : loc;

  const active = useMemo(() => tasks.filter((x) => x.active), [tasks]);
  const base = useMemo(() => active.filter((x) => (location === "all" || x.locationId === location) && (cat === "all" || x.item.category === cat)
    && (!q || `${x.assetId} ${x.item.name} ${x.item.ref}`.toLowerCase().includes(q.toLowerCase()))), [active, location, cat, q]);
  const byTab = useMemo(() => base.filter((x) => tab === "all" || x.rule.tab === tab), [base, tab]);
  const rows = useMemo(() => byTab.filter((x) => sf === "all" || x.state === sf).sort((a, b) => ORDER[a.state] - ORDER[b.state] || (a.due ?? 9e15) - (b.due ?? 9e15) || a.assetId.localeCompare(b.assetId)), [byTab, sf]);
  const count = (s: QcTask["state"]) => base.filter((x) => x.state === s).length;
  const monthStart = new Date(now); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
  const doneMonth = base.filter((x) => x.last >= monthStart.getTime()).length;
  const variances = qcRecs.filter((r) => r.variance?.status === "awaiting").length; const awaitingReview = qcRecs.filter((r) => !r.review).length;
  const cats = useMemo(() => [...new Set(QC_ITEMS.map((i) => i.category))], []);
  const inactive = QC_ITEMS.filter((i) => i.confirm && !confirmed.includes(i.id));
  const tabCount = (k: Tab | "all") => base.filter((x) => k === "all" || x.rule.tab === k).length;
  const respFor = (x: QcTask) => { if (x.lastRec) return empName(employees, x.lastRec.employeeId, lang); const ops = employees.filter((e) => e.role === "operator" && e.locationId === x.locationId); if (!ops.length) return "–"; let h = 0; for (const c of x.key) h = (h + c.charCodeAt(0) * 7) % 997; return empName(employees, ops[h % ops.length].id, lang); };

  if (!ready) return <div className="skeleton h-96" />;
  const kpi: [string, number][] = [[t("Due today"), count("due")], [t("Upcoming"), count("soon")], [t("Overdue"), count("overdue")], [t("Completed this month"), doneMonth], [t("Variances"), variances], [t("Awaiting review"), awaitingReview]];

  return (
    <ExpandGroup>
      <PageHeader visible eyebrow={`${SRC_JIG.doc} ISSUE ${SRC_JIG.issue} · APPENDIX A18`} title={t("Maintenance & Quality Control")} sub="Routine test and inspection schedule for fuelling vehicles, with official due dates from the JIG frequencies."
        actions={role === "admin" ? <Link href="/qc-config"><Button>{t("QC Configuration")}</Button></Link> : undefined} />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {kpi.map(([l, n]) => <div key={l} className="glass px-4 py-3"><p className={cn("font-display text-2xl font-semibold leading-7", l === t("Overdue") && n > 0 && "text-fail-fg")}>{n}</p><p className="text-xs text-muted">{l}</p></div>)}
      </div>
      {inactive.length > 0 && <div className="mb-4"><Warn tone="warn"><b>{t("Awaiting APSCO QC confirmation")}:</b> {inactive.map((i) => t(i.name)).join(", ")}. {t(inactive[0].confirm ?? "")} {t("These schedules stay inactive until confirmed in QC Configuration.")}</Warn></div>}

      <div className="glass mb-4 space-y-3 p-3 md:p-4">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label={t("Frequency")}>
          {TAB_ORDER.map((k) => <Chip key={k} active={tab === k} onClick={() => { setTab(k); setLim(50); }}>{t(TAB_LABEL[k])} ({tabCount(k)})</Chip>)}
          <Chip active={tab === "all"} onClick={() => { setTab("all"); setLim(50); }}>{t("All")} ({tabCount("all")})</Chip>
        </div>
        <div className="grid gap-2 sm:grid-cols-[1fr_12rem_12rem]">
          <SearchField value={q} onChange={(v) => { setQ(v); setLim(50); }} placeholder="REF-014, hose, A5.2.2…" />
          <select aria-label="Location" className={cn(inputCls, "!h-10")} value={location} disabled={activeLoc !== "all"} onChange={(e) => setLoc(e.target.value)}><option value="all">{t("All locations")}</option>{locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select>
          <select aria-label="Category" className={cn(inputCls, "!h-10")} value={cat} onChange={(e) => setCat(e.target.value)}><option value="all">{t("All categories")}</option>{cats.map((c) => <option key={c} value={c}>{t(c)}</option>)}</select>
        </div>
        <div className="flex flex-wrap gap-2">{([["all", "All statuses"], ["overdue", "Overdue"], ["due", "Due today"], ["soon", "Due soon"], ["current", "Current"]] as const).map(([k, l]) => <Chip key={k} active={sf === k} onClick={() => setSf(k)}>{t(l)}</Chip>)}</div>
      </div>

      {rows.length === 0 ? <div className="glass p-8"><Empty title="No tasks match" sub="Change the frequency tab or filters." /></div> : (
        <>
          <div className={cn("hidden px-4 pb-2 text-[11px] font-medium uppercase tracking-wide text-muted", COLS)}>
            <span>{t("Test name")}</span><span>{t("Asset")}</span><span>{t("Location")}</span><span>{t("Frequency")}</span><span>{t("Last completed")}</span><span>{t("Next due")}</span><span>{t("JIG ref")}</span><span>{t("Responsible")}</span><span>{t("Status")}</span><span />
          </div>
          <div className="space-y-2">
            {(openKey && !rows.slice(0, lim).some((r) => r.key === openKey) && tasks.find((x) => x.key === openKey) ? [tasks.find((x) => x.key === openKey)!, ...rows.slice(0, lim)] : rows.slice(0, lim)).map((x) => (
              <ExpandCard key={x.key} id={x.key} title={`${t(x.item.name)} · ${x.assetId}`}
                card={
                  <>
                    <div className={cn("hidden px-4 py-3 text-sm", COLS)}>
                      <span className="font-medium">{t(x.item.name)}{x.pendingVariance && <span className="ms-2 text-[11px] text-pending-fg">({t("variance")})</span>}</span>
                      <span className="font-mono">{x.assetKind === "location" ? x.locationId : x.assetId}</span><span className="text-muted">{x.locationId}</span><span className="text-muted">{freqText(x.rule, undefined, t)}</span>
                      <span className="tnum text-muted">{fmtDate(x.last)}</span><span className={cn("tnum font-medium", x.state === "overdue" && "text-fail-fg")}>{x.due ? fmtDate(x.due) : "–"}</span><span className="text-xs text-muted">{x.item.ref}</span>
                      <span className="truncate text-muted">{respFor(x)}</span><span><DueBadge s={x.state} /></span><ChevronRight size={16} className="text-teal rtl:rotate-180" />
                    </div>
                    <div className="space-y-1.5 p-3.5 lg:hidden">
                      <div className="flex items-start justify-between gap-2"><p className="text-sm font-semibold leading-5">{t(x.item.name)}</p><DueBadge s={x.state} /></div>
                      <p className="text-xs text-muted"><b className="font-mono text-fg">{x.assetKind === "location" ? x.locationId : x.assetId}</b> · {freqText(x.rule, undefined, t)} · JIG {x.item.ref}</p>
                      <p className="text-xs text-muted">{t("Next due")}: <b className={cn("tnum", x.state === "overdue" ? "text-fail-fg" : "text-fg")}>{x.due ? fmtDate(x.due) : "–"}</b></p>
                    </div>
                  </>
                }
                detail={() => <TaskDetail taskKey={x.key} />} />
            ))}
          </div>
          {rows.length > lim && <div className="mt-3 text-center"><Button onClick={() => setLim(lim + 50)}>{t("Show more")} ({rows.length - lim})</Button></div>}
          <p className="mt-3 text-center text-xs text-muted">{rows.length} {t("tasks")}</p>
        </>
      )}
      <p className="mt-6 flex items-start gap-1.5 text-xs text-muted"><CalendarCheck size={12} className="mt-0.5 shrink-0" />{t("Frequencies are the JIG 1 Issue 13 reference configuration, applied only to equipment that has the relevant system. Seeded last-completion dates are demonstration data.")} <Src>{SRC_JIG.a18}</Src></p>
      <p className="mt-2 flex items-center gap-1.5 text-xs text-muted"><ShieldAlert size={12} />{t("Today")}: {fmtDate(startOfDay(now))}</p>
    </ExpandGroup>
  );
}
