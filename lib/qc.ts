"use client";
/**
 * Client-side demo store for the three SAFAA quality modules (daily sampling log, routine QC schedule, calibration register).
 * Frontend demonstration only: locally persisted, no backend. Records are append-only; failed results are never overwritten.
 */
import { create } from "zustand";
import { useEffect, useMemo } from "react";
import { useStore, currentUserId } from "./store";
import { DAY, fmtDate, startOfDay, ymd } from "./utils";
import {
  CapTag, GroupId, GROUPS, GROUP_ORDER, INSTRUMENT_TYPES, OCC, OccCode, QC_ITEMS, QcItem, Res, Rule, SRC_REV_LABEL, SETTLE_MIN_DEFAULT,
  addMonths, defaultCaps, dueState, groupsAvailable, instType, nextDueTs, occasionFor, ruleId, variationEnd, type DueState,
} from "./jig";
import type { Hold, PointId, Vehicle } from "./types";

/* ============================================================ types */
export interface GroupRec { qty: number | null; vac: Res; cwd: Res }
export type ReviewStatus = "awaiting" | "reviewed" | "returned" | "investigating";
export interface HistEvt { ts: number; actor: string; action: string; note?: string }
export interface LogEntry {
  id: string; ref: string; vehicleId: string; locationId: string; airport: string; airportCorrected?: boolean;
  ts: number; occasion: OccCode; phase?: "A" | "B";
  groups: Partial<Record<GroupId, GroupRec>>;
  hose: { type: string; time: string; by: string; remarks: string } | null;
  fuelTank: string; adr: string; remarks: string; evidence: string[];
  employeeId: string; sign: { at: number; method: string };
  settle?: { startedAt: number; minutes: number; confirmedAt?: number; simulated?: boolean };
  /** Set when the linked /holds record received a passing re-sample recorded through the older Scan flow. */
  holdResampled?: boolean;
  linkedTo?: string; resampleOf?: string; sourceRev: string;
  review: { status: ReviewStatus; by?: string; at?: number; remarks?: string; countersigned?: boolean };
  release?: { by: string; at: number; note: string };
  history: HistEvt[];
}
export interface QcRec {
  id: string; ref: string; key: string; assetId: string; itemId: string; ruleCode: string; completedAt: number; dueAt: number | null;
  employeeId: string; completion: "completed" | "completed_with_findings"; remarks: string; adjustments: string; evidence: string[];
  sign: { at: number; method: string };
  variance?: { ref: string; reason: string; withinWindow: boolean; status: "awaiting" | "annotated"; annotation?: string; by?: string; at?: number };
  review?: { by: string; at: number; countersigned: boolean };
  sourceRev: string;
}
export interface CalRec {
  id: string; ts: number; nextDue: number | null; kind: "calibration" | "verification"; provider: "internal" | "third-party"; providerName: string;
  certificate: { name: string; size: number; uploadedAt: number; simulated: true } | null;
  adjustments: string; repairs: string; remarks: string; signedBy: string; signedAt: number; manufMonths?: number; sourceRev: string;
}
export interface Instrument {
  id: string; typeId: string; name: string; manufacturer: string; serial: string; locationId: string; vehicleId?: string;
  responsible: string; manufMonths?: number; flag: "ok" | "verification" | "unavailable"; records: CalRec[]; createdAt: number;
}
export interface QcTask {
  key: string; assetId: string; assetKind: "refueller" | "dispenser" | "location"; locationId: string; item: QcItem; rule: Rule;
  last: number; completions: number; due: number | null; state: DueState; varEnd: number | null; active: boolean; pendingVariance: boolean; lastRec?: QcRec;
}

/* ============================================================ pure helpers */
export const entryResult = (e: LogEntry): "pass" | "fail" =>
  Object.values(e.groups).some((g) => g && (g.vac === "fail" || g.cwd === "fail")) ? "fail" : "pass";
export const failedGroups = (e: LogEntry) => GROUP_ORDER.filter((g) => e.groups[g] && (e.groups[g]!.vac === "fail" || e.groups[g]!.cwd === "fail"));
export function equipmentStatus(e: LogEntry, all: LogEntry[]): "operational" | "hold" | "release_pending" | "released" {
  if (entryResult(e) !== "fail") return "operational";
  if (e.release) return "released";
  const re = !!e.holdResampled || all.some((x) => x.resampleOf === e.id && entryResult(x) === "pass");
  return re ? "release_pending" : "hold";
}
export const settleEnd = (e: LogEntry) => (e.settle ? e.settle.startedAt + e.settle.minutes * 60_000 : 0);
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 10000) / 10000; };
const uid = () => Math.random().toString(36).slice(2, 9);

function ruleDays(rule: Rule): number { return rule.kind === "days" ? rule.n ?? 1 : rule.kind === "months" ? Math.round((rule.n ?? 1) * 30.4) : rule.kind === "stepped" ? Math.round((rule.first ?? 120) * 30.4) : Math.round((rule.n ?? 12) * 30.4); }
/** Deterministic demo baseline: when each task was last completed before any record exists in this browser. */
function baseLast(key: string, rule: Rule, now: number, manufMonths: number): number {
  const h = hash(key); const D = rule.kind === "manuf" ? Math.round(Math.min(manufMonths, rule.n ?? 9999) * 30.4) : ruleDays(rule);
  const today = startOfDay(now); let off: number;
  if (h < 0.8) off = rule.code === "D" ? 0 : Math.floor(D * (0.05 + 0.7 * hash(key + "a")));
  else if (h < 0.92) off = D;
  else off = D + Math.max(1, Math.ceil(D * 0.12));
  return today - off * DAY + 6 * 3600_000 + Math.floor(hash(key + "t") * 4 * 3600_000);
}

export function useAssetIndex() {
  const vehicles = useStore((s) => s.vehicles);
  return useMemo(() => {
    const idx: Record<string, number> = {}; const c = { refueller: 0, dispenser: 0 };
    vehicles.forEach((v) => { idx[v.id] = c[v.type]++; });
    return idx;
  }, [vehicles]);
}

/* ============================================================ bridge to the equipment-hold workflow (/holds) */
const holdPoint = (g: GroupId): PointId => (g === "filter_sump" ? "filter_sump" : g === "filter_outlet" ? "filter_outlet" : "tank_sump");
const hasEvt = (h: Hold, ref: string) => h.events.some((x) => x.checkId === ref);
/** Mirror a failed AA-Q02 entry into a real equipment hold, or advance the hold when a passing linked re-sample is recorded. Idempotent. */
function bridgeToHolds(e: LogEntry) {
  const ms = useStore.getState(); const holds = [...ms.holds];
  if (holds.some((h) => hasEvt(h, e.ref))) return;
  if (entryResult(e) === "fail") {
    const gs = failedGroups(e); const ev = { type: "fail" as const, ts: e.ts, checkId: e.ref, actor: e.employeeId, note: `AA-Q02 ${e.occasion}${e.phase ? "-" + e.phase : ""}: ${gs.map((g) => GROUPS[g].label).join(", ")} failed${e.remarks ? ". " + e.remarks : ""}` };
    const i = holds.findIndex((h) => h.vehicleId === e.vehicleId && h.state !== "released");
    if (i >= 0) holds[i] = { ...holds[i], state: "hold", events: [...holds[i].events, ev] };
    else holds.unshift({ id: `HOLD-${e.vehicleId}-${uid()}`, vehicleId: e.vehicleId, locationId: e.locationId, point: holdPoint(gs[0] ?? "filter_sump"), reason: ev.note, state: "hold", openedTs: e.ts, events: [ev] });
  } else if (e.resampleOf) {
    const i = holds.findIndex((h) => h.state === "hold" && hasEvt(h, e.resampleOf!));
    if (i < 0) return;
    holds[i] = { ...holds[i], state: "resampled", events: [...holds[i].events, { type: "resample" as const, ts: e.ts, checkId: e.ref, actor: e.employeeId, note: "AA-Q02 re-sample passed, awaiting authorised release" }] };
    useStore.setState((st) => ({ notices: [{ id: uid(), ts: e.ts, kind: "info" as const, text: `${e.vehicleId} re-sample passed: awaiting authorised release`, read: false }, ...st.notices] }));
  } else return;
  useStore.setState({ holds });
}
/** Lift the linked hold when a log entry is released through the register. */
function releaseHoldFor(e: LogEntry, actor: string, note: string) {
  const holds = useStore.getState().holds; const h = holds.find((x) => x.state === "resampled" && hasEvt(x, e.ref));
  if (!h) return;
  useStore.setState({ holds: holds.map((x) => (x.id === h.id ? { ...x, state: "released" as const, events: [...x.events, { type: "release" as const, ts: Date.now(), actor, note }] } : x)) });
}

/* ============================================================ store */
interface QcState {
  ready: boolean;
  caps: Record<string, CapTag[]>; locOff: string[]; confirmed: string[]; manufMonths: Record<string, number>;
  settings: { settleMin: number; enforceSettle: boolean };
  logs: LogEntry[]; qcRecs: QcRec[]; instruments: Instrument[];
  init: () => void; resetDemo: () => void;
  submitLog: (i: SubmitLogInput) => LogEntry | null;
  reviewLog: (id: string, action: "verify" | "return" | "investigate" | "remark" | "countersign", note: string) => boolean;
  releaseLog: (id: string, note: string) => boolean;
  completeTask: (i: CompleteTaskInput) => QcRec | null;
  annotateVariance: (recId: string, note: string) => boolean; reviewQc: (recId: string) => boolean;
  addInstrument: (i: Omit<Instrument, "id" | "records" | "createdAt" | "flag">) => Instrument | null;
  addCalibration: (instId: string, r: Omit<CalRec, "id" | "signedAt" | "nextDue" | "sourceRev">) => CalRec | null;
  setInstrumentFlag: (id: string, flag: Instrument["flag"]) => void;
  toggleCap: (vehicleId: string, cap: CapTag) => void; toggleLocItem: (locId: string, itemId: string) => void;
  confirmItem: (itemId: string, on: boolean) => void; setManuf: (itemId: string, months: number) => void; setSettings: (p: Partial<QcState["settings"]>) => void;
}
export interface SubmitLogInput {
  vehicleId: string; occasion: OccCode; phase?: "A" | "B"; groups: Partial<Record<GroupId, GroupRec>>; hose: LogEntry["hose"]; fuelTank: string; adr: string;
  remarks: string; evidence: string[]; employeeId: string; airport: string; airportCorrected?: boolean; settle?: LogEntry["settle"]; linkedTo?: string; resampleOf?: string; ts?: number;
}
export interface CompleteTaskInput {
  key: string; assetId: string; itemId: string; ruleCode: string; completedAt: number; employeeId: string; completion: QcRec["completion"];
  remarks: string; adjustments: string; evidence: string[]; varianceReason?: string;
}

const KEY = "safaa.qc.v1";
const audit = (action: "config" | "submission" | "approval" | "return" | "hold" | "release", target: string, detail: string) => {
  const s = useStore.getState();
  s.log({ actor: currentUserId(s.role), role: s.role, action, target, detail });
};
const can = (cap: "sample" | "verify" | "release" | "admin") => { const s = useStore.getState(); return !!s.perms[s.role]?.includes(cap); };
const toast = (k: "pass" | "fail" | "info", t: string) => useStore.getState().toast(k, t);

function seed(): Pick<QcState, "caps" | "logs" | "instruments" | "qcRecs"> {
  const ms = useStore.getState();
  const { vehicles, employees, locations } = ms;
  const now = Date.now();
  const idx: Record<string, number> = {}; const c = { refueller: 0, dispenser: 0 };
  vehicles.forEach((v) => { idx[v.id] = c[v.type]++; });
  const caps: Record<string, CapTag[]> = {};
  vehicles.forEach((v) => { caps[v.id] = defaultCaps(v.type, idx[v.id]); });
  const ops = (loc: string) => employees.filter((e) => e.role === "operator" && e.locationId === loc);
  const sup = employees.find((e) => e.role === "supervisor")?.id ?? "EMP-2001";
  const locName = (id: string) => locations.find((l) => l.id === id)?.name ?? id;
  /** A time earlier today at fraction f of the elapsed day, so seeded entries never lie in the future. */
  const tdy = (f: number) => startOfDay(now) + Math.max(60_000, f * Math.max(15 * 60_000, now - startOfDay(now) - 20 * 60_000));
  const logs: LogEntry[] = [];
  const seq: Record<string, number> = {};
  const mk = (v: Vehicle, occ: OccCode, ts: number, o: Partial<LogEntry> & { fail?: GroupId; failWhat?: "vac" | "cwd"; phase?: "A" | "B" } = {}): LogEntry => {
    const cp = caps[v.id]; const av = occasionFor(occ, v.type, cp, o.phase);
    const emp = ops(v.locationId)[Math.floor(hash(v.id + ymd(ts) + occ) * Math.max(1, ops(v.locationId).length))]?.id ?? "EMP-1024";
    const k = `${v.id}${ymd(ts)}`; seq[k] = (seq[k] ?? 0) + 1;
    const groups: LogEntry["groups"] = {};
    av.groups.forEach((g) => {
      const failed = o.fail === g;
      groups[g] = { qty: GROUPS[g].tank ? 5 + Math.round(hash(v.id + g) * 5) : 1 + Math.round(hash(v.id + g) * 2), vac: failed && o.failWhat !== "cwd" ? "fail" : "pass", cwd: failed && o.failWhat === "cwd" ? "fail" : "pass" };
    });
    const id = `AAQ02-${v.locationId}-${v.id.replace("-", "")}-${ymd(ts)}-${String(seq[k]).padStart(3, "0")}`;
    const old = now - ts > DAY;
    return {
      id, ref: id, vehicleId: v.id, locationId: v.locationId, airport: locName(v.locationId), ts, occasion: occ, phase: o.phase, groups, hose: null,
      fuelTank: v.type === "refueller" ? `TK-${v.locationId.slice(-2)}-0${1 + Math.floor(hash(v.id) * 3)}` : "", adr: "", remarks: o.fail ? "Haze observed in the VAC jar. Isolated. Reported to QC." : "", evidence: [],
      employeeId: emp, sign: { at: ts + 6 * 60_000, method: "Demo PIN + drawn signature" }, sourceRev: SRC_REV_LABEL,
      review: old ? { status: "reviewed", by: sup, at: ts + 3 * 3600_000, countersigned: true } : { status: "awaiting" },
      history: [{ ts: ts + 6 * 60_000, actor: emp, action: "Submitted" }, ...(old ? [{ ts: ts + 3 * 3600_000, actor: sup, action: "Reviewed and countersigned" }] : [])],
      ...o,
    } as LogEntry;
  };
  // 4 days of morning-shift samples
  for (let d = 3; d >= 0; d--) {
    vehicles.forEach((v) => {
      const base = d === 0 ? tdy(0.05 + 0.5 * hash(v.id + d)) : startOfDay(now) - d * DAY + 5 * 3600_000 + Math.floor(hash(v.id + d) * 2 * 3600_000);
      if (hash(v.id + "skip" + d) < (d === 0 ? 0.15 : 0.04)) return;
      logs.push(mk(v, "M", base));
    });
  }
  const find = (id: string) => vehicles.find((v) => v.id === id);
  // a failed morning sample today (stays failed; re-sample is a new linked record)
  const fv = vehicles.find((v) => v.type === "refueller" && !ms.holds.some((h) => h.vehicleId === v.id && h.state !== "released")) ?? vehicles[0];
  const ix = logs.findIndex((l) => l.vehicleId === fv.id && l.ts >= startOfDay(now));
  const failed = mk(fv, "M", tdy(0.55), { fail: "filter_outlet", failWhat: "vac" });
  if (ix >= 0) logs.splice(ix, 1);
  logs.push(failed);
  // heavy rain (tank only), after washing
  const rv = vehicles.find((v) => v.type === "refueller" && caps[v.id].includes("trailer_tank")) ?? vehicles[0];
  logs.push(mk(rv, "HR", tdy(0.7)));
  logs.push(mk(vehicles.find((v) => v.type === "refueller" && v.id !== rv.id) ?? vehicles[1], "VW", startOfDay(now) - DAY + 14 * 3600_000));
  // AF on FWS dispensers, with an ADR reference
  vehicles.filter((v) => v.type === "dispenser").slice(0, 3).forEach((v, i) => { const e = mk(v, "AF", tdy(0.75 + i * 0.07)); e.adr = `ADR-${ymd(now)}-${100 + i}`; logs.push(e); });
  // DF -> DF1-A -> DF1-B chain yesterday on a defuel vehicle
  const dv = vehicles.find((v) => v.type === "refueller" && caps[v.id].includes("defuel")) ?? vehicles[0];
  const t0 = startOfDay(now) - DAY + 10 * 3600_000;
  const df = mk(dv, "DF", t0, { settle: { startedAt: t0 - 12 * 60_000, minutes: 10, confirmedAt: t0 - 1 * 60_000 } });
  df.hose = { type: "DF", time: "09:40", by: df.employeeId, remarks: "Hose end and strainer checked after defuel, before circulation." };
  const a = mk(dv, "DF1", t0 + 25 * 60_000, { phase: "A", linkedTo: df.id });
  const b = mk(dv, "DF1", t0 + 55 * 60_000, { phase: "B", linkedTo: a.id, settle: { startedAt: t0 + 40 * 60_000, minutes: 10, confirmedAt: t0 + 52 * 60_000 } });
  logs.push(df, a, b);
  // an AL sample waiting for review today
  const lv = vehicles.find((v) => v.type === "refueller" && v.id !== rv.id && v.id !== dv.id && v.id !== fv.id) ?? vehicles[2];
  const lt = tdy(0.6);
  logs.push(mk(lv, "AL", lt, { settle: { startedAt: lt - 15 * 60_000, minutes: 10, confirmedAt: lt - 3 * 60_000 } }));
  // a returned entry
  const ret = mk(vehicles[5], "M", startOfDay(now) - DAY + 6 * 3600_000 + 7 * 60_000); ret.id = ret.ref = ret.id + "-R";
  ret.review = { status: "returned", by: sup, at: ret.ts + 2 * 3600_000, remarks: "Quantity flushed missing for the trailer tank sump. Please correct and resubmit." };
  ret.history.push({ ts: ret.review.at!, actor: sup, action: "Returned for correction", note: ret.review.remarks });
  logs.push(ret);
  logs.sort((x, y) => y.ts - x.ts);
  const clean = logs.filter((l) => l.ts <= now);

  // instruments: A17 catalogue, per location
  const instruments: Instrument[] = [];
  const per: [string, number][] = [["bulk_meter", 2], ["master_meter", 1], ["fuelling_gauge", 2], ["hose_gauge", 1], ["rig_gauge", 1], ["master_gauge", 1], ["thermometer", 2], ["hydrometer", 2], ["densitometer", 1], ["conductivity", 1], ["continuity", 1], ["torque", 1]];
  const mfr = ["Endress+Hauser", "Wika", "Emerson", "Anton Paar", "Digitron", "Norbar", "Chauvin Arnoux"];
  locations.forEach((l, li) => {
    const sv = employees.find((e) => e.role === "supervisor" && e.locationId === l.id)?.id ?? sup;
    per.forEach(([tid, n]) => {
      const t = instType(tid);
      for (let i = 1; i <= n; i++) {
        const id = `${t.prefix}-${l.id.slice(-2)}-${String(i).padStart(3, "0")}`;
        const mm = t.manuf ? (t.maxMonths ? 36 : 12) : undefined;
        const months = t.months ?? mm ?? 12;
        const h = hash(id); const ageDays = Math.round(months * 30.4 * (h < 0.8 ? 0.15 + 0.7 * hash(id + "a") : h < 0.92 ? 0.93 : 1.1));
        const ts = startOfDay(now) - ageDays * DAY + 9 * 3600_000;
        const third = t.id === "master_meter" || t.id === "master_gauge" || hash(id + "p") < 0.4;
        const rec: CalRec = {
          id: `CAL-${id}-1`, ts, nextDue: startOfDay(addMonths(ts, months)), kind: "calibration", provider: third ? "third-party" : "internal",
          providerName: third ? ["Gulf Metrology Lab", "Saudi Calibration Services"][li % 2] : "APSCO QC", certificate: third ? { name: `CERT-${id}.pdf`, size: 184_000 + Math.floor(hash(id) * 90_000), uploadedAt: ts + DAY, simulated: true } : null,
          adjustments: hash(id + "adj") < 0.25 ? "Zero adjusted. Within tolerance after adjustment." : "None required.", repairs: "None.", remarks: "", signedBy: sv, signedAt: ts + 3600_000, manufMonths: t.manuf ? mm : undefined, sourceRev: "JIG 1 Issue 13, Appendix A17",
        };
        instruments.push({ id, typeId: tid, name: t.single, manufacturer: mfr[Math.floor(hash(id + "m") * mfr.length)], serial: `SN${Math.floor(100000 + hash(id + "s") * 899999)}`, locationId: l.id, responsible: sv, manufMonths: mm, flag: id.endsWith("-02") && tid === "thermometer" ? "verification" : "ok", records: [rec], createdAt: ts });
      }
    });
  });
  return { caps, logs: clean, instruments, qcRecs: [] };
}

export const useQc = create<QcState>((set, get) => ({
  ready: false, caps: {}, locOff: [], confirmed: [], manufMonths: {}, settings: { settleMin: SETTLE_MIN_DEFAULT, enforceSettle: true },
  logs: [], qcRecs: [], instruments: [],

  init: () => {
    if (get().ready || !useStore.getState().ready) return;
    const base = seed();
    set({ ...base, ready: true });
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) { const s = JSON.parse(raw) as { day: string; data: Partial<QcState> }; if (s.day === ymd(Date.now())) set(s.data); }
    } catch {}
    get().logs.filter((l) => entryResult(l) === "fail" && !l.release).forEach(bridgeToHolds);
    // /holds -> log: a re-sample or release recorded in the older flow updates the linked log entries
    useStore.subscribe((st, prev) => {
      if (st.holds === prev.holds) return;
      for (const h of st.holds) {
        const ph = prev.holds.find((x) => x.id === h.id); if (!ph || ph.state === h.state) continue;
        const refs = h.events.filter((x) => x.checkId?.startsWith("AAQ02-")).map((x) => x.checkId!);
        const last = h.events[h.events.length - 1];
        if (!refs.length) continue;
        if (h.state === "released") set((q) => ({ logs: q.logs.map((l) => (refs.includes(l.id) && !l.release ? { ...l, release: { by: last.actor, at: last.ts, note: last.note }, history: [...l.history, { ts: last.ts, actor: last.actor, action: "Authorised release recorded", note: last.note }] } : l)) }));
        else if (h.state === "resampled") set((q) => ({ logs: q.logs.map((l) => (refs.includes(l.id) && !l.holdResampled ? { ...l, holdResampled: true } : l)) }));
      }
    });
    let timer: ReturnType<typeof setTimeout> | undefined;
    useQc.subscribe((st) => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        try {
          const data = { caps: st.caps, locOff: st.locOff, confirmed: st.confirmed, manufMonths: st.manufMonths, settings: st.settings, logs: st.logs, qcRecs: st.qcRecs, instruments: st.instruments };
          localStorage.setItem(KEY, JSON.stringify({ day: ymd(Date.now()), data }));
        } catch {}
      }, 500);
    });
  },
  resetDemo: () => { try { localStorage.removeItem(KEY); } catch {} set({ ...seed(), locOff: [], confirmed: [], manufMonths: {}, settings: { settleMin: SETTLE_MIN_DEFAULT, enforceSettle: true } }); },

  /* ----- daily sampling log ----- */
  submitLog: (i) => {
    const s = get(); const ms = useStore.getState();
    if (!(can("sample") || can("verify"))) { toast("fail", "Your role cannot record sampling entries"); return null; }
    const v = ms.vehicles.find((x) => x.id === i.vehicleId); if (!v) return null;
    const av = occasionFor(i.occasion, v.type, s.caps[v.id] ?? [], i.phase);
    if (!av.ok) { toast("fail", av.reason ?? "Occasion not available"); return null; }
    const required = OCC[i.occasion].selectable ? Object.keys(i.groups) as GroupId[] : av.groups;
    for (const g of required) {
      const r = i.groups[g]; if (!r || r.vac === null || r.cwd === null || r.qty === null || r.qty < 0 || Number.isNaN(r.qty)) { toast("fail", `Complete quantity flushed, VAC and CWD for ${GROUPS[g].label}`); return null; }
    }
    if (!required.length) { toast("fail", "Select at least one sampling point"); return null; }
    const ts = i.ts ?? Date.now();
    if (i.settle && s.settings.enforceSettle && ts < i.settle.startedAt + i.settle.minutes * 60_000) { toast("fail", "Minimum settling period has not elapsed"); return null; }
    const k = `${v.id}${ymd(ts)}`; const n = s.logs.filter((l) => `${l.vehicleId}${ymd(l.ts)}` === k).length + 1;
    const ref = `AAQ02-${v.locationId}-${v.id.replace("-", "")}-${ymd(ts)}-${String(n).padStart(3, "0")}`;
    const entry: LogEntry = {
      id: ref, ref, vehicleId: v.id, locationId: v.locationId, airport: i.airport, airportCorrected: i.airportCorrected, ts, occasion: i.occasion, phase: i.phase,
      groups: Object.fromEntries(required.map((g) => [g, i.groups[g]!])), hose: i.hose, fuelTank: i.fuelTank, adr: i.adr, remarks: i.remarks, evidence: i.evidence,
      employeeId: i.employeeId, sign: { at: ts, method: "Demo PIN + drawn signature (not a legally authenticated signature)" }, settle: i.settle, linkedTo: i.linkedTo, resampleOf: i.resampleOf, sourceRev: SRC_REV_LABEL,
      review: { status: "awaiting" }, history: [{ ts, actor: i.employeeId, action: i.resampleOf ? `Submitted (re-sample of ${i.resampleOf})` : "Submitted" }],
    };
    set({ logs: [entry, ...s.logs] });
    bridgeToHolds(entry);
    audit("submission", ref, `AA-Q02 ${i.occasion}${i.phase ? "-" + i.phase : ""} ${v.id}: ${entryResult(entry) === "fail" ? "FAILED" : "pass"}`);
    if (entryResult(entry) === "fail") {
      useStore.setState((st) => ({ notices: [{ id: uid(), ts, kind: "fail" as const, text: `HOLD: ${v.id} ${i.occasion} sample failed (${failedGroups(entry).map((g) => GROUPS[g].label).join(", ")}). Do not fuel.`, read: false }, ...st.notices] }));
    }
    return entry;
  },

  reviewLog: (id, action, note) => {
    const s = get(); const ms = useStore.getState(); const e = s.logs.find((l) => l.id === id); if (!e) return false;
    if (!can("verify")) { toast("fail", "Only a supervisor can review sampling entries"); return false; }
    const who = currentUserId(ms.role); const now = Date.now(); const res = entryResult(e);
    const upd = (patch: Partial<LogEntry>, evt: HistEvt) => set({ logs: s.logs.map((l) => (l.id === id ? { ...l, ...patch, history: [...l.history, evt] } : l)) });
    if (action === "remark") { if (!note.trim()) return false; upd({}, { ts: now, actor: who, action: "Supervisor remark", note }); toast("pass", "Remark added"); return true; }
    if (e.review.status === "reviewed" && action !== "countersign") { toast("fail", "A reviewed record is locked"); return false; }
    if (action === "verify") {
      if (res === "fail") { toast("fail", "A failed result cannot be verified as an ordinary pass. Request an investigation, re-sample and authorised release."); return false; }
      if (e.review.status !== "awaiting") { toast("fail", "Only a record awaiting review can be verified"); return false; }
      upd({ review: { status: "reviewed", by: who, at: now, countersigned: true } }, { ts: now, actor: who, action: "Reviewed and countersigned" }); audit("approval", e.id, "Sampling log entry reviewed and countersigned"); toast("pass", "Reviewed and countersigned"); return true;
    }
    if (action === "return") { if (note.trim().length < 5) { toast("fail", "Explain what must be corrected"); return false; } upd({ review: { status: "returned", by: who, at: now, remarks: note } }, { ts: now, actor: who, action: "Returned for correction", note }); audit("return", e.id, note); toast("info", "Returned to operator"); return true; }
    if (action === "investigate") { upd({ review: { ...e.review, status: "investigating", by: who, at: now, remarks: note } }, { ts: now, actor: who, action: "Investigation requested", note }); audit("hold", e.id, "Investigation requested"); toast("info", "Investigation opened"); return true; }
    if (action === "countersign") {
      if (e.review.status !== "reviewed" || e.review.countersigned) { toast("fail", "Nothing to countersign"); return false; }
      upd({ review: { ...e.review, countersigned: true } }, { ts: now, actor: who, action: "Countersigned" }); return true;
    }
    return false;
  },
  releaseLog: (id, note) => {
    const s = get(); const ms = useStore.getState(); const e = s.logs.find((l) => l.id === id); if (!e) return false;
    if (!can("release")) { toast("fail", "Only an authorised supervisor can release equipment"); return false; }
    if (equipmentStatus(e, s.logs) !== "release_pending") { toast("fail", "Release needs a passing linked re-sample"); return false; }
    if (note.trim().length < 3) { toast("fail", "Record the release decision"); return false; }
    const who = currentUserId(ms.role); const now = Date.now();
    set({ logs: s.logs.map((l) => (l.id === id ? { ...l, release: { by: who, at: now, note }, history: [...l.history, { ts: now, actor: who, action: "Authorised release recorded", note }] } : l)) });
    releaseHoldFor(e, who, `Authorised release: ${note}`);
    audit("release", e.id, `Authorised release of ${e.vehicleId}`); toast("pass", `${e.vehicleId} released by authorised decision`); return true;
  },

  /* ----- routine QC ----- */
  completeTask: (i) => {
    const s = get(); const ms = useStore.getState();
    if (!(can("sample") || can("verify"))) { toast("fail", "Your role cannot record routine checks"); return null; }
    const item = QC_ITEMS.find((x) => x.id === i.itemId); const rule = item?.rules.find((x) => x.code === i.ruleCode); if (!item || !rule) return null;
    const tasks = buildTasks(ms.vehicles, ms.locations, s, Date.now()); const t = tasks.find((x) => x.key === i.key);
    if (!t) { toast("fail", "Task not found for this asset"); return null; }
    const late = t.due !== null && startOfDay(i.completedAt) > t.due;
    if (late && (i.varianceReason ?? "").trim().length < 5) { toast("fail", "Completed after the official due date: record the variance reason for the Location Manager"); return null; }
    const n = s.qcRecs.length + 1; const id = `QC-${ymd(i.completedAt)}-${String(n).padStart(4, "0")}`;
    const ve = t.due !== null ? variationEnd(rule, t.due) : null;
    const rec: QcRec = {
      id, ref: id, key: i.key, assetId: i.assetId, itemId: i.itemId, ruleCode: i.ruleCode, completedAt: i.completedAt, dueAt: t.due, employeeId: i.employeeId, completion: i.completion,
      remarks: i.remarks, adjustments: i.adjustments, evidence: i.evidence, sign: { at: Date.now(), method: "Demo PIN + drawn signature" }, sourceRev: `JIG 1 Issue 13, ${item.ref}`,
      variance: late ? { ref: `VAR-${ymd(i.completedAt)}-${String(s.qcRecs.filter((r) => r.variance).length + 1).padStart(3, "0")}`, reason: i.varianceReason!, withinWindow: ve !== null && startOfDay(i.completedAt) <= ve, status: "awaiting" } : undefined,
    };
    set({ qcRecs: [rec, ...s.qcRecs] });
    audit("submission", id, `Routine QC: ${item.name} (${rule.label}) on ${i.assetId}${late ? " [late: variance raised]" : ""}`);
    return rec;
  },
  annotateVariance: (recId, note) => {
    const s = get(); const ms = useStore.getState();
    if (ms.role !== "manager") { toast("fail", "JIG A18 requires the Location Manager to annotate a late check"); return false; }
    if (note.trim().length < 5) { toast("fail", "Enter the annotation"); return false; }
    const who = currentUserId(ms.role);
    set({ qcRecs: s.qcRecs.map((r) => (r.id === recId && r.variance ? { ...r, variance: { ...r.variance, status: "annotated", annotation: note, by: who, at: Date.now() } } : r)) });
    audit("approval", recId, "Variance annotated by Location Manager"); toast("pass", "Variance annotated"); return true;
  },
  reviewQc: (recId) => {
    const s = get(); const ms = useStore.getState();
    if (!can("verify")) { toast("fail", "Only a supervisor can review"); return false; }
    set({ qcRecs: s.qcRecs.map((r) => (r.id === recId && !r.review ? { ...r, review: { by: currentUserId(ms.role), at: Date.now(), countersigned: true } } : r)) });
    audit("approval", recId, "Routine QC record reviewed"); toast("pass", "Reviewed and countersigned"); return true;
  },

  /* ----- calibration register (append-only history) ----- */
  addInstrument: (i) => {
    if (!(can("admin") || can("verify"))) { toast("fail", "Only a supervisor or administrator can register instruments"); return null; }
    const s = get(); const t = instType(i.typeId);
    const n = s.instruments.filter((x) => x.typeId === i.typeId && x.locationId === i.locationId).length + 1;
    const inst: Instrument = { ...i, id: `${t.prefix}-${i.locationId.slice(-2)}-${String(n).padStart(3, "0")}`, flag: "ok", records: [], createdAt: Date.now() };
    set({ instruments: [inst, ...s.instruments] }); audit("config", inst.id, `Instrument registered: ${t.name}`); return inst;
  },
  addCalibration: (instId, r) => {
    if (!(can("admin") || can("verify"))) { toast("fail", "Only a supervisor or administrator can record a calibration"); return null; }
    const s = get(); const inst = s.instruments.find((x) => x.id === instId); if (!inst) return null; const t = instType(inst.typeId);
    let nextDue: number | null = null;
    if (t.months) nextDue = startOfDay(addMonths(r.ts, t.months));
    else if (r.manufMonths) {
      if (t.maxMonths && r.manufMonths > t.maxMonths) { toast("fail", `Frequency cannot exceed ${t.maxMonths / 12} years for ${t.name}`); return null; }
      nextDue = startOfDay(addMonths(r.ts, r.manufMonths));
    } else { toast("fail", "Enter the manufacturer-recommended interval (months)"); return null; }
    if (!r.signedBy) { toast("fail", "Responsible individual's signature is required"); return null; }
    const rec: CalRec = { ...r, id: `CAL-${instId}-${inst.records.length + 1}`, signedAt: Date.now(), nextDue, sourceRev: "JIG 1 Issue 13, Appendix A17" };
    set({ instruments: s.instruments.map((x) => (x.id === instId ? { ...x, records: [rec, ...x.records], manufMonths: r.manufMonths ?? x.manufMonths } : x)) });
    audit("config", instId, `${r.kind === "verification" ? "Verification" : "Calibration"} recorded; next due ${fmtDate(nextDue!)}`); return rec;
  },
  setInstrumentFlag: (id, flag) => { if (!(can("admin") || can("verify"))) return; set((s) => ({ instruments: s.instruments.map((x) => (x.id === id ? { ...x, flag } : x)) })); audit("config", id, `Instrument status set to ${flag}`); },

  /* ----- admin: applicability + source configuration ----- */
  toggleCap: (vid, cap) => { if (!can("admin")) { toast("fail", "Only an administrator can change applicability"); return; } set((s) => { const cur = s.caps[vid] ?? []; return { caps: { ...s.caps, [vid]: cur.includes(cap) ? cur.filter((c) => c !== cap) : [...cur, cap] } }; }); audit("config", vid, `Applicability: ${cap} toggled`); },
  toggleLocItem: (loc, item) => { if (!can("admin")) return; const k = `${loc}:${item}`; set((s) => ({ locOff: s.locOff.includes(k) ? s.locOff.filter((x) => x !== k) : [...s.locOff, k] })); audit("config", loc, `Location task ${item} toggled`); },
  confirmItem: (item, on) => { if (!can("admin")) { toast("fail", "Only an administrator can record QC confirmation"); return; } set((s) => ({ confirmed: on ? [...new Set([...s.confirmed, item])] : s.confirmed.filter((x) => x !== item) })); audit("config", item, `QC confirmation ${on ? "recorded" : "withdrawn"} for source ambiguity`); },
  setManuf: (item, months) => { if (!can("admin")) return; set((s) => ({ manufMonths: { ...s.manufMonths, [item]: months } })); audit("config", item, `Manufacturer interval set to ${months} months`); },
  setSettings: (p) => { if (!can("admin")) { toast("fail", "Only an administrator can change settling enforcement"); return; } set((s) => ({ settings: { ...s.settings, ...p } })); audit("config", "settling", JSON.stringify(p)); },
}));

/** Demo-only: shifts the recorded settling start back so the minimum period has elapsed. Labelled and audit-logged. */
export function simulateSettled(minutes: number): { startedAt: number; minutes: number; simulated: true } {
  audit("config", "settling", `DEMO: clock accelerated by ${minutes} min`);
  return { startedAt: Date.now() - minutes * 60_000 - 1000, minutes, simulated: true };
}

export function useQcBoot() {
  const ready = useStore((s) => s.ready);
  const init = useQc((s) => s.init);
  const q = useQc((s) => s.ready);
  useEffect(() => { if (ready) init(); }, [ready, init]);
  return q;
}

/* ============================================================ derived: routine tasks */
export function buildTasks(vehicles: Vehicle[], locations: { id: string }[], s: Pick<QcState, "caps" | "locOff" | "confirmed" | "manufMonths" | "qcRecs">, now: number): QcTask[] {
  const out: QcTask[] = [];
  const recBy = new Map<string, QcRec[]>();
  s.qcRecs.forEach((r) => { const a = recBy.get(r.key) ?? []; a.push(r); recBy.set(r.key, a); });
  const push = (assetId: string, kind: QcTask["assetKind"], locationId: string, item: QcItem, rule: Rule) => {
    const key = `${assetId}|${ruleId(item, rule)}`;
    const recs = recBy.get(key); const lastRec = recs ? recs.reduce((a, b) => (b.completedAt > a.completedAt ? b : a)) : undefined;
    const manuf = s.manufMonths[item.id] ?? 12;
    const active = !item.confirm || s.confirmed.includes(item.id);
    const last = lastRec ? lastRec.completedAt : baseLast(key, rule, now, manuf);
    const comps = (recs?.length ?? 0) + 1;
    const due = nextDueTs(rule, last, comps, manuf);
    out.push({ key, assetId, assetKind: kind, locationId, item, rule, last, completions: comps, due, state: dueState(rule, due, now), varEnd: due === null ? null : variationEnd(rule, due), active, pendingVariance: !!lastRec?.variance && lastRec.variance.status === "awaiting", lastRec });
  };
  for (const item of QC_ITEMS) {
    if (item.scope === "location") {
      for (const l of locations) { if (s.locOff.includes(`${l.id}:${item.id}`)) continue; item.rules.forEach((r) => push(l.id, "location", l.id, item, r)); }
      continue;
    }
    for (const v of vehicles) {
      const caps = s.caps[v.id] ?? [];
      if (!item.needs.every((n) => caps.includes(n))) continue;
      for (const r of item.rules) {
        if (r.needs && !r.needs.every((n) => caps.includes(n))) continue;
        if (r.unless && r.unless.some((n) => caps.includes(n))) continue;
        // dP gauge variants are mutually exclusive on Avgas-with-lead
        if (item.name.includes("(all other)") && caps.includes("avgas_lead")) continue;
        push(v.id, v.type, v.locationId, item, r);
      }
    }
  }
  return out;
}

export function useQcTasks(now: number) {
  const vehicles = useStore((s) => s.vehicles);
  const locations = useStore((s) => s.locations);
  const caps = useQc((s) => s.caps); const locOff = useQc((s) => s.locOff); const confirmed = useQc((s) => s.confirmed);
  const manufMonths = useQc((s) => s.manufMonths); const qcRecs = useQc((s) => s.qcRecs); const ready = useQc((s) => s.ready);
  return useMemo(() => (ready ? buildTasks(vehicles, locations, { caps, locOff, confirmed, manufMonths, qcRecs }, now) : []), [vehicles, locations, caps, locOff, confirmed, manufMonths, qcRecs, ready, now]);
}

/* ============================================================ derived: calibration status */
export type CalState = "current" | "soon" | "overdue" | "verification" | "unavailable" | "awaiting_cert" | "unset";
export function calStatus(i: Instrument, now: number): { state: CalState; next: number | null; last?: CalRec } {
  const last = i.records[0];
  if (i.flag === "unavailable") return { state: "unavailable", next: last?.nextDue ?? null, last };
  if (i.flag === "verification") return { state: "verification", next: last?.nextDue ?? null, last };
  if (!last || last.nextDue === null) return { state: "unset", next: null, last };
  const d = (last.nextDue - startOfDay(now)) / DAY;
  if (d < 0) return { state: "overdue", next: last.nextDue, last };
  if (last.provider === "third-party" && !last.certificate) return { state: "awaiting_cert", next: last.nextDue, last };
  return { state: d <= 30 ? "soon" : "current", next: last.nextDue, last };
}
export { groupsAvailable };
