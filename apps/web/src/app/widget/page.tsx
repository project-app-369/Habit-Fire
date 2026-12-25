import type { Metadata } from "next";
import { WidgetView } from "@/components/WidgetView";

export const metadata: Metadata = { title: "Widget" };

export default function WidgetPage() {
  return <WidgetView />;
}
