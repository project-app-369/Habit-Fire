"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { HabitDetail } from "@/components/habits/HabitDetail";

/** Static (GitHub Pages) build: a habit is opened as /habits/view/?id=..., since a static host has no route per id. */
function View() {
  const id = useSearchParams().get("id") ?? "";
  return <HabitDetail id={id} />;
}

export default function HabitViewPage() {
  return (
    <Suspense fallback={null}>
      <View />
    </Suspense>
  );
}
