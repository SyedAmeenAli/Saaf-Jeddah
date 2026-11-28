"use client";
import { useState } from "react";
import { useStore } from "@/lib/store";
import { useCan, useNow, useT } from "@/lib/hooks";
import { useQc, useQcBoot, buildTasks } from "@/lib/qc";
import { CAP_LABEL, CAP_ORDER, GROUPS, OCC, OCC_ORDER, QC_ITEMS, SRC_AAQ02, SRC_JIG, occasionFor, groupsAvailable, type CapTag } from "@/lib/jig";
import { cn } from "@/lib/utils";
import { Button, Chip, PageHeader, Switch, inputCls } from "@/components/ui/Glass";
import { LockNote, Src, Warn } from "@/components/features/qc/bits";

export default function QcConfigPage() {
  const ready = useQcBoot(); const t = useT(); const can = useCan(); const admin = can("admin");
  const vehicles = useStore((s) => s.vehicles); const locations = useStore((s) => s.locations);
  const q = useQc(); const now = useNow(60000); const [vid, setVid] = useState("REF-001");
  if (!ready) return <div className="skeleton h-96" />;
  const v = vehicles.find((x) => x.id === vid) ?? vehicles[0]; const caps = q.caps[v.id] ?? [];
  const nTasks = buildTasks([v], [], { caps: q.caps, locOff: q.locOff, confirmed: q.confirmed, manufMonths: q.manufMonths, qcRecs: q.qcRecs }, now).length;
  const mf = QC_ITEMS.filter((i) => i.rules.some((r) => r.kind === "manuf"));
  const conf = QC_ITEMS.filter((i) => i.confirm);

  return (
    <>
      <PageHeader visible eyebrow="ADMINISTRATION" title={t("QC Configuration")} sub="Source revisions, equipment applicability, manufacturer intervals and settling enforcement." />
      {!admin && <div className="mb-4"><LockNote>{t("Read-only for this role")}</LockNote></div>}

      <section className="glass mb-5 space-y-2 p-4 md:p-5">
        <h2 className="font-display text-lg font-semibold">{t("Source documents and revisions")}</h2>
        <ul className="grid gap-2 text-sm md:grid-cols-2">
          <li className="rounded-xl bg-[var(--surface-secondary)] p-3"><b>{SRC_AAQ02.doc}</b> Issue {SRC_AAQ02.issue} · {SRC_AAQ02.date}<br /><span className="text-muted">{SRC_AAQ02.title} · ref {SRC_AAQ02.related}</span></li>
          <li className="rounded-xl bg-[var(--surface-secondary)] p-3"><b>{SRC_JIG.doc}</b> Issue {SRC_JIG.issue} · {SRC_JIG.date}<br /><span className="text-muted">{SRC_JIG.a17}; {SRC_JIG.a18}; {SRC_JIG.tol}</span></li>
        </ul>
        <p className="text-xs text-muted">{t("Each configuration record keeps its source document, revision, appendix, table, printed page, section reference and approval status. A new approved issue is a versioned configuration update; earlier records keep the version that applied at the time. SAFAA is a digital record mapped to these documents and is not JIG-certified.")}</p>
        <Warn tone="warn">{t("All frequencies and sampling rules here are the supplied reference configuration. APSCO Quality Control must approve them against controlled copies before operational use.")}</Warn>
      </section>

      {conf.map((i) => (
        <section key={i.id} className="glass mb-5 space-y-2 p-4 md:p-5">
          <h2 className="font-display text-lg font-semibold">{t("Source ambiguity awaiting QC confirmation")}: {t(i.name)}</h2>
          <p className="text-sm text-muted">{t(i.confirm ?? "")}</p>
          <Switch checked={q.confirmed.includes(i.id)} onChange={(on) => q.confirmItem(i.id, on)} label={t("APSCO QC has confirmed the applicable interval")} />
          <p className="text-xs text-muted">{q.confirmed.includes(i.id) ? t("Active: both listed intervals are scheduled. Withdraw confirmation to deactivate.") : t("Inactive: no tasks are generated for this item.")}</p>
        </section>
      ))}

      <section className="glass mb-5 space-y-3 p-4 md:p-5">
        <h2 className="font-display text-lg font-semibold">{t("Settling time enforcement")}</h2>
        <p className="text-sm text-muted">{t("AL, DF and DF1-B require a minimum settling period before the sample. The source states 10 minutes.")}</p>
        <Switch checked={q.settings.enforceSettle} onChange={(on) => q.setSettings({ enforceSettle: on })} label={t("Enforce the minimum settling period before a sample can be recorded")} />
        <p className="text-sm">{t("Minimum period")}: <b className="tnum">{q.settings.settleMin} {t("minutes")}</b> <span className="text-xs text-muted">({SRC_AAQ02.doc})</span></p>
      </section>

      <section className="glass mb-5 space-y-3 p-4 md:p-5">
        <h2 className="font-display text-lg font-semibold">{t("Equipment applicability mapping")}</h2>
        <p className="text-sm text-muted">{t("Tasks and sampling points apply only to equipment that has the relevant system. Toggle what each asset actually has.")}</p>
        <label className="block max-w-xs"><span className="mb-1 block text-xs font-medium text-muted">{t("Asset")}</span>
          <select aria-label="Asset" className={cn(inputCls, "!h-10")} value={v.id} onChange={(e) => setVid(e.target.value)}>{vehicles.map((x) => <option key={x.id} value={x.id}>{x.id} · {x.type === "refueller" ? "Refueller" : "Dispenser"}</option>)}</select></label>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Capabilities">{CAP_ORDER.map((c: CapTag) => <Chip key={c} active={caps.includes(c)} onClick={() => q.toggleCap(v.id, c)} className={!admin ? "pointer-events-none opacity-70" : ""}>{t(CAP_LABEL[c])}</Chip>)}</div>
        <p className="text-sm"><b className="tnum">{nTasks}</b> {t("routine tasks apply to")} {v.id}. {t("Sampling points")}: {groupsAvailable(caps).map((g) => t(GROUPS[g].label)).join(", ") || "–"}.</p>
        <div className="overflow-x-auto"><table className="tbl min-w-[32rem]"><thead><tr><th>{t("Code")}</th><th>{t("Occasion")}</th><th>{t("Applicable here")}</th></tr></thead><tbody>
          {OCC_ORDER.map((c) => { const a = occasionFor(c, v.type, caps, c === "DF1" ? "A" : undefined); return <tr key={c}><td className="font-bold text-teal">{c}</td><td>{t(OCC[c].label)}</td><td className={a.ok ? "" : "text-muted"}>{a.ok ? a.groups.map((g) => t(GROUPS[g].label)).join(" · ") : t(a.reason ?? "Not applicable")}</td></tr>; })}
        </tbody></table></div>
      </section>

      <section className="glass mb-5 space-y-3 p-4 md:p-5">
        <h2 className="font-display text-lg font-semibold">{t("Location-level tasks")}</h2>
        <p className="text-sm text-muted">{t("Master meters, master gauges, thermometers, hydrometers, densitometers and other instruments are tracked per location, not per vehicle.")}</p>
        <div className="space-y-2">{locations.map((l) => (
          <div key={l.id}><p className="mb-1 text-xs font-semibold text-muted">{l.name}</p><div className="flex flex-wrap gap-1.5">{QC_ITEMS.filter((i) => i.scope === "location" && !i.confirm).map((i) => <Chip key={i.id} active={!q.locOff.includes(`${l.id}:${i.id}`)} onClick={() => q.toggleLocItem(l.id, i.id)} className={!admin ? "pointer-events-none opacity-70" : ""}>{t(i.name)}</Chip>)}</div></div>
        ))}</div>
      </section>

      <section className="glass mb-5 space-y-3 p-4 md:p-5">
        <h2 className="font-display text-lg font-semibold">{t("Manufacturer-specified intervals")}</h2>
        <p className="text-sm text-muted">{t("Where the source says “per manufacturer”, the interval comes from the manufacturer's recommendation. Enter it here (months).")}</p>
        <div className="grid gap-3 sm:grid-cols-2">{mf.map((i) => { const r = i.rules.find((x) => x.kind === "manuf")!; return (
          <label key={i.id} className="block"><span className="mb-1 block text-sm font-medium">{t(i.name)} <span className="text-xs text-muted">(JIG {i.ref}{r.n ? `, ${t("maximum")} ${r.n} ${t("months")}` : ""})</span></span>
            <input type="number" min={1} max={r.n} disabled={!admin} className={inputCls} value={q.manufMonths[i.id] ?? 12} onChange={(e) => { const n = Math.max(1, Math.min(r.n ?? 999, Number(e.target.value) || 1)); q.setManuf(i.id, n); }} /></label>); })}</div>
      </section>

      <section className="glass mb-5 space-y-2 p-4 md:p-5">
        <h2 className="font-display text-lg font-semibold">{t("Demo data")}</h2>
        <p className="text-sm text-muted">{t("Records are stored in this browser only. Resetting restores the seeded demonstration dataset.")}</p>
        <Button disabled={!admin} onClick={() => { q.resetDemo(); useStore.getState().toast("info", "QC demo data reset"); }}>{t("Reset QC demo data")}</Button>
        <p className="text-xs text-muted"><Src>{t("Frontend demonstration. No backend is connected.")}</Src></p>
      </section>
    </>
  );
}
