import { useId } from "react";

import { cn } from "@/lib/utils";

/** Lumi's brand mark: a small moon with a point of light. */
export function LumiMark({ className }: { className?: string }) {
  const mask = useId();
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn("size-8 shrink-0", className)}>
      <mask id={mask}>
        <rect width="32" height="32" fill="black" />
        <circle cx="15" cy="17" r="8.5" fill="white" />
        <circle cx="19.5" cy="13.5" r="7" fill="black" />
      </mask>
      <rect width="32" height="32" rx="9" fill="var(--primary)" />
      <rect width="32" height="32" fill="var(--primary-foreground)" mask={`url(#${mask})`} />
      <circle cx="21.5" cy="11.5" r="2.4" fill="var(--lumi-glow)" />
    </svg>
  );
}
