"use client";

import { useEffect, useState } from "react";
import { Check, Music, Shield, Sparkles } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Flame } from "@/components/Flame";
import { useToast } from "@/components/Toasts";
import { api, type ShopData } from "@/lib/api";

export default function ShopPage() {
  const [shop, setShop] = useState<ShopData | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const toast = useToast();

  useEffect(() => {
    api<ShopData>("/api/shop").then(setShop).catch((e) => toast("error", e.message));
  }, [toast]);

  async function act(path: string, itemKey: string, success: string) {
    setBusy(itemKey);
    try {
      setShop(await api<ShopData>(path, { body: { itemKey } }));
      toast("info", success);
    } catch (err) {
      toast("error", (err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <AppShell
      title="Forge Shop"
      actions={
        shop && (
          <span className="flex items-center gap-1.5 rounded-lg border border-slag bg-forge px-3 py-1.5 text-sm font-bold text-gold">
            <Sparkles className="h-4 w-4" /> {shop.sparksBalance}
          </span>
        )
      }
    >
      <p className="text-sm text-zinc-400">Earn Sparks by completing habits, tasks, quests and achievements. Spend them here.</p>
      {!shop ? (
        <div className="skeleton h-48" />
      ) : (
        <ul className="stagger grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {shop.items.map((item) => {
            const affordable = shop.sparksBalance >= item.price;
            return (
              <li key={item.key} className={`card lift flex flex-col gap-3 p-4 ${item.equipped ? "border-ember" : ""}`}>
                <div className="flex items-center gap-3">
                  <div className="flex h-14 w-14 items-center justify-center rounded-lg bg-obsidian">
                    {item.category === "flame_skin" && item.colors ? (
                      <Flame stage="blaze" colors={item.colors} size={52} />
                    ) : item.category === "shield" ? (
                      <Shield className="h-7 w-7 text-inferno" />
                    ) : (
                      <Music className="h-7 w-7 text-violet-300" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="font-semibold">{item.name}</p>
                    <p className="text-xs text-zinc-500">{item.description}</p>
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1 text-sm font-bold text-gold">
                    <Sparkles className="h-4 w-4" /> {item.price === 0 ? "Free" : item.price}
                  </span>
                  {item.category === "shield" ? (
                    <span className="flex items-center gap-2">
                      <span className="text-xs text-zinc-500">Holding {shop.streakShields}</span>
                      <button className="btn btn-primary px-3 py-1.5 text-xs" disabled={!affordable || busy === item.key} onClick={() => act("/api/shop/purchase", item.key, "Shield forged")}>
                        Buy
                      </button>
                    </span>
                  ) : item.equipped ? (
                    <span className="flex items-center gap-1 text-xs font-semibold text-ember">
                      <Check className="h-4 w-4" /> Equipped
                    </span>
                  ) : item.owned ? (
                    item.category === "flame_skin" ? (
                      <button className="btn btn-ghost px-3 py-1.5 text-xs" disabled={busy === item.key} onClick={() => act("/api/shop/equip", item.key, `${item.name} equipped`)}>
                        Equip
                      </button>
                    ) : (
                      <span className="text-xs text-zinc-400">Owned</span>
                    )
                  ) : (
                    <button className="btn btn-primary px-3 py-1.5 text-xs" disabled={!affordable || busy === item.key} onClick={() => act("/api/shop/purchase", item.key, `${item.name} unlocked`)}>
                      Buy
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </AppShell>
  );
}
