"use client";

import { useParams } from "next/navigation";
import { HabitDetail } from "@/components/habits/HabitDetail";

export default function HabitDetailPage() {
  const { id } = useParams<{ id: string }>();
  return <HabitDetail id={id} />;
}
