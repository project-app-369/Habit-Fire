# HabitFire asset bundle

Original pixel-art SVGs for the dark-forge theme, on one shared palette (the same colours as the web theme). Open `preview.html` in a browser to see everything.

| Folder | What | Size |
| --- | --- | --- |
| `svg/characters` | 4 heroes, one per attribute (Forgewright = craft, Ironheart = vitality, Ember Ranger = focus, Ash Sage = mind) and the Cinder flame companion in every shop flame skin | 16×16 |
| `svg/bosses` | The 4 weekly bosses from `WEEKLY_BOSSES` in `@habit-fire/core` | 32×32 |
| `svg/elements` | Flame stages, shop flame skins, attribute icons, items (spark, shield, XP, scroll, trophy, boss mark), soundscape icons | 16×16 |
| `svg/maps` | Ember Vale, Ashen Wastes, Wyrm's Caldera, built from 8×8 tiles with path stops (`meta.nodes`) for a journey screen | 192×112 |

## Using them

`index.ts` exports every asset with its SVG markup inlined, so web and Expo share one source:

```ts
import { getAsset, bossAsset, cinderAsset, toDataUri } from "../../assets"; // adjust the relative path
import { bossFromQuestTitle } from "@habit-fire/core";

// Web
const boss = bossAsset(bossFromQuestTitle(quest.title)?.key ?? "");
<img src={toDataUri(boss.svg)} width={boss.width * 4} height={boss.height * 4} style={{ imageRendering: "pixelated" }} />

// Expo (needs react-native-svg)
<SvgXml xml={cinderAsset(profile.flameSkin.key)!.svg} width={64} height={64} />
```

Scale by whole numbers (2×, 3×, 4×) and keep `image-rendering: pixelated` so edges stay crisp. `manifest.json` lists the same data without the markup, for tooling.

## Editing

All art lives as text grids in `scripts/build.mjs` (one character per pixel, see `PALETTE`). Change a grid, then run:

```sh
pnpm assets:build
```

This rebuilds `@habit-fire/core` (for skin colours and boss names), then rewrites `svg/`, `manifest.json`, `index.ts` and `preview.html`. The build fails if a weekly boss has no art; a new shop flame skin automatically gets a recoloured Cinder and flame icon.
