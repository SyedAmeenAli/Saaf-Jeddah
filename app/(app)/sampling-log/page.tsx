"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ChevronRight, ClipboardList, FileText, Plus } from "lucide-react";
import { useStore, empName } from "@/lib/store";
import { useCan, useNow, useT } from "@/lib/hooks";
import { entryResult, useQc, useQcBoot, type LogEntry } from "@/lib/qc";
import { GROUPS, GROUP_ORDER, OCC_ORDER, SRC_AAQ02, type GroupId, type OccCode } from "@/lib/jig";
import { cn, fmtDT, startOfDay, DAY } from "@/lib/utils";
import { Button, Chip, Empty, PageHeader, SearchField, inputCls } from "@/components/ui/Glass";
import { ExpandCard, ExpandGroup } from "@/components/ui/Expand";
import { StatStrip } from "@/components/features/qc/StatStrip";
import { EquipBadge2, ResultBadge2, ResultMark, ReviewBadge, Src } from "@/components/features/qc/bits";
import { LogDetail, occLabel } from "@/components/features/qc/LogDetail";
import { buildLogPdf, downloadBlob } from "@/lib/logPdf";

const dstr = (ts: number) => { const d = new Date(ts); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const parse = (s: string) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d).getTime(); };

function Cell({ e, g }: { e: LogEntry; g: GroupId }) {
  const r = e.groups[g]; if (!r) return <span className="text-faint">–</span>;
  return (
    <span className="block leading-tight">
      <span className="block text-sm font-medium tnum">{r.qty ?? "–"} L</span>
      <span className="mt-0.5 flex items-center gap-2.5 text-[11px] text-muted"><span className="inline-flex items-center gap-0.5">VAC <ResultMark r={r.vac} compact /></span><span className="inline-flex items-center gap-0.5">CWD <ResultMark r={r.cwd} compact /></span></span>
    </span>
  );
}
const COLS = "lg:grid lg:grid-cols-[.85fr_.8fr_repeat(4,1.05fr)_1fr_1.1fr_.2fr] lg:items-center lg:gap-3";

export default function SamplingLogPage() {
  const ready = useQcBoot(); const t = useT(); const can = useCan();
  const lang = useStore((s) => s.lang); const employees = useStore((s) => s.employees); const vehicles = useStore((s) => s.vehicles); const locations = useStore((s) => s.locations);
  const activeLoc = useStore((s) => s.activeLocation);
  const logs = useQc((s) => s.logs);
  const openId = useSearchParams().get("open");
  const nowTs = useNow(60000); const today = startOfDay(nowTs);
  const [from, setFrom] = useState(dstr(today)); const [to, setTo] = useState(dstr(today));
  const [loc, setLoc] = useState("all"); const [q, setQ] = useState(""); const [occ, setOcc] = useState<OccCode | "all">("all");
  const [pt, setPt] = useState<GroupId | "all">("all"); const [res, setRes] = useState<"all" | "pass" | "fail">("all"); const [rv, setRv] = useState<"all" | LogEntry["review"]["status"]>("all");
  const location = activeLoc !== "all" ? activeLoc : loc;
  const f0 = parse(from), f1 = parse(to) + DAY;

  const rows = useMemo(() => logs.filter((l) => l.ts >= f0 && l.ts < f1 && (location === "all" || l.locationId === location) && (occ === "all" || l.occasion === occ)
    && (pt === "all" || !!l.groups[pt]) && (res === "all" || entryResult(l) === res) && (rv === "all" || l.review.status === rv)
    && (!q || `${l.vehicleId} ${l.ref} ${l.employeeId} ${empName(employees, l.employeeId, "en")}`.toLowerCase().includes(q.toLowerCase()))), [logs, f0, f1, location, occ, pt, res, rv, q, employees]);
  const scopeVeh = vehicles.filter((v) => location === "all" || v.locationId === location);
  const single = from === to;
  const missing = single ? scopeVeh.filter((v) => !logs.some((l) => l.vehicleId === v.id && l.ts >= f0 && l.ts < f1 && l.occasion === "M")) : [];
  const failed = rows.filter((r) => entryResult(r) === "fail").length; const pending = rows.filter((r) => r.review.status === "awaiting").length;
  // keep the record that is currently open on screen even if its new status no longer matches the filter
  const kept = openId ? logs.find((l) => l.id === openId) : undefined;
  const shown = (kept && !rows.includes(kept) ? [kept, ...rows] : rows).slice(0, 60);

  const exportPdf = async () => {
    const vs = [...new Set(rows.map((r) => r.vehicleId))];
    const allReviewed = rows.length > 0 && rows.every((r) => r.review.status === "reviewed");
    const reviewers = (allReviewed ? rows.filter((r) => r.review.by) : []).slice(0, 1).map((r) => ({ id: r.review.by!, name: empName(employees, r.review.by!, "en"), at: r.review.at ?? r.ts }));
    const blob = await buildLogPdf(rows, { title: "AA-Q02", vehicleId: vs.length === 1 ? vs[0] : undefined, airport: location === "all" ? "All locations" : locations.find((l) => l.id === location)?.name ?? location, from: f0, to: f1 - DAY, empName: (id) => empName(employees, id, "en"), reviewedBy: reviewers });
    downloadBlob(blob, `AA-Q02-logbook-${from}${single ? "" : "_" + to}.pdf`);
  };

  if (!ready) return <div className="skeleton h-96" />;

  return (
    <ExpandGroup>
      <PageHeader visible eyebrow={`${SRC_AAQ02.doc} · ISSUE ${SRC_AAQ02.issue}`} title={t("Fuel Sampling Log")} sub="Daily refuelling vehicle fuel quality records."
        actions={<>
          <Button onClick={exportPdf} disabled={!rows.length}><FileText size={16} /> {t("Export PDF")}</Button>
          {(can("sample") || can("verify")) && <Link href="/sampling-log/new"><Button variant="primary"><Plus size={16} /> {t("New Sampling Entry")}</Button></Link>}
        </>} />
      <StatStrip items={[{ label: t("Records"), value: rows.length }, { label: t("Completed"), value: rows.length - failed, tone: "pass" }, { label: t("Failed"), value: failed, tone: failed ? "fail" : undefined }, { label: t("Missing entries"), value: single ? missing.length : "–", tone: single && missing.length ? "warn" : undefined }, { label: t("Pending supervisor review"), value: pending }]} />

      <div className="glass mb-4 space-y-3 p-3 md:p-4">
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          <label className="block"><span className="mb-1 block text-xs font-medium text-muted">{t("From")}</span><input type="date" className={cn(inputCls, "!h-10")} value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></label>
          <label className="block"><span className="mb-1 block text-xs font-medium text-muted">{t("To")}</span><input type="date" className={cn(inputCls, "!h-10")} value={to} min={from} onChange={(e) => setTo(e.target.value)} /></label>
          <label className="block"><span className="mb-1 block text-xs font-medium text-muted">{t("Location")}</span><select aria-label="Location" className={cn(inputCls, "!h-10")} value={location} disabled={activeLoc !== "all"} onChange={(e) => setLoc(e.target.value)}><option value="all">{t("All")}</option>{locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
          <label className="block"><span className="mb-1 block text-xs font-medium text-muted">{t("Sampling point")}</span><select aria-label="Sampling point" className={cn(inputCls, "!h-10")} value={pt} onChange={(e) => setPt(e.target.value as GroupId | "all")}><option value="all">{t("All")}</option>{GROUP_ORDER.map((g) => <option key={g} value={g}>{lang === "ar" ? GROUPS[g].labelAr : GROUPS[g].label}</option>)}</select></label>
        </div>
        <div className="flex flex-wrap gap-2"><Chip active={single && from === dstr(today)} onClick={() => { setFrom(dstr(today)); setTo(dstr(today)); }}>{t("Today")}</Chip><Chip active={!single && from === dstr(today - 6 * DAY)} onClick={() => { setFrom(dstr(today - 6 * DAY)); setTo(dstr(today)); }}>{t("7 days")}</Chip></div>
        <div className="flex flex-wrap gap-2" role="group" aria-label={t("Occasion code")}>
          <Chip active={occ === "all"} onClick={() => setOcc("all")}>{t("All codes")}</Chip>
          {OCC_ORDER.map((c) => <Chip key={c} active={occ === c} onClick={() => setOcc(c)}>{c}</Chip>)}
        </div>
        <div className="flex flex-wrap gap-2">
          <SearchField value={q} onChange={setQ} placeholder="REF-014, EMP-1024, sample reference…" />
          <select aria-label="Result" className={cn(inputCls, "!h-10 !w-36")} value={res} onChange={(e) => setRes(e.target.value as "all")}><option value="all">{t("All results")}</option><option value="pass">{t("Pass")}</option><option value="fail">{t("Failed")}</option></select>
          <select aria-label="Review status" className={cn(inputCls, "!h-10 !w-44")} value={rv} onChange={(e) => setRv(e.target.value as "all")}><option value="all">{t("All review states")}</option><option value="awaiting">{t("Pending review")}</option><option value="reviewed">{t("Reviewed")}</option><option value="returned">{t("Returned")}</option><option value="investigating">{t("Investigating")}</option></select>
        </div>
      </div>

      {single && missing.length > 0 && (
        <details className="glass mb-4 px-4 py-3">
          <summary className="cursor-pointer text-sm font-semibold">{t("Missing morning-shift (M) entries")}: {missing.length}</summary>
          <ul className="mt-3 flex flex-wrap gap-2">{missing.slice(0, 40).map((v) => <li key={v.id}>{(can("sample") || can("verify")) ? <Link className="inline-flex min-h-9 items-center rounded-full border border-hair bg-white px-3 font-mono text-xs hover:bg-[var(--surface-secondary)]" href={`/sampling-log/new?v=${v.id}`}>{v.id}</Link> : <span className="font-mono text-xs">{v.id}</span>}</li>)}</ul>
        </details>
      )}

      {shown.length === 0 ? <div className="glass p-8"><Empty title="No entries match" sub="Change the date range or filters, or record a new entry." /></div> : (
        <>
          <div className={cn("hidden px-5 pb-2 text-xs font-semibold text-muted", COLS)}>
            <span>{t("Date")}</span><span>{t("Equip No")}</span>
            {GROUP_ORDER.map((g) => <span key={g} className="leading-tight">{lang === "ar" ? GROUPS[g].labelAr : GROUPS[g].label}<span className="block text-[10px] font-normal text-faint">{t("Qty")} · VAC · CWD</span></span>)}
            <span>{t("Operator")}</span><span>{t("Status")}</span><span />
          </div>
          <div className="space-y-2">
            {shown.map((e) => (
              <ExpandCard key={e.id} id={e.id} title={`${e.vehicleId} · ${occLabel(e.occasion, e.phase)}`}
                card={
                  <>
                    <div className={cn("hidden border-s-[3px] px-4 py-3 text-sm [border-start-start-radius:inherit] [border-end-start-radius:inherit]", entryResult(e) === "fail" ? "border-s-fail" : "border-s-transparent", COLS)}>
                      <span className="leading-tight"><span className="block tnum font-medium">{fmtDT(e.ts).slice(0, 10)}</span><span className="block text-xs text-muted tnum">{fmtDT(e.ts).slice(11)}</span></span>
                      <span className="flex items-center gap-2"><b className="font-mono text-[13px]">{e.vehicleId}</b><span className="rounded-md bg-[var(--surface-tertiary)] px-1.5 py-0.5 text-[11px] font-bold text-teal">{occLabel(e.occasion, e.phase)}</span></span>
                      {GROUP_ORDER.map((g) => <Cell key={g} e={e} g={g} />)}
                      <span className="truncate text-muted">{empName(employees, e.employeeId, lang)}</span>
                      <span className="flex flex-col items-start gap-1"><ResultBadge2 e={e} /><ReviewBadge s={e.review.status} />{entryResult(e) === "fail" && <EquipBadge2 e={e} all={logs} />}</span>
                      <ChevronRight size={16} className="text-teal rtl:rotate-180" />
                    </div>
                    <div className="space-y-2 p-3.5 lg:hidden">
                      <div className="flex flex-wrap items-center gap-2"><span className="font-mono text-sm font-semibold">{e.vehicleId}</span><span className="rounded-md bg-[var(--surface-tertiary)] px-1.5 py-0.5 text-xs font-bold text-teal">{occLabel(e.occasion, e.phase)}</span><span className="ms-auto"><ResultBadge2 e={e} /></span></div>
                      <p className="text-xs text-muted">{fmtDT(e.ts)} · {empName(employees, e.employeeId, lang)}</p>
                      <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">{GROUP_ORDER.filter((g) => e.groups[g]).map((g) => <div key={g} className="flex items-center justify-between gap-2"><span className="truncate text-muted">{t(GROUPS[g].label.replace(" sump", ""))}</span><Cell e={e} g={g} /></div>)}</div>
                      <div className="flex flex-wrap gap-1.5"><ReviewBadge s={e.review.status} />{entryResult(e) === "fail" && <EquipBadge2 e={e} all={logs} />}</div>
                    </div>
                  </>
                }
                detail={() => <LogDetail id={e.id} />} />
            ))}
          </div>
          {rows.length > shown.length && <p className="mt-3 text-center text-xs text-muted">{t("Showing")} {shown.length} / {rows.length}. {t("Narrow the date range or filters.")}</p>}
        </>
      )}
      <p className="mt-6 flex items-center gap-1.5 text-xs text-muted"><ClipboardList size={12} /> {t("Unlimited entries per date. Entries are append-only: corrections are new linked records.")} <Src>{SRC_AAQ02.related}</Src></p>
    </ExpandGroup>
  );
}
