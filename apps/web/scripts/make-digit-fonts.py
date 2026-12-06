"""Builds the tabular digit fonts in src/app/fonts (run: python3 scripts/make-digit-fonts.py, needs fonttools + brotli).

Lexend and Be Vietnam Pro, as Google Fonts serves them, have no `tnum` feature, so CSS
`tabular-nums` does nothing and numbers change width as they count (1 -> 10, 9:59 -> 10:00).
This takes the digits 0-9 of each face and weight, gives every digit the same advance (the
width of "0", or the widest ink plus a margin) and centres each glyph in it. Vertical metrics
are kept, so the fonts sit first in the font stacks (globals.css) without moving any line:
digits come from them, every other character falls through to Lexend / Be Vietnam Pro.
Both source faces are SIL Open Font License 1.1; the outputs are renamed ("HF Digits ...").
"""
import os, subprocess, re
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "src", "app", "fonts")
from fontTools.ttLib import TTFont
from fontTools import subset
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36"
def fetch(family, w):
    css = subprocess.run(["curl","-s","-A",UA,f"https://fonts.googleapis.com/css2?family={family}:wght@{w}"],capture_output=True,text=True).stdout
    # latin block = the one whose unicode-range starts at U+0000-00FF
    blocks = css.split("@font-face")
    for b in blocks:
        if "U+0000-00FF" in b:
            url = re.search(r"url\((https://[^)]+)\)", b).group(1)
            subprocess.run(["curl","-s","-o","/tmp/hf-digits-src.woff2",url],check=True)
            return TTFont("/tmp/hf-digits-src.woff2")
def tabular(f, name, out):
    print(name, 'fvar' in f, 'glyf' in f)
    cmap = f.getBestCmap()
    digits = [cmap[ord(c)] for c in "0123456789"]
    opts = subset.Options(); opts.layout_features = []; opts.name_IDs = ["*"]; opts.flavor = "woff2"; opts.notdef_outline = True
    s = subset.Subsetter(opts); s.populate(unicodes=[ord(c) for c in "0123456789"]); s.subset(f)
    hm = f["hmtx"]; glyf = f["glyf"]
    ink = max(glyf[g].xMax - glyf[g].xMin for g in digits if glyf[g].numberOfContours)
    adv = max(hm[cmap[ord("0")]][0], ink + 60)
    for g in digits:
        a, lsb = hm[g]; dx = round((adv - a) / 2)
        gl = glyf[g]
        if gl.numberOfContours and dx:
            gl.coordinates.translate((dx, 0)); gl.recalcBounds(glyf)
        hm[g] = (adv, (gl.xMin if gl.numberOfContours else lsb))
    for rec in f["name"].names:
        if rec.nameID in (1, 4, 16): rec.string = name
        if rec.nameID == 6: rec.string = name.replace(" ", "")
    f.flavor = "woff2"; f.save(out); print(out, adv, [hm[g][0] for g in digits][:3])
for fam, short, weights in [("Lexend","display",[500,600,700]),("Be+Vietnam+Pro","body",[400,500,600,700])]:
    for w in weights:
        tabular(fetch(fam, w), f"HF Digits {short.title()}", os.path.join(OUT, f"digits-{short}-{w}.woff2"))
