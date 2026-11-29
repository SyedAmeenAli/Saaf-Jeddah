import { cn } from "@/lib/utils";
import { Fuel } from "lucide-react";
import type { VehicleType } from "@/lib/types";

/** Vehicle thumbnail: the supplied APSCO tanker cutaway for refuellers, the technical dispenser drawing for dispensers, on a pale technical surface. */
export function VehicleArt({ type, className, art = "h-full w-[78%]", compact = false }: { type: VehicleType; className?: string; art?: string; compact?: boolean }) {
  return (
    <div className={cn("relative flex items-center justify-center overflow-hidden bg-gradient-to-b from-white to-[#f1ebf8]", className)}>
      {type === "refueller"
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src="/assets/apsco-refueller-cutaway.png" alt="" className={cn("h-full w-full object-contain", compact ? "p-1" : "p-2")} width={700} height={215} loading="lazy" decoding="async" />
        : <span className="flex h-full w-full flex-col items-center justify-center gap-0.5 text-teal" role="img" aria-label="Hydrant dispenser"><Fuel size={compact ? 20 : 34} strokeWidth={1.5} />{!compact && <span className="text-xs font-medium text-muted">Hydrant dispenser</span>}</span>}
    </div>
  );
}
