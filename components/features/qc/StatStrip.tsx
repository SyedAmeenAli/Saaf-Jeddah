import { cn } from "@/lib/utils";

/** One compact summary strip instead of a row of oversized KPI cards. */
export function StatStrip({ items, className }: { items: { label: string; value: number | string; tone?: "fail" | "warn" | "pass" }[]; className?: string }) {
  return (
    <dl className={cn("glass mb-4 grid grid-cols-2 divide-hair sm:grid-cols-3 sm:divide-x md:flex md:divide-x", className)}>
      {items.map((i) => (
        <div key={i.label} className="min-w-0 flex-1 px-4 py-3">
          <dt className="truncate text-xs text-muted">{i.label}</dt>
          <dd className={cn("mt-0.5 font-display text-[22px] leading-7 tnum", i.tone === "fail" && "text-fail-fg", i.tone === "warn" && "text-pending-fg", i.tone === "pass" && "text-pass-fg")}>{i.value}</dd>
        </div>
      ))}
    </dl>
  );
}
