"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Sign-in and sync moved to Profile (the one place for the account). Old links land there. */
export default function SyncSettingsPage() {
  const router = useRouter();
  useEffect(() => router.replace("/profile#sync"), [router]);
  return null;
}
