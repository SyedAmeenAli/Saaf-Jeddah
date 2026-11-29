"use client";
import { useState } from "react";
import { ChevronDown, ExternalLink, MapPin, Check } from "lucide-react";
import { useStore } from "@/lib/store";
import { useT } from "@/lib/hooks";
import { cn } from "@/lib/utils";
import { Modal } from "@/components/ui/Glass";

/** Google Maps embed of the Jeddah operating area. The three demo locations sit inside the King Abdulaziz International Airport area; exact APSCO site pins are to be confirmed. */
const QUERY = "King Abdulaziz International Airport, Jeddah";
export const mapSrc = (zoom = 13) => `https://maps.google.com/maps?q=${encodeURIComponent(QUERY)}&z=${zoom}&hl=en&output=embed`;
export const mapLink = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(QUERY)}`;

export function LocationMap({ className, zoom = 13 }: { className?: string; zoom?: number }) {
  const t = useT(); const [loaded, setLoaded] = useState(false);
  return (
    <div className={cn("relative overflow-hidden rounded-2xl border border-hair bg-[var(--surface-secondary)]", className)}>
      {!loaded && <div className="skeleton absolute inset-0" aria-hidden="true" />}
      <iframe title={t("Map of Jeddah")} src={mapSrc(zoom)} className="absolute inset-0 h-full w-full border-0" loading="lazy" referrerPolicy="no-referrer-when-downgrade" onLoad={() => setLoaded(true)} />
      <a href={mapLink} target="_blank" rel="noopener noreferrer" className="absolute bottom-2 end-2 inline-flex min-h-9 items-center gap-1.5 rounded-full bg-white px-3 text-xs font-semibold text-teal shadow-[0_2px_8px_rgba(38,22,56,0.18)]"><ExternalLink size={13} />{t("Open in Google Maps")}</a>
    </div>
  );
}

/** Topbar location control: a pill that opens a picker with the Jeddah map. */
export function LocationPicker() {
  const t = useT(); const [open, setOpen] = useState(false);
  const lang = useStore((s) => s.lang); const locations = useStore((s) => s.locations); const vehicles = useStore((s) => s.vehicles);
  const active = useStore((s) => s.activeLocation); const setActive = useStore((s) => s.setActiveLocation);
  const cur = locations.find((l) => l.id === active);
  const label = cur ? (lang === "ar" ? cur.nameAr : cur.name) : `${t("All")} ${t("Locations")}`;
  const opts = [{ id: "all", name: `${t("All")} ${t("Locations")}`, sub: `${vehicles.length} ${t("assets")}` }, ...locations.map((l) => ({ id: l.id, name: lang === "ar" ? l.nameAr : l.name, sub: `${vehicles.filter((v) => v.locationId === l.id).length} ${t("assets")} · ${l.zone}` }))];
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" className="hidden h-10 max-w-[15rem] items-center gap-2 rounded-xl border border-hair bg-white px-3 text-sm md:flex">
        <MapPin size={15} strokeWidth={1.6} className="shrink-0 text-teal" /><span className="sr-only">{t("Location")}</span><span className="truncate">{label}</span><ChevronDown size={14} className="shrink-0 text-faint" />
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title={t("Location")} wide>
        <div className="grid gap-4 md:grid-cols-[15rem_1fr]">
          <ul className="space-y-1.5" role="radiogroup" aria-label={t("Location")}>
            {opts.map((o) => (
              <li key={o.id}>
                <button type="button" role="radio" aria-checked={active === o.id} onClick={() => { setActive(o.id); setOpen(false); }}
                  className={cn("flex min-h-14 w-full items-center gap-3 rounded-xl border px-3 py-2 text-start transition-colors", active === o.id ? "border-teal bg-[var(--brand-purple-light)]" : "border-hair bg-white hover:bg-[var(--surface-secondary)]")}>
                  <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{o.name}</span><span className="block truncate text-xs text-muted">{o.sub}</span></span>
                  {active === o.id && <Check size={16} className="shrink-0 text-teal" />}
                </button>
              </li>
            ))}
          </ul>
          <div>
            <LocationMap className="h-64 md:h-[22rem]" />
            <p className="mt-2 text-xs text-muted">{t("Jeddah, King Abdulaziz International Airport area. The demo locations are illustrative; exact APSCO site positions are to be confirmed.")}</p>
          </div>
        </div>
      </Modal>
    </>
  );
}
