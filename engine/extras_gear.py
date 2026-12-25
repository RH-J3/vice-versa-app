# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""Plain names and finer kinds for every piece of clothing and gear (Outfit editor, NPC clothes).

A garment's model name begins with its type (holstersshoulderpolice, bootscombat). KINDS sorts the types into the kinds a
player looks for (Shoulder holsters, Combat boots) and those into GROUPS; NOUN and NAMES put plain words in the place of
the ones made from the model name. extras-tools/gen_gear.py writes the same tables, the pictures' places and the pieces of
the 3D list into ui/wardrobe/kinds.json for the page; rows() is engine/playerpieces.py's table with the plain names.
"""
import re

GROUPS = (  # (id, label, icon, the kind whose picture it wears)
    ('gear', 'Gear and armor', 'bag', 'shoulder-holsters'), ('tops', 'Tops', 'shirt', 'casual-shirts'), ('outerwear', 'Outerwear', 'hanger', 'bomber-jackets'), ('bottoms', 'Bottoms', 'pants', 'jeans'),
    ('full', 'Full outfits', 'hanger', 'dresses'), ('shoes', 'Shoes', 'shoe', 'sneakers'), ('hats', 'Hats', 'hat', 'cowboy-hats'), ('masks', 'Masks', 'tag', 'party-masks'),
    ('glasses', 'Glasses', 'glasses', 'aviators'), ('gloves', 'Gloves', 'tag', 'work-gloves'), ('neck', 'Neck', 'gem', 'chains'), ('watches', 'Watches', 'gem', 'crowex'),
    ('bracelets', 'Bracelets', 'gem', 'bangles'), ('rings', 'Rings and piercings', 'gem', 'signet-rings'), ('under', 'Underwear & swim', 'tag', 'swimsuits'),
    ('costume', 'Costumes', 'sparkles', 'novelty-hats'), ('hair', 'Hair', 'scissors', ''), ('other', 'Other', 'bag', ''))

# (kind, group, label, more words the search knows, types by how they begin; the longest beginning wins)
KINDS = (
    ('body-armor', 'gear', 'Body armor', 'armour vest plate carrier kevlar bulletproof ballistic swat police tactical', 'armortorso gilettactical'),
    ('arm-armor', 'gear', 'Arm armor', 'armour elbow pads guards sleeves swat motocross', 'armorarm'),
    ('leg-armor', 'gear', 'Leg armor', 'armour knee pads guards shin thigh swat motocross football', 'armorleg'),
    ('load-outs', 'gear', 'Load-outs', 'loadout load out swat belt pouches radio ammo magazine', 'armorloadout'),
    ('shoulder-holsters', 'gear', 'Shoulder holsters', 'holster gun pistol harness detective', 'holstersshoulder'),
    ('leg-holsters', 'gear', 'Leg holsters', 'holster gun pistol thigh drop', 'holstersleg'),
    ('belt-holsters', 'gear', 'Belt holsters', 'holster gun pistol waist hip', 'holsterswaist holsters'),
    ('duty-belts', 'gear', 'Duty belts', 'police military utility belt gun radio pouches cop army', 'beltattachmentpolice beltattachmentmilitary'),
    ('tool-belts', 'gear', 'Tool belts and pouches', 'toolbelt utility belt pouch phone keys chain knife sheath construction worker', 'beltattachment'),
    ('fanny-packs', 'gear', 'Fanny packs', 'bum bag waist belt bag pouch', 'beltattachmentfannypack'),
    ('harnesses', 'gear', 'Harnesses', 'climbing safety belt straps', 'beltattachmentharness'),
    ('buckles', 'gear', 'Belt buckles', 'belt buckle western cowboy eagle', 'beltbuckles'),
    ('badges', 'gear', 'Badges', 'police sheriff cop officer star shield detective', 'badge'),
    ('name-tags', 'gear', 'Name tags', 'nametag id card lanyard dog tags name badge name bar', 'tag'),
    ('patches', 'gear', 'Patches and pins', 'patch pin wings medal shoulder uniform', 'patch pins'),
    ('suspenders', 'gear', 'Suspenders', 'braces straps', 'suspenders'),
    ('straps', 'gear', 'Slings and straps', 'sling strap arm bandage medical backpack bag', 'slings bagstrap'),
    ('tanks', 'gear', 'Air tanks', 'air tank oxygen diving scuba firefighter backpack', 'backpack'),
    ('rope', 'gear', 'Rope', 'climbing rope coil', 'specialcase'),
    ('lights', 'gear', 'Lights and cameras', 'light lamp flashlight torch camera helmet bike', 'lights camerahelmet'),
    ('headphones', 'gear', 'Headphones', 'headset headphone music over ear', 'headphonesover'),
    ('earbuds', 'gear', 'Earbuds', 'headset earphones earpiece in ear', 'headphones'),
    ('towels', 'gear', 'Towels', 'towel gym shower beach', 'towel'),
    ('hi-vis', 'gear', 'Hi-vis vests', 'high visibility reflective safety vest traffic worker', 'gilethivis'),
    ('life-vests', 'gear', 'Life vests', 'life jacket boat swim float vest', 'giletlifevest'),
    ('stethoscopes', 'gear', 'Stethoscopes', 'doctor nurse medical', 'neckwearstethoscope'),
    ('weights', 'gear', 'Weights and cuffs', 'ankle weight prison monitor cuff wristband', 'ankletsweights ankletsprison braceletprison'),

    ('t-shirts', 'tops', 'T-shirts', 'tshirt tee t shirt', 'tshirt'),
    ('crop-tops', 'tops', 'Crop tops', 'cropped short top tank tshirt', 'tshirtcrop shirtcrop tanktopcropped'),
    ('tank-tops', 'tops', 'Tank tops', 'vest sleeveless singlet', 'tanktop'),
    ('polos', 'tops', 'Polo shirts', 'polo golf', 'tshirtpolo'),
    ('casual-shirts', 'tops', 'Casual shirts', 'shirt blouse hawaiian flannel cuban button', 'shirt'),
    ('dress-shirts', 'tops', 'Dress shirts', 'shirt formal office smart button', 'shirtdress'),
    ('uniform-shirts', 'tops', 'Uniform shirts', 'police sheriff duty tactical work scrubs shirt', 'shirtduty shirttactical tshirtscrubs'),
    ('sweatshirts', 'tops', 'Sweatshirts', 'sweater jumper pullover crewneck', 'sweatshirt'),
    ('hoodies', 'tops', 'Hoodies', 'hoodie hooded zip pullover', 'hoodie'),
    ('sports-tops', 'tops', 'Sports tops', 'sport jersey gym training top', 'tshirtsports tanktopsports basetops'),
    ('mesh-tops', 'tops', 'Mesh tops', 'mesh tights sheer long sleeve', 'basetopstights'),
    ('corsets', 'tops', 'Corsets & bustiers', 'corset bustier', 'bodice brabustier'),

    ('denim-jackets', 'outerwear', 'Denim jackets', 'jean jacket trucker', 'jacketdenim'),
    ('bomber-jackets', 'outerwear', 'Bomber jackets', 'varsity baseball harrington blouson college', 'jacketbomber jacketbaseball jacketharrington jacketblouson'),
    ('biker-jackets', 'outerwear', 'Biker jackets', 'leather motorcycle racer vest cut', 'jacketbiker jacketracer giletbiker'),
    ('track-jackets', 'outerwear', 'Track jackets', 'windbreaker coach tracksuit sport', 'jackettrack jacketcoaching'),
    ('suit-jackets', 'outerwear', 'Suit jackets', 'suit blazer tuxedo formal', 'jacketsuit jacketblazer'),
    ('waistcoats', 'outerwear', 'Waistcoats', 'suit vest formal', 'vest'),
    ('cardigans', 'outerwear', 'Cardigans', 'knit sweater', 'jacketcardigan'),
    ('work-jackets', 'outerwear', 'Work jackets', 'chore field shacket overshirt jacket', 'jacket'),
    ('fur-jackets', 'outerwear', 'Fur jackets', 'fur coat fluffy', 'jacketfur'),
    ('coats', 'outerwear', 'Coats', 'rain coat raincoat firefighter turnout lab medical robe', 'coat'),
    ('vests', 'outerwear', 'Vests', 'gilet body warmer puffer sleeveless jacket', 'gilet'),
    ('aprons', 'outerwear', 'Aprons', 'apron kitchen cook waiter', 'apron'),

    ('jeans', 'bottoms', 'Jeans', 'denim pants trousers', 'pantsjeans'),
    ('cargo-pants', 'bottoms', 'Cargo pants', 'combat trousers pockets', 'pantscargo'),
    ('chinos', 'bottoms', 'Chinos', 'khaki pants trousers', 'pantschinos'),
    ('dress-pants', 'bottoms', 'Dress pants', 'suit formal trousers slacks', 'pantsdress'),
    ('track-pants', 'bottoms', 'Track pants', 'joggers sweatpants tracksuit trousers', 'pantstrack'),
    ('cropped-pants', 'bottoms', 'Cropped pants', 'capri short trousers', 'pantscropped'),
    ('work-pants', 'bottoms', 'Work and uniform pants', 'duty police tactical firefighter scrubs biker trousers', 'pants'),
    ('leggings', 'bottoms', 'Leggings and tights', 'leggings tights yoga bike shorts', 'pantsleggings basebottoms'),
    ('pajamas', 'bottoms', 'Pajamas', 'pyjamas sleep lounge night', 'pantspyjama pantspajama shortspajama shortspyjama'),
    ('denim-shorts', 'bottoms', 'Denim shorts', 'jean shorts cutoffs', 'shortsjeans'),
    ('cargo-shorts', 'bottoms', 'Cargo shorts', 'pockets work tactical shorts', 'shortscargo shortswork shortstactical'),
    ('sports-shorts', 'bottoms', 'Sports shorts', 'gym track basketball running shorts', 'shortssports shortstrack'),
    ('casual-shorts', 'bottoms', 'Casual shorts', 'chino lounge shorts', 'shorts'),
    ('swim-shorts', 'bottoms', 'Swim shorts', 'trunks board beach surf shorts', 'shortsswim shortsboard'),
    ('skirts', 'bottoms', 'Skirts', 'skirt mini pencil tube', 'skirt'),

    ('dresses', 'full', 'Dresses', 'dress mini sun cocktail tunic gown nightgown hospital', 'dress'),
    ('jumpsuits', 'full', 'Jumpsuits and rompers', 'jumpsuit romper playsuit', 'dressjumpsuit fullbodyromper'),
    ('bodysuits', 'full', 'Bodysuits', 'bodysuit catsuit', 'fullbody bodysuit'),
    ('overalls', 'full', 'Overalls', 'boiler suit coveralls dungarees mechanic flight', 'fullbodyboilersuit fullbodyoveralls fullbodyflight'),
    ('sports-outfits', 'full', 'Sports outfits', 'sport racing motocross cycling suit', 'fullbodysport'),
    ('wetsuits', 'full', 'Wetsuits', 'scuba diving surf suit', 'fullbodyscuba'),

    ('sneakers', 'shoes', 'Sneakers', 'trainers running sport shoes kicks', 'shoessneakers shoessports shoes'),
    ('canvas-shoes', 'shoes', 'Canvas shoes', 'slip on plimsolls skate', 'shoescanvas'),
    ('heels', 'shoes', 'Heels', 'high heels pumps court stilettos platform', 'shoescourts shoesheels'),
    ('sandals', 'shoes', 'Sandals', 'sandal open toe', 'shoessandals'),
    ('flip-flops', 'shoes', 'Flip-flops', 'flipflops slides beach thongs', 'shoesflipflops'),
    ('slippers', 'shoes', 'Slippers and clogs', 'slipper clog house', 'shoesslippers shoesclogs'),
    ('loafers', 'shoes', 'Loafers and moccasins', 'loafer moccasin boat deck slip on', 'shoesloafers shoesmoccasin shoesboat'),
    ('dress-shoes', 'shoes', 'Dress shoes', 'oxford brogues derby monk formal leather', 'shoesoxford shoesbrogues shoesderby shoesmonk'),
    ('work-boots', 'shoes', 'Work boots', 'logger construction steel toe boots', 'bootswork bootslogger boots'),
    ('combat-boots', 'shoes', 'Combat boots', 'tactical army military police boots', 'bootscombat bootstactical shoestactical'),
    ('hiking-boots', 'shoes', 'Hiking boots', 'winter outdoor trail snow boots', 'bootshiking bootswinter'),
    ('cowboy-boots', 'shoes', 'Cowboy boots', 'western boots', 'bootscowboy'),
    ('biker-boots', 'shoes', 'Biker boots', 'motorcycle motocross boots', 'bootsbiker bootsmotorcross'),
    ('ankle-boots', 'shoes', 'Ankle boots', 'chelsea casual boots', 'bootsankle bootschelsea bootscasual'),
    ('long-boots', 'shoes', 'Long boots', 'knee high rubber rain boots', 'bootslong bootskneehigh'),
    ('socks', 'shoes', 'Socks', 'sock sports', 'socks'),
    ('flippers', 'shoes', 'Flippers', 'fins diving swim', 'shoesflippers'),
    ('shoe-covers', 'shoes', 'Shoe covers', 'overshoes medical clean', 'shoescovers'),
    ('novelty-shoes', 'shoes', 'Costume shoes', 'novelty costume', 'shoesnovelty'),

    ('caps', 'hats', 'Caps', 'baseball cap trucker snapback', 'hatcap player_hatcap'),
    ('army-caps', 'hats', 'Army caps', 'military patrol cap', 'hatcaparmy'),
    ('beanies', 'hats', 'Beanies', 'beanie knit wool winter', 'hatbeanie'),
    ('bucket-hats', 'hats', 'Bucket hats', 'bucket fishing', 'hatbucket'),
    ('visors', 'hats', 'Visors', 'visor sun golf', 'hatvisor'),
    ('cowboy-hats', 'hats', 'Cowboy hats', 'western stetson', 'hatcowboy'),
    ('fedoras', 'hats', 'Fedoras and top hats', 'fedora trilby top hat boater straw', 'hatfedora hattophat hatboater hat'),
    ('flat-caps', 'hats', 'Flat caps', 'flat cap newsboy', 'hatflatcap'),
    ('sun-hats', 'hats', 'Sun hats', 'sun beach straw', 'hatsun'),
    ('uniform-hats', 'hats', 'Uniform hats', 'police sheriff campaign officer pilot', 'hatcampaign hatuniform'),
    ('bandanas', 'hats', 'Bandanas', 'bandana headband durag pirate', 'bandana'),
    ('motorcycle-helmets', 'hats', 'Motorcycle helmets', 'motorbike helmet', 'helmetmotor helmet'),
    ('bike-helmets', 'hats', 'Bike helmets', 'bicycle cycle skate helmet', 'helmetcycle'),
    ('tactical-helmets', 'hats', 'Tactical helmets', 'swat army military helmet', 'helmettactical'),
    ('hard-hats', 'hats', 'Hard hats', 'safety construction firefighter helmet', 'helmetsafety helmetfirefighter'),
    ('hair-bands', 'hats', 'Hair bands', 'headband shower cap', 'hairaccs fitted'),
    ('novelty-hats', 'hats', 'Costume hats', 'novelty costume', 'hatnovelty'),

    ('balaclavas', 'masks', 'Balaclavas', 'ski mask robber', 'wrapbalaclava'),
    ('neck-gaiters', 'masks', 'Neck gaiters', 'gaiter buff scarf', 'wrapneckgaiter wrap'),
    ('face-bandanas', 'masks', 'Face bandanas', 'bandana mask', 'wrapbandana'),
    ('face-masks', 'masks', 'Face masks', 'surgical dust medical mask', 'maskssurgical masksdust'),
    ('respirators', 'masks', 'Respirators', 'gas mask respirator', 'masksrespirator masksgas'),
    ('tactical-masks', 'masks', 'Tactical masks', 'military airsoft skull mask', 'maskstactical'),
    ('diving-masks', 'masks', 'Diving masks', 'scuba snorkel hood', 'masksdiving wrapscuba'),
    ('party-masks', 'masks', 'Party masks', 'novelty animal masquerade halloween costume mask', 'masks'),
    ('hoods', 'masks', 'Hoods', 'hood cover', 'wraphood'),

    ('aviators', 'glasses', 'Aviators', 'aviator sunglasses pilot shades', 'shadesaviators'),
    ('square-sunglasses', 'glasses', 'Square sunglasses', 'shades square', 'shadessquare shades'),
    ('rectangle-sunglasses', 'glasses', 'Rectangle sunglasses', 'shades slim rectangle', 'shadesrectangle'),
    ('round-sunglasses', 'glasses', 'Round sunglasses', 'shades round', 'shadesround'),
    ('cat-eye-sunglasses', 'glasses', 'Cat-eye sunglasses', 'shades cat eye butterfly', 'shadescateye shadesbutterfly'),
    ('wrap-sunglasses', 'glasses', 'Wrap sunglasses', 'shades wraparound sport shield', 'shadeswrap shadesshield'),
    ('sports-sunglasses', 'glasses', 'Sports sunglasses', 'shades sport safety', 'shadessports shadessafety'),
    ('novelty-sunglasses', 'glasses', 'Party sunglasses', 'novelty fun shades', 'shadesnovelty'),
    ('eyeglasses', 'glasses', 'Eyeglasses', 'reading glasses specs clear prescription', 'specs'),
    ('safety-glasses', 'glasses', 'Safety glasses', 'work protective glasses', 'specssafety'),
    ('goggles', 'glasses', 'Goggles', 'ski biker tactical goggles', 'goggles'),

    ('casual-gloves', 'gloves', 'Casual gloves', 'leather glove', 'gloves'),
    ('sports-gloves', 'gloves', 'Sports gloves', 'gym cycling golf motocross glove', 'glovessports'),
    ('tactical-gloves', 'gloves', 'Tactical gloves', 'swat police army glove', 'glovestactical'),
    ('work-gloves', 'gloves', 'Work gloves', 'rubber heat welding chemical glove', 'gloveswork glovesheatresistant gloveschemical'),
    ('medical-gloves', 'gloves', 'Medical gloves', 'latex disposable nitrile surgical glove', 'glovesdisposable'),
    ('hand-wraps', 'gloves', 'Hand wraps', 'boxing wrap bandage', 'gloveswrap'),
    ('novelty-gloves', 'gloves', 'Costume gloves', 'novelty costume', 'glovesnovelty'),

    ('chains', 'neck', 'Chains', 'necklace gold silver chain', 'necklacechain necklace'),
    ('pendants', 'neck', 'Pendants', 'necklace cross charm pendant', 'necklacependant'),
    ('chokers', 'neck', 'Chokers', 'necklace choker', 'necklacechoker'),
    ('beaded-necklaces', 'neck', 'Beaded necklaces', 'bead woven pearl necklace', 'necklacebead necklacewoven'),
    ('layered-necklaces', 'neck', 'Layered necklaces', 'multi chain necklace set', 'necklacemulti'),
    ('statement-necklaces', 'neck', 'Statement necklaces', 'riviere festoon diamond necklace', 'necklacefestoon necklaceriviere'),
    ('body-chains', 'neck', 'Body chains', 'body chain jewelry', 'bodychains'),
    ('ties', 'neck', 'Ties and bows', 'tie bow tie cravat', 'neckwear'),

    ('smartwatches', 'watches', 'Smartwatches', 'smart watch', 'watchsmart'),
    ('sports-watches', 'watches', 'Sports watches', 'digital sport watch', 'watchsports'),
    ('casual-watches', 'watches', 'Casual watches', 'casual watch', 'watchcasual watch'),
    ('dress-watches', 'watches', 'Dress watches', 'formal watch', 'watchdress'),
    ('blanc-giroux', 'watches', 'Blanc Giroux', 'luxury watch', 'watchblancgiroux'),
    ('crowex', 'watches', 'Crowex', 'luxury watch', 'watchcrowex'),
    ('medici', 'watches', 'Medici', 'luxury watch', 'watchmedici'),
    ('novak', 'watches', 'Novak', 'luxury watch', 'watchnovak'),

    ('bangles', 'bracelets', 'Bangles', 'bracelet bangle cuff', 'braceletbangle braceletcuff'),
    ('chain-bracelets', 'bracelets', 'Chain bracelets', 'bracelet gold silver chain', 'braceletchain bracelet'),
    ('beaded-bracelets', 'bracelets', 'Beaded bracelets', 'bead woven leather bracelet', 'braceletbeaded braceletwoven'),
    ('diamond-bracelets', 'bracelets', 'Diamond bracelets', 'ice tennis bracelet', 'braceletdiamond'),
    ('wristbands', 'bracelets', 'Wristbands', 'festival club paper band', 'braceletdisposable'),
    ('anklets', 'bracelets', 'Anklets', 'ankle chain bracelet', 'anklets'),

    ('rings', 'rings', 'Rings', 'ring biker set finger', 'rings'),
    ('signet-rings', 'rings', 'Signet rings', 'signet ring gold', 'ringssignet'),
    ('iced-rings', 'rings', 'Iced rings', 'diamond ring ice', 'ringsice'),
    ('stud-earrings', 'rings', 'Stud earrings', 'earring stud piercing', 'piercingsstud piercinginvearlobesstud'),
    ('hoop-earrings', 'rings', 'Hoop earrings', 'earring hoop piercing', 'piercingshoop piercinginvearlobeshoop'),
    ('drop-earrings', 'rings', 'Drop earrings', 'earring dangle climber piercing', 'piercingsdrop piercingsdangle piercingsclimbers'),
    ('earring-sets', 'rings', 'Earring sets', 'earring multi piercing', 'piercingsmulti piercinginvearlobes'),
    ('face-piercings', 'rings', 'Nose and lip piercings', 'nose lip ring stud piercing', 'piercinginvnose piercinginvlip'),
    ('ear-piercings', 'rings', 'Brow and ear piercings', 'eyebrow ear cartilage bar piercing', 'piercing'),

    ('bras', 'under', 'Bras', 'bra sports bra underwear', 'bra'),
    ('bikini-tops', 'under', 'Bikini tops', 'bikini swim beach top', 'brabikini'),
    ('underwear', 'under', 'Underwear', 'briefs boxers underpants thong', 'undies lingerie'),
    ('swim-bottoms', 'under', 'Swim bottoms', 'bikini bottom swim trunks', 'undiesswimming'),
    ('swimsuits', 'under', 'Swimsuits', 'bathing suit one piece swim', 'swimsuit'),

    ('animal-costumes', 'costume', 'Animal costumes', 'mascot fursuit animal suit tail', 'costume'),
    ('costume-parts', 'costume', 'Costume parts', 'mascot halloween horns helmet arms legs', 'sc'),

    ('hairstyles', 'hair', 'Hairstyles', 'hair cut', 'hair'),
    ('beards', 'hair', 'Beards', 'beard mustache stubble goatee', 'beard'),
    ('brows', 'hair', 'Brows', 'eyebrows', 'brows'),
    ('lashes', 'hair', 'Lashes', 'eyelashes', 'lashes'),
    ('body-hair', 'hair', 'Body hair', 'chest hair', 'chesthair bodyhair'),
    ('nails', 'other', 'Nails', 'fingernails toenails', 'fingernails toenails'),
    ('others', 'other', 'Other', '', ''),
)

# plain words for a type whose own reads badly (the rest keeps the noun of engine/playerpieces.py)
NOUN = {
    'undiesgstring': 'String briefs', 'undiesthong': 'Slim briefs',
    'anklets': 'Anklet', 'ankletschain': 'Ankle chain', 'ankletscuff': 'Ankle cuff', 'ankletsdiamond': 'Diamond anklet', 'ankletsprison': 'Prison ankle band',
    'ankletsweights': 'Ankle weights', 'armorarmmotorcross': 'Motocross arm guards', 'armorarmswat': 'Tactical arm guards',
    'armorlegfootball': 'Padded football pants', 'armorlegmotorcross': 'Motocross knee guards', 'armorlegswat': 'Tactical leg armor',
    'armorloadoutswat': 'SWAT belt load-out', 'armortorsobase': 'Padded armor vest', 'armortorsolaw': 'Police vest',
    'armortorsomilitary': 'Military plate carrier', 'armortorsomotorcross': 'Motocross body armor', 'armortorsoswat': 'SWAT vest',
    'backpacktank': 'Diving air tank', 'badgehighwaypatrolsheriff': 'Sheriff star badge', 'bagstrapbackpack': 'Backpack straps',
    'bandanaheadband': 'Headband bandana', 'beltattachmentconstruction': 'Tool belt', 'beltattachmentfannypack': 'Fanny pack',
    'beltattachmentharness': 'Climbing harness', 'beltattachmentmilitary': 'Military duty belt', 'beltattachmentoutdoors': 'Knife sheath',
    'beltattachmentpolice': 'Police duty belt', 'beltbucklesplate': 'Belt buckle', 'beltbucklesframe': 'Snake belt buckle',
    'braceletdisposable': 'Wristband', 'braceletmulti': 'Bracelet set', 'braceletprison': 'Handcuff', 'brafullcup': 'Full-cup bra',
    'brasports': 'Sports bra', 'costumetail': 'Mermaid tail', 'fullbodysport': 'Sports suit', 'gilethivis': 'Hi-vis vest', 'giletbiker': 'Biker vest',
    'giletcasual': 'Casual vest', 'gilettactical': 'Tactical vest', 'gloveschemical': 'Rubber gloves', 'glovesheatresistant': 'Heat-resistant gloves',
    'gloveswrap': 'Hand wraps', 'gogglesnovelty': 'Party goggles', 'hairaccsband': 'Hair band', 'helmetcycle': 'Bike helmet', 'helmetsafety': 'Hard hat',
    'holsterslegtactical': 'Leg holster', 'holsterslegutility': 'Utility leg strap', 'holstersshoulderpolice': 'Shoulder holster',
    'holstersshouldertactical': 'Tactical shoulder harness', 'holsterswaistpolice': 'Belt holster', 'jacketracer': 'Racing jacket',
    'jacketcoaching': 'Coach jacket', 'lightssports': 'Bike lights', 'lingerieteddy': 'Lace bodysuit', 'necklacebead': 'Beaded necklace',
    'neckwearpussybow': 'Blouse bow', 'pantspyjama': 'Pajama pants', 'patchpolicegeneric': 'Police shoulder patches', 'patchswatgeneric': 'SWAT patches',
    'piercinginvearlobeshoop': 'Small hoop earrings', 'piercinginvearlobesmulti': 'Small earring set', 'piercinginvearlobesstud': 'Small stud earrings',
    'piercinginvliphoop': 'Lip ring', 'piercinginvnosestud': 'Nose stud', 'piercinginvupearrtbar': 'Ear bar', 'piercingsclimbers': 'Climber earrings',
    'piercingsdangle': 'Dangle earrings', 'piercingsdrop': 'Drop earrings', 'piercingshoop': 'Hoop earrings', 'piercingsmulti': 'Earring set',
    'piercingsstud': 'Stud earrings', 'pinsbadge': 'Pilot wings pin', 'pinsmilitary': 'Military pins', 'ringsmulti': 'Ring set', 'shadesaviators': 'Aviator sunglasses',
    'shadesnovelty': 'Party sunglasses', 'shadesrectangle': 'Rectangle sunglasses', 'shadesround': 'Round sunglasses', 'shadessquare': 'Square sunglasses',
    'shadeswrap': 'Wrap sunglasses', 'shoesnovelty': 'Monster feet', 'slingsmedical': 'Medical arm sling', 'specialcasegeneric': 'Climbing rope',
    'specsaviators': 'Aviator glasses', 'swimsuitlongsleeve': 'Long-sleeve swimsuit', 'sweatshirtvneck': 'V-neck sweatshirt', 'sweatshirtzipneck': 'Zip-neck sweatshirt',
    'tagname': 'Name bar', 'tshirtscoop': 'Scoop-neck T-shirt', 'tshirtcrop': 'Cropped T-shirt', 'tshirtsports': 'Sports T-shirt', 'vestshawlcollar': 'Shawl-collar waistcoat',
    'masksnovelty': 'Party mask', 'hatnovelty': 'Costume hat', 'glovesnovelty': 'Costume gloves', 'wrapscuba': 'Diving hood', 'necklacemulti': 'Layered necklace',
    'schelmetdemon': 'Horned costume helmet', 'schelmetgeneric': 'Costume helmet', 'schornsdemon': 'Costume horns', 'sceyes': 'Costume eyes', 'scmouth': 'Costume mouth',
    'undiesswimming_fr1': 'Bikini bottoms', 'gogglestactical': 'Night vision goggles', 'gogglestech': 'VR headset', 'costumeanimal': 'Animal onesie',
    'scloweraccsdemon': 'Costume legs', 'scupperaccsdemon': 'Costume shoulders', 'scupperaccsgeneric': 'Costume shoulders', 'scuppergarmentdemon': 'Costume top',
}
# single garments, looked at one by one: type_number (both bodies) or type_body_number
NAMES = {
    'armortorsoswat_000': 'Heavy SWAT armor', 'armortorsoswat_001': 'SWAT vest', 'backpacktank_001': 'Firefighter air pack',
    'badgepolicegeneric_000': 'Police badge', 'badgepolicegeneric_002': 'Vice-Dale police badge', 'badgepolicegeneric_003': 'Watson Bay police badge',
    'badgepolicegeneric_004': 'Eight-point police badge', 'badgepolicegeneric_005': 'Plain shield badge', 'badgepoliceofficer_001': 'Police badge on a neck chain',
    'badgepoliceofficer_002': 'Police badge on a belt clip', 'badgepoliceofficer_003': 'Vice City police badge',
    'beltattachmentconstruction_000': 'Tool belt', 'beltattachmentconstruction_001': 'Belt pouch', 'beltattachmentconstruction_002': 'Phone pouch',
    'beltattachmentconstruction_003': 'Key chain', 'beltattachmentmilitary_002': 'Military ammo belt', 'beltattachmentmilitary_003': 'Thigh pouch',
    'beltattachmentmilitary_006': 'Radio pouch', 'beltattachmentoutdoors_000': 'Long knife sheath', 'beltattachmentoutdoors_001': 'Knife in a sheath',
    'cs_beltattachmentoutdoors_000': 'Belt pouch with keys', 'beltbucklesplate_000': 'Eagle belt buckle', 'beltbucklesplate_002': 'Plain belt buckle',
    'tagname_000': 'Name bar', 'tagname_001': 'ID cards on a clip', 'tagname_002': 'Pilot wings', 'tagname_003': 'ID card on a lanyard', 'tagname_004': 'Dog tags',
    'tagname_005': 'Uniform name tapes', 'tagname_006': 'Name tag', 'tagname_007': 'Dog tags on a long chain',
    'headphonesover_002': 'Ear defenders', 'headphonesover_004': 'Headset with a microphone', 'headphonesover_005': 'Tactical headset',
    'headphonesinner_000': 'Wired earpiece', 'headphonesinner_001': 'Wireless earbuds',
    'helmettactical_000': 'Combat helmet with a headset', 'helmettactical_001': 'Army helmet', 'helmettactical_002': 'Pilot helmet with a microphone', 'helmettactical_003': 'Pilot helmet',
    'helmetmotor_000': 'Motocross helmet', 'helmetmotor_001': 'Half helmet', 'helmetmotor_002': 'Open-face helmet', 'helmetmotor_003': 'Open-face helmet with a peak',
    'helmetmotor_004': 'Full-face helmet', 'helmetmotor_005': 'Cyber helmet', 'helmetcycle_000': 'Skate helmet',
    'hairaccsband_000': 'Flower crown', 'hairaccsband_003': 'Tiara', 'hatnovelty_008': 'Deer hood', 'towelshower_002': 'Waist towel',
    'masksnovelty_044': 'Rubber mask', 'masksnovelty_046': 'Werewolf mask', 'masksnovelty_047': 'Gorilla mask', 'masksnovelty_048': 'Rabbit mask',
    'masksnovelty_050': 'Sea creature mask', 'masksnovelty_053': 'Old man mask', 'masksnovelty_057': 'Scarred man mask', 'masksnovelty_058': 'Parrot mask',
    'masksnovelty_059': 'Cat mask', 'masksnovelty_060': 'Fox mask', 'masksnovelty_066': 'Rooster mask', 'masksnovelty_071': 'Smiling man mask',
    'masksnovelty_072': 'Hero mask', 'masksnovelty_073': 'Panther mask', 'masksnovelty_075': 'Skull doll mask', 'masksmasquerade_011': 'Rabbit masquerade mask',
    'schelmetgeneric_000': 'Pyramid hat', 'cs_schelmetgeneric_001': 'Dark glasses', 'schelmetdemon_000': 'Skull costume mask',
    'maskstactical_000': 'Ballistic face shield', 'maskstactical_001': 'Ballistic face shield, open eyes', 'maskstactical_002': 'Full-face respirator',
    'maskstactical_003': 'Plated face mask', 'maskstactical_004': 'Half-face respirator', 'masksdiving_002': 'Diving mask with a regulator', 'masksdiving_001': 'Snorkel mask',
    'gilettactical_000': 'Tactical load vest', 'giletlifevest_002': 'Slim life vest',
}
# never in the lists (they can still be put on by their code): nothing nude, sexual or crude
SKIP = ('tapepasties', 'brabondage', 'costumebondage', 'beltattachmentnovelty', 'gogglesnovelty', 'glovesnovelty_mr1_003', 'undiesthong_mr1_003',
        'masksnovelty_mr1_067', 'scupperaccsgeneric_mr1_004')

MODEL = re.compile(r'(?:^|_)(?P<type>[a-z0-9]+)_(?P<body>fr1|mr1)_(?P<num>\d{3})(?:_|$)')
_BEGIN = sorted(((b, k[0]) for k in KINDS for b in k[4].split()), key=lambda x: -len(x[0]))
_KIND = {k[0]: k for k in KINDS}


def split(model):
    """(type, body, number) of a model's or a garment's internal name, or None."""
    m = MODEL.search(model or '')
    return (m.group('type'), m.group('body'), m.group('num')) if m else None


def kind_of(kind):
    """The kind a garment type belongs to (its longest known beginning; 'others' for none)."""
    return next((k for b, k in _BEGIN if kind.startswith(b)), 'others')


def group_of(kind):
    return _KIND[kind][1]


def skipped(model):
    s = split(model)
    return bool(s) and (s[0] in SKIP or f'{s[0]}_{s[1]}_{s[2]}' in SKIP)


def name_of(model, noun=''):
    """(plain noun, whether it stands for this one garment only) of a model."""
    s = split(model)
    if not s:
        return noun, False
    own = NAMES.get(('cs_' if model.startswith('cs_') else '') + f'{s[0]}_{s[2]}') or (NAMES.get(f'{s[0]}_{s[2]}') if not model.startswith('cs_') else None)
    return (own, True) if own else (NOUN.get(f'{s[0]}_{s[1]}') or NOUN.get(s[0], noun), False)


_ROWS = None


# the 3D library's files of these don't say where on the body they belong, and would be drawn beside it: they count as
# pieces without a 3D preview (all 1,359 files were put on and measured; ui/wardrobe/regrip.js mends two others)
NO_3D = frozenset(('helmetmotor_fr1_001_small_ws00_full', 'necklacependant_mr1_012_regular_ws00_full', 'piercingsstud_mr1_000_ear_c_ws00_full'))


def rows():
    """engine/playerpieces.py's table with the plain names, numbered again where a character has several of one name."""
    global _ROWS
    if _ROWS is None:
        import playerpieces
        lines = [line.split('|') for line in playerpieces.ROWS.strip().split('\n')]
        seen = {}
        for r in lines:
            r[4] = name_of(r[6], r[4])[0] or r[4]
            seen[(r[0], r[4])] = seen.get((r[0], r[4]), 0) + 1
        at = {}
        for r in lines:
            k = (r[0], r[4])
            at[k] = at.get(k, 0) + 1
            r[5] = str(at[k]) if seen[k] > 1 else ''
            if r[6] in NO_3D:
                r[7] = ''
        _ROWS = '\n'.join('|'.join(r) for r in lines) + '\n'
    return _ROWS
