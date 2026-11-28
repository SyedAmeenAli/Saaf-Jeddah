"use client";
import { PageHeader } from "@/components/ui/Glass";
import { LogWizard } from "@/components/features/qc/LogWizard";
import { useQcBoot } from "@/lib/qc";
import { useT } from "@/lib/hooks";

export default function NewLogEntryPage() {
  const ready = useQcBoot(); const t = useT();
  return (
    <>
      <PageHeader visible eyebrow="AA-Q02 · ISSUE 5.00" title={t("New sampling log entry")} sub="Guided digital version of the Refuelling Vehicle Fuel Sampling Log Sheet." />
      {ready ? <LogWizard /> : <div className="skeleton h-64" />}
    </>
  );
}
