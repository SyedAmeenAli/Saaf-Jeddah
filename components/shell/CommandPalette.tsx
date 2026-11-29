"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Search, Truck, MapPin, FileBarChart, CornerDownLeft, Compass, X } from "lucide-react";
import { useStore } from "@/lib/store";
import { useT } from "@/lib/hooks";
import { ROLE_NAV } from "./nav";
import { REPORTS } from "@/lib/reports";
import { cn, fuzzy } from "@/lib/utils";
import { Portal } from "@/components/ui/Glass";

interface Item { id: string; label: string; sub: string; href: string; kind: "page" | "vehicle" | "location" | "report" }

export function CommandPalette() {
  const open = useStore((s) => s.paletteOpen);
  const setOpen = useStore((s) => s.setPalette);
  const vehicles = useStore((s) => s.vehicles);
  const locations = useStore((s) => s.locations);
  const role = useStore((s) => s.role);
  const t = useT();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [idx, setIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen(!useStore.getState().paletteOpen); }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [setOpen]);
  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) { setPrevOpen(open); if (open) { setQ(""); setIdx(0); } }
  useEffect(() => {
    if (!open) return;
    const id = setTimeout(() => inputRef.current?.focus(), 30);
    return () => clearTimeout(id);
  }, [open]);

  const all = useMemo<Item[]>(() => [
    ...ROLE_NAV[role].map((n): Item => ({ id: n.href, label: t(n.label), sub: "Page", href: n.href, kind: "page" })),
    ...locations.map((l): Item => ({ id: l.id, label: l.name, sub: "Location", href: `/locations?open=${l.id}`, kind: "location" })),
    ...vehicles.map((v): Item => ({ id: v.id, label: v.id, sub: `${v.type === "refueller" ? "Refueller" : "Hydrant dispenser"} · ${v.locationId}`, href: `/fleet?open=${v.id}`, kind: "vehicle" })),
    ...REPORTS.map((r): Item => ({ id: r.id, label: r.title, sub: "Report", href: `/reports?open=${r.id}`, kind: "report" })),
  ], [vehicles, locations, role, t]);

  const [kind, setKind] = useState<Item["kind"] | "all">("all");
  const KINDS: [Item["kind"] | "all", string][] = [["all", "All"], ["page", "Pages"], ["vehicle", "Fleet"], ["location", "Locations"], ["report", "Reports"]];
  const ORDER: Item["kind"][] = ["page", "vehicle", "location", "report"];
  const GROUP: Record<Item["kind"], string> = { page: "Pages", vehicle: "Fleet", location: "Locations", report: "Reports" };
  const results = useMemo(() => {
    const pool = all.filter((i) => kind === "all" || i.kind === kind);
    const ranked = q.trim() ? pool.map((i) => ({ i, s: fuzzy(q, `${i.label} ${i.sub}`) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).map((x) => x.i) : pool;
    const per = kind === "all" ? (q.trim() ? 5 : 4) : 12;
    return ORDER.flatMap((k) => ranked.filter((i) => i.kind === k).slice(0, per));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all, q, kind]);

  const go = (it: Item) => { setOpen(false); router.push(it.href); };
  const icon = { page: Compass, vehicle: Truck, location: MapPin, report: FileBarChart };
  const hl = (text: string) => {
    const k = q.trim(); if (!k) return text; const i = text.toLowerCase().indexOf(k.toLowerCase()); if (i < 0) return text;
    return <>{text.slice(0, i)}<mark className="rounded bg-[#f9e4a8] px-0.5 text-fg">{text.slice(i, i + k.length)}</mark>{text.slice(i + k.length)}</>;
  };

  return (
    <Portal>
      <AnimatePresence>
        {open && (
          <div className="fixed inset-0 z-[90] flex items-start justify-center p-3 pt-[10vh] md:p-4 md:pt-[12vh]">
            <motion.div className="absolute inset-0 bg-[rgba(38,22,56,0.38)]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} />
            <motion.div
              role="dialog" aria-modal="true" aria-label="Search"
              initial={{ opacity: 0, y: -10, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, scale: 0.98 }} transition={{ type: "spring", stiffness: 420, damping: 36 }}
              className="relative w-full max-w-2xl overflow-hidden rounded-2xl border border-hair bg-white shadow-[0_24px_60px_rgba(38,22,56,0.22)]"
            >
              <div className="p-3 pb-2">
                <div className="flex h-12 items-center gap-3 rounded-xl bg-[var(--surface-secondary)] px-4">
                  <Search size={18} className="shrink-0 text-teal" />
                  <input
                    ref={inputRef} value={q} onChange={(e) => { setQ(e.target.value); setIdx(0); }}
                    onKeyDown={(e) => {
                      if (e.key === "ArrowDown") { e.preventDefault(); setIdx((i) => Math.min(i + 1, results.length - 1)); }
                      if (e.key === "ArrowUp") { e.preventDefault(); setIdx((i) => Math.max(i - 1, 0)); }
                      if (e.key === "Enter" && results[idx]) go(results[idx]);
                      if (e.key === "Escape") setOpen(false);
                    }}
                    placeholder={t("Search vehicles, locations, pages and reports")}
                    aria-label={t("Search")}
                    className="bare-input h-full min-w-0 flex-1 bg-transparent text-[15px] placeholder:text-faint focus:outline-none"
                    style={{ boxShadow: "none" }}
                  />
                  {q && <button type="button" onClick={() => { setQ(""); inputRef.current?.focus(); }} aria-label={t("Clear")} className="flex size-7 items-center justify-center rounded-full text-muted hover:bg-white"><X size={15} /></button>}
                  <kbd className="hidden rounded border border-hair-strong bg-white px-1.5 py-0.5 text-[11px] text-muted sm:block">Esc</kbd>
                </div>
                <div className="mt-2.5 flex gap-1.5 overflow-x-auto pb-0.5" role="group" aria-label={t("Filter")}>
                  {KINDS.map(([k, l]) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => { setKind(k); setIdx(0); }} className={cn("h-8 shrink-0 rounded-full border px-3 text-xs font-semibold", kind === k ? "border-teal bg-[var(--brand-purple-light)] text-teal" : "border-hair bg-white text-muted hover:text-fg")}>{t(l)}</button>)}
                </div>
              </div>
              <ul className="max-h-[52dvh] overflow-y-auto border-t border-hair px-2 py-1.5" role="listbox">
                {results.length === 0 && <li className="px-4 py-10 text-center"><p className="text-sm font-semibold">{t("No results")}</p><p className="mt-1 text-xs text-muted">{t("Try a vehicle number such as REF-014, a location, or a report name.")}</p></li>}
                {results.map((it, n) => {
                  const I = icon[it.kind]; const first = n === 0 || results[n - 1].kind !== it.kind;
                  return (
                    <li key={it.kind + it.id} role="option" aria-selected={n === idx}>
                      {first && <p className="px-3 pb-1 pt-2.5 text-[11px] font-semibold text-muted">{t(GROUP[it.kind])}</p>}
                      <button onMouseEnter={() => setIdx(n)} onClick={() => go(it)}
                        className={cn("flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-start", n === idx ? "bg-[var(--brand-purple-light)]" : "hover:bg-[var(--surface-secondary)]")}>
                        <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", n === idx ? "bg-white text-teal" : "bg-[var(--surface-secondary)] text-teal")}><I size={17} strokeWidth={1.6} /></span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">{hl(it.label)}</span>
                          <span className="block truncate text-xs text-muted">{t(it.sub)}</span>
                        </span>
                        {n === idx && <CornerDownLeft size={15} className="shrink-0 text-teal" />}
                      </button>
                    </li>
                  );
                })}
              </ul>
              <div className="hidden items-center gap-4 border-t border-hair bg-[var(--surface-secondary)] px-4 py-2 text-[11px] text-muted sm:flex">
                <span><kbd className="rounded border border-hair-strong bg-white px-1">↑</kbd> <kbd className="rounded border border-hair-strong bg-white px-1">↓</kbd> {t("to move")}</span>
                <span><kbd className="rounded border border-hair-strong bg-white px-1">↵</kbd> {t("to open")}</span>
                <span className="ms-auto">⌘K</span>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </Portal>
  );
}
