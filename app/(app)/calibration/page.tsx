"use client";
import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ChevronRight, Paperclip, Plus, Ruler } from "lucide-react";
import { useStore, empName, currentUserId } from "@/lib/store";
import { useCan, useNow, useT } from "@/lib/hooks";
import { calStatus, useQc, useQcBoot, type CalState, type Instrument } from "@/lib/qc";
import { INSTRUMENT_TYPES, SRC_JIG, instType } from "@/lib/jig";
import { cn, fmtDate, fmtDT } from "@/lib/utils";
import { Button, Chip, Empty, Field, Modal, PageHeader, SearchField, StatusBadge, inputCls } from "@/components/ui/Glass";
import { ExpandCard, ExpandGroup } from "@/components/ui/Expand";
import { SignBlock } from "@/components/features/Sign";
import { CalBadge, LockNote, Src, Warn } from "@/components/features/qc/bits";

const stamp = () => Date.now();
const COLS = "lg:grid lg:grid-cols-[.9fr_1.4fr_1fr_1.3fr_.9fr_.9fr_1fr_1fr_1fr_.2fr] lg:items-center lg:gap-2";
const ORDER: Record<CalState, number> = { overdue: 0, awaiting_cert: 1, verification: 2, soon: 3, unset: 4, unavailable: 5, current: 6 };
const dstr = (ts: number) => { const d = new Date(ts); const p = (n: number) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };

function Badge({ i, now }: { i: Instrument; now: number }) {
  const t = useT(); const s = calStatus(i, now);
  if (!i.records.length) return <StatusBadge kind="pending">{t("No calibration recorded")}</StatusBadge>;
  return <CalBadge s={s.state} />;
}

function Detail({ id }: { id: string }) {
  const t = useT(); const can = useCan(); const now = useNow(60000);
  const lang = useStore((s) => s.lang); const role = useStore((s) => s.role); const employees = useStore((s) => s.employees); const locations = useStore((s) => s.locations);
  const inst = useQc((s) => s.instruments.find((x) => x.id === id)); const add = useQc((s) => s.addCalibration); const setFlag = useQc((s) => s.setInstrumentFlag);
  const type = inst ? instType(inst.typeId) : null;
  const [date, setDate] = useState(() => dstr(Date.now())); const [kind, setKind] = useState<"calibration" | "verification">("calibration");
  const [prov, setProv] = useState<"internal" | "third-party">("internal"); const [provName, setProvName] = useState(""); const [cert, setCert] = useState<{ name: string; size: number } | null>(null);
  const [adj, setAdj] = useState(""); const [rep, setRep] = useState(""); const [rem, setRem] = useState(""); const [mm, setMm] = useState(""); const [signed, setSigned] = useState(false); const [sk, setSk] = useState(0);
  if (!inst || !type) return null;
  const st = calStatus(inst, now); const me = currentUserId(role); const canEdit = can("admin") || can("verify");
  const loc = locations.find((l) => l.id === inst.locationId);
  const needMm = !!type.manuf; const mmN = Number(mm || inst.manufMonths || 0);
  const tooLong = !!type.maxMonths && mmN > type.maxMonths;
  const ts = new Date(date + "T09:00:00").getTime();
  const valid = !Number.isNaN(ts) && ts <= now + 86_400_000 && signed && (!needMm || (mmN > 0 && !tooLong)) && (prov === "internal" || provName.trim().length > 1);
  const submit = () => {
    const r = add(inst.id, { ts, kind, provider: prov, providerName: prov === "internal" ? provName || "APSCO QC" : provName, certificate: cert ? { name: cert.name, size: cert.size, uploadedAt: stamp(), simulated: true } : null, adjustments: adj || "None recorded.", repairs: rep || "None recorded.", remarks: rem, signedBy: me, manufMonths: needMm ? mmN : undefined });
    if (r) { useStore.getState().toast("pass", `${r.id} recorded. Next due ${fmtDate(r.nextDue!)}.`); setAdj(""); setRep(""); setRem(""); setCert(null); setSigned(false); setSk((k) => k + 1); }
  };
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="glass space-y-3 p-4 md:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><p className="font-mono text-xs text-muted">{inst.id}</p><h2 className="font-display text-2xl font-semibold">{t(type.single)}</h2><p className="text-sm text-muted">{loc?.name}{inst.vehicleId ? ` · ${inst.vehicleId}` : ""}</p></div>
          <Badge i={inst} now={now} />
        </div>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm md:grid-cols-4">
          <div><dt className="text-xs text-muted">{t("Manufacturer")}</dt><dd className="font-medium">{inst.manufacturer || "–"}</dd></div>
          <div><dt className="text-xs text-muted">{t("Serial number")}</dt><dd className="font-mono font-medium">{inst.serial || "–"}</dd></div>
          <div><dt className="text-xs text-muted">{t("Required frequency")}</dt><dd className="font-medium">{t(type.freq)}{type.manuf && inst.manufMonths ? ` (${inst.manufMonths} ${t("months")})` : ""}</dd></div>
          <div><dt className="text-xs text-muted">JIG</dt><dd className="font-medium">{type.ref}</dd></div>
          <div><dt className="text-xs text-muted">{t("Last calibration / verification")}</dt><dd className="tnum font-medium">{st.last ? fmtDate(st.last.ts) : "–"}</dd></div>
          <div><dt className="text-xs text-muted">{t("Next due date")}</dt><dd className={cn("tnum font-semibold", st.state === "overdue" && "text-fail-fg")}>{st.next ? fmtDate(st.next) : "–"}</dd></div>
          <div><dt className="text-xs text-muted">{t("Responsible individual")}</dt><dd className="font-medium">{empName(employees, inst.responsible, lang)}</dd></div>
          <div><dt className="text-xs text-muted">{t("Latest certificate")}</dt><dd className="font-medium">{st.last?.certificate ? st.last.certificate.name : st.last?.provider === "third-party" ? t("Awaiting certificate") : t("Not required (internal)")}</dd></div>
        </dl>
        <div className="flex flex-wrap gap-2"><Src>{SRC_JIG.doc} Issue {SRC_JIG.issue} · {SRC_JIG.a17}</Src></div>
        {type.manuf && <Warn tone="info">{t("Frequency follows the manufacturer's recommendation")}{type.maxMonths ? ` (${t("maximum")} ${type.maxMonths / 12} ${t("years")})` : ""}. {t("Enter the interval when recording each calibration.")}</Warn>}
        {canEdit && <div className="flex flex-wrap items-center gap-2 text-sm"><span className="text-muted">{t("Instrument status")}:</span>{(["ok", "verification", "unavailable"] as const).map((f) => <Chip key={f} active={inst.flag === f} onClick={() => setFlag(inst.id, f)}>{t(f === "ok" ? "In service" : f === "verification" ? "Under verification" : "Unavailable")}</Chip>)}</div>}
      </div>

      {canEdit ? (
        <div className="glass space-y-3 p-4">
          <h3 className="font-display text-lg font-semibold">{t("Record calibration / verification")}</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Date of calibration / verification"><input type="date" className={inputCls} value={date} max={dstr(now)} onChange={(e) => setDate(e.target.value)} /></Field>
            <Field label="Type"><select className={inputCls} value={kind} onChange={(e) => setKind(e.target.value as "calibration")}><option value="calibration">{t("Calibration")}</option><option value="verification">{t("Verification (accuracy checked, no adjustment possible)")}</option></select></Field>
            <Field label="Performed by"><select className={inputCls} value={prov} onChange={(e) => setProv(e.target.value as "internal")}><option value="internal">{t("Internal")}</option><option value="third-party">{t("Third party (certificate)")}</option></select></Field>
            <Field label={prov === "third-party" ? "Third-party provider" : "Internal team (optional)"}><input className={inputCls} value={provName} onChange={(e) => setProvName(e.target.value)} /></Field>
            {needMm && <Field label="Manufacturer-recommended interval (months)" hint={type.maxMonths ? `Maximum ${type.maxMonths} months for ${type.name}.` : undefined}><input type="number" min={1} className={cn(inputCls, tooLong && "!border-fail")} value={mm || inst.manufMonths || ""} onChange={(e) => setMm(e.target.value)} aria-invalid={tooLong} /></Field>}
          </div>
          {tooLong && <p className="text-sm text-fail-fg">{t("The interval exceeds the maximum allowed by the source.")}</p>}
          <Field label="Details of adjustments carried out"><input className={inputCls} value={adj} onChange={(e) => setAdj(e.target.value)} /></Field>
          <Field label="Details of repairs carried out"><input className={inputCls} value={rep} onChange={(e) => setRep(e.target.value)} /></Field>
          <Field label="Remarks"><input className={inputCls} value={rem} onChange={(e) => setRem(e.target.value)} /></Field>
          <div><label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-hair bg-white px-3.5 text-sm font-medium text-teal hover:bg-[var(--surface-secondary)]"><Paperclip size={16} />{t("Attach calibration certificate")}<input type="file" accept="application/pdf,image/*" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; setCert(f ? { name: f.name, size: f.size } : null); }} /></label>
            <span className="ms-3 text-xs text-muted">{cert ? `${cert.name} (${Math.round(cert.size / 1024)} KB)` : t("Demo: only file name and size are stored. The certificate is not validated.")}</span></div>
          <p className="text-sm text-muted">{t("Responsible individual")}: <b className="text-fg">{empName(employees, me, lang)}</b> ({me})</p>
          <SignBlock key={sk} onReady={setSigned} />
          <Button variant="primary" size="lg" className="w-full" disabled={!valid} onClick={submit}>{t("Record entry")}</Button>
        </div>
      ) : <LockNote>{t("Read-only for this role")}</LockNote>}

      <section className="glass p-4">
        <h3 className="mb-3 font-display text-lg font-semibold">{t("Calibration history")}</h3>
        {inst.records.length === 0 ? <p className="text-sm text-muted">{t("No calibration recorded yet.")}</p> : (
          <ol className="relative space-y-3 ps-5"><span className="absolute bottom-2 start-[0.45rem] top-2 w-px bg-hair-strong" />
            {inst.records.map((r) => (
              <li key={r.id} className="relative"><span className="absolute -start-[1.05rem] top-1.5 size-2.5 rounded-full bg-teal ring-4 ring-[var(--bg)]" />
                <p className="text-sm font-semibold">{t(r.kind === "calibration" ? "Calibration" : "Verification")} · <span className="tnum">{fmtDate(r.ts)}</span> → {t("next due")} <span className="tnum">{r.nextDue ? fmtDate(r.nextDue) : "–"}</span></p>
                <p className="text-xs text-muted">{r.provider === "third-party" ? `${t("Third party")}: ${r.providerName}` : `${t("Internal")}: ${r.providerName}`} · {r.certificate ? `${t("Certificate")}: ${r.certificate.name}${r.certificate.simulated ? " (demo)" : ""}` : r.provider === "third-party" ? t("Certificate pending") : t("No certificate (internal)")}</p>
                <p className="text-xs text-muted">{t("Adjustments")}: {t(r.adjustments)} · {t("Repairs")}: {t(r.repairs)}</p>
                <p className="text-xs text-muted">{t("Signed")}: {empName(employees, r.signedBy, lang)} ({fmtDT(r.signedAt)}){r.remarks ? ` · ${r.remarks}` : ""}</p>
              </li>
            ))}
          </ol>
        )}
        <p className="mt-3 flex items-center gap-1.5 text-xs text-muted"><Ruler size={12} />{t("A new calibration adds a dated record. Older entries are never overwritten.")}</p>
      </section>
    </div>
  );
}

export default function CalibrationPage() {
  const ready = useQcBoot(); const t = useT(); const can = useCan(); const now = useNow(60000);
  const employees = useStore((s) => s.employees); const lang = useStore((s) => s.lang); const locations = useStore((s) => s.locations); const activeLoc = useStore((s) => s.activeLocation);
  const openId = useSearchParams().get("open");
  const list = useQc((s) => s.instruments); const addInst = useQc((s) => s.addInstrument);
  const [q, setQ] = useState(""); const [loc, setLoc] = useState("all"); const [typ, setTyp] = useState("all"); const [sf, setSf] = useState<"all" | CalState>("all");
  const [open, setOpen] = useState(false); const [nt, setNt] = useState(INSTRUMENT_TYPES[0].id); const [nl, setNl] = useState(locations[0]?.id ?? "LOC01"); const [nm, setNm] = useState(""); const [ns, setNs] = useState(""); const [nr, setNr] = useState(""); const [nmm, setNmm] = useState("12");
  const location = activeLoc !== "all" ? activeLoc : loc;

  const withS = useMemo(() => list.map((i) => ({ i, s: i.records.length ? calStatus(i, now) : { state: "unset" as CalState, next: null, last: undefined } })), [list, now]);
  const base = withS.filter(({ i }) => (location === "all" || i.locationId === location) && (typ === "all" || i.typeId === typ) && (!q || `${i.id} ${i.serial} ${i.manufacturer} ${instType(i.typeId).name}`.toLowerCase().includes(q.toLowerCase())));
  const rows = base.filter(({ s }) => sf === "all" || s.state === sf).sort((a, b) => ORDER[a.s.state] - ORDER[b.s.state] || (a.s.next ?? 9e15) - (b.s.next ?? 9e15));
  const c = (s: CalState) => base.filter((x) => x.s.state === s).length;
  const nType = instType(nt); const canAdd = can("admin") || can("verify");

  if (!ready) return <div className="skeleton h-96" />;
  const kpi: [string, number][] = [[t("Devices"), base.length], [t("Current"), c("current")], [t("Due soon"), c("soon")], [t("Overdue"), c("overdue")], [t("Awaiting certificate"), c("awaiting_cert")], [t("Verification needed"), c("verification")]];

  return (
    <ExpandGroup>
      <PageHeader visible eyebrow={`${SRC_JIG.doc} ISSUE ${SRC_JIG.issue} · APPENDIX A17`} title={t("Calibration & Verification")} sub="Monitoring and measurement devices, their required frequency, certificates and next due dates."
        actions={canAdd ? <Button variant="primary" onClick={() => setOpen(true)}><Plus size={16} /> {t("Add instrument")}</Button> : undefined} />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">{kpi.map(([l, n]) => <div key={l} className="glass px-4 py-3"><p className={cn("font-display text-2xl font-semibold leading-7", l === t("Overdue") && n > 0 && "text-fail-fg")}>{n}</p><p className="text-xs text-muted">{l}</p></div>)}</div>
      <div className="glass mb-4 space-y-3 p-3 md:p-4">
        <div className="grid gap-2 sm:grid-cols-[1fr_12rem_16rem]">
          <SearchField value={q} onChange={setQ} placeholder="BM-01-001, serial, manufacturer…" />
          <select aria-label="Location" className={cn(inputCls, "!h-10")} value={location} disabled={activeLoc !== "all"} onChange={(e) => setLoc(e.target.value)}><option value="all">{t("All locations")}</option>{locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select>
          <select aria-label="Instrument type" className={cn(inputCls, "!h-10")} value={typ} onChange={(e) => setTyp(e.target.value)}><option value="all">{t("All instrument types")}</option>{INSTRUMENT_TYPES.map((x) => <option key={x.id} value={x.id}>{t(x.name)}</option>)}</select>
        </div>
        <div className="flex flex-wrap gap-2">{([["all", "All"], ["overdue", "Overdue"], ["soon", "Due soon"], ["current", "Current"], ["awaiting_cert", "Awaiting certificate"], ["verification", "Under verification"], ["unavailable", "Unavailable"]] as const).map(([k, l]) => <Chip key={k} active={sf === k} onClick={() => setSf(k)}>{t(l)}</Chip>)}</div>
      </div>
      {rows.length === 0 ? <div className="glass p-8"><Empty title="No instruments match" sub="Change the filters or register an instrument." /></div> : (
        <>
          <div className={cn("hidden px-4 pb-2 text-[11px] font-medium uppercase tracking-wide text-muted", COLS)}>
            <span>{t("Equipment ID")}</span><span>{t("Instrument")}</span><span>{t("Location")}</span><span>{t("Frequency")}</span><span>{t("Last calibration")}</span><span>{t("Next due")}</span><span>{t("Certificate")}</span><span>{t("Responsible")}</span><span>{t("Status")}</span><span />
          </div>
          <div className="space-y-2">
            {(openId && !rows.slice(0, 60).some((r) => r.i.id === openId) && withS.find((r) => r.i.id === openId) ? [withS.find((r) => r.i.id === openId)!, ...rows.slice(0, 60)] : rows.slice(0, 60)).map(({ i, s }) => (
              <ExpandCard key={i.id} id={i.id} title={`${i.id} · ${t(instType(i.typeId).name)}`}
                card={
                  <>
                    <div className={cn("hidden px-4 py-3 text-sm", COLS)}>
                      <span className="font-mono font-semibold">{i.id}</span><span>{t(instType(i.typeId).single)}</span><span className="text-muted">{i.locationId}</span><span className="text-xs text-muted">{t(instType(i.typeId).freq)}</span>
                      <span className="tnum text-muted">{s.last ? fmtDate(s.last.ts) : "–"}</span><span className={cn("tnum font-medium", s.state === "overdue" && "text-fail-fg")}>{s.next ? fmtDate(s.next) : "–"}</span>
                      <span className="truncate text-xs text-muted">{s.last?.certificate?.name ?? (s.last?.provider === "third-party" ? t("Pending") : "–")}</span><span className="truncate text-muted">{empName(employees, i.responsible, lang)}</span><span><Badge i={i} now={now} /></span><ChevronRight size={16} className="text-teal rtl:rotate-180" />
                    </div>
                    <div className="space-y-1.5 p-3.5 lg:hidden">
                      <div className="flex items-start justify-between gap-2"><div><p className="font-mono text-sm font-semibold">{i.id}</p><p className="text-xs text-muted">{t(instType(i.typeId).single)}</p></div><Badge i={i} now={now} /></div>
                      <p className="text-xs text-muted">{t("Next due")}: <b className={cn("tnum", s.state === "overdue" ? "text-fail-fg" : "text-fg")}>{s.next ? fmtDate(s.next) : "–"}</b> · {t(instType(i.typeId).freq)}</p>
                    </div>
                  </>
                }
                detail={() => <Detail id={i.id} />} />
            ))}
          </div>
        </>
      )}
      <p className="mt-6 text-xs text-muted">{t("Source frequencies are the JIG 1 Issue 13 Table A17 examples. Applicability per asset and location is configured, not assumed.")} <Src>{SRC_JIG.a17}</Src></p>

      <Modal open={open} onClose={() => setOpen(false)} title={t("Add instrument")} sheet footer={<Button variant="primary" size="lg" className="w-full" disabled={nType.manuf && !Number(nmm)} onClick={() => { const r = addInst({ typeId: nt, name: nType.single, manufacturer: nm, serial: ns, locationId: nl, responsible: nr || currentUserId(useStore.getState().role), manufMonths: nType.manuf ? Number(nmm) : undefined }); if (r) { useStore.getState().toast("pass", `${r.id} registered. Record its first calibration.`); setOpen(false); } }}>{t("Register instrument")}</Button>}>
        <div className="space-y-3">
          <Field label="Instrument type"><select className={inputCls} value={nt} onChange={(e) => setNt(e.target.value)}>{INSTRUMENT_TYPES.map((x) => <option key={x.id} value={x.id}>{t(x.name)} · {t(x.freq)}</option>)}</select></Field>
          <Field label="Location"><select className={inputCls} value={nl} onChange={(e) => setNl(e.target.value)}>{locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></Field>
          <div className="grid gap-3 sm:grid-cols-2"><Field label="Manufacturer"><input className={inputCls} value={nm} onChange={(e) => setNm(e.target.value)} /></Field><Field label="Serial number"><input className={inputCls} value={ns} onChange={(e) => setNs(e.target.value)} /></Field></div>
          <Field label="Responsible individual"><select className={inputCls} value={nr} onChange={(e) => setNr(e.target.value)}><option value="">{t("Me")}</option>{employees.filter((e) => e.role !== "manager").map((e) => <option key={e.id} value={e.id}>{e.id} · {empName(employees, e.id, lang)}</option>)}</select></Field>
          {nType.manuf && <Field label="Manufacturer-recommended interval (months)" hint={nType.maxMonths ? `Maximum ${nType.maxMonths} months` : undefined}><input type="number" min={1} max={nType.maxMonths} className={inputCls} value={nmm} onChange={(e) => setNmm(e.target.value)} /></Field>}
        </div>
      </Modal>
    </ExpandGroup>
  );
}
