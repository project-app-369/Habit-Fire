"use client";

import { ArrowDown01, ArrowUp01 } from "lucide-react";
import { Segmented } from "@/components/ui/Segmented";
import { useFocus } from "./FocusProvider";
import { useT } from "@/lib/i18n";

/**
 * Pomodoro (counts down) or Count-up (Reverse Pomodoro: counts up from zero, the break is earned
 * from the time focused). Shown while a block has not started; the choice is kept on this device.
 */
export function CountUpSwitch({ ready }: { ready: boolean }) {
  const f = useFocus();
  const m = useT();
  if (!ready) return null;
  return (
    <div className="flex w-full max-w-xs flex-col items-center gap-1.5">
      <Segmented
        size="sm"
        className="w-full"
        ariaLabel={m.countUp.choose}
        value={f.countUp ? "up" : "down"}
        onChange={(v) => f.setCountUp(v === "up")}
        options={[
          {
            value: "down",
            title: m.countUp.down,
            label: (
              <span className="inline-flex items-center gap-1.5">
                <ArrowDown01 className="h-4 w-4" aria-hidden /> {m.countUp.down}
              </span>
            ),
          },
          {
            value: "up",
            title: m.countUp.up,
            label: (
              <span className="inline-flex items-center gap-1.5">
                <ArrowUp01 className="h-4 w-4" aria-hidden /> {m.countUp.up}
              </span>
            ),
          },
        ]}
      />
      {f.countUp && <p className="max-w-xs text-center text-xs leading-snug text-zinc-500">{m.countUp.hint}</p>}
    </div>
  );
}
