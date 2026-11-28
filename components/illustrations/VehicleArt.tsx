import { cn } from "@/lib/utils";
import { DispenserSvg } from "./Vehicles";
import type { VehicleType } from "@/lib/types";

/** Vehicle thumbnail: the supplied APSCO tanker cutaway for refuellers, the technical dispenser drawing for dispensers, on a pale technical surface. */
export function VehicleArt({ type, className, art = "h-full w-[78%]", compact = false }: { type: VehicleType; className?: string; art?: string; compact?: boolean }) {
  return (
    <div className={cn("relative flex items-center justify-center overflow-hidden bg-gradient-to-b from-white to-[#f1ebf8]", className)}>
      {type === "refueller"
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src="/assets/apsco-refueller-cutaway.png" alt="" className={cn("h-full w-full object-contain", compact ? "p-1" : "p-2")} width={700} height={215} loading="lazy" decoding="async" />
        : <DispenserSvg className={cn("relative", compact ? "h-full w-full p-1.5" : art)} />}
    </div>
  );
}
