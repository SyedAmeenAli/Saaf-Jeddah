"use client";
import { Check, CircleDashed, Clock, Lock, Minus, OctagonAlert, ShieldCheck, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/hooks";
import { useStore } from "@/lib/store";
import { GROUPS, GROUP_ORDER, type DueState, type Res } from "@/lib/jig";
import { StatusBadge } from "@/components/ui/Glass";
import type { CalState, LogEntry, ReviewStatus } from "@/lib/qc";
import { entryResult, equipmentStatus } from "@/lib/qc";

/** AA-Q02 result mark: tick = Pass, X = Fail, N/A. Always colour + icon + text. Blank = not yet recorded (never N/A). */
export function ResultMark({ r, compact = false }: { r: Res | undefined; compact?: boolean }) {
  const t = useT();
  if (r === "pass") return <span className="inline-flex items-center gap-1 font-semibold text-pass-fg"><Check size={compact ? 13 : 15} strokeWidth={3} />{!compact && t("Pass")}{compact && <span className="sr-only">{t("Pass")}</span>}</span>;
  if (r === "fail") return <span className="inline-flex items-center gap-1 font-semibold text-fail-fg"><X size={compact ? 13 : 15} strokeWidth={3} />{!compact && t("Fail")}{compact && <span className="sr-only">{t("Fail")}</span>}</span>;
  if (r === "na") return <span className="inline-flex items-center gap-1 font-medium text-muted"><Minus size={compact ? 12 : 14} />N/A</span>;
  return <span className="inline-flex items-center gap-1 text-faint"><CircleDashed size={compact ? 12 : 14} />{!compact && t("Not recorded")}{compact && <span className="sr-only">{t("Not recorded")}</span>}</span>;
}

export function ReviewBadge({ s }: { s: ReviewStatus }) {
  const t = useT();
  const m = { awaiting: ["pending", "Pending review"], reviewed: ["locked", "Reviewed"], returned: ["info", "Returned"], investigating: ["fail", "Investigating"] } as const;
  const [k, l] = m[s];
  return <StatusBadge kind={k as "pending"}>{t(l)}</StatusBadge>;
}
export function ResultBadge2({ e }: { e: LogEntry }) {
  const t = useT(); const r = entryResult(e);
  return <StatusBadge kind={r === "pass" ? "pass" : "fail"}>{r === "pass" ? t("Pass") : t("Failed")}</StatusBadge>;
}
export function EquipBadge2({ e, all }: { e: LogEntry; all: LogEntry[] }) {
  const t = useT(); const s = equipmentStatus(e, all);
  const m = { operational: ["pass", "Operational"], hold: ["fail", "On hold"], release_pending: ["pending", "Release pending"], released: ["info", "Released"] } as const;
  const [k, l] = m[s];
  return <StatusBadge kind={k as "pass"}>{t(l)}</StatusBadge>;
}

const DUE: Record<DueState, [string, string, string]> = {
  current: ["pass", "Current", ""], soon: ["pending", "Due soon", ""], due: ["pending", "Due today", ""], overdue: ["fail", "Overdue", ""], unset: ["info", "Interval not set", ""],
};
export function DueBadge({ s }: { s: DueState }) { const t = useT(); const [k, l] = DUE[s]; return <StatusBadge kind={k as "pass"}>{t(l)}</StatusBadge>; }

const CAL: Record<CalState, [string, string]> = {
  current: ["pass", "Current"], soon: ["pending", "Due soon"], overdue: ["fail", "Overdue"], verification: ["info", "Under verification"], unavailable: ["locked", "Unavailable"], awaiting_cert: ["pending", "Awaiting certificate"], unset: ["info", "Frequency not set"],
};
export function CalBadge({ s }: { s: CalState }) { const t = useT(); const [k, l] = CAL[s]; return <StatusBadge kind={k as "pass"}>{t(l)}</StatusBadge>; }

export const LockNote = ({ children }: { children: React.ReactNode }) => <p className="flex items-start gap-1.5 text-xs text-muted"><Lock size={12} className="mt-0.5 shrink-0" />{children}</p>;
export const Src = ({ children }: { children: React.ReactNode }) => <span className="inline-flex items-center gap-1 rounded-full bg-[var(--brand-purple-light)] px-2 py-0.5 text-[11px] font-medium text-teal"><ShieldCheck size={11} />{children}</span>;
export const Warn = ({ children, tone = "warn" }: { children: React.ReactNode; tone?: "warn" | "fail" | "info" }) => (
  <div className={cn("flex items-start gap-2 rounded-xl border px-3 py-2.5 text-sm", tone === "fail" ? "border-[#f1c3c9] bg-[var(--danger-soft)] text-fail-fg" : tone === "info" ? "border-hair bg-[var(--info-soft)] text-fg" : "border-[#f0dcae] bg-[var(--warning-soft)] text-pending-fg")}>
    {tone === "fail" ? <OctagonAlert size={16} className="mt-0.5 shrink-0" /> : <Clock size={16} className="mt-0.5 shrink-0" />}<div className="min-w-0">{children}</div>
  </div>
);

/** Read-only AA-Q02 style view of an entry's four sample-point groups. */
export function LogGrid({ e }: { e: Pick<LogEntry, "groups"> }) {
  const t = useT(); const lang = useStore((s) => s.lang);
  return (
    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
      {GROUP_ORDER.map((g) => {
        const r = e.groups[g];
        return (
          <div key={g} className={cn("rounded-xl border p-3", r ? "border-hair bg-white" : "border-dashed border-hair bg-[var(--surface-secondary)]")}>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-teal">{lang === "ar" ? GROUPS[g].subAr : GROUPS[g].sub}</p>
            <p className="text-sm font-semibold">{lang === "ar" ? GROUPS[g].labelAr : GROUPS[g].label}</p>
            {r ? (
              <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                <dt className="text-muted">{t("Qty. flushed")}</dt><dd className="tnum text-end font-medium">{r.qty === null ? "–" : `${r.qty} L`}</dd>
                <dt className="text-muted">VAC (C/B)</dt><dd className="text-end"><ResultMark r={r.vac} /></dd>
                <dt className="text-muted">CWD</dt><dd className="text-end"><ResultMark r={r.cwd} /></dd>
              </dl>
            ) : <p className="mt-2 text-xs text-faint">{t("Not part of this occasion")}</p>}
          </div>
        );
      })}
    </div>
  );
}
