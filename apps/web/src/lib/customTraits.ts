"use client";

import { useEffect, useState } from "react";
import { getTrait, type TraitKey } from "@habit-fire/core";
import { api, type CustomTrait } from "@/lib/api";

/** Fired after a custom trait type is added, edited or deleted, so every picker and chip reloads. */
export const CUSTOM_TRAITS_EVENT = "hf:custom-traits";

let cache: CustomTrait[] | null = null;
let inflight: Promise<CustomTrait[]> | null = null;

function load(force = false): Promise<CustomTrait[]> {
  if (!force && cache) return Promise.resolve(cache);
  if (!force && inflight) return inflight;
  inflight = api<{ customTraits: CustomTrait[] }>("/api/custom-traits")
    .then((r) => (cache = r.customTraits))
    .finally(() => (inflight = null));
  return inflight;
}

export function refreshCustomTraits() {
  void load(true).then(() => window.dispatchEvent(new Event(CUSTOM_TRAITS_EVENT)));
}

/** The user's own trait types, shared by every picker and chip on the page. */
export function useCustomTraits(): CustomTrait[] {
  const [list, setList] = useState<CustomTrait[]>(cache ?? []);
  useEffect(() => {
    let alive = true;
    const sync = () => alive && cache && setList(cache);
    load().then(sync).catch(() => {});
    window.addEventListener(CUSTOM_TRAITS_EVENT, sync);
    return () => {
      alive = false;
      window.removeEventListener(CUSTOM_TRAITS_EVENT, sync);
    };
  }, []);
  return list;
}

/**
 * The base traits an item trains: the ones picked directly plus the base of each custom type,
 * de-duplicated, at most three (the API limit).
 */
export function resolveTraits(direct: readonly string[], customIds: readonly string[], all: readonly CustomTrait[]): TraitKey[] {
  const bases = customIds.map((id) => all.find((c) => c.id === id)?.baseTrait).filter((k): k is string => Boolean(k));
  return Array.from(new Set([...direct, ...bases])).filter((k): k is TraitKey => Boolean(getTrait(k))).slice(0, 3);
}
