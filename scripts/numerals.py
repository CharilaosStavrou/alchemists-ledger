"""Makes src/fonts/ledger-numerals.woff2 from the digits of Uncial Antiqua.

Uncial Antiqua has old-style digits: 0, 1 and 2 are as small as lower case, so
"10" reads like "io" at text size. This lifts and stretches all ten to one height.
The shapes stay those of Uncial Antiqua. Its licence (SIL OFL 1.1) allows this
as long as the result carries another name, hence "Ledger Numerals".

Needs: pip install fonttools brotli.   Run from the project folder.
"""
from fontTools import subset
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

SOURCE = "node_modules/@fontsource/uncial-antiqua/files/uncial-antiqua-latin-400-normal.woff2"
TARGET = "src/fonts/ledger-numerals.woff2"

font = TTFont(SOURCE)
options = subset.Options(layout_features=[], name_IDs=["*"], hinting=False)
chooser = subset.Subsetter(options)
chooser.populate(text="0123456789")
chooser.subset(font)

glyphs, names = font.getGlyphSet(), font.getBestCmap()


def bounds(name):
    pen = BoundsPen(glyphs)
    glyphs[name].draw(pen)
    return pen.bounds


height = bounds(names[ord("8")])[3]
made = {}
for digit in "0123456789":
    name = names[ord(digit)]
    _, low, _, high = bounds(name)
    tall = height / (high - low)
    # Widen a little less than the height grows, so the strokes stay even.
    wide = 1 + (tall - 1) * 0.45
    pen = TTGlyphPen(None)
    glyphs[name].draw(TransformPen(pen, (wide, 0, 0, tall, 0, -low * tall)))
    made[name] = (pen.glyph(), round(font["hmtx"][name][0] * wide))
for name, (glyph, width) in made.items():
    font["glyf"][name] = glyph
    glyph.recalcBounds(font["glyf"])
    font["hmtx"][name] = (width, glyph.xMin)

for record in font["name"].names:
    if record.nameID in (1, 3, 4, 6, 16):
        record.string = "LedgerNumerals" if record.nameID == 6 else "Ledger Numerals"
font.flavor = "woff2"
font.save(TARGET)
