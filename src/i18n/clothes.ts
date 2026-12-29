/** Everything about clothes: their names, what Rowan says about each before he buys it and after, and what he writes about them himself. */
import type { ClothesId, Slot } from '../data/clothes'

interface Words {
  name: string
  /** What Rowan says while he turns round in front of her. */
  about: string
  /** And once it is his. */
  sold: string
  /** What it does, in plain words. Only three of them do anything. */
  use?: string
}
const his = (name: string, about: string, use?: string): Words => ({ name, about, sold: about, ...(use ? { use } : {}) })

export const clothes = {
  title: { shop: "Rowan's shop", pegs: 'My pegs by the door' },
  slots: { hat: 'Hats', robe: 'Robes', apron: 'Aprons', gloves: 'Gloves', cloak: 'Cloak' } satisfies Record<Slot, string>,
  nothing: { hat: 'No hat', robe: 'No robe', apron: 'No apron', gloves: 'Bare hands', cloak: 'No cloak' } satisfies Record<Slot, string>,
  nothingAbout: { hat: 'The wind may have my hair.', robe: 'Not even at home.', apron: 'For days on which nothing spills.', gloves: 'Then I see what my work does to them.', cloak: 'It stays on its peg.' } satisfies Record<Slot, string>,
  buy: (pennies: number) => `Buy it for ${pennies}`,
  wear: 'Put it on',
  worn: 'I have it on.',
  mine: 'It is mine. It costs nothing to change.',
  tryOn: 'Trying it on costs nothing. It is mine only when I pay.',
  turn: 'Turn round',
  done: 'Done',
  stuck: 'It will not come off its hook. I shall try once more.',
  /** Told once to somebody who had his rank before there was anything to go with it. */
  gifts: 'Rowan has sent what belongs to my rank. It hangs on the pegs by the door.',

  things: {
    cap: his('My old cap', 'Brown felt. It has kept the rain off three alchemists, and no two of them looked good in it.'),
    journeyman: his("Journeyman's hat", 'Felt, a twisted cord and a feather. It came with my first masterpiece.'),
    coif: { name: 'Linen coif', about: 'Plain linen, close to the head. Every clerk has one, and every baby. It keeps your hair out of the pot.', sold: 'Wash it when it is grey. Not when it is black. That is all I ask.' },
    straw: { name: 'Straw hat', about: 'For the sun. Marta would tell you that it makes you look cheerful. I only sell it.', sold: 'Do not sit on it. Everybody sits on it once.' },
    chaperon: { name: 'Red chaperon', about: 'A hood, worn the wrong way up. Somebody did it by mistake in Burgundy, and now it is a fashion. Madder red.', sold: 'The loose end falls to the right. If it falls to the left, you have put it on backwards. People will copy you.' },
    acorn: { name: 'Blue hat with lamb', about: 'High felt, dyed with woad, with a brim of lamb. Merchants wear it. They look richer, and warmer.', sold: 'It is the best blue I have on felt. On wool it still laughs at me.' },

    robe: his('My green robe', 'My own. It has a hood, a cord, and one stain from every recipe I know.'),
    master: his("Master's robe", 'Deep green, a collar of lamb, and a border of small alembics. Rowan counted them. Then she counted them again.'),
    yellow: { name: 'Yellow smock', about: 'Weld, straight from the field. Short, wide, and the sleeves stay up. You can work in it, and people will see you coming.', sold: 'It will fade. Yellow always does. It fades in a friendly way.' },
    red: { name: 'Red coat', about: 'Madder, to the knee, with ten buttons and an edge of lamb. For a man who goes places. Turn round. Slower.', sold: 'Ten buttons. I sewed each of them on twice, because I know people.' },
    brown: { name: 'Brown gown', about: 'Walnut shells. The dye costs nothing and lasts for ever. Open in front, a cream tunic below. One looks as if one had read something.', sold: 'Now read something.' },
    blue: { name: 'Blue gown', about: 'Woad, three times through the vat. Eleven ells of cloth, and folds like the pipes of an organ. It is nearly the blue that I mean.', sold: 'Stand straight in it. It took me a month. You can stand straight for a month.' },

    leather: his('Leather apron', 'It was here before me. The burns were here before me as well.'),
    adept: his("Adept's apron", 'Chestnut hide with leaves along its edge, brass at the corners and loops for my spoons.'),
    linen: { name: 'White linen apron', about: 'Linen, tied at the back. It shows every drop. That is the point of it.', sold: 'White, for now.' },
    canvas: { name: 'Blue canvas apron', about: 'Canvas with three pockets. The blue is one that went wrong. On an apron nobody minds.', sold: 'Three pockets. Do not fill them all. You will clink.' },
    waxed: { name: 'Waxed apron', about: 'Hide and wax, down to the shins and halfway round. Bram has one like it. It stands up by itself.', sold: 'You cannot wash it. You can only wipe it and hope.' },

    gloves: his('Brown gloves', 'Good leather. The fingers know where everything is.'),
    adepts: his("Adept's gloves", 'Green leather, with a yellow border round the cuffs. They came with the apron.'),
    mitts: { name: 'Red mitts', about: 'Knitted, and without tips, so that you still feel things. For cold mornings. I wear a pair myself.', sold: 'If a thread comes loose, do not pull it. Come to me. Do not pull it.' },
    fine: { name: 'Thin gloves', about: 'Kid leather, thin as a petal. One feels a hair through them.', sold: 'Keep them away from the fire. Keep them away from Tobias.', use: 'A steadier hand at the settling jar: a little less of the dregs is stirred up when I pour.' },
    thick: { name: 'Hearth gloves', about: 'Two layers with wool between, lined at the cuff. You could hold a coal. Please do not.', sold: 'Tobias has worn out four pairs. He says it is the glass that does it.', use: 'With these I can press the wet cloth right on the hot copper: cold water on the still works a quarter longer.' },

    cloak: { name: 'Rain cloak', about: 'Wool with the fat still in it. Water runs off. You can throw it back when you need your hands.', sold: 'Hang it up when it is wet. Do not lay it over a chair. I shall know.', use: 'I carry my wood home under it: in wet weather my logs are only half as damp. Whoever has a drying rack does not need that.' },
  } satisfies Record<ClothesId, Words>,
} as const
