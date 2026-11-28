# HabitFire asset bundle

Original low-poly 3D models for the dark-forge theme, rendered to animated SVG on one shared palette (the same colours as the web theme). Open `preview.html` in a browser to see everything moving.

| Folder | What | Canvas |
| --- | --- | --- |
| `svg/characters` | 4 heroes, one per attribute (Forgewright = craft, Ironheart = vitality, Ember Ranger = focus, Ash Sage = mind) and the Cinder flame companion in every shop flame skin | 128×128 |
| `svg/bosses` | The 4 weekly bosses from `WEEKLY_BOSSES` in `@habit-fire/core` | 192×192 |
| `svg/elements` | Flame stages (drawn at one scale so they grow from spark to inferno), shop flame skins, attribute icons, items (spark, shield, XP, scroll, trophy, boss mark), soundscape icons | 96×96 |
| `svg/maps` | Ember Vale, Ashen Wastes, Wyrm's Caldera: isometric low-poly terrain with a road, props and floating stop markers (`meta.nodes`) for a journey screen | 480×320 |

Each SVG carries its own CSS keyframes (idle bob, weapon sway, flame flicker, wing flaps, glowing lava, falling rain, ...). They play in `<img>`, inline SVG and CSS backgrounds, and stop when the viewer has *reduce motion* turned on. `meta.animations` lists which ones a file uses.

## Using them

`index.ts` exports every asset with its SVG markup inlined, so web and Expo share one source:

```ts
import { bossAsset, cinderAsset, toDataUri } from "../../assets"; // adjust the relative path
import { bossFromQuestTitle } from "@habit-fire/core";

// Web
const boss = bossAsset(bossFromQuestTitle(quest.title)?.key ?? "");
<img src={toDataUri(boss.svg)} width={96} height={96} alt={boss.name} />

// Expo (needs react-native-svg; renders a still frame because RN ignores CSS animation)
<SvgXml xml={cinderAsset(profile.flameSkin.key)!.svg} width={64} height={64} />
```

`manifest.json` lists the same data without the markup, for tooling.

## Editing

Every model is code in `scripts/build.mjs`: a few low-poly primitives (`box`, `prism` for cylinders and cones, `ico` spheres, `gem`, `extrude`) placed with `tf()`. Parts that move get an `anim` list. A small renderer projects the scene with a fixed camera, flat-shades each face from one light, sorts faces back to front and writes one `<path>` per face. Change a model, then run:

```sh
pnpm assets:build
```

This rebuilds `@habit-fire/core` (for skin colours and boss names), then rewrites `svg/`, `manifest.json`, `index.ts` and `preview.html`. The build fails if a weekly boss has no model; a new shop flame skin automatically gets a recoloured Cinder and flame icon.
