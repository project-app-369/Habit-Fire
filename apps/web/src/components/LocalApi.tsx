"use client";

import { installLocalApi } from "@/local/install";

// Runs when this module loads, before any page effect calls the API.
installLocalApi();

export function LocalApi() {
  return null;
}
