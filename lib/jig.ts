/**
 * Source-based configuration for the three SAFAA quality modules.
 * Everything here is transcribed from the two supplied controlled documents and is a REFERENCE CONFIGURATION:
 *   - AA-Q02 Issue 5.00 (01/2024), ref AFQCOSM Issue 5.00, 01/2023: Refuelling Vehicle Fuel Sampling Log Sheet.
 *   - JIG 1 Issue 13 (September 2021), Appendix A17 (p.157), Appendix A18 (pp.158-160), tolerances (p.161).
 * It is not a claim of JIG certification. Approval status must be confirmed by APSCO Quality Control.
 */
import { DAY, startOfDay } from "./utils";

export const SRC_AAQ02 = { doc: "AA-Q02", title: "Refuelling Vehicle – Fuel Sampling Log Sheet", titleAr: "سجل عينات الوقود - معدة التموين", issue: "5.00", date: "01/2024", related: "AFQCOSM, Issue 5.00, 01/2023" } as const;
export const SRC_JIG = { doc: "JIG 1", issue: "13", date: "September 2021", a17: "Appendix A17, Table A17 (printed p.157)", a18: "Appendix A18, Table A18.1 (printed pp.158-160)", tol: "Table 18.2 (printed p.161)" } as const;
export const SRC_REV_LABEL = `${SRC_AAQ02.doc} Issue ${SRC_AAQ02.issue} (${SRC_AAQ02.date})`;

/* ------------------------------------------------------------------ AA-Q02 sampling groups */
export type GroupId = "filter_sump" | "filter_outlet" | "fueller_tank" | "trailer_tank";
export const GROUPS: Record<GroupId, { label: string; labelAr: string; sub: string; subAr: string; tank: boolean; needs: CapTag }> = {
  filter_sump: { label: "Filter sump", labelAr: "الفلتر - القاع", sub: "FILTER · Sump", subAr: "الفلتر", tank: false, needs: "filter" },
  filter_outlet: { label: "Filter outlet", labelAr: "الفلتر - المخرج", sub: "FILTER · Outlet", subAr: "الفلتر", tank: false, needs: "filter" },
  fueller_tank: { label: "Fueller tank sump", labelAr: "خزان الريفيلور - القاع", sub: "FUELLER TANK · Sump", subAr: "خزان الريفيلور", tank: true, needs: "fueller_tank" },
  trailer_tank: { label: "Trailer tank sump", labelAr: "خزان المقطورة - القاع", sub: "TRAILER TANK · Sump", subAr: "خزان المقطورة", tank: true, needs: "trailer_tank" },
};
export const GROUP_ORDER: GroupId[] = ["filter_sump", "filter_outlet", "fueller_tank", "trailer_tank"];

export type Res = "pass" | "fail" | "na" | null;

/* ------------------------------------------------------------------ equipment capability tags (applicability mapping) */
export type CapTag =
  | "filter" | "filter_vessel" | "fueller_tank" | "trailer_tank" | "fws" | "defuel" | "hydrant_coupler" | "nozzle" | "overwing" | "underwing" | "platform"
  | "interlock" | "brake_interlock" | "estop" | "deadman" | "surge" | "bonding" | "hoses" | "flex_joints" | "strainers" | "meter" | "pressure_gauges" | "dp_gauge" | "avgas_lead"
  | "transducers" | "plc" | "roof_drains" | "vents" | "product_recovery" | "high_level" | "fire" | "electrical" | "battery_switch" | "defuel_valves" | "ladders" | "spark" | "tyres"
  | "reel" | "relief" | "microfilter" | "coalescer" | "monitor" | "dirt_defence" | "ews" | "bulk_water_defence" | "air_elim" | "membrane";
export const CAP_LABEL: Record<CapTag, string> = {
  filter: "Filter system", filter_vessel: "Filter vessel", fueller_tank: "Fueller tank", trailer_tank: "Trailer tank", fws: "FWS (filter water separator)", defuel: "Used for defuelling",
  hydrant_coupler: "Hydrant pit coupler", nozzle: "Pressure fuelling nozzle", overwing: "Overwing hose", underwing: "Underwing hose", platform: "Elevating platform", interlock: "Interlock system",
  brake_interlock: "Brake interlock", estop: "Engine emergency stops", deadman: "Deadman", surge: "Pressure/surge control", bonding: "Bonding wires", hoses: "Aviation hoses", flex_joints: "Flexible joints",
  strainers: "Hose-end strainers", meter: "Bulk meter", pressure_gauges: "Critical pressure gauges", dp_gauge: "Piston dP gauge / dP limiting device", avgas_lead: "Avgas with lead",
  transducers: "Electronic pressure transducers", plc: "Programmable logic system", roof_drains: "Roof area water drains", vents: "Tank vents / manlids", product_recovery: "Product recovery tank",
  high_level: "High-level cut-off", fire: "Fire extinguishers", electrical: "Electrical equipment", battery_switch: "Battery disconnect switch", defuel_valves: "Defuel isolation valves",
  ladders: "Fuelling steps / ladders", spark: "Spark arrestor", tyres: "Tyres", reel: "Lanyard reel", relief: "Thermal/pressure relief valves", microfilter: "Microfilter",
  coalescer: "FWS coalescer", monitor: "Filter monitor", dirt_defence: "Dirt defence filter", ews: "EWS water defence", bulk_water_defence: "Bulk water defence", air_elim: "Filter air eliminators", membrane: "Membrane test point",
};
export const CAP_ORDER = Object.keys(CAP_LABEL) as CapTag[];

/** Default capability set for an asset. Editable by Admin (applicability mapping). Deterministic so demo data is stable. */
export function defaultCaps(type: "refueller" | "dispenser", index: number): CapTag[] {
  const common: CapTag[] = ["filter", "filter_vessel", "interlock", "deadman", "bonding", "hoses", "meter", "strainers", "ladders", "tyres", "fire", "electrical", "reel", "relief", "microfilter", "monitor", "dirt_defence", "air_elim", "membrane", "flex_joints", "pressure_gauges", "dp_gauge", "ews"];
  if (type === "refueller") {
    const c: CapTag[] = [...common, "fueller_tank", "estop", "brake_interlock", "surge", "nozzle", "product_recovery", "high_level", "spark", "battery_switch", "roof_drains", "vents", "bulk_water_defence"];
    if (index % 2 === 0) c.push("trailer_tank");
    c.push(index % 2 === 0 ? "underwing" : "overwing");
    if (index % 3 === 0) c.push("defuel", "defuel_valves");
    return c;
  }
  const d: CapTag[] = [...common, "fws", "coalescer", "hydrant_coupler", "nozzle", "underwing"];
  if (index % 4 === 0) d.push("platform");
  return d;
}

/* ------------------------------------------------------------------ AA-Q02 sampling occasions */
export type OccCode = "M" | "AL" | "AF" | "VW" | "VM" | "DF" | "DF1" | "HR";
export interface OccDef {
  code: OccCode; label: string; labelAr: string; short: string; shortAr: string; source: string; sourceAr: string;
  settleMin?: number; hose?: boolean; selectable?: boolean; phased?: boolean;
}
export const SETTLE_MIN_DEFAULT = 10;
export const OCC: Record<OccCode, OccDef> = {
  M: { code: "M", label: "Morning shift / first fuelling of the day", labelAr: "بداية وردية الصباح / أول تعبئة", short: "Beginning of morning shift or start of first fuelling of the day. Samples under pressure from filter sump and filter outlet. Drain tank sump and all other fuel drain points.", shortAr: "تؤخذ العينة تحت الضغط من قاع الفلتر ومخرج الفلتر، وتصريف قاع الخزان وجميع النقاط الأخرى.", source: "M = Beginning of Morning Shift or at the start of “First fuelling of the day” under pressure from filter sump and filter outlet. Drain tank sump & all other fuel drain points.", sourceAr: "بداية وردية الصباح أو عند بداية أول عملية تعبئة في اليوم، تؤخذ العينة تحت الضغط من مخرج الفلتر وقاع الفلتر، وتصريف الوقود من قاع الخزان وجميع النقاط الأخرى." },
  AL: { code: "AL", label: "After loading", labelAr: "بعد التعبئة", short: "Minimum 10 minutes settling time. Tank sump drain only.", shortAr: "10 دقائق كفترة سكون كحد أدنى. قاع الخزان فقط.", source: "AL = After Loading minimum 10 minutes settling time Tanks Sump drain only.", sourceAr: "تؤخذ العينة بعد تعبئة خزان المعدة بـ 10 دقائق كفترة سكون للوقود، تؤخذ العينة من قاع الخزان فقط.", settleMin: SETTLE_MIN_DEFAULT },
  AF: { code: "AF", label: "After fuelling", labelAr: "بعد التموين", short: "Under pressure from filter sump drain (for FWS) for dispensers. Not required for refuellers.", shortAr: "من مصرف قاع الفلتر للمعدات الموزعة. غير مطلوب للصهاريج.", source: "AF = After Fuelling, under pressure from Filter Sump drain (for FWS) for dispensers, not required for refuellers", sourceAr: "بعد عملية التموين، تؤخذ العينة من مصرف قاع الفلتر (هذا الإجراء غير مطلوب للصهاريج)." },
  VW: { code: "VW", label: "After vehicle washing", labelAr: "بعد غسيل المعدة", short: "Tank sump drains.", shortAr: "من مصارف قاع الخزان.", source: "VW / VM = After vehicle washing (VW) Tanks sump drains / after vehicle maintenance (VM) of filter or fuelling system take a fuel sample.", sourceAr: "تؤخذ العينة بعد غسيل المعدة (VW) من مصرف قاع الخزان أو بعد صيانة (VM) للفلتر أو نظام الوقود في المعدة." },
  VM: { code: "VM", label: "After filter / fuelling-system maintenance", labelAr: "بعد صيانة الفلتر / نظام الوقود", short: "After vehicle maintenance of the filter or fuelling system, take a fuel sample. Sampling point per the approved maintenance procedure.", shortAr: "بعد صيانة الفلتر أو نظام الوقود تؤخذ عينة. نقطة العينة حسب إجراء الصيانة المعتمد.", source: "VW / VM = After vehicle washing (VW) Tanks sump drains / after vehicle maintenance (VM) of filter or fuelling system take a fuel sample.", sourceAr: "تؤخذ العينة بعد صيانة (VM) للفلتر أو نظام الوقود في المعدة.", selectable: true },
  DF: { code: "DF", label: "After defuelling", labelAr: "بعد سحب الوقود", short: "After defuelling and 10 minutes fuel settling, sample from tank sump drains. If DF passes, perform DF1.", shortAr: "بعد سحب الوقود و10 دقائق سكون، تؤخذ العينة من قاع الخزان. إذا كانت مقبولة افحص DF1.", source: "DF = After defueling and fuel settling for 10 min, take fuel sample from Tank sump drains. If DF check pass, perform DF1", sourceAr: "تؤخذ العينة بعد عملية سحب الوقود بـ 10 دقائق كفترة سكون للوقود، تؤخذ العينة من قاع الخزان. إذا كانت العينة مقبولة افحص DF1.", settleMin: SETTLE_MIN_DEFAULT, hose: true },
  DF1: { code: "DF1", label: "During / after circulation", labelAr: "أثناء / بعد التدوير", short: "Two linked phases: filter sump under pressure during circulation, then tank sump after circulation and 10 minutes settling.", shortAr: "مرحلتان مرتبطتان: قاع الفلتر أثناء التدوير ثم قاع الخزان بعد التدوير و10 دقائق سكون.", source: "DF1 = Take a fuel sample during circulation, under pressure from Filter Sump drain point. After circulation & 10 min. settling take a sample from tank sump drain.", sourceAr: "أثناء عملية تدوير الوقود تؤخذ العينة تحت الضغط من قاع الفلتر، وبعد عملية التدوير تؤخذ العينة من قاع الخزان بـ 10 دقائق كفترة سكون للوقود.", settleMin: SETTLE_MIN_DEFAULT, phased: true },
  HR: { code: "HR", label: "After heavy rain", labelAr: "بعد هطول الأمطار", short: "Tank drains only. The filter sump is not included.", shortAr: "من مصارف الخزان فقط. لا يشمل قاع الفلتر.", source: "HR = After heavy rain from, tanks drains only.", sourceAr: "بعد هطول الأمطار تؤخذ العينة من مصرف قاع الخزان فقط." },
};
export const OCC_ORDER: OccCode[] = ["M", "AL", "AF", "VW", "VM", "DF", "DF1", "HR"];

export interface OccAvail { ok: boolean; reason?: string; groups: GroupId[]; settleMin?: number }
export function groupsAvailable(caps: CapTag[]): GroupId[] { return GROUP_ORDER.filter((g) => caps.includes(GROUPS[g].needs)); }

/** Which sample-point groups an occasion requires for an asset, per AA-Q02. Returns a reason when unavailable. */
export function occasionFor(code: OccCode, type: "refueller" | "dispenser", caps: CapTag[], phase?: "A" | "B"): OccAvail {
  const all = groupsAvailable(caps);
  const tanks = all.filter((g) => GROUPS[g].tank);
  const none = (reason: string): OccAvail => ({ ok: false, reason, groups: [] });
  switch (code) {
    case "M": return all.length ? { ok: true, groups: all } : none("This asset has no configured sampling points.");
    case "AL": return tanks.length ? { ok: true, groups: tanks, settleMin: OCC.AL.settleMin } : none("AL applies to tank sump drains. This asset has no tank in its configuration.");
    case "AF":
      if (type === "refueller") return none("AF is not required for refuellers according to AA-Q02.");
      return caps.includes("fws") && caps.includes("filter") ? { ok: true, groups: ["filter_sump"] } : none("AF applies to dispensers with a filter water separator (FWS). This asset is not configured with one.");
    case "VW": return tanks.length ? { ok: true, groups: tanks } : none("VW applies to tank sump drains. This asset has no tank in its configuration.");
    case "VM": return all.length ? { ok: true, groups: all } : none("This asset has no configured sampling points.");
    case "DF":
      if (!caps.includes("defuel")) return none("DF applies to vehicles used for defuelling. This asset is not configured for defuelling.");
      return tanks.length ? { ok: true, groups: tanks, settleMin: OCC.DF.settleMin } : none("DF applies to tank sump drains. This asset has no tank in its configuration.");
    case "DF1":
      if (!caps.includes("defuel")) return none("DF1 follows a passed DF check and applies to vehicles used for defuelling.");
      if (phase === "A") return all.includes("filter_sump") ? { ok: true, groups: ["filter_sump"] } : none("DF1-A needs a filter sump.");
      return tanks.length ? { ok: true, groups: tanks, settleMin: OCC.DF1.settleMin } : none("DF1-B needs a tank sump.");
    case "HR": return tanks.length ? { ok: true, groups: tanks } : none("HR applies to tank drains only. This asset has no tank in its configuration.");
  }
}

/* ------------------------------------------------------------------ frequency rules */
export type Tab = "daily" | "weekly" | "monthly" | "quarterly" | "semi" | "yearly" | "long";
export const TAB_LABEL: Record<Tab, string> = { daily: "Daily", weekly: "Weekly", monthly: "Monthly", quarterly: "3-Monthly", semi: "6-Monthly", yearly: "Yearly", long: "Long-term / Other" };
export const TAB_ORDER: Tab[] = ["daily", "weekly", "monthly", "quarterly", "semi", "yearly", "long"];

export interface Rule {
  code: string; label: string; tab: Tab; kind: "days" | "months" | "manuf" | "stepped";
  n?: number; /** days or months */ first?: number; then?: number; /** stepped: months */
  varDays: number | null; varNote?: string; note?: string; needs?: CapTag[]; unless?: CapTag[];
}
const R = {
  D: { code: "D", label: "Daily", tab: "daily", kind: "days", n: 1, varDays: 0 },
  W: { code: "W", label: "Weekly", tab: "weekly", kind: "days", n: 7, varDays: 1 },
  M: { code: "M", label: "Monthly", tab: "monthly", kind: "months", n: 1, varDays: 4 },
  Q: { code: "Q", label: "3-monthly", tab: "quarterly", kind: "months", n: 3, varDays: 7 },
  S: { code: "S", label: "6-monthly", tab: "semi", kind: "months", n: 6, varDays: 14 },
  Y: { code: "Y", label: "Yearly", tab: "yearly", kind: "months", n: 12, varDays: 14 },
  "3Y": { code: "3Y", label: "3 years", tab: "long", kind: "months", n: 36, varDays: 14 },
  "5Y": { code: "5Y", label: "5 years", tab: "long", kind: "months", n: 60, varDays: 14 },
  "10Y": { code: "10Y", label: "10 years", tab: "long", kind: "months", n: 120, varDays: 14 },
  MF: { code: "MF", label: "Per manufacturer", tab: "long", kind: "manuf", varDays: null, varNote: "Manufacturer recommendation governs" },
  MF5: { code: "MF5", label: "Per manufacturer (5 years max)", tab: "long", kind: "manuf", n: 60, varDays: null, varNote: "Manufacturer recommendation, maximum 5 years" },
  ST: { code: "ST", label: "10 years, then 5-yearly thereafter", tab: "long", kind: "stepped", first: 120, then: 60, varDays: 14 },
} satisfies Record<string, Rule>;
type RK = keyof typeof R;
const r = (k: RK, extra: Partial<Rule> = {}): Rule => ({ ...R[k], ...extra });

export interface QcItem {
  id: string; name: string; ref: string; page: 158 | 159 | 160; scope: "vehicle" | "location"; needs: CapTag[]; rules: Rule[];
  /** Source ambiguity: schedules stay inactive until APSCO QC confirms. */
  confirm?: string; link?: "calibration"; category: string;
}
const mfMax = { varDays: 0, varNote: "Not later than the manufacturer's maximum due date (JIG p.161)" } as const;
const meterProve = { varDays: 30, varNote: "Meter proving: maximum 1 month variation for 6-monthly checks (JIG p.161)" } as const;

let _n = 0;
const it = (name: string, ref: string, page: 158 | 159 | 160, category: string, needs: CapTag[], rules: Rule[], extra: Partial<QcItem> = {}): QcItem => ({ id: `A18-${String(++_n).padStart(2, "0")}`, name, ref, page, category, scope: "vehicle", needs, rules, ...extra });

export const QC_ITEMS: QcItem[] = [
  /* ---- page 158 ---- */
  it("Interlock override seals", "4.4.1", 158, "Safety systems", ["interlock"], [r("D")]),
  it("Interlock function, override switch and warning lights", "4.4.1", 158, "Safety systems", ["interlock"], [r("D"), r("W")]),
  it("Brake Interlock Deactivation System", "4.4.2", 158, "Safety systems", ["brake_interlock"], [r("Y")]),
  it("Engine Emergency Stops", "4.4.3", 158, "Safety systems", ["estop"], [r("M")]),
  it("Bonding wires", "4.5", 158, "Safety systems", ["bonding"], [r("D"), r("W")]),
  it("Deadman override seals", "4.7.4", 158, "Safety systems", ["deadman"], [r("D")]),
  it("Deadman performance", "4.7.2 / A9.6", 158, "Safety systems", ["deadman"], [r("M"), r("Y")]),
  it("Pressure/surge control test", "4.7.1", 158, "Safety systems", ["surge"], [r("Q")]),
  it("Aviation hoses and hoses integral on fuelling steps", "4.8.5 / A7", 158, "Hoses", ["hoses"], [r("D", { note: "Visual check of the hose during use (not a full daily pressure test)." }), r("M"), r("S")]),
  it("Aviation hose flush, overwing fuelling hose (2x hose contents)", "4.8.4", 158, "Hoses", ["hoses", "overwing"], [r("W")]),
  it("Aviation hose flush, underwing fuelling hose (2x hose contents)", "4.8.4", 158, "Hoses", ["hoses", "underwing"], [r("M")]),
  it("Flexible joints", "A7.5", 158, "Hoses", ["flex_joints"], [r("M"), r("S")]),
  it("Hose life change", "4.8.2", 158, "Hoses", ["hoses"], [r("10Y")]),
  it("Hose-end strainers", "4.16", 158, "Hoses", ["strainers"], [r("M")]),
  it("Bulk meters", "4.9 / 4.9.2", 158, "Metering", ["meter"], [r("D"), r("S", meterProve)]),
  it("Master meters", "4.9.1", 158, "Metering", [], [r("3Y")], { scope: "location", link: "calibration" }),
  it("Prover tank", "4.9.1", 158, "Metering", [], [r("Y"), r("5Y")], { scope: "location", confirm: "The source lists both “Yearly” and “5 Yearly” in the Other column. APSCO QC must confirm which applies before these schedules are activated." }),
  it("Critical pressure gauges", "4.10.2", 158, "Gauges", ["pressure_gauges"], [r("S")], { link: "calibration" }),
  it("Master pressure gauges", "4.10.4", 158, "Gauges", [], [r("3Y")], { scope: "location", link: "calibration" }),
  it("Piston differential pressure gauges and dP limiting device (Avgas with lead)", "4.10.1", 158, "Gauges", ["dp_gauge", "avgas_lead"], [r("D"), r("M")]),
  it("Piston differential pressure gauges and dP limiting device (all other)", "4.10.1", 158, "Gauges", ["dp_gauge"], [r("D"), r("S")]),
  it("Critical electronic pressure transducers", "4.10.3", 158, "Gauges", ["transducers"], [r("Y")]),
  it("Programmable Logic Systems", "4.10.5", 158, "Gauges", ["plc"], [r("MF")]),
  it("Elevating platform lowering", "4.11", 158, "Platform", ["platform"], [r("M")]),
  it("Elevating platform wand sensors", "4.11", 158, "Platform", ["platform"], [r("M")]),
  /* ---- page 159 ---- */
  it("Pressure fuelling nozzle wear check", "4.12", 159, "Couplings", ["nozzle"], [r("Y")]),
  it("Hydrant pit coupler wear check", "4.12", 159, "Couplings", ["hydrant_coupler"], [r("Y")]),
  it("Fueller tank low point draining", "5.2.2", 159, "Tanks", ["fueller_tank"], [r("D")]),
  it("Fueller tank (not Avgas) and fueller vents/manlids inspection", "4.14.1", 159, "Tanks", ["fueller_tank", "vents"], [r("Y")]),
  it("Fueller roof area water drains", "4.14.1", 159, "Tanks", ["roof_drains"], [r("M")]),
  it("Fuellers routinely used for defuelling: Assay test", "5.8", 159, "Tanks", ["defuel"], [r("S")]),
  it("Product recovery tanks", "5.2.4 / 4.15", 159, "Tanks", ["product_recovery"], [r("D"), r("Q")]),
  it("Fueller high level cut-off devices", "4.17", 159, "Tanks", ["high_level"], [r("Q"), r("Y", { label: "Yearly (high/high wet test)" })]),
  it("Hydrometers, thermometers and resistance temperature devices", "4.19.4", 159, "Instruments", [], [r("S")], { scope: "location", link: "calibration" }),
  it("Electronic densitometers", "4.19.5", 159, "Instruments", [], [r("S")], { scope: "location", link: "calibration" }),
  it("Fire extinguishers", "4.20", 159, "Safety systems", ["fire"], [r("M"), r("Y")]),
  it("Electrical equipment", "4.21.1", 159, "Electrical", ["electrical"], [r("Y")]),
  it("Battery disconnect switch", "4.21.2", 159, "Electrical", ["battery_switch"], [r("Y")]),
  it("Conductivity meters", "4.22", 159, "Instruments", [], [r("MF")], { scope: "location", link: "calibration" }),
  it("Torque wrench", "4.22", 159, "Instruments", [], [r("MF5")], { scope: "location", link: "calibration" }),
  it("Continuity meters", "4.22", 159, "Instruments", [], [r("MF")], { scope: "location", link: "calibration" }),
  it("Defuel vehicles: isolation valves", "4.23", 159, "Tanks", ["defuel_valves"], [r("S")]),
  it("Fuelling steps and ladders", "4.24", 159, "Access", ["ladders"], [r("D"), r("Q")]),
  it("Elevating Platform", "4.24", 159, "Platform", ["platform"], [r("ST")]),
  it("Spark arrestor", "4.27", 159, "Safety systems", ["spark"], [r("D"), r("Y")]),
  it("Tyres", "4.28", 159, "Chassis", ["tyres"], [r("W")]),
  it("Lanyards on reel (isolation check)", "3.3.2", 159, "Safety systems", ["reel"], [r("W")]),
  it("Thermal/pressure relief valves (except filter vessels)", "4.26", 159, "Safety systems", ["relief"], [r("5Y")]),
  /* ---- page 160 ---- */
  it("Filter vessel air eliminators", "A5.1", 160, "Filtration", ["air_elim"], [r("Y")]),
  it("Filter vessel thermal relief valves", "4.26 / A5.1", 160, "Filtration", ["filter_vessel"], [r("Y")]),
  it("Filter draining", "A5.2.1", 160, "Filtration", ["filter"], [r("D")]),
  it("Filter differential pressure", "A5.2.2", 160, "Filtration", ["filter"], [r("D")]),
  it("Filter dP graphs", "A5.2.2", 160, "Filtration", ["filter"], [r("W")]),
  it("Filter membrane colorimetric test", "A5.2.3", 160, "Filtration", ["membrane"], [r("M")]),
  it("Double membrane or gravimetric test", "A5.2.3", 160, "Filtration", ["membrane"], [r("S")]),
  it("Filter Platform Inspection", "A5.2.6", 160, "Filtration", ["filter_vessel"], [r("Y")]),
  it("Filter internal inspection", "A5.2.4", 160, "Filtration", ["filter_vessel"], [r("Y")]),
  it("FWS separator element test", "A5.2.4", 160, "Filtration", ["fws"], [r("Y")]),
  it("Bulk Water Defence System", "A5.2.7", 160, "Filtration", ["bulk_water_defence"], [r("Y")]),
  it("EWS Water Defence System", "A5.2.8 / A6.1.5", 160, "Filtration", ["ews"], [r("M"), r("Q")]),
  it("Microfilter element change", "A5.3.1", 160, "Element change", ["microfilter"], [r("5Y", mfMax)]),
  it("FWS coalescer element change", "A5.3.1", 160, "Element change", ["coalescer"], [r("3Y", mfMax)]),
  it("Filter Monitor element change", "A5.3.1", 160, "Element change", ["monitor"], [r("Y", mfMax)]),
  it("Dirt Defence Filter element change", "A5.3.1", 160, "Element change", ["dirt_defence"], [r("5Y", mfMax)]),
];

export const ruleId = (item: QcItem, rule: Rule) => `${item.id}:${rule.code}`;
export const findItem = (id: string) => QC_ITEMS.find((i) => i.id === id);
/** Table 18.2 */
export const VARIATION_TABLE: { period: string; variation: string }[] = [
  { period: "Daily", variation: "No variation" }, { period: "Weekly", variation: "1 day" }, { period: "Monthly", variation: "4 days" },
  { period: "Quarterly", variation: "1 week" }, { period: "Semi-annually and above", variation: "2 weeks" },
];

/* ------------------------------------------------------------------ date maths */
export function addMonths(ts: number, n: number) {
  const d = new Date(ts); const day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); d.setDate(Math.min(day, last)); return d.getTime();
}
/** Official next due date after a completion. `completions` = how many times it has been completed (stepped rule uses it). `manufMonths` for manufacturer rules. */
export function nextDueTs(rule: Rule, last: number, completions = 1, manufMonths?: number): number | null {
  if (rule.kind === "days") return startOfDay(last) + (rule.n ?? 1) * DAY;
  if (rule.kind === "months") return startOfDay(addMonths(last, rule.n ?? 1));
  if (rule.kind === "stepped") return startOfDay(addMonths(last, completions <= 1 ? rule.first ?? 120 : rule.then ?? 60));
  const m = manufMonths ? Math.min(manufMonths, rule.n ?? 9999) : undefined;
  return m ? startOfDay(addMonths(last, m)) : null;
}
export type DueState = "current" | "soon" | "due" | "overdue" | "unset";
export function dueState(rule: Rule, due: number | null, now: number): DueState {
  if (due === null) return "unset";
  const today = startOfDay(now);
  if (today > due) return "overdue";
  if (today === due) return "due";
  const lead = rule.tab === "daily" ? 0 : rule.tab === "weekly" ? 2 : rule.tab === "monthly" ? 7 : rule.tab === "quarterly" ? 14 : 30;
  return (due - today) / DAY <= lead ? "soon" : "current";
}
/** End of the example variation window (informational only: the official due date never moves). */
export const variationEnd = (rule: Rule, due: number) => (rule.varDays === null ? null : due + rule.varDays * DAY);

/* ------------------------------------------------------------------ A17 calibration catalogue */
export interface InstType { id: string; name: string; single: string; freq: string; months?: number; manuf?: boolean; maxMonths?: number; ref: string; prefix: string }
export const INSTRUMENT_TYPES: InstType[] = [
  { id: "bulk_meter", name: "Bulk meters", single: "Bulk meter", freq: "6 months", months: 6, ref: "4.9.1", prefix: "BM" },
  { id: "master_meter", name: "Master meters", single: "Master meter", freq: "3 years", months: 36, ref: "4.9.1", prefix: "MM" },
  { id: "fuelling_gauge", name: "Fuelling equipment pressure gauges", single: "Fuelling equipment pressure gauge", freq: "6 months", months: 6, ref: "4.10.2", prefix: "PG" },
  { id: "hose_gauge", name: "Hose pressure test gauges", single: "Hose pressure test gauge", freq: "6 months", months: 6, ref: "4.10.2", prefix: "HG" },
  { id: "rig_gauge", name: "Test rig gauges", single: "Test rig gauge", freq: "6 months", months: 6, ref: "4.10.2", prefix: "RG" },
  { id: "master_gauge", name: "Master gauges", single: "Master gauge", freq: "3 years", months: 36, ref: "4.10.4", prefix: "MG" },
  { id: "thermometer", name: "Thermometers", single: "Thermometer", freq: "6 months", months: 6, ref: "4.19.4", prefix: "TH" },
  { id: "hydrometer", name: "Hydrometers", single: "Hydrometer", freq: "6 months", months: 6, ref: "4.19.4", prefix: "HY" },
  { id: "densitometer", name: "Electronic densitometers", single: "Electronic densitometer", freq: "6 months", months: 6, ref: "4.19.5", prefix: "DE" },
  { id: "conductivity", name: "Conductivity meters", single: "Conductivity meter", freq: "Manufacturer recommendation", manuf: true, ref: "4.22", prefix: "CO" },
  { id: "continuity", name: "Continuity meters", single: "Continuity meter", freq: "Manufacturer recommendation", manuf: true, ref: "4.22", prefix: "CN" },
  { id: "torque", name: "Torque wrenches", single: "Torque wrench", freq: "Manufacturer recommendation (maximum 5 years)", manuf: true, maxMonths: 60, ref: "4.22", prefix: "TW" },
];
export const instType = (id: string) => INSTRUMENT_TYPES.find((t) => t.id === id)!;
