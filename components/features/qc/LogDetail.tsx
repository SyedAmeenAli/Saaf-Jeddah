"use client";
import { useState } from "react";
import Link from "next/link";
import { FileText, Link2, Lock, MessageSquarePlus, RotateCcw, Search, ShieldCheck, Unlock } from "lucide-react";
import { useStore, empName } from "@/lib/store";
import { useCan, useT } from "@/lib/hooks";
import { cn, fmtDT, fmtTime } from "@/lib/utils";
import { Button, Field, inputCls } from "@/components/ui/Glass";
import { SignModal } from "@/components/features/Sign";
import { OCC, SRC_AAQ02, type OccCode } from "@/lib/jig";
import { entryResult, equipmentStatus, failedGroups, useQc, type LogEntry } from "@/lib/qc";
import { GROUPS } from "@/lib/jig";
import { EquipBadge2, LogGrid, LockNote, ResultBadge2, ReviewBadge, Src, Warn } from "./bits";
import { buildLogPdf, downloadBlob } from "@/lib/logPdf";
import { startOfDay } from "@/lib/utils";

export const occLabel = (c: OccCode, phase?: string) => `${c}${phase ? `-${phase}` : ""}`;

export function LogDetail({ id }: { id: string }) {
  const t = useT(); const can = useCan();
  const lang = useStore((s) => s.lang); const role = useStore((s) => s.role); const employees = useStore((s) => s.employees);
  const all = useQc((s) => s.logs); const review = useQc((s) => s.reviewLog); const release = useQc((s) => s.releaseLog);
  const e = all.find((l) => l.id === id);
  const [note, setNote] = useState(""); const [verify, setVerify] = useState(false); const [rel, setRel] = useState(false); const [relNote, setRelNote] = useState("");
  if (!e) return <p className="py-10 text-center text-sm text-muted">{t("Record not found")}</p>;
  const res = entryResult(e); const eq = equipmentStatus(e, all);
  const name = (x: string) => empName(employees, x, lang);
  const parent = e.linkedTo ? all.find((l) => l.id === e.linkedTo) : undefined;
  const children = all.filter((l) => l.linkedTo === e.id);
  const original = e.resampleOf ? all.find((l) => l.id === e.resampleOf) : undefined;
  const resamples = all.filter((l) => l.resampleOf === e.id);
  const sup = can("verify"); const awaiting = e.review.status === "awaiting";
  const exportOne = async () => downloadBlob(await buildLogPdf([e], { title: "AA-Q02", vehicleId: e.vehicleId, airport: e.airport, from: e.ts, to: e.ts, empName: (x) => empName(employees, x, "en"), reviewedBy: e.review.by ? [{ id: e.review.by, name: empName(employees, e.review.by, "en"), at: e.review.at ?? e.ts }] : [] }), `AA-Q02-${e.ref}.pdf`);
  const exportDay = async () => {
    const d0 = startOfDay(e.ts); const day = all.filter((l) => l.vehicleId === e.vehicleId && l.ts >= d0 && l.ts < d0 + 86_400_000);
    const rv = (day.every((l) => l.review.status === "reviewed") ? day.filter((l) => l.review.by) : []).map((l) => ({ id: l.review.by!, name: empName(employees, l.review.by!, "en"), at: l.review.at ?? l.ts }));
    downloadBlob(await buildLogPdf(day, { title: "AA-Q02", vehicleId: e.vehicleId, airport: e.airport, from: d0, to: d0, empName: (x) => empName(employees, x, "en"), reviewedBy: rv.slice(0, 1) }), `AA-Q02-${e.vehicleId}-${new Date(d0).toISOString().slice(0, 10)}.pdf`);
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="glass space-y-3 p-4 md:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-mono text-xs text-muted">{e.ref}</p>
            <h2 className="font-display text-2xl font-semibold">{e.vehicleId} <span className="text-muted">· {occLabel(e.occasion, e.phase)}</span></h2>
            <p className="text-sm text-muted">{lang === "ar" ? OCC[e.occasion].labelAr : OCC[e.occasion].label} · {e.airport}</p>
          </div>
          <div className="flex flex-wrap gap-2"><Button size="sm" onClick={exportOne}><FileText size={14} /> {t("This entry PDF")}</Button><Button size="sm" onClick={exportDay}><FileText size={14} /> {t("Daily record PDF")}</Button></div>
        </div>
        <div className="grid grid-cols-3 gap-2 rounded-xl bg-[var(--surface-secondary)] p-3 text-xs">
          <div><p className="text-muted">{t("Test result")}</p><div className="mt-1"><ResultBadge2 e={e} /></div></div>
          <div><p className="text-muted">{t("Review status")}</p><div className="mt-1"><ReviewBadge s={e.review.status} /></div></div>
          <div><p className="text-muted">{t("Equipment status")}</p><div className="mt-1"><EquipBadge2 e={e} all={all} /></div></div>
        </div>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm md:grid-cols-4">
          <div><dt className="text-xs text-muted">{t("Date")}</dt><dd className="tnum font-medium">{fmtDT(e.ts)}</dd></div>
          <div><dt className="text-xs text-muted">{t("Employee")}</dt><dd className="font-medium">{name(e.employeeId)}<span className="block font-mono text-xs text-muted">{e.employeeId}</span></dd></div>
          <div><dt className="text-xs text-muted">{t("Fuel loading from Tank No.")}</dt><dd className="font-medium">{e.fuelTank || "–"}</dd></div>
          <div><dt className="text-xs text-muted">ADR</dt><dd className="font-medium">{e.adr || "–"}</dd></div>
        </dl>
        <div className="flex flex-wrap gap-2"><Src>{e.sourceRev}</Src>{e.airportCorrected && <Src>{t("Airport corrected by authorised user")}</Src>}</div>
      </div>

      {res === "fail" && (
        <Warn tone="fail">
          <b>{t("Failed")}: {failedGroups(e).map((g) => (lang === "ar" ? GROUPS[g].labelAr : GROUPS[g].label)).join(", ")}.</b> {t("The failed result is permanent and is never overwritten.")}
          {eq === "hold" && <> {t("Equipment is on hold until a passing linked re-sample is reviewed and an authorised release is recorded.")}</>}
          {resamples.length > 0 && <> {t("Re-sample")}: {resamples.map((r) => <Link key={r.id} className="underline" href={`/sampling-log?open=${r.id}`}>{r.ref.slice(-14)} ({entryResult(r) === "pass" ? t("Pass") : t("Fail")})</Link>)}</>}
        </Warn>
      )}
      {original && <Warn tone="info"><Link2 size={14} className="me-1 inline" />{t("Re-sample of failed entry")} <Link className="font-mono underline" href={`/sampling-log?open=${original.id}`}>{original.ref}</Link></Warn>}

      <section><h3 className="mb-2 font-display text-lg font-semibold">{t("Sample points")}</h3><LogGrid e={e} /></section>

      {(e.hose || e.settle || e.remarks || e.evidence.length > 0) && (
        <section className="glass space-y-2 p-4 text-sm">
          {e.settle && <p><b>{t("Settling")}:</b> {fmtTime(e.settle.startedAt)} → {fmtTime(e.settle.startedAt + e.settle.minutes * 60_000)} ({e.settle.minutes} {t("minutes")}){e.settle.simulated ? ` · ${t("DEMO: clock accelerated")}` : ""}</p>}
          {e.hose && <p><b>{t("Check hose end and strainer")} (DF):</b> {t("Type")} {e.hose.type || "–"} · {t("Time")} {e.hose.time || "–"} · {t("By")} {name(e.hose.by)}{e.hose.remarks ? ` · ${e.hose.remarks}` : ""}</p>}
          {e.remarks && <p><b>{t("Action taken / Remarks")}:</b> {e.remarks}</p>}
          {e.evidence.length > 0 && <p><b>{t("Evidence")}:</b> {e.evidence.join(", ")} <span className="text-xs text-muted">({t("demo: file names only")})</span></p>}
        </section>
      )}

      {(parent || children.length > 0) && (
        <section className="glass p-4 text-sm"><h3 className="mb-2 font-display text-lg font-semibold">{t("Linked records")}</h3>
          <ul className="space-y-1">{[parent, ...children].filter(Boolean).map((l) => <li key={l!.id}><Link className="font-mono text-teal underline" href={`/sampling-log?open=${l!.id}`}>{occLabel(l!.occasion, l!.phase)} · {l!.ref}</Link> <span className="text-muted">{l === parent ? t("(earlier step)") : t("(later step)")}</span></li>)}</ul></section>
      )}

      <section className="glass p-4">
        <h3 className="mb-3 font-display text-lg font-semibold">{t("Review")}</h3>
        <dl className="mb-3 grid grid-cols-2 gap-3 text-sm">
          <div><dt className="text-xs text-muted">{t("Reviewed By")}</dt><dd className="font-medium">{e.review.by ? name(e.review.by) : "–"}</dd></div>
          <div><dt className="text-xs text-muted">{t("Date")}</dt><dd className="tnum font-medium">{e.review.at ? fmtDT(e.review.at) : "–"}</dd></div>
        </dl>
        {e.review.remarks && <p className="mb-3 text-sm text-muted">“{e.review.remarks}”</p>}
        {sup ? (
          <div className="space-y-3">
            <Field label="Supervisor remarks / reason"><textarea className={cn(inputCls, "!h-auto min-h-12 py-3")} rows={2} value={note} onChange={(x) => setNote(x.target.value)} /></Field>
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" disabled={!awaiting || res === "fail"} onClick={() => setVerify(true)} title={res === "fail" ? t("A failed result cannot be verified as an ordinary pass") : undefined}><ShieldCheck size={16} /> {t("Verify")}</Button>
              <Button disabled={e.review.status === "reviewed"} onClick={() => { if (review(e.id, "return", note)) setNote(""); }}><RotateCcw size={16} /> {t("Return for correction")}</Button>
              <Button disabled={e.review.status === "reviewed" || e.review.status === "investigating"} onClick={() => { if (review(e.id, "investigate", note)) setNote(""); }}><Search size={16} /> {t("Request investigation")}</Button>
              <Button onClick={() => { if (review(e.id, "remark", note)) setNote(""); }}><MessageSquarePlus size={16} /> {t("Add remarks")}</Button>
              <Button disabled={!(e.review.status === "reviewed" && !e.review.countersigned)} onClick={() => review(e.id, "countersign", "")}>{t("Countersign")}</Button>
            </div>
            {res === "fail" && <LockNote>{t("A failed sample is not verified as an ordinary pass. Request an investigation, record a passing re-sample, then record the authorised release.")}</LockNote>}
            {eq === "release_pending" && can("release") && <Button variant="primary" onClick={() => setRel(true)}><Unlock size={16} /> {t("Record authorised release")}</Button>}
          </div>
        ) : <LockNote>{t(role === "operator" ? "Review is performed by a supervisor." : "Read-only for this role")}</LockNote>}
        {(res === "fail" && eq === "hold" && (can("sample") || can("verify"))) && <div className="mt-3"><Link href={`/sampling-log/new?resample=${encodeURIComponent(e.id)}`}><Button variant="primary">{t("Record re-sample")}</Button></Link></div>}
        {e.review.status === "reviewed" && <LockNote>{t("Reviewed records are locked. Corrections are made through a new linked record.")}</LockNote>}
      </section>

      <section className="glass p-4"><h3 className="mb-3 font-display text-lg font-semibold">{t("History")}</h3>
        <ol className="relative space-y-3 ps-5"><span className="absolute bottom-2 start-[0.45rem] top-2 w-px bg-hair-strong" />
          {e.history.map((h, i) => <li key={i} className="relative"><span className="absolute -start-[1.05rem] top-1.5 size-2.5 rounded-full bg-teal ring-4 ring-[var(--bg)]" /><p className="text-sm font-semibold">{t(h.action.replace(/ \(re-sample of .*\)/, ""))}</p><p className="text-xs text-muted">{fmtDT(h.ts)} · {name(h.actor)}{h.note ? ` · ${h.note}` : ""}</p></li>)}
          {e.release && <li className="relative"><span className="absolute -start-[1.05rem] top-1.5 size-2.5 rounded-full bg-pass ring-4 ring-[var(--bg)]" /><p className="text-sm font-semibold">{t("Authorised release")}</p><p className="text-xs text-muted">{fmtDT(e.release.at)} · {name(e.release.by)} · {e.release.note}</p></li>}
        </ol>
        <p className="mt-3 flex items-center gap-1.5 text-xs text-muted"><Lock size={12} /> {SRC_AAQ02.doc}: {t("append-only history")}</p>
      </section>

      <SignModal open={verify} onClose={() => setVerify(false)} title={t("Verify and countersign")} confirmLabel={t("Verify and countersign")} onConfirm={() => review(e.id, "verify", note)}>
        <p className="text-sm text-muted">{e.ref}: {t("Reviewed records are locked.")}</p>
      </SignModal>
      <SignModal open={rel} onClose={() => setRel(false)} title={t("Authorised release")} confirmLabel={t("Record release")} onConfirm={() => release(e.id, relNote)}>
        <Field label="Release decision / reference"><input className={inputCls} value={relNote} onChange={(x) => setRelNote(x.target.value)} placeholder="Authorised per APSCO procedure…" /></Field>
        <p className="text-xs text-muted">{t("SAFAA records the authorised decision. It does not decide fitness for operation.")}</p>
      </SignModal>
    </div>
  );
}
