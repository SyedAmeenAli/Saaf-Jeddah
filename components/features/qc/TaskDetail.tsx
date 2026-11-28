"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { Check, Info, Lock, Paperclip, ShieldCheck } from "lucide-react";
import { useStore, empName, currentUserId } from "@/lib/store";
import { useCan, useNow, useT } from "@/lib/hooks";
import { cn, fmtDate, fmtDT, startOfDay } from "@/lib/utils";
import { Button, Field, inputCls } from "@/components/ui/Glass";
import { SignBlock } from "@/components/features/Sign";
import { SRC_JIG, VARIATION_TABLE, type Rule } from "@/lib/jig";
import { useQc, useQcTasks, type QcRec } from "@/lib/qc";
import { DueBadge, LockNote, Src, Warn } from "./bits";

const stamp = () => Date.now();
const localDT = (ts: number) => { const d = new Date(ts); const p = (n: number) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
export const freqText = (r: Rule, manuf?: number, t: (s: string) => string = (s) => s) => r.kind === "manuf" ? `${t(r.label)}${manuf ? ` (${Math.min(manuf, r.n ?? 9999)} ${t("months")})` : ""}` : t(r.label);

export function TaskDetail({ taskKey }: { taskKey: string }) {
  const t = useT(); const can = useCan(); const now = useNow(30000);
  const lang = useStore((s) => s.lang); const role = useStore((s) => s.role); const employees = useStore((s) => s.employees); const locations = useStore((s) => s.locations);
  const tasks = useQcTasks(Math.floor(now / 60000) * 60000);
  const recsAll = useQc((s) => s.qcRecs); const complete = useQc((s) => s.completeTask); const annotate = useQc((s) => s.annotateVariance); const reviewQc = useQc((s) => s.reviewQc);
  const manuf = useQc((s) => s.manufMonths);
  const task = tasks.find((x) => x.key === taskKey);
  const recs = useMemo(() => recsAll.filter((r) => r.key === taskKey).sort((a, b) => b.completedAt - a.completedAt), [recsAll, taskKey]);
  const [when, setWhen] = useState(() => localDT(Date.now())); const [completion, setCompletion] = useState<QcRec["completion"]>("completed");
  const [remarks, setRemarks] = useState(""); const [adj, setAdj] = useState(""); const [vr, setVr] = useState(""); const [files, setFiles] = useState<string[]>([]);
  const [signed, setSigned] = useState(false); const [note, setNote] = useState(""); const [sigKey, setSigKey] = useState(0);
  if (!task) return <p className="py-10 text-center text-sm text-muted">{t("Task not found")}</p>;
  const { item, rule } = task; const me = currentUserId(role);
  const completedAt = new Date(when).getTime(); const validWhen = !Number.isNaN(completedAt) && completedAt <= now + 60_000;
  const late = task.due !== null && validWhen && startOfDay(completedAt) > task.due;
  const inWindow = late && task.varEnd !== null && startOfDay(completedAt) <= task.varEnd;
  const loc = locations.find((l) => l.id === task.locationId);
  const canDo = can("sample") || can("verify");
  const needVr = late && vr.trim().length < 5;
  const manufMonths = manuf[item.id] ?? 12;
  const submit = () => {
    const r = complete({ key: task.key, assetId: task.assetId, itemId: item.id, ruleCode: rule.code, completedAt, employeeId: me, completion, remarks, adjustments: adj, evidence: files, varianceReason: vr });
    if (r) { useStore.getState().toast("pass", `${r.ref} recorded. Next due date recalculated.`); setRemarks(""); setAdj(""); setVr(""); setFiles([]); setSigned(false); setSigKey((k) => k + 1); setWhen(localDT(stamp())); }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="glass space-y-3 p-4 md:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-teal">{t(item.category)} · JIG {item.ref}</p>
            <h2 className="font-display text-xl font-semibold md:text-2xl">{t(item.name)}</h2>
            <p className="mt-0.5 text-sm text-muted">{task.assetKind === "location" ? `${loc?.name ?? task.assetId} (${t("location-level task")})` : <><b className="font-mono text-fg">{task.assetId}</b> · {t(task.assetKind === "refueller" ? "Refueller" : "Hydrant dispenser")} · {loc?.name}</>}</p>
          </div>
          <DueBadge s={task.state} />
        </div>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm md:grid-cols-4">
          <div><dt className="text-xs text-muted">{t("Required frequency")}</dt><dd className="font-medium">{freqText(rule, manufMonths, t)}</dd></div>
          <div><dt className="text-xs text-muted">{t("Last completed")}</dt><dd className="tnum font-medium">{fmtDate(task.last)}{!task.lastRec && <span className="block text-[11px] font-normal text-faint">{t("seeded demo baseline")}</span>}</dd></div>
          <div><dt className="text-xs text-muted">{t("Official next due date")}</dt><dd className={cn("tnum font-semibold", task.state === "overdue" && "text-fail-fg")}>{task.due ? fmtDate(task.due) : t("Interval not set")}</dd></div>
          <div><dt className="text-xs text-muted">{t("JIG reference")}</dt><dd className="font-medium">{item.ref} <span className="text-xs text-muted">(p.{item.page})</span></dd></div>
        </dl>
        <div className="flex flex-wrap gap-2"><Src>{SRC_JIG.doc} Issue {SRC_JIG.issue} · {SRC_JIG.a18}</Src></div>
        {rule.note && <Warn tone="info">{t(rule.note)}</Warn>}
        {rule.kind === "stepped" && <Warn tone="info">{t("Interval rule: 10 years from entry into service, then every 5 years thereafter (not a plain 5-year interval from the start).")}</Warn>}
        {rule.kind === "manuf" && <Warn tone="info">{t("Interval follows the manufacturer's recommendation")}{rule.n ? ` (${t("maximum")} ${rule.n / 12} ${t("years")})` : ""}. {t("Configured interval")}: {Math.min(manufMonths, rule.n ?? 9999)} {t("months")} ({t("set by Admin")}).</Warn>}
        {item.link === "calibration" && <p className="text-sm"><Link href="/calibration" className="text-teal underline">{t("Open the Calibration & Verification register")}</Link></p>}
      </div>

      <div className="glass space-y-2 p-4 text-sm">
        <h3 className="font-display text-lg font-semibold">{t("Frequency tolerance")}</h3>
        <p className="text-muted">{t("Tests and checks shall be completed as near as possible to the required timeframe. If a check is completed later than the required interval, the Location Manager annotates it. If it cannot be completed in time, the Variance process applies.")}</p>
        <p>{rule.varDays === null ? <>{t(rule.varNote ?? "")}</> : rule.varDays === 0 ? <>{rule.varNote ? t(rule.varNote) : t("No variation for this period.")}</> : <>{t("Example variation")} (Table 18.2): <b>{rule.varDays} {t("days")}</b>{task.varEnd ? <> → {t("example window ends")} <b className="tnum">{fmtDate(task.varEnd)}</b></> : null}. {rule.varNote ? t(rule.varNote) : ""}</>}</p>
        <p className="text-xs text-muted">{t("The tolerance is not permission to defer: the official due date is unchanged, and any late completion is annotated by the Location Manager.")}</p>
        <details className="text-xs text-muted"><summary className="cursor-pointer">{t("Table 18.2 Acceptable test/check frequency variations")}</summary><table className="tbl mt-2 max-w-sm"><tbody>{VARIATION_TABLE.map((v) => <tr key={v.period}><td>{t(v.period)}</td><td>{t(v.variation)}</td></tr>)}</tbody></table></details>
      </div>

      {canDo ? (
        <div className="glass space-y-3 p-4">
          <h3 className="font-display text-lg font-semibold">{t("Record completion")}</h3>
          <p className="flex items-start gap-1.5 text-xs text-muted"><Info size={12} className="mt-0.5 shrink-0" />{t("The test procedure comes from the controlled APSCO/JIG procedure for")} {item.ref}. {t("SAFAA records that it was done; it sets no pass/fail criteria.")}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Actual completion date/time"><input type="datetime-local" className={inputCls} value={when} max={localDT(now)} onChange={(e) => setWhen(e.target.value)} aria-invalid={!validWhen} /></Field>
            <Field label="Employee"><input className={inputCls} readOnly value={`${empName(employees, me, lang)} (${me})`} /></Field>
          </div>
          <Field label="Outcome"><select className={inputCls} value={completion} onChange={(e) => setCompletion(e.target.value as QcRec["completion"])}><option value="completed">{t("Completed")}</option><option value="completed_with_findings">{t("Completed, findings recorded in remarks")}</option></select></Field>
          {late && (
            <Warn tone={inWindow ? "warn" : "fail"}>
              <p><b>{t("Completed after the official due date")} ({fmtDate(task.due!)}).</b> {inWindow ? t("Within the example variation window, but it still needs the Location Manager's annotation.") : t("Outside the example variation window: the Variance process applies.")}</p>
              <label className="mt-2 block"><span className="mb-1 block text-xs font-medium">{t("Variance reason (required)")}</span><textarea className={cn(inputCls, "!h-auto min-h-12 bg-white py-2.5")} rows={2} value={vr} onChange={(e) => setVr(e.target.value)} aria-invalid={needVr} /></label>
            </Warn>
          )}
          <Field label="Remarks"><textarea className={cn(inputCls, "!h-auto min-h-12 py-3")} rows={remarks ? 3 : 2} value={remarks} onChange={(e) => setRemarks(e.target.value)} /></Field>
          <Field label="Adjustments / repairs carried out (if any)"><input className={inputCls} value={adj} onChange={(e) => setAdj(e.target.value)} /></Field>
          <div><label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-hair bg-white px-3.5 text-sm font-medium text-teal hover:bg-[var(--surface-secondary)]"><Paperclip size={16} />{t("Attach evidence")}<input type="file" multiple className="sr-only" onChange={(e) => setFiles((f) => [...f, ...Array.from(e.target.files ?? []).map((x) => x.name)])} /></label><span className="ms-3 text-xs text-muted">{files.length ? files.join(", ") : t("Demo: only the file name is stored")}</span></div>
          <SignBlock key={sigKey} onReady={setSigned} />
          <Button variant="primary" size="lg" className="w-full" disabled={!signed || !validWhen || needVr} onClick={submit}><Check size={18} /> {t("Record completion")}</Button>
          {(!signed || needVr) && <p className="text-xs text-muted">{t("Still needed")}: {[!signed && t("Signature + PIN"), needVr && t("Variance reason")].filter(Boolean).join(" · ")}</p>}
        </div>
      ) : <LockNote>{t("Read-only for this role")}</LockNote>}

      <section className="glass p-4">
        <h3 className="mb-3 font-display text-lg font-semibold">{t("Previous entries")}</h3>
        {recs.length === 0 ? <p className="text-sm text-muted">{t("No entries recorded in this browser yet. The last completion shown above is a seeded demo baseline.")}</p> : (
          <ul className="space-y-3">
            {recs.map((r) => (
              <li key={r.id} className="rounded-xl border border-hair p-3 text-sm">
                <div className="flex flex-wrap items-center gap-2"><b className="font-mono text-xs">{r.ref}</b><span className="tnum text-muted">{fmtDT(r.completedAt)}</span><span className="text-muted">· {empName(employees, r.employeeId, lang)}</span>{r.review ? <span className="inline-flex items-center gap-1 text-xs text-pass-fg"><ShieldCheck size={12} />{t("Reviewed")}</span> : <span className="text-xs text-pending-fg">{t("Awaiting review")}</span>}</div>
                <p className="mt-1 text-muted">{r.completion === "completed" ? t("Completed") : t("Completed, findings recorded in remarks")}{r.remarks ? ` · ${r.remarks}` : ""}{r.adjustments ? ` · ${t("Adjustments")}: ${r.adjustments}` : ""}</p>
                {r.variance && (
                  <div className="mt-2 rounded-lg bg-[var(--warning-soft)] p-2.5 text-xs text-pending-fg">
                    <p><b>{r.variance.ref}</b> · {r.variance.withinWindow ? t("within example variation window") : t("outside example variation window")} · {r.variance.status === "annotated" ? t("annotated by Location Manager") : t("awaiting Location Manager annotation")}</p>
                    <p>{t("Reason")}: {r.variance.reason}</p>
                    {r.variance.annotation && <p>{t("Annotation")}: {r.variance.annotation} ({empName(employees, r.variance.by ?? "", lang)}, {fmtDT(r.variance.at ?? 0)})</p>}
                    {role === "manager" && r.variance.status === "awaiting" && (
                      <div className="mt-2 flex flex-wrap gap-2"><input className={cn(inputCls, "!h-10 flex-1 bg-white")} placeholder={t("Location Manager annotation")} value={note} onChange={(e) => setNote(e.target.value)} aria-label="Annotation" /><Button size="sm" variant="primary" onClick={() => { if (annotate(r.id, note)) setNote(""); }}>{t("Annotate variance")}</Button></div>
                    )}
                  </div>
                )}
                {can("verify") && !r.review && <Button size="sm" className="mt-2" onClick={() => reviewQc(r.id)}><ShieldCheck size={14} /> {t("Review and countersign")}</Button>}
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 flex items-center gap-1.5 text-xs text-muted"><Lock size={12} />{t("Entries are append-only. A new completion adds a record; it never edits an older one.")}</p>
      </section>
    </div>
  );
}
