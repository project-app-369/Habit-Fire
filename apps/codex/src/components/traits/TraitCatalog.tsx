"use client";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import { TRAITS, getTrait, type TraitDef } from "@habit-fire/core";
import { api } from "@/lib/api";
const order = [
  "fitness",
  "energy",
  "intellect",
  "creativity",
  "charisma",
  "resilience",
  "knowledge",
  "focus",
];
const defaults = [...TRAITS].sort(
  (a, b) => order.indexOf(a.key) - order.indexOf(b.key),
);
const Context = createContext({
  traits: defaults as TraitDef[],
  getTrait,
  add: async (_input: {
    name: string;
    color: string;
    icon: string | null;
  }): Promise<TraitDef> => {
    throw Error("Catalogue unavailable");
  },
});
export function TraitCatalogProvider({ children }: { children: ReactNode }) {
  const [traits, setTraits] = useState<TraitDef[]>(defaults);
  const pathname = usePathname();
  useEffect(() => {
    let active = true;
    if (pathname.startsWith("/login")) {
      setTraits(defaults);
      return;
    }
    fetch("/api/trait-catalog", { cache: "no-store" })
      .then(async (r) => {
        if (r.ok) {
          const data = await r.json();
          if (active) setTraits(data);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [pathname]);
  return (
    <Context.Provider
      value={{
        traits,
        getTrait: (key) => traits.find((t) => t.key === key) ?? getTrait(key),
        add: async (input) => {
          const next = await api<TraitDef[]>("/api/trait-catalog", {
            body: input,
          });
          setTraits(next);
          return next.at(-1)!;
        },
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function useTraitCatalog() {
  return useContext(Context);
}
