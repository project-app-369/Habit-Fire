"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Sync moved into Account; keep old links working. */
export default function SyncSettingsRedirect() {
  const router = useRouter();
  useEffect(() => router.replace("/settings/account"), [router]);
  return null;
}
