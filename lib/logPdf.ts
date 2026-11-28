"use client";
/** AA-Q02 Issue 5.00 style PDF logbook (landscape, multi-page). Browser only. Arabic headings use embedded IBM Plex Sans Arabic. */
import type { CellDef } from "jspdf-autotable";
import type { LogEntry } from "./qc";
import { GROUPS, GROUP_ORDER, OCC, OCC_ORDER, SRC_AAQ02, type Res } from "./jig";
import { fmtDate, fmtDT, fmtTime } from "./utils";

export interface LogPdfOpts {
  title: string; vehicleId?: string; airport: string; from: number; to: number; empName: (id: string) => string; reviewedBy?: { id: string; name: string; at: number }[];
}

async function logoPng(): Promise<string | null> {
  try {
    const img = new Image(); img.src = "/apsco-logo-en.svg";
    await new Promise<void>((ok, bad) => { img.onload = () => ok(); img.onerror = () => bad(); });
    const w = 360, h = Math.round(360 * ((img.naturalHeight || 60) / (img.naturalWidth || 200)));
    const c = document.createElement("canvas"); c.width = w; c.height = h; c.getContext("2d")!.drawImage(img, 0, 0, w, h);
    return c.toDataURL("image/png");
  } catch { return null; }
}
async function arabicFont(): Promise<string | null> {
  try {
    const buf = await (await fetch("/fonts/IBMPlexSansArabic-Regular.ttf")).arrayBuffer();
    let bin = ""; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 0x8000) bin += String.fromCharCode(...u.subarray(i, i + 0x8000));
    return btoa(bin);
  } catch { return null; }
}

const cell = (r: Res | undefined, has: boolean) => (!has ? "" : r === "pass" ? "PASS" : r === "fail" ? "FAIL" : r === "na" ? "N/A" : "");

export async function buildLogPdf(entries: LogEntry[], o: LogPdfOpts): Promise<Blob> {
  const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), M = 28;
  const [logo, font] = await Promise.all([logoPng(), arabicFont()]);
  if (font) { doc.addFileToVFS("Plex-AR.ttf", font); doc.addFont("Plex-AR.ttf", "PlexAR", "normal"); }
  /** Draws shaped right-to-left Arabic. Wraps to maxW and returns the number of lines drawn. */
  const ar = (t: string, x: number, y: number, opt: { size?: number; align?: "left" | "right" | "center"; color?: number[]; maxW?: number; up?: boolean } = {}): number => {
    if (!font) return 1;
    doc.setFont("PlexAR", "normal"); doc.setFontSize(opt.size ?? 9); doc.setTextColor(...((opt.color ?? [38, 22, 56]) as [number, number, number]));
    const lines = opt.maxW ? (doc.splitTextToSize(t, opt.maxW) as string[]) : [t];
    const step = (opt.size ?? 9) + 1.5; const y0 = opt.up ? y - (lines.length - 1) * step : y;
    lines.forEach((ln, i) => doc.text(ln, x, y0 + i * step, { align: opt.align ?? "right", lang: "ar" } as never));
    doc.setFont("helvetica", "normal"); return lines.length;
  };
  const en = (t: string, x: number, y: number, size = 9, style: "normal" | "bold" = "normal", color: [number, number, number] = [38, 22, 56], align: "left" | "right" | "center" = "left") => {
    doc.setFont("helvetica", style); doc.setFontSize(size); doc.setTextColor(...color); doc.text(t, x, y, { align });
  };

  /* header */
  if (logo) doc.addImage(logo, "PNG", M, 22, 86, 86 * 0.34);
  en(SRC_AAQ02.title.replace("–", "-"), W / 2, 36, 15, "bold", [38, 22, 56], "center");
  ar(SRC_AAQ02.titleAr, W / 2, 54, { size: 13, align: "center" });
  en(`${SRC_AAQ02.doc}`, W - M, 30, 11, "bold", [38, 22, 56], "right"); en(`Issue ${SRC_AAQ02.issue}`, W - M, 43, 9, "normal", [38, 22, 56], "right"); en(SRC_AAQ02.date, W - M, 55, 9, "normal", [38, 22, 56], "right");
  doc.setFillColor(244, 67, 80); doc.rect(M, 66, (W - 2 * M) * 0.7, 2.5, "F"); doc.setFillColor(75, 27, 135); doc.rect(M + (W - 2 * M) * 0.7, 66, (W - 2 * M) * 0.3, 2.5, "F");

  /* identification */
  en("Equip No:", M, 84, 9, "bold"); en(o.vehicleId ?? "All equipment", M + 56, 84, 10, "bold", [75, 27, 135]);
  en("Airport:", M + 230, 84, 9, "bold"); en(o.airport, M + 272, 84, 10, "bold", [75, 27, 135]);
  en("Date:", W - M - 200, 84, 9, "bold"); en(`${fmtDate(o.from)}${o.from === o.to ? "" : " - " + fmtDate(o.to)}`, W - M - 172, 84, 10, "bold", [75, 27, 135]);
  ar("رقم المعدة", M + 52, 96, { size: 8, color: [116, 106, 128] }); ar("المطار", M + 268, 96, { size: 8, color: [116, 106, 128] }); ar("التاريخ", W - M - 174, 96, { size: 8, color: [116, 106, 128] });

  /* definitions */
  const def = [
    "Visual Appearance Check (VAC) or Clear and Bright Test (C/B): Field test to check for Color, Particles, Water and indication of Microbiological Growth in JET A1.",
    "Chemical Water Detector (CWD): To indicate dispersed free water in jet fuels at time and temperature of testing, at concentration lower than those normally detectable by visual examination.",
    "Note: A minimum 1-litre representative sample shall then be taken for VAC in clear, clean glass jars.   Abbreviations:  PASS = Pass (tick)   FAIL = Fail (X)   N/A = Not Applicable",
  ];
  doc.setFont("helvetica", "normal"); doc.setFontSize(7); doc.setTextColor(60, 50, 75);
  let y = 108; def.forEach((d) => { const lines = doc.splitTextToSize(d, W - 2 * M) as string[]; doc.text(lines, M, y); y += lines.length * 8.2; });
  ar("الفحص النظري لمظهر الوقود (VAC) أو اختبار الوضوح والسطوع (C/B): اختبار ميداني لفحص اللون والشوائب والماء وتحديد وجود النمو البكتيري في وقود الطائرات JET A1.", W - M, y + 2, { size: 7 });
  ar("اختبار كشف المياه الكيميائي (CWD): لتحديد وجود الماء الحر في وقود الطائرات عند وقت ودرجة حرارة الاختبار بتركيز أقل مما يمكن اكتشافه بالفحص النظري.  ملاحظة: عينة VAC لا تقل عن لتر واحد في جرة زجاجية نظيفة.", W - M, y + 12, { size: 7 });
  y += 20;

  /* table */
  const head1: CellDef[] = [{ content: "Date", rowSpan: 2 }, { content: "Code", rowSpan: 2 }];
  GROUP_ORDER.forEach((g) => head1.push({ content: GROUPS[g].sub, colSpan: 3 }));
  head1.push({ content: "Check hose end & strainer (after defuel, before circulation) - Check type DF", colSpan: 3 }, { content: "Fuel loading from Tank No.", rowSpan: 2 }, { content: "Action taken / Remarks", rowSpan: 2 }, { content: "Sign", rowSpan: 2 });
  const head2: string[] = []; GROUP_ORDER.forEach(() => head2.push("Qty. Flushed (L)", "VAC (C/B)", "CWD")); head2.push("Type", "Time", "By");

  const sorted = [...entries].sort((a, b) => a.ts - b.ts);
  const body = sorted.map((e) => {
    const row: (string | number)[] = [`${fmtDate(e.ts)}\n${fmtTime(e.ts)}`, `${e.occasion}${e.phase ? "-" + e.phase : ""}${e.resampleOf ? "\n(re-sample)" : ""}`];
    GROUP_ORDER.forEach((g) => { const r = e.groups[g]; row.push(r && r.qty !== null ? `${r.qty}` : "", cell(r?.vac, !!r), cell(r?.cwd, !!r)); });
    row.push(e.hose?.type ?? "", e.hose?.time ?? "", e.hose ? o.empName(e.hose.by).split(" ")[0] : "");
    row.push(e.fuelTank, [e.remarks, e.adr ? `ADR: ${e.adr}` : "", e.vehicleId && !o.vehicleId ? `[${e.vehicleId}]` : ""].filter(Boolean).join(" "), `${e.employeeId}\n${o.empName(e.employeeId).split(" ").slice(0, 2).join(" ")}`);
    return row;
  });
  autoTable(doc, {
    startY: y + 4, margin: { left: M, right: M, bottom: 40 }, head: [head1, head2], body: body.length ? body : [["No records in this period", ...Array(19).fill("")]],
    theme: "grid", styles: { fontSize: 6.5, cellPadding: 2.2, lineColor: [215, 205, 225], lineWidth: 0.4, textColor: [38, 22, 56], valign: "middle", halign: "center", overflow: "linebreak" },
    headStyles: { fillColor: [238, 231, 245], textColor: [53, 16, 95], fontStyle: "bold", fontSize: 6.3, minCellHeight: 26, valign: "top" },
    columnStyles: { 0: { cellWidth: 38 }, 1: { cellWidth: 26 }, 14: { cellWidth: 22 }, 15: { cellWidth: 26 }, 16: { cellWidth: 26 }, 17: { cellWidth: 40 }, 18: { halign: "left", cellWidth: 96 }, 19: { cellWidth: 46 } },
    didParseCell: (d) => { if (d.section === "body" && (d.cell.raw === "PASS" || d.cell.raw === "FAIL")) d.cell.text = []; },
    didDrawCell: (d) => {
      if (d.section === "head" && font) {
        const raw = d.cell.raw as unknown; const c = typeof raw === "object" && raw ? String((raw as { content?: string }).content ?? "") : String(raw ?? "");
        const g = GROUP_ORDER.find((k) => GROUPS[k].sub === c);
        const a = g ? GROUPS[g].subAr : c === "Date" ? "التاريخ" : c === "Sign" ? "التوقيع" : c.startsWith("Action") ? "ملاحظات / الإجراء المتخذ" : c.startsWith("Fuel loading") ? "تعبئة الوقود من الخزان رقم" : "";
        if (a) ar(a, d.cell.x + d.cell.width / 2, d.cell.y + d.cell.height - 4, { size: 6.5, align: "center", color: [53, 16, 95], maxW: d.cell.width - 4, up: true });
      }
      if (d.section !== "body") return; const { x, y: yy, width: w, height: h } = d.cell; const cx = x + w / 2, cy = yy + h / 2;
      if (d.cell.raw === "PASS") { doc.setDrawColor(24, 134, 83); doc.setLineWidth(1.3); doc.lines([[2.6, 2.8], [5.4, -6.4]], cx - 4, cy + 0.5, [1, 1], "S", false); }
      if (d.cell.raw === "FAIL") { doc.setDrawColor(201, 54, 73); doc.setLineWidth(1.3); doc.line(cx - 3.5, cy - 3.5, cx + 3.5, cy + 3.5); doc.line(cx + 3.5, cy - 3.5, cx - 3.5, cy + 3.5); }
      if (d.cell.raw === "N/A") { /* text already drawn */ }
    },
  });
  const end = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;

  /* legend + review block (keep together on one page) */
  let ly = end + 16; const need = 150;
  if (ly + need > H - 40) { doc.addPage(); ly = 40; }
  en("Checks Type:", M, ly, 8.5, "bold"); ar("نوع الفحص :", W - M, ly, { size: 8.5 }); ly += 12;
  OCC_ORDER.forEach((c) => {
    if (c === "VM") return;
    const d = OCC[c]; const txt = d.source.replace(/^[A-Z0-9 /]+ = /, "");
    doc.setFont("helvetica", "normal"); doc.setFontSize(6.8);
    const lines = doc.splitTextToSize(txt, W * 0.5) as string[];
    en(c === "VW" ? "VW / VM" : c, M, ly, 7, "bold", [75, 27, 135]);
    doc.setFont("helvetica", "normal"); doc.setFontSize(6.8); doc.setTextColor(60, 50, 75); doc.text(lines, M + 36, ly);
    const nAr = ar(d.sourceAr, W - M, ly, { size: 6.8, maxW: W * 0.4 });
    ly += Math.max(lines.length * 8, nAr * 8.3) + 3;
  });
  en("Note: During fuelling, samples are recorded upon Aviation Delivery Receipt.", M, ly + 2, 7, "normal", [60, 50, 75]); ar("ملاحظة: أثناء عملية تموين الطائرة، العينات يجب أن تسجل في إيصال التموين.", W - M, ly + 2, { size: 7 }); ly += 22;
  const rv = o.reviewedBy ?? [];
  en("Reviewed By / Name:", M, ly, 8.5, "bold"); en(rv.map((r) => r.name).join(", ") || "", M + 92, ly - 1, 8.5); doc.setDrawColor(120); doc.setLineWidth(0.4); doc.line(M + 90, ly + 2, M + 260, ly + 2);
  en("Sign:", M + 290, ly, 8.5, "bold"); doc.line(M + 318, ly + 2, M + 430, ly + 2); en(rv.length ? rv.map((r) => `${r.id} (digital)`).join(", ") : "", M + 320, ly - 1, 7.5);
  en("Date:", M + 460, ly, 8.5, "bold"); doc.line(M + 487, ly + 2, M + 600, ly + 2); en(rv.length ? fmtDate(rv[rv.length - 1].at) : "", M + 489, ly - 1, 8.5);
  ar("اسم المراجع", M + 260, ly + 12, { size: 7, color: [116, 106, 128] }); ar("التوقيع", M + 430, ly + 12, { size: 7, color: [116, 106, 128] }); ar("التاريخ", M + 600, ly + 12, { size: 7, color: [116, 106, 128] });

  /* footer */
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i); doc.setDrawColor(215, 205, 225); doc.line(M, H - 30, W - M, H - 30);
    en(`Ref: ${SRC_AAQ02.related}  ·  ${SRC_AAQ02.doc} Issue ${SRC_AAQ02.issue} ${SRC_AAQ02.date}`, M, H - 20, 6.8, "normal", [116, 106, 128]);
    en(`SAFAA digital record (illustrative demo data, generated ${fmtDT(Date.now())}). Mapped to AA-Q02; not a JIG certification.`, W / 2, H - 20, 6.8, "normal", [116, 106, 128], "center");
    en(`Page ${i} / ${n}`, W - M, H - 20, 6.8, "normal", [116, 106, 128], "right");
  }
  return doc.output("blob");
}

export function downloadBlob(b: Blob, name: string) {
  const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
