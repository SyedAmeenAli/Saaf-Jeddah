"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, Check, ChevronDown, FlaskConical, Info, Lock, Paperclip, Send, Timer, X } from "lucide-react";
import { useStore, empName, currentUserId } from "@/lib/store";
import { useCan, useNow, useT } from "@/lib/hooks";
import { cn, fmtDT, fmtTime } from "@/lib/utils";
import { Button, Field, SearchField, inputCls, StatusBadge } from "@/components/ui/Glass";
import { SignBlock } from "@/components/features/Sign";
import { GROUPS, GROUP_ORDER, OCC, OCC_ORDER, SRC_AAQ02, occasionFor, type GroupId, type OccCode, type Res } from "@/lib/jig";
import { entryResult, equipmentStatus, simulateSettled, useQc, type GroupRec, type LogEntry } from "@/lib/qc";
import { LogGrid, ResultMark, Warn, Src } from "./bits";
import { spring } from "@/lib/motion";
import { buildLogPdf, downloadBlob } from "@/lib/logPdf";

const STEPS = ["Equipment", "Occasion", "Sample points", "Additional checks", "Sign-off", "Review & submit"] as const;
const blank = (): GroupRec => ({ qty: null, vac: null, cwd: null });

function Stepper({ at }: { at: number }) {
  const t = useT();
  return (
    <div className="mb-5">
      <p className="text-sm font-semibold">{t("Step")} {at + 1} / {STEPS.length} <span className="font-normal text-muted">· {t(STEPS[at])}</span></p>
      <div className="mt-2 flex gap-1" aria-hidden="true">{STEPS.map((_, i) => <span key={i} className={cn("h-1.5 flex-1 rounded-full", i <= at ? "bg-teal" : "bg-[var(--surface-tertiary)]")} />)}</div>
      <ol className="mt-2 hidden gap-1 text-[11px] text-muted sm:flex">{STEPS.map((s, i) => <li key={s} className={cn("flex-1", i === at && "font-semibold text-teal")}>{t(s)}</li>)}</ol>
    </div>
  );
}

const Seg = ({ value, onChange, label }: { value: Res; onChange: (r: Res) => void; label: string }) => (
  <div role="group" aria-label={label} className="grid grid-cols-3 gap-2">
    {([["pass", "Pass", Check], ["fail", "Fail", X], ["na", "N/A", null]] as const).map(([k, l, I]) => (
      <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(k)}
        className={cn("flex h-12 items-center justify-center gap-1.5 rounded-xl border text-sm font-semibold transition-colors",
          value === k ? (k === "pass" ? "border-pass bg-[var(--success-soft)] text-pass-fg" : k === "fail" ? "border-fail bg-[var(--danger-soft)] text-fail-fg" : "border-teal bg-[var(--brand-purple-light)] text-teal") : "border-hair bg-white text-fg hover:bg-[var(--surface-secondary)]")}>
        {I && <I size={16} strokeWidth={2.6} />}{l}
      </button>
    ))}
  </div>
);

export function LogWizard() {
  const t = useT(); const router = useRouter(); const sp = useSearchParams(); const can = useCan();
  const lang = useStore((s) => s.lang); const role = useStore((s) => s.role);
  const vehicles = useStore((s) => s.vehicles); const employees = useStore((s) => s.employees); const locations = useStore((s) => s.locations);
  const caps = useQc((s) => s.caps); const logs = useQc((s) => s.logs); const settings = useQc((s) => s.settings); const submit = useQc((s) => s.submitLog);
  const now = useNow(1000);
  const gl = (g: GroupId) => (lang === "ar" ? GROUPS[g].labelAr : GROUPS[g].label);

  const resampleId = sp.get("resample");
  const resample = resampleId ? logs.find((l) => l.id === resampleId) : undefined;
  const [step, setStep] = useState(0);
  const [vid, setVid] = useState<string>(resample?.vehicleId ?? sp.get("v") ?? "");
  const [q, setQ] = useState("");
  const [occ, setOcc] = useState<OccCode | null>(resample?.occasion ?? null);
  const [phase, setPhase] = useState<"A" | "B" | undefined>(resample?.phase);
  const [picked, setPicked] = useState<GroupId[]>([]);
  const [recs, setRecs] = useState<Partial<Record<GroupId, GroupRec>>>({});
  const [open, setOpen] = useState<GroupId | "none" | null>(null);
  const [settle, setSettle] = useState<LogEntry["settle"] | undefined>();
  const [hose, setHose] = useState(() => ({ type: "DF", time: fmtTime(Date.now()), by: currentUserId(useStore.getState().role), remarks: "" }));
  const [tank, setTank] = useState(""); const [adr, setAdr] = useState(""); const [remarks, setRemarks] = useState(""); const [files, setFiles] = useState<string[]>([]);
  const me = currentUserId(role);
  const [emp, setEmp] = useState(me); const [signed, setSigned] = useState(false);
  const [airportOv, setAirport] = useState<string | null>(null); const [airportEdit, setAirportEdit] = useState(false);
  const [done, setDone] = useState<LogEntry | null>(null);

  const v = vehicles.find((x) => x.id === vid);
  const vcaps = v ? caps[v.id] ?? [] : [];
  const loc = locations.find((l) => l.id === v?.locationId);
  const airport = airportOv ?? loc?.name ?? "";

  const vlogs = useMemo(() => logs.filter((l) => l.vehicleId === vid), [logs, vid]);
  const holds = vlogs.filter((l) => entryResult(l) === "fail" && equipmentStatus(l, logs) === "hold");
  /* DF -> DF1 dependency */
  const df = useMemo(() => {
    const recent = vlogs.filter((l) => l.ts > now - 24 * 3600_000);
    const dfs = recent.filter((l) => l.occasion === "DF").sort((a, b) => b.ts - a.ts);
    const lastDf = dfs[0];
    const dfPass = dfs.find((d) => entryResult(d) === "pass" && !recent.some((x) => x.occasion === "DF1" && x.phase === "A" && x.linkedTo === d.id));
    const a = recent.find((x) => x.occasion === "DF1" && x.phase === "A" && !recent.some((y) => y.occasion === "DF1" && y.phase === "B" && y.linkedTo === x.id));
    return { lastDf, dfPass, a, blocked: lastDf && entryResult(lastDf) === "fail" ? lastDf : undefined };
  }, [vlogs, now]);

  const avail = (c: OccCode) => {
    if (!v) return { ok: false, groups: [] as GroupId[], reason: "Select equipment first" };
    if (c === "DF1") {
      if (df.blocked) return { ok: false, groups: [] as GroupId[], reason: `DF failed (${df.blocked.ref}). DF1 is blocked: follow the failure-management workflow.` };
      if (df.a) return occasionFor("DF1", v.type, vcaps, "B");
      if (df.dfPass) return occasionFor("DF1", v.type, vcaps, "A");
      const base = occasionFor("DF1", v.type, vcaps, "A");
      return base.ok ? { ok: false, groups: [] as GroupId[], reason: "DF1 follows a passed DF check. Record DF first." } : base;
    }
    return occasionFor(c, v.type, vcaps, phase);
  };
  const cur = occ ? avail(occ) : null;
  const needSettle = !!occ && (occ === "AL" || occ === "DF" || (occ === "DF1" && phase === "B"));
  const minutes = settings.settleMin;
  const settleLeft = settle ? Math.max(0, settle.startedAt + settle.minutes * 60_000 - now) : 0;
  const settleOk = !needSettle || !settings.enforceSettle || (!!settle && settleLeft === 0);
  const required: GroupId[] = occ && cur?.ok ? (OCC[occ].selectable ? picked : cur.groups) : [];
  const done4 = required.filter((g) => recs[g] && recs[g]!.vac !== null && recs[g]!.cwd !== null && recs[g]!.qty !== null).length;
  const anyFail = required.some((g) => recs[g]?.vac === "fail" || recs[g]?.cwd === "fail");

  const pickOcc = (c: OccCode) => {
    setOcc(c); setRecs({}); setPicked([]); setSettle(undefined); setOpen(null);
    if (c === "DF1") setPhase(df.a ? "B" : "A"); else setPhase(undefined);
  };
  const set = (g: GroupId, p: Partial<GroupRec>) => setRecs((r) => ({ ...r, [g]: { ...(r[g] ?? blank()), ...p } }));

  const empRec = employees.find((e) => e.id.toLowerCase() === emp.trim().toLowerCase());
  const authorised = !!empRec && empRec.role !== "manager" && empRec.role !== "admin" && (empRec.role === "supervisor" || empRec.certExpiry > now);
  const canWrite = can("sample") || can("verify");

  const blockers = (s: number): string[] => {
    const m: string[] = [];
    if (s === 0) { if (!v) m.push("Select equipment"); if (!airport.trim()) m.push("Airport"); }
    if (s === 1) { if (!occ) m.push("Select an occasion"); else if (!cur?.ok) m.push("Occasion not available"); }
    if (s === 2) {
      if (!required.length) m.push("Select at least one sampling point");
      if (!settleOk) m.push(t("Wait for the 10-minute settling period"));
      required.forEach((g) => { const r = recs[g]; if (!r || r.qty === null || r.qty < 0) m.push(`${gl(g)}: ${t("quantity flushed")}`); if (!r || r.vac === null) m.push(`${gl(g)}: VAC`); if (!r || r.cwd === null) m.push(`${gl(g)}: CWD`); });
    }
    if (s === 3) { if (anyFail && remarks.trim().length < 5) m.push("Failure explanation (remarks)"); if (OCC[occ!]?.hose && !hose.time) m.push("Hose-end check time"); }
    if (s === 4) { if (!authorised) m.push("Authorised employee number"); if (!signed) m.push("Signature + PIN"); }
    return m;
  };
  const b = blockers(step);

  const doSubmit = () => {
    if (!v || !occ) return;
    const groups: Partial<Record<GroupId, GroupRec>> = {}; required.forEach((g) => (groups[g] = recs[g]!));
    const e = submit({
      vehicleId: v.id, occasion: occ, phase, groups, hose: OCC[occ].hose ? hose : null, fuelTank: tank, adr, remarks: remarks.trim(), evidence: files, employeeId: empRec!.id, airport, airportCorrected: airport !== loc?.name,
      settle: needSettle ? settle : undefined, linkedTo: occ === "DF1" ? (phase === "B" ? df.a?.id : df.dfPass?.id) : undefined, resampleOf: resample?.id,
    });
    if (e) setDone(e);
  };

  if (!canWrite) return <Warn tone="info"><T2 k="Your role has read-only access to the sampling log. Operators and supervisors record entries." /></Warn>;

  /* ---------------------------------------------------------------- success */
  if (done) {
    const fail = entryResult(done) === "fail";
    const nextDf1 = done.occasion === "DF" && !fail;
    return (
      <div className="glass mx-auto max-w-2xl space-y-4 p-5 text-center md:p-8">
        <span className={cn("mx-auto flex size-14 items-center justify-center rounded-full", fail ? "bg-[var(--danger-soft)] text-fail-fg" : "bg-[var(--success-soft)] text-pass-fg")}>{fail ? <X size={28} /> : <Check size={28} />}</span>
        <h2 className="font-display text-2xl font-semibold">{fail ? t("Submitted: result FAILED") : t("Submitted: awaiting supervisor review")}</h2>
        <p className="font-mono text-sm text-muted">{done.ref}</p>
        {fail && <Warn tone="fail"><b>{done.vehicleId}: {t("On hold")}.</b> {t("The failed result is permanent. It can only be superseded by a new linked re-sample, then released by an authorised supervisor.")}</Warn>}
        {nextDf1 && <Warn tone="info">{t("DF passed. DF1 is now available: sample during circulation, then after circulation and settling.")}</Warn>}
        <LogGrid e={done} />
        <div className="flex flex-wrap justify-center gap-2">
          {nextDf1 && <Button variant="primary" onClick={() => { setDone(null); setStep(1); setOcc(null); setRecs({}); setSettle(undefined); setSigned(false); }}>{t("Continue to DF1")} <ArrowRight size={16} /></Button>}
          <Link href={`/sampling-log?open=${done.id}`}><Button variant={nextDf1 ? "secondary" : "primary"}>{t("Open in register")}</Button></Link>
          <Button onClick={async () => downloadBlob(await buildLogPdf([done], { title: "AA-Q02", vehicleId: done.vehicleId, airport: done.airport, from: done.ts, to: done.ts, empName: (id) => empName(employees, id, "en") }), `AA-Q02-${done.ref}.pdf`)}>{t("Download PDF")}</Button>
          <Link href="/sampling-log/new"><Button onClick={() => router.refresh()}>{t("New entry")}</Button></Link>
        </div>
      </div>
    );
  }

  const filtered = vehicles.filter((x) => `${x.id} ${x.plate} ${x.locationId}`.toLowerCase().includes(q.toLowerCase())).slice(0, 8);

  return (
    <div className="mx-auto max-w-3xl">
      <Stepper at={step} />
      {v && step > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-[var(--surface-secondary)] px-3 py-2 text-sm">
          <b className="font-mono">{v.id}</b><span className="text-muted">{t(v.type === "refueller" ? "Refueller" : "Hydrant dispenser")}</span><span className="text-muted">· {airport}</span>
          {occ && <span className="ms-auto inline-flex items-center gap-1.5"><span className="rounded-md bg-teal px-1.5 py-0.5 text-xs font-bold text-white">{occ}{phase ? `-${phase}` : ""}</span><span className="text-muted">{lang === "ar" ? OCC[occ].labelAr : OCC[occ].label}</span></span>}
        </div>
      )}
      <AnimatePresence mode="wait">
        <motion.div key={step} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} className="space-y-4">

          {/* ---------------- 1 equipment */}
          {step === 0 && (
            <>
              <div className="flex flex-wrap items-center gap-2"><h2 className="font-display text-xl font-semibold">{t("Equipment and airport")}</h2><Src>{SRC_AAQ02.doc} · {t("Equip No")} / {t("Airport")}</Src></div>
              {resample && <Warn tone="fail"><b>{t("Re-sample of failed entry")}</b> {resample.ref}. {t("The original failed result will stay on record and be linked.")}</Warn>}
              {!v ? (
                <>
                  <SearchField value={q} onChange={setQ} placeholder="REF-014, DSP-003, plate…" />
                  <ul className="grid gap-2 sm:grid-cols-2">
                    {filtered.map((x) => (
                      <li key={x.id}><button type="button" onClick={() => setVid(x.id)} className="flex min-h-14 w-full items-center gap-3 rounded-xl border border-hair bg-white px-3 py-2 text-start hover:bg-[var(--surface-secondary)]">
                        <FlaskConical size={18} className="text-teal" /><span className="flex-1"><b className="font-mono">{x.id}</b><span className="block text-xs text-muted">{t(x.type === "refueller" ? "Refueller" : "Hydrant dispenser")} · {x.locationId}</span></span><ArrowRight size={16} className="text-faint rtl:rotate-180" />
                      </button></li>
                    ))}
                  </ul>
                </>
              ) : (
                <div className="glass space-y-3 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div><p className="font-mono text-2xl font-semibold">{v.id}</p><p className="text-sm text-muted">{t(v.type === "refueller" ? "Refueller" : "Hydrant dispenser")} · {v.plate}</p></div>
                    {!resample && <Button size="sm" onClick={() => { setVid(""); setOcc(null); }}>{t("Change")}</Button>}
                  </div>
                  <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                    <div><dt className="text-xs text-muted">{t("Equip No")} · رقم المعدة</dt><dd className="font-mono font-semibold">{v.id}</dd></div>
                    <div><dt className="text-xs text-muted">{t("Airport")} · المطار</dt><dd className="flex items-center gap-2">
                      {airportEdit ? <input aria-label="Airport" className={cn(inputCls, "!h-10")} value={airport} onChange={(e) => setAirport(e.target.value)} /> : <b>{airport}</b>}
                      {(role === "supervisor" || role === "admin") && <button type="button" className="text-xs text-teal underline" onClick={() => setAirportEdit((x) => !x)}>{airportEdit ? t("Done") : t("Correct")}</button>}
                    </dd></div>
                    <div><dt className="text-xs text-muted">{t("Date")} · التاريخ</dt><dd className="tnum font-semibold">{fmtDT(now)}</dd></div>
                    <div><dt className="text-xs text-muted">{t("Employee")}</dt><dd className="font-semibold">{empName(employees, me, lang)} <span className="font-mono text-xs text-muted">{me}</span></dd></div>
                  </dl>
                  <p className="text-xs text-muted">{t("Airport is filled from the asset's assigned APSCO location. Only a supervisor or administrator may correct it.")}</p>
                  {holds.length > 0 && !resample && <Warn tone="fail"><b>{t("Failed entry on record")}:</b> {holds.map((h) => h.ref).join(", ")}. {t("Record a re-sample from the register to start release.")}</Warn>}
                </div>
              )}
            </>
          )}

          {/* ---------------- 2 occasion */}
          {step === 1 && v && (
            <>
              <div className="flex flex-wrap items-center gap-2"><h2 className="font-display text-xl font-semibold">{t("Sampling occasion")}</h2><Src>AA-Q02 · {t("Checks Type")}</Src></div>
              <p className="text-sm text-muted">{t("Official source codes are kept on the record and report.")}</p>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {OCC_ORDER.map((c) => {
                  const a = avail(c); const on = occ === c; const locked = !!resample && c !== resample.occasion;
                  return (
                    <button key={c} type="button" disabled={!a.ok || locked} onClick={() => pickOcc(c)} aria-pressed={on}
                      className={cn("flex min-h-[92px] gap-3 rounded-xl border p-3 text-start transition-colors", on ? "border-teal bg-[var(--brand-purple-light)]" : "border-hair bg-white hover:bg-[var(--surface-secondary)]", (!a.ok || locked) && "cursor-not-allowed opacity-60 hover:bg-white")}>
                      <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-lg font-display text-sm font-bold", on ? "bg-teal text-white" : "bg-[var(--surface-tertiary)] text-teal")}>{c}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold">{lang === "ar" ? OCC[c].labelAr : OCC[c].label}</span>
                        <span className="block text-xs text-muted">{lang === "ar" ? OCC[c].shortAr : OCC[c].short}</span>
                        {a.ok ? <span className="mt-1 block text-[11px] text-teal">{(c === "VM" ? t("Choose points") : a.groups.map((g) => gl(g)).join(" · "))}{c === "DF1" ? ` · ${phase === "B" || df.a ? "DF1-B" : "DF1-A"}` : ""}</span>
                          : <span className="mt-1 block text-[11px] text-fail-fg">{t(a.reason ?? "Not available")}</span>}
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {/* ---------------- 3 sample points */}
          {step === 2 && v && occ && (
            <>
              <div className="flex flex-wrap items-center gap-2"><h2 className="font-display text-xl font-semibold">{t("Sample points")}</h2><Src>AA-Q02 · VAC / CWD</Src></div>
              <div className="rounded-xl border border-hair bg-white p-3">
                <p className="text-sm font-semibold">{t("Sampling points completed")}: <span className="tnum">{done4} / {required.length || (OCC[occ].selectable ? "?" : 0)}</span></p>
                <div className="mt-2 flex gap-1" aria-hidden="true">{required.map((g) => <span key={g} className={cn("h-1.5 flex-1 rounded-full", recs[g]?.vac && recs[g]?.cwd && recs[g]?.qty !== null && recs[g]?.qty !== undefined ? "bg-pass" : "bg-[var(--surface-tertiary)]")} />)}</div>
              </div>
              <Warn tone="info">
                <p className="font-semibold">{t("Sample requirement")}</p>
                <p>{t("Minimum representative sample: 1 litre, in a clear, clean glass jar.")} <b>VAC</b>: {t("check colour, particles, water and indication of microbiological growth (a visual indication, not a laboratory microbial test).")} <b>CWD</b>: {t("indicates dispersed free water below the level visible to the eye. Acceptance values come from APSCO-approved procedures; SAFAA sets none.")}</p>
              </Warn>
              {OCC[occ].selectable && (
                <div><p className="mb-1.5 text-sm font-medium text-muted">{t("Sampling point per the approved maintenance procedure")}</p>
                  <div className="flex flex-wrap gap-2">{(cur?.groups ?? []).map((g) => <button key={g} type="button" aria-pressed={picked.includes(g)} onClick={() => setPicked((p) => (p.includes(g) ? p.filter((x) => x !== g) : [...p, g]))} className={cn("min-h-10 rounded-full border px-3.5 text-sm font-medium", picked.includes(g) ? "border-teal bg-[var(--brand-purple-light)] text-teal" : "border-hair bg-white")}>{gl(g)}</button>)}</div></div>
              )}
              {needSettle && (
                <div className="space-y-2 rounded-xl border border-[#f0dcae] bg-[var(--warning-soft)] p-3 text-pending-fg">
                  <p className="flex items-center gap-2 text-sm font-semibold"><Timer size={16} /> {t("Minimum settling time")}: {minutes} {t("minutes")}{!settings.enforceSettle && ` (${t("not enforced by configuration")})`}</p>
                  {!settle ? (
                    <Button variant="primary" onClick={() => setSettle({ startedAt: Date.now(), minutes })}>{t(occ === "AL" ? "Loading finished: start settling timer" : occ === "DF" ? "Defuelling finished: start settling timer" : "Circulation finished: start settling timer")}</Button>
                  ) : (
                    <p className="tnum text-sm text-fg">{settleLeft > 0 ? `${t("Time remaining")}: ${String(Math.floor(settleLeft / 60000)).padStart(2, "0")}:${String(Math.floor((settleLeft % 60000) / 1000)).padStart(2, "0")}` : <span className="inline-flex items-center gap-1 font-semibold text-pass-fg"><Check size={14} /> {t("Settling period complete")}</span>} · {t("started")} {fmtTime(settle.startedAt)}{settle.simulated ? ` · ${t("DEMO: clock accelerated")}` : ""}</p>
                  )}
                  {settle && settleLeft > 0 && <button type="button" className="text-xs text-teal underline" onClick={() => setSettle(simulateSettled(minutes))}>{t("Demo only: simulate that the minimum period has elapsed")}</button>}
                </div>
              )}
              <div className="space-y-2.5">
                {required.map((g) => {
                  const r = recs[g] ?? blank(); const isOpen = open === g || (open === null && g === required.find((x) => !(recs[x]?.vac && recs[x]?.cwd && recs[x]?.qty !== null && recs[x]?.qty !== undefined)));
                  const ok = r.vac && r.cwd && r.qty !== null;
                  return (
                    <div key={g} className={cn("overflow-hidden rounded-xl border bg-white", (r.vac === "fail" || r.cwd === "fail") ? "border-fail" : "border-hair", !settleOk && "opacity-60")}>
                      <button type="button" onClick={() => setOpen(isOpen ? "none" : g)} aria-expanded={isOpen} className="flex min-h-14 w-full items-center gap-3 px-3.5 py-2.5 text-start">
                        <span className="flex-1"><span className="block text-[11px] font-semibold uppercase tracking-wide text-teal">{GROUPS[g].sub}</span><span className="block text-sm font-semibold">{lang === "ar" ? GROUPS[g].labelAr : GROUPS[g].label}</span></span>
                        {ok ? (r.vac === "fail" || r.cwd === "fail" ? <StatusBadge kind="fail">{t("Fail")}</StatusBadge> : <StatusBadge kind="pass">{t("Recorded")}</StatusBadge>) : <span className="text-xs text-faint">{t("Not recorded")}</span>}
                        <ChevronDown size={18} className={cn("text-muted transition-transform", isOpen && "rotate-180")} />
                      </button>
                      {isOpen && (
                        <fieldset disabled={!settleOk} className="space-y-3 border-t border-hair px-3.5 pb-4 pt-3">
                          <Field label="Qty. flushed (litres)">
                            <input inputMode="decimal" type="number" min={0} step="0.1" className={inputCls} value={r.qty ?? ""} onChange={(e) => set(g, { qty: e.target.value === "" ? null : Math.max(0, Number(e.target.value)) })} aria-label={`${GROUPS[g].label} quantity flushed`} placeholder="L" />
                          </Field>
                          <div><p className="mb-1.5 text-sm font-medium text-muted">VAC (C/B)</p><Seg value={r.vac} onChange={(x) => set(g, { vac: x })} label={`${GROUPS[g].label} VAC`} /></div>
                          <div><p className="mb-1.5 text-sm font-medium text-muted">CWD</p><Seg value={r.cwd} onChange={(x) => set(g, { cwd: x })} label={`${GROUPS[g].label} CWD`} /></div>
                          <p className="text-xs text-faint">{t("Empty means not yet recorded. N/A means genuinely not applicable.")}</p>
                        </fieldset>
                      )}
                    </div>
                  );
                })}
              </div>
              {anyFail && <Warn tone="fail"><b>{t("Failure recorded")}.</b> {t("Explain it in the next step. Submitting raises an equipment hold and notifies the supervisor.")}</Warn>}
            </>
          )}

          {/* ---------------- 4 additional */}
          {step === 3 && v && occ && (
            <>
              <h2 className="font-display text-xl font-semibold">{t("Additional checks and references")}</h2>
              {OCC[occ].hose && (
                <div className="glass space-y-3 p-4">
                  <div className="flex flex-wrap items-center gap-2"><p className="font-semibold">{t("Check hose end and strainer")}</p><Src>AA-Q02 · {t("After defuel, before circulation")}</Src></div>
                  <p className="text-xs text-muted">{t("The source form defines no pass/fail outcome for this check. Record the type, time and who performed it; outcome options are configurable once APSCO QC approves them.")}</p>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Field label="Type"><input className={inputCls} value={hose.type} onChange={(e) => setHose({ ...hose, type: e.target.value })} aria-label="Check type" /></Field>
                    <Field label="Time"><input type="time" className={inputCls} value={hose.time} onChange={(e) => setHose({ ...hose, time: e.target.value })} aria-label="Check time" /></Field>
                    <Field label="By"><input className={inputCls} value={empName(employees, hose.by || me, lang)} readOnly aria-label="Performed by" /></Field>
                  </div>
                  <Field label="Remarks"><input className={inputCls} value={hose.remarks} onChange={(e) => setHose({ ...hose, remarks: e.target.value })} /></Field>
                </div>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Fuel loading from Tank No." hint="Optional. Pick a registered tank or type the reference.">
                  <input list="tanks" className={inputCls} value={tank} onChange={(e) => setTank(e.target.value)} placeholder="TK-01-01" />
                  <datalist id="tanks">{[1, 2, 3].map((n) => <option key={n} value={`TK-${v.locationId.slice(-2)}-0${n}`} />)}</datalist>
                </Field>
                <Field label="Aviation Delivery Receipt (optional)" hint="During fuelling, samples are recorded upon the Aviation Delivery Receipt. Not a mandatory AA-Q02 column.">
                  <input className={inputCls} value={adr} onChange={(e) => setAdr(e.target.value)} placeholder="ADR-…" />
                </Field>
              </div>
              <Field label={anyFail ? "Action taken / Remarks (failure explanation required)" : "Action taken / Remarks"}>
                <textarea className={cn(inputCls, "!h-auto min-h-12 py-3 transition-all")} rows={remarks ? 4 : 2} value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder={anyFail ? "Describe what was observed and the action taken" : "Optional"} aria-invalid={anyFail && remarks.trim().length < 5} />
              </Field>
              <div>
                <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-hair bg-white px-3.5 text-sm font-medium text-teal hover:bg-[var(--surface-secondary)]"><Paperclip size={16} /> {t("Attach photo evidence")}
                  <input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => setFiles((f) => [...f, ...Array.from(e.target.files ?? []).map((x) => x.name)])} /></label>
                <span className="ms-3 text-xs text-muted">{files.length ? files.join(", ") : t("Demo: only the file name is stored")}</span>
              </div>
            </>
          )}

          {/* ---------------- 5 sign-off */}
          {step === 4 && (
            <>
              <div className="flex flex-wrap items-center gap-2"><h2 className="font-display text-xl font-semibold">{t("Operator sign-off")}</h2><Src>AA-Q02 · Sign</Src></div>
              <div className="glass space-y-3 p-4">
                <Field label="Employee number"><input className={cn(inputCls, "font-mono")} value={emp} onChange={(e) => { setEmp(e.target.value); setSigned(false); }} aria-label="Employee number" /></Field>
                <p className={cn("text-sm", authorised ? "text-pass-fg" : "text-fail-fg")}>{authorised ? <><Check size={14} className="me-1 inline" />{empName(employees, empRec!.id, lang)} · {t("authorisation valid")}</> : emp ? t("Employee not found, not authorised, or authorisation expired.") : ""}</p>
                <SignBlock onReady={setSigned} />
                <p className="flex items-start gap-1.5 text-xs text-muted"><Lock size={12} className="mt-0.5 shrink-0" />{t("Demo authentication: a drawn signature plus any 4-digit PIN. This is not a legally authenticated digital signature.")}</p>
              </div>
            </>
          )}

          {/* ---------------- 6 review */}
          {step === 5 && v && occ && (
            <>
              <h2 className="font-display text-xl font-semibold">{t("Review and submit")}</h2>
              <div className="glass space-y-3 p-4">
                <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-4">
                  <div><dt className="text-xs text-muted">{t("Equip No")}</dt><dd className="font-mono font-semibold">{v.id}</dd></div>
                  <div><dt className="text-xs text-muted">{t("Airport")}</dt><dd className="font-semibold">{airport}</dd></div>
                  <div><dt className="text-xs text-muted">{t("Code")}</dt><dd className="font-semibold">{occ}{phase ? `-${phase}` : ""}</dd></div>
                  <div><dt className="text-xs text-muted">{t("Employee")}</dt><dd className="font-semibold">{empRec?.id}</dd></div>
                </dl>
                <LogGrid e={{ groups: Object.fromEntries(required.map((g) => [g, recs[g]!])) }} />
                {(tank || adr || remarks) && <dl className="grid gap-1 text-sm">{tank && <div><dt className="inline text-muted">{t("Fuel loading from Tank No.")}: </dt><dd className="inline font-medium">{tank}</dd></div>}{adr && <div><dt className="inline text-muted">ADR: </dt><dd className="inline font-medium">{adr}</dd></div>}{remarks && <div><dt className="inline text-muted">{t("Remarks")}: </dt><dd className="inline">{remarks}</dd></div>}</dl>}
                {anyFail ? <Warn tone="fail"><b>{t("This entry contains a FAILED result.")}</b> {t("Submitting records it permanently and places the equipment on hold.")}</Warn> : <p className="text-sm text-muted"><ResultMark r="pass" /> {t("All recorded results pass. The entry goes to the supervisor for review.")}</p>}
              </div>
            </>
          )}
        </motion.div>
      </AnimatePresence>

      <div className="mt-6 space-y-2">
        {b.length > 0 && <p className="text-xs text-muted"><Info size={12} className="me-1 inline" />{t("Still needed")}: {b.map((x) => t(x)).join(" · ")}</p>}
        <div className="flex gap-2">
          <Button size="lg" onClick={() => (step === 0 ? router.push("/sampling-log") : setStep(step - 1))} className="shrink-0"><ArrowLeft size={18} className="rtl:rotate-180" /> {t(step === 0 ? "Cancel" : "Back")}</Button>
          {step < STEPS.length - 1 ? (
            <Button variant="primary" size="lg" className="flex-1" disabled={b.length > 0} onClick={() => { setStep(step + 1); window.scrollTo({ top: 0 }); }}>{t("Continue")} <ArrowRight size={18} className="rtl:rotate-180" /></Button>
          ) : (
            <Button variant={anyFail ? "danger" : "primary"} size="lg" className="flex-1" onClick={doSubmit}><Send size={18} /> {t(anyFail ? "Submit failed entry and raise hold" : "Submit for supervisor review")}</Button>
          )}
        </div>
      </div>
      <p className="mt-4 text-center text-[11px] text-faint">{SRC_AAQ02.doc} Issue {SRC_AAQ02.issue} ({SRC_AAQ02.date}) · {t("Digital record mapped to the supplied controlled form. Demo data, locally stored.")}</p>
    </div>
  );
}

function T2({ k }: { k: string }) { const t = useT(); return <>{t(k)}</>; }
