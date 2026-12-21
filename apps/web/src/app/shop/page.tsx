"use client";

import { useEffect, useState } from "react";
import { MAX_STREAK_SHIELDS, patternSvg, shopItemText } from "@habit-fire/core";
import { AudioWaveform, Check, CloudRain, Shield } from "lucide-react";
import { AppShell, ShellStat } from "@/components/AppShell";
import { CoinIcon } from "@/components/art/Coin";
import { refreshAppearance } from "@/components/Appearance";
import { useToast } from "@/components/Toasts";
import { api, type ShopData } from "@/lib/api";
import { usePeek } from "@/lib/usePeek";
import { useDataRev } from "@/lib/dataEvents";
import { useT } from "@/lib/i18n";

type Item = ShopData["items"][number];

const SECTIONS = ["pattern", "shield", "soundscape"] as const;

export default function ShopPage() {
  const [shop, setShop] = useState<ShopData | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const toast = useToast();
  const m = useT();

  const rev = useDataRev();
  usePeek<ShopData>("/api/shop", setShop);
  useEffect(() => {
    api<ShopData>("/api/shop")
      .then(setShop)
      .catch((e) => toast("error", e.message));
  }, [toast, rev]);

  async function act(path: string, item: Item, success: string) {
    setBusy(item.key);
    try {
      setShop(await api<ShopData>(path, { body: { itemKey: item.key } }));
      toast("info", success);
      if (item.category === "pattern") refreshAppearance();
    } catch (err) {
      toast("error", (err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <AppShell
      actions={
        shop && (
          <ShellStat label={m.common.coinsLabel}>
            <CoinIcon size={16} /> {shop.coins}
          </ShellStat>
        )
      }
    >
      {!shop ? (
        <div className="skeleton h-48" />
      ) : (
        SECTIONS.map((category) => {
          const items = shop.items.filter((i) => i.category === category);
          if (items.length === 0) return null;
          const section = m.shop.sections[category];
          return (
            <section key={category} className="flex flex-col gap-2">
              <h2 className="eyebrow">{section.title}</h2>
              {section.hint && <p className="-mt-1 text-xs text-zinc-500">{section.hint}</p>}
              <ul className="stagger grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {items.map((item) => (
                  <ShopCard key={item.key} item={item} coins={shop.coins} shields={shop.streakShields} busy={busy === item.key} onAct={act} />
                ))}
              </ul>
            </section>
          );
        })
      )}
    </AppShell>
  );
}

function ShopCard({
  item,
  coins,
  shields,
  busy,
  onAct,
}: {
  item: Item;
  coins: number;
  shields: number;
  busy: boolean;
  onAct: (path: string, item: Item, success: string) => void;
}) {
  const affordable = coins >= item.price;
  const m = useT();
  const text = shopItemText(m, item, MAX_STREAK_SHIELDS);
  return (
    <li className={`card lift flex flex-col gap-3 p-3 ${item.equipped ? "card-active" : ""}`}>
      <div className="flex items-center gap-3">
        <Preview item={item} />
        <div className="min-w-0">
          <p className="font-semibold">{text.name}</p>
          <p className="text-xs text-zinc-500">{text.description}</p>
        </div>
      </div>
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-sm font-semibold text-coin">
          <CoinIcon size={14} /> {item.price === 0 ? m.shop.free : item.price}
        </span>
        {item.category === "shield" ? (
          <span className="flex items-center gap-2">
            <span className="text-xs text-zinc-500">{m.shop.holding(shields)}</span>
            <button
              className="btn btn-primary px-3 py-1.5 text-xs"
              disabled={!affordable || busy || shields >= MAX_STREAK_SHIELDS}
              onClick={() => onAct("/api/shop/purchase", item, m.shop.shieldAdded)}
            >
              {m.shop.buy}
            </button>
          </span>
        ) : item.equipped ? (
          <span className="flex items-center gap-1 text-xs font-semibold text-accent">
            <Check className="h-4 w-4" /> {m.shop.inUse}
          </span>
        ) : item.owned ? (
          item.category === "pattern" ? (
            <button className="btn btn-ghost px-3 py-1.5 text-xs" disabled={busy} onClick={() => onAct("/api/shop/equip", item, m.shop.applied(text.name))}>
              {m.common.use}
            </button>
          ) : (
            <span className="text-xs text-zinc-400">{m.shop.owned}</span>
          )
        ) : (
          <button
            className="btn btn-primary px-3 py-1.5 text-xs"
            disabled={!affordable || busy}
            onClick={() => onAct("/api/shop/purchase", item, m.shop.unlocked(text.name))}
          >
            {m.shop.buy}
          </button>
        )}
      </div>
    </li>
  );
}

/** Small square preview: the pattern over the user's live trait colours, or an icon for other items. */
function Preview({ item }: { item: Item }) {
  if (item.category === "pattern") {
    const svg = patternSvg(item.key, "#ffffff");
    return (
      <span
        className="h-16 w-16 shrink-0 rounded-xl border border-line"
        style={{
          backgroundImage: `${svg ? `url("data:image/svg+xml,${encodeURIComponent(svg.replace(/opacity="\.\d+"/g, 'opacity=".35"'))}"), ` : ""}linear-gradient(135deg, color-mix(in srgb, var(--trait-a) 45%, var(--bg)), color-mix(in srgb, var(--trait-b) 35%, var(--bg)))`,
          backgroundSize: svg ? "48px auto, cover" : "cover",
        }}
        aria-hidden
      />
    );
  }
  const Icon = item.category === "shield" ? Shield : item.key === "soft_rain" ? CloudRain : AudioWaveform;
  return (
    <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border border-line bg-base">
      <Icon className={`h-7 w-7 ${item.category === "shield" ? "text-info" : "text-accent"}`} strokeWidth={1.5} />
    </span>
  );
}
