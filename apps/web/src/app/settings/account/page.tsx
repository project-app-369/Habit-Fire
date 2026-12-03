"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** This section moved to the Profile page (header avatar); old links land there. */
export default function MovedToProfile() {
  const router = useRouter();
  useEffect(() => router.replace("/profile#account"), [router]);
  return null;
}
