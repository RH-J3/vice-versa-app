# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""Makes ui/wardrobe/tattoo-spots.json: where on the body each of the game's tattoos sits.

    gen_tattoo_spots.py [ART]        ART: the folder with the drawings (ui/art/tattoo)

The save and the shop say which part of the body a tattoo belongs to, not where on it. SEEN has the spots that were set by
eye, from looking at the tattoo on the characters in the game and turning the model until it matched. A design nobody has
seen on skin yet gets the usual place for its shape on that part of the body (usual()), the shop's own word for the place
where the item has one (names of the places: nosee-ink by NoseeMods, GPL-3.0).

A spot is a place on the chart of the skin, which is the same for both characters:
    L, R   their left and right arm. a: along it, 0 the fingertips, .15 knuckles, .35 wrist, .63 elbow, 1 the seam over the
           shoulder; b: round it, .1 the outer side and the back of the hand, .2 thumb side, .3 inner side, 0 or .4 behind
    T      the body. a: round it, .5 the middle in front, more is towards their left, 0 the spine; b: down it, .5 collar,
           .69 nipples, .9 navel, 1 the waist
    M, K   their right and left leg. a: round it, right leg .37 in front, .27 outside, .16 behind, left leg .63, .73, .84;
           b: down it, .2 crotch, .47 knee, .76 ankle
    H      the head. a: .5 the middle of the face, more is towards their left
    N      the neck. a: degrees round it from the front towards their left; b: metres above its foot
    C      the collar, laid on flat from the front. a: metres towards their left; b as N
then the size in centimetres (as high as "18", as wide as "-18", or both, "14x20"), a turn in degrees clockwise, and the
part of the picture it is (left, top, right, bottom, 0 to 1). A * in front: a sheet of small pieces that is worn spread
over a limb; it is cut into its pieces, and those are spread over an area of that size.
"""
import json
import math
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'engine'))
LIST = os.path.join(ROOT, 'ui', 'wardrobe', 'tattoos.json')
OUT = os.path.join(ROOT, 'ui', 'wardrobe', 'tattoo-spots.json')

# character, part of the body, drawing(s) | the spot(s) | the name
SEEN = """
j Back 2a6d20707036b868 | T 0 .74 43x49 | Battle Royale
j Back 61972ecf557511d6 | T 0 .745 47x50 | Ceremonial Mandala
j Back 96720078a15ba993 | T 0 .74 41x46 | Chained Three-Eyed Dog
j Back a155cda78334ce22 | T 0 .74 44x46 | Draconic Three-Eyed Dog
j Back 38681423bbd5b168 | T 0 .6 34x17 | Duval
j Back f8e79d7997399e02,3f4c195b1f17efc3 | T 0 .737 42x45 | Eagle & Snake
j Back bfe26b48c4c52eb3,1e713ac105cd0dab | T 0 .737 41x44.5 | Eastern Dragon
j Back 0c3aab9044ab41cc | T 0 .765 20x44 | Evolution Sculpture
j Back 664eb5f8bcaa5dcc | T 0 .745 47x50 | Fatalitas
j Back cd3dfadd3b50e7db | T 0 .88 -28 | Five-Flower Chain
j Back 880b6b7617196ffd | T 0 .7 40x42 | Global Reaper
j Back c19636292d478f03 | T 0 .77 36x26 | Hey, Man
j Back f61ae17620ecbbb4 | T 0 .75 28x48 | Husky Girl
j Back 47799f863d1bef7e | T 0 .62 40x21 | Let It Ride
j Back 860ea21b77ee89a5 | T 0 .715 36x44 | Liberty or Death
j Back ee8c090200c04096 | T .17 .58 9 75 | Loaded Dice
j Back e5558559b2c0f2d9 | N 180 -.03 8 | Petal Mandala
j Back eeb72e510cbdfacb | T .17 .58 8 -80 | Play It Koi
j Back 74f15c59435af842 | T .02 .75 35x48 | Ratface and Wokester
j Back 1911a45b1df1c4c5,5baa317a52ec374d | T 0 .737 40x45 | Reaper & Raven
j Back 66859787c60c05ac | T 0 .745 44x49 | Reaper's Best Friend
j Back a92046b47de7f428 | T 0 .745 48x50 | Skull Mandala
j Back 5da2322e902a1da8 | T 0 .915 -26 | Vice Wreath
j Back cf0db01970f87c9a | T 0 .72 30x44 | Winged Skeletons
j Back 9a22fbdef93f3cec | T .11 .6 12 -30 | Within Us
l Back 591770077fcabec2 | T 0 .725 35x46 | A Call to Adventure
l Back 19ead763dc7bfbb8 | T 0 .74 35x46 | Ancient Statue
l Back a2a9584408a9ea00,1e42b4af03ee70b9 | T 0 .71 36x42 | Angel Wings
l Back e92919cb4eb37ba4 | T 0 .8 -30 | Celestial Flowers
l Back 7052f41058d927d0 | T 0 .9 30x14 | Cosmic Floral
l Back 1e7fbac313dc4c6b,754a5101574944b5 | T .71 .84 18x22 | Crane
l Back f6d69c95c5661702 | T 0 .735 33x46 | Cyber Glyph Butterfly
l Back d3b9af375f447f2f | T .09 .63 15x19 | Daddy
l Back 1a20fdddc63a9b2e | T 0 .735 35x43 | Death's Embrace
l Back b9ba43ab0f6c5829 | T .01 .73 20x42 | Demise Of Venus
l Back 7a5a7ea07d399fe5,4f427e8b1047e265 | T 0 .74 9x30 | Embellished Line
l Back 7342b6256386b490 | T 0 .735 35x43 | Female Assassin
l Back b56d729a2f8d5af3 | T 0 .75 36x42 | Fire-Breathing Dragon
l Back 8e0cc06357eb4b98 | T 0 .75 37x44 | Garden Of Eden
l Back 7bb164ce2ca4e875 | T 0 .66 32x30 | La Elegancia
l Back 44ccc6adf9f080ad | T .89 .59 14 -35 | Left Fire Swallow
l Back 736159fa21422ffe,913c7c7ab464a072 | T 0 .56 12x16 | Lotus
l Back a79d09bb10fa848c | T 0 .62 30x34 | Maiden Mandala
l Back 35d3e47f57b8c308 | T 0 .74 33x48 | Mirrored Divine
l Back 60d100971538ba12,018ba6f0471b5ded | T .89 .67 13x28 | Peacock
l Back db33072aaab93fd5 | T 0 .735 33x43 | Pride & Protection
l Back cb6a72c885f1c345 | T 0 .74 35x46 | Romantic Lady
l Back aa3d177d890562ca | T 0 .75 35x44 | Rose Garden
l Back 012548b53f47f73c | * T 0 .737 34x46 | Seafarer Patchwork
l Back 9ca28bc43979f8de | T 0 .74 35x46 | Skeletal Cowboy
l Back 6e4aaaefebf34453 | T 0 .74 37x46 | Sky Battle
l Back e0f629bb5272b420,f67d404cebffcad8 | T 0 .82 26x30 | Twin Tigers
l Back 9ec57d35327ddda0 | T .12 .58 11 | Winged Devil
l Back cf0db01970f87c9a | T 0 .74 26x40 | Winged Skeletons
j Back Left Leg 586e3b419e621e2c | K .84 .58 13x18 | Chrome Reaper
j Back Left Leg aa0cab843268b785 | K .84 .58 13x24 | Cobra & Skull
j Back Left Leg 018638aacc329767 | K .84 .58 14x27 | Geisha
j Back Left Leg d67bedea40bbee77,d4a5c7a4b551dc41 | K .84 .58 11x15 | Hammerhead Shark
j Back Left Leg c76b48113a30d1b5 | K .84 .58 14x27 | Tiger Eating Snake
l Back Left Leg 7ad4c4f6e272d2ba | K .84 .57 14x20 | Crazy Young Minds Break
l Back Left Leg 0c36d99cfddfbf90 | K .8 .6 18x38 | Dancing With Death
l Back Left Leg fc00de466bc6c08c | K .84 .58 14x26 | Demon Biker
l Back Left Leg 445f15ffa12c9592 | K .84 .57 27x19 | Touching Hands
l Back Legs 6e4a106325d8a8ec | K .84 .27 17x22 0 0,0,.52,.72 ; M .16 .27 17x22 0 .46,.3,1,1 | Bed of Roses
j Back Right Leg 440dd0c1efda7bbb | M .16 .57 15x26 | Cowboy
j Back Right Leg 26fbd9dd32edc3a1,dad4d075e9c3a8e4 | M .16 .57 12x15 | Gorilla
j Back Right Leg 8895fcf67a0ff097 | M .16 .58 14x20 | Grim Monkey
j Back Right Leg 45e03e32f8e2c8a5 | M .16 .565 19x42 | Pole Dance Macabre
l Back Right Leg bb0c66a77d0e6bd9 | M .18 .58 9x21 | Humanatee
l Back Right Leg 56bc7cee505cfb24 | M .17 .3 11x14 | One Life, One Love
l Back Right Leg 45ac8ba3554d4541 | M .16 .56 -14 | Swan Song
l Back Right Leg 3b73db7cf923b92e | M .16 .46 12x17 | Trapped By Grief
l Front Legs c6f63ea325c728dd | M .37 .45 14x74 0 0,0,.5,1 ; K .63 .45 14x74 0 .5,0,1,1 | Dual Morality
l Front Legs 5078fb91ffe656cc | M .36 .26 11x17 0 0,0,.5,1 ; K .64 .26 11x17 0 .5,0,1,1 | Female Warriors
l Front Legs 82d880b083e965c8 | M .36 .28 -14 0 0,0,1,.5 ; K .64 .28 -14 0 0,.5,1,1 | Vida Loca
l Front Legs 0547fa003b3e346f | M .37 .45 15x74 0 0,0,.5,1 ; K .63 .45 15x74 0 .5,0,1,1 | Virtue & Vice
j Head & Neck e720a9d119748b5c | H .335 .38 2.7 | Anchor
j Head & Neck 6dd1f6ebc40a6e79 | N -103 .035 3.7 | Barbed Wire Skull
j Head & Neck 311ebc8cc534e12e,80a0d3f22a2e432f | N 0 -.04 12x9.5 | Cobra
j Head & Neck 8ea3f1bddd6d7218,4e8c74bf2cc2c8c4 | N 97 .05 2.6 40 | Diamond
j Head & Neck 3c2fe64ddbeaf56a | N 95 .026 8 | Double Dollars
j Head & Neck 029f71e180ce356a,8c6becc9cac868a3 | C 0 -.045 20x13 45 | Hannya Mask
j Head & Neck 0400cbf913c57b80 | N -108 .016 9 | Panther Head
j Head & Neck 66e9a273f3aac6f4,916c0a8593b907d7 | N -85 .012 8x7 | Rose
j Head & Neck e954a9c3c22fc505 | N -100 .02 7 | Skulls & Web
j Head & Neck e756464559c5b2cc,203285b7c192eab7 | N 88 .008 6.8 | Swallow
j Head & Neck b456ebc38a63b9f5 | N 72 .0 11 70 | Tribal Scythe
j Head & Neck e19a211e0975ce89 | N 0 -.045 19x8.5 | Winged Heart
j Head & Neck dda6f822054338fa,6c1739ac5f1d2716 | C 0 -.07 22x13 | Wreath
l Head & Neck c0d31f281d981e3d | N 100 .03 6 -75 | Budding Rose
l Head & Neck 51c0e11928551ef0 | N 0 -.03 -14 | Circles of Hell Skull
l Head & Neck b038deb47fa02071 | N 80 .005 -5.5 -20 | Fast Life
l Head & Neck 828a36b1455e0c98 | N -100 .02 7 | Leafy Rose
l Head & Neck 4611ed5549a5fa32,321a58151b1a6a1a | H .655 .325 4.3 -20 | Leaves
l Head & Neck bd4a3b7d1c9742d3,4fef108fbe9e0944 | N 92 .025 6 | Liberty City
l Head & Neck a38a2bc8f98a5b87 | N 0 -.03 5.5x7.5 | Lotus Pillar
l Head & Neck edcf69e2fbf79be4 | N 70 -.003 8.5 | Masked Portrait
l Head & Neck 9a73fb78f11730f4,70e705dfe8352c9d | N 0 -.028 8x8.5 | Ornate Symbol
l Head & Neck 9fbd03552a15549b,f604ad56018a325c | N -80 .01 7 | Rose
l Head & Neck b4f65dc5eb746771 | N 125 .02 6 | Skull Crescent Moon
l Head & Neck cf36c34fd763ec34 | N 0 -.03 12x9 | Winter Butterfly
j Left Arm fd89354b14b2487c,713b419ed261e18d | L .36 .1 19.6x3.8 | Barbed Wire
j Left Arm f85407b9f7f16f46 | L .80 .23 14 | Candled Skull
j Left Arm c68b7f275f8f804a | L .52 .28 13 | Cherry Skulls
j Left Arm 3abea47887b51669 | L .47 .3 21 | Circling Mandala
j Left Arm 4518c88bb95aa8a4 | L .13 .139 3.3 0 0,0,.25,.5 ; L .13 .1 3.6 0 .25,0,.48,.5 ; L .13 .063 3.4 0 .48,0,.7,.5 ; L .13 .023 3 0 .7,0,1,.5 ; L .068 .139 2.6 0 0,.5,.33,1 ; L .07 .063 2.2 0 .33,.5,.7,1 ; L .075 .023 2 0 .7,.5,1,1 | Deathly Weapons
j Left Arm 9a1fbb8a3a5af559,797a42ae9a698d66 | L .24 .11 3.5 15 | Dollar Sign
j Left Arm 4215c800c884ed07,b1ca7be95fcb2857 | L .375 .12 6 | Flaming 8-Ball
j Left Arm 67629b8d3ddd78a3 | L .47 .29 20 | Flaming Panther
j Left Arm 6cd5849f30beaba4 | L .48 .3 -18 -90 | Four-Flower Chain
j Left Arm d17d20e7fe08882a | L .47 .3 13x19 | Gothic Joyride
j Left Arm 9785cf38e47f9efc | L .56 .28 14 | Leonida Gator
j Left Arm fc9cbe96da10cf5a | L .52 .05 17 180 | Light 'Em Up
j Left Arm 34136c7b5849c51a | L .48 .3 13x20 | Macabre Portrait
j Left Arm 5f5771d889321108,51727d403e4bfabb | L .48 .3 19 | Rose & Dagger
j Left Arm 09fe64b5a77e3b54 | * L .48 .15 27x24 | Rustic Patchwork
j Left Arm ff2ddb1a84c8ab99,e3e0c92e35e83b6b | L .235 .09 6.5 | Skull & Crossbones
j Left Arm 4141f8abbe942b66 | L .48 .3 16 135 | Smoking Revolver & Dice
j Left Arm 4b635908b932dcb8 | L .47 .3 21 | Staked Skulls
j Left Arm 59b40e2411bf0773 | L .44 .25 12.5 135 | Switchblade
j Left Arm c5a61d074734241d | L .84 .13 11 20 | The Razor's Edge
j Left Arm 5db08712be311e62 | * L .67 .13 30x50 | Unlucky in Love Patchwork
j Left Arm 85989f946eec54a2 | * L .67 .13 30x50 | Unnatural Death Patchwork
j Left Arm 03f3b2687cb4b4cb | L .84 .1 9 20 | Vice City Graphic
j Left Arm 17161221063e95a9 | L .82 .21 12 | Wings of Freedom
l Left Arm bf3ca8eef081f52a | L .79 .0 21 | And The Next
l Left Arm 8aca47399242d6cf | L .43 .28 -8 90 | Baby Tomas
l Left Arm c8d686a3eb35bcfd | L .9 .12 17 40 | Blooming Floral
l Left Arm eb5d0e742e78f598,5e246ea600a3089d | L .305 .18 6 -35 | Butterfly
l Left Arm 3671991293291087 | L .5 .28 7.5 90 | Cheek to Cheek
l Left Arm 9c6c8aa160601a44 | L .91 .11 16 | Crying Jester
l Left Arm 78dbab0a2e02dbf8 | L .345 .12 10 | Crystal Pendant
l Left Arm 75a93af492f0a0ed | * L .67 .13 26x48 | Dangerous Love Patchwork
l Left Arm 93fd7ca794378fd6 | L .72 .15 24x58 | Death to Innocence Patchwork
l Left Arm 0daba30ad8c0fad1 | L .9 .12 22 | Death's Head
l Left Arm 79f5fce727cfdee7 | * L .48 .15 24x22 | Dicing With Death Patchwork
l Left Arm 9b384c59e3834f29 | L .82 .15 -9 | Do It Anyway
l Left Arm a983b158513e48f8 | L .51 .28 14x16 | Drama Masks & Dice
l Left Arm 033055bebd6c7598 | L .46 .3 -6.5 20 | Dual Hearts
l Left Arm 2989ee44aabffc69,4dba363eb7a3615a | L .36 .19 6 5 | Feather
l Left Arm dc813be6309f5c96,82c3fc3490b1309d | L .075 .139 2.3 | Flames
l Left Arm 039828d0c6500c5f,13d218bf90f6c5c3 | L .37 .1 8 | Flower
l Left Arm 126d89444e6a72dd | L .72 .2 27x58 | Flowering Blackout
l Left Arm a8a9b540ab2be314 | L .86 .1 11 | Hello, Old Friend
l Left Arm 202d3c659b9bc0a5 | L .88 .13 11.5x16 -8 | Hidden Sorrow
l Left Arm ea68cfb5e2f95b24 | L .86 .1 11 | Love at First Bite
l Left Arm 65a8cc79545f5ac9 | L .43 .28 7 25 | Lucky Bird
l Left Arm 19c18c5558532c6f | L .86 .12 10x14 | Maneki-Neko
l Left Arm 5f505ad7a15a0595 | L .5 .3 14 | Mia
l Left Arm 23c93bfb60e95023,4a857aeb710d29fe | L .245 .09 8 | Ornate Line
l Left Arm ccf5e87e27d23aac,f8a9d797a0daddde | L .8 .0 8.5 -30 | Skull & Crossbones
l Left Arm 563b7093e63b18ef | L .72 .2 28x58 | Sunburst Pattern
l Left Arm 8733abb05e7355f2,7200ce9697cd336f | L .47 .03 12.5 135 | Sword
l Left Arm 5223d51800faf9ac | L .52 .28 7.5 20 | The Bridge to Enlightenment
l Left Arm 93e3bb2f87886575 | L .45 .28 -9 | Tomas
l Left Arm 859d0fdc9a6bc3b0 | L .78 .0 16 | Trust Me
j Left Leg 264c87e0a9720721 | K .65 .465 21x74 | Bubblegum Sidekicks
j Left Leg 2860ca7a615ce35a | * K .66 .465 38x72 | Corruption Patchwork
j Left Leg d9ff05f791254fb8 | K .66 .33 18 | Death's Gamble
j Left Leg b0ce1418a765b723 | K .63 .465 21x72 | Deathlock Patchwork
j Left Leg 49ba99c868698ecb,d67df50e7a5d1583 | K .66 .62 35x40 | Irezumi Waves
j Left Leg 77cedbc2c27543c7,4a5573718ac2cba2 | K .62 .47 9.5x10 | Nautical Star
j Left Leg 2bd411f64f20442c | * K .66 .465 38x72 | New Beginnings Patchwork
j Left Leg e6fcaf3a3dd01801 | K .64 .465 30x74 | Quartet Mandala
j Left Leg c9b2fd95e6d5b886 | K .66 .33 17x26 | Scorpion & Skull
j Left Leg c5dd19031b802e6b,91cd95d8ed3a3db3 | K .64 .3 22 40 | Ship & Anchor
j Left Leg dbfbf598329d3174 | * K .66 .465 38x72 | Wildride Patchwork
l Left Leg ba7aba3f849fb02d | K .65 .3 -26 | Charm Chain
l Left Leg e2af16e06e5aabbc | * K .66 .44 36x72 | Dancing With Death Patchwork
l Left Leg 0bb1605eec311073 | K .7 .22 26 | Goldfish & Koi
l Left Leg b885ba14317507fd | K .93 .69 9 120 | Heart Switchblade
l Left Leg 16191f0ba654ec0c | K .72 .43 28x74 | Horned Dragon
l Left Leg b102846223d83b4e | K .74 .72 7x6.5 | Leafy Flower
l Left Leg 0a8c29f35870c7ae | K .64 .6 20x40 | Musical Mori
l Left Leg 151531985002c51d,cfdf13860c26658c | K .85 .6 14 | Palm Tree
l Left Leg ec2e3d953c44252c | K .64 .27 20x28 | Rebellious Biker
l Left Leg 2f602c8f70de9951,0bea6a67b0583d1b | K .68 .17 24 | Sakura Branch
l Left Leg bfe6183d7d48937f | K .66 .18 20 | Skulls & Roses
l Left Leg a5d6056703326b70 | * K .66 .44 36x72 | Wild Child Patchwork
l Left Leg 4dc0877a05ae6cfc | K .74 .2 26x42 | Winged Leopard
j Right Arm 692acc31d9c2b4f9 | R .88 .13 18 | Beach Pinup
j Right Arm 6b28864cf6d40d13,1bf0ed58ca0e7d57 | R .86 .14 28x28 | Cherry Blossoms & Clouds
j Right Arm 544fb0b217f739c7 | R .72 .13 30x62 | Cogwheel Mandala
j Right Arm 96a4547f8c28e9f0 | R .235 .09 9.5 | Cowgirl
j Right Arm dbb9fc12baa08492 | R .72 .15 30x62 | Crime of Passion
j Right Arm 38e3b60156e50ae0 | R .48 .15 19 | Film Noir Beauty
j Right Arm c61cadfcc248611b | R .92 .12 14 | Five-Flower Bunch
j Right Arm 2bcf834066e40290 | * R .67 .13 30x50 | Flaming Patchwork
j Right Arm 59f7d09f0ed72de5 | R .48 .15 19x24 | Flaming Tiger
j Right Arm 25e39291cc110321 | * R .67 .13 30x50 | Folklore Frog Patchwork
j Right Arm 387c22071483b6e2 | * R .67 .13 30x50 | Gambler Patchwork
j Right Arm 19c48c98593820bd | R .16 .08 8.5 | Geometric Line
j Right Arm fd4c2c7104274da8 | R .5 .13 13 | Giddy Up
j Right Arm 87517d740c18bdae | R .48 .13 15 135 | Gilded Dagger
j Right Arm 93fd7ca794378fd6 | R .72 .13 26x62 | Go To Hell Patchwork
j Right Arm cb48d7f9d243eb2c | R .79 .25 19 | In This Life
j Right Arm c658020a8f5dad5a | R .72 .13 30x62 | Layered Mandala
j Right Arm cf012a2f65758113 | R .95 .19 13 20 | Life Sentence
j Right Arm 62cf2466cdd93fd4 | R .77 .27 7 -45 | Little Devil
j Right Arm 3d62d7199cb60aa1,fe5ba801f2f69641 | R .89 .12 17x20 | Man's Ruin
j Right Arm d21a3b3769a45ec2 | R .235 .09 11x10 | Matador
j Right Arm e154d271ba0472a7 | R .88 .12 13x19 | Medusa's Gaze
j Right Arm b35e2515b5a00725 | * R .67 .13 30x50 | Occult Patchwork
j Right Arm 70338c74884622ca | R .86 .12 13 | One Last Kiss
j Right Arm cbb79f73970f7049 | R .58 .25 9 -50 | Pastoral Skull
j Right Arm c311767496101697 | R .89 .12 18 | Reaper's Finger
j Right Arm 9cb5fad09d711a8f | R .72 .15 28x62 | Reckless Crane
j Right Arm 6c92e25912524821,9e4a6a47d857da3b | R .5 .28 10 -10 | Scorpion
j Right Arm 20af6875523f0743 | R .5 .17 10x19 | Skull & Dagger
j Right Arm 1b78908f6fda9809,8beb28bf50488915 | R .5 .27 8x17 | Snake
j Right Arm 6f6904d81864cc47 | R .93 .12 11 | The Commander
j Right Arm 629632b28a9407f7 | R .89 .12 22x28 | Tiered Mandala
j Right Arm d29f89d2065d7c7b | R .48 .15 -18 90 | Tommy
j Right Arm 0a2dd9e51debb59b,b1da5f6df463f37a | R .86 .11 17x32 | Tribal
j Right Arm de2d9ea42ff3c1e1 | R .48 .13 -17 90 | Vice City Outline
j Right Arm f5e3a97d018f00c9 | R .6 .1 12 | Webbed Skull
j Right Arm cbd48c90ba00fc46 | R .24 .09 11 | Winged Eyeball
j Right Arm b10ae2ac13b3ddbd | R .72 .12 22x62 | Wishing Web
l Right Arm 4accccb2b2f9ccfa | R .46 .3 5x11 | Barbed Rose
l Right Arm 404f3249adcee58d | R .86 .12 9.5x17 | Chained Beauty
l Right Arm 29126c942bff51c8 | R .87 .15 10x18 | Chrome Charm Chain
l Right Arm 0fb657a92731d05e,43536eaffb52e50d | R .91 .14 17 20 | Chrysanthemum
l Right Arm e3321c4b47364174 | R .5 .12 -12 90 | Crying Eyes
l Right Arm 1fd96ba8d43a0d6f | R .49 .13 13x21 | Eye of the Beholder
l Right Arm 6e241a089b2bfa0a | * R .67 .13 26x48 | Family Web
l Right Arm 7a05a6b6800e49c2,d64cdb435aa930bb | R .79 .0 9 | Flaming Dice
l Right Arm 6ae90f64c098afee | R .11 .139 1.6x5.5 | Flower Line
l Right Arm 54e5a2638d519d78 | R .48 .12 16x22 | Flying Tiger
l Right Arm af522245afd625bb | R .53 .28 -8 -90 | Graffiti Point
l Right Arm d5cc368bfb9db9bb | * R .67 .13 26x48 | Live Fast Patchwork
l Right Arm 4dadea6b999fb8aa | * R .67 .13 26x48 | Love Cuts Patchwork
l Right Arm edbf8189689b460a | R .5 .28 8 | Machete Flower
l Right Arm 56880090b461b1f8 | R .885 .14 13x19 | Merman
l Right Arm 11f8f89e480d20c8 | R .72 .13 44 45 | Pop Trio
l Right Arm 6c8d27f773960dfd | R .48 .13 16 45 | Samurai Sword
l Right Arm 581e95626a6c2d06 | R .48 .28 9 | Shackled Rose
l Right Arm fcb1e6aab7162843 | R .285 .1 -9 | Spiked Heart
l Right Arm ee50719632678243 | R .93 .1 8 | The Freedom Raft
l Right Arm cdf238811523626a | R .79 .13 -6.5 | Together Forever
l Right Arm 487b3cd5ceb0c985 | R .9 .12 -9.5 | Tomorrow
j Right Leg dee7600646d86112 | M .36 .35 16x20 | City Lady
j Right Leg c2b209e06246d4bb | M .33 .38 18x28 | Cloudy Eye
j Right Leg 03e9c118b164c6a1 | M .3 .6 16 135 | Combat Knife
j Right Leg d3d5278c45301e69 | M .37 .465 30x74 | Flame Dagger Patchwork
j Right Leg 187cdb21df7624d2 | * M .34 .465 38x72 | Gunner Girls Patchwork
j Right Leg 0d9d3e3708a172c4 | M .37 .49 13x18 | Hungry Eye
j Right Leg 4db54a130d872833 | M .36 .66 9x13 | Kaleidoscope Mandala
j Right Leg 862ab95099d97fec | M .36 .26 30x34 | Manhunt
j Right Leg 32833487c0749ed4,268304b3164bfb90 | M .17 .58 11x17 | Parrot
j Right Leg 84c32d540ff697b1 | M .3 .58 14x20 | Pool Reaper
j Right Leg d70e44e871c66445 | M .33 .3 17x20 | Rearing Cobra
j Right Leg ee4b493e41e0d2f5 | M .36 .465 30x74 | Si Vis Pace, Para Bellum
j Right Leg 2cdeab5a89132e65 | M .37 .47 14x21 | Skull Spider
j Right Leg 20a02035d7e68865 | M .36 .465 38x74 | Sunburst Mandala
j Right Leg d4d533a545625881 | * M .34 .465 38x72 | Voyager Patchwork
l Right Leg 4894c4d6cb7bc6fd | * M .34 .465 38x72 | Adventurer Patchwork
l Right Leg d2a6bcbb6cccc179 | M .33 .24 10x13 | Beached Cargo
l Right Leg d83e2899c18ce93f | M .28 .27 8x18 | Bejeweled Mace
l Right Leg c11c8722455474b1 | M .33 .42 60 45 | Blossoming Snake
l Right Leg 16e8b8b68b890b75,e82f332490999b1f | M .3 .59 9x22 5 | Boxer
l Right Leg a68ffbe3103c79ad | M .3 .58 17x26 | Boxer & Rose
l Right Leg 3645407cd4091135,51be3a2712b8883e | M .33 .22 22x26 | Eastern Dragon
l Right Leg 6d79d4a290d5e073 | M .36 .43 40x78 | Floral Mandala
l Right Leg ba496d10a88f2176 | M .37 .47 12.5x14 | Geometric Mandala
l Right Leg ba16e67f35aa8e1a | M .36 .56 28x46 | Gilded Mandala
l Right Leg b021a71a5bed3c63 | M .36 .43 36x78 | Hand Of Fate
l Right Leg 1857e5e7aad125fb | M .35 .19 17 | Lovely Butterfly
l Right Leg d50f09815eef4777 | M .36 .43 44x78 | Mandala Blackout
l Right Leg 5258f813415cd265 | * M .34 .44 36x72 | Papacito Patchwork
l Right Leg 5ed81f4b305f4def | * M .34 .44 36x72 | Poison Patchwork
l Right Leg 2fafd1cfc17f5db7 | M .3 .27 22x30 | Reaper With Peacock
l Right Leg 1fab2eddccdc79bc | M .33 .25 29 45 | Snow Leopard
l Right Leg 9ab55cabc2b3c179 | M .35 .3 15x22 | The Final Reveal
l Right Leg 44ddeb896f99bd00 | M .33 .21 22x25 | Three-Eyed Dog Pinup
l Right Leg dce86c6fdf17624b | M .33 .28 -28 90 | Trailing Reaper
l Right Leg 0fd5c58e7dcc3850 | M .33 .28 17x36 | Wounded Snake
j Torso b9071ac9d7661322,e261525ff978af31 | T .70 .8 15x28 | Alligator
j Torso 4fa6160eedca00c7 | T .5 .9 -26 | Backyard Wrestler Belt
j Torso 6468f10bf64b193f | T .5 .79 -27 | Batwoman
j Torso ae085c3a20f89f22 | * T .5 .73 36x50 | Birds of a Feather Patchwork
j Torso 7763725378cd5f43 | T .715 .745 18 | Deathly Delights
j Torso 5c1e933aa1108b24 | T .36 .56 15x9 14 0,0,.5,1 ; T .64 .56 15x9 -14 .5,0,1,1 | Decorative Pistols
j Torso a33235012f1db1d8,e1a6445455d1f532 | T .5 .59 28.8 38 | Eagle
j Torso b02312b542f3527a | T .62 .635 19 10 | Enamored Wolf
j Torso 32899963a584f611 | T .68 .845 27 | Female Reaper
j Torso 6ff05594503e8df5,f110b71a482ff98b | T .7 .8 20 | Flail
j Torso 985560c0b979054f | T .575 .595 12.5 20 | Fly High, Flamingo 6
j Torso beea8289e10b3cdd | * T .5 .73 36x50 | Life & Death Patchwork
j Torso 022b79c1560d7633 | * T .5 .73 36x50 | Life Is My Enemy Patchwork
j Torso 113afdd8428fb1f3 | T .5 .59 42x25 | Mempo & Katanas
j Torso a61ecece0ad630c0 | T .725 .75 17 | Mermaid
j Torso b8b8e63b452e0a69 | T .5 .68 38x34 | Momentos de Suerte
j Torso c3f774cfc2852c81 | T .5 .66 33x34 | Open Heart
j Torso 5cd1f363edf5dd96 | T .71 .81 28 | Pharaoh's Horses
j Torso 0fecd156129ac628 | T .59 .625 18x19 | Pierced Torso
j Torso 293f8cef96cdbe43 | T .5 .625 31x28 | Ratface Salute
j Torso b14753b4f3ead74a | T .38 .61 21 | Skull Stars
j Torso d081f317ad292c19 | T .5 .64 33 | Star Mandala
j Torso b9706d87ccbdfb1b | T .345 .84 17 4 | Target This
j Torso c9806484c472b335,da2fd97daebefb05 | T .5 .82 27x26 | Tiger
j Torso 3e7cd15b81481c62 | T .5 .67 24x29 | Till Death Do Us Part
j Torso a1f3d031ea00719f | T .6 .6 17x13 12 | Tough to Love
j Torso 37c076f7100b3aba | T .5 .86 31x26 | Tribal Metal
j Torso 7fff137e2b2e0ca9 | T .5 .59 -37 | Twin Scorpions
j Torso 8ffe8cd9218ec365 | T .5 .605 40x29 | Winged Tiger
l Torso 3316f2191730f670 | T .52 .79 14 | Amphiptere
l Torso cd4067cc08459078,f67f7a3d7ddf2788 | T .24 .8 18 | Barbed Wire
l Torso 4697d1dabc4e10ff | T .5 .595 17 | Budding Mandala
l Torso c09e776e511dc4e3 | T .5 .57 28x15 | Butterfly Floral
l Torso 0fe74ffe407bf322 | T .5 .83 21x14.5 | Butterfly Portrait
l Torso 398f923124e922d2 | T .62 .575 -9 8 | Cherub & Masks
l Torso 8fe08738b22b3dc5 | T .6 .58 -12 -15 | Chrome Devil Heart
l Torso 638227770dc911ab | T .32 .8 9 10 | Collared Dog
l Torso cd72795fbd956411 | T .5 .535 28x10 | Fighting Panthers
l Torso 497d7c5572e3bc42 | T .63 .565 -9 | Glide or Die Hovercraft
l Torso c0a466f7b8d357ce | T .66 .86 9x21 | Impaled Snake
l Torso 66535f350fde5b59 | T .38 .575 -13 8 | Kissing Bench
l Torso 1a40e3db207f9b36 | T .5 .62 20x22 | Mandala Portrait
l Torso ee028e0f161d8a99 | T .5 .66 16x27 | Night Mandala
l Torso 114ea805f8eb0f92 | T .5 .82 -21 | Relentless
l Torso 5d09d3c40a908c01,6498da269de3042c | T .69 .83 15 | Scorpion
l Torso be19432648724f9d | T .5 .82 -23 | Skull With Boned Wings
l Torso c3e5e5f3cf387a7a,36042a16278643b6 | T .5 .79 17 | Snake
l Torso 32823845d10e2612 | T .5 .81 21x13 | Soy Como Soy
l Torso 696290646178ff66,17e9b2390ad85ce1 | T .61 .93 5.5 0 ; T .39 .93 5.5 -105 | Stars
l Torso 20a045e322edae71 | T .39 .575 8.5 | Tee'd Off Dino
l Torso 57d73afc87b70768 | T .5 .72 26x46 | Three-Eyed Dog Witch
l Torso da92b9798ba7177e | T .5 .87 23x24 | Two Cranes
l Torso 59a831fe2a2c4c69 | T .5 .57 28x17 | Two Flowers
l Torso bb394fcd18e8feca | T .66 .85 13x24 | Winged Demon
"""

# the shop's word for the place, for the ones not seen on skin: the spot, and the most it takes there (cm, for him)
WORDS = {
    'ARM_LWR_LT': ('L', .48, .3, 9, 18), 'ARM_LWR_RT': ('R', .5, .28, 10, 17), 'ARM_LWR_RT_BACK': ('R', .48, .05, 10, 17),
    'ARM_UPR_RT': ('R', .86, .13, 14, 16), 'ARM_UPR_RT_BACK': ('R', .79, 0, 10, 13), 'ARM_UPR_LT_BACK': ('L', .79, 0, 10, 13),
    'ELBOW_RT_BACK': ('R', .63, .01, 12, 12), 'HAND_RT': ('R', .235, .09, 8, 8), 'HAND_THUMB_RT': ('R', .19, .185, 4, 7),
    'WRIST_LT': ('L', .36, .1, 9, 9), 'WRIST_RT': ('R', .37, .12, 6, 6), 'LEG_LWR_LT': ('K', .64, .6, 12, 19),
    'LEG_LWR_RT': ('M', .31, .59, 12, 19), 'LEG_LWR_LT_BCK': ('K', .84, .58, 12, 17), 'FEET_LT': ('K', .63, .84, 7, 9),
    'NECK_BACK': ('N', 180, .0, 9, 9), 'NECK_CTR': ('N', 0, -.035, 7, 8), 'FACE_EAR_BCK_LT': ('N', 102, .034, 3.4, 3.8),
    'FACE_EAR_FRT_RT': ('H', .31, .42, 2.8, 3.4), 'FACE_EAR_LWR_RT': ('N', -97, .045, 3.2, 3), 'FACE_CHEEKBONE_LT': ('H', .665, .38, 3, 3.4),
    'FACE_RT': ('H', .31, .36, 4, 5), 'CHEST_CTR': ('T', .5, .6, 13, 15), 'BACK_LWR': ('T', 0, .92, 27, 14),
}
WORD_OF = {}
for _w, _i in {
        'ARM_LWR_LT': '14491965 860afceb 93c4985e',
        'ARM_LWR_RT': '05d775b1 0e5568f5 16aa589b 2cb625ba 566d7928 5f0f2930 8c5c952b ab3501b2 acb2c476 b459d2f3 bc7563fb d34fa314 e05f6c06 f79c593b fd639d5a fe17f8a4',
        'ARM_LWR_RT_BACK': '73bf50cd 7959dbfe 8531f3b2 8baa1011 9de7b48c f837bf7b ffc3f843',
        'ARM_UPR_LT_BACK': '075eb3a2 34058d07 5645d187',
        'ARM_UPR_RT': '16977595 19393658 355feea5 52e0c3a4 76568a8f 7cce4201 a4541110 a82b6e38 eaa1d92a',
        'ARM_UPR_RT_BACK': '487e402d 66ba7ca5 76561be0',
        'BACK_LWR': '2a323994 535f0bed 7c015d31',
        'CHEST_CTR': '2b05e43e 3a818339 6e086a46',
        'ELBOW_RT_BACK': '1ae720c5 7e4e6756',
        'FACE_CHEEKBONE_LT': 'a28fbbb7 a7bdc613 b56b616e',
        'FACE_EAR_BCK_LT': '36d983ed 44fc2032 748b7f50',
        'FACE_EAR_FRT_RT': 'af0fc2f3 d3800bd3',
        'FACE_EAR_LWR_RT': '023cb8c1',
        'FACE_RT': '1e1dc398 2fdc6715 db3f3ddc',
        'FEET_LT': '7cc9849d b208ef1b dc474397',
        'HAND_RT': '11071ba2 28191972 3b95c06b 4a020d97 66c6c720 95caf4d4',
        'HAND_RT_FINGERS': 'a3bf1460 b316b30f d6997a14',
        'HAND_THUMB_RT': '8bef110e 9e99b663 d5bda4aa',
        'LEG_LWR_LT': 'c8d4e969 e25d1c79 f045b84a',
        'LEG_LWR_LT_BCK': '1b4b89d4 638c9a59 71cab6d5 76c3156a 886638b0 9b18de15',
        'LEG_LWR_RT': '70120709 7d85fb29 8fd09fbe 916cc9be 933eb7b1 a2a76c33 a490da55 b6cd7ece',
        'NECK_BACK': '1102753a 3c18cb66 debc90af',
        'NECK_CTR': '77043472 82b54bd4 97baf5df',
        'WRIST_LT': '03025214 1537f67f 3b72c2f0',
        'WRIST_RT': '08683747 22f3ec5e f64192fa',
}.items():
    for _x in _i.split():
        WORD_OF[_x] = _w

SIZE = {'jason': 1.0, 'lucia': 0.88}
PATCH = {'Left Arm': ('L', .67, .13, 30, 50), 'Right Arm': ('R', .67, .13, 30, 50), 'Torso': ('T', .5, .73, 36, 50), 'Back': ('T', 0, .737, 38, 48),
         'Left Leg': ('K', .66, .465, 38, 72), 'Right Leg': ('M', .34, .465, 38, 72)}
# single ones whose shape says nothing about their size
SMALL = {
    'Small Spider': ('T', .13, .6, 9, 9, 0), 'Right Fire Swallow': ('T', .11, .59, 14, 14, 35), 'Fire Clover': ('T', 0, .7, 16, 30, 0), 'Significant Other': ('R', .85, .13, 9, 9, 0),
    'Fishing Hooks': ('T', .6, .6, 9, 13, 0), 'Beast': ('T', .61, .63, 15, 18, 0), 'Abstract Line': ('N', 80, .01, 4, 9, 0), 'Wasted': ('N', 0, -.035, 10, 5.5, 0),
    'Wings': ('N', 0, -.02, 13, 8, 0), 'L Script': ('N', 80, .01, 7, 7, 0), 'J Script': ('N', 80, .01, 7.5, 7, 0),
    'Buena Suerte, Mala Suerte': [('M', .36, .27, 15, 12, 0, [0, 0, .65, .5]), ('K', .64, .27, 15, 12, 0, [.35, .5, 1, 1])],
    'Every Sinner, Every Saint': [('M', .36, .27, 13, 18, 0, [0, 0, .5, 1]), ('K', .64, .27, 13, 18, 0, [.5, 0, 1, 1])],
    'Ornamental': [('R', .12, .139, 1.7, 2.2, 0, [0, 0, .5, .5]), ('R', .12, .1, 1.7, 2.2, 0, [.5, 0, 1, .5]), ('R', .12, .063, 1.7, 2.2, 0, [0, .5, .5, 1]), ('R', .115, .023, 1.6, 2, 0, [.5, .5, 1, 1])],
}


def fit(shape, wide, high):
    """The height of a picture (shape: its width / its height) that fills a place without leaving it."""
    return min(high, wide / shape)


def usual(who, name, area, word, shape):
    """The spots of a design nobody has seen on skin: [part, a, b, height cm, turn, cut]."""
    k, tall = SIZE[who], 1 / shape
    small = SMALL.get(name)
    if small:
        out = []
        for p, a, b, w, h, turn, *cut in small if isinstance(small, list) else [small]:
            c = cut[0] if cut else None
            out.append([p, a, b, k * fit(shape * ((c[2] - c[0]) / (c[3] - c[1]) if c else 1), w, h), turn, c])
        return out
    if word:
        p, a, b, w, h = WORDS[word]
        return [[p, a, b, k * fit(shape, w, h), 0, None]]
    if area in ('Left Arm', 'Right Arm'):
        p, side, inner = ('L', -1, .3) if area == 'Left Arm' else ('R', 1, .13)
        if tall < .55:                                                      # a line of writing: along the forearm
            return [[p, .48, .29, k * fit(shape, 18, 8), 90 * side, None]]
        if tall >= 1.65:
            return [[p, .47, inner, k * fit(shape, 11, 21), 0, None]]
        return [[p, .87, .12, k * fit(shape, 14, 17), 0, None]]
    if area == 'Back':
        if tall >= .95:
            return [[*('T', 0, .737), k * fit(shape, 40, 45), 0, None]]
        return [[*('T', 0, .62), k * fit(shape, 34, 26), 0, None]]
    if area == 'Torso':
        return [['T', .5, .575 if tall < .55 else .61 if tall < 1.1 else .66, k * fit(shape, 32, 27), 0, None]]
    if area in ('Left Leg', 'Right Leg'):
        p, a = ('K', .655) if area == 'Left Leg' else ('M', .345)
        return [[p, a, .28, k * fit(shape, 18, 28), 0, None]]
    if area in ('Front Legs', 'Back Legs'):                                  # a pair: one half on each leg
        a, b = (.36, .64) if area == 'Front Legs' else (.16, .84)
        return [[p, x, .28, k * fit(shape / 2, 17, 26), 0, c] for p, x, c in (('M', a, [0, 0, .5, 1]), ('K', b, [.5, 0, 1, 1]))]
    if area.startswith('Back '):
        return [['K' if 'Left' in area else 'M', .84 if 'Left' in area else .16, .58, k * fit(shape, 14, 24), 0, None]]
    return []


def pieces(path, most=14):
    """The pieces a sheet consists of: [left, top, right, bottom, least and most of x + y, least and most of x - y]."""
    import numpy as np
    from PIL import Image, ImageFilter
    im = Image.open(path).convert('RGBA')
    w, h = im.size
    n = 128
    small = im.getchannel('A').resize((n, round(n * h / w)), Image.BOX).point(lambda v: 255 if v > 26 else 0)
    on = np.asarray(small.filter(ImageFilter.MaxFilter(3))) > 0
    mark, groups = np.zeros(on.shape, int), []
    for y, x in zip(*np.nonzero(on)):
        if mark[y, x]:
            continue
        groups.append([])
        stack = [(y, x)]
        mark[y, x] = len(groups)
        while stack:
            a, b = stack.pop()
            groups[-1].append((a, b))
            for c, d in ((a + 1, b), (a - 1, b), (a, b + 1), (a, b - 1), (a + 1, b + 1), (a - 1, b - 1), (a + 1, b - 1), (a - 1, b + 1)):
                if 0 <= c < on.shape[0] and 0 <= d < on.shape[1] and on[c, d] and not mark[c, d]:
                    mark[c, d] = len(groups)
                    stack.append((c, d))
    groups = [np.array(g, float) + .5 for g in groups]
    # dots and stars go with the nearest piece
    groups.sort(key=len, reverse=True)
    big = [g for g in groups if len(g) > on.sum() * .02][:most] or groups[:1]
    rest = [g for g in groups if not any(g is b for b in big)]
    out = [[b] for b in big]
    for g in rest:
        out[min(range(len(big)), key=lambda i: ((big[i][:, None, :] - g[None, ::max(1, len(g) // 20), :]) ** 2).sum(-1).min())].append(g)
    size = np.array([on.shape[0], on.shape[1]], float)
    res = []
    for p in out:
        q = np.concatenate(p)
        y, x = (q / size).T
        e = .9 / n
        res.append([max(0, x.min() - e), max(0, y.min() - e), min(1, x.max() + e), min(1, y.max() + e), (x + y).min() - e, (x + y).max() + e, (x - y).min() - e, (x - y).max() + e])
    return res, (w, h)


def spread(path, part, a, b, wide, high, unit):
    """A sheet of pieces over an area: each keeps its shape and as much of its size as the narrower way has room for."""
    cuts, (w, h) = pieces(path)
    k = .88 * min(wide / w, high / h)
    out = []
    for c in cuts:
        x, y = ((c[0] + c[2]) / 2 - .5) * wide / 100, ((c[1] + c[3]) / 2 - .5) * high / 100
        # (the picture's own right and down on the chart: see PARTS in viewer-tattoo.js)
        da, db = {'L': (-y, -x), 'R': (-y, x)}.get(part, (x, y))
        out.append([part, a + da / unit[0], b + db / unit[1], (c[3] - c[1]) * h * k, 0, c])
    return out


UNIT = {'L': (.8, .75), 'R': (.8, .75), 'T': (1.0, .95), 'M': (.95, 1.3), 'K': (.95, 1.3)}


def read(text, shape, path):
    """The spots of one line of SEEN -> [part, a, b, height cm, turn, cut, how much wider than the picture]."""
    out = []
    for one in text.split(';'):
        q = one.split()
        if q[0] == '*':
            w, h = q[4].split('x')
            out += spread(path, q[1], float(q[2]), float(q[3]), float(w), float(h), UNIT[q[1]])
            continue
        cut = [float(x) for x in q[5].split(',')] if len(q) > 5 else None
        s = shape * ((cut[2] - cut[0]) / (cut[3] - cut[1]) if cut else 1)
        wide = 1
        if 'x' in q[3]:
            w, h = map(float, q[3].split('x'))
            wide = w / h / s
        else:
            h = float(q[3]) if float(q[3]) > 0 else -float(q[3]) / s
        out.append([q[0], float(q[1]), float(q[2]), h, float(q[4]) if len(q) > 4 else 0, cut, wide])
    return out


def plain(x, n=3):
    x = round(x, n)
    return int(x) if x == int(x) else x


def pack(m):
    part, a, b, h, turn, cut, wide = (list(m) + [None, 1])[:7] if len(m) < 7 else m
    out = [part, plain(a), plain(b), plain(h / 100, 4), plain(turn, 1), [plain(x) for x in cut] if cut else 0, plain(wide or 1)]
    while len(out) > 4 and out[-1] == {4: 0, 5: 0, 6: 1}[len(out) - 1]:
        out.pop()
    return out


def main(arts):
    from PIL import Image
    import tattoodata
    with open(LIST, encoding='utf-8') as f:
        doc = json.load(f)
    seen = {}
    for line in SEEN.strip().splitlines():
        head, spots, _name = (x.strip() for x in line.split('|'))
        who, *area, keys = head.split()
        for k in keys.split(','):
            seen[who, ' '.join(area), k] = seen[' '.join(area), k] = spots
    shape, out, count = {}, {}, [0, 0, 0]
    for i, row in sorted(doc['items'].items()):
        area, key = doc['areas'][row[0]], row[3]
        path = os.path.join(arts, f'{key}.webp')
        if not key or not os.path.exists(path):
            continue
        if key not in shape:
            with Image.open(path) as im:
                shape[key] = im.width / im.height
        who, name, *_ = tattoodata.TATTOOS[i]
        name = (name or '').replace('’', "'")
        text = seen.get((who[0], area, key)) or seen.get((area, key))
        if text:
            marks = read(text, shape[key], path)
            if who == 'lucia' and (who[0], area, key) not in seen:
                marks = [[*m[:3], m[3] * SIZE[who], *m[4:]] for m in marks]
        elif 'Patchwork' in name and area in PATCH:
            p, a, b, w, h = PATCH[area]
            marks = spread(path, p, a, b, w * SIZE[who], h * SIZE[who], UNIT[p])
        else:
            marks = usual(who, name, area, WORD_OF.get(i), shape[key])
        count[0 if (who[0], area, key) in seen else 1 if text else 2] += 1
        marks = [pack(m) for m in marks]
        if marks:
            out[i] = [key, *marks[0]] if len(marks) == 1 else [key, marks]
    with open(OUT, 'w', encoding='utf-8', newline='\n') as f:
        f.write('{"format":1,"spots":{\n' + ',\n'.join(f'{json.dumps(i)}:{json.dumps(v, separators=(",", ":"))}' for i, v in out.items()) + '\n}}\n')
    print(f'{len(out)} tattoos: {count[0]} as seen on the character, {count[1]} as seen on the other one, {count[2]} at the usual place')


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'ui', 'art', 'tattoo'))
