/**
 * The letters, and what comes back. Each person tells one story after the other, in the order of src/data/trade.ts.
 * No letter says a number, because how many bottles are wanted can change with the level.
 * `thanks` answers good work, and `best` a bottle of 90 or more.
 */
import type { LetterId, PersonId, RankId } from '../data/trade'
import type { DayPart } from '../sim/day'

export interface LetterText {
  letter: string
  thanks: string
  best: string
}

export const letters = {
  /* Marta: the carter, the cook, and a wedding that everybody sees coming but the two of them. */
  marta1: {
    letter: 'The carter is home and well, and his children have sent you a drawing. It is either you or a goose. Now my cook has the fever. She will not lie down, because she says the soup would notice. Please send something before she sneezes a new recipe.',
    thanks: 'She drank it standing up, with one hand on the ladle. The soup never knew.',
    best: 'She slept for ten hours and woke up kinder. We are all a little frightened.',
  },
  marta2: {
    letter: 'My roasting spit has rusted fast to its own handle. Bram offered to hit it. I would rather have it back in one piece, before the paviours find out that there is only porridge.',
    thanks: 'It turns again. So does the lamb. Nobody has thanked the porridge.',
    best: 'It turns so smoothly now that a child can do it. A child does. He asks for wages.',
  },
  marta3: {
    letter: 'A singer has taken my best room and lost his voice on the road. He whispers his orders, and they are still too long. He is to sing tonight, and I have already told the whole village.',
    thanks: 'He sang. Forty verses, all about a duck. I had hoped for a slower medicine.',
    best: 'He sang until midnight and paid his bill with a song about my stew. It rhymes stew with you.',
  },
  marta4: {
    letter: 'There is one hop plant behind the inn, and all my ale depends on it. It has gone yellow and leans on the fence like a guest at closing time. The carter says to talk to it. I say tonic.',
    thanks: 'It stands up by itself again, which is more than I can say for the fence.',
    best: 'It has climbed the fence, the shed, and the paviours\' ladder. They cannot get down, and I have never sold so much ale.',
  },
  marta5: {
    letter: 'The paviours laid stones in the rain for one whole hour, and now they are ill, all of them, loudly. If they are well by the end of the week I lose my best customers. Please help them all the same.',
    thanks: 'They are back at work. That is, they are back at the inn, and talking about work.',
    best: 'They got up, laid eleven stones, and stood round them all afternoon. The village has never been so proud.',
  },
  marta6: {
    letter: 'The lids of my tankards have rusted shut. Two guests have been looking at their ale since Tuesday. The carter came by to help. He opened one, and then he talked to my cook until dark. He has no load to carry this way, you know.',
    thanks: 'All open. The two guests say that it was worth the wait, and that they will stay until spring.',
    best: 'They shine like little moons. The cook held one up to look at her hair. I said nothing. I am saying it to you.',
  },
  marta7: {
    letter: 'My cook wants beans on the south wall, and flowers under them. She has never wanted flowers. The carter brought the seed himself, eleven miles, in his hat. Could you give the soil a kind word, before the sun is on it?',
    thanks: 'Everything came up. The flowers are in the front, and nobody has mentioned beans since.',
    best: 'You can smell it from the road. The carter says so, and he should know. He was on the road again this morning.',
  },
  marta8: {
    letter: 'The carter lies in my kitchen again with a terrible fever. It only comes when the cook looks at him. I have felt his forehead, and it is as cool as a cellar. Send some anyway. He has earned the taste.',
    thanks: 'He drank it like a man and made a face like a boy. The cook held his hand through all of it. He says he may need another.',
    best: 'Cured in an instant, he says, and stood up, and had to sit down again, because she had not let go of his hand.',
  },
  marta9: {
    letter: 'I need the good wine from the cellar, and the key has rusted in the lock. I will not say what the wine is for. There will be a cake. I have said too much. Come by daylight, when the cook is at the market.',
    thanks: 'The door is open, the wine is safe, and the cook has counted the candles twice. She suspects nothing, or everything.',
    best: 'The key turned like a spoon in cream. Bram came to look at it, and went away very quiet.',
  },
  marta10: {
    letter: 'A whole company of pilgrims has arrived, on the way to a holy spring that cures fevers. They all have fevers. The spring is nine days off, and I have you across the square. I did not like to say it to them.',
    thanks: 'They are all well. They are going on to the spring all the same, to be on the safe side.',
    best: 'They want to build a chapel where they drank it. That is my kitchen table. I have asked them to think again.',
  },
  marta11: {
    letter: 'She said yes. I was behind the door by pure chance, with a tray. The wedding will be in the garden, and in the garden there are three roses and a wheelbarrow. We need a miracle, or a good deal of your green water.',
    thanks: 'It is a garden again. We have put a cloth over the wheelbarrow and call it the high table.',
    best: 'There are roses on everything that stands still. The cat sat too long in one place and is now an arch.',
  },
  marta12: {
    letter: 'Every pan in the village is on loan to me for the feast, and every one of them has rust. People do not tell you these things until you ask for their pans. Come by daylight, if you dare. I have only looked at them by candle.',
    thanks: 'All clean. I shall give them back a little less clean, as is the custom.',
    best: 'They are so bright that people will ask for them back. I may have to serve in the dark.',
  },
  marta13: {
    letter: 'It was a beautiful wedding. The carter wept, the horse wept, Bram had something in his eye. This morning half the village has a head like an oven. It may not be a fever. I would rather not look into it. As early as you can, please.',
    thanks: 'They are walking again, carefully, and each on his own side of the street.',
    best: 'Everyone is well, and nobody can remember who danced with the wheelbarrow. We will leave it there.',
  },
  marta14: {
    letter: 'The carter has moved in, with his three children and his horse. He is planting cabbages where the high table stood. He carries water to each one and calls it by a name. Help him, please. I cannot run an inn with sad cabbages.',
    thanks: 'The cabbages have taken. We are not allowed to eat Margaret.',
    best: 'They are the size of cartwheels. He has taken a wheel off, to compare, and now the cart stands in the garden too.',
  },

  /* Elsa: the mint, the mole, and a seed that the old alchemist forgot. */
  elsa1: {
    letter: 'The sage came up, and I am keeping the first of it for you, as I promised. The rest looks at me as if I had insulted it. A little more of your tonic, please. Early in the day is best, when the soil is still half asleep and cannot argue.',
    thanks: 'It has stopped sulking. The sage, I mean. I am still thinking about it.',
    best: 'I bent down to look, and I believe that it bent up to look at me. Lovely work.',
  },
  elsa2: {
    letter: 'I have a cure for every fever in this house, on a high shelf, and I have a fever, and I cannot get up the ladder. Do not tell anyone. A herbalist who is ill is like a roof thatcher in the rain.',
    thanks: 'I am up again. I told everybody that I was resting my eyes, for two days, under a blanket.',
    best: 'That is better than mine. I say it once, and in writing, and I would like this letter back.',
  },
  elsa3: {
    letter: 'I found an old flowerpot of your master\'s behind my shed. There is one seed in it, black and as large as a pea, and a label that only says NOT YET. I have waited long enough, I think. Would you brew something for it?',
    thanks: 'It lies in good earth now, by the kitchen window. Nothing has happened. I look every hour.',
    best: 'I poured it on, and I would swear that the pot hummed. It may have been me. I do hum.',
  },
  elsa4: {
    letter: 'I left Bram\'s big shears out in the dew. They were his grandfather\'s. He has asked twice how they are, in the voice of a man who already knows. I should like to be able to tell him the truth, once it has improved.',
    thanks: 'I gave them back and said nothing. He said nothing. We understand each other very well.',
    best: 'He held them up to the light and asked if they were really his. I said that I take care of things.',
  },
  elsa5: {
    letter: 'The miller\'s twins have a fever, and each one says that it was the other\'s first. They will only take medicine from the same cup at the same moment. Towards evening, please, when they are too tired to measure.',
    thanks: 'Both are well. They are now arguing about who was cured first.',
    best: 'They were up before I had put the cup away. The miller asks if you have anything that makes them ill again, only a little.',
  },
  elsa6: {
    letter: 'The black seed has come up. Two leaves, dark as a cellar. By day it does nothing at all. By night it leans toward your chimney. I would like to feed it in the dark, when it is awake. You will think me strange. It is all right, many do.',
    thanks: 'It has a third leaf. It opened that one at midnight, slowly, like somebody who reads in bed.',
    best: 'Four new leaves in one night, and a smell like a room that somebody has just left. I sat with it until morning.',
  },
  elsa7: {
    letter: 'The mint has taken the path. I put a stone in its way, and it has taken the stone. I must feed everything else, so that it can defend itself. Please make it strong, and please do not let the mint read this.',
    thanks: 'The thyme is holding the wall. The parsley has gone over to the mint. I expected no better of parsley.',
    best: 'The lavender has driven it back to the gate. I walk through my own garden again, and I nod to people.',
  },
  elsa8: {
    letter: 'A mole lives under my lawn, and every morning he pushes the gate off its hinges from below. I do not want to be rid of him. I want hinges that move, so that he can come and go like anybody else.',
    thanks: 'The gate swings. He uses it. I heard it close behind him last night, quite softly.',
    best: 'Not a sound now. He has begun to wipe the earth off his feet, or I am imagining the mat.',
  },
  elsa9: {
    letter: 'The midwife has a fever, and there are three babies on the way and none of them will wait. She says that she can work with one hand and be ill with the other. I would rather she did not. By dusk, if it can be done.',
    thanks: 'She was on her feet in time. Two girls and a boy, and all of them furious.',
    best: 'Three babies in one night, and she walked home singing. One of them is to be named after you. It is a girl, so they are still thinking.',
  },
  elsa10: {
    letter: 'The dark plant has a bud. It is as big as my fist and closed like one. I asked it nicely. Now I think it wants the best that you can make, and at night, or it will not come out. I know how that sounds.',
    thanks: 'The bud has turned from black to a very deep blue. It still will not say what it is.',
    best: 'It loosened a little, and there was light in it. Not much. As much as under a door.',
  },
  elsa11: {
    letter: 'Everybody went to the market, everybody stood in the same rain, and everybody listened to the same man who sold umbrellas on the way home. Now they queue at my door and cough in order. I am all out. Are you?',
    thanks: 'The queue is gone. The umbrella man was the last in it. I was kind to him. I sold him an umbrella.',
    best: 'All well, and in one afternoon. I have hung your label over my door, and people bow to it a little.',
  },
  elsa12: {
    letter: 'I smell frost in the mornings. It is polite so far, and only stands at the gate. Before it comes in, every bed should have eaten well. I will carry, if you will brew. Do not hurry. Well, hurry a little.',
    thanks: 'All the beds are fed and covered. They look like a room full of children who pretend to sleep.',
    best: 'The frost came, looked round, and went next door. I have never seen that before.',
  },
  elsa13: {
    letter: 'It will open tonight or never. I have moved my bed into the kitchen. Please, one more bottle, as good as you have it in you, and bring it when it is dark. Whatever it is, I think he left it for somebody who would take the trouble.',
    thanks: 'It opened for an hour, blue all the way down. It smells of pipe smoke and wet boots. It smells of him. I laughed until I had to sit.',
    best: 'It opened, and the whole kitchen was blue. Inside lay seven black seeds. There was a new label in my own handwriting, and I do not remember it. It says SOON.',
  },
  elsa14: {
    letter: 'I need my sickle for the late lavender. It hung in the shed all summer, next to the watering can, and the two of them have shared everything. The blade is now mostly a memory.',
    thanks: 'It cuts. The lavender is in, and the shed smells better than I do.',
    best: 'So sharp that the lavender fell before I touched it. I have apologised to it.',
  },

  /* Bram: a weathercock that turns out like somebody, and one turnip. */
  bram1: {
    letter: 'I am making a weathercock for the church. It stood outside for one night and is red all over. A cock may be proud, but he may not be rusty before he has even been up there. One bottle, and I will not tell the priest.',
    thanks: 'He is grey again and looks surprised. That part was my fault, not yours.',
    best: 'I can see every feather. I had hoped to hide some of them, to tell the truth.',
  },
  bram2: {
    letter: 'I know a man who has a fever. A big man, a blacksmith, but nobody that you would know. He says that he is quite well. He put his hammer in the soup and his spoon on the anvil. Something mild for him, perhaps.',
    thanks: 'The man is better. He says thank you. He says that it tasted of tree.',
    best: 'The man is better than before. He lifted the anvil to see if he could. Then he had to put it down somewhere, and that took a while.',
  },
  bram3: {
    letter: 'They dug up the old lock of the town gate. Nobody has the key, nobody has the gate, and I am not sure that we were ever a town. But it is a good lock, and it should not go to its rest looking like that.',
    thanks: 'It opens. There was a spider in it, who had the whole place to herself. I put her in the bellows.',
    best: 'Four hundred years old, and it clicks like new. I have locked it and opened it all morning. I got nothing else done.',
  },
  bram4: {
    letter: 'This stays between us. Behind the smithy I have a turnip. One. I water it from the trough, and it looks like the end of a bad week. They say that you have something for soil. Do not send it with the boy. He talks.',
    thanks: 'It has a new leaf. I told it about my day. It is a good listener, for a vegetable.',
    best: 'It has grown so much overnight that I had to move the fence. There was no fence before. There is now.',
  },
  bram5: {
    letter: 'The weathercock is done, but for the beak. The beak has rusted shut, and he looks as if he disagreed with the wind. I need the good kind this time, and I need daylight, so that I can see what sort of face I have made.',
    thanks: 'He has his beak. Now he looks as if he were about to say something in Latin.',
    best: 'Clean to the last corner. He has a face now. I know that face from somewhere. It will come to me.',
  },
  bram6: {
    letter: 'My sister is here. She walked two days through the wet to tell me that I live badly. Now she lies in my bed with a fever and tells me the same from there. Bring it in the evening, please. That is when she begins again.',
    thanks: 'She is well. She has swept the smithy. I can find nothing, and it is very clean.',
    best: 'Up the same night, and she has gone home. She said that you were brought up properly. She said it in front of me, twice.',
  },
  bram7: {
    letter: 'I let myself down into the well and brought up my buckets. All three, and a fourth that is not mine. They are red as foxes. The well said nothing about it. Will you help me to give them their colour back?',
    thanks: 'All clean, and hanging in a row. The fourth one has somebody\'s name on it. It says BUCKET.',
    best: 'So bright that the well should be ashamed. I showed them to it. I leaned over quite far. Do not try that.',
  },
  bram8: {
    letter: 'There is a prize at the harvest fair for the best turnip. I did not know that. I happened to read it four times. If something strong came to me early in the morning, before the neighbours are up, I would not ask questions.',
    thanks: 'It is as big as my head. I have measured. Nobody else in the village has the right head to compare.',
    best: 'It cracked the pot, and the bench under the pot. I sat with it till sunrise. We are both quite calm now.',
  },
  bram9: {
    letter: 'Every farmer brings me his ploughshare on the same day, the day before he needs it. They lie before my door like fish on a market stall, and about as fresh. I will sharpen, if you will take off the red.',
    thanks: 'All out in the fields again. I shall see them next year, on the day before.',
    best: 'The furrows are so straight that one farmer has walked along his with his wife. On a Sunday. In shoes.',
  },
  bram10: {
    letter: 'I know the face now. The weathercock is Brother Aldous. The eyebrows, the neck, all of it. It is too late to change him, the priest comes tomorrow. He must be so bright that nobody can look at him for long. Your very best, please.',
    thanks: 'He is up. Aldous stood below him for some time. Then he said that it was a noble bird, and rather thoughtful.',
    best: 'He blazes like a second sun, and people shade their eyes. Aldous thinks that he looks like the baker.',
  },
  bram11: {
    letter: 'My sister\'s boys have come to learn the trade. On the first day they learned what is hot. Now they have caught cold as well, both, because they cooled themselves in the trough. In the evening, please, when I can hold them still.',
    thanks: 'They are well and have learned the next thing. It was what is heavy.',
    best: 'Fit as hammers. They asked if you need an apprentice. I said that you were careful with your bottles.',
  },
  bram12: {
    letter: 'Second place. The turnip took second place, behind the miller\'s wife, who has a river. I am not upset. I have dug two new beds and put up a sign that says BEDS. We begin again, as men do.',
    thanks: 'There are leaves in both beds. I have not told them about the river.',
    best: 'They are pushing the sign over. I have never been so glad to lose a sign.',
  },
  bram13: {
    letter: 'The bell rope hangs on a chain, the chain hangs on a hook, and all of it hangs over the head of Brother Aldous when he rings. I looked at it closely. Then I asked him not to ring too well until you have written back.',
    thanks: 'Chain and hook are sound. I told Aldous that it had been a routine matter. He has gone to sit down.',
    best: 'Bright as on the first day. He rang six o\'clock at a quarter past four, just to hear it. I had supper.',
  },

  /* Tobias: a glass swan, and spectacles for somebody who does not need any. */
  tobias1: {
    letter: 'You do not know me. I am Tobias. The windows on the east side of the square are mine, and you will have noticed them. My blowpipes have rust on the inside, and everything that I blow has freckles. Daylight, please. I do nothing by candlelight.',
    thanks: 'Clear glass again. I have blown a small bowl for you and dropped it. It was a very good bowl.',
    best: 'Not one freckle. I held the glass up and could not find it. It is still somewhere on the bench. I work with care now.',
  },
  tobias2: {
    letter: 'A vine grows on my south wall and gives shade to the furnace, or it did. The leaves are falling off, straight onto my swept step. I sweep, it drops, I sweep. One of us has to stop, and I have started to like the broom.',
    thanks: 'The leaves stay where they belong. I went out to sweep, and stood there like a fool.',
    best: 'So green that the light in my workshop has turned to the colour of a pond. Everything I make looks like a frog. I am keeping it.',
  },
  tobias3: {
    letter: 'I stand before an open furnace all day, so I am hot and red and I sweat. This week I was hot and red and sweating on Sunday. My neighbours say that it is a fever. How does one tell? In any case, one bottle.',
    thanks: 'It was a fever. I am only as hot as the furnace again. It feels almost chilly.',
    best: 'Gone by noon. I had never known what the weather is like. It is quite mild, somebody might have told me.',
  },
  tobias4: {
    letter: 'I am going to blow a swan. Nobody here has ever done it. First came a jug with a neck, then a goose, then something that made my aunt leave the room. It is the mould, there is rust in the bend of the throat. Your clean kind, please.',
    thanks: 'It is a duck. But it is a good duck, and it knows what it is.',
    best: 'The neck came out like a breath on a cold day. Then I had to add the rest of the bird. We will speak of the rest another time.',
  },
  tobias5: {
    letter: 'There is a flowerbed under my best window, with nothing in it but a view of my best window. A few flowers would draw the eye. Not too many, it should not stay down there. Evening would suit me, when the light is right.',
    thanks: 'It is exactly as I wished. People stop, look at the flowers, look up, and see the window. Some of them wave.',
    best: 'They have grown up past the sill, and from inside I see nothing but flowers. I find that I do not mind. Do not repeat that.',
  },
  tobias6: {
    letter: 'My two helpers have a fever, and I am alone with the furnace. It has to be fed at night as well. I have now not slept for so long that I said good morning to a jug, and I thought that it was short with me.',
    thanks: 'They are back, and I have slept. I have made it up with the jug.',
    best: 'They came back so lively that they had the furnace roaring before I had my boots on. I went straight back to bed. What a day.',
  },
  tobias7: {
    letter: 'The frames of the library windows are weeping rust all down my glass. My glass. Brother Aldous says that it looks like autumn. I have asked him whether he would like autumn on his books. He went quite white.',
    thanks: 'The frames are clean, and the glass is what it was. Aldous misses the autumn a little.',
    best: 'You cannot see now that there is any glass at all. A pigeon has proved it. The pigeon is well.',
  },
  tobias8: {
    letter: 'Rowan has asked me for a window and called it a door. Then a needle was dropped, and I was asked to look for it, and it was in plain sight. I have caught a chill from standing about and thinking. At first light, please. I have a plan and need a steady hand.',
    thanks: 'My hand is steady. Now I only need a reason to give somebody spectacles without calling them that.',
    best: 'I could thread a needle on horseback. Somebody else could not thread one in a church. You see my trouble.',
  },
  tobias9: {
    letter: 'I am grinding two small round glasses. They are not spectacles. They are for looking at cloth, and two, so that they do not get lonely. The iron wheel must be perfectly clean, or the whole world will have scratches. The best that you can do, please.',
    thanks: 'They are finished. I left them on the counter at Rowan\'s and said that somebody must have forgotten them. I ran.',
    best: 'Clearer than air. I put them on and saw that my own windows are not clean. I have had to lie down.',
  },
  tobias10: {
    letter: 'The vine has grapes, and I have told people about the wine. I have even blown the bottles, and they have a swan on them, or a duck. Now all that is missing is that the grapes grow larger than the head of a pin.',
    thanks: 'We have pressed one jug. It is very sour, and very clear. I am holding it up to the light and nobody has to drink it.',
    best: 'Eleven bottles. The wine tastes like yours for rust, and so I am told I must not leave it in the kettle.',
  },
  tobias11: {
    letter: 'I am to make the great window for the church. Everything depends on the old iron bars, and they are more rust than iron. If they give way, it is not my glass that will fall, it is my name. The glass as well, of course.',
    thanks: 'The bars will hold for a hundred years. I have told the priest to look up only after that.',
    best: 'They look as if Bram had made them yesterday. He came and said that he would have made them thicker. That is his way of weeping.',
  },
  tobias12: {
    letter: 'All the children in the village wanted to see the great window go up, and all of them stood in the wind with their mouths open. Now they are hot and hoarse. Their mothers look at me. Please, quickly, before the mothers come nearer.',
    thanks: 'The children are well. They have asked when I shall break one, and if they may watch.',
    best: 'They were out and shouting by the afternoon. One of them wants to be a glassblower. I have given her a duck.',
  },
  tobias13: {
    letter: 'I shall try the swan once more. I have dreamed of the neck. Everything has to be spotless, the pipe, the shears, the mould, or it will be poultry again. Your masterpiece for mine. By day, with the sun in the east window.',
    thanks: 'It is a swan, if one stands to the left. I have moved the shelf, so that everybody stands to the left.',
    best: 'It is a swan. From all sides. I have put it in the window, and I have not looked at the window once. Only at the swan.',
  },

  /* Rowan: needles, a blue that will not come, and eyes that are perfectly good. */
  rowan1: {
    letter: 'Rowan, tailor, two doors along. I heard that you are careful, and I like careful. A whole box of needles has rusted together into one very large needle. It would be right for a very large coat. I have no such customer.',
    thanks: 'Four hundred needles, all on speaking terms again. I counted them. There may be six hundred.',
    best: 'They slip through the cloth as if it were not there. Twice it was not. I had missed it. The light is poor in here.',
  },
  rowan2: {
    letter: 'I measured a man for a coat, and his teeth were chattering so much that I wrote down the wrong arm. Now I have his fever, and he has a coat with a very surprising sleeve. One bottle, please, before I meet him in the street.',
    thanks: 'I am well, and he is pleased. He says that the long sleeve is good for his hand in winter.',
    best: 'Well by supper, and I cut a perfect collar by candlelight. It may be a cuff. It is perfect in any case.',
  },
  rowan3: {
    letter: 'I grow my own flax in a strip behind the shop. This year it came up to my knee and thought that this would do. It will not do. There is a shirt in the village that is only waiting for its back.',
    thanks: 'It stands to the hip and waves. The shirt will have its back, and perhaps a pocket.',
    best: 'Taller than I am. I went in to look and came out on the wrong side, at Elsa\'s. She gave me tea.',
  },
  rowan4: {
    letter: 'My good shears have rust along the edge and chew the cloth like a goat. I have told people that it is a fashion. Three of them have ordered it. Help me quickly, before the whole village goes about in fringes.',
    thanks: 'They cut again, clean and straight. The three with the fringes are disappointed.',
    best: 'They cut so well that I went on past the end of the cloth. The table is now shorter, and really more practical.',
  },
  rowan5: {
    letter: 'I want to dye a blue that nobody here has. For that I need woad, and my woad looks like something that a cow has left on her plate. The old dyers fed it at sunrise. They were strange people, but they were blue.',
    thanks: 'The leaves are fat and green. One would never guess what they have in mind.',
    best: 'The first vat is a blue like the hour before stars. The second is my left arm. I wear gloves to the market.',
  },
  rowan6: {
    letter: 'The bride has a fever and the last fitting is tonight. If she shivers, I sew the shiver into the dress, and it will be there for ever. Please bring it in the evening. I shall sit here and hold the pins, or what I take for pins.',
    thanks: 'She stood as still as a candle. It fits. She laughed, and I had left room for that.',
    best: 'She glowed, and I do not mean the fever. I pricked myself and did not even mind. It was a very white dress. I turned it round.',
  },
  rowan7: {
    letter: 'Seventy buckles for seventy shoes, all from one damp cellar, all red. The shoemaker says that they are mine, I say that they are his. While we argue they get redder. Shall we be the clever ones?',
    thanks: 'All bright. The shoemaker now says that they were his all along. He may have the bill, too.',
    best: 'They wink when people walk. The whole village has begun to dance a little, without a reason.',
  },
  rowan8: {
    letter: 'The blue comes out green. It is a good green, I have sold it as sea. But I want sky. Aldous has read that it lies in the soil, and that the soil wants something noble. That is you, for now. Not the usual, please, a finer one.',
    thanks: 'It is nearly sky. It is the sky on a day when one takes a coat.',
    best: 'Sky. All of it, with room above. A lark sat down on the washing line, and I think that it was confused.',
  },
  rowan9: {
    letter: 'I lent my thimble to a customer with a cold, and since then it goes round with every coat I sew. I can follow it through the village by the coughing. It is good for nobody\'s business but yours. Let us put an end to it.',
    thanks: 'The village is quiet again. I have boiled the thimble. It has shrunk, or my finger has not.',
    best: 'Everyone is well, and they have all ordered warm waistcoats, out of fright. I ought to be more ashamed.',
  },
  rowan10: {
    letter: 'Somebody has forgotten two small round glasses on my counter. I put them on, as a joke. There is a rust spot on my best scissors, and it must have been there for years. Also, I have a chair that I thought was a dog. Your clean kind, by daylight, please.',
    thanks: 'The spot is gone. I shall keep the glasses until somebody asks for them. Tobias was here and asked for nothing. He was quite red.',
    best: 'They shine, and I saw that they shine. I have seen all my own seams today, for the first time. Some of them are very good.',
  },
  rowan11: {
    letter: 'The choir wants robes, all in my blue, before the first snow. That is a great deal of singing, and a great deal of woad. The beds are exhausted. So am I, but nobody can pour anything on me.',
    thanks: 'The beds have done their part. Now I have eleven robes, and one tenor whom I had measured before the spectacles.',
    best: 'Enough blue for the choir, the altar, and one very fine cat. It sat down in the wrong place at the right time.',
  },
  rowan12: {
    letter: 'The choir has a fever, from standing in wet robes and admiring themselves. They sing in two weeks. At present they sound like a gate. Please bring it at dusk, that is when they come to practise. I use the word kindly.',
    thanks: 'They can hold a note again. They hold different ones, but that was so before.',
    best: 'They sang so well that Bram stopped hammering. Then he began again, in time. I had to sew very quickly.',
  },

  /* Brother Aldous: a mouse of learning, a novice, and what the old alchemist left behind. */
  aldous1: {
    letter: 'Peace be with you. I keep the library. Our books have iron clasps, and the clasps have rust, and so the wisdom of the ages is closed until further notice. I have not read a word in a week and am already thinking for myself. Please help.',
    thanks: 'The books are open. I had marked my place in one of them with a slice of cheese. That explains a good deal.',
    best: 'They open with a sigh, as if they had missed me. I have read all night and know less than before. It is wonderful to be back.',
  },
  aldous2: {
    letter: 'Our novice Pip has a fever and speaks Latin in his sleep. When he is awake he cannot do it. I sit beside him and take notes. All the same, it has to stop. At night, please, when he is hot and I am out of ink.',
    thanks: 'He sleeps quietly. His Latin is gone. I have eleven pages, and most of them are about pudding.',
    best: 'He woke up well and asked for pudding, in very good Latin. The cook has been told to answer in the same way.',
  },
  aldous3: {
    letter: 'In the cloister stands a quince tree that was planted by a saint. It has not borne fruit since, and nobody has liked to say anything to the saint. I thought that a quiet word from you might reach the roots.',
    thanks: 'Three quinces. We have formed a procession. It was short, but very sincere.',
    best: 'It bends under the fruit, and Pip has fallen out of it twice. We have jam for a year. I am told that it will last six weeks.',
  },
  aldous4: {
    letter: 'We chain the most valuable books to the shelves. The chains have rusted, and now they hold the shelves to the books. Yesterday I lifted a psalter, and the wall came a little way with it. It was not the moment to pray aloud.',
    thanks: 'Everything hangs loose again, as it should. I have taken a psalter for a walk to the window.',
    best: 'They run through the fingers like water. Pip has asked what we do if a book wants to escape. I had never thought of that. I sleep badly.',
  },
  aldous5: {
    letter: 'There is a mouse in the library, and she only eats theology. She has now begun with the third volume, and she has a fever. I could not leave it at that. She takes three drops, the rest is for me. At first light, please, before she turns the page.',
    thanks: 'She is well and has finished the volume. I have put a volume of law in front of her. She walked round it.',
    best: 'She sat up at once, washed her face, and looked at me as if I had missed the point. I have read the chapter again. She is right.',
  },
  aldous6: {
    letter: 'I preached about patience and showed the congregation my pumpkins. They are the size of plums. Several people went home impatient. If something could be done before next Sunday, I would preach about hope.',
    thanks: 'They have reached the size of a hat. I preached about hats.',
    best: 'We had to take the door off its hinges to bring in the largest. I preached from the top of it. The view was excellent.',
  },
  aldous7: {
    letter: 'Your master left a chest with us, and the lock has rusted. He also left with nineteen of our books, so that my interest in the chest is a matter of duty. I would like to open it by daylight, with a witness, and with your cleanest bottle.',
    thanks: 'It is open. In it lay eighteen books, a single boot, and a note that says he is still reading the last one.',
    best: 'The lock opened as if it had waited for you. The books are all there but one. Between the pages lies a dried flower, and it is blue all the way down.',
  },
  aldous8: {
    letter: 'Pip has carried soup to the sick and brought back what they had. Now he lies there with three others in a row, and they are telling each other ghost stories. I went in to stop them. I have now not slept either.',
    thanks: 'All four are up. They have promised to tell no more stories. I miss the one about the well.',
    best: 'They are well, and so quickly that the story has no ending. I shall have to ask, in confidence, how it went on.',
  },
  aldous9: {
    letter: 'I have found a page about the blue flower. It says that it only opens for people who take trouble over small things. In the margin your master wrote: good, then I need not hurry. I have a dry root here. Shall we take trouble? At dusk, it says.',
    thanks: 'The root has not moved. But I sat beside it the whole evening and did nothing else, and I think that this is what was meant.',
    best: 'It has put out one blue thread, thinner than a hair. I have carried it over to Elsa. She did not say a word. She put the kettle on.',
  },
  aldous10: {
    letter: 'The church door screams when it is opened. It does so at every sermon, and always at the same place, so that people think it belongs to it. The hinges are as tall as Pip. He offered to stand beside them, so that you see how much is needed.',
    thanks: 'It opens in silence. In the middle of the sermon the people waited. In the end the baker did it for them.',
    best: 'It moves at the touch of a finger, and people now come in late without fear. I had not considered that.',
  },
  aldous11: {
    letter: 'We have opened our house to travellers for the cold weeks. They have brought us news, songs, and a cough that comes from very far away. It is now quite at home here. I would like to help it to travel on.',
    thanks: 'The cough has moved on. The travellers have stayed. We needed more tenors in any case.',
    best: 'All of them are up and singing in a language that nobody knows. The mouse came out to listen. It must be theology.',
  },
  aldous12: {
    letter: 'A letter has come from your master, by way of four countries and a goat. He asks if the garden is still alive. I want to answer yes, and to mean every leaf of it. Will you help me with the truth, in a very good quality?',
    thanks: 'I have written to him that the garden is alive and so are we. It is not elegant, but it is a complete report.',
    best: 'I laid one leaf in the letter, and nothing else. He will understand. He always skipped the words, it is why he owes me a book.',
  },

  /* The nobleman. His steward writes, and adds what he thinks. */
  lord1: {
    letter: 'We, Lord Percival of Highmoor, command a draught for our favourite hound, whose nose is warm. He is used to the best. Bring it at dawn, he rises early. Do not look him in the eye. (He means please. The hound is quite well, it is a nose. He does pay. The steward.)',
    thanks: 'The hound has sniffed at it. We are content. (I drank it. I had the fever. Thank you. The steward.)',
    best: 'Our hound has never been so well. He shall write to you himself. (He will not. But he has slept on your letter, and he does not do that for everyone. The steward.)',
  },
  lord2: {
    letter: 'Our neighbour has roses that look over our wall. We find this forward of them. Ours are to look over his, and they are to do it at once. Come by night, he must not learn of it. (He knows. He waved. The steward.)',
    thanks: 'Our roses can see his kitchen. We have won. (The neighbour is delighted, he had always wanted shade. Please do not mention it. The steward.)',
    best: 'They have grown over the wall, his roof, and his aunt. Triumph! (We have cut the aunt free. She asked for a bouquet. The steward.)',
  },
  lord3: {
    letter: 'We shall wear the armour of our ancestors at the tournament. It has a little rust. All of it. It is to be mirror bright, and it is to be done by day, so that we may watch and give advice. (There is no tournament. There is a mirror. The steward.)',
    thanks: 'We are magnificent. We would like to sit down, and are told that it cannot be done. (He is standing in the hall. Visitors knock on him. The steward.)',
    best: 'Our own face, in our own chest! We have not moved for an hour. (That is true, but it is the knee. Bram is on his way with the big hammer. The steward.)',
  },
  lord4: {
    letter: 'We have the fever of the poets. We burn, we rhyme, we have called the moon a turnip. It is to be cured before our reading, at dawn, and yet not wholly, for the second part is unwritten. (Wholly, please. There are forty guests. They have done nothing. The steward.)',
    thanks: 'The fever is gone, and so are the rhymes. We read out the bill for the candles, and there was applause. (It was the best evening in years. The steward.)',
    best: 'We are cured, and we see now that it was bad. A great man may say so. (He said so in verse. But it was short. The steward.)',
  },
  lord5: {
    letter: 'We wish to have a hedge in the shape of ourselves, on horseback, twice as large as life. The gardener says that it takes thirty years. We have given him until Friday. Dusk would flatter it. (The horse is finished. It is a bush. The steward.)',
    thanks: 'It is a good likeness, above all the horse. (A thrush has moved into the hat. He greets it every morning. He is a better man for it. I never said that. The steward.)',
    best: 'Leaf for leaf, it is us. It has the nobler nose. We have promoted it. (It is now an officer. It has a sword, that was my idea. I am having a good week. The steward.)',
  },
  lord6: {
    letter: 'A sword stands in a stone in our park, and he who draws it is the rightful king. We have pulled at it since Easter. It is only the rust. At night, for we do not care to be watched. (He put it there himself. He has forgotten the mortar. The steward.)',
    thanks: 'It has moved! By a finger! We are at the least a rightful duke. (It was the stone that moved. He is so happy. I have written it down as you did it. The steward.)',
    best: 'We have drawn it, and we were alone, and it was glorious. Then we put it back. One should not overdo it. (I saw it. I was behind the hedge that looks like him. I will say it only here: I was proud. The steward.)',
  },

  /* What came after the three recipes of Elsa. Each of them only comes to somebody who can make it. */

  /* Marta goes on: three children, one cabbage called Margaret, and a cradle that nobody mentions. */
  marta21: {
    letter: 'My cook has hands like the bark of an oak, from the washing-up of two hundred wedding guests. Now the dough complains. She says that a cook\'s hands may be hard. The carter says nothing, he only holds them, and winces. A pot of balm, please.',
    thanks: 'Soft again. The dough has stopped complaining, and so has he.',
    best: 'She put it on at night, and in the morning she could not hold a pan. It slid straight through. We have laughed for two days, and eaten cold.',
  },
  marta22: {
    letter: 'The carter\'s three children have found out that an inn has stairs, and that stairs have a sound, and that every step has its own. They play it like an organ, after midnight, with their feet. My guests know the tune by now. Something gentle before bedtime?',
    thanks: 'Asleep before the third step. The guests asked what was wrong.',
    best: 'They fell asleep on the stairs, one above the other, like washing. I have never seen anything so peaceful. I walked round them until noon.',
  },
  marta23: {
    letter: 'It has happened. The paviours have laid stones, for an entire morning, on their knees. Now they cannot get up, and they are very proud and very loud about it. I have put the ale on the floor. That cannot be a lasting answer.',
    thanks: 'They stand. They stand and look at what they have done, and it is nearly a whole square metre.',
    best: 'They got up without a groan and went straight back to work. I had to sit down. Somebody ought to write it on a wall.',
  },
  marta24: {
    letter: 'The singer with the duck has come back, and the duck has grown to ninety verses. He practises lying down. The rooms on both sides of him are full of people who also lie down, and do nothing else. Could you help all of them at once?',
    thanks: 'He dropped off in verse eleven. Somebody has carved the date into the doorpost.',
    best: 'The whole inn slept until ten, the singer, the guests, and the cock. He says that he dreamed a better ending. We have asked him to keep it to himself.',
  },
  marta25: {
    letter: 'The carter builds something in the shed, by night, with my good saw. He has splinters in all ten fingers and says that it is a trough. It has curved feet. I have been in this trade for thirty years, and I have never seen a trough that rocks.',
    thanks: 'The splinters are out. He has begun to paint small cabbages on the trough. I look the other way, so hard that it hurts.',
    best: 'His hands are whole, and the thing is finished. It rocks at a breath. The cook found it, and then they both sat in the shed for a long time. I took the soup off the fire myself.',
  },
  marta26: {
    letter: 'The cook is well, everything is as it should be, and the carter has not shut an eye for nine nights. He lies there and listens whether she breathes. She does. She breathes at him quite sharply by now. Make it a good one, for a very large and very frightened man.',
    thanks: 'He slept like a sack of flour. She lay awake then and listened to him. They take turns, it seems.',
    best: 'He slept through the thunder, the bell, and the horse. When he woke he had a beard and a plan. The plan is another cradle, to be on the safe side.',
  },
  marta27: {
    letter: 'She is here. She has the carter\'s ears and the cook\'s opinion of soup, and her name is Margaret. We have told the cabbage. The whole village comes to look, and half of them have hands like rasps. Nobody touches that child before he has been buttered with your balm.',
    thanks: 'Forty people, and all of them soft as butter. Bram held her. He did not breathe until he had given her back.',
    best: 'Not one scratch, and she smells of comfrey and pie. She took hold of my finger, and that is why this letter is so late. I had only the one hand to write with.',
  },

  /* Elsa goes on: seven black seeds, a mint that makes plans, and labels that write themselves. */
  elsa21: {
    letter: 'Seven black seeds want seven holes, and each hole wanted to be dug by hand. The spade was not good enough for them. I have been on my knees for three days, and my knees have now asked for a word with me. You learned the balm from me. Let us see what I was good for.',
    thanks: 'It is my own recipe, and I had no idea how well it works on me. I shall raise my prices.',
    best: 'Smooth as a pebble, and not one lump in it. I showed it to the mole. He has knees as well, one forgets that.',
  },
  elsa22: {
    letter: 'The mint whispers at night. It is only the leaves, I know that. But it whispers in the direction of the vegetable bed, and in the morning the leeks look guilty. I lie there and listen for words. I should stop that before I hear one.',
    thanks: 'I slept, and heard nothing. The leeks have moved a little to the left. I have decided not to notice.',
    best: 'Nine hours, like a stone in a brook. When I got up, the mint stood to attention. I think it had been worried.',
  },
  elsa23: {
    letter: 'All my labels have run in the rain. What used to say POISON now says POSY, and what used to say POSY says nothing that I would trust. I must write everything new before somebody makes tea. The black kind, please, that stays where one puts it.',
    thanks: 'Everything has its name again. Two of the jars were surprised, and so was I.',
    best: 'It bites into the paper and does not let go. I held a label under the pump, for fun, and then the pump wanted one too.',
  },
  elsa24: {
    letter: 'All seven seeds have come up, in one night, and each of them leans another way. I sit with them in the evening, and then the owl sits with me, and at some point it is four in the morning and we are all looking at each other. Somebody has to begin with sleeping.',
    thanks: 'I slept. The owl did not, but she kept count of the leaves for me. There are forty.',
    best: 'I slept, the owl slept, and in the morning the seven were leaning on each other like old friends. So that is what they were looking for.',
  },
  elsa25: {
    letter: 'I am writing it all down: what the garden likes, what it only pretends to like, and what one must never say in front of the parsley. It is meant for whoever comes after me. Not soon. But the paper is good, and your best ink would be better than anything I have to say.',
    thanks: 'Forty pages, and only two of them are about the mint. I had to be strict with myself.',
    best: 'It dries like night on snow. I turned back to the first page, and somebody had written YES under it, in black, in a hand that I know. The ink was still wet.',
  },

  /* Bram goes on: two nephews, one weathercock, and what lies in bed four. */
  bram21: {
    letter: 'Today the boys have learned what is sharp. That leaves only what is far away, and then they know everything I do. Four thumbs, and all of them bandaged with my good shirt. Elsa says that you make her balm now. I would like my shirt back.',
    thanks: 'The thumbs are well. I got the shirt back in small pieces.',
    best: 'Healed so fast that they went and learned it again, to be sure. I have hidden the chisels in the turnips.',
  },
  bram22: {
    letter: 'The weathercock squeaks. Only when the wind comes from the hills, and only at three in the morning, and only in my ears. Aldous hears nothing. I made that bird. I know what he means by it. Until I can get up there, give me something so that we do not have to talk.',
    thanks: 'I slept right through him. He looks a little hurt.',
    best: 'I slept so deeply that I dreamed I was up there and he was in my bed. We both had a point. I shall oil him all the same.',
  },
  bram23: {
    letter: 'A cart horse has stood on my foot. She did not mean it. She thought about it, and then she stood there a while longer, because it was warm. I hop. A smith who hops frightens the customers, and the iron does not take him seriously.',
    thanks: 'I can stand on both again. I have shown it to the horse, politely.',
    best: 'The foot is better than the other one now. I have thought of asking her about the left.',
  },
  bram24: {
    letter: 'A hare comes at night to bed four. I have sat up for a week to have a word with him. He sits on his side of the fence and I on mine, and he has more patience. Then I hammer all day with my eyes shut. The boys say that one hears it. Something for all three of us.',
    thanks: 'We slept, all three. The hare has eaten the sign that says BEDS. That was the least good part of the garden anyway.',
    best: 'I slept until the sun was on my nose, and beside me on the bench sat the hare, and he slept too. I have not told anybody. I am telling you.',
  },
  bram25: {
    letter: 'The boys have made their first nail. It took both of them a week, and it is a ring. They want to make a second, to match. Their hands look like a map of the hills. I would say stop, but they whistle while they do it, and I have forgotten how one says that.',
    thanks: 'Their hands are whole, and the second one looks like the first. That is harder than it sounds.',
    best: 'They made a whole chain, eleven links, from pure high spirits. I have hung it where the customers can see it, and I stand beside it, by chance.',
  },
  bram26: {
    letter: 'My sister has come for the feast, and she snores. I had always thought that it was me. The tongs fall off the wall. Tobias has sent word that his bowls are walking about. At dusk, please, and one for her and one for whoever is nearest.',
    thanks: 'Quiet. So quiet that I got up to see if she was well. She threw a boot.',
    best: 'She slept like a lamb and told everybody that my smithy is a restful place. I have asked her for that in writing.',
  },
  bram27: {
    letter: 'The day of the harvest fair, and we carry the anvil to the green, for the contest. Whoever lifts it wins a ham. Nobody lifts it. But all of them try, and in the evening they stand before my door, crooked as old nails. I would like to be ready for them, from early on.',
    thanks: 'All straight again. The ham stays with me, as it does every year. I am beginning to think that is what they are angry about.',
    best: 'The miller\'s wife lifted it. With one hand, and in the other she had the pie. I have the feeling that I now understand about the turnips.',
  },

  /* Tobias goes on: a swan in the window, a girl with a duck, and a letter with six beginnings. */
  tobias21: {
    letter: 'One does not think about it, but glass is made with the lips. Mine are now like the crust of a loaf. I can say neither swan nor window, and those are the words I use most. Something soft, please, and clear if possible. I shall wear it where people can see it.',
    thanks: 'I can say it all again. I have been standing at my door since, and saying it.',
    best: 'So soft that the next bowl came out as thin as a thought. It broke when somebody admired it. I do not blame them.',
  },
  tobias22: {
    letter: 'I cannot sleep for looking at the swan. By moonlight he is even better. I go down, I look, I go up, I wonder if I have seen it properly, I go down. The stairs have begun to shine. My aunt says that this is not love, it is draughts.',
    thanks: 'I slept. In the morning he was still there. I had not expected that of him.',
    best: 'I slept and dreamed that he had flown. Then I came down, and a feather lay on the sill. It was from a pigeon. I am almost sure.',
  },
  tobias23: {
    letter: 'People keep asking what the swan costs. I would like a sign that says he is not for sale. It should be large enough to be read, but not so large that one looks at the sign. And it must not run in the rain, or he will be for sale after all.',
    thanks: 'The sign hangs. Now they ask what the sign costs.',
    best: 'Black as the inside of a boot, and not one letter has moved, in all this rain. Two people came only for the lettering. I showed them the swan as a comfort.',
  },
  tobias24: {
    letter: 'My aunt has come to live with me until the furnace is mended. She has looked at the swan, for a long time, and then she asked where his feet are. I have pointed out to her that he is swimming. I pointed so often that my elbow is swollen. The balm is for the elbow. For the rest there is no cure.',
    thanks: 'The elbow bends. She has knitted him a pair of feet.',
    best: 'Good as new. And last night I found her in front of the window, with a candle. She said that she had lost a stitch. She was smiling at him.',
  },
  tobias25: {
    letter: 'I wish to write a letter to somebody two doors along, who sews. It is only about buttons. I have begun it six times, and each time the ink was too pale for what I meant, or I was. Give me the kind that one cannot take back.',
    thanks: 'It is written. I pushed it under the door and it came out on the other side. I have pushed it again.',
    best: 'There came an answer, in a very neat hand. It is also only about buttons. It is three pages long. I have had it framed, behind my best glass.',
  },
  tobias26: {
    letter: 'The girl with the duck may blow her first real glass tomorrow. She has told everybody, and the duck, and the well. Now she cannot sleep, and I had already forgotten that one can be so glad of a thing. I find that I cannot sleep either. It must be the draught.',
    thanks: 'She slept. It is a bubble with a foot. She calls it a cup, and I drink out of it every day.',
    best: 'She slept until noon, came in, and blew a neck. A real one, on the first try. I went out and looked at my flowers until my face was in order again.',
  },
  tobias27: {
    letter: 'The furnace is new, the floor is new, and the whole wall behind it as well. We carried every stone in by hand, and by hand I mean by mine, and those of my helpers, and one tailor\'s, who insisted. Ten sore hands. I counted twice, and one pair is really very fine.',
    thanks: 'All ten are well. The furnace burns, and it is warmer in here than it has ever been.',
    best: 'They healed overnight. I am sorry for it, in one case. One had to hold still and be looked after, and one did it very nicely.',
  },

  /* Rowan goes on: spectacles, a long letter about buttons, and a coat for somebody who is far away. */
  rowan21: {
    letter: 'Since I have had the glasses, I see how often I prick myself. It used to be a surprise, and now I can watch it coming. My fingers look like a pincushion that has given up. A small pot, please, and no scent. The wool remembers everything.',
    thanks: 'All healed. I now sew so carefully that I am always the last to finish. I also begin before everybody else.',
    best: 'Like new. I have looked at each finger through both glasses. The left one is a good glass, I must say. Somebody has taken great trouble.',
  },
  rowan22: {
    letter: 'I found my order book, and with the glasses I can read it for the first time. It is not an order book. It is the baker\'s. That explains the trousers. I want to begin a new one, in very black ink, and to write as if my aunt were looking.',
    thanks: 'Everything is written down properly now. The baker has his book back, and I have forty loaves on order.',
    best: 'It stands on the page like a good black seam. I wrote the name of a glassblower in it, to try it out. Several times. In different sizes.',
  },
  rowan23: {
    letter: 'There is a moth in my workshop. I have not seen it, I only see where it has been. So I sit up with a candle and wait, and the moth waits until I nod off. In the morning I have one more hole and one night less. I would like to give it a fair chance and sleep.',
    thanks: 'I slept, and it came and ate the baker\'s trousers. I regard the matter as settled.',
    best: 'I slept so well that I forgave it. I have left it a sock. In the morning the sock was gone, all of it, and folded.',
  },
  rowan24: {
    letter: 'The new robes are lovely, and they scratch. The choir has not complained. They have only begun to sing with their shoulders. I have now lined every collar, but the necks are red as beets, and on Sunday the bishop will be there. He sits very near.',
    thanks: 'They sing with their mouths again. The bishop kept time with one foot.',
    best: 'Smooth as cream, all eleven necks. The tenor has asked if one can also put it on the voice. I said that he should try it.',
  },
  rowan25: {
    letter: 'A letter came to me, about buttons. I have answered it. Then there was an answer to that, and so on, and by now we are both out of buttons, out of paper and out of ink. I can get paper. It would be a pity to stop just now. It was about to become interesting.',
    thanks: 'We are writing again. It is about hooks and eyes now. He understands a great deal about eyes.',
    best: 'So black, and so clear, that I can read it without the glasses. I did not tell him. He had just written that they suit me.',
  },
  rowan26: {
    letter: 'I have a coat on the table, for your master. Aldous had his measure from an old laundry list. Four countries and a goat, it must be a warm one. I sew on it every night, and when I lie down I sew on in my head, and there I always run out of thread. Something good, please.',
    thanks: 'I slept without a needle in my hand. The coat has got on quite well without me. I had finished it, it turned out.',
    best: 'Ten hours, and in the morning I knew what was missing. A pocket on the inside, exactly as large as a book. He knows why.',
  },
  rowan27: {
    letter: 'I shall be asked to dance at the harvest fair. I do not know that. I only sew the jacket that he is going to wear, and there was a note in the pocket, for practice. My feet have not danced in years, and they have told me so. Your finest, please. It is not for me, it is for his feet, when I step on them.',
    thanks: 'We danced. I stepped on him nine times. He said that he had counted only eight, and that one of them was the music.',
    best: 'Not one false step, all evening. People say that we shone. That was the lantern, it was his. But we stood very close to it.',
  },

  /*
   * The two of them, and what lies on her counter. This leads to a certain morning in the square, and a few letters come after it.
   * Tobias left two small round glasses at Rowan's and ran. She has perfectly good eyes, and looks after the glasses, for whoever forgot them.
   */
  tobias31: {
    letter: 'Nobody has come for two small round glasses that somebody left at Rowan\'s. I know it because I go past there, to see that nobody does. I always carry my large shears, so that it looks like an errand, and every time it has rained on them. Now they have rust, and so has my excuse. The clean kind, please.',
    thanks: 'The shears are bright. I have been past again. Her shutters were closed, at noon, and there was a light behind them.',
    best: 'They are so bright that I could see her window in them, behind me, without turning round. There were two small moons in it. They were reading.',
  },
  tobias32: {
    letter: 'In the evening somebody sits on the bench over there and looks at my furnace. Not at the swan. At the furnace. For three days I have blown nothing but blue, because then she leans forward. I am hot and cold by turns, and I have combed my hair. Is that a fever? One bottle, please. I would like to be sure that it is not.',
    thanks: 'It was not the fever.',
    best: 'I am in perfect health. That is bad news. I have combed my hair again, it did not help, but I wanted you to know how things stand.',
  },
  tobias33: {
    letter: 'I would like something blue to grow under my window. Not for me. One can see the bed quite well from a certain bench, that is all. I have sown cornflowers. So far they are green, and there are two of them. They look at me as if I had asked them something.',
    thanks: 'They are up, and they are blue. Somebody has stopped in front of them and said: what a lovely lavender. I said yes.',
    best: 'Such a blue! Somebody came across the square, bent down until her nose was yellow, and said nothing for a long time. I have watered the same spot nine times since.',
  },
  tobias34: {
    letter: 'Rowan has sewn me a pair of gloves, against the burns. She had to measure my hands for it, and I held still. My aunt says that she has not seen that since I was four. Now I cannot wear them, or they will get holes. So I go on burning my fingers. Something soft, please, and a lot of it.',
    thanks: 'All ten of them are well. The gloves lie in the window, beside him. People ask what they cost, too.',
    best: 'Like new. I have now put the gloves on, for Sunday. I could not pick up anything all day. It was the best Sunday that I remember.',
  },
  tobias35: {
    letter: 'I need good black ink for a note. It is to lie beside something that nobody has asked for, and it is to say that whoever finds it may keep it. Nobody must know who has written it. I shall write with my left hand. I have practised. It looks as if a hen had an opinion.',
    thanks: 'It is written, and it lies there. I have read it four times through the window. One can hardly tell that it was me.',
    best: 'So black that even the hen looks learned. She has read it. She held it so close that there is now a little ink on her nose, and I am not allowed to know about that.',
  },
  tobias36: {
    letter: 'Every evening I put two cups on the table. I live alone. My aunt has asked who the second one is for, and I said, for the first one, so that it has company. She went out and I heard her laugh in the yard. I have not slept since. Something for the night, please.',
    thanks: 'I slept well. In the morning there were two cups on the table. One of them had been washed. It must have been my aunt.',
    best: 'I slept like a stone. I have made a third cup, for my aunt, so that it does not look so pointed.',
  },
  tobias37: {
    letter: 'Rowan needs a window. She says that hers has got dark over the years. I have looked at it, it is only very dirty, but one cannot say that. So I am making her a new one, as clear as I can. The iron strips that hold the panes are red all over. The clean kind, please, or she will think that it is evening.',
    thanks: 'The window is in. She said that the days are getting so much brighter. They are getting shorter.',
    best: 'It is in, and one does not see it. She put out her hand to feel if it was open. Then she stood there and looked at the well. I do not think that she had ever seen the well.',
  },
  tobias38: {
    letter: 'Rowan says that my windows are not clean. She can see it from over there now. She can see everything from over there now! I have been polishing since Tuesday, and I sing while I do it, and she can hear that as well. The iron round the panes ought to shine, too, if somebody looks at it.',
    thanks: 'Everything is clean. She has found a spot. She came over to show me where. It took all afternoon.',
    best: 'It shines, and she has not found one single spot. So I have made one, in the corner, quite low down.',
  },
  tobias39: {
    letter: 'I have a cold, and so has she. We sat outside too long yesterday, because I was telling her the names of the stars. I do not know any names of stars. I made them up. One is now called the Ladle, and one is called Bram. One bottle between us will do, please, and we shall share the spoon.',
    thanks: 'We are both well. She has asked where the star is that I called Rowan. I had not said that aloud.',
    best: 'Well again, both of us, in one night. We have found eleven more. We are running out of people.',
  },
  tobias40: {
    letter: 'In the evening I hold the wool for her, and she winds it. One has to keep both hands up and quite still. I can do it! For hours! Only my shoulders do not know yet that they are happy. Something for the shoulders, please, and do not tell her, or she will give me smaller skeins.',
    thanks: 'They have stopped complaining. She has wound a ball as large as a pumpkin, and we have begun again from the other end.',
    best: 'So soft that I could hold the wool until midnight. It was very late when we noticed that it had been finished for some time.',
  },

  /* Rowan and the same two glasses, seen from the other side of the counter. */
  rowan31: {
    letter: 'I must explain something, since you are discreet. I only keep those two small glasses for whoever forgot them. One has to make sure from time to time that they still work. I do it in the evening, behind closed shutters, until the candle is gone. There is a draught. I now have a fever, and it has nothing to do with my eyes, which are perfectly good.',
    thanks: 'The fever is gone. The glasses still work. I have made sure.',
    best: 'I am well, and last night I finished a whole sleeve. It has an inside and an outside. I had always wondered about that.',
  },
  rowan32: {
    letter: 'I have looked at my blue, through the glasses, only to test them. It is not sky. It was never sky. It is a very good pond. But late last night I saw the right one. It was over there in the furnace light, on a glass that had stopped being fire and was not yet cold. It lasted one breath. Now I know where to look. Please give my woad everything that you have.',
    thanks: 'It is nearer. I sat on the bench with a thread in each hand, and compared. The glassblower waved. I told him that I was counting the roof tiles.',
    best: 'That is it. It lies in the vat and breathes. I have dyed only one ribbon with it. I was afraid to ask for more.',
  },
  rowan33: {
    letter: 'I have come to a decision. Whoever forgot two small glasses on my counter must miss them. So I shall put them on, outside, in broad daylight, where he can see them, and he can say something. There is a rivet between the two that has a spot of rust. If one is going to be looked at, one would like to be bright. They also slide. I have a ribbon that would hold them. It is blue.',
    thanks: 'The rivet is clean, and the ribbon holds. Tomorrow, then, if the weather is fine. Or if it is not.',
    best: 'It shines. I have tried them on before the mirror, and I saw who was standing there. She looked quite friendly. Tomorrow, then.',
  },
  rowan34: {
    letter: 'The glassblower burns a hole in every shirt that he owns, and I close it. We have been doing that since spring. By now there is more of my work in those shirts than of his. I have used up all my small needles on him, and the large ones have rusted from being offended. A clean start, please.',
    thanks: 'All bright, and I have mended the green one. The patch has the shape of a duck. He says that it is a swan. It was an oval.',
    best: 'They went through the linen like a thought. I had finished the last shirt before I noticed that there was no hole in it.',
  },
  rowan35: {
    letter: 'Beside the two glasses there was a note this morning. It says that whoever finds them may keep them. It is written by a hen, as far as I can judge. I would like to answer, politely, in good ink, and to leave the answer in the same place. One does not know what a hen expects.',
    thanks: 'The answer has been fetched. I had written: many thanks, they are being well looked after. Now there is a feather lying there. It is from a goose, but I appreciate the effort.',
    best: 'It looked so handsome in this black that I wrote a second page. I may have told the hen a few things that I had not told anybody. She is a very good listener.',
  },
  rowan36: {
    letter: 'From my bed I can see the glow of the furnace on the ceiling. It breathes. It gets brighter, then somebody drops something, then it gets darker. I have always gone to sleep by it. But since I can see it clearly, I lie there and watch. Something for the night, please. Only for the eyes. The rest of me is quite content.',
    thanks: 'I slept. In the night something fell over there and broke, and I turned round and went on sleeping. One gets used to people.',
    best: 'I slept, and dreamed of that blue. It was sitting on the edge of the bed. When I woke up it was only the furnace, but it was there.',
  },
  rowan37: {
    letter: 'Whoever wears something on his nose that does not belong to him gets two red spots there. I speak in general. They look as if somebody had pinched me on both sides at once, and three customers have asked. A small pot of balm, please. I shall say that it is for my thumbs.',
    thanks: 'The spots are gone. Only the glassblower has noticed that they are no longer there. He was the only one who had not asked.',
    best: 'So smooth that everything slides off my nose at once. I have sewn two scraps of kid leather on it, no larger than a lentil each. I mean, on something.',
  },
  rowan38: {
    letter: 'Now everybody wants that blue. The choir, the inn, a lord who has heard of it through a hedge. They shall have it. But the first cloth out of the vat is not for sale. It will be a scarf, and a very long one, because he never stands still while I measure. The woad is tired. So give it courage, please.',
    thanks: 'The vat is awake, and the scarf is on his neck. It goes round four times. He has only set fire to one end.',
    best: 'All of it sky, from the first ell to the last. He wore it to the well and back, and the whole village found that it needed water.',
  },
  rowan39: {
    letter: 'Nobody had told me about the stars. I had always taken them for one large pale thing, and thought that people made too much of it. Then somebody took me by the sleeve and out into the square, and there they were, all of them single. I stood there until midnight with my head back, and now it will not come forward again. Balm, please.',
    thanks: 'My neck is where it was. I have gone out again, but this time I took a chair.',
    best: 'As good as new, and I have used it at once. There is a small one just above your chimney. I thought that you ought to know.',
  },
  rowan40: {
    letter: 'I am writing down all my patterns, so that I can find them again. While I was at it I came upon the page where I first tried your ink, and there stands a name. In different sizes. I shall leave it there. But the page after it is still empty, and I would like to put something on it that is not a sleeve. The best that you have.',
    thanks: 'It is one line. It is not about buttons.',
    best: 'It is one line, and it stands there as if it had been cut out. I showed it to him. He read it, and dropped a jug, and we both looked at the pieces, and they were all blue.',
  },

  /* Brother Aldous goes on: no ink, a novice who walks at night, and the last page of the nineteenth book. */
  aldous21: {
    letter: 'We have run out of ink. The last of it went into a sermon on thrift. A monastery without ink is only a cold house with good singing. Our recipe was borrowed, by your master, naturally. But Elsa knows where the oak galls lie, and what the iron does to them. Would you ask her? I shall write smaller until then.',
    thanks: 'I have written the word Amen, only to see it dry. Then I sat there for a while. Thank you.',
    best: 'It turned black before my eyes, like a night that makes up its mind. Pip has put his whole sleeve in it. We are all very happy.',
  },
  aldous22: {
    letter: 'Pip is learning to copy. He has a fine round hand, and he leaves nothing out, and that is the trouble. He copied the fly. He copied the stain, and the name of the man who made the stain. We are at page two, and the bottle is empty.',
    thanks: 'He has finished a whole psalm, and the fly in it is really very well done.',
    best: 'The letters stand there like monks in the choir, straight and black and nearly awake. I have told him so. He copied that as well.',
  },
  aldous23: {
    letter: 'Our novice walks in his sleep. Last night he shelved forty books, with his eyes shut, and all of them correctly. By day he cannot find his own shoes. I am of two minds, but he has now begun to carry the ladder. At night, please, before he gets to the top shelf.',
    thanks: 'He slept in his bed, all night. I have had to put the rest of the books away myself.',
    best: 'He slept without stirring, and at breakfast he told me where everything is. I have made him librarian of the lower shelves.',
  },
  aldous24: {
    letter: 'The mouse has walked through the open inkwell and then over a page of Saint Augustine. I have looked at it for a long time. It is not a stain, there are lines in it, and I believe that it is an objection. I would like to give her clean ink, and see how she goes on.',
    thanks: 'She has walked over two more pages. It is a very fair summary, but she leaves out the grace.',
    best: 'In good black ink one can see it clearly. She has underlined a passage. I have read it forty times in my life, and never once noticed it.',
  },
  aldous25: {
    letter: 'It is called the scribe\'s thumb, and it is a noble complaint. It swells, it burns, and it points at things by itself. In the middle of the prayer for the mayor it pointed at the mayor. He has asked what I meant. Please help me before Sunday.',
    thanks: 'It points only where I want it to. The mayor has been pointed at in a friendly way.',
    best: 'Cured in one night. I miss it a little. It was so often right.',
  },
  aldous26: {
    letter: 'The page about the blue flower is fading. When I found it I could read every word, and now there are only the words that one already knew. I must copy it while the light is good, and the ink has to outlast me, Pip, and probably the roof. Your cleanest, please.',
    thanks: 'It is saved. I left out nothing, not even the ring of the mug. I think that it belongs to the text.',
    best: 'As I wrote the last line, the old page turned quite white, like somebody who may finally sit down. The new one smells of wet boots. I have stopped asking.',
  },
  aldous27: {
    letter: 'I have read the eighteen books that came back, all of them, in order, and they are one story. And the end is in the nineteenth. I lie awake and invent endings, and Pip lies awake because I invent them aloud. In the last one everybody was a pumpkin. Help us both.',
    thanks: 'We have slept. In the light of day the pumpkins were not so bad.',
    best: 'I slept, and dreamed the ending, and it was perfect. I woke up and wrote it down at once. It says: do not forget the milk.',
  },
  aldous28: {
    letter: 'I am writing to your master about the book. A first letter was too friendly, a second too short, and the third had a stain on it that looked like tears. It was soup. I shall now write a firm letter, and I shall need a good deal of ink for the polite parts.',
    thanks: 'It has gone off, with the goat. It is nine pages long. The word please occurs on all of them.',
    best: 'It looked so splendid, in this black, that I nearly kept it. Pip has made a copy. And a copy of the goat.',
  },
  aldous29: {
    letter: 'We have carried the whole library outside, to dust it, and in again before the rain. Four thousand books. Nobody has complained. They only lie on the floor, in rows, in alphabetical order, and hum. I would like to have them upright again by the morning prayer.',
    thanks: 'All of them stand, and all of the books as well. We are missing one brother under M. He has turned up under N.',
    best: 'They got up as if they were twenty. Brother Anselm has done a handstand. He is eighty-one. We have agreed that it was a vision.',
  },
  aldous30: {
    letter: 'The nineteenth book has come. With the goat. The last page is empty, and in the margin your master has written: this one was never mine to finish. So we have thought about it, the whole village has, and we would like to write down who came through his door with a key and three letters. It ought to be your best.',
    thanks: 'It is written. It is only one page, for the time being. There is a good deal of room below it.',
    best: 'It is written, and it will never fade. Everybody has signed: Marta with a stain, Bram with a hammer, the mouse in person. Then we turned the page. There are a hundred more, and all of them are empty. We think that he counted them.',
  },

  /* And the nobleman, who has heard of all this. */
  lord21: {
    letter: 'We sleep badly, for we are too important. Affairs of state walk through our head in heavy boots. Send us sleep, and let it be heavy. (It was cheese. I have locked the cheese away, but he has found the key. The steward.)',
    thanks: 'We slept, and the state is still there. We are astonished. (So am I. I slept as well, on a chair, for the first time in years. The steward.)',
    best: 'We slept for eleven hours and ruled better than ever. (It was the quietest morning since he was born. The household lit a candle for you. The steward.)',
  },
  lord22: {
    letter: 'We are writing our memoirs, in nine volumes. The first is about our birth, at which we were present. Send ink, a great deal, and as dark as our youth was. (He was a cheerful child. He had a goat. I think that it is the same one. The steward.)',
    thanks: 'Volume the first is finished. It ends with our first word, which was us. (It was goat. The steward.)',
    best: 'What a black! Our signature alone fills a page. (He has written one kind thing about me. It is on page forty. I have read it only a few times. The steward.)',
  },
  lord23: {
    letter: 'Our likeness in the hedge has suffered in the wind, and we suffer with it, at the same places. We both demand to be rubbed with balm. We shall hold still. The hedge has been told to. (Please send enough for the hedge. He checks. The steward.)',
    thanks: 'We feel leafier. (The hedge has a very good complexion. The thrush slid off. The steward.)',
    best: 'We are smooth, supple, and evergreen. (He went for a walk without his chair. He came back with a daisy and gave it to the cook. Nobody has spoken since. The steward.)',
  },

  /* Short notes, for whoever has told every story. They may come again. */
  martaFever: { letter: 'Somebody always has something, and he always comes to me with it. You know what I need. M.', thanks: 'It arrived in time, as always. There is soup for you.', best: 'You spoil us. There is soup, and there is pie.' },
  martaRust: { letter: 'Pans again. I would say that it is the last time, but we both have eyes.', thanks: 'Clean pans, quiet kitchen. Thank you.', best: 'They shine more than my guests do.' },
  martaTonic: { letter: 'The garden behind the inn is asking after you. In its way, by drooping.', thanks: 'It has straightened up and behaves.', best: 'Even Margaret has grown again.' },
  elsaTonic: { letter: 'The beds have eaten everything. I am proud of them, and I need more. E.', thanks: 'They say thank you. I translate freely.', best: 'I heard them grow. One does, if one stands still.' },
  elsaFever: { letter: 'My shelf is empty, and the wind has turned. You know what comes after that.', thanks: 'My shelf is full, and my mind is easy.', best: 'So clear that I put it in the window, only to look at it.' },
  elsaRust: { letter: 'I left something out in the dew. I will not say what, and I will not say again.', thanks: 'Nobody has noticed. Bless you.', best: 'It is better than before the dew. I may leave out something else.' },
  bramRust: { letter: 'Iron comes in red and has to go out grey. That is the trade. The usual. B.', thanks: 'Good stuff. My elbow thanks you as well.', best: 'You make it look easy. I tell people that it is not.' },
  bramFever: { letter: 'The man that I know is ill again. He still says that he is not.', thanks: 'He is well. He says that it still tastes of tree.', best: 'He has got up and is whistling. I had to ask him to stop.' },
  bramTonic: { letter: 'It is about the vegetable. You know which. Burn this letter.', thanks: 'It is doing well. We do not speak of it.', best: 'We shall see about that river.' },
  tobiasRust: { letter: 'A spot on the pipe, a freckle in the glass. I cannot sleep. Please.', thanks: 'Clear again. I have slept, and dreamed of something with a neck.', best: 'So clean that I can hear the light go through.' },
  tobiasFever: { letter: 'Am I hot, or is it the furnace? I have asked it. It says that it is me.', thanks: 'It was me. We have made up.', best: 'Cool as a window in the morning.' },
  rowanRust: { letter: 'The needles are holding hands again. It is touching, and I cannot sew with it.', thanks: 'All single, and all sharp.', best: 'I saw each one of them shine. I like to mention that I saw it.' },
  rowanTonic: { letter: 'The woad is hungry, and I have promised somebody a blue scarf.', thanks: 'The scarf is on its way. It is blue. I looked twice.', best: 'Such a blue. I have put a little aside for you.' },
  aldousFever: { letter: 'Pip has been kind to the sick again. The usual result, and the usual request.', thanks: 'He is up, and already on his way with the soup.', best: 'Well in an hour. He calls it a miracle, and I let him.' },
  aldousTonic: { letter: 'The saint\'s tree is tired. So was the saint, towards the end. A little help, please.', thanks: 'It has put out new leaves. Pip has been told to stay on the ground.', best: 'It blossoms, out of season and without permission.' },
  martaSleep: { letter: 'A full house, and all of it awake. You know how it is. You know what helps.', thanks: 'Not a sound until breakfast. There is soup for you.', best: 'They slept so long that I got breakfast to myself. There is pie.' },
  martaBalm: { letter: 'Hot pans, cold water, and hands in between. The usual pot, when you have a moment.', thanks: 'Better already. The pans send their regards.', best: 'Like velvet. I have shaken hands with everybody, just because.' },
  elsaInk: { letter: 'Rain again, and again my labels are swimming. A little of the black, if you would.', thanks: 'All the jars know who they are again.', best: 'So black that even the nightshade was impressed.' },
  bramBalm: { letter: 'Sparks, boys, thumbs. I will not go into it.', thanks: 'Everything back on, everything works.', best: 'So good that they do it on purpose now. I have had a word with them.' },
  tobiasInk: { letter: 'The sign in the window has been read so often that it has got thin.', thanks: 'One can see it again from the well.', best: 'Even the swan looks round at it.' },
  rowanBalm: { letter: 'Long seams, short winter days. My fingers would like to see you.', thanks: 'They are in one piece, and so is the coat.', best: 'Fit for silk. I have bought some, only to feel it.' },
  rowanSleep: { letter: 'I am counting stitches again, in bed, in the dark. I am at nine thousand.', thanks: 'I stopped at four. Four stitches, not four in the morning.', best: 'I dreamed of nothing at all. It fitted perfectly.' },
  aldousInk: { letter: 'Pip has reached the Book of Numbers. You can imagine what that takes.', thanks: 'He has counted it. There was enough, to the drop.', best: 'Page after page, black as a good conscience is not.' },
} satisfies Record<LetterId, LetterText>

interface Manner {
  /** Put before the thanks when an order was late. A little teasing, never a reproach. */
  late: readonly string[]
  /** Put after the thanks when it came at the hour that was wished for. */
  kept: string
  /** Read in the Ledger when nobody had begun, and somebody made do without. */
  gone: string
}

export const manners: Record<PersonId, Manner> = {
  marta: { late: ['There you are. I had begun to set a place for you.', 'Good things take time. This one took mine as well.', 'I told everyone that it would come. I told them several times.'], kept: 'And just at the hour I hoped for. That deserves a little more.', gone: 'Marta made do with cold cloths and good advice. She sends her best.' },
  elsa: { late: ['I have waited for slower things. Most of them were trees.', 'It came. The snail with the letter must have run.', 'I had already knitted something. It was going to be a scarf, and it became a blanket.'], kept: 'And at exactly the right hour. The plants noticed.', gone: 'Elsa found another way. She says that the garden forgives quickly, and so does she.' },
  bram: { late: ['Late, but it came. I have hammered a calendar for you.', 'I was not worried. I only looked at the road all day because I like the road.', 'I had forgotten that I needed it. Then I saw it, and I needed it again.'], kept: 'And right on the hour. I like a man who can hear a bell.', gone: 'Bram took sand and swore at it. It is all right now, and so are you two.' },
  tobias: { late: ['One does not hurry quality. One does look out of the window, though. Often.', 'It is late, but it is very clear. I forgive clear things.', 'My aunt says that you are late. I say that she has never blown a swan.'], kept: 'And just when the light was right. You have an eye for it.', gone: 'Tobias polished it himself, for two days. He says that it was good for his soul.' },
  rowan: { late: ['You are late. I have let out the week a little at the seams.', 'It took so long that the fashion changed. Luckily it changed back.', 'I looked for you every day. I may have waved to a tree.'], kept: 'And punctual to the stitch.', gone: 'Rowan has sewn a patch over the matter. One hardly sees it.' },
  aldous: { late: ['Late, but I have spent the time in prayer, and some of it was about you.', 'The scribes write that patience is a gift. I have now been given a good deal.', 'I thought that you were lost. I looked you up under L.'], kept: 'And at the very hour. I have made a note of it in red.', gone: 'Brother Aldous has let it rest. He bears no grudge, he has looked it up.' },
  lord: { late: ['We waited! We! (He enjoyed it. He had a chair brought. The steward.)', 'This is late. We have been angry since Tuesday. (Since an hour ago. He forgot. The steward.)'], kept: 'At the very hour that we commanded! (He is telling everyone. The steward.)', gone: 'His lordship has lost interest. (Thank heaven. No hard feelings. The steward.)' },
}

/** What the nobleman adds in the morning, when he has slept on it. One for each hour in WHIMS. */
export const whims: readonly [string, string, string, string, string] = [
  'P.S. We have slept on it. It is to be at dusk. Mornings are for people who work. (Only if it suits you. The steward.)',
  'P.S. We were awake at dawn, and it was charming. Let it be dawn. (He fell out of bed. The steward.)',
  'P.S. By day, in full light! We have nothing to hide. (He has a new coat. The steward.)',
  'P.S. By night. It has more dignity. (He is afraid of the dark and wants company. The steward.)',
  'P.S. In the evening, then, and that is final. (It is not. The steward.)',
]

/** The wish for an hour, as it stands under a letter. */
export const wishes: Record<DayPart, string> = { dawn: 'best at dawn', day: 'best by daylight', evening: 'best in the evening', dusk: 'best at dusk', night: 'best at night' }

/** Below a letter that asks for dark glass: where the bottle will stand. */
export const darkGlass: Record<PersonId, string> = {
  marta: 'P.S. Dark glass, if you have some. It stands on my windowsill, and the sun drinks it before we do.',
  elsa: 'P.S. In dark glass, please. It has to stand on the bench outside, and light makes it stupid.',
  bram: 'P.S. Dark glass would be good. It stands beside the forge, and that is light enough for two suns.',
  tobias: 'P.S. In dark glass, please! My window is all sun. I should have some myself. I had some. It fell.',
  rowan: 'P.S. Dark glass. My table stands in full light, for good reasons, and I do not move my table.',
  aldous: 'P.S. In dark glass, if it may be. The library has one south window, and everything on that shelf has gone pale, including me.',
  lord: 'P.S. In dark glass. Mine shall not be seen to be half empty.',
}

/** The village asks for a masterpiece. */
export const masterpieces: Record<Exclude<RankId, 'apprentice'>, { from: string; letter: string; accepted: string; again: string }> = {
  journeyman: {
    from: 'Marta, Elsa and Bram',
    letter: 'We three have talked about you, over Marta\'s pie. You are no longer a beginner, and somebody should say so properly. The old custom is a masterpiece: one bottle of each potion, and we are the judges. Take your time. We have pie.',
    accepted: 'We have tasted, poured and scrubbed, and we did not even have to argue. From today you are a Journeyman. Rowan has something for your head.',
    again: 'Not quite yet. What was good stays good, and we keep it here. Only the rest once more, whenever you like. Nobody is counting but Bram, and he has lost count.',
  },
  adept: {
    from: 'Tobias, Rowan and Brother Aldous',
    letter: 'The first three had their turn, and now we want ours. One of each, made as if somebody were looking over your shoulder. We shall hold it to the light, to the seam, and to the scriptures. No hurry. The scriptures are long.',
    accepted: 'Clear as glass, true to the thread, and nowhere forbidden. We have looked. From today you are an Adept.',
    again: 'It was close, and we say that as people who measure. What passed has passed. Send us the rest again when you feel like it.',
  },
  master: {
    from: 'Marta, Elsa and Lord Percival',
    letter: 'It is time for the third masterpiece. Lord Percival heard of it and has made himself a judge. We could not stop him. One of each, and very good, please. Not for our sake. He brings his own chair.',
    accepted: 'We agree, all three of us, and one of us has stood up from his chair for it. From today you are a Master.',
    again: 'Very fine, and still not all of it. What we have accepted, we keep. His lordship would like to judge again anyway. He has had such a nice time.',
  },
  grand: {
    from: 'the whole village',
    letter: 'We have written to your master, and he has answered on the back of a map: one of each, so good that there is nothing left to say, and then ask Elsa, Aldous and Bram if they can think of anything. So we ask. We have a bench ready, and we are in no hurry at all.',
    accepted: 'Nobody could think of anything. It was quiet for quite a while. Then Bram blew his nose. From today you are a Grand Alchemist.',
    again: 'We did think of something. It was very small, and we are sorry. What was perfect stays here. The rest whenever you like.',
  },
}
