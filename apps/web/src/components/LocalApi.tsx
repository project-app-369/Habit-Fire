"use client";

import { installLocalApi } from "@/local/install";
// Loaded with the layout so the one-time install prompt event is caught before Settings opens.
import "@/components/InstallApp";

// Runs when this module loads, before any page effect calls the API.
installLocalApi();

export function LocalApi() {
  return null;
}
