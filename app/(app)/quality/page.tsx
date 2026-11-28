"use client";
import Link from "next/link";
import { ArrowRight, CalendarCheck, ClipboardList, Plus, Ruler } from "lucide-react";
import { useStore, empName } from "@/lib/store";
import { useCan, useNow, useT } from "@/lib/hooks";
import { calStatus, entryResult, useQc, useQcBoot, useQcTasks } from "@/lib/qc";
import { instType } from "@/lib/jig";
import { cn, fmtDate, fmtTime, startOfDay } from "@/lib/utils";
import { PageHeader } from "@/components/ui/Glass";

const Ref = ({ children }: { children: React.ReactNode }) => <span className="inline-flex rounded-full bg-[var(--brand-purple-light)] px-2.5 py-0.5 text-xs font-medium text-teal">{children}</span>;
const Open = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <Link href={href} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-teal hover:underline">{children}<ArrowRight size={15} className="rtl:rotate-180" /></Link>
);

export default function QualityHub() {
  const ready = useQcBoot(); const t = useT(); const can = useCan(); const now = useNow(60000);
  const lang = useStore((s) => s.lang); const employees = useStore((s) => s.employees);
  const logs = useQc((s) => s.logs); const instruments = useQc((s) => s.instruments);
  const tasks = useQcTasks(Math.floor(now / 60000) * 60000);
  if (!ready) return <div className="skeleton h-96" />;

  const today = startOfDay(now);
  const tl = logs.filter((l) => l.ts >= today);
  const failed = tl.filter((l) => entryResult(l) === "fail").length; const pending = tl.filter((l) => l.review.status === "awaiting").length;
  const act = tasks.filter((x) => x.active);
  const overdue = act.filter((x) => x.state === "overdue"); const dueToday = act.filter((x) => x.state === "due");
  const nextOverdue = [...overdue].sort((a, b) => (a.due ?? 0) - (b.due ?? 0)).slice(0, 4);
  const cal = instruments.map((i) => ({ i, s: calStatus(i, now) }));
  const soon = cal.filter((x) => x.s.state === "soon" || x.s.state === "overdue").sort((a, b) => (a.s.next ?? 0) - (b.s.next ?? 0));
  const canWrite = can("sample") || can("verify");

  return (
    <>
      <PageHeader visible eyebrow={t("Quality Management")} title={t("Fuel Quality & Equipment Assurance")} sub="Daily fuel sampling, routine maintenance checks and instrument calibration for APSCO's fuelling fleet." />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        {/* A: today's activity leads */}
        <section className="glass flex min-w-0 flex-col p-5 md:p-6 lg:col-span-3">
          <div className="flex flex-wrap items-center gap-2"><span className="flex size-9 items-center justify-center rounded-lg bg-[var(--brand-purple-light)] text-teal"><ClipboardList size={18} /></span><h2 className="text-lg">{t("Daily Fuel Sampling")}</h2><Ref>AA-Q02 · Issue 5.00</Ref></div>
          <p className="mt-2 max-w-xl text-sm text-muted">{t("Refuelling vehicle fuel sampling log: four sample points per vehicle, VAC and CWD, signed and reviewed.")}</p>
          <div className="mt-5 flex flex-wrap items-end gap-x-8 gap-y-3">
            <div><p className="font-display text-5xl leading-none tnum">{tl.length}</p><p className="mt-1 text-sm text-muted">{t("records today")}</p></div>
            <ul className="flex flex-wrap gap-x-6 gap-y-1 pb-1 text-sm"><li><b className="tnum text-pass-fg">{tl.length - failed}</b> <span className="text-muted">{t("passed")}</span></li><li><b className={cn("tnum", failed > 0 && "text-fail-fg")}>{failed}</b> <span className="text-muted">{t("failed")}</span></li><li><b className="tnum">{pending}</b> <span className="text-muted">{t("awaiting review")}</span></li></ul>
          </div>
          <ul className="mt-5 divide-y divide-hair border-t border-hair">
            {tl.slice(0, 3).map((l) => (
              <li key={l.id} className="flex min-w-0 items-center gap-3 py-2.5 text-sm"><b className="w-16 shrink-0 font-mono text-[13px]">{l.vehicleId}</b><span className="rounded bg-[var(--surface-tertiary)] px-1.5 py-0.5 text-xs font-bold text-teal">{l.occasion}{l.phase ? `-${l.phase}` : ""}</span><span className="flex-1 truncate text-muted">{empName(employees, l.employeeId, lang)}</span><span className="text-xs text-muted tnum">{fmtTime(l.ts)}</span><span className={cn("text-xs font-semibold", entryResult(l) === "fail" ? "text-fail-fg" : "text-pass-fg")}>{entryResult(l) === "fail" ? t("Failed") : t("Pass")}</span></li>
            ))}
            {tl.length === 0 && <li className="py-3 text-sm text-muted">{t("No records yet today.")}</li>}
          </ul>
          <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 pt-4">
            {canWrite && <Link href="/sampling-log/new" className="cta inline-flex h-11 items-center gap-2 px-5 text-sm font-semibold"><Plus size={16} />{t("New Sampling Entry")}</Link>}
            <Open href="/sampling-log">{t("Open Fuel Sampling Log")}</Open>
          </div>
        </section>

        {/* C: instruments approaching dates */}
        <section className="glass flex min-w-0 flex-col p-5 md:p-6 lg:col-span-2">
          <div className="flex flex-wrap items-center gap-2"><span className="flex size-9 items-center justify-center rounded-lg bg-[var(--brand-purple-light)] text-teal"><Ruler size={18} /></span><h2 className="text-lg">{t("Calibration & Verification")}</h2></div>
          <div className="mt-1"><Ref>JIG 1 · Appendix A17</Ref></div>
          <p className="mt-2 text-sm text-muted">{t("Instruments approaching their calibration dates.")}</p>
          <ul className="mt-4 flex-1 divide-y divide-hair border-t border-hair">
            {soon.slice(0, 4).map(({ i, s }) => (
              <li key={i.id} className="flex items-center gap-3 py-2.5 text-sm"><div className="min-w-0 flex-1"><p className="truncate font-medium">{t(instType(i.typeId).single)}</p><p className="font-mono text-xs text-muted">{i.id}</p></div><div className="text-end"><p className={cn("tnum text-sm font-semibold", s.state === "overdue" ? "text-fail-fg" : "text-pending-fg")}>{s.next ? fmtDate(s.next) : "–"}</p><p className="text-xs text-muted">{s.state === "overdue" ? t("Overdue") : t("Due soon")}</p></div></li>
            ))}
            {soon.length === 0 && <li className="py-3 text-sm text-muted">{t("No instruments are close to their dates.")}</li>}
          </ul>
          <p className="mt-3 text-sm text-muted"><b className="tnum text-fg">{instruments.length}</b> {t("instruments")} · <b className="tnum text-fail-fg">{cal.filter((x) => x.s.state === "overdue").length}</b> {t("overdue")} · <b className="tnum">{cal.filter((x) => x.s.state === "soon").length}</b> {t("due soon")}</p>
          <div className="pt-3"><Open href="/calibration">{t("Open Calibration register")}</Open></div>
        </section>

        {/* B: due and overdue checks lead */}
        <section className="glass min-w-0 p-5 md:p-6 lg:col-span-5">
          <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
            <div className="flex flex-col">
              <div className="flex flex-wrap items-center gap-2"><span className="flex size-9 items-center justify-center rounded-lg bg-[var(--brand-purple-light)] text-teal"><CalendarCheck size={18} /></span><h2 className="text-lg">{t("Maintenance & Quality Control")}</h2></div>
              <div className="mt-1"><Ref>JIG 1 · Appendix A18</Ref></div>
              <p className="mt-2 text-sm text-muted">{t("Scheduled vehicle inspection and equipment assurance, by official due date.")}</p>
              <div className="mt-5 grid grid-cols-2 gap-4"><div className="rounded-xl bg-[var(--danger-soft)] px-4 py-3"><p className="font-display text-3xl leading-none text-fail-fg tnum">{overdue.length}</p><p className="mt-1 text-sm text-fail-fg">{t("Overdue")}</p></div><div className="rounded-xl bg-[var(--warning-soft)] px-4 py-3"><p className="font-display text-3xl leading-none text-pending-fg tnum">{dueToday.length}</p><p className="mt-1 text-sm text-pending-fg">{t("Due Today")}</p></div></div>
              <div className="pt-4"><Open href="/routine-qc">{t("Open Routine QC")}</Open></div>
            </div>
            <ul className="divide-y divide-hair border-t border-hair lg:border-s lg:border-t-0 lg:ps-6">
              {nextOverdue.map((x) => (
                <li key={x.key} className="flex items-center gap-3 py-2.5 text-sm"><div className="min-w-0 flex-1"><p className="truncate font-medium">{t(x.item.name)}</p><p className="text-xs text-muted"><span className="font-mono">{x.assetId}</span> · {t(x.rule.label)} · JIG {x.item.ref}</p></div><p className="tnum text-sm font-semibold text-fail-fg">{x.due ? fmtDate(x.due) : "–"}</p></li>
              ))}
              {nextOverdue.length === 0 && <li className="py-3 text-sm text-muted">{t("No overdue checks.")}</li>}
            </ul>
          </div>
        </section>
      </div>
      <p className="mt-5 text-xs text-muted">{t("Digital records mapped to AA-Q02 and JIG 1 Issue 13. Demonstration data. Not a JIG certification.")}</p>
    </>
  );
}
