"use client";

import { AppShell } from "@/components/AppShell";
import { GoalPlanner } from "@/components/goal/GoalPlanner";

/** Goal planner: the year's major goals, a plan for every day, a target for every month, a vision and the journey. */
export default function GoalPage() {
  return (
    <AppShell>
      <GoalPlanner />
    </AppShell>
  );
}
