"use strict";
/* FullTrak: lista di tracciamenti. Per ora un solo tipo: "animanga" (tier list di anime e manga).
   Dati: localStorage "fulltrak-dati" + file fulltrak.json in un repo GitHub privato (sincronizzazione). */

const FT_VERSION = "1.19"; // la scrive "Pubblica FullTrak.ps1": non cambiarla a mano
const FT_FORMAT = 1; // formato di fulltrak.json (campo v): si alza solo quando una versione vecchia dell'app rovinerebbe i dati nuovi, insieme alla conversione in normalize
const KEY = "fulltrak-dati", KCFG = "fulltrak-github", KVIEW = "fulltrak-vista", FILE = "fulltrak.json";
const DEFAULT_TYPES = [["A", "Anime"], ["M", "Manga"], ["W", "Manhwa"], ["H", "Manhua"], ["S", "Sequel"], ["O", "SpinOff"]];
// Elenchi di cose "da una volta" (film, volumi unici): ognuna con nome, date, riviste/riletture e collegamento (solo per le date).
const ONE = {
  filmList: { count: "films", label: "Film", add: "+ Film", t: "ANIME", again: "Rivisto", agains: "Riviste", box: "frw" },
  volList: { count: "volumes", label: "Volume", add: "+ Volume unico", t: "MANGA", again: "Riletto", agains: "Riletture", box: "vrr" },
};
// Sotto-serie (sequel, spin-off, prequel…) stanno tutte in it.sequels; kind = id del tipo con sub = true (crea una zona nei dettagli).
const seqKind = (t, x) => typeName(t, x.kind);
// Ordini dentro una fascia (tier.sort); "…d" = decrescente.
const SORTS = { manual: "Preferenza", order: "Cronologico ↑", orderd: "Cronologico ↓", alpha: "Alfabetico A→Z", alphad: "Alfabetico Z→A" };
const DEFAULT_TIERS = [
  ["AMALA", "#ff00ff"], ["A-DO-VO♥", "#ff80ab"], ["ADORO", "#00e000"], ["M'È GARBATO", "#2e9e3e"],
  ["MEH GARBATO", "#06b8b8"], ["POTEVO ANCHE FARE ALTRO EH", "#4f86e0"], ["NON MI HA PRESO", "#ff4040"],
  ["MILAN", "#a0602a"], ["DROPPATO", "#a64dff"], ["BOH/IN SOSPESO/IMPOSSIBILE DA VALUTARE/ABORTITO", "#ffe000"],
];
// Estratto conto: categorie di base (come nel foglio Excel): id, nome, colore, obiettivo al mese, tipo ("" spesa, "in" entrata = toglie dalle spese, "out" fuori dal totale).
const CONTO_CATS = [
  ["spesa", "Spesa", "#4caf50", 200], ["affitto", "Affitto casa", "#8d6e63"],
  ["luce", "Luce", "#ffca28"], ["gas", "Gas", "#ff8f00"], ["acqua", "Acqua", "#42a5f5"], ["casa", "Casa e tasse", "#a1887f"],
  ["cibo", "Cibo", "#ff7043", 125], ["abbigl", "Vestiti", "#ec407a"], ["fumetti", "Fumetti", "#ab47bc", 150],
  ["abbon", "Altri Abbonamenti", "#5c6bc0"], ["trasporti", "Trasporti", "#26a69a"],
  ["salute", "Salute", "#f06292"], ["sport", "Sport", "#7cb342"], ["burocrazia", "Commissioni e burocrazia", "#b0bec5"],
  ["ignoto", "Ignoto", "#9e9e9e"], ["altro", "Altro", "#78909c"], ["regali", "Regali", "#e53935"], ["vacanze", "Vacanze", "#29b6f6"],
  ["rimb", "Pagamenti rimborsati", "#bdbdbd", 0, "out"], ["vendite", "Vendite", "#9ccc65", 0, "in"], ["vincite", "Vincite/Rimborsi", "#d4e157", 0, "in"],
];
const contoBlank = () => ({ id: "conto", type: "conto", name: "Estratto conto", catsU: 0, saveGoal: 0, items: [], months: {}, deleted: {},
  cats: CONTO_CATS.map(([id, name, color, goal = 0, kind = ""]) => ({ id, name, color, goal, kind })) });
// 1.4: Cose da fare (checklist) e Settimana (abitudini del foglio HABIT): vedi le loro sezioni più sotto.
const todoBlank = () => ({ id: "todo", type: "todo", name: "Cose da fare", items: [], deleted: {}, cats: [], catsU: 0 });
// 1.7: "Progetti" = una seconda lista come Cose da fare, coi progetti al posto delle categorie (id fissi: uguale su ogni dispositivo)
const projBlank = () => ({ ...todoBlank(), id: "progetti", name: "Progetti", proj: true,
  cats: [{ id: "p-fulltrak", name: "FullTrak", color: "#7c4dff" }, { id: "p-frugames", name: "Frugames", color: "#ff9800" }] });
// 1.7: Liste = nomi da ricordare (con link), divisi in categorie: stesso codice di Cose da fare, senza spunta
const listeBlank = () => ({ ...todoBlank(), id: "liste", name: "Liste", names: true });
// 1.10: Libreria = copia della biblioteca di Libib, collezioni = categorie (vedi la sezione Libreria più sotto)
const libriBlank = () => ({ id: "libri", type: "libri", name: "Libreria", items: [], deleted: {}, cats: [], catsU: 0 });
// 1.7: Cibo = Spesa + Dispensa + Menù della dieta; categorie = posti della dispensa (id fissi)
// 1.11: Pringles = gusti da collezionare (catalogo nella sezione Pringles più sotto)
// 1.12: Partite = partite di calcio viste (dati da ESPN, sezione Partite più sotto)
const partiteBlank = () => ({ id: "partite", type: "partite", name: "Partite", items: [], deleted: {} });
// 1.14: Pokémon = voti dati ai Pokémon con gli amici (sezione Pokémon più sotto)
const pokemonBlank = () => ({ id: "pokemon", type: "pokemon", name: "Pokémon", people: [], peopleU: 0, items: [], deleted: {} });
const pkcarteBlank = () => ({ id: "pkcarte", type: "pkcarte", name: "Carte Pokémon", items: [], deleted: {} });
const ST_GROUPS = [["sg-stadio", "Stadio"], ["sg-tour", "Tour"], ["sg-shop", "Shop"]];
const ST_CRIT = [["zona", "Zona", "sg-stadio"], ["esterno", "Esterno", "sg-stadio"], ["spalti", "Spalti", "sg-stadio"], ["interni", "Interni", "sg-stadio"],
  ["guida", "Guida", "sg-tour"], ["cose", "Cose", "sg-tour"], ["memorabilia", "Memorabilia", "sg-tour"], ["fornitura", "Fornitura", "sg-shop"], ["stile", "Stile", "sg-shop"], ["carte", "Carte", "sg-shop"]];
const stadiBlank = () => ({ id: "stadi", type: "stadi", name: "Stadi", groups: ST_GROUPS.map(([id, name]) => ({ id, name })), crit: ST_CRIT.map(([id, name, g]) => ({ id, name, g })), critU: 0, items: [], deleted: {} });
// 1.18: Video = canali YouTube scelti; le parole chiave dei loro video stanno in video.json, che scrive solo leggi-video.py (sezione Video più sotto)
const videoBlank = () => ({ id: "video", type: "video", name: "Video", items: [], deleted: {} });
// 1.17: Quiz = raccolta dei quiz giornalieri (sezione Quiz più sotto); categorie con id fissi, uguali su ogni dispositivo
const quizBlank = () => ({ id: "quiz", type: "quiz", name: "Quiz", items: [], deleted: {}, catsU: 0,
  cats: [["parole", "Parole", "#4caf50"], ["geografia", "Geografia", "#2196f3"], ["logica", "Logica", "#9c27b0"], ["matematica", "Matematica", "#ff9800"], ["musica", "Musica", "#e91e63"],
    ["videogiochi", "Videogiochi", "#f44336"], ["sport", "Sport", "#009688"], ["storia", "Storia", "#795548"]].map(([id, name, color]) => ({ id: "qz-" + id, name, color })) });
const pringlesBlank = () => ({ id: "pringles", type: "pringles", name: "Pringles", items: [], deleted: {} });
// Catalogo dei gusti (fonti e regole nella sezione Pringles più sotto)
// Foto: "K…" = images.kglobalservices.com/www.pringles.com…, "T…" = www.taquitos.net/im/… (prImg)
const PRINGLES = {
  it: [["Original", "K_it/it_it/product/product_6598149/prod_img-6598525_05053990138722_a1n1_org_3d.png"], ["Paprika", "K_it/it_it/product/product_6581769/prod_img-6584229_05053990161669_a1n1_hpr_3d.png"], ["Sour Cream & Onion", "K_it/it_it/product/product_6598150/prod_img-6598524_05053990127740_a1n1_sco_3d.png"], ["Hot & Spicy", "K_it/it_it/product/product_6609586/prod_img-6609835_05053990127665_a1n1_hs_3d.png"], ["Pizza", "K_it/it_it/product/product_8491992/prod_img-5739503_pringles_pizza.png"], ["Texas Barbecue", "K_it/it_it/product/product_6786220/prod_img-6793285_05053990127627_a1n1_bbq_3d.png"], ["Ketchup", "K_it/it_it/product/product_6595010/prod_img-6597300_05053990146864_a1n1_ket_3d.png"], ["Emmental", "K_it/it_it/product/product_6574770/prod_img-6575492_05053990150236_a1n1_emc_3d.png"], ["Smokey Bacon", "K_it/it_it/product/product_6598984/prod_img-6599362_meghan_smokey_bacon.png"], ["Cheese & Onion", "K_it/it_it/product/product_6574745/prod_img-3358300_pringles_cheese_and_onion_new.png"], ["Mediterranean Herbs & Olives", "K_it/it_it/product/product_7828531/prod_img-7828536_frame_9.png"], ["Minis Original", "K_it/it_it/product/product_7699718/prod_img-7725186_pringles-minis-grab-and-go.png"], ["Italian Style Pesto", "K_it/it_it/product/product_8045845/prod_img-8152832_pesto_new.png"], ["Mexican Style Spicy Salsa", "K_it/it_it/product/product_8045848/prod_img-8152834_mexican.png"], ["Secret Santa", "K_it/it_it/product/product_8185767/prod_img-8185810_secret_santa-removebg-preview.png"], ["Nachos Original", "K_it/it_it/product/product_8094201/prod_img-8149348_original.png"], ["Nachos Cheese", "K_it/it_it/product/product_8094212/prod_img-8149351_cheese.png"]],
  eu: [["Salt & Vinegar", "K.uk/en_gb/product/product_3311028/prod_img-4451464_05053990138746_a1n1.png"], ["Prawn Cocktail", "K.uk/en_gb/product/product_3310719/prod_img-2927299_05053990138654_a1n1.png"], ["Sweet Paprika", "K_de/de_de/product/product_3311029/prod_img-3311065_pringles_regular_sweet_paprika_large_can.png"], ["Cream Cheese & Herbs", "K_de/de_de/product/product_5756892/prod_img-5756900_ok1.png"], ["Black Truffle & Butter", "K_de/de_de/product/product_7846064/prod_img-7846141_ok3.png"], ["Canadian Style Sweet & Smoky BBQ", "K.uk/en_gb/product/product_8045846/prod_img-8152833_bbq.png"], ["Pigs in Blankets", "K.uk/en_gb/product/product_8185764/prod_img-8185811_pringles_basepringles_pigsinblankets_sms__165g_label_a1n1.png_j-removebg-preview.png"], ["Minis BBQ", "K_ie/en_ie/product/product_7700062/prod_img-7725183_bbq_multipack_6ct.png"], ["Minis Sour Cream & Onion", "K_ie/en_ie/product/product_7700059/prod_img-7725187_sour_cream_single.png"], ["Nachos Paprika", "K_de/de_de/product/product_8094217/prod_img-8149352_paprika.png"], ["HOT Smokin' BBQ Ribs", "K.uk/en_gb/product/product_4118703/prod_img-4126558_5_11.png"], ["HOT Sweet Chilli", "K.uk/en_gb/product/product_4118726/prod_img-4126562_3_76.png"], ["HOT Kickin' Sour Cream", "K.uk/en_gb/product/product_4118716/prod_img-4126554_1_2531.png"], ["HOT Mexican Chilli & Lime", "K.uk/en_gb/product/product_4118732/prod_img-4126567_6_276.png"], ["HOT Cheese & Chilli", "K.uk/en_gb/product/product_4118058/prod_img-4126546_2_50.png"], ["HOT Flamin' Cheese", "K_gr_en/en_gr/product/product_4118058/prod_img-4126546_prod_img-4126546_stg3_hot_cheese_-_05053990175888.png"], ["HOT Fried Chicken", "K.uk/en_gb/product/product_5756896/prod_img-5756901_5053990182909.png"], ["Tzatziki", "K_gr_en/en_gr/product/product_7846061/prod_img-7846139_05053990168675_c1n1.png"], ["Cheese Fondue", "https://img-cdn.heureka.group/v1/912a0250-c80e-4aac-8a1a-9a553d9c61e0.jpg?width=400&height=400"], ["Honey Glazed Ham", "https://i.pinimg.com/564x/89/76/0e/89760e896c6b315565cd16beca1d50bd.jpg"], ["Ham & Cheese", "K_hu/hu_hu/product/product_6604910/prod_img-6594569_708471-pringles_regular_ham_amp_cheese-hch_large_can_meghan.png"], ["Ranch", "https://i5.walmartimages.com/asr/65a58318-611b-459b-8699-028da14dbf3d.4c6a3df850b856b5e02aa9602fd54ba1.jpeg"], ["Minecraft Suspicious Stew", "https://i.ebayimg.com/images/g/l5wAAOSwEc5km8tr/s-l1600.jpg"], ["Flame Spicy BBQ", "K_fr/fr_fr/product/product_11093193/prod_img-11093239_pringles-flame-spicky.png"], ["Loaded Fries Cheeseburger", "https://andalubox.com/wp-content/uploads/2026/06/WhatsApp-Image-2026-06-17-at-12.40.46.jpeg"]],
  mondo: [["Mingles Sweet & Salty", "K_us/en_us/product/product_7635943/prod_img-8163226_00038000337239_00038000337239_c1n1.png"], ["7-Layer Dip", "Tsn3/Pringles-7Layer.webp"], ["All Dressed", "Tsn2/Pringles-AllDressed.webp"], ["BBQ Steak", "Tsn2/Pringles-BBQSteak.webp"], ["Bacon & Cheese Potato", "Tsn/Pring-BaconCheese.jpg"], ["Bacon Ranch", "Tsn/Pringles-BaconRanch.jpg"], ["Beer Can Chicken", "Tsn3/Pringles-BeerCanChick.webp"], ["Beer Cheese Burger", "Tsn3/Pringles-BeerCB.webp"], ["Beer-braised Steak", "Tsn3/Pringles-BeerSteak.webp"], ["Blueberry & Hazelnut", "Tsn/Pringles-Blueberry.jpg"], ["Bourbon BBQ", "Tsn2/Pringles-BourbonBBQ.webp"], ["Bourbon Barbecue Chicken", "Tsn/Pringles-BourbonBBQ.jpg"], ["Bruschetta", "Tsn/Pringles-Brusch.jpg"], ["Buffalo Ranch", "Tsn/Pringles-BuffRanch.jpg"], ["Buffalo Ranch Dip", "Tsn/Pringles-BuffaloRanch.jpg"], ["Buffalo Wild Wings Asian Zing", "Tsn3/Pringles-BWW-Asian.webp"], ["Buffalo Wild Wings Medium Buffalo", "Tsn3/Pringles-BWW-Buffalo.webp"], ["Buffalo Wild Wings Parmesan Garlic", "Tsn3/Pringles-BWW-ParmGarlic.webp"], ["Burger King Bacon Double Cheese XL", "Tsn3/Pringles-BKBaconDouble.webp"], ["Caribbean Spiced Chicken", "Tsn3/Pringles-CaribbeanSpiced.webp"], ["Carnitas Taco", "Tsn3/Pringles-Carnitas.webp"], ["Cheddar & Sour Cream", "Tsn/Pringles-CSC.jpg"], ["Cheddar Cheese Lightly Salted", "Tsn/Pringles-Cheddar-LS.jpg"], ["Cheeseburger", "Tsn/pringles-cheeseburger.jpg"], ["Cheesy Cheese", "Tsn3/Pringles-CheesyCheese.webp"], ["Cheesy Fries", "Tsn/Pringles-CheesyFries.jpg"], ["Cheesy Jalapeño Popper", "Tsn3/Pringles-JalaPopper.webp"], ["Cheesy Quesadilla", "Tsn/Pringles-Quesadilla.jpg"], ["Cheez Ummms Cheddar & Sour Cream", "Tsn/Pringles-Ummms-CSC.jpg"], ["Cheez Ummms Mild Jalapeño Cheddar", "Tsn/Pringles-CheezUmmms-JalaChed.jpg"], ["Cheez Ums", "Tsn/Pringles-CheezUms.jpg"], ["Cheez-Ummms 4 Cheese", "Tsn/Pringles-CheezUmmms-4.jpg"], ["Chef Morgan Black Truffle Velvet Mashed Potatoes", "Tsn2/Pringles-ChefMorgan-Truffle.webp"], ["Chef Morgan Classic M5 Steak with Foie Gras", "Tsn2/Pringles-ChefMorganSteak.webp"], ["Chef Morgan French Style Chicken Twister with Morel", "Tsn2/Pringles-ChefMorgan-Chicken.webp"], ["Chile con Queso", "Tsn/Pringles-ChileConQueso.jpg"], ["Chile y Limón", "Tsn/Pringles-ChileLimon.jpg"], ["Chili Cheese Fries", "Tsn2/Pringles-ChiliCheeseFries.webp"], ["Chili Cheese", "Tsn/Pringles-ChiliCheese.jpg"], ["Churrasco", "Tsn2/Pringles-Churrasco.webp"], ["Cinnamon & Sugar", "Tsn/Pringles-CinnsSugar.jpg"], ["Crunchy Dill", "Tsn/PringlesCDill.jpg"], ["Cucumber & Sea Salt", "Tsn2/Prinkles-CukeSS.webp"], ["Curry Flavour", "Tsn/Pringles-Curry.jpg"], ["Dill Pickle", "Tsn2/Pringles-DillPickle.webp"], ["Dippers Bacon Cheddar", "Tsn3/Pringles-Dippers-BaconChed.webp"], ["Dippers French Onion", "Tsn3/Pringles-Dippers-Onion.webp"], ["Dippers Original Extra Thick", "Tsn3/Pringles-Dippers.webp"], ["Elote Mexican Street Corn", "Tsn2/Pringles-Elote.jpg"], ["Enchilada Adobada", "Tsn2/Pringles-Adobada.jpg"], ["Everything Bagel", "Tsn2/Pringles-Everything.webp"], ["Extra Hot Chili & Lime", "Tsn/Pringles-XHot.jpg"], ["Extreme Blazin' Buffalo Wing", "Tsn/Pringles-ExtremeBuffalo.jpg"], ["Extreme Kickin' Cheddar", "Tsn/PringlesExtreme-Cheddar.jpg"], ["Extreme Screamin' Dill Pickle", "Tsn/Pringles-Pickle.jpg"], ["Extreme Smokin' Hot Ranch", "Tsn/Pringles-Extreme-Ranch.jpg"], ["Extreme Torchin' Tamale", "Tsn/Pringles-Tamale.jpg"], ["Family Faves Cheddar BBQ", "Tsn/Pringles-Faves-BBQ.jpg"], ["Family Faves Taco Night", "Tsn/Pringles-Faves-Taco.jpg"], ["Family Faves White Cheddar Pop", "Tsn/Pringles-WhiteCheddarPop.jpg"], ["Fat Free Barbecue", "Tsn/Pringles-FF-BBQ.jpg"], ["Fiery Hot", "Tsn/Pringles-Fiery.jpg"], ["Food Truck Flavors Cheeseburger", "Tsn/Pringles-Truck-Cheeseburger.jpg"], ["Food Truck Flavors Kickin' Chicken Taco", "Tsn/Pringles-ChickenTaco.jpg"], ["Frank's Red Hot Chile 'n Lime", "Tsn/Pringles-Franks-ChiliLime.jpg"], ["Frank's Red Hot Original", "Tsn/Pringles-Franks-Orig.jpg"], ["Frank's Red Hot Wing Buffalo", "Tsn/Pringles-FranksWing.jpg"], ["French Fries & Ketchup", "Tsn2/Pringles-FriesKetchup.jpg"], ["French Onion Dip", "Tsn/Pringles-FrenchOnion.jpg"], ["Fried Onion Ring", "Tsn2/Pringles-FriedOnion.jpg"], ["Game Time Philly Cheesesteak", "Tsn/Pringles-Cheesesteak.jpg"], ["Game Time Zesty Queso", "Tsn/Pringles-ZestyQueso.jpg"], ["Grilled Beer Brat", "Tsn3/Pringles-BeerBrat.webp"], ["Grilled Shrimp", "Tsn/Pringles-Shrimp.jpg"], ["Harvest Blends Multigrains Farmhouse Cheddar", "Tsn2/Pringles-HarvestBlends-Ched.webp"], ["Harvest Blends Multigrains Homestyle Ranch", "Tsn2/Pringles-HarvestBlends-Ranch.webp"], ["Harvest Blends Sweet Potato Sea Salt", "Tsn2/Pringles-HarvestBlends-SPSS.webp"], ["Harvest Blends Sweet Potato Smoky BBQ", "Tsn2/Pringles-HarvestBlends-SPBBQ.png"], ["Honey Mustard", "Tsn/Pringles-HM.jpg"], ["Hot & Spicy Wonton", "Tsn/Pringles-Wonton.jpg"], ["Hot Blazin' Fried Chicken", "Tsn3/Pringles-HotBlazinChicken.webp"], ["Hot Honey", "Tsn2/Pringles-HotHoney.jpg"], ["Hot Ones Los Calientes Barbacoa", "Tsn2/Pringles-HotOnes-Barbacoa.webp"], ["Hot Ones Los Calientes Rojo", "Tsn2/Pringles-HotOnes-Rojo.webp"], ["Hot Scary Cheese & Chilli", "Tsn3/Pringles-HotChiliCheese.webp"], ["Italian Meatball", "Tsn3/Pringles-ItalianMeatball.webp"], ["Jalapeno", "Tsn/Pringles-Jala.jpg"], ["Jalapeno Cheddar", "Tsn/Pringles-JalaChed.jpg"], ["Jalapeño Bacon", "Tsn/Pringles-JalaBacon.jpg"], ["Jamaican Jerk", "Tsn/Pringles-Jerk.jpg"], ["Las Meras Meras Habaneras", "Tsn2/Pringles-Habaneras.webp"], ["Lime & Tart", "Tsn2/Pringles-LimeTart.webp"], ["Loaded Baked Potato", "Tsn/Pringles-LoadedBP.jpg"], ["Loaded Potato Skins", "Tsn3/Pringles-LoadedPotato.webp"], ["Loud Mighty Margherita Pizza", "Tsn/Pringles-Loud-MargPizza.jpg"], ["Loud Salsa Fiesta", "Tsn/Pringles-Loud-Salsa.jpg"], ["Loud Spicy Queso", "Tsn/Pringles-Loud-Queso.jpg"], ["Loud Super Cheesy Italian", "Tsn/Pringles-Loud-Italian.jpg"], ["Loud Zesty Ranch Corn Crisps", "Tsn/Pringles-Loud-Ranch.jpg"], ["Mango Salsa", "Tsn/Pringles-MangoSalsa.jpg"], ["Meaty Cheese Lasagna", "Tsn3/Pringles-MeatyLasagna.webp"], ["Medium Buffalo Wing", "Tsn3/Pringles-BuffWing.webp"], ["Medium Ghost Pepper Ranch", "Tsn3/Pringles-GhostRanch.webp"], ["Medium Spicy Guacamole", "Tsn3/Pringles-SpicyGuac2025.webp"], ["Medium Spicy Loaded Nachos", "Tsn3/Pringles-SpicyLoadedNachos.webp"], ["Memphis BBQ", "Tsn/Pringles-MemphisBBQ.jpg"], ["Mild Carolina Pulled Pork", "Tsn3/Pringles-CarolinaPulled.webp"], ["Minecraft Spicy TNT", "Tsn2/Pringles-MinecraftTNT.webp"], ["Mingles BBQ & Pizza", "Tsn3/Pringles-Mingles-BBQPizza.webp"], ["Mingles Cheddar & Sour Cream", "Tsn2/Pringles-Mingles-CSC.webp"], ["Mingles Cinnamon & Sugar", "Tsn3/Pringles-Mingles-Cinn.webp"], ["Mingles Dill Pickle & Ranch", "Tsn2/Pringles-Mingles-Pickle.webp"], ["Mingles Jalapeño & Queso", "Tsn3/Pringles-Mingles-JalaQueso.webp"], ["Mingles Sharp White Cheddar & Ranch", "Tsn2/Pringles-Mingles-WhiteRanch.webp"], ["Multi Grain Cheesy Cheddar", "Tsn/Pringles-Multi-Ched.jpg"], ["Multi Grain Creamy Ranch", "Tsn/Pringles-Multi-Ranch.jpg"], ["Multi Grain Truly Original", "Tsn/Pringles-Multi-Orig.jpg"], ["Nashville Hot Chicken", "Tsn2/Pringles-NashvilleChicken.jpg"], ["Nissin Top Ramen Chicken", "Tsn/Pringles-TopRamen.jpg"], ["Onion Crouton Soup", "Tsn/Pringles-OnionCrouton.jpg"], ["Orange Colored Crisps", "Tsn/Pringles-Orange.jpg"], ["Original 100 Calorie Packs", "Tsn/Pringles100cal.jpg"], ["Original Colored Crisps Blue Summer 2004", "Tsn/Pringles-Blue.jpg"], ["Original Colored Crisps Red Summer 2004", "Tsn/Pringles-Colored-Summer04.jpg"], ["Original Lightly Salted", "Tsn2/Pringles-LightlySalted.jpg"], ["Parmesan & Roasted Garlic", "Tsn2/Pringles-ParmGarlic.jpg"], ["Pecan Pie", "Tsn/Pringles-PecanPie.jpg"], ["Philly Cheesesteak", "Tsn2/Pringles-PhillyCheese.jpg"], ["Pickle Rick", "Tsn2/Pringles-PickleRick.jpg"], ["Pigs in a Blanket", "Tsn/Pringles-Pigs.jpg"], ["Pizza-licious", "Tsn/Pringles-PL.jpg"], ["Prints Daytona 500", "Tsn/PringlesPrints-Daytona.jpg"], ["Prints Guinness World Records 2006", "Tsn/Pringles-Guiness2006.jpg"], ["Prints Music Trivia", "Tsn/Pringles-PrintsMusic.jpg"], ["Prints Trivial Pursuit", "Tsn/Pringles-Prints-Orig.jpg"], ["Ranch-Rageous", "Tsn/pringlesranchrageous.jpg"], ["Reduced Fat Original", "Tsn/Pringles-ReducedFat.jpg"], ["Restaurant Cravers Cheeseburger", "Tsn/Pringles-Rest-CB.jpg"], ["Restaurant Cravers Cheesy Fries", "Tsn/Pringles-RC-CheesyFries.jpg"], ["Restaurant Cravers Mexican Layered Dip", "Tsn/Pringles-Rest-Mexican.jpg"], ["Restaurant Cravers Mozzarella Sticks & Marinara", "Tsn/Pringles-Rest-Mozz.jpg"], ["Restaurant Cravers Onion Blossom", "Tsn/Pringles-Rest-Onion.jpg"], ["Restaurant Cravers Slow Cooked BBQ", "Tsn/Pringles-RC-SlowCookedBBQ.jpg"], ["Reuben", "Tsn2/Pringles-Reuben.jpg"], ["Rewind Edition Cheddar Cheese", "Tsn/Pringles-Rewind-Cheddar.jpg"], ["Rewind Edition Newfangled Potato Crisps The Original", "Tsn/Pringles-Retro.jpg"], ["Rewind Edition Sour Cream & Onion", "Tsn/Pringles-Rewind-SCO.jpg"], ["Rice Fusion Indian Chicken Tikka Masala", "Tsn2/Pringles-Rice-Masala.jpg"], ["Rice Fusion Malaysian Red Curry", "Tsn2/Pringles-Rice-Curry.jpg"], ["Rice Fusion Peking Duck with Hoisin Sauce", "Tsn2/Pringles-Rice-Peking.jpg"], ["Ridges Original", "Tsn/Pringles-Ridges-Orig.jpg"], ["Roasted Turkey", "Tsn2/Pringles-Turkey.jpg"], ["Rotisserie Chicken", "Tsn2/Pringles-RotisChick.jpg"], ["Sabor Boo Yah!", "Tsn2/Pringles-BooYah.webp"], ["Sabor Drop Surprise", "Tsn2/Pringles-DropSurprise.webp"], ["Salsa", "Tsn/Pringles-Salsa.jpg"], ["Salsa Verde", "Tsn/Pringles-SalsaVerde.jpg"], ["Salsa de Chile Habanero", "Tsn/Pringles-SalsaHaba.jpg"], ["Scorchin' BBQ", "Tsn2/Pringles-ScorchinBBQ.jpg"], ["Scorchin' Buffalo", "Tsn2/Pringles-Scorchin-Buff.jpg"], ["Scorchin' Cheddar", "Tsn2/Pringles-ScorchinChed.jpg"], ["Scorchin' Chili & Lime", "Tsn2/Pringles-ScorchinChiliLime.jpg"], ["Scorchin' Hot Ones Los Calientes Verde", "Tsn2/Pringles-LosCalientesVerde.jpg"], ["Scorchin' Hot Ones The Classic Hot Sauce", "Tsn2/Pringles-ScorchinClassicHot.jpg"], ["Scorchin' Medium BBQ", "Tsn2/Pringles-Scorchin-MediumBBQ.webp"], ["Scorchin' Sour Cream & Onion", "Tsn2/Pringles-Scorchin-SCO.jpg"], ["Scorchin' Wavy Loaded Nachos", "Tsn2/Pringles-ScorchinWavyNachos.jpg"], ["Seaweed", "Tsn/Pringles-Seaweed.jpg"], ["Select Bold Crunch Jalapeno Ranch", "Tsn/PringlesSelect-JalaRanch.jpg"], ["Select Bold Crunch Potato Cheddar Jack", "Tsn/PringlesSelect-CheddarJack.gif"], ["Select Bold Crunch Potato Southwestern Barbecue", "Tsn/Pringles-SelectSWB.jpg"], ["Select Cinnamon Sweet", "Tsn/PringlesSelect-CinnSweet.jpg"], ["Select Parmesan Garlic", "Tsn/PringlesSelect-ParmGar.jpg"], ["Select Sun Dried Tomato", "Tsn/PringlesSelect-Tomato.jpg"], ["Select Sweet Potato Honey Chipotle Barbecue", "Tsn/Pringles-SelectHoneyChip.jpg"], ["Select Szechuan Barbecue Rice Crisps", "Tsn/Pringles-Select-Szech.jpg"], ["Seriously Rich Cheesy Garlic", "Tsn3/Pringles-Korea-CheesyGarlic.webp"], ["Sharp White Cheddar", "Tsn3/Pringles-SharpWhite.webp"], ["Smokey BBQ", "Tsn/Pringles-Smoky.jpg"], ["Smokey BBQ Lovers Pizza", "Tsn3/Pringles-BBQPizza.webp"], ["Smoky Cheddar", "Tsn3/Pringles-SmokyChed.webp"], ["Smoky Mesquite BBQ", "Tsn3/Pringles-SmokyMesquite.webp"], ["Smoky Texas BBQ", "Tsn/Pringles-TexasBBQ.jpg"], ["Soft-Shell Crab", "Tsn/Pringles-Crab.jpg"], ["Spicy Cajun", "Tsn/Pringles-SC.jpg"], ["Spicy Guacamole", "Tsn/Pringles-SpicyGuac.jpg"], ["Spicy Texas Style BBQ", "Tsn3/Pringles-TexasBBQ.webp"], ["Sriracha Asian Chili Sauce", "Tsn/Pringles-Srir.jpg"], ["Stix Cheese", "Tsn/Pringles-Stix-Cheese.jpg"], ["Stix Honey Butter", "Tsn/PringlesStix-HoneyButter.jpg"], ["Stix Pizza", "Tsn/PringlesStix-Pizza.jpg"], ["Street Taco", "Tsn2/Pringles-StreetTaco.webp"], ["Super Hot Chili Lemon Crab", "Tsn2/Pringles-ChiliLemonCrab.webp"], ["Super Hot Spicy Crayfish", "Tsn3/Pringles-SpicyCrayfish.webp"], ["Super Hot Spicy Strips", "Tsn3/Pringles-SpicyStrips.webp"], ["Sweet Chili Sauce", "Tsn2/Pringles-SweetChili.webp"], ["Sweet Corn", "Tsn2/Pringles-SweetCorn.jpg"], ["Sweet Flavours Sweet Mayo Cheese", "Tsn2/Pringles-SweetMayo.jpg"], ["Sweet Mesquite BBQ", "Tsn/Pringles-SMBBQ.jpg"], ["Tangy Tomato Twist", "Tsn3/Pringles-TomatoTwist.webp"], ["Thai Sweet Chili", "Tsn/Pringles-TSChili.jpg"], ["Tortillas Cinnamon Sugar", "Tsn/Pringles-Tortillas-CinnSugar.jpg"], ["Tortillas Nacho Cheese", "Tsn/Pringles-Tortillas-Nacho.jpg"], ["Tortillas Southwest Ranch", "Tsn/Pringles-Tortillas-Ranch.jpg"], ["Tortillas Truly Original", "Tsn/Pringles-Tortillas-Orig.jpg"], ["Tortillas Zesty Salsa", "Tsn/Pringles-Tortillas-Salsa.jpg"], ["Wasabi & Soy Sauce", "Tsn/Pringles-WasabiSoy.jpg"], ["Wavy Applewood Smoked Cheddar", "Tsn2/Pringles-Wavy-Cheddar.jpg"], ["Wavy Chipotle Ranch", "Tsn2/Pringles-ChipotleRanch.jpg"], ["Wavy Classic Salted", "Tsn2/Pringled-Wavy-Salted.jpg"], ["Wavy Deep Fried Pickle", "Tsn2/Pringles-Wavy-Pickle.jpg"], ["Wavy Fire Roasted Jalapeño", "Tsn2/Pringles-Wavy-Jala.jpg"], ["Wavy Melted Pub Cheese", "Tsn2/Pringles-Wavy-MeltedPub.jpg"], ["Wavy Moa Burger", "Tsn2/Pringles-Wavy-Moa.jpg"], ["Wavy Pineapple Habanero", "Tsn2/Pringles-Wavy-PineHaba.jpg"], ["Wavy Sharp White Cheddar", "Tsn2/Pringles-Wavy-SharpChed.jpg"], ["Wavy Sweet & Spicy BBQ", "Tsn2/Pringles-Wavy-SweetSpicyBBQ.jpg"], ["Wavy Sweet & Tangy BBQ", "Tsn2/Pringles-Wavy-BBQ.jpg"], ["Wendy's Baconator", "Tsn2/Pringles-Baconator.jpg"], ["Wendy's Spicy Chicken", "Tsn2/Pringles-WendysChicken.jpg"], ["White Cheddar & Black Pepper", "Tsn/Pringles-ChedPepp.jpg"], ["White Cheddar", "Tsn/pringles-whitecheddar.jpg"], ["White Chocolate", "Tsn/Pringles-WhiteChoc.jpg"], ["White Chocolate Peppermint", "Tsn/Pringles-WhiteChocPepp.jpg"], ["Wild Spice", "Tsn/Pringles-WildSpice.jpg"], ["Wisconsin White Cheddar", "Tsn/Pringles-WiscWhite.jpg"], ["Xtra Fiery Sweet BBQ", "Tsn/Pringles-XtraFieryBBQ.jpg"], ["Mystery Flavour (Fallout 76)", "https://i.ebayimg.com/images/g/6RQAAeSw7nhpbAeF/s-l1200.jpg"], ["African Style Peri Peri", "https://candyfunhouse.com/cdn/shop/files/pringles-south-african-style-peri-peri-chips-india-102g-candy-funhouse-2025.png?v=1736440048"], ["Desi Masala Tadka", "https://m.media-amazon.com/images/I/71FySiLlc+L._AC_UF894,1000_QL80_.jpg"], ["Fusion Chutney", "https://i.ebayimg.com/images/g/uwwAAOSwgkZlrC9x/s-l1200.png"], ["Masala", "K_ca_en/en_ca/product/product_7084776/prod_img-7538859_00064100159396_a1n1_en-2048x2048.png"], ["Spicy Hot Pot", "K_ca_en/en_ca/product/product_7526173/prod_img-7538865_00064100159433_a1n1_en-2048x2048.png"], ["Barbecue Beef", "https://globalbiteco.com/cdn/shop/files/PringlesBBQ.jpg?v=1761943996"], ["Himalayan Pink Salt & Rose"], ["Black Pepper & Black Truffle"], ["Tomato", "https://globalbiteco.com/cdn/shop/files/R_2.png?v=1731003383"], ["Spicy Chili (Sichuan)"], ["Spicy Garlic Lobster", "https://www.dzkaba.com/cdn/shop/files/PringlesChinaSpicyLobster110g.png?v=1759678301"], ["Butter Caramel", "https://i.ebayimg.com/images/g/gmAAAeSwBRpphSFo/s-l1200.jpg"], ["Creamy Shrimp", "https://www.ktown4u.com/goods_files/SH0164/goods_images/000054/GD00053937.default.2.jpg"], ["Garlic Baked Potato", "https://theexoticclub.com/cdn/shop/files/photo_500x.png?v=1706598853"], ["Steakhouse"], ["Flame Grilled South American BBQ", "https://cdn.productimages.coles.com.au/productimages/7/7439465.jpg"]],
};
const PR_CATS = [["it", "In vendita in Italia", "#e53935"], ["eu", "Resto d'Europa", "#1e88e5"], ["mondo", "Mondo e fuori produzione", "#8e24aa"]];
const prId = (n) => "pr-" + n.toLowerCase().replace(/ñ/g, "n").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const PR_IMG = new Map(Object.values(PRINGLES).flat().map(([n, u]) => [prId(n), (u || "").replace(/^K/, "https://images.kglobalservices.com/www.pringles.com").replace(/^T/, "https://www.taquitos.net/im/")]));
const prImg = (i) => httpsUrl(i.img) || PR_IMG.get(i.id) || ""; // foto scelta (i gusti aggiunti a mano) o quella del catalogo
function prSeed(t) {
  const has = new Set(t.items.map((i) => i.id));
  for (const [cat, l] of Object.entries(PRINGLES)) for (const [text] of l) { const id = prId(text); if (!has.has(id) && !t.deleted[id]) t.items.push({ id, text, cat, have: false, u: 0 }); }
}
const ciboBlank = () => ({ id: "cibo", type: "cibo", name: "Cibo", items: [], deleted: {}, catsU: 0,
  cats: [{ id: "d-frigo", name: "Frigo", color: "#2196f3" }, { id: "d-freezer", name: "Freezer", color: "#00bcd4" }, { id: "d-dispensa", name: "Dispensa", color: "#ff9800" }] });
// Parole della lista: categorie per Cose da fare, progetti per Progetti
const tdw = (t) => (t.type === "quiz" ? { cats: "Categorie", cat: "Categoria", none: "Senza categoria", add: "+ Nuova categoria", ex: "es. Geografia", nocats: "Ancora nessuna categoria.", ph: "" } : t.type === "libri" ? { cats: "Collezioni", cat: "Collezione", none: "Senza collezione", add: "+ Nuova collezione", ex: "es. Manga", nocats: "Ancora nessuna collezione.", ph: "" } : t.names ? { cats: "Categorie", cat: "Categoria", none: "Senza categoria", add: "+ Nuova categoria", ex: "es. Libri", nocats: "Ancora nessuna categoria.", ph: "Nome da ricordare…" }
  : t.type === "cibo" ? { cats: "Categorie", cat: "Categoria", none: "Senza categoria", add: "+ Nuova categoria", ex: "es. Frigo", nocats: "Ancora nessuna categoria.", ph: "" } : t.proj ? { cats: "Progetti", cat: "Progetto", none: "Senza progetto", add: "+ Nuovo progetto", ex: "es. FullTrak", nocats: "Ancora nessun progetto.", ph: "Cosa c'è da fare…" }
  : { cats: "Categorie", cat: "Categoria", none: "Senza categoria", add: "+ Nuova categoria", ex: "es. Casa", nocats: "Ancora nessuna categoria.", ph: "Cosa devi fare…" });
// Voci di partenza della Settimana (come il foglio HABIT): l'utente le cambia o le toglie da "Voci"; gli id sono quelli dei totali del riassunto
const weekVoci = () => [
  { id: "sgarri", name: "Pasti", icon: "🍽️", kind: "pasti", opts: ["Colazione", "Prima merenda", "Pranzo", "Seconda merenda", "Cena"], dir: "max", goal: 1, mid: 2 },
  { id: "cochina", name: "Cochina", icon: "🍳", kind: "x" },
  { id: "lettura", name: "Lettura", icon: "📖", kind: "n", unit: "min", dir: "min", goal: 120 },
  { id: "film", name: "Film", icon: "🎬", kind: "x", dir: "min", goal: 1 },
  { id: "bagno", name: "Bagno", icon: "🛁", kind: "x", dir: "min", goal: 1 },
  { id: "camera", name: "Camera", icon: "🛏️", kind: "x", dir: "min", goal: 1 },
  { id: "sport", name: "Sport", icon: "⚽", kind: "x", opts: ["⚽ Calcetto/padel", "🏋️ Esercizi"], dir: "min", goal: 3 },
  { id: "insta", name: "Instagram", icon: "📱", kind: "n", unit: "min", avg: true, dir: "max", goal: 45 },
];
const weekBlank = () => ({ id: "settimana", type: "week", name: "Settimana", items: [], days: {}, weeks: {}, voci: weekVoci(), vociU: 0, deleted: {} });
const CAT_KINDS = { "": "Spesa", in: "Entrata", out: "Fuori dal totale" };

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const col = (c) => (/^#[0-9a-f]{6}$/i.test(c) ? c : "#888888");
const httpsUrl = (u) => (/^https:\/\//.test(u || "") ? u : "");
const sum = (a) => a.reduce((x, y) => x + (+y || 0), 0);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const fmt = (n) => (Math.round(n * 10) / 10).toLocaleString("it-IT");

function blank() {
  return { app: "fulltrak", v: FT_FORMAT, trackers: [{ id: "animanga", type: "animanga", name: "Anime & Manga",
    tiers: DEFAULT_TIERS.map(([name, color], i) => ({ id: "t" + i, name, color })), tiersU: 0, items: [], deleted: {} }] }; // tipi e ordinamenti: normalize
}

/* Completa i dati vecchi o importati; deve dare lo stesso risultato su ogni dispositivo (niente date nuove tranne che per le serie corrette). */
function normalize(d) {
  d.v = Math.max(d.v || 1, FT_FORMAT); // le conversioni da un formato all'altro vanno qui, prima di questa riga
  if (!d.trackers.some((t) => t.type === "conto")) d.trackers.push(contoBlank()); // 1.4: estratto conto (vuoto finché non lo usi o importi)
  if (!d.trackers.some((t) => t.type === "todo")) d.trackers.push(todoBlank()); // 1.4: cose da fare
  if (!d.trackers.some((t) => t.type === "week")) d.trackers.push(weekBlank()); // 1.4: settimana
  if (!d.trackers.some((t) => t.id === "progetti")) d.trackers.push(projBlank());
  if (!d.trackers.some((t) => t.type === "cibo")) d.trackers.push(ciboBlank()); // 1.7: cibo
  if (!d.trackers.some((t) => t.type === "libri")) d.trackers.push(libriBlank()); // 1.10: libreria
  if (!d.trackers.some((t) => t.type === "pringles")) d.trackers.push(pringlesBlank()); // 1.11: pringles
  if (!d.trackers.some((t) => t.type === "partite")) d.trackers.push(partiteBlank()); // 1.12: partite
  if (!d.trackers.some((t) => t.type === "pokemon")) d.trackers.push(pokemonBlank()); // 1.14: pokémon
  if (!d.trackers.some((t) => t.type === "pkcarte")) d.trackers.push(pkcarteBlank()); // 1.14: carte pokémon
  if (!d.trackers.some((t) => t.type === "stadi")) d.trackers.push(stadiBlank()); // 1.14: stadi
  if (!d.trackers.some((t) => t.type === "quiz")) d.trackers.push(quizBlank()); // 1.17: quiz
  if (!d.trackers.some((t) => t.type === "video")) d.trackers.push(videoBlank()); // 1.18: video
  if (!d.trackers.some((t) => t.id === "liste")) d.trackers.push(listeBlank()); // 1.7: liste // 1.7: progetti (cose da fare per progetto)
  for (const t of d.trackers) {
    if (t.type === "conto") { // 1.6: le voci tutte in minuscolo (uguale su ogni dispositivo: non cambia u)
      t.items ??= []; t.months ??= {}; t.deleted ??= {};
      for (const i of t.items) if (typeof i.what === "string") i.what = i.what.toLowerCase();
      continue;
    }
    if (t.type === "libri") { t.items ??= []; t.deleted ??= {}; t.cats ??= []; t.catsU ??= 0; continue; }
    if (t.type === "quiz") { t.items ??= []; t.deleted ??= {}; t.cats ??= []; t.catsU ??= 0; continue; }
    if (t.type === "video") { t.items ??= []; t.deleted ??= {}; continue; }
    if (t.type === "cibo") { t.items ??= []; t.deleted ??= {}; t.cats ??= []; t.catsU ??= 0; continue; }
    if (t.type === "pringles") { t.items ??= []; t.deleted ??= {}; prSeed(t); continue; }
    if (t.type === "stadi") { const b = stadiBlank(); t.items ??= []; t.deleted ??= {}; t.groups ??= b.groups; t.crit ??= b.crit; t.critU ??= 0; continue; }
    if (t.type === "pkcarte") { t.items ??= []; t.deleted ??= {}; continue; }
    if (t.type === "pokemon") { t.items ??= []; t.deleted ??= {}; t.people ??= []; t.peopleU ??= 0; continue; }
    if (t.type === "partite") { t.items ??= []; t.deleted ??= {}; for (const i of t.items) i.ss = paSsDate(i.date, i.lg) || i.ss; continue; } // stagione dalla data (ESPN scrive l'anno in modi diversi)
    if (t.type === "todo") { t.items ??= []; t.deleted ??= {}; t.cats ??= []; t.catsU ??= 0; continue; } // 1.6: categorie (blocco unico come nel conto)
    if (t.type === "week") {
      t.items ??= []; t.days ??= {}; t.weeks ??= {}; t.deleted ??= {};
      if (!t.voci) { t.voci = [...weekVoci(), ...(t.extra || [])]; t.vociU = t.extraU || 0; }
      delete t.extra; delete t.extraU; t.vociU ??= 0;
      for (const v of t.voci) { v.opts ??= []; v.unit ??= ""; v.avg ??= false; v.dir ??= ""; v.goal ??= null; v.mid ??= null; }
      for (const d of Object.values(t.days)) { // giorni scritti col formato di prima (e da importa-settimana.py): pasti per posizione, calcetto/esercizi
        const MEAL0 = ["Colazione", "Prima merenda", "Pranzo", "Seconda merenda", "Cena"];
        if (Array.isArray(d.pasti)) { d.sgarri ??= Object.fromEntries(d.pasti.map((v, i) => [MEAL0[i], v]).filter(([, v]) => v)); delete d.pasti; }
        if ("calcetto" in d || "esercizi" in d) { d.sport ??= [d.calcetto && "⚽ Calcetto/padel", d.esercizi && "🏋️ Esercizi"].filter(Boolean); delete d.calcetto; delete d.esercizi; }
      }
      continue;
    }
    if (!t.types) { t.types = DEFAULT_TYPES.map(([id, name]) => ({ id, name })); t.typesU = 0; }
    if (!t.types.some((x) => "sub" in x)) { // 1.3: Sequel e SpinOff diventano tipi con la loro zona nei dettagli (una volta sola)
      if (!t.types.some((x) => x.id === "O")) t.types.push({ id: "O", name: "SpinOff" });
      for (const x of t.types) x.sub = x.id === "S" || x.id === "O";
    }
    t.tiers.forEach((x, i) => { x.sort ||= i < 2 ? "manual" : "order"; }); // regola del foglio: prime due fasce per preferenza, le altre cronologiche
    for (const it of t.items) {
      if (!it.chapters && it.rereads?.length) { it.chapters = sum(it.rereads); it.rereads = []; it.u = Date.now(); } // solo riletture = erano letture
      for (const x of it.sequels || []) if (!x.kind) { x.kind = x.spin ? "O" : "S"; delete x.spin; }
      for (const p of [it, ...(it.sequels || [])]) if (!p.mangaList) { // 1.6: manga in elenco (una volta sola, uguale su ogni dispositivo)
        p.mangaList = mangas(p); p.rereads = [];
        for (const k of ["readD", "rereadsD", "mangaLk", "mangaFrom", "mangaUntil"]) delete p[k];
      }
      // 1.3: film e volumi unici sono elenchi come le stagioni (filmList, volList); films/volumes restano il numero, per le versioni
      // vecchie. Se una versione vecchia ha cambiato il numero, l'elenco si allunga o si accorcia in fondo.
      for (const p of [it, ...(it.sequels || [])]) for (const [key, { count }] of Object.entries(ONE)) {
        p[key] ??= [];
        while (p[key].length < (+p[count] || 0)) p[key].push({ name: "", rw: [] });
        if (p[key].length > (+p[count] || 0)) p[key].length = +p[count] || 0;
      }
      for (const p of [it, ...(it.sequels || [])]) if (p.links.some((l) => l.alt)) { // 1.3: nomi alternativi in un campo solo della serie
        addNames(p, p.links.flatMap((l) => [l.name, ...(l.alt || [])]));
        for (const l of p.links) delete l.alt;
      }
    }
  }
  return d;
}

// Dati scritti da una versione più nuova di FullTrak: non si uniscono e non si salvano, se no qui si perderebbe ciò che questa versione non conosce.
const isNewer = (d) => d?.v > FT_FORMAT;
const NEWER = "i dati sono di una versione più nuova di FullTrak. Chiudi e riapri l'app con internet (anche due volte) per aggiornarla";

let db;
try { db = JSON.parse(localStorage.getItem(KEY)); } catch { db = null; }
if (!db?.trackers) db = blank();
localStorage.setItem(KEY, JSON.stringify(normalize(db)));
let cfg = null;
try { cfg = JSON.parse(localStorage.getItem(KCFG)); } catch { cfg = null; }
// Vista scelta su questo dispositivo: sort = tiers | order | alpha (desc = al contrario), heads = testate delle fasce, compact = senza immagini.
let pref = { sort: "tiers", desc: false, heads: false, compact: false, details: true, tiers: [], types: [], move: false };
try { Object.assign(pref, JSON.parse(localStorage.getItem(KVIEW))); } catch { /* resta quella di base */ }
if (pref.v !== 2) { Object.assign(pref, { heads: false, v: 2 }); localStorage.setItem(KVIEW, JSON.stringify(pref)); } // 1.3: di base senza testate anche dove era già salvata la vista
const savePref = () => localStorage.setItem(KVIEW, JSON.stringify(pref));

/* ---------- Aspetto (come "🎨 Stile e colori" di Frugames): db.look = {stile, scuro, colore, u}, uguale su tutti i dispositivi ---------- */
const LOOK_STILI = [["classico", "✨ Classico"], ["material", "▢ Material"], ["quaderno", "📘 Quaderno"], ["nuvola", "☁️ Nuvola"], ["w7", "🪟 Windows 7"], ["w95", "💾 Windows 95"]];
const LOOK_DUE = ["material", "quaderno", "nuvola", "w7", "w95"]; // stili con chiaro e scuro
const LOOK_SWATCHES = [["", "Originale"], ["#2a5fb0", "Blu"], ["#1f8fa8", "Azzurro"], ["#1f8a55", "Verde"], ["#a8323a", "Rosso"],
  ["#b8611f", "Arancione"], ["#a8327a", "Rosa"], ["#5a5f6b", "Grigio"]];
const LOOK_VARS = ["--bg", "--m1", "--m2", "--m3", "--m4", "--mp", "--mon", "--msec", "--monsec", "--mout", "--moutv", "--pc", "--onpc", "--muted", "--text"];
const appLook = () => ({ stile: "material", scuro: true, colore: "", ...(db.look || {}) });
// Dentro un tracciamento con un aspetto suo (t.look.own) vale quello, altrimenti quello dell'app.
const lookOf = () => { const t = view.screen === "tracker" && tr(); return t?.look?.own ? { ...appLook(), ...t.look } : appLook(); };
// Stile, chiaro/scuro e colore: scope "t" = del tracciamento aperto, altrimenti dell'app.
function lookControls(L, scope = "") {
  const sc = scope ? ` data-scope="${scope}"` : "";
  const segBtn = (v, label, on) => `<button type="button" class="${on ? "on" : ""}" aria-pressed="${on}" data-act="look" data-k="scuro" data-v="${v}"${sc}>${label}</button>`;
  setTimeout(hsAll);
  return `<div class="hscroll"><button type="button" class="hs-btn hs-l" data-act="hs" data-d="-1" aria-label="Stili precedenti">‹</button>
    <div class="fchips" role="group" aria-label="Stile">${LOOK_STILI.map(([v, s]) => `<button type="button" class="fchip ${L.stile === v ? "on" : ""}"
      aria-pressed="${L.stile === v}" data-act="look" data-k="stile" data-v="${v}"${sc}>${s}</button>`).join("")}</div>
    <button type="button" class="hs-btn hs-r" data-act="hs" data-d="1" aria-label="Altri stili">›</button></div>
    ${LOOK_DUE.includes(L.stile) ? `<div class="seg" role="group" aria-label="Chiaro o scuro">${segBtn("", "☀️ Chiaro", !L.scuro)}${segBtn("1", "🌙 Scuro", L.scuro)}</div>` : ""}
    <div class="swatches">${LOOK_SWATCHES.map(([c, n]) => `<button type="button" class="sw ${L.colore === c ? "on" : ""}" data-act="look" data-k="colore" data-v="${c}"${sc}
        style="background:${c || "conic-gradient(#d0bcff, #8fb3d6, #008080, #d0bcff)"}" title="${n}" aria-label="${n}"></button>`).join("")}
      <label class="pill small" style="display:inline-flex;align-items:center;gap:6px">Altro… <input type="color" id="look-color"${sc} value="${L.colore || "#7e57c2"}"></label></div>`;
}
// Riga che scorre di lato (stili): le frecce compaiono solo se c'è altro da quella parte; la rotella scorre di lato.
function hsUpdate(w) {
  const r = w.querySelector(".fchips"), x = Math.round(r.scrollLeft);
  w.classList.toggle("can-l", x > 1); w.classList.toggle("can-r", x + r.clientWidth < r.scrollWidth - 1);
}
// Il ResizeObserver aggiorna le frecce anche quando la riga prende le misure dopo (finestra che si apre).
const hsRO = new ResizeObserver((es) => es.forEach((x) => hsUpdate(x.target)));
const hsAll = () => document.querySelectorAll(".hscroll").forEach((w) => { hsRO.observe(w); hsUpdate(w); });
document.addEventListener("scroll", (e) => { const w = e.target.closest?.(".hscroll"); if (w) hsUpdate(w); }, true);
addEventListener("resize", hsAll);
document.addEventListener("wheel", (e) => {
  const r = e.target.closest?.(".hscroll")?.querySelector(".fchips");
  if (!r || r.scrollWidth <= r.clientWidth || !e.deltaY) return;
  e.preventDefault(); r.scrollLeft += e.deltaY;
}, { passive: false });
function renderTrackLook() {
  const t = tr(), own = !!t.look?.own;
  dlg.innerHTML = `<form class="sheet" method="dialog"><h2>Aspetto di "${esc(t.name)}"</h2>
    <label class="tier-edit"><input type="checkbox" data-act="look-own" ${own ? "checked" : ""}><span>Aspetto suo (se no usa quello dell'app, da ⚙)</span></label>
    ${own ? lookControls(lookOf(), "t") : ""}
    <h3>Foto e immagini</h3>
    ${[["", "La sua scheda in home"], ...(t.type === "libri" || (t.type === "todo" && !t.proj) ? t.cats.map((x) => [x.id, x.name]) : [])].map(([id, n]) => `<div class="sec-row"><span class="grow">${esc(n)}</span>
      <button type="button" class="tonal small" data-act="sec-edit" data-in="1" data-id="${esc(t.id)}" data-cat="${esc(id)}" aria-label="Foto e immagini di ${esc(n)}" title="Nome, foto e immagini">✏️</button></div>`).join("")}
    <div class="actions"><span class="grow"></span><button type="button" class="text" data-act="close">Chiudi</button></div></form>`;
}
// Cambia l'aspetto dell'app o del tracciamento aperto (scope "t").
function setLook(scope, k, v) {
  if (scope === "t") { const t = tr(); t.look = { ...lookOf(), own: true, [k]: v, u: Date.now() }; }
  else db.look = { ...appLook(), [k]: v, u: Date.now() };
}
function hsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (!d) return [0, 0, l];
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, d / (1 - Math.abs(2 * l - 1)), l];
}
function rgb(h, s, l) {
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [r, g, b].map((v) => Math.round((v + m) * 255));
}
const lum = (c) => c.map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
// Il colore scelto dà la tinta a tutti i colori non grigi dello stile; ognuno tiene la sua luminanza, così le scritte restano leggibili.
function tint(hex, h, s) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)), [, os] = hsl(...c);
  if (os < 0.08) return hex;
  const ns = s < 0.08 ? 0.06 : os, want = lum(c);
  let lo = 0, hi = 1;
  for (let i = 0; i < 22; i++) { const mid = (lo + hi) / 2; if (lum(rgb(h, ns, mid)) < want) lo = mid; else hi = mid; }
  return "#" + rgb(h, ns, (lo + hi) / 2).map((v) => v.toString(16).padStart(2, "0")).join("");
}
function applyLook() {
  const L = lookOf(), root = document.documentElement;
  root.dataset.stile = LOOK_STILI.some(([v]) => v === L.stile) ? L.stile : "material";
  root.classList.toggle("chiaro", LOOK_DUE.includes(L.stile) && !L.scuro);
  for (const v of LOOK_VARS) root.style.removeProperty(v);
  const cs = getComputedStyle(root);
  if (/^#[0-9a-f]{6}$/i.test(L.colore)) {
    const [h, s] = hsl(...[1, 3, 5].map((i) => parseInt(L.colore.slice(i, i + 2), 16)));
    for (const v of LOOK_VARS) { const x = cs.getPropertyValue(v).trim(); if (/^#[0-9a-f]{6}$/i.test(x)) root.style.setProperty(v, tint(x, h, s)); }
  }
  $('meta[name="theme-color"]').content = getComputedStyle(root).getPropertyValue("--bg").trim();
}

let view = { screen: "home" }, q = "";
const tr = () => db.trackers.find((t) => t.id === view.id);
const app = $("#app"), dlg = $("#dlg");

function persist() {
  localStorage.setItem(KEY, JSON.stringify(db));
  scheduleSync();
}

/* ---------- Calcoli ---------- */
const byAlpha = (a, b) => a.title.localeCompare(b.title, "it");
const byOrder = (a, b) => (a.order ?? Infinity) - (b.order ?? Infinity) || byAlpha(a, b);
const SORT_FN = { manual: (a, b) => a.pos - b.pos, order: byOrder, orderd: (a, b) => byOrder(b, a), alpha: byAlpha, alphad: (a, b) => byAlpha(b, a) };
// una serie con una fascia sparita finisce nell'ultima
const tierOf = (t, it) => (t.tiers.some((x) => x.id === it.tier) ? it.tier : t.tiers[t.tiers.length - 1]?.id);
const typeName = (t, k) => t.types.find((x) => x.id === k)?.name || k;
const parts = (it) => [it, ...(it.sequels || [])]; // la serie e i suoi sequel
const tot = (it, k) => sum(parts(it).map((p) => p[k]));
// 1.6: i manga sono un elenco come le stagioni (mangaList); i dati di prima (chapters, readD, rereads, mangaLk, mangaFrom/Until) diventano il primo.
function MANGA0() { return { name: "", chapters: 0, readD: ["", ""], rereads: [], rereadsD: [], lk: "", from: "", until: "" }; }
function mangas(p) { return p.mangaList ?? ((p.chapters || p.rereads?.length || p.mangaLk || p.readD?.some(Boolean) || p.mangaFrom || p.mangaUntil)
  ? [{ ...MANGA0(), chapters: +p.chapters || 0, readD: p.readD || ["", ""], rereads: p.rereads || [], rereadsD: p.rereadsD || [], lk: p.mangaLk || "", from: p.mangaFrom || "", until: p.mangaUntil || "" }] : []); }
function nums(it) {
  const ss = parts(it).flatMap((p) => p.seasons);
  const ms = parts(it).flatMap(mangas);
  return { ep: sum(ss.map((s) => s.eps)), rw: sum(ss.flatMap((s) => s.rw)), ch: sum(ms.map((m) => m.chapters)), rr: sum(ms.flatMap((m) => m.rereads)),
    frw: sum(parts(it).flatMap((p) => (p.filmList || []).map((f) => f.rw.length))), vrr: sum(parts(it).flatMap((p) => (p.volList || []).map((f) => f.rw.length))) };
}
function line(it) {
  const { ep, rw, ch, rr, frw, vrr } = nums(it), p = [];
  if (ep || rw) p.push(`${ep} ep` + (rw ? ` (+${rw} rivisti)` : ""));
  const films = tot(it, "films"), vol = tot(it, "volumes");
  if (films) p.push(`${films} film` + (frw ? ` (+${frw} rivisti)` : ""));
  if (ch || rr) p.push(`${ch} cap` + (rr ? ` (+${rr} riletti)` : ""));
  if (vol) p.push(`${vol} vol` + (vrr ? ` (+${vrr} riletti)` : ""));
  const an = [it.animeFrom && `da ${it.animeFrom}`, it.animeUntil && `fino a ${it.animeUntil}`].filter(Boolean).join(" ");
  const mg = mangas(it).map((m) => [m.from && `dal ${m.from}`, m.until && `fino al ${m.until}`].filter(Boolean).join(" ")).filter(Boolean).join(", ");
  if (an || mg) p.push([an && `anime ${an}`, mg && `manga ${mg}`].filter(Boolean).join(" → "));
  return p.join(" · ");
}
const alUrl = (l) => `https://anilist.co/${l.t === "MANGA" ? "manga" : "anime"}/${+l.al}`;
const malUrl = (l) => `https://myanimelist.net/${l.t === "MANGA" ? "manga" : "anime"}/${+l.mal}`;
const siteOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };
// Ogni collegamento può avere AniList (al), MyAnimeList (mal) o un altro sito (url): anche uno solo dei tre.
function linkEntries(it) {
  const seen = new Set(), out = [];
  for (const p of parts(it)) for (const l of p.links) {
    const u = httpsUrl(l.url), host = siteOf(u);
    for (const e of [l.al && { k: "al", label: "AL", site: "AniList", href: alUrl(l), cls: "" },
      l.mal && { k: "mal", label: "MAL", site: "MyAnimeList", href: malUrl(l), cls: " mal" },
      u && { k: "s:" + host, label: host.split(".")[0], site: host, href: u, cls: " other" }])
      if (e && !seen.has(e.href) && seen.add(e.href)) out.push({ ...e, l, p });
  }
  const rank = (k) => (k === "al" ? 0 : k === "mal" ? 1 : 2);
  return out.sort((a, b) => rank(a.k) - rank(b.k));
}
// Un pulsante per sito (sequel compresi): con un solo indirizzo apre la pagina, con più apre la finestra di scelta.
function linksHtml(it, id) {
  const groups = Map.groupBy(linkEntries(it), (e) => e.k);
  return [...groups.values()].map((all) => {
    const e = all[0];
    if (all.length === 1) return `<a class="lk${e.cls}" href="${esc(e.href)}" target="_blank" rel="noopener" title="${esc(e.site)}">${esc(e.label)}</a>`;
    return `<button type="button" class="lk${e.cls}" data-act="links" data-id="${esc(id)}" data-k="${esc(e.k)}" title="${esc(e.site)}: ${all.length} collegamenti">${esc(e.label)} ▾</button>`;
  }).join("");
}
// Indirizzo incollato a mano: pagina AniList o MyAnimeList → solo quel sito; qualsiasi altro https → altro sito.
function linkFromUrl(u) {
  const m = /^https:\/\/(?:www\.)?(anilist\.co|myanimelist\.net)\/(anime|manga)\/(\d+)/.exec(u);
  if (m) return { t: m[2].toUpperCase(), [m[1] === "anilist.co" ? "al" : "mal"]: +m[3], name: "" };
  return httpsUrl(u) && siteOf(u) ? { url: u, name: siteOf(u) } : null;
}
// Nomi alternativi della serie (uno solo campo): si aggiungono quelli nuovi, senza doppioni né il titolo.
function addNames(p, names) {
  const title = (p.title || "").trim().toLowerCase();
  p.alt = [...new Set([...(p.alt || []), ...names.map((n) => (n || "").trim())])].filter((n) => n && n.toLowerCase() !== title);
}

/* ---------- Schermate ---------- */
function syncHtml() {
  const s = { off: "Non sincronizzato", pending: "Da salvare…", busy: "Sincronizzo…", ok: "Sincronizzato ✓", err: "Errore di sincronizzazione" }[syncState];
  return `<button class="sync ${syncState === "err" ? "err" : ""}" data-act="sync-info" title="${esc(syncErr)}">${s}</button>`;
}

// Copertine delle prime serie (in ordine di fascia) per la scheda della home.
const homeCovers = (t) => t.tiers.flatMap((x) => t.items.filter((i) => tierOf(t, i) === x.id).sort(SORT_FN.manual))
  .map((i) => httpsUrl(i.links.find((l) => l.cover)?.cover)).filter(Boolean).slice(0, 6);
// Sezioni in preparazione: in home si vedono ma non si aprono ancora (diventano tracciamenti veri quando sono pronte)
const HOME_SOON = [];
// Schede della home nell'ordine scelto trascinandole (db.order.ids, uguale su ogni dispositivo); le nuove in fondo
const homeOrder = () => { const ids = db.order?.ids || [], at = (t) => (ids.includes(t.id) ? ids.indexOf(t.id) : ids.length + db.trackers.indexOf(t));
  return [...db.trackers].filter((t) => t.type !== "pkcarte").sort((p, q) => at(p) - at(q)); }; // Carte Pokémon = scheda «🃏 Carte» dentro Pokémon (chiesto il 21/12/2026), non in home
// Foto della sezione in home; ph = come si vede: {z zoom %, x, y posizione %, h altezza px, side = a lato invece che sopra, pw = larghezza % se a lato, full = scheda intera (fh = altezza px della scheda, tr = trasparenza % della fascia delle scritte), ar = larghezza/altezza della foto} (assente = riempie il riquadro)
const PH0 = { z: 100, x: 50, y: 50, h: 96, pw: 55, fh: 200, tr: 40 }, PH_R = { z: [30, 300], x: [0, 100], y: [0, 100], h: [60, 260], pw: [25, 70], fh: [130, 340], tr: [0, 100] };
const phNum = (p, k) => Math.min(PH_R[k][1], Math.max(PH_R[k][0], Number(p?.[k] ?? PH0[k]) || 0));
const photoHtml = (img, p) => { const s = `<img src="${esc(img)}" alt="" loading="lazy"`;
  return p?.ar > 0 ? `<span class="card-photo ph" style="${p.side || p.full ? "" : `height:${phNum(p, "h")}px;`}--ar:${Number(p.ar)};--z:${phNum(p, "z") / 100};--x:${phNum(p, "x") / 100};--y:${phNum(p, "y") / 100}">${s}></span>` : `${s} class="card-photo">`; };
const phPos = (t) => (!httpsUrl(t.img) || !t.ph ? "" : t.ph.full ? "full" : t.ph.side ? "side" : ""); // "" = sopra; side = a destra, le copertine restano; full = tutta la scheda, scritte sopra
const cardAttr = (t) => { const p = phPos(t), st = [t.raw ? `--c:${col(t.color) || "var(--m4)"}` : "", p === "side" ? `--pw:${phNum(t.ph, "pw") / 100}` : "", p === "full" ? `min-height:${phNum(t.ph, "fh")}px;--ta:${(100 - phNum(t.ph, "tr")) / 100};--bh:${dtNum(t.dt, "bh")}px;--bw:${dtNum(t.dt, "bw")}%` : "", dtNum(t.dt, "ts") !== 100 ? `--ts:${dtNum(t.dt, "ts") / 100}` : ""].filter(Boolean).join(";");
  return `class="card ${t.raw ? "cat-card " : ""}${p ? "photo-" + p : httpsUrl(t.img) ? "has-photo" : ""}"${st ? ` style="${st}"` : ""}${dtOn(t.dt, "name") ? "" : ` aria-label="${esc(t.name)}"`}`; };
// Immagini dei riquadri scelte dall'utente (Progetti, 22/12/2026): t.cov = {chiave: https o JPEG piccolo in data:, "c:"+chiave: colore di sfondo #rrggbb, "p:"+chiave: "z,x,y,ar" ingrandimento e posizione come t.ph}. Chiave = data-ck del riquadro colorato
// (id della categoria, titolo…), "i<posto>" per le copertine, "x<n>" per quelli aggiunti in fondo. Si applica all'HTML della scheda, uguale per ogni sezione.
const COV_MAX = 6;
const LOGHI = [["FullTrak", "https://giuliolay02.github.io/FullTrak/icon-192.png", "logo-fulltrak.png"], ["Frugames", "https://giuliolay02.github.io/Frugames-app/icone/icona-192.png", "logo-frugames.png"]]; // [nome, icona quadrata (quella salvata nei dati), versione verticale a misura di riquadro]; un'app nuova va aggiunta qui e in sw.js
const covUrl = (u) => httpsUrl(u) || (/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(u || "") ? u : "");
const covSrcOf = (u) => LOGHI.find(([, l]) => l === u)?.[2] || u, covFit = (u) => /\/PokeAPI\/|espncdn/.test(u); // Pokémon e stemmi interi, il resto riempie
const covPos = (cov, k) => { const [z, x, y, ar] = String(cov?.["p:" + k] || "").split(",").map(Number); return ar > 0 && [z, x, y].every(Number.isFinite) ? { z, x, y, ar } : null; };
const covImg = (u, p) => { const c = `cov-own ${covFit(u) ? "fit" : ""}`, s = `src="${esc(covSrcOf(u))}" alt="" loading="lazy">`;
  return p ? `<span class="${c} cov-ph" style="--ar:${p.ar};--z:${phNum(p, "z") / 100};--x:${phNum(p, "x") / 100};--y:${phNum(p, "y") / 100}"><img ${s}</span>` : `<img class="${c}" ${s}`; };
function covBox(t, cov) { // la scheda come pezzo di pagina, coi riquadri già vestiti e la loro chiave
  const tp = document.createElement("template"); tp.innerHTML = cardRaw(t);
  let box = tp.content.querySelector(".card-covers");
  if (!box) { box = document.createElement("span"); box.className = "card-covers"; tp.content.prepend(box); }
  const peek = box.querySelector(".cat-peek"); // le prime voci accanto al riquadro (Cose da fare, Liste): lì il riquadro è uno solo
  [...box.children].filter((e) => e !== peek).forEach((e, i) => {
    const k = e.dataset.ck || "i" + i, u = covUrl(cov?.[k]), c = dtCol(cov, "c:" + k);
    if (c && e.matches(".cat-tile")) { e.classList.add("own-bg"); e.style.setProperty("--tb", c); }
    if (u && e.matches(".cat-tile")) { e.classList.add("tile-img"); e.insertAdjacentHTML("afterbegin", covImg(u, covPos(cov, k))); }
    else if (u) { e.insertAdjacentHTML("afterend", covImg(u, covPos(cov, k))); const n = e.nextElementSibling; e.remove(); e = n; }
    e.dataset.ck = k;
  });
  for (let n = 0; n < COV_MAX && !peek && box.children.length < COV_MAX; n++) { const u = covUrl(cov?.["x" + n]); if (u) { box.insertAdjacentHTML("beforeend", covImg(u, covPos(cov, "x" + n))); box.lastElementChild.dataset.ck = "x" + n; } }
  return { tp, box };
}
const cardBody = (t) => (t.cov && Object.keys(t.cov).length ? covBox(t, t.cov).tp.innerHTML : cardRaw(t));
// Scritte della scheda (Progetti, 22/12/2026): t.dt = {ts testo %, bh, bw altezza px e larghezza % della fascia (foto Intera), on: {dettaglio: sì/no, solo se diverso dal solito}, txt scritta sua, cn e cs colore di nome e dettagli, "" = quello dello stile}
const DT0 = { ts: 100, bh: 0, bw: 100 }, DT_R = { ts: [85, 180], bh: [0, 300], bw: [40, 100] };
const dtNum = (d, k) => Math.min(DT_R[k][1], Math.max(DT_R[k][0], Number(d?.[k] ?? DT0[k]) || 0));
const nOf = (n, one, many) => `${n} ${n === 1 ? one : many}`;
// Dettagli di ogni sezione: [chiave, nome, testo, si vede di solito]; testo vuoto = oggi non c'è niente da dire
const lateTxt = (l) => { const n = l.filter((i) => !i.done && i.due && i.due < ymd()).length; return n ? `<b>${nOf(n, "scaduta", "scadute")}</b>` : ""; };
const dueTxt = (l) => { const d = l.filter((i) => !i.done && i.due >= ymd()).map((i) => i.due).sort()[0]; return d ? `prossima scadenza ${esc(showDate(d))}` : ""; };
const lbDets = (l) => [["read", "Libri letti", () => nOf(l.filter((i) => i.st === "done").length, "letto", "letti"), false], ["now", "In lettura", () => `${l.filter((i) => i.st === "reading").length} in lettura`, false]];
const DETS = {
  animanga: (t) => [["n", "Numero di serie", () => `${t.items.length} serie`], ["tiers", "Numero di fasce", () => nOf(t.tiers.length, "fascia", "fasce")],
    ...t.types.map((y) => ["ty-" + y.id, y.name, () => `${t.items.filter((i) => i.types?.includes(y.id)).length} ${esc(y.name)}`, false])],
  conto: (t) => { const c = () => monthCalc(t, nowMonth()); return [["month", "Mese", () => { const o = contoStart(t); return o < nowMonth() ? `<b>${esc(mName(o))} da chiudere</b>` : esc(mName(nowMonth())); }],
    ["spent", "Speso questo mese", () => `spesi ${euro(c().spent)}`, false], ["saved", "Risparmiato questo mese", () => (c().inc ? `risparmiati ${euro(c().saved)}` : ""), false], ["n", "Voci di questo mese", () => nOf(c().its.length, "voce", "voci"), false]]; },
  todo: (t) => { const o = t.items.filter((i) => !i.done), cats = ["cats", t.proj ? "Numero di progetti" : "Numero di categorie", () => (t.proj ? nOf(t.cats.length, "progetto", "progetti") : nOf(t.cats.length, "categoria", "categorie")), false];
    return t.names ? [["n", "Numero di nomi", () => nOf(o.length, "nome", "nomi")], cats] : [["n", "Quante da fare", () => `${o.length} da fare`],
      ...(t.proj ? [["next", "Nel prossimo prompt", () => { const n = o.filter((i) => i.stage === "next").length; return n ? `${n} nel prossimo prompt` : ""; }]] : []),
      ["late", "Scadute", () => lateTxt(o)], ["due", "Prossima scadenza", () => dueTxt(o), false], ["done", "Quante fatte", () => nOf(t.items.length - o.length, "fatta", "fatte"), false], cats]; },
  week: (t) => { const k = mondayOf(ymd()), c = weekCalc(t, k) || {}, sts = wStats(t).filter((s) => s.lvl);
    return [["week", "Settimana", () => esc(weekName(k))], ["ok", "Obiettivi raggiunti", () => `${sts.filter((s) => wLvl(s, c[s.id], k) === "good").length}/${sts.length} obiettivi`],
      ...sts.map((s) => ["st-" + s.id, s.label, () => `${esc(s.icon)} ${esc(wVal(s, c[s.id]))}`, false])]; },
  cibo: (t) => { const d = cKind(t, "disp"), fin = d.filter((i) => i.st !== "ok").length;
    return [["n", "Quante da comprare", () => `${cKind(t, "spesa").length} da comprare`], ["fin", "Da ricomprare in dispensa", () => (fin ? `${fin} da ricomprare in dispensa` : "")],
      ["disp", "Quante in dispensa", () => `${d.length} in dispensa`, false],
      ["oggi", "Menù di oggi", () => { const p = MEALS.map(([k]) => pastoOf(t, todayIdx(), k)).filter((x) => x?.ing?.length), x = p.map((y) => pastoSt(t, y)); return !p.length ? "" : x.includes("out") ? "oggi manca qualcosa" : x.includes("low") ? "oggi sta finendo qualcosa" : "oggi c'è tutto"; }, false]]; },
  libri: (t) => [["n", "Numero di elementi", () => nOf(t.items.length, "elemento", "elementi")], ["cats", "Numero di collezioni", () => (t.cats.length ? nOf(t.cats.length, "collezione", "collezioni") : "")], ...lbDets(t.items)],
  quiz: (t) => [["n", "Numero di quiz", () => `${t.items.length} quiz`], ["fav", "Preferiti", () => { const n = t.items.filter((i) => i.fav).length; return n ? nOf(n, "preferito", "preferiti") : ""; }, false]],
  video: (t) => [["n", "Numero di canali", () => nOf(t.items.length, "canale", "canali")]],
  pringles: (t) => { const own = t.items.filter((i) => i.have); return [["n", "Gusti che hai", () => `${own.length} gusti su ${t.items.length}`],
    ["perc", "Percentuale", () => `${nIt(own.length / (t.items.length || 1) * 100)}%`, false], ["last", "Ultimo aggiunto", () => { const x = [...own].sort((a, b) => prGot(b) - prGot(a))[0]; return x ? `ultimo: ${esc(x.text)}` : ""; }, false]]; },
  pokemon: (t) => [["n", "Numero di Pokémon", () => `${t.items.length} Pokémon`], ["avg", "Media dei voti", () => `media ${pkNum(pkMean(t.items.flatMap((i) => pkVotes(t, i))))}`],
    ["best", "Il migliore", () => { const x = t.items.filter((i) => pkVotes(t, i).length >= 3).sort((a, b) => pkAvg(t, b) - pkAvg(t, a))[0]; return x ? `il migliore: ${esc(x.n)}` : ""; }, false], ["people", "Quanti votano", () => nOf(t.people.length, "persona", "persone"), false]],
  stadi: (t) => [["n", "Numero di stadi", () => nOf(t.items.length, "stadio", "stadi")], ["best", "Il migliore", () => { const x = [...t.items].sort((a, b) => (stTot(t, b) ?? -1) - (stTot(t, a) ?? -1))[0]; return x ? `il migliore: ${esc(x.n)}` : ""; }],
    ["avg", "Media dei voti", () => `media ${pkNum(pkMean(t.items.map((i) => stTot(t, i)).filter(Number.isFinite)))}`, false]],
  partite: (t) => { const n = (k) => paStats(t.items).tot[k]; return [["n", "Numero di partite", () => nOf(t.items.length, "partita", "partite")],
    ["last", "Ultima partita", () => { const l = t.items.filter(paPlayed).sort((a, b) => (b.date > a.date ? 1 : -1))[0]; return l ? `ultima: ${esc(paN(l.h.n))} ${l.hs ?? ""}:${l.as ?? ""} ${esc(paN(l.a.n))}` : ""; }],
    ["gol", "Gol visti", () => `${n("gol")} gol`, false], ["teams", "Squadre viste", () => nOf(n("squadre"), "squadra", "squadre"), false], ["comp", "Competizioni", () => nOf(n("comp"), "competizione", "competizioni"), false]]; },
};
const cardDets = (t) => t.dets?.() ?? (DETS[t.type] ?? DETS.animanga)(t);
const dtCol = (d, k) => (/^#[0-9a-f]{6}$/i.test(d?.[k] || "") ? d[k] : "");
const dtSty = (d, k) => (dtCol(d, k) ? ` style="color:${dtCol(d, k)}"` : "");
const dtOn = (d, k, def) => d?.on?.[k] ?? def !== false;
const cardTxt = (t) => { const l = [...cardDets(t).filter(([k, , , def]) => dtOn(t.dt, k, def)).map(([, , f]) => f()), esc(t.dt?.txt || "")].filter(Boolean);
  return `${dtOn(t.dt, "name") ? `<span class="card-name"${dtSty(t.dt, "cn")}>${esc(t.name)}</span>` : ""}${l.length ? `
    <span class="card-sub"${dtSty(t.dt, "cs")}>${l.join(" · ")}</span>` : ""}`; };
const cardRaw = (t) => t.raw?.(t) ?? `${({ conto: contoCard, todo: todoCard, week: weekCard, cibo: ciboCard, libri: libriCard, pringles: pringlesCard, partite: partiteCard, pokemon: pokemonCard, stadi: stadiCard, quiz: quizCard, video: videoCard })[t.type]?.(t) ?? `
        ${homeCovers(t).length ? `<span class="card-covers">${homeCovers(t).map((c) => `<img src="${esc(c)}" alt="" loading="lazy">`).join("")}</span>` : ""}
        ${cardTxt(t)}`}`;
const cardIn = (t) => `${httpsUrl(t.img) ? photoHtml(t.img, t.ph) : ""}${phPos(t) === "full" ? `<span class="card-txt">${cardBody(t)}</span>` : cardBody(t)}`;
function render() {
  if (drag) return;
  if (view.screen === "tracker" && tr()) return (({ conto: renderConto, todo: renderTodo, week: renderWeek, cibo: renderCibo, libri: renderLibri, pringles: renderPringles, partite: renderPartite, pokemon: renderPokemon, stadi: renderStadi, quiz: renderQuiz, video: renderVideo })[tr().type] ?? renderTracker)();
  view = { screen: "home" };
  app.innerHTML = `<header class="bar"><h1>FullTrak</h1>${syncHtml()}
      <button class="icon-btn" data-act="settings" aria-label="Impostazioni">⚙</button></header>
    <main class="wrap"><div class="home" data-sort="home">${homeOrder().filter((t) => t.home !== false).map((t) => `
      <button ${cardAttr(t)} data-act="open" data-id="${esc(t.id)}" data-drag="${esc(t.id)}">${cardIn(t)}
      </button>`).join("") || `<p class="sub">Nessun tracciamento in home: sceglili da ⚙.</p>`}
      ${HOME_SOON.map(([ic, name, sub]) => `<div class="card soon" aria-disabled="true"><span class="soon-ic" aria-hidden="true">${ic}</span>
        <span class="card-name">${esc(name)}</span><span class="card-sub">${esc(sub)}</span><span class="soon-tag">In arrivo</span></div>`).join("")}</div>
      ${isApp() ? "" : `<div><button class="tonal" data-act="install">📲 Installa l'app</button></div>`}
      <footer class="foot">FullTrak versione ${FT_VERSION} · <button class="text small" data-act="news">📜 Novità delle versioni</button></footer></main>`;
}

function renderTracker() {
  const t = tr();
  if (!$("#list")) {
    app.innerHTML = `<header class="bar"><button class="pill" data-act="home" aria-label="Torna a FullTrak">←<span class="pill-t"> FullTrak</span></button>
        <h1>${esc(t.name)}</h1><span id="sync">${syncHtml()}</span></header>
      <main class="wrap"><div class="tools">
        <input class="search" id="q" type="search" placeholder="Cerca una serie…" aria-label="Cerca" value="${esc(q)}">
        <button class="tonal" data-act="stats">Statistiche</button><button class="tonal" data-act="tiers">Fasce</button>
        <button class="tonal" data-act="types">Tipi</button><button class="tonal" data-act="track-look" title="Aspetto di questo tracciamento">🎨</button>
        <button class="tonal" data-act="track-all" title="Prende episodi, capitoli e date da AniList/MyAnimeList per tutte le serie">↻ Tracciamenti</button>
      </div><div id="filters"></div><div id="list"></div></main>
      <button class="fab" data-act="add">+ Aggiungi</button>`;
  }
  $("#sync").innerHTML = syncHtml();
  pref.tiers = pref.tiers.filter((id) => t.tiers.some((x) => x.id === id));
  pref.types = pref.types.filter((id) => t.types.some((x) => x.id === id));
  const byTiers = pref.sort === "tiers", moving = byTiers && pref.move;
  const tog = (k, on, label) => `<button class="fchip ${on ? "on" : ""}" aria-pressed="${on}" data-act="${k}">${label}</button>`;
  $("#filters").innerHTML = `<div class="tools">
      <div class="seg" role="group" aria-label="Ordina">${Object.entries({ tiers: "Per fasce", order: "Cronologico", alpha: "Alfabetico" }).map(([k, s]) =>
        `<button class="${pref.sort === k ? "on" : ""}" aria-pressed="${pref.sort === k}" data-act="sort" data-v="${k}">${s}</button>`).join("")}</div>
      ${moving ? "" : `<button class="fchip" data-act="desc" aria-label="${pref.desc ? "Decrescente" : "Crescente"}">${pref.desc ? "↓ Decrescente" : "↑ Crescente"}</button>`}
      ${byTiers ? tog("heads", pref.heads, "▤ Testate fasce") : ""}${tog("compact", pref.compact, "☰ Compatta")}
      ${tog("details", pref.details, "ℹ Dettagli")}${byTiers ? tog("move", moving, "⠿ Sposta") : ""}</div>
    <div class="fchips">${t.tiers.map((x) => `<button class="fchip ${pref.tiers.includes(x.id) ? "on" : ""}" aria-pressed="${pref.tiers.includes(x.id)}"
        data-act="f-tier" data-v="${esc(x.id)}" style="--c:${col(x.color)}"><span class="dot"></span>${esc(x.name)}</button>`).join("")}</div>
    <div class="fchips">${t.types.map((x) => `<button class="fchip ${pref.types.includes(x.id) ? "on" : ""}" aria-pressed="${pref.types.includes(x.id)}"
        data-act="f-type" data-v="${esc(x.id)}">${esc(x.name)}</button>`).join("")}
      ${pref.tiers.length || pref.types.length ? `<button class="text small" data-act="f-clear">Togli i filtri</button>` : ""}</div>`;
  const ql = q.trim().toLowerCase();
  const show = (it) => (!ql || parts(it).some((p) => [p.title, ...(p.alt || []), ...p.links.map((l) => l.name)].some((n) => (n || "").toLowerCase().includes(ql))))
    && (!pref.tiers.length || pref.tiers.includes(tierOf(t, it)))
    && (!pref.types.length || parts(it).some((p) => p.types.some((k) => pref.types.includes(k)))
      || (it.sequels || []).some((x) => pref.types.includes(x.kind)));
  const filtered = ql || pref.tiers.length || pref.types.length;
  const list = $("#list");
  list.classList.toggle("moving", moving);
  list.classList.toggle("compact", pref.compact);
  list.classList.toggle("nodetails", !pref.details);
  list.classList.toggle("noheads", byTiers && !pref.heads);
  if (!byTiers) {
    const color = Object.fromEntries(t.tiers.map((x) => [x.id, col(x.color)]));
    const its = t.items.filter(show).sort(SORT_FN[pref.sort + (pref.desc ? "d" : "")]);
    list.innerHTML = its.length ? `<section class="tier flat"><h2 class="tier-head">${its.length} serie</h2>
      <ol class="rows">${its.map((it) => rowHtml(t, it, color[tierOf(t, it)])).join("")}</ol></section>` : `<p class="sub">Nessuna serie trovata.</p>`;
    return;
  }
  const rev = pref.desc && !moving; // decrescente: fasce dall'ultima e ogni fascia al contrario (mentre si sposta resta crescente)
  list.innerHTML = (rev ? [...t.tiers].reverse() : t.tiers).map((x) => {
    const its = t.items.filter((i) => tierOf(t, i) === x.id), shown = its.filter(show).sort(SORT_FN[x.sort] || SORT_FN.manual);
    if (rev) shown.reverse();
    if ((filtered || !pref.heads) && !shown.length) return "";
    return `<section class="tier" data-tier="${esc(x.id)}" style="--c:${col(x.color)}">
      <h2 class="tier-head"><span class="dot"></span>${esc(x.name)}<small>${SORTS[x.sort] || ""} · ${its.length}</small></h2>
      <ol class="rows">${shown.map((it) => rowHtml(t, it)).join("")}</ol></section>`;
  }).join("") || `<p class="sub">Nessuna serie trovata.</p>`;
}

function chipsHtml(t, it) {
  const names = [...new Set([...it.types.map((k) => typeName(t, k)), ...(it.sequels || []).map((x) => seqKind(t, x))])];
  return names.length ? `<span class="chips">${names.map((n) => `<b class="chip">${esc(n)}</b>`).join("")}</span>` : "";
}
// Libri collegati alla serie: etichetta a destra, coi collegamenti (sparisce senza «Dettagli»)
function lbChip(it) {
  const nb = (db.trackers.find((x) => x.type === "libri")?.items || []).filter((i) => i.serie === it.id).length;
  return nb ? `<b class="chip chip-lb" title="${nb} ${nb === 1 ? "libro collegato" : "libri collegati"} nella Libreria">📚 ${nb}</b>` : "";
}
function rowHtml(t, it, color) {
  const c = httpsUrl(it.links.find((l) => l.cover)?.cover);
  return `<li class="row" data-id="${esc(it.id)}"${color ? ` style="--c:${color}"` : ""}>
    <span class="handle" title="Trascina per spostare" aria-hidden="true">⠿</span>
    <span class="rank" title="Ordine di visione">${it.order ?? "–"}</span>
    ${pref.compact ? "" : c ? `<img class="cover" src="${esc(c)}" alt="" loading="lazy">` : `<span class="cover"></span>`}
    <button class="row-main" data-act="edit" data-id="${esc(it.id)}">
      <span class="title">${esc(it.title)}</span>
      ${chipsHtml(t, it)}
      <span class="sub">${esc(line(it))}</span>
    </button>
    <span class="links">${linksHtml(it, it.id)}${lbChip(it)}</span></li>`;
}

/* ---------- Finestre: modifica serie ---------- */
let draft = null, isNew = false, alResults = [], alMsg = "";
let openBox = new Set(); // riquadri aperti (collegamenti, riviste, riletture): restano com'erano mentre la finestra si ridisegna
let parent = null; // mentre si modifica un sequel: la serie a cui appartiene (draft = il sequel, dentro parent.sequels)

// Aprendosi, una finestra mette il fuoco sul primo campo e sul telefono apre la tastiera: il fuoco va invece alla finestra stessa.
const showModal0 = HTMLDialogElement.prototype.showModal;
// Regola fissa: ogni finestra si chiude col suo pulsante, con Esc e col tasto Indietro del telefono (closedby);
// toccare fuori non fa nulla (si chiudevano per sbaglio);
// se in una finestra con "Salva" hai cambiato qualcosa, prima chiede.
HTMLDialogElement.prototype.showModal = function () { this.setAttribute("closedby", "closerequest"); delete this.dataset.dirty; showModal0.call(this); this.focus(); };
document.addEventListener("input", (e) => { const d = e.target.closest?.("dialog"); if (d?.querySelector('[data-act$="save"]') && !e.target.closest(".suggest") && e.target.id !== "lb-q2") d.dataset.dirty = 1; }, true);
document.addEventListener("click", (e) => { const b = e.target.closest?.('[data-act$="save"]'); if (b) delete b.closest("dialog")?.dataset.dirty; }, true);
document.addEventListener("cancel", async (e) => {
  const d = e.target;
  if (!(d instanceof HTMLDialogElement) || !d.dataset.dirty) return;
  e.preventDefault();
  if (await ask("Chiudere senza salvare? Le modifiche si perdono.", { ok: "Chiudi" })) { delete d.dataset.dirty; d.close(); }
}, true);
// Regola fissa: date sempre all'europea. Il campo data del browser segue la lingua del browser (in inglese: mese/giorno), quindi ogni
// <input type="date"> diventa: campo di testo gg/mm/aaaa + 📅 (calendario del browser). Il campo data vero resta (nascosto) con i suoi
// data-* e id: chi legge .value o ascolta input/change non cambia.
const dtShow = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v.split("-").reverse().join("/") : "");
function dtParse(v) { // "13/12/2026", "13-12-26", "13122026" → "2026-12-13"; vuoto → ""; sbagliata → null
  const g = v.trim().match(/\d+/g);
  if (!g) return "";
  let [d, m, y] = g.length === 1 && g[0].length === 8 ? [g[0].slice(0, 2), g[0].slice(2, 4), g[0].slice(4)] : g;
  if (!y) return null;
  if (y.length === 2) y = "20" + y;
  const iso = `${y}-${pad2(+m)}-${pad2(+d)}`, t = new Date(+y, m - 1, +d);
  return t.getMonth() === m - 1 && t.getDate() === +d && y.length === 4 ? iso : null;
}
function dtWrap(raw) {
  raw.classList.add("dt-raw"); raw.tabIndex = -1;
  const box = document.createElement("span"), txt = document.createElement("input"), btn = document.createElement("button");
  box.className = "dt"; txt.className = "dt-txt"; txt.placeholder = "gg/mm/aaaa"; txt.inputMode = "numeric"; txt.autocomplete = "off"; txt.value = dtShow(raw.value);
  txt.setAttribute("aria-label", raw.closest("label")?.querySelector("span")?.textContent || "Data");
  btn.type = "button"; btn.className = "x dt-btn"; btn.textContent = "📅"; btn.setAttribute("aria-label", "Scegli dal calendario");
  raw.replaceWith(box); box.append(txt, raw, btn);
  const send = () => { raw.dispatchEvent(new Event("input", { bubbles: true })); raw.dispatchEvent(new Event("change", { bubbles: true })); };
  txt.addEventListener("change", () => {
    const iso = dtParse(txt.value);
    txt.classList.toggle("bad", iso === null);
    if (iso === null) return;
    txt.value = dtShow(iso); raw.value = iso; send();
  });
  raw.addEventListener("change", () => { txt.value = dtShow(raw.value); txt.classList.remove("bad"); });
  btn.addEventListener("click", (e) => { e.preventDefault(); try { raw.showPicker(); } catch { raw.focus(); } });
}
new MutationObserver(() => document.querySelectorAll('input[type="date"]:not(.dt-raw)').forEach(dtWrap)).observe(document.body, { childList: true, subtree: true });
function openEdit(id) {
  const t = tr();
  const it = t.items.find((i) => i.id === id);
  isNew = !it;
  const maxOrder = Math.max(0, ...t.items.map((i) => +i.order || 0));
  draft = it ? structuredClone(it) : { id: uid(), title: "", types: [], tier: t.tiers[Math.min(3, t.tiers.length - 1)].id, pos: 0,
    order: Math.floor(maxOrder) + 1, seasons: [], films: 0, filmList: [], mangaList: [], rereads: [], volumes: 0, volList: [], animeFrom: "", animeUntil: "", links: [], note: "", u: 0 };
  draft.sequels ??= [];
  alResults = []; alMsg = ""; parent = null; openBox = new Set(); lbQ2 = "";
  renderEdit();
  dlg.showModal();
}

function renderEdit() {
  const t = tr(), d = draft, top = dlg.scrollTop;
  // A quale collegamento (AniList/MAL) corrisponde una stagione o il manga: da lì si prendono episodi/capitoli e date.
  // Riga compatta: nome e numero sempre, il resto (date, "Prendi da", riviste…) dietro «Dettagli»
  const more = (k) => `<button type="button" class="pill small sx-btn" data-act="sx" data-k="${k}" aria-expanded="${openBox.has(k)}">${openBox.has(k) ? "▾" : "▸"} Dettagli</button>`;
  const moreBox = (k, inner) => (openBox.has(k) ? `<div class="sx-box">${inner}</div>` : "");
  const box = (k, title, inner) => `<details class="rw-box" data-box="${k}" ${openBox.has(k) ? "open" : ""}><summary>${title}</summary>${inner}</details>`;
  const srcSel = (k, cur, type) => {
    const ls = d.links.filter((l) => l.t === type && (l.al || l.mal));
    return ls.length ? `<div class="rwline"><div class="f src"><span>Prendi da</span><select data-k="${k}" data-src="1" aria-label="Prendi da"><option value="">— non collegata</option>
      ${ls.map((l) => `<option value="${esc(lkKey(l))}" ${lkKey(l) === cur ? "selected" : ""}>${esc([l.name || d.title, l.format, l.year].filter(Boolean).join(" · "))} (${[l.al && "AL", l.mal && "MAL"].filter(Boolean).join("+")})</option>`).join("")}</select></div></div>` : "";
  };
  // Date "dal / al" (AAAA-MM-GG) di una stagione, di una rivista o di una lettura: k = percorso dentro la serie.
  const dates = (k, d) => `<label class="f date"><span>Iniziato il</span><input type="date" data-k="${k}.0" value="${esc(d?.[0] || "")}"></label>
    <label class="f date"><span>Finito il</span><input type="date" data-k="${k}.1" value="${esc(d?.[1] || "")}"></label>`;
  const rwLine = (label, k, v, dk, d, del, i, j) => `<div class="rwline"><span class="rw-label">↻ ${label}</span>
    <label class="f"><span>Quanti</span><input type="number" min="0" inputmode="numeric" data-k="${k}" value="${v || ""}"></label>${dates(dk, d)}
    <button type="button" class="x" data-act="${del}" data-i="${i}" data-j="${j}" aria-label="Togli">×</button></div>`;
  // Film o volumi unici (ONE): una riga ciascuno con nome e date, "Prendi da" e il riquadro delle riviste/riletture.
  const oneList = (key) => { const o = ONE[key]; return `${d[key].map((f, i) => `<div class="season">
      <div class="sx-row"><label class="f sx-name"><span>${o.label}</span><input data-k="${key}.${i}.name" value="${esc(f.name)}" placeholder="${o.label} ${i + 1}"></label>
        ${more(`sx-${key}${i}`)}
        <button type="button" class="x" data-act="one-del" data-key="${key}" data-i="${i}" aria-label="Togli: ${o.label} ${i + 1}">×</button></div>
      ${moreBox(`sx-${key}${i}`, `<div class="rwline">${dates(`${key}.${i}.d`, f.d)}</div>
      ${srcSel(`${key}.${i}.lk`, f.lk, o.t)}
      ${box(`${o.box}${i}`, `↻ ${o.agains} (${f.rw.length})`, `${f.rw.map((r, j) => `<div class="rwline"><span class="rw-label">↻ ${o.again}</span>${dates(`${key}.${i}.rwd.${j}`, f.rwd?.[j])}
          <button type="button" class="x" data-act="one-rw-del" data-key="${key}" data-i="${i}" data-j="${j}" aria-label="Togli">×</button></div>`).join("")}
        <div><button type="button" class="pill small" data-act="one-rw-add" data-key="${key}" data-i="${i}">+ ${o.again === "Rivisto" ? "Rivista" : "Rilettura"}</button></div>`)}`)}
    </div>`).join("")}
    <div><button type="button" class="tonal small" data-act="one-add" data-key="${key}">${o.add}</button></div>`; };
  // Zona Anime solo con il tipo Anime, zona Manga solo con un tipo di fumetto (o se ci sono già dati, per non nasconderli).
  const showA = d.types.includes("A") || d.seasons.length || d.filmList.length || d.animeFrom || d.animeUntil;
  const showM = d.types.some((k) => ["M", "W", "H"].includes(k)) || d.mangaList.length || d.volList.length;
  dlg.innerHTML = `<form class="sheet" method="dialog">
    <h2>${parent ? `${esc(seqKind(t, d))} di "${esc(parent.title)}"` : isNew ? "Nuova serie" : "Modifica serie"}</h2>
    ${parent ? `<div><button type="button" class="pill small" data-act="seq-back">← Torna alla serie</button></div>` : ""}
    <label class="f"><span>${parent ? `Nome (${esc(seqKind(t, d))})` : "Titolo"}</span><input data-k="title" value="${esc(d.title)}" autocomplete="off"></label>
    ${parent ? "" : `<div class="grid2">
      <label class="f"><span>Fascia</span><select data-k="tier">${t.tiers.map((x) =>
        `<option value="${esc(x.id)}" ${x.id === tierOf(t, d) ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select></label>
      <label class="f"><span>Ordine di visione</span><input data-k="order" type="number" step="any" inputmode="decimal" value="${d.order ?? ""}"></label>
    </div>`}
    <div class="fchips" role="group" aria-label="Tipo">${t.types.filter((x) => !(parent && x.sub)).map((x) =>
      `<button type="button" class="fchip ${d.types.includes(x.id) ? "on" : ""}" aria-pressed="${d.types.includes(x.id)}" data-act="type" data-v="${esc(x.id)}">${esc(x.name)}</button>`).join("")}</div>

    ${showA ? `<h3>Anime</h3>
    ${d.seasons.map((s, i) => `<div class="season">
      <div class="sx-row"><label class="f sn"><span>Stagione</span><input data-k="seasons.${i}.name" value="${esc(s.name)}" placeholder="S${i + 1}"></label>
        <label class="f sx-num"><span>Episodi visti</span><input type="number" min="0" inputmode="numeric" data-k="seasons.${i}.eps" value="${s.eps || ""}"></label>
        ${more(`sx-s${i}`)}
        <button type="button" class="x" data-act="season-del" data-i="${i}" aria-label="Togli la stagione ${i + 1}">×</button></div>
      ${moreBox(`sx-s${i}`, `<div class="rwline">${dates(`seasons.${i}.d`, s.d)}</div>
      ${srcSel(`seasons.${i}.lk`, s.lk, "ANIME")}
      ${box(`rw${i}`, `↻ Riviste (${s.rw.length})`, `${s.rw.map((r, j) => rwLine("Rivista", `seasons.${i}.rw.${j}`, r, `seasons.${i}.rwd.${j}`, s.rwd?.[j], "rw-del", i, j)).join("")}
        <div><button type="button" class="pill small" data-act="rw-add" data-i="${i}">+ Rivista</button></div>`)}`)}
    </div>`).join("")}
    <div><button type="button" class="tonal small" data-act="season-add">+ Stagione</button></div>
    ${d.seasons.length || d.animeFrom || d.animeUntil ? box("afrom", `Anime visto da / fino a${d.animeFrom || d.animeUntil ? `: ${esc(d.animeFrom || "inizio")} → ${esc(d.animeUntil || "fine")}` : ""}`, `<div class="grid2">
      <label class="f"><span>Anime visto da</span><input data-k="animeFrom" value="${esc(d.animeFrom)}" placeholder="es. S2 o 135"></label>
      <label class="f"><span>Anime visto fino a</span><input data-k="animeUntil" value="${esc(d.animeUntil)}" placeholder="es. S4 o 980"></label>
    </div>`) : ""}
    <h3>Film</h3>
    ${oneList("filmList")}` : ""}

    ${showM ? `<h3>Manga</h3>
    ${d.mangaList.map((m, i) => `<div class="season">
      <div class="sx-row"><label class="f sn"><span>Manga</span><input data-k="mangaList.${i}.name" value="${esc(m.name)}" placeholder="Manga ${i + 1}"></label>
        <label class="f sx-num"><span>Capitoli letti</span><input type="number" min="0" inputmode="numeric" data-k="mangaList.${i}.chapters" value="${m.chapters || ""}"></label>
        ${more(`sx-m${i}`)}
        <button type="button" class="x" data-act="manga-del" data-i="${i}" aria-label="Togli il manga ${i + 1}">×</button></div>
      ${moreBox(`sx-m${i}`, `<div class="rwline">${dates(`mangaList.${i}.readD`, m.readD)}</div>
      ${srcSel(`mangaList.${i}.lk`, m.lk, "MANGA")}
      ${box(`rr${i}`, `↻ Riletture (${m.rereads.length})`, `${m.rereads.map((r, j) => rwLine("Rilettura", `mangaList.${i}.rereads.${j}`, r, `mangaList.${i}.rereadsD.${j}`, m.rereadsD?.[j], "rr-del", i, j)).join("")}
        <div><button type="button" class="pill small" data-act="rr-add" data-i="${i}">+ Rilettura</button></div>`)}
      ${m.chapters || m.from || m.until ? `<div class="grid2">
        <label class="f"><span>Letto dal capitolo</span><input data-k="mangaList.${i}.from" value="${esc(m.from)}" placeholder="es. 292"></label>
        <label class="f"><span>Letto fino al capitolo</span><input data-k="mangaList.${i}.until" value="${esc(m.until)}" placeholder="es. 400"></label>
      </div>` : ""}`)}
    </div>`).join("")}
    <div><button type="button" class="tonal small" data-act="manga-add">+ Manga</button></div>
    <h3>Volumi unici</h3>
    ${oneList("volList")}` : ""}
    ${parent || isNew ? "" : lbLinkedHtml(d, box)}
    ${showA || showM ? "" : `<p class="sub">Scegli Anime o un tipo di fumetto (Manga, Manhwa, Manhua) qui sopra per segnare stagioni, film, capitoli e volumi.</p>`}

    <details class="links-box" data-box="links" ${openBox.has("links") ? "open" : ""}><summary>Collegamenti (${d.links.length}): AniList, MyAnimeList e altri siti</summary>
    <p class="sub">In ogni stagione e nel manga scegli "Prendi da": episodi/capitoli e date arrivano dal tuo account.
      <button type="button" class="tonal small" data-act="track-one">↻ Aggiorna dai tracciamenti</button></p>
    ${d.links.map((l, j) => `<div class="link-row">
      ${httpsUrl(l.cover) ? `<img class="cover" src="${esc(l.cover)}" alt="">` : `<span class="cover"></span>`}
      <span><b>${esc(l.name || d.title)}</b><small>${esc([l.t && (l.t === "MANGA" ? "Manga" : "Anime"), l.format, l.year].filter(Boolean).join(" · "))}</small>
        ${l.al || l.mal ? `<button type="button" class="tonal small site-btn" data-act="site-open" data-j="${j}">✎ Sui siti</button>` : ""}</span>
      <span class="links">${linksHtml({ links: [l] })}</span>
      <button type="button" class="x" data-act="link-del" data-j="${j}" aria-label="Togli il collegamento">×</button></div>`).join("")}
    <div class="tools" style="margin:0"><input class="search" id="lkurl" type="url" placeholder="Incolla un indirizzo (AniList, MyAnimeList o altro sito)">
      <button type="button" class="tonal" data-act="link-url">Aggiungi</button></div>
    <div class="tools" style="margin:0"><input class="search" id="alq" type="search" placeholder="Cerca su AniList" value="${esc(d.title)}">
      <button type="button" class="tonal" data-act="al-search">Cerca</button></div>
    ${alMsg ? `<p>${esc(alMsg)}</p>` : ""}
    <div class="alres">${alResults.map((m, j) => `<div class="link-row">
      ${httpsUrl(m.coverImage?.medium) ? `<img class="cover" src="${esc(m.coverImage.medium)}" alt="" loading="lazy">` : `<span class="cover"></span>`}
      <span><b>${esc(m.title?.romaji)}</b><small>${esc(m.title?.english || "")} ${m.type === "MANGA" ? "Manga" : "Anime"} · ${esc(m.format || "")} · ${+(m.startDate?.year) || "?"}</small></span>
      <span class="pick"><button type="button" class="tonal small" data-act="al-pick" data-j="${j}" data-v="both">Collega</button>
        <button type="button" class="text small" data-act="al-pick" data-j="${j}" data-v="al">Solo AL</button>
        ${m.idMal ? `<button type="button" class="text small" data-act="al-pick" data-j="${j}" data-v="mal">Solo MAL</button>` : ""}</span></div>`).join("")}</div>
    </details>
    <details class="alt-names"><summary>Nomi alternativi (${(d.alt || []).length})</summary>
      <label class="f"><span>Uno per riga: servono per la ricerca. Collegando AniList si aggiungono da soli.</span><textarea data-k="alt" rows="4">${esc((d.alt || []).join("\n"))}</textarea></label></details>

    <label class="f"><span>Note</span><textarea data-k="note" rows="2">${esc(d.note)}</textarea></label>
    ${parent ? "" : [...new Set([...t.types.filter((x) => x.sub && d.types.includes(x.id)).map((x) => x.id), ...d.sequels.map((x) => x.kind)])].map((kind) => `<h3>${esc(typeName(t, kind))}</h3>
    ${d.sequels.map((x, j) => [x, j]).filter(([x]) => x.kind === kind).map(([x, j]) => `<div class="link-row"><span><b>${esc(x.title || "(senza nome)")}</b><small>${esc([...x.types.map((k) => typeName(t, k)), line(x)].filter(Boolean).join(" · "))}</small></span>
      <button type="button" class="tonal small" data-act="seq-edit" data-j="${j}">Modifica</button></div>`).join("")}
    <div><button type="button" class="tonal small" data-act="seq-add" data-kind="${esc(kind)}">+ ${esc(typeName(t, kind))}</button></div>`).join("")}
    <div class="actions">${parent ? `<button type="button" class="text danger" data-act="seq-del">Togli: ${esc(seqKind(t, d))}</button>`
      : isNew ? "" : `<button type="button" class="text danger" data-act="del">Elimina</button>`}
      <span class="grow"></span><button type="button" class="text" data-act="close">Annulla</button>
      <button type="button" class="filled" data-act="save">Salva</button></div>
  </form>`;
  dlg.scrollTop = top;
}

// data-k = percorso dentro la serie (es. "seasons.0.rwd.1.0"); gli elenchi mancanti si creano.
function setK(k, el) {
  const p = k.split("."), last = p.pop();
  let o = draft;
  p.forEach((key, i) => { o[key] ??= /^\d+$/.test(p[i + 1] ?? last) ? [] : {}; o = o[key]; });
  const v = el.value;
  if (last === "alt") return void (o.alt = v.split("\n").map((n) => n.trim()).filter(Boolean));
  o[last] = k === "order" ? (v === "" ? null : +v) : el.type === "number" ? Math.max(0, +v || 0) : v;
}
dlg.addEventListener("input", (e) => { const k = e.target.dataset.k; if (k && draft) setK(k, e.target); });
dlg.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.id === "lb-q2") e.preventDefault(); }); // la ricerca non chiude la finestra
dlg.addEventListener("input", (e) => { if (e.target.id !== "lb-q2" || !draft) return; lbQ2 = e.target.value; dlg.querySelector(".lb-res").innerHTML = lbResHtml(draft); });
dlg.addEventListener("toggle", (e) => { const k = e.target.dataset?.box; if (k) e.target.open ? openBox.add(k) : openBox.delete(k); }, true);
dlg.addEventListener("change", (e) => { if (e.target.dataset.src && e.target.value && draft) trackRun([draft], draftTracked); });
dlg.addEventListener("change", (e) => { if (/chapters$/.test(e.target.dataset.k) && draft) renderEdit(); }); // con dei capitoli compaiono "letto dal/fino al" // collegata ora: aggiorna subito
dlg.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && e.target.id === "alq") { e.preventDefault(); act["al-search"](); }
  else if (e.key === "Enter" && e.target.tagName === "INPUT") e.preventDefault();
});

const AL_FIELDS = "id idMal type format startDate{year} title{romaji english native} synonyms coverImage{medium}";
const ANILIST_Q = `query($s:String){Page(perPage:15){media(search:$s,sort:SEARCH_MATCH){${AL_FIELDS}}}}`;
// Nomi alternativi (inglese, giapponese, sinonimi: sono anche quelli di MyAnimeList) salvati per la ricerca.
const altNames = (m) => [...new Set([m.title?.english, m.title?.native, ...(m.synonyms || [])].filter((n) => n && n !== m.title?.romaji))];
async function anilist(query, variables) {
  const r = await fetch("https://graphql.anilist.co", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ query, variables }) });
  const j = await r.json();
  if (!r.ok) throw new Error(j?.errors?.[0]?.message || "errore " + r.status);
  return j.data.Page.media;
}
/* Collegamenti fatti prima della 1.2 senza nomi alternativi: si completano una volta, 50 alla volta. */
let altFilling = false;
async function fillAltNames(t) {
  if (altFilling) return;
  altFilling = true;
  try {
    const todo = t.items.flatMap((it) => parts(it).filter((p) => !p.alt && p.links.some((l) => l.al)).map((p) => [it, p]));
    const ids = [...new Set(todo.flatMap(([, p]) => p.links.filter((l) => l.al).map((l) => l.al)))];
    for (let i = 0; i < ids.length; i += 50) {
      const got = new Map((await anilist(`query($ids:[Int]){Page(perPage:50){media(id_in:$ids){${AL_FIELDS}}}}`, { ids: ids.slice(i, i + 50) })).map((m) => [m.id, m]));
      for (const [it, p] of todo) for (const l of p.links) {
        const m = got.get(l.al);
        if (m) { addNames(p, [m.title.romaji, ...altNames(m)]); it.u = Date.now(); }
      }
      persist();
    }
  } catch (err) { console.warn("Nomi alternativi non scaricati:", err); }
  altFilling = false;
}

// Dopo un aggiornamento dai tracciamenti la serie già salvata si salva subito (i siti sono già aggiornati); la finestra resta aperta.
function draftTracked() {
  const t = tr(), d = parent || draft, old = t.items.find((i) => i.id === d.id);
  if (old && d.title.trim()) {
    if (tierOf(t, old) !== d.tier) d.pos = Math.max(0, ...t.items.filter((i) => tierOf(t, i) === d.tier).map((i) => i.pos)) + 1;
    const c = structuredClone(d);
    c.title = c.title.trim(); c.u = Date.now();
    t.items = t.items.map((i) => (i.id === d.id ? c : i));
    persist(); render();
  }
  renderEdit();
}
// Salva la serie (con le sue sotto-serie) e resta dove sei, con un messaggio di conferma.
function saveDraft() {
  const t = tr(), d = parent || draft;
  d.title = d.title.trim();
  if (parent) draft.title = draft.title.trim();
  if (!d.title) return ask(parent ? "Scrivi il titolo della serie principale." : "Scrivi il titolo.", { cancel: null });
  const old = t.items.find((i) => i.id === d.id);
  if (!old || tierOf(t, old) !== d.tier) d.pos = Math.max(0, ...t.items.filter((i) => tierOf(t, i) === d.tier).map((i) => i.pos)) + 1;
  d.u = Date.now();
  const moved = orderShift(t, d, old?.order);
  t.items = t.items.filter((i) => i.id !== d.id).concat(structuredClone(d)); // una copia: le modifiche dopo restano nella finestra finché non salvi
  isNew = false;
  persist(); render(); renderEdit();
  toast(moved ? `Salvato ✓ · ${moved} ${moved === 1 ? "serie spostata" : "serie spostate"} di un numero` : "Salvato ✓");
}
// Ordine di visione: un numero per serie. Se il numero scelto è già di un'altra serie, quella e le seguenti scalano di uno
// (togliendo prima il buco lasciato dove la serie era). Gli 0,x restano come sono. Dà quante serie hanno cambiato numero.
function orderShift(t, d, was) {
  const n = d.order, others = t.items.filter((i) => i.id !== d.id && i.order != null);
  if (n == null || n < 1 || n === was || !others.some((i) => i.order === n)) return 0;
  const now = Date.now(), gap = was >= 1 && !others.some((i) => i.order === was);
  let k = 0;
  for (const i of others) {
    let o = i.order;
    if (gap && o > was) o--;
    if (o >= n) o++;
    if (o !== i.order) { i.order = o; i.u = now; k++; }
  }
  return k;
}
// Messaggio breve in basso (anche sopra le finestre aperte).
function toast(text) {
  const el = Object.assign(document.createElement("div"), { className: "toast", role: "status", textContent: text });
  ([...document.querySelectorAll("dialog[open]")].pop() ?? document.body).append(el);
  setTimeout(() => el.remove(), 1800);
}
// Un errore non resta invisibile: lo dice in basso (serve a capire i pulsanti che "non fanno niente").
function showErr(m) {
  const el = Object.assign(document.createElement("div"), { className: "toast err", role: "alert", textContent: `Errore: ${m}` });
  ([...document.querySelectorAll("dialog[open]")].pop() ?? document.body).append(el);
  setTimeout(() => el.remove(), 8000);
}
addEventListener("error", (e) => showErr(e.message));
addEventListener("unhandledrejection", (e) => showErr(e.reason?.message || e.reason));

/* ---------- Tracciamenti: date ed episodi/capitoli dal tuo account AniList (ovunque) e MyAnimeList (solo nel programma del PC) ---------- */
// Token solo su questo dispositivo (mai nei dati sincronizzati). MAL passa da server.ps1 (/__mal/…), perché blocca le pagine web.
const KAL = "fulltrak-anilist", KMAL = "fulltrak-mal", MAL_REDIRECT = "http://localhost:8741/";
let alAcc = null, malAcc = null;
try { alAcc = JSON.parse(localStorage.getItem(KAL)); malAcc = JSON.parse(localStorage.getItem(KMAL)); } catch { /* nessun account */ }
const saveAcc = () => { localStorage.setItem(KAL, JSON.stringify(alAcc)); localStorage.setItem(KMAL, JSON.stringify(malAcc)); };
const malHere = () => location.host === "localhost:8741"; // il programma del PC
const malOn = () => malHere() && !!malAcc?.access;
// Siti esterni: nel programma del PC li apre il browser predefinito di Windows (server.ps1 /__open), altrove una scheda nuova.
function openWeb(url) {
  if (!httpsUrl(url)) return;
  if (malHere()) fetch("/__open", { method: "POST", headers: { "X-FullTrak": "1" }, body: url }).then((r) => { if (!r.ok) throw 0; })
    .catch(() => open(url, "_blank", "noopener")); // server vecchio (FullTrak non riavviato): come prima
  else open(url, "_blank", "noopener");
}
async function alAuth(query, variables) {
  const r = await fetch("https://graphql.anilist.co", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json",
    Authorization: "Bearer " + alAcc.token }, body: JSON.stringify({ query, variables }) });
  const j = await r.json();
  if (!r.ok || j.errors) throw new Error("AniList: " + (j.errors?.[0]?.message || r.status));
  return j.data;
}
async function malToken(params) {
  const r = await fetch("/__mal/token", { method: "POST", headers: { "X-FullTrak": "1", "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: malAcc.clientId, ...params }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error("MyAnimeList: " + (j.message || j.error || r.status));
  malAcc = { ...malAcc, access: j.access_token, refresh: j.refresh_token }; saveAcc();
}
async function malApi(path, opt = {}) {
  const go = () => fetch("/__mal/v2/" + path, { ...opt, headers: { "X-FullTrak": "1", Authorization: "Bearer " + malAcc.access,
    ...(opt.body ? { "Content-Type": "application/x-www-form-urlencoded" } : {}) } });
  let r = await go();
  if (r.status === 401 && malAcc.refresh) { await malToken({ grant_type: "refresh_token", refresh_token: malAcc.refresh }); r = await go(); }
  if (!r.ok) throw new Error("MyAnimeList: errore " + r.status);
  return r.json();
}
const pad2 = (n) => String(n).padStart(2, "0");
const fromFuzzy = (f) => (f?.year && f.month && f.day ? `${f.year}-${pad2(f.month)}-${pad2(f.day)}` : ""); // date a metà (solo anno) = vuote
const toFuzzy = (v) => { const [year, month, day] = v ? v.split("-").map(Number) : [null, null, null]; return { year, month, day }; };
const malDate = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v || "") ? v : "");
const showDate = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v.split("-").reverse().join("/") : v);

// Tutta la lista di AniList e di MAL in poche richieste: per ogni id → {n, d0, d1} (episodi o capitoli, iniziato, finito).
async function loadLists(step = () => {}) {
  const out = { al: null, mal: null, warn: [] };
  if (alAcc?.token) try {
    out.al = {};
    for (const type of ["ANIME", "MANGA"]) {
      step(`Leggo la lista ${type === "MANGA" ? "manga" : "anime"} di AniList…`);
      const d = await alAuth(`query($u:Int,$t:MediaType){MediaListCollection(userId:$u,type:$t){lists{entries{mediaId progress
        startedAt{year month day} completedAt{year month day} media{episodes chapters}}}}}`, { u: alAcc.userId, t: type });
      out.al[type] = new Map(d.MediaListCollection.lists.flatMap((l) => l.entries)
        .map((e) => [e.mediaId, { n: e.progress || 0, max: e.media?.episodes || e.media?.chapters || 0, d0: fromFuzzy(e.startedAt), d1: fromFuzzy(e.completedAt) }]));
    }
  } catch (err) { out.al = null; out.warn.push("Non riesco a leggere AniList: " + err.message); }
  if (malOn()) try {
    out.mal = {};
    for (const [type, list, nk, mk] of [["ANIME", "animelist", "num_episodes_watched", "num_episodes"], ["MANGA", "mangalist", "num_chapters_read", "num_chapters"]]) {
      const m = new Map();
      let path = `users/@me/${list}?fields=${mk},list_status{${nk},start_date,finish_date}&limit=1000&nsfw=true`;
      while (path) {
        step(`Leggo la lista ${type === "MANGA" ? "manga" : "anime"} di MyAnimeList… (${m.size})`);
        const j = await malApi(path);
        for (const x of j.data) m.set(x.node.id, { n: x.list_status[nk] || 0, max: x.node[mk] || 0, d0: malDate(x.list_status.start_date), d1: malDate(x.list_status.finish_date) });
        path = (j.paging?.next || "").replace(/^https:\/\/api\.myanimelist\.net\/v2\//, "");
      }
      out.mal[type] = m;
    }
  } catch (err) { out.mal = null; out.warn.push("Non riesco a leggere MyAnimeList: " + err.message); }
  if (!out.al && !out.mal) throw new Error(out.warn.join(" "));
  return out;
}

// Parti collegate di una serie: ogni stagione, film, volume e manga (lk); lk = "idAniList/idMAL" del collegamento scelto.
const lkKey = (l) => `${l.al || ""}/${l.mal || ""}`;
function sections(p) {
  // Siti e FullTrak segnano quanti episodi/capitoli hai visto/letto. "Anime visto da" (prima stagione) e "Manga letto dal/fino al" servono
  // solo quando un sito è al totale (serie segnata completata): lì conta il totale meno da dove sei partito (Haikyuu 407 dal 292 = 115).
  const from = (v) => (/^\d+$/.test(String(v ?? "").trim()) ? +v : 0);
  const out = p.seasons.flatMap((s, i) => (s.lk ? [{ t: "ANIME", lk: s.lk, o: s, nk: "eps", dk: "d", off: i ? 0 : from(p.animeFrom), name: `${p.title} · ${s.name || "S" + (i + 1)}` }] : []));
  for (const [key, o] of Object.entries(ONE)) // film e volumi unici: dai siti solo le date (nk = null)
    (p[key] || []).forEach((f, i) => { if (f.lk) out.push({ t: o.t, lk: f.lk, o: f, nk: null, dk: "d", off: 0, name: `${p.title} · ${f.name || `${o.label} ${i + 1}`}` }); });
  mangas(p).forEach((m, i, ms) => { if (m.lk) out.push({ t: "MANGA", lk: m.lk, o: m, nk: "chapters", dk: "readD", off: from(m.from), until: from(m.until), name: `${p.title} · ${m.name || (ms.length > 1 ? `manga ${i + 1}` : "manga")}` }); });
  return out;
}
const FIELDS = { n: (t) => (t === "MANGA" ? "capitoli letti" : "episodi visti"), d0: () => "iniziato il", d1: () => "finito il" };
const ftVal = (sec, f) => (f === "n" ? +sec.o[sec.nk] || 0 : sec.o[sec.dk]?.[f === "d0" ? 0 : 1] || "");

/* Confronto: date uguali su AniList e MAL → si prendono da sole; numeri diversi da FullTrak o siti in disaccordo → si sceglie.
   Il valore finale va poi in FullTrak e nei siti (dove la serie è in lista) che hanno un valore diverso. */
function trackPlan(items, lists) {
  const out = [];
  for (const it of items) for (const p of parts(it)) for (const sec of sections(p)) {
    const [al, mal] = sec.lk.split("/").map((x) => +x || 0);
    const end = (v) => (sec.until ? Math.min(v, sec.until) : v), off = sec.off || 0;
    const shift = (e) => (e && (off || sec.until) && e.max && e.n === e.max ? { ...e, n: Math.max(0, end(e.max) - off), max: Math.max(0, end(e.max) - off) } : e);
    const src = { al: shift(al ? lists.al?.[sec.t]?.get(al) : null), mal: shift(mal ? lists.mal?.[sec.t]?.get(mal) : null) };
    if (!src.al && !src.mal) continue;
    for (const f of sec.nk ? ["n", "d0", "d1"] : ["d0", "d1"]) {
      const vals = { ft: ftVal(sec, f), al: src.al?.[f], mal: src.mal?.[f] };
      const full = (v) => v !== undefined && v !== "" && v !== 0;
      // Un sito fermo al suo massimo (es. AniList 170 su 170) non è in disaccordo con un numero più alto: lì resta al massimo.
      const hi = f === "n" ? Math.max(0, ...[vals.ft, vals.al, vals.mal].filter(full)) : 0;
      const capped = (k) => f === "n" && src[k]?.max && vals[k] === src[k].max && src[k].max < hi;
      const fromSites = [...new Set(["al", "mal"].filter((k) => !capped(k)).map((k) => vals[k]).filter(full))];
      const all = [...new Set([vals.ft, ...fromSites].filter(full))];
      let final;
      if (!all.length) continue;
      if (f !== "n" && fromSites.length === 1) final = fromSites[0];
      else if (f !== "n" && !fromSites.length) final = vals.ft;
      else if (all.length === 1) final = all[0];
      // FullTrak al massimo di un sito (es. 170) e l'altro sito più avanti (171): si va al massimo disponibile.
      else if (fromSites.length === 1 && ["al", "mal"].some((k) => capped(k) && vals.ft >= vals[k]) && vals.ft <= fromSites[0]) final = fromSites[0];
      const c = { it, sec, f, vals, src, al, mal, final, label: `${sec.name} · ${FIELDS[f](sec.t)}` };
      if (final === undefined || vals.ft !== final || ["al", "mal"].some((k) => src[k] && vals[k] !== siteVal(c, k))) out.push(c);
    }
  }
  return out;
}

// Valore da scrivere su un sito: il numero non supera il massimo di episodi/capitoli che il sito conosce.
const siteVal = (c, k) => (c.f === "n" && c.src[k]?.max ? Math.min(c.final, c.src[k].max) : c.final);

// Finestra per scegliere i valori in disaccordo: risolve con true (Applica), false (Annulla) o {edit: id} (Modifica la serie).
function choose(list) {
  const box = $("#pick"), src = { ft: "FullTrak", al: "AniList", mal: "MyAnimeList" };
  box.innerHTML = `<form class="sheet" method="dialog"><h2>Scegli i valori giusti</h2>
    <p>Quello che scegli va in FullTrak e anche su AniList${malOn() ? " e MyAnimeList" : ""}.</p>
    ${list.map((c, i) => {
      const opts = [...new Set(["ft", "al", "mal"].map((k) => c.vals[k]).filter((v) => v !== undefined && v !== "" && v !== 0))];
      const t = c.sec.t.toLowerCase();
      return `<fieldset class="choice"><legend>${esc(c.label)}</legend>
        <div class="choice-go">${c.al ? `<a class="lk al" href="https://anilist.co/${t}/${c.al}" target="_blank" rel="noopener">AL</a>` : ""}
          ${c.mal ? `<a class="lk mal" href="https://myanimelist.net/${t}/${c.mal}" target="_blank" rel="noopener">MAL</a>` : ""}
          <button type="button" class="text small" data-edit="${esc(c.it.id)}">✎ Modifica la serie</button></div>
        ${opts.map((v, j) => `<label><input type="radio" name="c${i}" value="${j}" ${j ? "" : "checked"}>
        <b>${esc(showDate(String(v)))}</b> <small>${["ft", "al", "mal"].filter((k) => c.vals[k] === v).map((k) => src[k]).join(", ")}</small></label>`).join("")}
        <label class="skip"><input type="radio" name="c${i}" value="skip"> <small>Salta: lascio tutto com'è</small></label></fieldset>`;
    }).join("")}
    <div class="actions"><span class="grow"></span><button class="text" value="no">Annulla</button><button class="filled" value="ok">Applica</button></div></form>`;
  box.returnValue = "";
  box.onclick = (e) => { const b = e.target.closest("[data-edit]"); if (b) box.close("edit:" + b.dataset.edit); };
  box.showModal();
  return new Promise((res) => box.addEventListener("close", () => {
    if (box.returnValue.startsWith("edit:")) return res({ edit: box.returnValue.slice(5) });
    if (box.returnValue !== "ok") return res(false);
    list.forEach((c, i) => {
      const opts = [...new Set(["ft", "al", "mal"].map((k) => c.vals[k]).filter((v) => v !== undefined && v !== "" && v !== 0))];
      const v = box.querySelector(`input[name=c${i}]:checked`).value;
      if (v === "skip") c.skip = true; else c.final = opts[+v];
    });
    res(true);
  }, { once: true }));
}

// Applica: scrive in FullTrak (oggetti delle serie) e poi sui siti. Restituisce gli errori dei siti.
async function trackApply(list, step = () => {}) {
  const writes = new Map();
  for (const c of list) {
    const { sec, f, final } = c;
    if (c.vals.ft !== final) {
      if (f === "n") sec.o[sec.nk] = final;
      else { sec.o[sec.dk] = [...(sec.o[sec.dk] || ["", ""])]; sec.o[sec.dk][f === "d0" ? 0 : 1] = final; }
      c.it.u = Date.now();
    }
    for (const k of ["al", "mal"]) if (c.src[k] && c.vals[k] !== siteVal(c, k)) {
      const key = `${k}:${sec.t}:${c[k]}`;
      if (!writes.has(key)) writes.set(key, { k, t: sec.t, id: c[k], name: sec.name, v: {} });
      writes.get(key).v[f] = siteVal(c, k);
    }
  }
  const errs = [];
  let done = 0;
  for (const w of writes.values()) {
    step(`Scrivo sui siti: ${++done} di ${writes.size}`, done / writes.size);
    try {
      if (w.k === "al") {
        await alAuth(`mutation($m:Int,$p:Int,$s:FuzzyDateInput,$c:FuzzyDateInput){SaveMediaListEntry(mediaId:$m,progress:$p,startedAt:$s,completedAt:$c){id}}`,
          { m: w.id, ...("n" in w.v ? { p: w.v.n } : {}), ...("d0" in w.v ? { s: toFuzzy(w.v.d0) } : {}), ...("d1" in w.v ? { c: toFuzzy(w.v.d1) } : {}) });
        await new Promise((r) => setTimeout(r, 700)); // AniList accetta circa 90 richieste al minuto
      } else {
        const body = new URLSearchParams();
        if ("n" in w.v) body.set(w.t === "MANGA" ? "num_chapters_read" : "num_watched_episodes", w.v.n);
        if ("d0" in w.v) body.set("start_date", w.v.d0);
        if ("d1" in w.v) body.set("finish_date", w.v.d1);
        await malApi(`${w.t === "MANGA" ? "manga" : "anime"}/${w.id}/my_list_status`, { method: "PATCH", body });
      }
    } catch (err) { errs.push(`${w.name} (${w.k === "al" ? "AniList" : "MyAnimeList"}): ${err.message}`); }
  }
  return errs;
}

// Finestra con la barra di avanzamento: progress(testo, 0…1) la apre o aggiorna (senza numero = barra che scorre), progress(null) la chiude.
let progBox = null;
function progress(text, frac) {
  if (text === null) return progBox?.open && progBox.close();
  if (!progBox) {
    progBox = document.createElement("dialog"); progBox.className = "prog"; progBox.tabIndex = -1;
    progBox.addEventListener("cancel", (e) => e.preventDefault()); // non si chiude con Esc mentre lavora
    document.body.append(progBox);
  }
  progBox.innerHTML = `<div class="sheet"><p>${esc(text)}</p><progress max="1"${frac === undefined ? "" : ` value="${frac}"`}></progress></div>`;
  if (!progBox.open) progBox.showModal();
}
// Resoconto finale: quanti valori, errori (con la serie e il sito) e l'elenco di cosa è cambiato.
function trackReport(todo, skipped, errs) {
  const box = $("#pick"), v = (x) => esc(showDate(String(x || "–")));
  box.innerHTML = `<form class="sheet" method="dialog"><h2>Tracciamenti</h2>
    <p>${todo.length ? `Aggiornati ${todo.length} valori.` : "Niente da aggiornare."}${skipped ? ` Saltati ${skipped}: restano come sono.` : ""}</p>
    ${errs.length ? `<h3>Errori (${errs.length})</h3><ul class="report">${errs.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : `<p>Nessun errore.</p>`}
    ${todo.length ? `<details class="rw-box"><summary>Cosa è cambiato (${todo.length})</summary><ul class="report">
      ${todo.map((c) => `<li>${esc(c.label)}: ${v(c.vals.ft)} → <b>${v(c.final)}</b></li>`).join("")}</ul></details>` : ""}
    <div class="actions"><span class="grow"></span><button class="filled" value="ok">OK</button></div></form>`;
  box.showModal();
}

// Aggiorna dai tracciamenti le serie date (nella finestra: la bozza). done() ridisegna.
let trackBusy = false;
async function trackRun(items, done, lists = null) {
  if (!alAcc?.token && !malOn()) return ask(`Collega prima il tuo account AniList${malHere() ? " o MyAnimeList" : ""} da ⚙ → Account dei tracciamenti.`, { cancel: null });
  if (trackBusy) return;
  trackBusy = true;
  try {
    if (!lists) { progress("Leggo le liste dei tracciamenti…"); lists = await loadLists(progress); }
    const list = trackPlan(typeof items === "function" ? items() : items, lists);
    progress(null);
    const open = list.filter((c) => c.final === undefined);
    if (!list.length && !lists.warn.length) return ask("Già tutto uguale: niente da aggiornare. (Contano solo le stagioni e i manga collegati, e le serie che hai in lista.)", { cancel: null });
    const ok = open.length ? await choose(open) : true;
    if (ok?.edit) { // dalla scelta alla finestra della serie; chiusa quella, si ricomincia con le stesse liste
      if (!dlg.open) { openEdit(ok.edit); dlg.addEventListener("close", () => setTimeout(() => trackRun(items, done, lists)), { once: true }); }
      return;
    }
    if (!ok) return;
    const todo = list.filter((c) => !c.skip);
    const errs = [...lists.warn, ...(await trackApply(todo, progress))];
    progress(null);
    done();
    trackReport(todo, list.length - todo.length, errs);
  } catch (err) {
    progress(null);
    ask("Non riesco a leggere le liste dei tracciamenti: " + err.message, { cancel: null });
  } finally { trackBusy = false; }
}

/* ---------- Finestre: fasce, statistiche, impostazioni ---------- */
let tdraft = null;
function renderTiers() {
  const t = tr();
  dlg.innerHTML = `<form class="sheet" method="dialog"><h2>Fasce</h2>
    <p>Dalla migliore alla peggiore. Per ogni fascia scegli l'ordine: <b>Preferenza</b> (lo decidi tu col pulsante "Sposta"),
      <b>Cronologico</b> (ordine di visione) o <b>Alfabetico</b>. Una fascia si può togliere solo se è vuota.</p>
    ${tdraft.map((x, i) => {
      const n = t.items.filter((it) => tierOf(t, it) === x.id).length;
      return `<div class="tier-edit"><input type="color" value="${col(x.color)}" data-t="${i}.color" aria-label="Colore">
        <input class="num" type="text" value="${esc(x.name)}" data-t="${i}.name" aria-label="Nome">
        <select class="num tier-sort" data-t="${i}.sort" aria-label="Ordine dentro la fascia">${Object.entries(SORTS).map(([k, s]) =>
          `<option value="${k}" ${x.sort === k ? "selected" : ""}>${s}</option>`).join("")}</select>
        <button type="button" class="x" data-act="tier-up" data-i="${i}" aria-label="Su" ${i ? "" : "disabled"}>↑</button>
        <button type="button" class="x" data-act="tier-down" data-i="${i}" aria-label="Giù" ${i < tdraft.length - 1 ? "" : "disabled"}>↓</button>
        <button type="button" class="x" data-act="tier-del" data-i="${i}" aria-label="Togli" ${n ? `disabled title="Ha ${n} serie"` : ""}>×</button></div>`;
    }).join("")}
    <div><button type="button" class="tonal small" data-act="tier-add">+ Nuova fascia</button></div>
    <div class="actions"><span class="grow"></span><button type="button" class="text" data-act="close">Annulla</button>
      <button type="button" class="filled" data-act="tiers-save">Salva</button></div></form>`;
}
function renderTypes() {
  const t = tr();
  dlg.innerHTML = `<form class="sheet" method="dialog"><h2>Tipi</h2>
    <p>I tipi che puoi segnare su ogni serie e usare nei filtri. Con "Sotto-serie" il tipo, scelto su una serie, le aggiunge una parte
      (come Sequel e SpinOff) dove inserisci le sue sotto-serie (es. Prequel). Con "📚 Libro letto" un libro della Libreria collegato a una serie di quel tipo diventa letto. Un tipo si può togliere solo se nessuna serie lo usa.</p>
    ${tdraft.map((x, i) => {
      const n = t.items.filter((it) => it.types.includes(x.id) || (it.sequels || []).some((s) => s.kind === x.id)).length;
      return `<div class="tier-edit type-edit"><input class="num" type="text" value="${esc(x.name)}" data-t="${i}.name" aria-label="Nome" placeholder="es. Light novel">
        <label class="type-sub"><input type="checkbox" data-t="${i}.sub" ${x.sub ? "checked" : ""}> Sotto-serie</label>
        <label class="type-sub"><input type="checkbox" data-t="${i}.lib" ${x.lib ? "checked" : ""}> 📚 Libro letto</label>
        <span class="sub">${n} serie</span>
        <button type="button" class="x" data-act="type-del" data-i="${i}" aria-label="Togli" ${n ? "disabled" : ""}>×</button></div>`;
    }).join("")}
    <div><button type="button" class="tonal small" data-act="type-add">+ Nuovo tipo</button></div>
    <div class="actions"><span class="grow"></span><button type="button" class="text" data-act="close">Annulla</button>
      <button type="button" class="filled" data-act="types-save">Salva</button></div></form>`;
}
dlg.addEventListener("input", (e) => {
  const k = e.target.dataset.t;
  if (k && tdraft) { const [i, f] = k.split("."); tdraft[i][f] = e.target.type === "checkbox" ? e.target.checked : e.target.value; }
});

let statType = ""; // "" = tutti i tipi
function renderStats() {
  const t = tr(), items = statType ? t.items.filter((i) => i.types.includes(statType)) : t.items, all = items.map(nums);
  const rows = t.tiers.map((x) => {
    const its = items.filter((i) => tierOf(t, i) === x.id);
    const ord = its.filter((i) => i.order != null && !String(i.order).startsWith("0.")).map((i) => +i.order); // regola del foglio: gli ordini 0,x non contano nella media (in tutto il resto sì)
    return `<tr><td><span class="dot" style="background:${col(x.color)}"></span>${esc(x.name)}</td><td class="n">${its.length}</td>
      <td class="n">${ord.length ? fmt(sum(ord) / ord.length) : "–"}</td></tr>`;
  }).join("");
  const comic = ["M", "W", "H"].includes(statType), anime = statType === "A"; // fumetti: solo capitoli e volumi; anime: solo episodi e film
  const kpi = (n, s) => `<div class="kpi"><b>${n.toLocaleString("it-IT")}</b><span>${s}</span></div>`;
  const pick = [["", "Tutti"], ...t.types.map((x) => [x.id, x.name])];
  dlg.innerHTML = `<form class="sheet" method="dialog"><h2>Statistiche</h2>
    <div class="fchips" role="group" aria-label="Tipo">${pick.map(([id, n]) => `<button type="button" class="fchip ${statType === id ? "on" : ""}"
      aria-pressed="${statType === id}" data-act="stats-type" data-v="${esc(id)}">${esc(n)}</button>`).join("")}</div>
    <div class="kpis">${kpi(items.length, "serie")}
      ${comic ? "" : kpi(sum(all.map((a) => a.ep + a.rw)), `episodi (di cui ${sum(all.map((a) => a.rw)).toLocaleString("it-IT")} rivisti)`)}
      ${comic ? "" : kpi(sum(items.map((i) => tot(i, "films"))) + sum(all.map((a) => a.frw)), `film (di cui ${sum(all.map((a) => a.frw)).toLocaleString("it-IT")} rivisti)`)}
      ${anime ? "" : kpi(sum(all.map((a) => a.ch + a.rr)), `capitoli (di cui ${sum(all.map((a) => a.rr)).toLocaleString("it-IT")} riletti)`)}
      ${anime ? "" : kpi(sum(items.map((i) => tot(i, "volumes"))) + sum(all.map((a) => a.vrr)), `volumi unici (di cui ${sum(all.map((a) => a.vrr)).toLocaleString("it-IT")} riletti)`)}</div>
    <table><thead><tr><th>Fascia</th><th class="n">Serie</th><th class="n">Media ordine di visione<br><small>(senza gli 0,x)</small></th></tr></thead><tbody>${rows}</tbody></table>
    <div class="actions"><span class="grow"></span><button type="button" class="filled" data-act="close">Chiudi</button></div></form>`;
}

function renderSyncInfo() { // stato della sincronizzazione con GitHub; collegare/scollegare resta nelle Impostazioni
  const st = { off: "Questo dispositivo non è collegato a GitHub: i dati restano solo qui.", pending: "Ci sono modifiche da salvare su GitHub…", busy: "Sincronizzazione in corso…",
    ok: "Tutto salvato: PC e telefono vedono le stesse cose.", err: "Errore di sincronizzazione: " + esc(syncErr) }[syncState];
  dlg.innerHTML = `<form class="sheet" method="dialog" id="sync-info"><h2>Sincronizzazione</h2>
    <p>${st}</p>${cfg ? `<p class="sub">File <b>${FILE}</b> nel repo <b>${esc(cfg.repo)}</b>.</p>` : ""}
    <div class="actions">${cfg ? `<button type="button" class="tonal" data-act="sync-now" ${syncState === "busy" ? "disabled" : ""}>Sincronizza ora</button>` : `<button type="button" class="tonal" data-act="sync-cfg">Collega GitHub</button>`}
      <span class="grow"></span><button type="button" class="filled" data-act="close">Chiudi</button></div></form>`;
}
function renderSettings() {
  dlg.innerHTML = `<form class="sheet" method="dialog"><h2>Impostazioni</h2>
    <h3>Aspetto</h3>
    ${lookControls(appLook())}
    <details class="cats-box home-box"${openBox.has("home-sel") ? " open" : ""}><summary data-act="home-box">Sezioni: home, nome e immagini (${db.trackers.filter((t) => t.home !== false).length} di ${db.trackers.length} in home)</summary>
    ${homeOrder().map((t) => `<div class="sec-row"><label class="tier-edit"><input type="checkbox" data-act="home-tog" data-id="${esc(t.id)}" ${t.home !== false ? "checked" : ""}>
      <span>${esc(t.name)}</span></label><button type="button" class="tonal small" data-act="sec-edit" data-id="${esc(t.id)}" aria-label="Nome e foto di ${esc(t.name)}" title="Nome, foto e immagini">✏️</button></div>`).join("")}</details>
    <h3>Sincronizzazione con GitHub</h3>
    <p>I dati vanno nel file <b>${FILE}</b> di un tuo repo GitHub <b>privato</b>, così PC e telefono vedono le stesse cose.
      Serve un token "fine-grained" (GitHub → Settings → Developer settings → Personal access tokens → Fine-grained tokens)
      con accesso solo a quel repo e permesso <b>Contents: Read and write</b>. Il token resta solo su questo dispositivo.</p>
    <label class="f"><span>Repo (utente/nome)</span><input id="cfg-repo" value="${esc(cfg?.repo || "")}" placeholder="utente/FullTrak-dati" autocomplete="off"></label>
    <label class="f"><span>Token</span><input id="cfg-token" type="password" value="${esc(cfg?.token || "")}" autocomplete="off"></label>
    <p>${{ off: "Non collegato.", pending: "Modifiche da salvare…", busy: "Sincronizzazione in corso…", ok: "Ultima sincronizzazione riuscita.", err: "Errore: " + esc(syncErr) }[syncState]}</p>
    <div class="actions">${cfg ? `<button type="button" class="text danger" data-act="cfg-off">Scollega</button>` : ""}<span class="grow"></span>
      <button type="button" class="filled" data-act="cfg-save">Collega e sincronizza</button></div>
    <h3>Account dei tracciamenti</h3>
    <p>Per prendere episodi, capitoli e date dalle tue liste (e aggiornarle). Il collegamento resta solo su questo dispositivo.</p>
    ${alAcc?.token ? `<p>AniList collegato: <b>${esc(alAcc.name)}</b> <button type="button" class="text small" data-act="al-off">Scollega</button></p>` : `
      <p><b>AniList</b> (la prima volta): su <b>anilist.co/settings/developer</b> → "Create New Client", nome FullTrak,
        Redirect URL <b>https://anilist.co/api/v2/oauth/pin</b>. Copia qui il suo "ID", premi 1, autorizza e incolla in 2 il codice che ti mostra.</p>
      <label class="f"><span>AniList: ID del client</span><input id="al-client" inputmode="numeric" value="${esc(alAcc?.clientId || "")}" autocomplete="off"></label>
      <div><button type="button" class="tonal small" data-act="al-auth">1. Apri AniList e autorizza</button></div>
      <label class="f"><span>2. Codice (token) di AniList</span><input id="al-token" type="password" autocomplete="off"></label>
      <div><button type="button" class="filled" data-act="al-save">Collega AniList</button></div>`}
    ${!malHere() ? `<p><b>MyAnimeList</b> si collega solo nel programma FullTrak del PC (MAL blocca le pagine web).</p>`
      : malAcc?.access ? `<p>MyAnimeList collegato${malAcc.name ? `: <b>${esc(malAcc.name)}</b>` : ""} <button type="button" class="text small" data-act="mal-off">Scollega</button></p>` : `
      <p><b>MyAnimeList</b> (la prima volta): su <b>myanimelist.net/apiconfig</b> → "Create ID", App Type <b>other</b>,
        App Redirect URL <b>${MAL_REDIRECT}</b> (gli altri campi come vuoi). Copia qui il "Client ID" e premi Collega.</p>
      <label class="f"><span>MyAnimeList: Client ID</span><input id="mal-client" value="${esc(malAcc?.clientId || "")}" autocomplete="off"></label>
      <div><button type="button" class="filled" data-act="mal-auth">Collega MyAnimeList</button></div>`}
    <h3>Copia di sicurezza</h3>
    <p>Esporta scarica tutti i dati in un file. Importa unisce un file esportato (o quello creato dal tuo Excel) ai dati di adesso.</p>
    <div class="actions"><button type="button" class="tonal" data-act="export">Esporta</button>
      <label class="tonal" style="display:inline-flex;align-items:center;cursor:pointer">Importa<input type="file" id="imp" accept=".json,application/json" hidden></label>
      <span class="grow"></span><button type="button" class="text" data-act="close">Chiudi</button></div></form>`;
}

dlg.addEventListener("input", (e) => { // anteprima della foto della sezione mentre si incolla il link
  if (e.target.id !== "sec-img") return;
  const u = httpsUrl(e.target.value.trim().replace(/^http:\/\//, "https://"));
  if (u !== secPh.img) { secPh = { ...PH0, t: secPh.t, src: secPh.src, side: secPh.side, full: secPh.full, img: u, ar: 0 }; secPrev(); secDts(); }
});
// Regolazione della foto (Progetti, 22/12/2026): i cursori compaiono quando la foto è caricata (servono le sue proporzioni)
let secPh = null, secCov = {}, secDt = {}, covPick = null, secIn = false, secCat = null; // foto e immagini dei riquadri in modifica; covPick = {k, src, q, l, at} mentre se ne sceglie una
const PH_L = { z: ["Ingrandimento", "%"], x: ["Sposta a sinistra / destra", ""], y: ["Sposta in alto / in basso", ""], h: ["Altezza del riquadro", ""], pw: ["Larghezza del riquadro", "%"], fh: ["Altezza della scheda", ""], tr: ["Trasparenza della fascia delle scritte", "%"] };
const PH_K = { "": ["h"], side: ["pw"], full: ["fh", "tr"] }, PH_OWN = ["h", "pw", "fh", "tr"]; // cursori che valgono solo in una posizione
const secPrevHtml = () => (({ t, ...p }) => { const v = { ...t, img: p.img, ph: p, cov: secCov, dt: secDt }; return `<div ${cardAttr(v)}>${cardIn(v)}</div>`; })(secPh);
// Scritte della scheda: grandezza, fascia (solo foto Intera), cosa si vede e una scritta sua
const DT_L = { ts: ["Grandezza delle scritte", "%"], bh: ["Altezza della fascia", ""], bw: ["Larghezza della fascia", "%"] };
const cssHex = (e) => { const m = e && getComputedStyle(e).color.match(/^rgba?\((\d+), (\d+), (\d+)/); return m ? "#" + m.slice(1).map((n) => (+n).toString(16).padStart(2, "0")).join("") : "#ffffff"; }; // il colore che la scritta ha adesso
function secDts() {
  const full = secPh.img && secPh.full;
  $("#sec-dt").innerHTML = `${Object.entries(DT_L).filter(([k]) => k === "ts" || full).map(([k, [l, un]]) => `<label class="f"><span>${l}${un ? ` <b data-dt-v="${k}">${dtNum(secDt, k)}${un}</b>` : ""}</span>
      <input type="range" data-dt="${k}" min="${DT_R[k][0]}" max="${DT_R[k][1]}" value="${dtNum(secDt, k)}"></label>`).join("")}
    ${[["cn", "Colore del nome", ".card-name"], ["cs", "Colore dei dettagli", ".card-sub"]].map(([k, l, q]) => `<div class="tier-edit dt-col"><input type="color" data-dtc="${k}" value="${dtCol(secDt, k) || cssHex($(".sec-prev " + q))}" aria-label="${l}"><span class="grow">${l}</span>
      <button type="button" class="tonal small" data-act="sec-dtc" data-k="${k}" aria-label="${l}: automatico" ${dtCol(secDt, k) ? "" : "disabled"}>↺ Automatico</button></div>`).join("")}
    <div class="f"><span>Cosa si vede</span><div class="dt-list">${[["name", "Nome", () => ""], ...cardDets(secPh.t)].map(([k, l, f, def]) => `<label class="f-check"><input type="checkbox" data-dton="${esc(k)}" data-def="${def === false ? "" : 1}" ${dtOn(secDt, k, def) ? "checked" : ""}>
      <span>${esc(l)}${k === "name" ? "" : ` <small>${f() || "adesso niente"}</small>`}</span></label>`).join("")}</div></div>
    <label class="f"><span>Scritta tua (se vuoi)</span><input id="sec-txt" maxlength="120" value="${esc(secDt.txt || "")}" autocomplete="off"></label>
    <div><button type="button" class="tonal small" data-act="sec-dt0">↺ Rimetti le scritte com'erano</button></div>`;
}
const dtVal = (d) => { const v = { ts: dtNum(d, "ts"), bh: dtNum(d, "bh"), bw: dtNum(d, "bw"), on: d.on || {}, txt: (d.txt || "").trim(), cn: dtCol(d, "cn"), cs: dtCol(d, "cs") }; return v.txt || v.cn || v.cs || Object.keys(v.on).length || Object.keys(DT0).some((k) => v[k] !== DT0[k]) ? v : null; };
dlg.addEventListener("input", (e) => {
  const { dt, dton, def, dtc } = e.target.dataset;
  if (dt) { secDt[dt] = +e.target.value; const v = $(`[data-dt-v="${dt}"]`); if (v) v.textContent = secDt[dt] + DT_L[dt][1]; }
  else if (dtc) { secDt[dtc] = e.target.value; dlg.querySelector(`[data-act="sec-dtc"][data-k="${dtc}"]`).disabled = false; }
  else if (dton) { secDt.on = { ...secDt.on, [dton]: e.target.checked }; if (e.target.checked === !!def) delete secDt.on[dton]; }
  else if (e.target.id === "sec-txt") secDt.txt = e.target.value;
  else if (e.target.id === "sec-name") secPh.t = { ...secPh.t, name: e.target.value };
  else return;
  $(".sec-prev").innerHTML = secPrevHtml();
});
function secPrev() {
  const p = secPh, pos = p.full ? "full" : p.side ? "side" : "";
  $(".sec-prev").innerHTML = secPrevHtml();
  $("#sec-ph").innerHTML = !p.img ? "" : !p.ar ? `<p class="sub">Carico la foto…</p>` : `<div class="seg sec-pos" role="group" aria-label="Posizione della foto">${[["", "⬆ Sopra"], ["side", "➡ A lato"], ["full", "▣ Intera"]].map(([v, l]) => `<button type="button" class="${pos === v ? "on" : ""}" aria-pressed="${pos === v}" data-act="sec-pos" data-v="${v}">${l}</button>`).join("")}</div>
    ${Object.entries(PH_L).filter(([k]) => !PH_OWN.includes(k) || PH_K[pos].includes(k)).map(([k, [l, un]]) => `<label class="f"><span>${l}${un ? ` <b data-ph-v="${k}">${phNum(p, k)}${un}</b>` : ""}</span>
      <input type="range" data-ph="${k}" min="${PH_R[k][0]}" max="${PH_R[k][1]}" value="${phNum(p, k)}"></label>`).join("")}
    <div><button type="button" class="tonal small" data-act="sec-ph0">↺ Rimetti com'era</button></div>`;
  secCovs();
  const im = $(".sec-prev .card-photo img, .sec-prev img.card-photo");
  if (!im || p.ar) return;
  im.loading = "eager";
  im.onload = () => { if (secPh === p && im.naturalWidth && im.isConnected) { p.ar = Math.round(im.naturalWidth / im.naturalHeight * 1000) / 1000; secPrev(); } };
  im.onerror = () => { if (secPh === p && im.isConnected) $("#sec-ph").innerHTML = `<p class="sub">La foto non si carica: controlla il link (o la connessione).</p>`; };
}
function secCovs() {
  const t = secPh.t, { box } = covBox(t, secCov), peek = box.querySelector(".cat-peek"), l = [...box.children].filter((e) => e !== peek).slice(0, box.classList.contains("lb-peek") ? 5 : 99), free = [...Array(COV_MAX).keys()].find((n) => !covUrl(secCov["x" + n]));
  $("#sec-cov").innerHTML = `<span class="${box.className} sec-cov">${l.map((e, i) => `<button type="button" data-act="cov-pick" data-ck="${esc(e.dataset.ck)}" aria-label="Cambia l'immagine del riquadro ${i + 1}${e.title ? " (" + esc(e.title) + ")" : ""}">${e.outerHTML}</button>`).join("")}${
    !peek && box.children.length < (box.classList.contains("lb-peek") ? 5 : COV_MAX) ? `<button type="button" class="cov-add" data-act="cov-pick" data-ck="x${free}" aria-label="Aggiungi un riquadro con un'immagine">+</button>` : ""}</span>
    <p class="sub">Tocca un riquadro per cambiare la sua immagine, spostarla e ingrandirla, o cambiare il colore di sfondo.${secPh.img && !secPh.side ? " Con la foto «Sopra» o «Intera» i riquadri non si vedono." : ""}</p>`;
}
// Immagini già disponibili in una sezione: [nome, indirizzo]
const covList = (t) => { const l = t === "loghi" ? LOGHI : t === "mie" ? db.trackers.flatMap((x) => [x, ...(x.cats || [])]).flatMap((x) => [...Object.values(x.cov || {}), x.img]).concat(Object.values(secCov)).map((u) => ["", covUrl(u)])
  : t.type === "libri" ? t.items.filter(hasCov).map((i) => [i.title, httpsUrl(i.cover) || `https://covers.openlibrary.org/b/isbn/${isbnOf(i)}-M.jpg?default=false`])
  : t.type === "pringles" ? t.items.map((i) => [i.text, prImg(i)])
  : t.type === "pokemon" ? t.items.map((i) => [i.n, pkImg(i, true)])
  : t.type === "pkcarte" ? t.items.flatMap((i) => Object.values(i.c || {}).map((c) => [c.n || "", pcImg(c)]))
  : t.type === "quiz" ? t.items.map((i) => [i.text, httpsUrl(i.img)])
  : t.type === "stadi" ? t.items.map((i) => [i.n, stImg(i)])
  : t.type === "partite" ? t.items.flatMap((i) => [i.h, i.a].map((x) => [paN(x?.n || ""), httpsUrl(x?.l)]))
  : t.tiers ? t.items.flatMap((i) => [i, ...(i.sequels || [])]).flatMap((i) => (i.links || []).map((x) => [i.title, httpsUrl(x.cover)])) : [];
  return [...new Map(l.filter(([, u]) => u).map((x) => [x[1], x])).values()]; };
const covSrc = (id) => (id === "mie" || id === "loghi" ? id : db.trackers.find((t) => t.id === id));
function renderCovPick() {
  const p = covPick, srcs = [["mie", "Le tue immagini"], ["loghi", "Loghi delle app"], ...db.trackers.map((t) => [t.id, t.name])].filter(([id]) => covList(covSrc(id)).length);
  if (!srcs.some(([id]) => id === p.src)) p.src = srcs.find(([id]) => id !== "mie" && id !== "loghi")?.[0] || srcs[0]?.[0] || "";
  $("#pick").innerHTML = `<form class="sheet" method="dialog"><h2>Riquadro</h2>
    <div id="cov-col"></div>
    <div class="f"><span>Una tua immagine</span><div class="cov-mine"><label class="tonal lb-imp">📁 Dal dispositivo<input type="file" id="cov-file" accept="image/*" hidden></label></div></div>
    <label class="f"><span>Oppure il link (https://…)</span><span class="ml-r"><input id="cov-url" class="num" inputmode="url" placeholder="https://…" autocomplete="off"><button type="button" class="tonal small" data-act="cov-url">Usa</button></span></label>
    ${srcs.length ? `<div class="cov-find"><label class="f"><span>Oppure scegli tra quelle di</span><select id="cov-src">${srcs.map(([id, n]) => `<option value="${esc(id)}" ${id === p.src ? "selected" : ""}>${esc(n)}</option>`).join("")}</select></label>
    <label class="f"><span>Cerca per nome</span><input id="cov-q" value="${esc(p.q)}" autocomplete="off"></label></div><div id="cov-res"></div>` : ""}
    <div class="actions">${covUrl(secCov[p.k]) ? `<button type="button" class="text danger" data-act="cov-auto">${p.k[0] === "x" ? "Togli il riquadro" : "↺ Rimetti quella di prima"}</button>` : ""}<span class="grow"></span><button type="button" class="text" data-act="cov-close">Fatto</button></div></form>`;
  covCol();
  if (srcs.length) covRes();
}
// Il riquadro com'è adesso, il suo colore di sfondo (solo quelli colorati) e la posizione dell'immagine scelta
const covTile = () => [...covBox(secPh.t, secCov).box.children].find((x) => x.dataset.ck === covPick.k);
const covShow = () => { dlg.dataset.dirty = "1"; $(".cov-one").innerHTML = covTile().outerHTML; secPrev(); };
function covCol() {
  const p = covPick, e = covTile(), u = covUrl(secCov[p.k]), c = dtCol(secCov, "c:" + p.k), tinta = e?.matches(".cat-tile");
  $("#cov-col").innerHTML = !e ? "" : `<div class="tier-edit dt-col"><span class="card-covers cov-one">${e.outerHTML}</span>${tinta ? `<input type="color" id="cov-c" aria-label="Colore di sfondo"><span class="grow">Colore di sfondo</span>
    <button type="button" class="tonal small" data-act="cov-c0" aria-label="Colore di sfondo: automatico" ${c ? "" : "disabled"}>↺ Automatico</button>` : ""}</div><div id="cov-pos"></div>`;
  if (tinta) { $("#cov-c").style.color = getComputedStyle($(".cov-one .cat-tile")).getPropertyValue("--c"); $("#cov-c").value = c || cssHex($("#cov-c")); } // senza scelta: quello di adesso
  p.pos = covPos(secCov, p.k);
  if (!u) return;
  if (p.pos) return covCurs();
  const im = new Image(); // servono le proporzioni dell'immagine
  im.onload = () => { if (covPick !== p || covUrl(secCov[p.k]) !== u || !im.naturalWidth) return;
    const ar = Math.round(im.naturalWidth / im.naturalHeight * 1000) / 1000, r = ar / (62 / 92); // 62×92 = dentro il bordo del riquadro
    p.pos = { z: covFit(u) ? Math.round(100 * Math.min(r, 1 / r)) : 100, x: 50, y: 50, ar }; covCurs(); };
  im.src = covSrcOf(u);
}
const covCurs = () => { $("#cov-pos").innerHTML = `${["z", "x", "y"].map((k) => `<label class="f"><span>${PH_L[k][0]}${PH_L[k][1] ? ` <b data-cp-v="${k}">${phNum(covPick.pos, k)}%</b>` : ""}</span>
      <input type="range" data-cp="${k}" min="${PH_R[k][0]}" max="${PH_R[k][1]}" value="${phNum(covPick.pos, k)}"></label>`).join("")}
    <div><button type="button" class="tonal small" data-act="cov-p0">↺ Rimetti com'era</button></div>`; };
// Copertine dei libri: se Open Library non ce l'ha si prova Google Libri, come in Libreria. covAlt = indirizzo → quello che va ("" = nessuno), finché l'app è aperta
const covAlt = new Map(), gBook = (isbn) => `https://books.google.com/books/content?vid=ISBN${isbn}&printsec=frontcover&img=1&zoom=1`;
const gNone = (im) => im.naturalWidth < 60 || (im.naturalWidth === 128 && im.naturalHeight === 170); // Google senza copertina dà "image not available", sempre 128×170
const covBtn = ([n, u]) => `<button type="button" class="pc-pick ${secCov[covPick.k] === u ? "on" : ""}" data-act="cov-take" data-u="${esc(u)}" title="${esc(n)}">${covImg(u)}${n ? `<small>${esc(n)}</small>` : ""}</button>`;
function covRes() {
  const p = covPick, w = p.q.toLowerCase().split(/\s+/).filter(Boolean);
  p.l = covList(covSrc(p.src)).map(([n, u]) => [n, covAlt.get(u) ?? u]).filter(([n, u]) => u && w.every((x) => n.toLowerCase().includes(x))); p.at = 0;
  $("#cov-res").innerHTML = `<div class="pc-grid cov-grid"></div><div id="cov-more"></div>`; covMore(60);
}
function covMore(n) { // altre n immagini in fondo, senza toccare quelle già in vista
  const p = covPick, g = $(".cov-grid"); g.insertAdjacentHTML("beforeend", p.l.slice(p.at, p.at + n).map(covBtn).join("")); p.at = Math.min(p.l.length, p.at + n);
  $("#cov-more").innerHTML = p.at < p.l.length ? `<button type="button" class="tonal" data-act="cov-more">Mostra altre (${p.l.length - p.at})</button>` : g.children.length ? "" : `<p class="sub">${p.l.length ? "Nessuna immagine trovata per questi titoli." : "Nessuna immagine con questo nome."}</p>`;
}
function covMiss(im) { // immagine che non c'è: si prova Google Libri, se no al suo posto entra la prossima
  const b = im.closest("button"), u = b.dataset.u, isbn = u.match(/covers\.openlibrary\.org\/b\/isbn\/([\dX]+)-/i)?.[1];
  if (isbn) { b.dataset.o = u; b.dataset.u = im.src = gBook(isbn); return; }
  if (navigator.onLine) covAlt.set(b.dataset.o || u, "");
  b.remove(); covMore(1);
}
const covSet = (u) => { const k = covPick.k; if (u) secCov[k] = u; else delete secCov[k]; delete secCov["p:" + k]; dlg.dataset.dirty = "1"; secPrev();
  if (!u && k[0] === "x") return $("#pick").close(); // il riquadro aggiunto non c'è più
  renderCovPick(); $("#pick").scrollTop = 0; }; // resta aperta: ora si può spostare e ingrandire
// Immagine dal dispositivo: rimpicciolita, intera così si può spostare (il riquadro è 66×96, qui il triplo; lato lungo al massimo 576), così pesa pochi KB e si sincronizza con gli altri dati
async function covFile(f) {
  const b = await createImageBitmap(f), s = Math.min(Math.max(198 / b.width, 288 / b.height), 576 / Math.max(b.width, b.height)), W = Math.max(1, Math.round(b.width * s)), H = Math.max(1, Math.round(b.height * s));
  const c = Object.assign(document.createElement("canvas"), { width: W, height: H }), x = c.getContext("2d");
  x.fillStyle = "#fff"; x.fillRect(0, 0, W, H); x.imageSmoothingQuality = "high"; x.drawImage(b, 0, 0, W, H);
  return c.toDataURL("image/jpeg", 0.82);
}
$("#pick").addEventListener("error", (e) => { if (e.target.matches?.(".cov-grid img")) covMiss(e.target); }, true);
$("#pick").addEventListener("load", (e) => { const im = e.target, b = im.matches?.(".cov-grid img") && im.closest("button");
  if (!b || !b.dataset.u.startsWith("https://books.google.com/")) return;
  if (gNone(im)) covMiss(im); else if (b.dataset.o) covAlt.set(b.dataset.o, b.dataset.u); }, true);
$("#pick").addEventListener("input", (e) => { // si aggiorna solo il riquadro: selettore del colore e cursori restano aperti
  const k = e.target.dataset.cp, p = covPick?.pos;
  if (e.target.id === "cov-c") { secCov["c:" + covPick.k] = e.target.value; $('[data-act="cov-c0"]').disabled = false; }
  else if (k) { p[k] = +e.target.value; secCov["p:" + covPick.k] = [p.z, p.x, p.y, p.ar].join(","); const v = $(`[data-cp-v="${k}"]`); if (v) v.textContent = p[k] + "%"; }
  else return;
  covShow();
});
$("#pick").addEventListener("input", (e) => { if (e.target.id === "cov-q") { covPick.q = e.target.value; covRes(); } });
$("#pick").addEventListener("change", async (e) => {
  if (e.target.id === "cov-src") { covPick.src = e.target.value; covRes(); }
  if (e.target.id !== "cov-file" || !e.target.files[0]) return;
  try { covSet(await covFile(e.target.files[0])); } catch { ask("Non riesco ad aprire questa immagine: prova con un file JPG o PNG.", { cancel: null }); }
});
dlg.addEventListener("input", (e) => {
  const k = e.target.dataset.ph;
  if (!k) return;
  secPh[k] = +e.target.value;
  $(".sec-prev").innerHTML = secPrevHtml();
  const v = $(`[data-ph-v="${k}"]`); if (v) v.textContent = secPh[k] + PH_L[k][1];
});
let lookTimer = 0;
dlg.addEventListener("input", (e) => {
  if (e.target.id !== "look-color") return;
  setLook(e.target.dataset.scope, "colore", e.target.value);
  applyLook();
  clearTimeout(lookTimer); lookTimer = setTimeout(persist, 400); // mentre si trascina nel selettore, si salva alla fine
});
dlg.addEventListener("change", async (e) => {
  if (e.target.id !== "imp" || !e.target.files[0]) return;
  try {
    const data = JSON.parse(await e.target.files[0].text());
    if (data?.app !== "fulltrak" || !Array.isArray(data.trackers)) throw new Error("non è un file di FullTrak");
    if (isNewer(data)) throw new Error(NEWER + ".");
    db = merge(db, normalize(data)); persist(); dlg.close(); applyLook(); render();
    const n = (t) => (t.type === "week" ? Object.keys(t.weeks || {}).length : t.items.length);
    ask(`Importato: ${data.trackers.filter(n).map((t) => `${n(t)} ${({ conto: "voci", todo: "cose da fare", week: "settimane", cibo: "voci", libri: "elementi" })[t.type] || "serie"} in "${t.name}"`).join(", ")}.`, { cancel: null });
  } catch (err) { ask("Non riesco a importare il file: " + err.message, { cancel: null }); }
});

/* Conferma e avvisi (seconda finestra, sta sopra quella aperta) */
function ask(text, { ok = "OK", cancel = "Annulla" } = {}) {
  const box = $("#ask");
  box.innerHTML = `<form class="sheet" method="dialog"><p style="color:var(--text);white-space:pre-line">${esc(text)}</p><div class="actions"><span class="grow"></span>
    ${cancel ? `<button class="text" value="no">${esc(cancel)}</button>` : ""}<button class="filled" value="ok">${esc(ok)}</button></div></form>`;
  box.returnValue = "";
  box.showModal();
  return new Promise((res) => box.addEventListener("close", () => res(box.returnValue === "ok"), { once: true }));
}

function goHome() { view = { screen: "home" }; q = ""; applyLook(); render(); scrollTo(0, 0); }
/* Indietro del telefono, tasto laterale del mouse, Alt+←: prima chiude finestre e menù aperti (restando nella sezione), poi torna alla home.
   (Il tasto Indietro del telefono con una finestra aperta la chiude già da solo: closedby, senza toccare la cronologia.) */
// Ricaricata dentro una sezione (aggiornamento, telefono che riapre l'app): si riparte dalla home togliendo i passi rimasti,
// se no dalla home servivano due Indietro per uscire dall'app.
if (history.state?.ft) history.go(-(history.state.d || (history.state.ft === "cat" ? 2 : 1)));
// Passi: "sezione" (aperta dalla home), "cat" (una scheda categoria aperta in Cose da fare/Liste/Progetti), "canali" (i canali nella sezione Video), "quiz" (un quiz aperto nell'app). navTop = il passo in cima.
let navTop = null;
const navPush = (ft) => { history.pushState({ ft, d: ft === "sezione" ? 1 : 2 }, ""); navTop = ft; };
const tdCatOpen = () => view.screen === "tracker" && !!tr()?.cats?.length && tdView(tr()) !== null;
addEventListener("popstate", () => {
  const popped = navTop; navTop = history.state?.ft || null;
  if (popped === "quiz") { if (dlg.className === "qz-play") dlg.close(); return; } // dal quiz si resta nella sezione
  const open = [...document.querySelectorAll("dialog[open]")], pops = [...document.querySelectorAll(":popover-open")];
  if (open.length || pops.length) {
    pops.forEach((p) => p.hidePopover());
    open.reverse().forEach((d) => (d.requestClose ? d.requestClose() : d.close())); // requestClose: se avevi cambiato qualcosa chiede prima
    if (popped) navPush(popped);
    return;
  }
  if (navTop === "sezione" && vdCh && tr()?.type === "video") { vdCh = false; renderVideo(); scrollTo(0, 0); return; } // dai canali agli ultimi video
  if (navTop === "sezione" && tdCatOpen()) { pref.tdView = { ...pref.tdView, [tr().id]: null }; savePref(); render(); scrollTo(0, 0); return; } // dalla categoria all'elenco delle categorie
  if (view.screen !== "home") goHome();
});

/* ---------- Azioni (pulsanti con data-act) ---------- */
const act = {
  hs: (b) => { const r = b.parentElement.querySelector(".fchips"); r.scrollBy({ left: +b.dataset.d * r.clientWidth * 0.7, behavior: "smooth" }); },
  home() { const n = navTop === "cat" || navTop === "canali" ? 2 : navTop ? 1 : 0; if (n) { navTop = null; history.go(-n); } else goHome(); }, // toglie i passi dalla cronologia (popstate → goHome)
  open(b) {
    view = { screen: "tracker", id: b.dataset.id }; app.innerHTML = ""; vdCh = false;
    if (tr()?.type === "conto") { view.month = contoStart(tr()); flt = structuredClone(FLT0); }
    if (tr()?.type === "week") view.week = mondayOf(ymd());
    applyLook(); render(); scrollTo(0, 0);
    if (!navTop) navPush("sezione"); // Indietro (telefono, mouse) torna alla home invece di uscire
    if (!["conto", "todo", "week", "cibo", "libri", "pringles", "partite", "pokemon", "pkcarte", "stadi", "quiz", "video"].includes(tr()?.type)) fillAltNames(tr());
  },
  add() { openEdit(null); },
  edit(b) { openEdit(b.dataset.id); },
  close() { dlg.close(); },
  "track-one"() { trackRun([draft], draftTracked); },
  "track-all"() { trackRun(() => tr().items, () => { persist(); render(); }); },
  "al-auth"() {
    const id = $("#al-client").value.trim();
    if (!/^\d+$/.test(id)) return ask("Scrivi l'ID del client di AniList (un numero).", { cancel: null });
    alAcc = { ...alAcc, clientId: id }; saveAcc();
    openWeb(`https://anilist.co/api/v2/oauth/authorize?client_id=${id}&response_type=token`);
  },
  async "al-save"() {
    const token = $("#al-token").value.trim();
    if (!token) return ask("Incolla il codice che ti ha mostrato AniList.", { cancel: null });
    alAcc = { ...alAcc, token };
    try { const v = (await alAuth("{Viewer{id name}}")).Viewer; alAcc = { ...alAcc, userId: v.id, name: v.name }; saveAcc(); renderSettings(); }
    catch (err) { alAcc = { ...alAcc, token: null }; ask("AniList non accetta il codice: " + err.message, { cancel: null }); }
  },
  "al-off"() { alAcc = { clientId: alAcc?.clientId }; saveAcc(); renderSettings(); },
  "mal-auth"() {
    const id = $("#mal-client").value.trim();
    if (!/^[0-9a-f]{20,}$/i.test(id)) return ask("Incolla il Client ID di MyAnimeList.", { cancel: null });
    const v = [...crypto.getRandomValues(new Uint8Array(48))].map((b) => b.toString(16).padStart(2, "0")).join(""), state = uid();
    sessionStorage.setItem("fulltrak-mal-pkce", JSON.stringify({ v, state }));
    malAcc = { clientId: id }; saveAcc();
    location.href = `https://myanimelist.net/v1/oauth2/authorize?response_type=code&client_id=${encodeURIComponent(id)}&code_challenge=${v}`
      + `&code_challenge_method=plain&state=${state}&redirect_uri=${encodeURIComponent(MAL_REDIRECT)}`;
  },
  "mal-off"() { malAcc = { clientId: malAcc?.clientId }; saveAcc(); renderSettings(); },
  links(b) {
    const it = tr().items.find((i) => i.id === b.dataset.id), all = linkEntries(it).filter((e) => e.k === b.dataset.k);
    dlg.innerHTML = `<form class="sheet" method="dialog"><h2>${esc(all[0].site)}</h2><p>${esc(it.title)}: scegli cosa aprire.</p>
      ${all.map(({ l, p, href, cls }) => `<div class="link-row">
        ${httpsUrl(l.cover) ? `<img class="cover" src="${esc(l.cover)}" alt="">` : `<span class="cover"></span>`}
        <span><b>${esc(l.name || p.title)}</b><small>${[l.t && (l.t === "MANGA" ? "Manga" : "Anime"), l.format, l.year, p !== it ? seqKind(tr(), p).toLowerCase() + ": " + p.title : ""].filter(Boolean).map(esc).join(" · ")}</small></span>
        <a class="lk${cls}" href="${esc(href)}" target="_blank" rel="noopener">Apri</a></div>`).join("")}
      <div class="actions"><span class="grow"></span><button type="button" class="filled" data-act="close">Chiudi</button></div></form>`;
    dlg.showModal();
  },
  install() {
    if (installEvt) { installEvt.prompt(); installEvt = null; return; }
    ask("Per averla come app: sul telefono Android menù ⋮ del browser → \"Installa app\" (o \"Aggiungi a schermata Home\"). "
      + "Sul PC fai doppio clic su \"Installa FullTrak per PC.bat\" nella cartella di FullTrak (o in Edge/Chrome l'icona ⊕ nella barra dell'indirizzo).", { cancel: null });
  },
  // Collega alla serie aperta i libri trovati (e li segna letti); subito, come i pulsanti dei siti
  // Un libro alla volta: Collega (letto se la serie è di un tipo «📚 Libro letto») o Scollega
  "lb-link1"(b) { const i = db.trackers.find((x) => x.type === "libri").items.find((x) => x.id === b.dataset.id); if (!i) return;
    const read = b.dataset.v && draft.types.some((k) => libT(tr()).includes(k));
    i.serie = b.dataset.v ? draft.id : ""; if (read) i.st = "done"; i.u = Date.now(); persist(); renderEdit();
    toast(b.dataset.v ? `Collegato${read ? ", segnato come letto" : ""} ✓` : "Scollegato ✓"); },
  "lb-link-all"() { const f = lbFound(draft), now = Date.now(), read = draft.types.some((k) => libT(tr()).includes(k));
    for (const i of f) { i.serie = draft.id; if (read) i.st = "done"; i.u = now; }
    persist(); renderEdit(); toast(`${f.length === 1 ? "Collegato" : `Collegati ${f.length} libri`}${read ? ", segnati come letti" : ""} ✓`); },
  sx(b) { const k = b.dataset.k; openBox.has(k) ? openBox.delete(k) : openBox.add(k); renderEdit(); },
  type(b) { const k = b.dataset.v; draft.types = draft.types.includes(k) ? draft.types.filter((x) => x !== k) : [...draft.types, k]; renderEdit(); },
  "season-add"() { draft.seasons.push({ eps: 0, rw: [] }); renderEdit(); },
  "one-add"(b) { const k = b.dataset.key; draft[k].push({ name: "", rw: [] }); draft[ONE[k].count] = draft[k].length; renderEdit(); },
  async "one-del"(b) {
    const k = b.dataset.key, f = draft[k][b.dataset.i];
    if ((f.name || f.lk || f.rw.length) && !(await ask(`Togliere "${f.name || `${ONE[k].label} ${+b.dataset.i + 1}`}"?`, { ok: "Togli" }))) return;
    draft[k].splice(b.dataset.i, 1); draft[ONE[k].count] = draft[k].length; renderEdit();
  },
  "one-rw-add"(b) { const k = b.dataset.key; draft[k][b.dataset.i].rw.push(1); openBox.add(ONE[k].box + b.dataset.i); renderEdit(); },
  "one-rw-del"(b) { const f = draft[b.dataset.key][b.dataset.i]; f.rw.splice(b.dataset.j, 1); f.rwd?.splice(b.dataset.j, 1); renderEdit(); },
  async "season-del"(b) {
    const s = draft.seasons[b.dataset.i];
    if ((s.eps || s.rw.length) && !(await ask(`Togliere la stagione ${+b.dataset.i + 1}?`, { ok: "Togli" }))) return;
    draft.seasons.splice(b.dataset.i, 1); renderEdit();
  },
  "rw-add"(b) { const s = draft.seasons[b.dataset.i]; s.rw.push(s.eps || 0); renderEdit(); },
  "rw-del"(b) { const s = draft.seasons[b.dataset.i]; s.rw.splice(b.dataset.j, 1); s.rwd?.splice(b.dataset.j, 1); renderEdit(); },
  "manga-add"() { draft.mangaList.push(MANGA0()); renderEdit(); },
  async "manga-del"(b) {
    const m = draft.mangaList[b.dataset.i];
    if ((m.chapters || m.lk || m.rereads.length) && !(await ask(`Togliere "${m.name || `Manga ${+b.dataset.i + 1}`}"?`, { ok: "Togli" }))) return;
    draft.mangaList.splice(b.dataset.i, 1); renderEdit();
  },
  "rr-add"(b) { const m = draft.mangaList[b.dataset.i]; m.rereads.push(m.chapters || 0); openBox.add("rr" + b.dataset.i); renderEdit(); },
  "rr-del"(b) { const m = draft.mangaList[b.dataset.i]; m.rereads.splice(b.dataset.j, 1); m.rereadsD?.splice(b.dataset.j, 1); renderEdit(); },
  "link-del"(b) { draft.links.splice(b.dataset.j, 1); renderEdit(); },
  "link-url"() {
    const l = linkFromUrl($("#lkurl").value.trim());
    if (!l) return ask("Incolla l'indirizzo completo della pagina, che inizia con https://", { cancel: null });
    draft.links.push(l); renderEdit();
  },
  async "al-search"() {
    const s = $("#alq").value.trim();
    if (!s) return;
    alMsg = "Cerco…"; alResults = []; renderEdit();
    try {
      alResults = await anilist(ANILIST_Q, { s }); alMsg = alResults.length ? "" : "Nessun risultato.";
    } catch (err) { alMsg = "Ricerca non riuscita (sei collegato a internet?) " + err.message; }
    if (dlg.open && draft) { renderEdit(); $("#alq").value = s; }
  },
  "al-pick"(b) {
    const m = alResults[b.dataset.j];
    const v = b.dataset.v, al = v === "mal" ? null : m.id, mal = v === "al" ? null : m.idMal || null;
    if (!draft.links.some((l) => (l.al || null) === al && (l.mal || null) === mal)) draft.links.push({ t: m.type, al, mal, name: m.title.romaji,
      cover: m.coverImage?.medium || "", format: m.format || "", year: m.startDate?.year || null });
    addNames(draft, [m.title.romaji, ...altNames(m)]);
    if (!draft.title) draft.title = m.title.romaji;
    alResults = []; renderEdit();
  },
  save() { saveDraft(); },
  "seq-add"(b) {
    draft.sequels.push({ id: uid(), title: "", types: [], seasons: [], films: 0, filmList: [], mangaList: [], rereads: [], volumes: 0, volList: [], links: [], note: "", kind: b.dataset.kind });
    act["seq-edit"]({ dataset: { j: draft.sequels.length - 1 } });
  },
  "seq-edit"(b) { parent = draft; draft = parent.sequels[b.dataset.j]; alResults = []; alMsg = ""; openBox = new Set(); renderEdit(); dlg.scrollTop = 0; },
  "seq-back"() { draft.title = draft.title.trim(); draft = parent; parent = null; alResults = []; alMsg = ""; openBox = new Set(); renderEdit(); },
  async "seq-del"() {
    if (!(await ask(`Togliere "${draft.title || "senza nome"}" (${seqKind(tr(), draft)})?`, { ok: "Togli" }))) return;
    parent.sequels = parent.sequels.filter((x) => x !== draft); draft = parent; parent = null; renderEdit();
  },
  async del() {
    if (!(await ask(`Eliminare "${draft.title}"?`, { ok: "Elimina" }))) return;
    const t = tr();
    t.items = t.items.filter((i) => i.id !== draft.id);
    t.deleted[draft.id] = Date.now();
    persist(); dlg.close(); render();
  },
  stats() { statType = ""; renderStats(); dlg.showModal(); },
  "stats-type"(b) { statType = b.dataset.v; renderStats(); },
  desc() { pref.desc = !pref.desc; savePref(); renderTracker(); },
  heads() { pref.heads = !pref.heads; savePref(); renderTracker(); },
  compact() { pref.compact = !pref.compact; savePref(); renderTracker(); },
  details() { pref.details = !pref.details; savePref(); renderTracker(); },
  "home-box"(b, e) { e.preventDefault(); const d = b.parentNode; d.open = !d.open; d.open ? openBox.add("home-sel") : openBox.delete("home-sel"); }, // aperto resta aperto ridisegnando
  "sec-edit"(b) { // nome e foto (link https) di una sezione; si torna alle Impostazioni (Progetti, 20/12/2026)
    const t = db.trackers.find((x) => x.id === b.dataset.id);
    if (!t) return;
    const o = (secCat = t.cats?.find((x) => x.id === b.dataset.cat) || null) || t; secIn = !!b.dataset.in; // una sezione o la scheda di una sua categoria; secIn = aperta da 🎨 dentro la sezione
    dlg.innerHTML = `<form class="sheet" method="dialog"><h2>${secCat ? "Scheda" : "Sezione"} «${esc(o.name)}»</h2>
      <label class="f"><span>Nome</span><input id="sec-name" value="${esc(o.name)}" autocomplete="off"></label>
      <label class="f"><span>Foto (link https di un'immagine)</span><input id="sec-img" type="url" value="${esc(o.img || "")}" placeholder="https://…" autocomplete="off"></label>
      <p class="sub">La foto sta sopra, al posto delle copertine, a lato o su tutta la scheda. Vuoto = nessuna foto.</p>
      <div class="sec-prev"></div><div id="sec-ph"></div>
      <h3>Scritte della scheda</h3><div id="sec-dt"></div>
      <h3>Immagini e colori dei riquadri</h3><div id="sec-cov"></div>
      <div class="actions"><button type="button" class="text" data-act="sec-back">Annulla</button><span class="grow"></span>
        <button type="button" class="filled" data-act="sec-save" data-id="${esc(t.id)}">Salva</button></div></form>`;
    secPh = { ...PH0, ...o.ph, t: secCat ? catView(t, o, catItems(t, o)) : t, src: t.id, img: httpsUrl(o.img), ar: o.ph?.ar || 0 }; secCov = { ...o.cov }; secDt = { ...o.dt }; secPrev(); secDts();
  },
  "sec-back"() { delete dlg.dataset.dirty; secIn ? renderTrackLook() : renderSettings(); },
  "cov-pick"(b) { covPick = { k: b.dataset.ck, src: secPh.src === "progetti" ? "loghi" : secPh.src, q: "" }; $("#pick").onclick = null; renderCovPick(); $("#pick").showModal(); },
  "cov-take"(b) { covSet(covUrl(b.dataset.u)); },
  "cov-more"() { covMore(60); },
  "cov-auto"() { covSet(""); },
  "cov-c0"() { delete secCov["c:" + covPick.k]; dlg.dataset.dirty = "1"; secPrev(); covCol(); },
  "cov-p0"() { delete secCov["p:" + covPick.k]; covShow(); covCol(); },
  "cov-close"() { $("#pick").close(); },
  async "cov-url"() {
    const u = httpsUrl($("#cov-url").value.trim().replace(/^http:\/\//, "https://")), im = new Image();
    if (!u) return ask("Il link dell'immagine deve cominciare con https://", { cancel: null });
    im.src = u;
    try { await im.decode(); } catch { return ask("L'immagine non si carica: controlla il link (o la connessione).", { cancel: null }); }
    if ($("#pick").open) covSet(u);
  },
  "sec-pos"(b) { secPh.side = b.dataset.v === "side"; secPh.full = b.dataset.v === "full"; dlg.dataset.dirty = "1"; secPrev(); secDts(); },
  "sec-dtc"(b) { delete secDt[b.dataset.k]; dlg.dataset.dirty = "1"; secPrev(); secDts(); },
  "sec-dt0"() { secDt = {}; dlg.dataset.dirty = "1"; secPrev(); secDts(); },
  "sec-ph0"() { Object.assign(secPh, PH0); dlg.dataset.dirty = "1"; secPrev(); },
  async "sec-save"(b) {
    const t = db.trackers.find((x) => x.id === b.dataset.id), name = $("#sec-name").value.trim(), raw = $("#sec-img").value.trim(), img = httpsUrl(raw.replace(/^http:\/\//, "https://"));
    if (!t) return;
    if (!name) return ask("Scrivi il nome.", { cancel: null });
    if (raw && !img) return ask("Il link della foto deve cominciare con https://", { cancel: null });
    const { z, x, y, h, pw, fh, tr, ar, side, full } = secPh;
    const o = t.cats?.find((x) => x.id === secCat?.id) || t;
    o.name = name; o.img = img; o.ph = img && ar && (side || full || Object.keys(PH0).some((k) => secPh[k] !== PH0[k])) ? { z, x, y, h, pw, fh, tr, ar, side: !!side, full: !!full } : null; o.cov = Object.keys(secCov).length ? secCov : null; o.dt = dtVal(secDt); t[o === t ? "metaU" : "catsU"] = Date.now(); persist(); render();
    if (secIn) { const h = $("header.bar h1"); if (h) h.textContent = t.name; renderTrackLook(); } else renderSettings();
    toast("Salvato ✓");
  },
  "home-tog"(b) {
    const t = db.trackers.find((x) => x.id === b.dataset.id);
    t.home = t.home === false; t.homeU = Date.now(); persist(); renderSettings(); render(); // la home dietro la finestra si aggiorna subito
  },
  look(b) {
    const k = b.dataset.k, v = b.dataset.v;
    setLook(b.dataset.scope, k, k === "scuro" ? v === "1" : v);
    persist(); applyLook(); b.dataset.scope ? renderTrackLook() : renderSettings();
  },
  "track-look"() { renderTrackLook(); dlg.showModal(); },
  "look-own"() { const t = tr(); t.look = { ...lookOf(), own: !t.look?.own, u: Date.now() }; persist(); applyLook(); renderTrackLook(); },
  tiers() { tdraft = structuredClone(tr().tiers); renderTiers(); dlg.showModal(); },
  "tier-up"(b) { const i = +b.dataset.i; [tdraft[i - 1], tdraft[i]] = [tdraft[i], tdraft[i - 1]]; renderTiers(); },
  "tier-down"(b) { const i = +b.dataset.i; [tdraft[i + 1], tdraft[i]] = [tdraft[i], tdraft[i + 1]]; renderTiers(); },
  "tier-del"(b) { tdraft.splice(b.dataset.i, 1); renderTiers(); },
  "tier-add"() { tdraft.push({ id: uid(), name: "NUOVA FASCIA", color: "#938f99", sort: "order" }); renderTiers(); },
  types() { const t = tr(), lt = libT(t); tdraft = t.types.map((x) => ({ ...x, lib: lt.includes(x.id) })); renderTypes(); dlg.showModal(); },
  "type-del"(b) { tdraft.splice(b.dataset.i, 1); renderTypes(); },
  "type-add"() { tdraft.push({ id: uid(), name: "", sub: false }); renderTypes(); },
  "types-save"() {
    const t = tr();
    t.types = tdraft.filter((x) => x.name.trim()).map((x) => ({ id: x.id, name: x.name.trim(), sub: !!x.sub, lib: !!x.lib }));
    t.typesU = Date.now(); persist(); dlg.close(); render();
  },
  sort(b) { pref.sort = b.dataset.v; savePref(); renderTracker(); },
  move() { pref.move = !pref.move; savePref(); renderTracker(); },
  "f-tier"(b) { const v = b.dataset.v; pref.tiers = pref.tiers.includes(v) ? pref.tiers.filter((x) => x !== v) : [...pref.tiers, v]; savePref(); renderTracker(); },
  "f-type"(b) { const v = b.dataset.v; pref.types = pref.types.includes(v) ? pref.types.filter((x) => x !== v) : [...pref.types, v]; savePref(); renderTracker(); },
  "f-clear"() { pref.tiers = []; pref.types = []; savePref(); renderTracker(); },
  "tiers-save"() { const t = tr(); t.tiers = tdraft; t.tiersU = Date.now(); persist(); dlg.close(); render(); },
  settings() { renderSettings(); dlg.showModal(); },
  "sync-info"() { renderSyncInfo(); dlg.showModal(); }, // il pulsante «Sincronizzato» ha la sua finestra (Progetti, 20/12/2026): prima apriva le Impostazioni
  "sync-now"() { sync(); },
  "sync-cfg"() { renderSettings(); },
  async news() {
    let text;
    try { const r = await fetch("VERSIONI.txt", { cache: "no-store" }); if (!r.ok) throw 0; text = (await r.text()).replace(/^\uFEFF/, ""); }
    catch { text = "Non riesco a leggere le novità (serve internet)."; }
    dlg.innerHTML = `<form class="sheet" method="dialog"><h2>Novità delle versioni</h2><pre class="news">${esc(text)}</pre>
      <div class="actions"><span class="grow"></span><button type="button" class="filled" data-act="close">Chiudi</button></div></form>`;
    dlg.showModal();
  },
  "cfg-save"() {
    const repo = $("#cfg-repo").value.trim().replace(/^https:\/\/github\.com\//, "").replace(/\/$/, ""), token = $("#cfg-token").value.trim();
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo) || !token) return ask("Scrivi il repo come utente/nome e incolla il token.", { cancel: null });
    cfg = { repo, token }; localStorage.setItem(KCFG, JSON.stringify(cfg));
    sync().then(() => { if (dlg.open) renderSettings(); });
    renderSettings();
  },
  async "cfg-off"() {
    if (!(await ask("Scollegare GitHub da questo dispositivo? I dati restano qui e nel repo.", { ok: "Scollega" }))) return;
    cfg = null; localStorage.removeItem(KCFG); setSync("off"); renderSettings();
  },
  export() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(db, null, 1)], { type: "application/json" }));
    a.download = `fulltrak-${new Date().toISOString().slice(0, 10)}.json`;
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  },
};
/* ---------- Estratto conto: voci del mese, stipendio, chiusura del mese, categorie, statistiche ----------
   Tracker type "conto": cats:[{id,name,color,goal,out}] + catsU + saveGoal (un blocco), items:[{id,what,amount,date,cat,amm?,u}],
   months:{"AAAA-MM":{inc,closed,u}}. Come nel foglio: totale = categorie non "out"; risparmiato = stipendio − totale;
   ammortati = per le voci con amm mesi, la parte che non è di questo mese; risparmio potenziale = risparmiato + ammortati. */
const MESI = ["Gennaio", "Febbraio", "Marzo", "Aprile", "Maggio", "Giugno", "Luglio", "Agosto", "Settembre", "Ottobre", "Novembre", "Dicembre"];
const euro = (n) => (+n || 0).toLocaleString("it-IT", { style: "currency", currency: "EUR" });
// "12,50" "1.234,5" "12.5" → numero con 2 decimali; vuoto o sbagliato → NaN
const money = (v) => { let s = String(v ?? "").replace(/[\s€]/g, ""); if (s.includes(",")) s = s.replace(/\./g, "").replace(",", "."); return s && Number.isFinite(+s) ? Math.round(s * 100) / 100 : NaN; };
const moneyIn = (n) => (n ? String(n).replace(".", ",") : "");
const ymd = (d = new Date()) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const nowMonth = () => ymd().slice(0, 7);
const mName = (k) => `${MESI[+k.slice(5) - 1]} ${k.slice(0, 4)}`;
const mAdd = (k, n) => ymd(new Date(+k.slice(0, 4), +k.slice(5) - 1 + n, 1)).slice(0, 7);
const catOf = (t, id) => t.cats.find((c) => c.id === id) || { id, name: "Senza categoria", color: "#888888" };
const catOptions = (t, sel) => t.cats.map((c) => `<option value="${esc(c.id)}" ${c.id === sel ? "selected" : ""}>${esc(c.name)}</option>`).join("");
function monthCalc(t, k) {
  const its = t.items.filter((i) => i.date.startsWith(k)), by = {};
  for (const i of its) by[i.cat] = (by[i.cat] || 0) + i.amount; // entrate in positivo: nel totale contano col meno
  const spent = sum(its.map((i) => ({ in: -i.amount, out: 0 })[catOf(t, i.cat).kind] ?? i.amount)), inc = +t.months[k]?.inc || 0;
  const amm = sum(its.filter((i) => i.amm > 1).map((i) => i.amount - i.amount / i.amm));
  return { its, by, spent, inc, saved: inc - spent, amm, pot: inc - spent + amm };
}
// Mese da cui partire: il più vecchio non chiuso prima di questo (a inizio mese si completa quello prima), se no questo.
const contoStart = (t) => [...new Set(t.items.map((i) => i.date.slice(0, 7)))].filter((k) => k < nowMonth() && !t.months[k]?.closed).sort()[0] || nowMonth();
// Immagine di ogni categoria (le nuove: la prima lettera del nome).
const CAT_ICONS = { spesa: "🛒", affitto: "🏠", utenze: "💡", luce: "💡", gas: "🔥", acqua: "💧", casa: "🏢", salute: "🩺", sport: "⚽", burocrazia: "🧾", cibo: "🍕", abbigl: "👕", fumetti: "📚", abbon: "📺", trasporti: "🚌", ignoto: "❔",
  altro: "📦", regali: "🎁", vacanze: "🏖️", rimb: "↩️", vendite: "🏷️", vincite: "🍀" };
const catIcon = (x) => CAT_ICONS[x.id] || esc([...(x.name.trim() || "?")][0].toUpperCase());
// Scheda della home: le categorie dove spendi di più (questo mese, poi tutto lo storico), come le copertine di Anime & Manga.
function contoCard(t) {
  const k = nowMonth(), open = contoStart(t), now = monthCalc(t, k).by, all = {};
  for (const i of t.items) all[i.cat] = (all[i.cat] || 0) + i.amount;
  const top = t.cats.filter((x) => !x.kind).sort((a, b) => (now[b.id] || 0) - (now[a.id] || 0) || (all[b.id] || 0) - (all[a.id] || 0)).slice(0, 6);
  return `<span class="card-covers">${top.map((x) => `<span class="cat-tile" data-ck="${esc(x.id)}" style="--c:${col(x.color)}" title="${esc(x.name)}"><span>${catIcon(x)}</span></span>`).join("")}</span>
    ${cardTxt(t)}`;
}

let payDate = "", payCat = "";
// Filtri delle voci (valgono nel mese e in "Tutti i mesi"; restano mentre cambi mese): categorie, date dal/al, importo da/a, ordine.
const FLT0 = { cats: [], from: "", to: "", min: "", max: "", sort: "dd", open: false };
let flt = structuredClone(FLT0), catsOpen = false; // riquadro delle categorie: chiuso finché non lo apri
app.addEventListener("toggle", (e) => { if (e.target.classList?.contains("cats-box")) catsOpen = e.target.open; }, true);
const C_SORTS = { dd: "Data: più recenti", da: "Data: più vecchie", ad: "Importo: più alti", aa: "Importo: più bassi", az: "Nome A→Z" };
const C_SORT_FN = { dd: (a, b) => b.date.localeCompare(a.date) || b.u - a.u, da: (a, b) => a.date.localeCompare(b.date) || a.u - b.u,
  ad: (a, b) => b.amount - a.amount, aa: (a, b) => a.amount - b.amount, az: (a, b) => a.what.localeCompare(b.what, "it") };
const fltCount = () => flt.cats.length + ["from", "to", "min", "max"].filter((k) => flt[k]).length;
function renderConto() {
  const t = tr();
  if (!$("#conto")) {
    app.innerHTML = `<header class="bar"><button class="pill" data-act="home" aria-label="Torna a FullTrak">←<span class="pill-t"> FullTrak</span></button>
        <h1>${esc(t.name)}</h1><span id="sync">${syncHtml()}</span></header>
      <main class="wrap"><div id="pay-top"></div><div class="tools">
        <input class="search" id="cq" type="search" placeholder="Cerca…" aria-label="Cerca" value="${esc(q)}">
        <button class="tonal" data-act="c-stats">Statistiche</button><button class="tonal" data-act="cats">Categorie</button>
        <button class="tonal" data-act="track-look" title="Aspetto di questo tracciamento">🎨</button>
      </div><div id="conto"></div></main>`;
  }
  $("#sync").innerHTML = syncHtml();
  const k = view.month, all = k === "all", m = all ? {} : t.months[k] || {}, c = all ? null : monthCalc(t, k), ql = q.trim().toLowerCase();
  const min = money(flt.min), max = money(flt.max);
  // tutti i filtri tranne le categorie (le barre mostrano tutte le categorie con questi filtri)
  const base = (all ? t.items : c.its).filter((i) => (!ql || `${i.what} ${catOf(t, i.cat).name}`.toLowerCase().includes(ql))
    && (!flt.from || i.date >= flt.from) && (!flt.to || i.date <= flt.to) && !(i.amount < min) && !(i.amount > max));
  const shown = base.filter((i) => !flt.cats.length || flt.cats.includes(i.cat)).sort(C_SORT_FN[flt.sort] || C_SORT_FN.dd);
  const by = {};
  for (const i of base) by[i.cat] = (by[i.cat] || 0) + i.amount;
  const kind = (i) => catOf(t, i.cat).kind;
  const out = sum(shown.filter((i) => !kind(i)).map((i) => i.amount)), inn = sum(shown.filter((i) => kind(i) === "in").map((i) => i.amount));
  const row = (i) => {
    const x = catOf(t, i.cat);
    return `<li><button class="pay" data-act="pay-edit" data-id="${esc(i.id)}" style="--c:${col(x.color)}">
      <span class="pay-d">${esc(showDate(i.date).slice(0, all ? 10 : 5))}</span>
      <span class="pay-w"><b>${esc(i.what)}</b><small><span class="dot"></span>${esc(x.name)}${i.amm > 1 ? ` · ammortato in ${i.amm} mesi` : ""}</small></span>
      <span class="pay-a ${x.kind === "in" ? "plus" : ""}">${x.kind === "in" ? "+" : ""}${euro(i.amount)}</span></button></li>`;
  };
  if (!payDate || (!all && !payDate.startsWith(k))) payDate = all || k === nowMonth() ? ymd() : `${k}-01`;
  const older = contoStart(t);
  const cats = [...t.cats, ...Object.keys(by).filter((id) => !t.cats.some((x) => x.id === id)).map((id) => catOf(t, id))]
    .filter((x) => by[x.id] || (!all && x.goal) || flt.cats.includes(x.id));
  const top = Math.max(1, ...cats.map((x) => Math.max(by[x.id] || 0, all ? 0 : x.goal || 0)));
  const whats = [...new Map(t.items.map((i) => [i.what.toLowerCase(), i.what])).values()].slice(-500);
  const n = fltCount(), spentAll = sum(t.items.map((i) => ({ in: -i.amount, out: 0 })[kind(i)] ?? i.amount)), incAll = sum(Object.values(t.months).map((x) => +x.inc || 0));
  const LIMIT = 1000; // shortcut: oltre 1000 voci la lista mostra solo le prime (con i filtri si trovano le altre); se lo storico cresce molto, aggiungere "Mostra altre"
  $("#pay-top").innerHTML = `
    <form id="pay-add" class="pay-add">
      <label class="f what"><span>Cosa</span><input id="pa-what" data-list="whats" autocomplete="off" placeholder="es. spesa"></label>
      <label class="f"><span>Importo €</span><input id="pa-amount" inputmode="decimal" autocomplete="off" placeholder="0,00"></label>
      <label class="f"><span>Data</span><input id="pa-date" type="date" value="${esc(payDate)}"></label>
      <label class="f cat"><span>Categoria</span><select id="pa-cat">${catOptions(t, payCat)}</select></label>
      <button class="filled">+ Aggiungi</button>
      <datalist id="whats">${whats.map((w) => `<option value="${esc(w)}">`).join("")}</datalist></form>`; // per prima cosa nella pagina: aggiungere una spesa
  $("#conto").innerHTML = `<div class="tools"><div class="seg" role="group" aria-label="Vista">
        <button class="${all ? "" : "on"}" aria-pressed="${!all}" data-act="m-go" data-v="${all ? contoStart(t) : k}">Un mese</button>
        <button class="${all ? "on" : ""}" aria-pressed="${all}" data-act="m-go" data-v="all">Tutti i mesi</button></div>
      <button class="fchip ${flt.open || n ? "on" : ""}" aria-expanded="${flt.open}" data-act="f-open">Filtri${n ? ` (${n})` : ""}</button></div>
    ${flt.open ? `<div class="filters-box">
      <label class="f"><span>Dal</span><input type="date" data-f="from" value="${esc(flt.from)}"></label>
      <label class="f"><span>Al</span><input type="date" data-f="to" value="${esc(flt.to)}"></label>
      <label class="f"><span>Importo da €</span><input data-f="min" inputmode="decimal" value="${esc(flt.min)}" autocomplete="off"></label>
      <label class="f"><span>Importo fino a €</span><input data-f="max" inputmode="decimal" value="${esc(flt.max)}" autocomplete="off"></label>
      <label class="f"><span>Ordina</span><select data-f="sort">${Object.entries(C_SORTS).map(([v, s]) => `<option value="${v}" ${flt.sort === v ? "selected" : ""}>${s}</option>`).join("")}</select></label>
      <div class="fchips f-cats">${t.cats.map((x) => `<button type="button" class="fchip ${flt.cats.includes(x.id) ? "on" : ""}" aria-pressed="${flt.cats.includes(x.id)}"
        data-act="c-filter" data-v="${esc(x.id)}" style="--c:${col(x.color)}"><span class="dot"></span>${esc(x.name)}</button>`).join("")}</div>
      <div class="actions"><span class="grow"></span>${n || flt.sort !== "dd" ? `<button type="button" class="text small" data-act="f-clear">Togli i filtri</button>` : ""}</div></div>` : ""}
    ${all ? `<div class="month-nav"><h2><button class="month-pick" data-act="months" aria-label="Scegli il mese">Tutti i mesi ▾</button></h2></div>
      <div class="kpis"><div class="kpi"><b>${euro(spentAll)}</b><span>spese in tutto</span></div><div class="kpi"><b>${euro(incAll)}</b><span>stipendi / entrate</span></div>
        <div class="kpi ${incAll - spentAll < 0 ? "neg" : ""}"><b>${euro(incAll - spentAll)}</b><span>risparmiato</span></div></div>`
    : `<div class="month-nav">
      <button class="icon-btn" data-act="m-go" data-v="${mAdd(k, -1)}" aria-label="Mese prima">‹</button>
      <h2><button class="month-pick" data-act="months" aria-label="Scegli il mese">${esc(mName(k))} ▾</button>${m.closed ? ` <span class="chip">✓ chiuso</span>` : ""}</h2>
      <button class="icon-btn" data-act="m-go" data-v="${mAdd(k, 1)}" aria-label="Mese dopo">›</button></div>
    ${older < k ? `<p class="notice">${esc(mName(older))} non è ancora chiuso. <button class="text small" data-act="m-go" data-v="${older}">Vai a ${esc(mName(older))}</button></p>` : ""}
    ${k !== nowMonth() && older >= k ? `<p class="notice">Stai guardando ${esc(mName(k))}. <button class="text small" data-act="m-go" data-v="${nowMonth()}">Torna a ${esc(mName(nowMonth()))}</button></p>` : ""}
    <div class="kpis">
      <div class="kpi"><b>${euro(c.spent)}</b><span>spese del mese</span></div>
      <label class="kpi"><input id="m-inc" class="kpi-in" inputmode="decimal" autocomplete="off" value="${esc(moneyIn(m.inc))}" placeholder="0,00 €"><span>stipendio / entrate ✎</span></label>
      <div class="kpi ${c.saved < 0 ? "neg" : ""}"><b>${euro(c.saved)}</b><span>risparmiato${t.saveGoal ? ` (obiettivo ${euro(t.saveGoal)})` : ""}</span></div>
      ${c.amm ? `<div class="kpi"><b>${euro(c.pot)}</b><span>risparmio potenziale (+${euro(c.amm)} ammortati)</span></div>` : ""}
    </div>`}
    <details class="cats-box" ${catsOpen ? "open" : ""}><summary>Categorie (${cats.length})${flt.cats.length ? ` · ${flt.cats.map((id) => esc(catOf(t, id).name)).join(", ")}` : ""}</summary>
    <div class="cats">${cats.map((x) => {
      const v = by[x.id] || 0, goal = all ? 0 : x.goal, on = flt.cats.includes(x.id);
      return `<button class="catbar ${on ? "on" : ""} ${goal && v > goal ? "over" : ""}" data-act="c-filter" data-v="${esc(x.id)}" aria-pressed="${on}" style="--c:${col(x.color)}">
        <span><span class="dot"></span>${esc(x.name)}${x.kind ? ` <small>(${CAT_KINDS[x.kind]?.toLowerCase()})</small>` : ""}</span>
        <span class="cb-v">${euro(v)}${goal ? `<small> / ${euro(goal)}</small>` : ""}</span>
        <span class="cb-bar"><i style="width:${(Math.max(0, v) / top) * 100}%"></i>${goal ? `<s style="left:${(goal / top) * 100}%"></s>` : ""}</span></button>`;
    }).join("")}</div></details>
    <h3 class="pays-h">${shown.length} voci · ${euro(out)} spese${inn ? ` · +${euro(inn)} entrate` : ""}
      ${n ? `<button class="text small" data-act="f-clear">Togli i filtri</button>` : ""}
      ${ql && !all ? `<button class="text small" data-act="m-go" data-v="all">Cerca in tutti i mesi</button>` : ""}</h3>
    <ol class="pays ${all ? "years" : ""}">${shown.slice(0, LIMIT).map(row).join("") || `<li class="sub">Nessuna voce${n || ql ? " con questi filtri" : all ? "" : ` in ${esc(mName(k))}`}.</li>`}</ol>
    ${shown.length > LIMIT ? `<p class="sub">Mostrate le prime ${LIMIT}: usa i filtri per trovare le altre.</p>` : ""}
    ${all ? "" : `<div class="actions month-end">${m.closed ? `<span class="sub">Mese chiuso: puoi comunque modificare le voci.</span><span class="grow"></span><button class="tonal" data-act="m-open">Riapri il mese</button>`
      : `<span class="sub">Quando hai inserito tutto (e lo stipendio) chiudi il mese.</span><span class="grow"></span><button class="filled" data-act="m-close">✓ Chiudi ${esc(mName(k))}</button>`}</div>`}`;
}
app.addEventListener("submit", (e) => {
  if (e.target.id !== "pay-add") return;
  e.preventDefault();
  const t = tr(), what = $("#pa-what").value.trim().toLowerCase(), amount = money($("#pa-amount").value), date = $("#pa-date").value, cat = $("#pa-cat").value;
  if (!what || Number.isNaN(amount) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return ask("Scrivi cosa, l'importo (es. 12,50) e la data.", { cancel: null });
  t.items.push({ id: uid(), what, amount, date, cat, u: Date.now() });
  payDate = date; payCat = cat;
  persist(); render();
  toast(view.month === "all" || date.startsWith(view.month) ? "Aggiunto ✓" : `Aggiunto in ${mName(date.slice(0, 7))} ✓`);
  if (matchMedia("(pointer: fine)").matches) $("#pa-what").focus(); // sul PC si scrive subito la prossima; sul telefono niente tastiera da sola
});
app.addEventListener("input", (e) => {
  if (e.target.id === "cq") { q = e.target.value; renderConto(); }
  if (e.target.id === "pa-what") { // nome già usato → la sua ultima categoria
    const v = e.target.value.trim().toLowerCase(), hit = v && tr().items.findLast((i) => i.what.toLowerCase() === v);
    if (hit && tr().cats.some((c) => c.id === hit.cat)) $("#pa-cat").value = hit.cat;
  }
});
app.addEventListener("change", (e) => {
  const f = e.target.dataset.f;
  if (f) { flt[f] = e.target.value; return renderConto(); }
  if (e.target.id !== "m-inc") return;
  const t = tr(), v = e.target.value.trim() ? money(e.target.value) : 0;
  if (Number.isNaN(v)) return ask("Scrivi lo stipendio come numero, es. 1815 o 1815,50.", { cancel: null });
  t.months[view.month] = { ...t.months[view.month], inc: v, u: Date.now() };
  persist(); render();
});

let pdraft = null;
function renderPay() {
  const p = pdraft;
  dlg.innerHTML = `<form class="sheet" method="dialog"><h2>Voce</h2>
    <label class="f"><span>Cosa</span><input data-p="what" value="${esc(p.what)}" autocomplete="off"></label>
    <div class="grid2"><label class="f"><span>Importo €</span><input data-p="amount" inputmode="decimal" value="${esc(moneyIn(p.amount))}" autocomplete="off"></label>
      <label class="f"><span>Data</span><input type="date" data-p="date" value="${esc(p.date)}"></label></div>
    <div class="grid2"><label class="f"><span>Categoria</span><select data-p="cat">${catOptions(tr(), p.cat)}</select></label>
      <label class="f"><span>Ammortamento (mesi)</span><input data-p="amm" inputmode="numeric" value="${esc(p.amm || "")}" placeholder="no" autocomplete="off"></label></div>
    <p>Ammortamento: una spesa che vale per più mesi (es. abbonamento del bus di 3 mesi, scrivi 3). Nel "risparmio potenziale" del mese conta solo la sua parte di un mese.</p>
    <div class="actions"><button type="button" class="text danger" data-act="pay-del">Elimina</button><span class="grow"></span>
      <button type="button" class="text" data-act="close">Annulla</button><button type="button" class="filled" data-act="pay-save">Salva</button></div></form>`;
}
dlg.addEventListener("input", (e) => { const k = e.target.dataset.p; if (k && pdraft) pdraft[k] = e.target.value; });
dlg.addEventListener("change", (e) => { // periodo personalizzato delle statistiche
  const k = e.target.dataset.sf;
  if (!k || !/^\d{4}-\d{2}$/.test(e.target.value)) return;
  if (k === "from") statFrom = e.target.value; else statTo = e.target.value;
  renderContoStats();
});

const catsRender = () => (tr().type === "conto" ? renderCats : renderTodoCats)(); // finestra "Categorie" del conto o delle cose da fare
function renderCats() {
  const t = tr(), n = (id) => t.items.filter((i) => i.cat === id).length;
  dlg.innerHTML = `<form class="sheet" method="dialog"><h2>Categorie</h2>
    <p>Colore, nome e obiettivo al mese (vuoto = nessuno). Tipo: <b>Entrata</b> = soldi che arrivano (vendite, rimborsi): si tolgono dalle spese; <b>Fuori dal totale</b> = non conta (es. pagamenti che poi ti rimborsano).
      Per <b>unire</b> due categorie scegli in "Unisci in…" dove spostare le voci: salvando, questa sparisce. Una categoria vuota si toglie con ×.</p>
    ${tdraft.map((x, i) => `<div class="tier-edit cat-edit"><input type="color" value="${col(x.color)}" data-t="${i}.color" aria-label="Colore">
        <input class="num" type="text" value="${esc(x.name)}" data-t="${i}.name" aria-label="Nome" placeholder="es. Palestra">
        <input class="num goal" inputmode="decimal" value="${esc(moneyIn(x.goal))}" data-t="${i}.goal" placeholder="Obiettivo €/mese" title="Obiettivo al mese (€)" aria-label="Obiettivo al mese">
        <select class="num kind" data-t="${i}.kind" aria-label="Tipo">${Object.entries(CAT_KINDS).map(([v, s]) => `<option value="${v}" ${(x.kind || "") === v ? "selected" : ""}>${s}</option>`).join("")}</select>
        <select class="num into" data-t="${i}.into" aria-label="Unisci in"><option value="">Unisci in…</option>${tdraft.filter((y) => y !== x).map((y) =>
          `<option value="${esc(y.id)}" ${x.into === y.id ? "selected" : ""}>${esc(y.name || "senza nome")}</option>`).join("")}</select>
        <span class="sub">${n(x.id)} voci</span>
        <button type="button" class="x" data-act="cat-move" data-i="${i}" data-d="-1" aria-label="Su" ${i ? "" : "disabled"}>↑</button>
        <button type="button" class="x" data-act="cat-move" data-i="${i}" data-d="1" aria-label="Giù" ${i < tdraft.length - 1 ? "" : "disabled"}>↓</button>
        <button type="button" class="x" data-act="cat-del" data-i="${i}" aria-label="Togli" ${n(x.id) ? `disabled title="Ha delle voci: uniscila a un'altra"` : ""}>×</button></div>`).join("")}
    <div><button type="button" class="tonal small" data-act="cat-add">+ Nuova categoria</button></div>
    <label class="f"><span>Obiettivo di risparmio al mese (€)</span><input id="save-goal" inputmode="decimal" value="${esc(moneyIn(t.saveGoal))}" autocomplete="off"></label>
    <div class="actions"><span class="grow"></span><button type="button" class="text" data-act="close">Annulla</button>
      <button type="button" class="filled" data-act="cats-save">Salva</button></div></form>`;
}

// Tutti i mesi, per anno: quelli con voci o stipendio (e questo) si possono aprire.
function renderMonths() {
  const t = tr(), has = new Set([...t.items.map((i) => i.date.slice(0, 7)), ...Object.keys(t.months).filter((k) => t.months[k].inc), nowMonth()]);
  const years = [...new Set([...has].map((k) => k.slice(0, 4)))].sort().reverse();
  dlg.innerHTML = `<form class="sheet" method="dialog"><h2>Scegli il mese</h2>
    <div><button type="button" class="fchip ${view.month === "all" ? "on" : ""}" data-act="m-go" data-v="all">Tutti i mesi</button></div>
    ${years.map((y) => `<h3>${y}</h3><div class="month-grid">${MESI.map((n, i) => {
      const k = `${y}-${pad2(i + 1)}`, closed = t.months[k]?.closed;
      return `<button type="button" class="fchip ${k === view.month ? "on" : ""}" data-act="m-go" data-v="${k}" ${has.has(k) ? "" : "disabled"}>
        ${n}${closed ? " ✓" : has.has(k) && k < nowMonth() ? " •" : ""}</button>`;
    }).join("")}</div>`).join("")}
    <p>✓ = mese chiuso · • = da chiudere</p>
    <div class="actions"><span class="grow"></span><button type="button" class="text" data-act="close">Chiudi</button></div></form>`;
}

// Periodo delle statistiche: "all" = tutto lo storico, "AAAA" = un anno, "per" = dal mese statFrom al mese statTo.
let statSel = "", statFrom = "", statTo = "";
const monthRange = (a, b) => { const r = []; for (let k = a; k <= b && r.length < 1200; k = mAdd(k, 1)) r.push(k); return r; };
function renderContoStats() {
  const t = tr(), cur = view.month === "all" ? nowMonth() : view.month;
  const data = [...new Set([...t.items.map((i) => i.date.slice(0, 7)), ...Object.keys(t.months).filter((k) => t.months[k].inc)])].sort();
  const first = data[0] || nowMonth(), last = [data.at(-1) || "", nowMonth()].sort().pop();
  const sel = statSel || cur.slice(0, 4);
  statFrom ||= mAdd(nowMonth(), -5); statTo ||= nowMonth();
  const [pa, pb] = [statFrom, statTo].sort();
  const years = [...new Set([...data.map((k) => k.slice(0, 4)), cur.slice(0, 4)])].sort();
  const keys = sel === "all" ? monthRange(first, last) : sel === "per" ? monthRange(pa, pb) : monthRange(`${sel}-01`, `${sel}-12`);
  const what = sel === "all" ? "in tutto" : sel === "per" ? `da ${mName(pa)} a ${mName(pb)}` : `nel ${sel}`;
  const cols = keys.map((k) => ({ k, c: monthCalc(t, k) })).filter(({ c }) => c.its.length || c.inc);
  const many = new Set(cols.map(({ k }) => k.slice(0, 4))).size > 1; // più anni: il mese si scrive con l'anno (Gen 26)
  const y = what;
  const avg = (v) => { v = v.filter((x) => Math.abs(x) > 0.004); return v.length ? sum(v) / v.length : 0; }; // come MEDIA.SE del foglio: i mesi a zero non contano
  const cell = (v) => `<td class="n">${Math.abs(v) > 0.004 ? euro(v) : ""}</td>`;
  const line = (name, vals, extra = "", cls = "") => `<tr class="${cls}"><td>${name}</td>${vals.map(cell).join("")}${cell(avg(vals))}<td class="n">${extra}</td></tr>`;
  const ids = [...t.cats.map((x) => x.id), ...new Set(cols.flatMap(({ c }) => Object.keys(c.by)).filter((id) => !t.cats.some((x) => x.id === id)))];
  const year = Object.fromEntries(ids.map((id) => [id, sum(cols.map(({ c }) => c.by[id] || 0))]));
  const share = ids.map((id) => catOf(t, id)).filter((x) => !x.kind && year[x.id] > 0).sort((a, b) => year[b.id] - year[a.id]);
  const spent = sum(cols.map(({ c }) => c.spent)), top = Math.max(1, ...share.map((x) => year[x.id]));
  const kpi = (v, s) => `<div class="kpi"><b>${v}</b><span>${s}</span></div>`;
  dlg.innerHTML = `<form class="sheet" method="dialog"><h2>Statistiche</h2>
    <div class="fchips" role="group" aria-label="Periodo">${[["all", "Tutto"], ...years.map((v) => [v, v]), ["per", "Periodo…"]].map(([v, n]) =>
      `<button type="button" class="fchip ${v === sel ? "on" : ""}" aria-pressed="${v === sel}" data-act="cs-year" data-v="${v}">${n}</button>`).join("")}</div>
    ${sel === "per" ? `<div class="grid2"><label class="f"><span>Dal mese</span><input type="month" data-sf="from" value="${esc(statFrom)}" min="${first}" max="${last}"></label>
      <label class="f"><span>Al mese</span><input type="month" data-sf="to" value="${esc(statTo)}" min="${first}" max="${last}"></label></div>` : ""}
    ${cols.length ? `<div class="kpis">${kpi(euro(spent), `spese ${esc(y)}`)}${kpi(euro(sum(cols.map(({ c }) => c.inc))), "stipendio / entrate")}
      ${kpi(euro(sum(cols.map(({ c }) => c.saved))), "risparmiato")}${kpi(euro(avg(cols.map(({ c }) => c.spent))), "spese medie al mese")}</div>
    <h3>Dove vanno i soldi</h3>
    <div class="cats share">${share.map((x) => `<div class="catbar" style="--c:${col(x.color)}"><span><span class="dot"></span>${esc(x.name)}</span>
      <span class="cb-v">${euro(year[x.id])}<small> · ${Math.round((year[x.id] / spent) * 100)}%</small></span>
      <span class="cb-bar"><i style="width:${(year[x.id] / top) * 100}%"></i></span></div>`).join("")}</div>
    <h3>Mese per mese</h3><p>Tocca un mese per aprirlo.</p>
    <div class="tscroll"><table><thead><tr><th>Categoria</th>${cols.map(({ k }) => `<th class="n"><button type="button" class="text small" data-act="m-go" data-v="${k}">${MESI[+k.slice(5) - 1].slice(0, 3)}${many ? " " + k.slice(2, 4) : ""}${t.months[k]?.closed ? " ✓" : ""}</button></th>`).join("")}
      <th class="n">Media</th><th class="n">Obiettivo</th></tr></thead><tbody>
      ${ids.map((id) => catOf(t, id)).map((x) => line(`<span class="dot" style="background:${col(x.color)}"></span>${esc(x.name)}`, cols.map(({ c }) => c.by[x.id] || 0), x.goal ? euro(x.goal) : "")).join("")}
      ${line("Totale spese", cols.map(({ c }) => c.spent), "", "sum first")}${line("Stipendio / entrate", cols.map(({ c }) => c.inc), "", "sum")}
      ${line("Risparmiato", cols.map(({ c }) => c.saved), t.saveGoal ? euro(t.saveGoal) : "", "sum")}
      ${line("Ammortati", cols.map(({ c }) => c.amm))}${line("Risparmio potenziale", cols.map(({ c }) => c.pot), "", "sum")}</tbody></table></div>`
      : `<p>Nessuna voce ${esc(y)}.</p>`}
    <div class="actions"><span class="grow"></span><button type="button" class="filled" data-act="close">Chiudi</button></div></form>`;
}

Object.assign(act, {
  "m-go"(b) {
    view.month = b.dataset.v;
    if (dlg.open) dlg.close();
    renderConto(); scrollTo(0, 0);
  },
  "c-filter"(b) { const v = b.dataset.v; flt.cats = flt.cats.includes(v) ? flt.cats.filter((x) => x !== v) : [...flt.cats, v]; renderConto(); },
  "f-open"() { flt.open = !flt.open; renderConto(); },
  "f-clear"() { flt = { ...structuredClone(FLT0), open: flt.open }; renderConto(); },
  async "m-close"() {
    const t = tr(), k = view.month;
    if (!t.months[k]?.inc && !(await ask(`Non hai scritto lo stipendio di ${mName(k)}. Chiudere lo stesso?`, { ok: "Chiudi il mese" }))) return;
    t.months[k] = { ...t.months[k], closed: true, u: Date.now() };
    const next = contoStart(t);
    view.month = next !== k ? next : mAdd(k, 1);
    persist(); render(); scrollTo(0, 0);
    toast(`${mName(k)} chiuso ✓`);
  },
  "m-open"() { const t = tr(); t.months[view.month] = { ...t.months[view.month], closed: false, u: Date.now() }; persist(); render(); },
  "pay-edit"(b) { pdraft = structuredClone(tr().items.find((i) => i.id === b.dataset.id)); renderPay(); dlg.showModal(); },
  "pay-save"() {
    const t = tr(), p = pdraft, amount = money(p.amount), amm = Math.round(+String(p.amm || 0).replace(",", ".") || 0);
    if (!p.what.trim() || Number.isNaN(amount) || !/^\d{4}-\d{2}-\d{2}$/.test(p.date)) return ask("Scrivi cosa, l'importo (es. 12,50) e la data.", { cancel: null });
    const it = { id: p.id, what: p.what.trim().toLowerCase(), amount, date: p.date, cat: p.cat, u: Date.now() };
    if (amm > 1) it.amm = amm;
    t.items = t.items.filter((i) => i.id !== p.id).concat(it);
    persist(); dlg.close(); render(); toast("Salvato ✓");
  },
  async "pay-del"() {
    if (!(await ask(`Eliminare "${pdraft.what}" (${euro(money(pdraft.amount))})?`, { ok: "Elimina" }))) return;
    const t = tr();
    t.items = t.items.filter((i) => i.id !== pdraft.id); t.deleted[pdraft.id] = Date.now();
    persist(); dlg.close(); render();
  },
  cats() { tdraft = structuredClone(tr().cats); renderCats(); dlg.showModal(); },
  "cat-add"() { tdraft.push({ id: uid(), name: "", color: CONTO_CATS[tdraft.length % CONTO_CATS.length][2], ...(tr().type === "conto" ? { goal: 0, kind: "" } : {}) }); catsRender(); },
  "cat-move"(b) { const i = +b.dataset.i, j = i + +b.dataset.d; [tdraft[i], tdraft[j]] = [tdraft[j], tdraft[i]]; catsRender(); },
  async "cat-del"(b) {
    const x = tdraft[b.dataset.i], n = tr().type === "conto" ? 0 : tr().items.filter((i) => i.cat === x.id).length;
    if (n && !(await ask(`Togliere "${x.name || "senza nome"}"? ${tr().type === "quiz" ? (n === 1 ? "Il quiz che ha passa" : `I ${n} quiz che ha passano`) : tr().type === "libri" ? (n === 1 ? "L'elemento che ha passa" : `Gli ${n} elementi che ha passano`) : n === 1 ? `${tr().type === "cibo" ? "Il cibo" : tr().names ? "Il nome" : "La cosa da fare"} che ha passa` : `${tr().names ? "I" : "Le"} ${n} ${tr().type === "cibo" ? "voci" : tr().names ? "nomi" : "cose da fare"} che ha passano`} a "${tr().type === "conto" ? "Senza categoria" : tdw(tr()).none}" quando salvi.`, { ok: "Togli" }))) return;
    tdraft.splice(b.dataset.i, 1); catsRender();
  },
  "cats-save"() {
    const t = tr(), now = Date.now(), keep = tdraft.filter((x) => !x.into);
    const final = (id) => { for (let n = 0; n < 99; n++) { const x = tdraft.find((y) => y.id === id); if (!x?.into) return id; id = x.into; } return id; };
    if (tdraft.some((x) => x.into && !keep.some((y) => y.id === final(x.id)))) return ask("Due categorie si uniscono l'una nell'altra: scegline una che resta.", { cancel: null });
    if (keep.some((x) => !x.name.trim())) return ask("Dai un nome a ogni categoria.", { cancel: null });
    for (const i of t.items) { const f = final(i.cat); if (f !== i.cat) { i.cat = f; i.u = now; } }
    t.cats = keep.map((x) => ({ id: x.id, name: x.name.trim(), color: col(x.color), goal: money(x.goal) || 0, kind: CAT_KINDS[x.kind] ? x.kind : "" }));
    t.saveGoal = money($("#save-goal").value) || 0; t.catsU = now;
    persist(); dlg.close(); render();
  },
  "c-stats"() { statSel = view.month === "all" ? "all" : ""; renderContoStats(); dlg.className = "wide"; dlg.showModal(); },
  "cs-year"(b) { statSel = b.dataset.v; renderContoStats(); },
  months() { renderMonths(); dlg.showModal(); },
});

document.addEventListener("click", (e) => {
  const a = e.target.closest('a[target="_blank"]');
  if (a && malHere()) { e.preventDefault(); return openWeb(a.href); }
  const b = e.target.closest("[data-act]");
  if (b && act[b.dataset.act]) { e.preventDefault(); act[b.dataset.act](b, e); }
});
document.addEventListener("auxclick", (e) => { const a = e.target.closest('a[target="_blank"]'); if (a && malHere() && e.button === 1) { e.preventDefault(); openWeb(a.href); } });
// Tasto destro: sui collegamenti un menù nello stile dell'app; nel programma del PC niente menù di Edge (tranne nei campi e sul testo scelto).
/* Suggerimenti dei campi di testo (data-list="id di un <datalist>"): il menù del browser non si può colorare,
   quindi lo disegna l'app nel suo stile. Frecce ↑↓, Invio per scegliere, Esc per chiudere. Un list="…" diventa data-list da solo. */
const sug = Object.assign(document.createElement("div"), { className: "suggest", popover: "manual", role: "listbox" });
let sugIn = null, sugAt = -1, sugPicking = false;
const sugOpen = () => sug.matches(":popover-open");
function sugHide() { if (sugOpen()) sug.hidePopover(); sugIn = null; sugAt = -1; }
function sugShow(inp) {
  const v = inp.value.trim().toLowerCase(), dl = document.getElementById(inp.dataset.list);
  const opts = dl ? [...new Set([...dl.options].map((o) => o.value))].filter((o) => o && o.toLowerCase() !== v && (!v || o.toLowerCase().includes(v))).slice(0, 8) : [];
  if (!opts.length) return sugHide();
  sugIn = inp; sugAt = -1;
  sug.innerHTML = opts.map((o, i) => `<button type="button" role="option" tabindex="-1" data-i="${i}">${esc(o)}</button>`).join("");
  const host = inp.closest("dialog[open]") ?? document.body; // dentro la finestra aperta, se no non si può toccare
  if (sug.parentElement !== host) { if (sugOpen()) sug.hidePopover(); host.append(sug); }
  if (!sugOpen()) sug.showPopover();
  const z = Z(), r = inp.getBoundingClientRect(), sh = sug.offsetHeight * z, below = innerHeight - r.bottom >= sh + 8 || r.top < sh + 8;
  sug.style.minWidth = r.width + "px";
  sug.style.left = Math.max(8, Math.min(r.left, innerWidth - sug.offsetWidth * z - 8)) / z + "px";
  sug.style.top = (below ? r.bottom + 4 : r.top - sh - 4) / z + "px";
}
function sugPick(i) {
  const b = sug.children[i], inp = sugIn;
  if (!b || !inp) return;
  inp.value = b.textContent; sugHide();
  sugPicking = true; // l'evento "input" del valore scelto non riapre i suggerimenti
  inp.dispatchEvent(new Event("input", { bubbles: true })); inp.dispatchEvent(new Event("change", { bubbles: true }));
  sugPicking = false;
}
sug.addEventListener("pointerdown", (e) => e.preventDefault()); // il fuoco resta nel campo
sug.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) sugPick(+b.dataset.i); });
document.addEventListener("focusin", (e) => {
  const t = e.target;
  if (t.matches?.("input[list]")) { t.dataset.list = t.getAttribute("list"); t.removeAttribute("list"); }
  if (t.dataset?.list) { t.setAttribute("aria-autocomplete", "list"); sugShow(t); }
});
document.addEventListener("focusout", (e) => { if (e.target === sugIn) sugHide(); });
document.addEventListener("input", (e) => { if (e.target.dataset?.list && !sugPicking) sugShow(e.target); });
document.addEventListener("keydown", (e) => {
  if (e.target !== sugIn || !sugOpen()) return;
  const n = sug.children.length;
  if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); sugAt = (sugAt + (e.key === "ArrowDown" ? 1 : n - 1 + (sugAt < 0))) % n; }
  else if (e.key === "Enter" && sugAt >= 0) { e.preventDefault(); return sugPick(sugAt); }
  else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); return sugHide(); }
  else return;
  [...sug.children].forEach((b, i) => { b.classList.toggle("on", i === sugAt); b.setAttribute("aria-selected", i === sugAt); });
  sug.children[sugAt]?.scrollIntoView({ block: "nearest" });
}, true);
addEventListener("scroll", () => sugIn && sugShow(sugIn), true);
addEventListener("resize", () => sugIn && sugShow(sugIn));
const ctx = Object.assign(document.createElement("div"), { className: "ctxmenu", popover: "auto" });
document.addEventListener("contextmenu", (e) => {
  const a = e.target.closest('a[href^="https://"]');
  if (!a) { if (malHere() && !e.target.closest("input, textarea") && !getSelection().toString()) e.preventDefault(); return; }
  e.preventDefault();
  ctx.dataset.url = a.href;
  ctx.innerHTML = `<button type="button" data-ctx="open">↗ Apri nel browser</button><button type="button" data-ctx="copy">⧉ Copia indirizzo</button>`;
  ([...document.querySelectorAll("dialog[open]")].pop() ?? document.body).append(ctx); // dentro la finestra aperta, se no non si può toccare
  ctx.showPopover();
  const z = Z();
  ctx.style.left = Math.max(8, Math.min(e.clientX, innerWidth - ctx.offsetWidth * z - 8)) / z + "px";
  ctx.style.top = Math.max(8, Math.min(e.clientY, innerHeight - ctx.offsetHeight * z - 8)) / z + "px";
});
ctx.addEventListener("click", (e) => {
  const b = e.target.closest("[data-ctx]");
  if (!b) return;
  ctx.hidePopover();
  if (b.dataset.ctx === "open") openWeb(ctx.dataset.url); else navigator.clipboard?.writeText(ctx.dataset.url);
});
app.addEventListener("input", (e) => { if (e.target.id === "q") { q = e.target.value; renderTracker(); } });
dlg.addEventListener("close", () => { draft = null; tdraft = null; pdraft = null; dlg.className = ""; });

/* ---------- Cose da fare: semplice checklist ----------
   Tracker type "todo": items:[{id,text,done,due:"AAAA-MM-GG"|"",wait,c (creata, ms),u}] + deleted (come le serie: vince u più recente). */
const todoSort = (a, b) => (a.due || "9999").localeCompare(b.due || "9999") || (a.c || 0) - (b.c || 0);
// Riquadro colorato della home (come Estratto conto e Settimana), con un numero sotto l'icona
const tile = (c, icon, n, title, cls = "", k = title) => `<span class="cat-tile ${cls}" data-ck="${esc(k)}" ${c ? `style="--c:${c}"` : ""} title="${esc(title)}"><span>${icon}</span>${n !== "" ? `<small class="tile-n">${n}</small>` : ""}</span>`;
function todoCard(t) {
  const open = t.items.filter((i) => !i.done), late = open.filter((i) => i.due && i.due < ymd()).length, next = t.proj ? open.filter((i) => i.stage === "next").length : 0;
  const byCat = [...t.cats, { id: "", name: tdw(t).none, color: "" }].map((x) => [x, open.filter((i) => (t.cats.some((c) => c.id === i.cat) ? i.cat : "") === x.id).length]).filter(([x, n]) => n || x.id);
  const tiles = [
    ...(t.proj && next ? [tile("var(--mp)", "▶", next, "Nel prossimo prompt")] : []),
    ...(late ? [tile("var(--wb)", "⏰", late, "Scadute")] : []),
    ...byCat.slice(0, 6).map(([x, n]) => tile(x.id ? col(x.color) : "", x.id ? catIcon(x) : t.names ? "📋" : "☑", n, x.name, x.id ? "" : "none", x.id || "none")),
  ];
  return `<span class="card-covers">${tiles.join("") || tile("", t.names ? "📋" : "✓", "", "Vuoto", "none")}</span>
    ${cardTxt(t)}`;
}
// Schede delle categorie dentro Cose da fare, Liste e Libreria: come quelle della home, con foto e immagini loro (img, ph, cov nella categoria)
const catItems = (t, x) => (t.type === "libri" ? t.items : t.items.filter((i) => !i.done).sort(todoSort)).filter((i) => (t.cats.some((c) => c.id === i.cat) ? i.cat : "") === x.id);
function catRaw(t, x, l) {
  const tl = (none) => tile(x.id ? col(x.color) : "", x.id ? catIcon(x) : none, "", x.name, x.id ? "" : "none", x.id || "none");
  if (t.type === "libri") return `<span class="card-covers lb-peek">${[...l].sort((a, b) => hasCov(b) - hasCov(a) || (b.added || "").localeCompare(a.added || "")).slice(0, 10).map((i) => coverHtml(i, "mini")).join("") || tl("📚")}</span>
      ${cardTxt(x)}`;
  return `<span class="card-covers">${tl(t.names ? "📋" : "☑")}
        <span class="cat-peek">${l.slice(0, 4).map((i) => `<span>${t.names ? "" : "☐ "}${esc(i.text)}</span>`).join("") || `<span class="sub">Vuota</span>`}</span></span>
      ${cardTxt(x)}`;
}
const catView = (t, x, l) => ({ ...x, raw: (v) => catRaw(t, v, l), dets: () => (t.type === "libri" ? [["n", "Numero di elementi", () => nOf(l.length, "elemento", "elementi")], ...lbDets(l)]
  : t.names ? [["n", "Numero di nomi", () => nOf(l.length, "nome", "nomi")]] : [["n", "Quante da fare", () => `${l.length} da fare`], ["late", "Scadute", () => lateTxt(l)], ["due", "Prossima scadenza", () => dueTxt(l), false],
    ["done", "Quante fatte", () => nOf(t.items.filter((i) => i.done && i.cat === x.id).length, "fatta", "fatte"), false]]) });
const catCard = (t) => ([x, l]) => { const v = catView(t, x, l); return `<button type="button" ${cardAttr(v)} data-act="td-view" data-v="${esc(x.id)}"${x.id ? ` data-drag="${esc(x.id)}"` : ""}>${cardIn(v)}</button>`; };
// Il pallino del colore di una categoria, o il suo logo se in home il suo riquadro ha un'immagine scelta (es. i loghi delle app in Progetti)
const catDot = (t, id, c) => { const u = covUrl(t.cov?.[id || "none"]); return u ? `<img class="cat-logo" src="${esc(u)}" alt="">` : `<span class="dot" style="--c:${col(c) || "var(--muted)"}"></span>`; };
let odraft = null;
function renderTodo() {
  const t = tr();
  if (!$("#todo")) {
    app.innerHTML = `<header class="bar"><button class="pill" data-act="home" aria-label="Torna a FullTrak">←<span class="pill-t"> FullTrak</span></button>
        <h1>${esc(t.name)}</h1><span id="sync">${syncHtml()}</span></header>
      <main class="wrap"><form id="todo-add" class="todo-add" autocomplete="off">
        <input id="td-text" class="search" placeholder="${tdw(t).ph}" aria-label="${tdw(t).ph}"><span id="td-catbox"></span><button class="filled">+ Aggiungi</button>
        <button type="button" class="tonal" data-act="tcats">${tdw(t).cats}</button>
        <button type="button" class="tonal" data-act="track-look" title="Aspetto di questo tracciamento">🎨</button></form>
      <div id="todo"></div></main>`;
  }
  $("#sync").innerHTML = syncHtml();
  const W = tdw(t), vc = tdView(t);
  const cur = (vc ?? $("#td-cat")?.value) || "", catOpt = (v) => `<option value="">${W.none}</option>${t.cats.map((x) => `<option value="${esc(x.id)}" ${v === x.id ? "selected" : ""}>${esc(x.name)}</option>`).join("")}`;
  $("#td-catbox").innerHTML = t.cats.length ? `<select id="td-cat" class="num" aria-label="${W.cat}">${catOpt(cur)}</select>` : "";
  const tcat = (i) => t.cats.find((x) => x.id === i.cat), catId = (i) => tcat(i)?.id || "";
  const tg = tdTag(t), inView = (i) => tdIn(t, i);
  const open = t.items.filter((i) => !i.done && inView(i)).sort(todoSort), done = t.items.filter((i) => i.done && inView(i)).sort((a, b) => b.u - a.u);
  const tags = (i) => (i.tags || []).map((g) => `<span class="td-tag">#${esc(g)}</span>`).join(""),
    link = (i) => i.url ? `<button type="button" class="x b-move" data-act="li-link" data-url="${esc(i.url)}" title="Apri il link" aria-label="Apri il link di ${esc(i.text)}">🔗</button>` : "";
  const row = (i, n) => t.names ? `<li class="todo-row"><button class="pay td-text" data-act="td-edit" data-id="${esc(i.id)}"><span class="pay-w"><b>${esc(i.text)}</b>${
      i.url || i.tags?.length ? `<small>${tags(i)}${esc((i.url || "").replace(/^https:\/\/(www\.)?/, ""))}</small>` : ""}</span></button>${link(i)}</li>`
    : `<li class="todo-row"><button class="td-check ${i.done ? "on" : ""}" data-act="td-tog" data-id="${esc(i.id)}" aria-pressed="${!!i.done}"
      aria-label="${i.done ? "Da rifare" : "Fatto"}: ${esc(i.text)}">✓</button>
    <button class="pay td-text" data-act="td-edit" data-id="${esc(i.id)}"><span class="pay-w"><b>${n >= 0 ? `<span class="td-n">${n + 1}.</span> ` : ""}${esc(i.text)}</b>${i.due || i.wait || i.tags?.length || (i.done && tcat(i)) ? `<small>${tags(i)}${[
      i.done && tcat(i) ? `${catDot(t, i.cat, tcat(i).color)}${esc(tcat(i).name)}` : "",
      i.due ? `<span class="${!i.done && i.due < ymd() ? "danger" : ""}">entro ${esc(showDate(i.due))}</span>` : "", i.wait ? `in attesa di ${esc(i.wait)}` : ""].filter(Boolean).join(" · ")}</small>` : ""}</span></button>${link(i)}</li>`;
  // Con delle categorie, le cose da fare stanno in gruppi (nell'ordine delle categorie, poi quelle senza)
  const nOpen = (id) => t.items.filter((i) => !i.done && (id === null || catId(i) === id) && (tg === null || i.tags?.includes(tg))).length;
  const vbtn = (id, label, c) => `<button type="button" class="fchip ${vc === id ? "on" : ""}" aria-pressed="${vc === id}" data-act="td-view" data-v="${id === null ? "*" : esc(id)}">${
    c !== undefined ? catDot(t, id, c) : ""}${esc(label)} <small>${nOpen(id)}</small></button>`;
  const views = t.cats.length ? (setTimeout(hsAll), `<div class="hscroll td-views"><button type="button" class="hs-btn hs-l" data-act="hs" data-d="-1" aria-label="Categorie precedenti">‹</button>
    <div class="fchips" role="group" aria-label="Vista">${vbtn(null, "Tutte")}${t.cats.map((x) => vbtn(x.id, x.name, x.color)).join("")}${
      vc === "" || nOpen("") ? vbtn("", W.none, "") : ""}</div>
    <button type="button" class="hs-btn hs-r" data-act="hs" data-d="1" aria-label="Altre categorie">›</button></div>`) : "";
  // Tag: una seconda riga di pulsanti, se qualche voce ne ha (filtra insieme alla categoria)
  const allTags = tdTags(t), nTag = (g) => t.items.filter((i) => !i.done && (vc === null || catId(i) === vc) && i.tags?.includes(g)).length;
  const tbtn = (g) => `<button type="button" class="fchip ${tg === g ? "on" : ""}" aria-pressed="${tg === g}" data-act="td-tag" data-v="${g === null ? "*" : esc(g)}">${g === null ? "Tutti i tag" : `#${esc(g)} <small>${nTag(g)}</small>`}</button>`;
  const tagRow = allTags.length ? `<div class="hscroll td-views"><button type="button" class="hs-btn hs-l" data-act="hs" data-d="-1" aria-label="Tag precedenti">‹</button>
    <div class="fchips" role="group" aria-label="Tag">${tbtn(null)}${allTags.map(tbtn).join("")}</div>
    <button type="button" class="hs-btn hs-r" data-act="hs" data-d="1" aria-label="Altri tag">›</button></div>` : "";
  const groups = t.cats.length && vc === null ? [...t.cats, { id: "", name: W.none, color: "" }].map((x) => [x, open.filter((i) => (tcat(i)?.id || "") === x.id)]).filter(([x, l]) => l.length || (x.id && !t.proj && tg === null)) : [[null, open]]; // le tessere vuote si vedono (non filtrando per tag)
  if (t.proj) { $("#todo").innerHTML = views + tagRow + projBoard(t, open, done, tcat, vc === null); return; }
  // Con le categorie e "Tutte": una scheda per categoria, come quelle della home (tocca = solo quella categoria; tieni premuto e trascina = sposta)
  $("#todo").innerHTML = `${views}${tagRow}${open.length ? (groups[0][0] ? `<div class="home cat-cards" data-sort="cats">${groups.map(catCard(t)).join("")}</div>` : groups.map(([, l]) => `<ol class="pays todo">${l.map((i) => row(i, -1)).join("")}</ol>`).join("")) : `<ol class="pays todo"><li class="sub">${t.names ? "Ancora nessun nome: scrivilo qui sopra." : "Niente da fare 🎉"}</li></ol>`}
    ${done.length ? `<details class="cats-box done-box"><summary>Fatte (${done.length})</summary><ol class="pays todo">${done.map((i) => row(i, -1)).join("")}</ol>
      <div class="actions"><span class="grow"></span><button class="text danger" data-act="td-clear">Togli le fatte</button></div></details>` : ""}`;
}
/* Schede da spostare (home e categorie di Cose da fare / Liste): tieni premuto mezzo secondo e trascina, come i giochi di Frugames.
   Contenitore [data-sort="home"|"cats"], schede .card[data-drag=id]. L'ordine si salva in db.order (home) o in t.cats + catsU (categorie). */
let cdrag = null, cdragNoClick = 0;
document.addEventListener("pointerdown", (e) => {
  const c = e.target.closest?.("[data-sort] > .card[data-drag]");
  if (!c || e.button > 0) return;
  const r = c.getBoundingClientRect(), d = cdrag = { c, x: e.clientX, y: e.clientY, gx: e.clientX - r.left, gy: e.clientY - r.top, on: false };
  d.timer = setTimeout(() => { d.on = true; c.classList.add("is-dragging"); c.parentNode.classList.add("is-sorting"); cdragFollow(d, d.x, d.y); navigator.vibrate?.(30); }, 450);
});
function cdragFollow(d, x, y) { // la scheda presa sta sotto il dito (offsetLeft/Top non sentono il transform)
  const box = d.c.parentNode.getBoundingClientRect();
  const z = Z();
  d.c.style.transform = `translate(${(x - d.gx - box.left) / z - d.c.offsetLeft}px, ${(y - d.gy - box.top) / z - d.c.offsetTop}px) scale(1.04)`;
}
document.addEventListener("pointermove", (e) => {
  const d = cdrag;
  if (!d) return;
  if (!d.on) { if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 10) { clearTimeout(d.timer); cdrag = null; } return; }
  const over = document.elementFromPoint(e.clientX, e.clientY)?.closest(".card[data-drag]");
  if (over && over !== d.c && over.parentNode === d.c.parentNode && !over.getAnimations().some((a) => a.id === "card-slide")) {
    const others = [...over.parentNode.children].filter((x) => x !== d.c), before = others.map((x) => x.getBoundingClientRect()), list = [...over.parentNode.children];
    over.parentNode.insertBefore(d.c, list.indexOf(over) > list.indexOf(d.c) ? over.nextSibling : over);
    if (!calm()) others.forEach((x, i) => { const now = x.getBoundingClientRect(), dx = (before[i].left - now.left) / Z(), dy = (before[i].top - now.top) / Z();
      if (dx || dy) x.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }], { duration: 220, easing: "cubic-bezier(.2,.8,.2,1)", id: "card-slide" }); });
  }
  cdragFollow(d, e.clientX, e.clientY);
});
function cdragDrop() {
  const d = cdrag;
  cdrag = null;
  if (!d) return;
  clearTimeout(d.timer);
  if (!d.on) return;
  cdragNoClick = Date.now();
  const box = d.c.parentNode, ids = [...box.querySelectorAll(".card[data-drag]")].map((x) => x.dataset.drag), now = Date.now();
  d.c.classList.remove("is-dragging"); box.classList.remove("is-sorting"); d.c.style.transform = "";
  if (box.dataset.sort === "home") {
    const all = homeOrder().map((t) => t.id).filter((id) => !ids.includes(id)); // le nascoste restano in fondo
    if ((db.order?.ids || []).join() !== [...ids, ...all].join()) { db.order = { ids: [...ids, ...all], u: now }; persist(); }
  } else {
    const t = tr(), cats = ids.map((id) => t.cats.find((x) => x.id === id)).filter(Boolean);
    if (cats.length === t.cats.length && cats.map((x) => x.id).join() !== t.cats.map((x) => x.id).join()) { t.cats = cats; t.catsU = now; persist(); }
  }
  render();
}
addEventListener("pointerup", cdragDrop);
addEventListener("pointercancel", cdragDrop);
document.addEventListener("touchmove", (e) => { if (cdrag?.on) e.preventDefault(); }, { passive: false }); // trascinando, la pagina non scorre
document.addEventListener("contextmenu", (e) => { if (e.target.closest?.("[data-sort] > .card[data-drag]")) e.preventDefault(); });
addEventListener("click", (e) => { if (Date.now() - cdragNoClick < 500 && e.target.closest?.("[data-sort] > .card")) { e.stopPropagation(); e.preventDefault(); } }, true); // lasciata, non si apre

/* ---------- Pringles: i gusti da collezionare (tracker type "pringles", id "pringles") ----------
   items: {id, text, cat: "it"|"eu"|"mondo", have, u}. Il catalogo PRINGLES lo mette normalize (prSeed) con id fissi "pr-<nome>" e u = 0,
   uguale su ogni dispositivo; un gusto tolto resta in deleted e non torna. Fonti (20/12/2026): pringles.com (Italia, Regno Unito,
   Germania, USA) e taquitos.net (gusti recensiti nel mondo, anche fuori produzione). I gusti aggiunti a mano hanno id uid(). */
let prQ = ""; // ricerca per nome
const PR_SORT = { alpha: "A → Z", new: "Ultime aggiunte", old: "Prime aggiunte" }, prSort = () => (pref.prSort in PR_SORT ? pref.prSort : "alpha");
const prGot = (i) => i.got || i.u || 0; // quando l'hai segnata (quelle di prima: l'ultima modifica)
const prCat = () => (PR_CATS.some(([k]) => k === pref.prCat) ? pref.prCat : null);
function pringlesCard(t) {
  const own = t.items.filter((i) => i.have), n = own.length;
  return `<span class="card-covers">${own.slice(0, 4).map((i) => `<img src="${esc(prImg(i))}" alt="" loading="lazy">`).join("") || tile("#e53935", "🥫", n, "Le hai")}</span>
    ${cardTxt(t)}`;
}
// Tessera verticale: foto della confezione (sotto c'è il nome, se la foto non si carica), nome; quelle che mancano in bianco e nero
const prTile = (i) => `<div class="pr-tile ${i.have ? "" : "miss"}"><button type="button" class="pr-tog" data-act="pr-tog" data-id="${esc(i.id)}" aria-pressed="${!!i.have}"
    aria-label="${i.have ? "Ce l'ho" : "Mi manca"}: ${esc(i.text)}"><span class="pr-pic"><span class="lb-ph">${esc(i.text)}</span>${prImg(i) ? `<img class="pr-img" src="${esc(prImg(i))}" alt="" loading="lazy">` : ""}</span>
    <span class="pr-name">${esc(i.text)}</span></button><button type="button" class="pr-ed" data-act="pr-edit" data-id="${esc(i.id)}" aria-label="Modifica ${esc(i.text)}" title="Modifica">✎</button></div>`;
document.addEventListener("error", (e) => { if (e.target.classList?.contains("pr-img")) e.target.remove(); }, true);
function renderPringles() {
  const t = tr();
  if (!$("#prin")) app.innerHTML = `<header class="bar"><button class="pill" data-act="home" aria-label="Torna a FullTrak">←<span class="pill-t"> FullTrak</span></button>
      <h1>${esc(t.name)}</h1><span id="sync">${syncHtml()}</span>
      <button type="button" class="icon-btn" data-act="track-look" title="Aspetto di questo tracciamento">🎨</button></header>
    <main class="wrap"><div class="todo-add"><input id="pr-q" class="search" type="search" placeholder="Cerca un gusto…" aria-label="Cerca un gusto" value="${esc(prQ)}" autocomplete="off">
      <button type="button" class="filled" data-act="pr-new">+ Nuovo gusto</button></div><div id="prin"></div></main>`;
  $("#sync").innerHTML = syncHtml();
  const have = t.items.filter((i) => i.have).length, pct = t.items.length ? Math.round((have / t.items.length) * 100) : 0, q = prQ.trim().toLowerCase();
  const l = t.items.filter((i) => (!q || i.text.toLowerCase().includes(q)) && (!prCat() || i.cat === prCat())).sort((a, b) => a.text.localeCompare(b.text, "it"));
  const own = l.filter((i) => i.have), miss = l.filter((i) => !i.have);
  if (prSort() !== "alpha") own.sort((a, b) => (prSort() === "new" ? prGot(b) - prGot(a) : prGot(a) - prGot(b)));
  const chip = (v, on, n) => `<button type="button" class="fchip ${on ? "on" : ""}" aria-pressed="${on}" data-act="pr-cat" data-v="${v}">${n}</button>`;
  $("#prin").innerHTML = `<p class="pr-count"><b>${have}</b> su ${t.items.length} gusti · ${pct}%</p><div class="pr-bar" aria-hidden="true"><i style="width:${pct}%"></i></div>
    <div class="fchips pr-chips" role="group" aria-label="Dove">${chip("*", !prCat(), "Ovunque")}${PR_CATS.map(([k, n]) => chip(k, prCat() === k, n)).join("")}</div>
    <h3 class="td-cat">Le hai <small>(${own.length})</small></h3>
    <div class="fchips pr-chips" role="group" aria-label="Ordina quelle che hai">${Object.entries(PR_SORT).map(([k, n]) => `<button type="button" class="fchip ${prSort() === k ? "on" : ""}" aria-pressed="${prSort() === k}" data-act="pr-sort" data-v="${k}">${n}</button>`).join("")}</div>
    ${own.length ? `<div class="pr-grid">${own.map(prTile).join("")}</div>` : `<p class="sub">${q || prCat() ? "Nessuna qui." : "Tocca un gusto qui sotto quando ce l'hai."}</p>`}
    <h3 class="td-cat">Ti mancano <small>(${miss.length})</small></h3>
    ${miss.length ? `<div class="pr-grid">${miss.map(prTile).join("")}</div>` : `<p class="sub">${q ? "Nessun gusto con questo nome: aggiungilo con «+ Nuovo gusto»." : "Nessuno 🎉"}</p>`}`;
}
app.addEventListener("input", (e) => { if (e.target.id === "pr-q") { prQ = e.target.value; renderPringles(); } });
// Finestra del gusto: nuovo (id null) o da modificare; la foto è un indirizzo https (per quelli del catalogo, vuoto = foto del catalogo)
function prDialog(i) {
  dlg.innerHTML = `<form class="sheet" method="dialog"><h2>${i ? "Gusto" : "Nuovo gusto"}</h2>
    <label class="f"><span>Nome</span><input id="pre-name" value="${esc(i ? i.text : prQ.trim())}" autocomplete="off"></label>
    <label class="f"><span>Dove si trova</span><select id="pre-cat">${PR_CATS.map(([k, n]) => `<option value="${k}" ${(i?.cat || prCat() || "it") === k ? "selected" : ""}>${n}</option>`).join("")}</select></label>
    <div class="f"><span class="f-row">Foto (indirizzo dell'immagine) <button type="button" class="info-b" data-act="pr-info" aria-expanded="false" aria-label="Spiegazione">i</button></span>
      <p class="sub pr-info" hidden>Su internet tieni premuta la foto della confezione → «Copia indirizzo immagine» e incollalo qui. Deve iniziare con https://.${i && PR_IMG.get(i.id) ? " Vuoto = la foto dell'elenco." : ""}</p>
      <input id="pre-img" inputmode="url" value="${esc(i?.img || "")}" placeholder="https://…" autocomplete="off"></div>
    ${i ? "" : `<label class="f-check"><input type="checkbox" id="pre-have" checked> Ce l'ho</label>`}
    <div class="actions">${i ? `<button type="button" class="text danger" data-act="pr-del" data-id="${esc(i.id)}">Elimina</button>` : ""}<span class="grow"></span>
      <button type="button" class="text" data-act="close">Annulla</button><button type="button" class="filled" data-act="pr-save" data-id="${esc(i?.id || "")}">Salva</button></div></form>`;
  dlg.showModal();
}
Object.assign(act, {
  async "pr-tog"(b) {
    const i = tr().items.find((x) => x.id === b.dataset.id);
    if (i.have && !(await ask(`Togliere "${i.text}" dalla tua collezione?`, { ok: "Togli" }))) return;
    i.have = !i.have; i.u = Date.now(); if (i.have) i.got = i.u;
    persist(); renderPringles(); toast(i.have ? `✓ ${i.text}: aggiunta alla collezione` : `${i.text}: tolta dalla collezione`);
  },
  "pr-sort"(b) { pref.prSort = b.dataset.v; savePref(); renderPringles(); },
  "pr-cat"(b) { pref.prCat = b.dataset.v === "*" ? null : b.dataset.v; savePref(); renderPringles(); },
  "pr-new"() { prDialog(null); },
  "pr-edit"(b) { prDialog(tr().items.find((x) => x.id === b.dataset.id)); },
  "pr-info"(b) { const p = dlg.querySelector(".pr-info"); p.hidden = !p.hidden; b.setAttribute("aria-expanded", !p.hidden); },
  "pr-save"(b) {
    const t = tr(), text = $("#pre-name").value.trim(), img = $("#pre-img").value.trim();
    if (!text) return ask("Scrivi il nome.", { cancel: null });
    if (img && !httpsUrl(img)) return ask("L'indirizzo della foto deve iniziare con https:// (o lascialo vuoto).", { cancel: null });
    const old = b.dataset.id && t.items.find((x) => x.id === b.dataset.id);
    if (t.items.some((x) => x !== old && x.text.toLowerCase() === text.toLowerCase())) return ask(`"${text}" c'è già nell'elenco.`, { cancel: null });
    if (old) Object.assign(old, { text, cat: $("#pre-cat").value, img, u: Date.now() });
    else { const now = Date.now(), have = $("#pre-have").checked; t.items.push({ id: uid(), text, cat: $("#pre-cat").value, img, have, u: now, ...(have ? { got: now } : {}) }); prQ = ""; $("#pr-q").value = ""; }
    persist(); dlg.close(); renderPringles(); toast(old ? "Salvato ✓" : "Aggiunto ✓");
  },
  async "pr-del"(b) {
    const t = tr(), i = t.items.find((x) => x.id === b.dataset.id);
    if (!(await ask(`Togliere "${i.text}" dall'elenco dei gusti?`, { ok: "Togli" }))) return;
    todoDel(t, [i.id]); persist(); dlg.close(); renderPringles();
  },
});

/* ---------- Quiz: raccolta dei quiz giornalieri, come Quizzes Archive (tracker type "quiz", id "quiz"; 1.17) ----------
   items: {id, text, url (https), cat, desc, img (https), fav, ext: true = si apre sempre fuori, u}.
   Si gioca nell'app dentro un <iframe>; molti siti lo vietano e la pagina non può accorgersene: per quelli «Non si vede?» mette ext. */
let qzQ = ""; // ricerca
const qzSel = new Set(); // quiz selezionati da aprire insieme (solo finché l'app è aperta)
const qzUrl = (v) => { v = v.trim(); try { const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(v) ? v : "https://" + v); return u.protocol === "https:" && u.hostname.includes(".") ? u.href : ""; } catch { return ""; } };
const qzOut = (i) => !!i.ext || new URL(i.url).origin === location.origin; // stesso indirizzo di FullTrak: mai dentro, potrebbe leggere i token
const qzCat = (t) => (pref.qzCat === "*fav" || pref.qzCat === "" || t.cats.some((c) => c.id === pref.qzCat) ? pref.qzCat : null);
const qzCatOf = (t, i) => t.cats.find((c) => c.id === i.cat);
function quizCard(t) {
  const l = t.items.filter((i) => httpsUrl(i.img)).sort((a, b) => !!b.fav - !!a.fav || a.text.localeCompare(b.text, "it")).slice(0, 4);
  return `<span class="card-covers">${l.map((i) => `<img src="${esc(i.img)}" alt="" loading="lazy">`).join("") || tile("#5c6bc0", "🧩", t.items.length, "Quiz")}</span>
    ${cardTxt(t)}`;
}
const qzIcon = (i) => `<span class="qz-ic" aria-hidden="true">🧩<img class="qz-img" src="https://icons.duckduckgo.com/ip3/${esc(new URL(i.url).hostname)}.ico" alt="" loading="lazy"></span>`;
document.addEventListener("error", (e) => { if (e.target.classList?.contains("qz-img")) e.target.remove(); }, true); // immagine che non si carica: resta 🧩
function qzTile(t, i) {
  const c = qzCatOf(t, i), n = esc(i.text), id = esc(i.id);
  return `<article class="qz-card"><div class="qz-pic" aria-hidden="true">🧩${httpsUrl(i.img) ? `<img class="qz-img" src="${esc(i.img)}" alt="" loading="lazy">` : ""}</div>
    <div class="qz-head">${qzIcon(i)}<div class="qz-t"><b>${n}</b>${c ? `<small><i class="dot" style="--c:${col(c.color)}"></i>${esc(c.name)}</small>` : ""}</div></div>
    ${i.desc ? `<p class="qz-desc">${esc(i.desc)}</p>` : ""}
    <div class="qz-act"><button type="button" class="filled" data-act="qz-play" data-id="${id}" aria-label="Gioca a ${n}">${qzOut(i) ? "↗ Gioca" : "▶ Gioca"}</button>
      <button type="button" class="icon-btn qz-fav ${i.fav ? "on" : ""}" data-act="qz-fav" data-id="${id}" aria-pressed="${!!i.fav}" aria-label="Preferito: ${n}" title="Preferito">${i.fav ? "★" : "☆"}</button>
      <button type="button" class="icon-btn" data-act="qz-edit" data-id="${id}" aria-label="Modifica ${n}" title="Modifica">✎</button>
      <label class="qz-chk" title="Seleziona"><input type="checkbox" data-qz="${id}" ${qzSel.has(i.id) ? "checked" : ""} aria-label="Seleziona ${n}"></label></div></article>`;
}
function qzSelBar() {
  const n = tr().items.filter((i) => qzSel.has(i.id)).length;
  $("#qz-sel").innerHTML = n ? `<button type="button" class="filled" data-act="qz-openall">↗ Apri selezionati (${n})</button><button type="button" class="text" data-act="qz-none">Deseleziona</button>` : "";
}
function renderQuiz() {
  const t = tr();
  if (!$("#qzin")) app.innerHTML = `<header class="bar"><button class="pill" data-act="home" aria-label="Torna a FullTrak">←<span class="pill-t"> FullTrak</span></button>
      <h1>${esc(t.name)}</h1><span id="sync">${syncHtml()}</span>
      <button type="button" class="icon-btn" data-act="track-look" title="Aspetto di questo tracciamento">🎨</button></header>
    <main class="wrap"><div class="todo-add"><input id="qz-q" class="search" type="search" placeholder="Cerca un quiz…" aria-label="Cerca un quiz" value="${esc(qzQ)}" autocomplete="off">
      <button type="button" class="filled" data-act="qz-new">+ Nuovo quiz</button><button type="button" class="tonal" data-act="tcats">Categorie</button></div><div id="qzin"></div></main>`;
  $("#sync").innerHTML = syncHtml();
  const list = pref.qzView === "list", cat = qzCat(t), q = qzQ.trim().toLowerCase();
  const isIn = (i, k) => k === null || (k === "*fav" ? !!i.fav : k === "" ? !qzCatOf(t, i) : i.cat === k);
  const l = t.items.filter((i) => isIn(i, cat) && (!q || `${i.text} ${i.desc || ""}`.toLowerCase().includes(q))).sort((a, b) => a.text.localeCompare(b.text, "it"));
  const chip = (k, n, c) => `<button type="button" class="fchip ${cat === k ? "on" : ""}" aria-pressed="${cat === k}" data-act="qz-cat" data-v="${esc(k ?? "*")}">${c ? `<i class="dot" style="--c:${col(c)}"></i>` : ""}${esc(n)} <small>${t.items.filter((i) => isIn(i, k)).length}</small></button>`;
  const view = (k, n) => `<button type="button" class="${list === (k === "list") ? "on" : ""}" aria-pressed="${list === (k === "list")}" data-act="qz-view" data-v="${k}">${n}</button>`;
  $("#qzin").innerHTML = `<div class="fchips pr-chips" role="group" aria-label="Categoria">${chip(null, "Tutti")}${chip("*fav", "★ Preferiti")}${t.cats.filter((c) => c.id === cat || t.items.some((i) => i.cat === c.id)).map((c) => chip(c.id, c.name, c.color)).join("")}${cat === "" || t.items.some((i) => !qzCatOf(t, i)) ? chip("", "Senza categoria") : ""}</div>
    <div class="qz-bar"><div class="seg" role="group" aria-label="Vista">${view("grid", "Griglia")}${view("list", "Elenco")}</div><div id="qz-sel"></div></div>
    ${l.length ? `<div class="qz-grid ${list ? "list" : ""}">${l.map((i) => qzTile(t, i)).join("")}</div>` : `<p class="sub">${t.items.length ? "Nessun quiz qui." : "Ancora nessun quiz: aggiungi il primo con «+ Nuovo quiz»."}</p>`}`;
  qzSelBar();
}
app.addEventListener("input", (e) => { if (e.target.id === "qz-q") { qzQ = e.target.value; renderQuiz(); } });
app.addEventListener("change", (e) => { const id = e.target.dataset?.qz; if (id) { qzSel[e.target.checked ? "add" : "delete"](id); qzSelBar(); } });
// Alla chiusura il riquadro si toglie (ferma anche l'audio). Le pagine girate dentro il quiz restano nella cronologia: si torna
// dritti al passo della sezione (qzKey), se no il primo Indietro andrebbe a vuoto.
let qzKey = null;
dlg.addEventListener("close", () => {
  const f = dlg.querySelector(".qz-frame"); if (!f) return;
  f.remove();
  if (navTop === "quiz") { if (qzKey) navigation.traverseTo(qzKey); else history.back(); }
});
function qzDialog(i) {
  const t = tr(), cat = i ? i.cat : qzCat(t);
  dlg.innerHTML = `<form class="sheet" method="dialog"><h2>${i ? "Quiz" : "Nuovo quiz"}</h2>
    <label class="f"><span>Nome</span><input id="qze-name" value="${esc(i ? i.text : qzQ.trim())}" autocomplete="off"></label>
    <label class="f"><span>Link</span><input id="qze-url" inputmode="url" value="${esc(i?.url || "")}" placeholder="https://…" autocomplete="off"></label>
    <label class="f"><span>Categoria</span><select id="qze-cat"><option value="">Senza categoria</option>${t.cats.map((c) => `<option value="${esc(c.id)}" ${cat === c.id ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select></label>
    <label class="f"><span>Descrizione</span><input id="qze-desc" value="${esc(i?.desc || "")}" autocomplete="off"></label>
    <div class="f"><span class="f-row">Immagine grande <button type="button" class="info-b" data-act="qz-info" aria-expanded="false" aria-label="Spiegazione dell'immagine">i</button></span>
      <p class="sub" hidden>Facoltativa. Su internet premi col tasto destro (o tieni premuto) un'immagine → «Copia indirizzo immagine» e incollalo qui. Deve iniziare con https://.</p>
      <input id="qze-img" inputmode="url" value="${esc(i?.img || "")}" placeholder="https://…" aria-label="Immagine grande" autocomplete="off"></div>
    <div class="f"><div class="f-row"><label class="f-check"><input type="checkbox" id="qze-in" ${i?.ext ? "" : "checked"}> Gioca nell'app</label>
      <button type="button" class="info-b" data-act="qz-info" aria-expanded="false" aria-label="Spiegazione di Gioca nell'app">i</button></div>
      <p class="sub" hidden>Il quiz si apre dentro FullTrak. Alcuni siti lo vietano e resta una pagina vuota o un errore: togli la spunta e si aprirà nel browser. Punteggi e serie di vittorie fatti nell'app sono separati da quelli del browser.</p></div>
    <div class="actions">${i ? `<button type="button" class="text danger" data-act="qz-del" data-id="${esc(i.id)}">Elimina</button>` : ""}<span class="grow"></span>
      <button type="button" class="text" data-act="close">Annulla</button><button type="button" class="filled" data-act="qz-save" data-id="${esc(i?.id || "")}">Salva</button></div></form>`;
  dlg.showModal();
}
const qzOf = (b) => tr().items.find((x) => x.id === b.dataset.id);
Object.assign(act, {
  "qz-cat"(b) { pref.qzCat = b.dataset.v === "*" ? null : b.dataset.v; savePref(); renderQuiz(); },
  "qz-view"(b) { pref.qzView = b.dataset.v; savePref(); renderQuiz(); },
  "qz-new"() { qzDialog(null); },
  "qz-edit"(b) { qzDialog(qzOf(b)); },
  "qz-info"(b) { const p = b.closest(".f").querySelector("p"); p.hidden = !p.hidden; b.setAttribute("aria-expanded", !p.hidden); },
  "qz-fav"(b) { const i = qzOf(b); i.fav = !i.fav; i.u = Date.now(); persist(); renderQuiz(); },
  "qz-none"() { qzSel.clear(); renderQuiz(); },
  "qz-openall"() { for (const i of tr().items) if (qzSel.has(i.id)) openWeb(i.url); qzSel.clear(); renderQuiz(); },
  "qz-play"(b) {
    const i = qzOf(b);
    if (qzOut(i)) return openWeb(i.url);
    // sandbox senza allow-top-navigation: il quiz non può mettersi al posto di FullTrak
    dlg.innerHTML = `<div class="qz-top"><b>${esc(i.text)}</b><button type="button" class="tonal" data-act="qz-ext" data-id="${esc(i.id)}" title="Lo apre nel browser, anche le prossime volte">Non si vede?</button>
        <button type="button" class="filled" data-act="close">Chiudi</button></div>
      <iframe class="qz-frame" src="${esc(i.url)}" title="${esc(i.text)}" sandbox="allow-scripts allow-same-origin allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox" allow="autoplay; fullscreen; clipboard-write"></iframe>`;
    dlg.className = "qz-play"; dlg.showModal(); qzKey = window.navigation?.currentEntry?.key || null; navPush("quiz");
  },
  "qz-ext"(b) { const i = qzOf(b); i.ext = true; i.u = Date.now(); persist(); dlg.close(); renderQuiz(); openWeb(i.url); toast(`${i.text}: da ora si apre nel browser`); },
  "qz-save"(b) {
    const t = tr(), old = b.dataset.id && t.items.find((x) => x.id === b.dataset.id), g = (k) => $("#qze-" + k).value.trim();
    const o = { text: g("name"), url: qzUrl(g("url")), cat: g("cat"), desc: g("desc"), img: g("img"), ext: !$("#qze-in").checked };
    if (!o.text) return ask("Scrivi il nome del quiz.", { cancel: null });
    if (!o.url) return ask("Il link non va bene: deve essere un indirizzo https:// (per esempio https://globle-game.com).", { cancel: null });
    if (o.img && !httpsUrl(o.img)) return ask("L'indirizzo dell'immagine deve iniziare con https:// (o lascialo vuoto).", { cancel: null });
    const dup = t.items.find((x) => x !== old && x.url === o.url);
    if (dup) return ask(`Questo link c'è già: "${dup.text}".`, { cancel: null });
    if (old) Object.assign(old, o, { u: Date.now() });
    else { t.items.push({ id: uid(), ...o, fav: false, u: Date.now() }); qzQ = ""; $("#qz-q").value = ""; }
    persist(); dlg.close(); renderQuiz(); toast(old ? "Salvato ✓" : "Aggiunto ✓");
  },
  async "qz-del"(b) {
    const t = tr(), i = qzOf(b);
    if (!(await ask(`Eliminare il quiz "${i.text}"?`, { ok: "Elimina" }))) return;
    todoDel(t, [i.id]); persist(); dlg.close(); renderQuiz();
  },
});

/* ---------- Video: parole chiave dei video dei canali YouTube (tracker type "video", id "video"; 1.18) ----------
   items: i canali {id, text, url, u}. video.json (repo privato, lo scrive solo leggi-video.py, qui si legge soltanto):
   {v:1, canali:{<id canale>:{nome, img, tot, letti, no, quando, err}}, video:{<id YouTube>:{c, t, o?, d, k:[[parole]×8]}}} (k nell'ordine di VD_LIV). */
const VD_LIV = [["🎯", "Argomento principale", "Il video parla proprio di questo."], ["📌", "Argomento secondario", "Trattato a lungo, ma non è il tema del video."],
  ["📑", "Sezione del video", "Ha una parte o un capitolo suo."], ["🧪", "Esempio o caso", "Raccontato per mostrare qualcosa: un esperimento, una storia, un viaggio."],
  ["🧱", "Argomento di supporto", "Spiegato solo per far capire il resto."], ["⚖️", "Confronto", "Messo a paragone con l'argomento."],
  ["👤", "Citato", "Persona, luogo, libro, studio o prodotto nominato con un ruolo."], ["💬", "Solo accennato", "Detto di passaggio."],
  ["📝", "Solo nel titolo", "La parola è nel titolo del video ma non tra le sue parole chiave."]];
let vdQ = "", vdCh = false, vdMax = 100, vdData = null, vdSha = "", vdIdx = [], vdNote = "", vdBusy = false;
const vdNorm = (s) => String(s || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const vdDate = (d) => (/^\d{4}-\d\d-\d\d$/.test(d || "") ? d.split("-").reverse().join("/") : "");
// Indirizzo del canale in forma unica; "" = non è un canale YouTube
function vdChan(v) {
  v = v.trim();
  try {
    const u = new URL(v.startsWith("@") ? "https://www.youtube.com/" + v : /^https?:/i.test(v) ? v : "https://" + v);
    const m = /^(www\.|m\.)?youtube\.com$/.test(u.hostname) && u.pathname.match(/^\/(@[^/]+|(?:channel|c|user)\/[^/]+)(?:\/[a-z]*)?\/?$/);
    return m ? "https://www.youtube.com/" + m[1] : "";
  } catch { return ""; }
}
const vdName = (url) => { const s = url.split("/").pop(); try { return decodeURIComponent(s); } catch { return s; } };
function vdIndex(data) {
  return Object.entries(data?.video || {}).filter(([id, v]) => /^[\w-]{11}$/.test(id) && Array.isArray(v.k))
    .map(([id, v]) => ({ id, v, k: v.k.map((l) => l.map((p) => [p, vdNorm(p)])), title: vdNorm(`${v.t} ${v.o || ""}`) }));
}
// Più parole separate da virgola = il video deve parlarne di tutte; il suo livello è il più basso tra quelli trovati
function vdSearch(idx, query) {
  const terms = vdNorm(query).split(",").map((x) => x.trim()).filter(Boolean)
    .map((x) => new RegExp("(?<![\\p{L}\\p{N}])" + x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "u"));
  if (!terms.length) return [];
  const out = [];
  for (const e of idx) {
    let worst = 0; const hits = [];
    for (const re of terms) {
      let lv = e.k.findIndex((l) => l.some(([, n]) => re.test(n))), words = [];
      if (lv >= 0) words = e.k[lv].filter(([, n]) => re.test(n)).map(([p]) => p);
      else if (re.test(e.title)) lv = VD_LIV.length - 1;
      else break;
      worst = Math.max(worst, lv); hits.push([lv, words]);
    }
    if (hits.length === terms.length) out.push({ ...e, lv: worst, hits });
  }
  return out.sort((a, b) => a.lv - b.lv || String(b.v.d).localeCompare(String(a.v.d)));
}
function vdSet(text, sha) { vdData = JSON.parse(text); vdSha = sha; vdIdx = vdIndex(vdData); }
// Copia nella Cache del browser (localStorage non ha posto): poi, con internet, si scarica solo se è cambiato
async function vdLoad() {
  if (vdBusy) return;
  vdBusy = true; vdNote = "";
  const paint = () => { if (view.screen === "tracker" && tr()?.type === "video") renderVideo(); };
  try {
    const box = await window.caches?.open("fulltrak-video");
    if (!vdData) { const c = await box?.match("video.json"); if (c) { vdSet(await c.text(), c.headers.get("x-sha") || ""); paint(); } }
    if (cfg) {
      const r = await gh("GET", undefined, "video.json");
      if (r.ok) {
        const j = await r.json();
        if (j.sha !== vdSha) { const text = await ghText(j); vdSet(text, j.sha); await box?.put("video.json", new Response(text, { headers: { "x-sha": j.sha } })); }
      } else if (r.status !== 404) throw new Error("GitHub " + r.status);
    }
  } catch (err) { console.error(err); vdNote = "Non riesco a scaricare l'elenco aggiornato: " + (vdData ? "vedi l'ultima copia." : "controlla internet."); }
  vdBusy = false; paint();
}
function videoCard(t) {
  return `<span class="card-covers">${tile("#e53935", "🎬", t.items.length, "Canali")}</span>
    ${cardTxt(t)}`;
}
// vdCh = sezione a parte dei canali (un passo "canali" nella cronologia: Indietro torna agli ultimi video)
function renderVideo() {
  const t = tr(), v = vdCh ? "ch" : "v";
  if ($("#vdin")?.dataset.v !== v) {
    app.innerHTML = `<header class="bar"><button class="pill" data-act="${vdCh ? "vd-back" : "home"}" aria-label="Torna a ${vdCh ? esc(t.name) : "FullTrak"}">←<span class="pill-t"> ${vdCh ? esc(t.name) : "FullTrak"}</span></button>
      <h1>${vdCh ? "Canali" : esc(t.name)}</h1><span id="sync">${syncHtml()}</span>
      <button type="button" class="icon-btn" data-act="track-look" title="Aspetto di questo tracciamento">🎨</button></header>
    <main class="wrap"><div class="todo-add">${vdCh ? `<button type="button" class="filled" data-act="vd-new">+ Nuovo canale</button>`
      : `<input id="vd-q" class="search" type="search" placeholder="Cerca (es. gatto, fisica)…" aria-label="Cerca nei video" value="${esc(vdQ)}" autocomplete="off">
      <button type="button" class="tonal" data-act="vd-channels">📺 Canali</button>`}</div><div id="vdin" data-v="${v}"></div></main>`;
    vdLoad();
  }
  $("#sync").innerHTML = syncHtml();
  $("#vdin").innerHTML = (vdNote ? `<p class="sub">${esc(vdNote)}</p>` : "") + (vdCh ? vdChannels(t) : vdQ.trim() ? vdResults() : vdLatest(t));
}
const vdByDate = (l) => [...l].sort((a, b) => String(b.v.d).localeCompare(String(a.v.d)));
// La copertina è quella di YouTube, ricavata dal codice del video (già controllato in vdIndex); se non arriva resta 🎬
function vdItem(e, words = "") {
  return `<button type="button" class="vd-item" data-act="vd-open" data-id="${esc(e.id)}"><span class="vd-thumb" aria-hidden="true">🎬<img class="qz-img" src="https://i.ytimg.com/vi/${esc(e.id)}/mqdefault.jpg" alt="" loading="lazy"></span>
    <span class="vd-tx"><b>${esc(e.v.t)}</b>${e.v.o ? `<small>${esc(e.v.o)}</small>` : ""}
      <small>${[esc(vdData.canali?.[e.v.c]?.nome || ""), vdDate(e.v.d)].filter(Boolean).join(" · ")}</small>${words ? `<span class="vd-words">${words}</span>` : ""}</span></button>`;
}
// Elenco o tasselli (scelta del dispositivo): vale per ultimi video e ricerca
function vdList(n, html) {
  const tiles = pref.vdView === "grid";
  const view = (k, name) => `<button type="button" class="${tiles === (k === "grid") ? "on" : ""}" aria-pressed="${tiles === (k === "grid")}" data-act="vd-view" data-v="${k}">${name}</button>`;
  return `<div class="vd-bar"><span class="sub grow">${n}</span><div class="seg" role="group" aria-label="Vista">${view("list", "Elenco")}${view("grid", "Tasselli")}</div></div>
    <div class="vd-list ${tiles ? "tiles" : ""}">${html}</div>`;
}
const vdMore = (n) => (n > vdMax ? `<button type="button" class="tonal vd-more" data-act="vd-more">Mostra altri (${n - vdMax})</button>` : "");
function vdLatest(t) {
  if (!vdIdx.length) return `<p class="sub">${vdBusy ? "Carico l'elenco dei video…" : !cfg ? "Per vedere i video letti collega GitHub in ⚙ Impostazioni."
    : !t.items.length ? "Aggiungi il primo canale da «📺 Canali»." : "I video si leggono da soli sul PC, due volte al giorno: qui compaiono dopo la prima lettura."}</p>`;
  return vdList(`${nOf(vdIdx.length, "video letto", "video letti")}, dal più recente.`, vdByDate(vdIdx).slice(0, vdMax).map((e) => vdItem(e)).join("")) + vdMore(vdIdx.length);
}
function vdResults() {
  const l = vdSearch(vdIdx, vdQ);
  if (!l.length) return `<p class="sub">${vdIdx.length ? "Nessun video ne parla." : vdBusy ? "Carico l'elenco dei video…" : "Ancora nessun video letto."}</p>`;
  let h = "", last = -1;
  for (const e of l.slice(0, vdMax)) {
    if (e.lv !== last) { last = e.lv; h += `<h2 class="vd-h">${VD_LIV[e.lv][0]} ${VD_LIV[e.lv][1]} <small>${l.filter((x) => x.lv === e.lv).length}</small>
      <button type="button" class="info-b vd-why-b" data-act="vd-why" aria-expanded="false" aria-label="Spiegazione di ${VD_LIV[e.lv][1]}">i</button></h2><p class="sub vd-why" hidden>${VD_LIV[e.lv][2]}</p>`; }
    h += vdItem(e, e.hits.flatMap(([lv, w]) => w.map((p) => `<span class="chip">${VD_LIV[lv][0]} ${esc(p)}</span>`)).join(""));
  }
  return vdList(nOf(l.length, "video", "video"), h) + vdMore(l.length);
}
const vdChName = (c) => vdData?.canali?.[c.id]?.nome || c.text;
function vdChannels(t) {
  if (!t.items.length) return `<p class="sub">Ancora nessun canale: aggiungi il primo con «+ Nuovo canale» incollando il suo link.</p>`;
  return `<div class="vd-tiles">${[...t.items].sort((a, b) => vdChName(a).localeCompare(vdChName(b), "it")).map((c) => {
    const i = vdData?.canali?.[c.id], img = httpsUrl(i?.img);
    return `<button type="button" class="vd-tile" data-act="vd-info" data-id="${esc(c.id)}"><span class="vd-pic" aria-hidden="true">📺${img ? `<img class="qz-img" src="${esc(img)}" alt="" loading="lazy">` : ""}</span>
      <b>${i?.err ? "⚠ " : ""}${esc(vdChName(c))}</b></button>`;
  }).join("")}</div>`;
}
app.addEventListener("input", (e) => { if (e.target.id === "vd-q") { vdQ = e.target.value; vdMax = 100; renderVideo(); } });
Object.assign(act, {
  "vd-open"(b) { openWeb("https://www.youtube.com/watch?v=" + b.dataset.id); },
  "vd-channels"() { vdCh = true; navPush("canali"); renderVideo(); scrollTo(0, 0); },
  "vd-back"() { if (navTop === "canali") return history.back(); vdCh = false; renderVideo(); },
  "vd-info"(b) {
    const c = tr().items.find((x) => x.id === b.dataset.id), i = vdData?.canali?.[c.id];
    const stato = !i ? "In attesa della prima lettura." : [`letti ${i.letti} su ${i.tot}`, i.no ? `${i.no} non leggibili` : "", vdDate(i.quando) ? "ultima lettura " + vdDate(i.quando) : ""].filter(Boolean).join(" · ");
    dlg.innerHTML = `<form class="sheet" method="dialog"><h2>${esc(vdChName(c))}</h2><p class="sub">${esc(stato)}</p>${i?.err ? `<p class="sub vd-err">⚠ ${esc(i.err)}</p>` : ""}
      <div class="actions"><button type="button" class="text danger" data-act="vd-del" data-id="${esc(c.id)}">Togli canale</button><span class="grow"></span>
      <button type="button" class="text" data-act="close">Chiudi</button><button type="button" class="filled" data-act="vd-chan" data-id="${esc(c.id)}">↗ Apri su YouTube</button></div></form>`;
    dlg.showModal();
  },
  "vd-chan"(b) { const c = tr().items.find((x) => x.id === b.dataset.id); if (vdChan(c.url)) openWeb(c.url); },
  "vd-view"(b) { pref.vdView = b.dataset.v; savePref(); renderVideo(); },
  "vd-why"(b) { const p = b.parentElement.nextElementSibling; p.hidden = !p.hidden; b.setAttribute("aria-expanded", !p.hidden); },
  "vd-more"() { vdMax += 100; renderVideo(); },
  "vd-new"() {
    dlg.innerHTML = `<form class="sheet" method="dialog"><h2>Nuovo canale</h2>
      <label class="f"><span>Link del canale</span><input id="vde-url" inputmode="url" placeholder="https://www.youtube.com/@…" autocomplete="off"></label>
      <div class="actions"><span class="grow"></span><button type="button" class="text" data-act="close">Annulla</button><button class="filled" data-act="vd-save">Aggiungi</button></div></form>`;
    dlg.showModal();
  },
  "vd-save"() {
    const t = tr(), url = vdChan($("#vde-url").value);
    if (!url) return ask("Incolla il link di un canale YouTube (per esempio https://www.youtube.com/@nomecanale), non quello di un singolo video.", { cancel: null });
    if (t.items.some((c) => c.url.toLowerCase() === url.toLowerCase())) return ask("Questo canale c'è già.", { cancel: null });
    t.items.push({ id: uid(), text: vdName(url), url, u: Date.now() });
    persist(); dlg.close(); renderVideo(); toast("Aggiunto ✓");
  },
  async "vd-del"(b) {
    const t = tr(), c = t.items.find((x) => x.id === b.dataset.id);
    if (!(await ask(`Togliere il canale "${vdData?.canali?.[c.id]?.nome || c.text}"? Alla prossima lettura spariscono anche i suoi video.`, { ok: "Togli" }))) return;
    todoDel(t, [c.id]); persist(); dlg.close(); renderVideo();
  },
});

/* ---------- Pokémon: i voti dati ai Pokémon con gli amici (tracker type "pokemon", id "pokemon") ----------
   people: [{id, name}] + peopleU (blocco unico), items: {id, n (nome), g (generazione 1–9), o (posizione), dex (numero del Pokédex, per l'immagine), v: {id amico: voto}, u}.
   Storico da importa-pokemon.py (foglio "voti" di cazzi pokemon.xlsx, id fissi pk-<posizione>). Immagini da PokeAPI (solo collegate). */
let pkQ = "", pkMore = 100; // ricerca; quanti se ne vedono nell'elenco
const PK_GEN = ["Prima", "Seconda", "Terza", "Quarta", "Quinta", "Sesta", "Settima", "Ottava", "Nona", "Decima"];
const PK_LAST = [151, 251, 386, 493, 649, 721, 809, 905, 1025]; // ultimo numero del Pokédex di ogni generazione (dopo: la decima)
const pkGenOf = (dex) => { const k = PK_LAST.findIndex((x) => dex <= x); return k < 0 ? PK_LAST.length + 1 : k + 1; };
/* Nomi dei Pokémon (inglese e italiano) da PokeAPI: stesso file di importa-pokemon.py, si aggiorna quando escono Pokémon nuovi.
   Copia sul dispositivo in localStorage "fulltrak-pokedex" {t, l: [[numero, inglese, italiano]]}, riletta dopo 30 giorni o col pulsante. */
const PK_CSV = "https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv/pokemon_species_names.csv";
let pkDexL = (() => { try { return JSON.parse(localStorage.getItem("fulltrak-pokedex")) || null; } catch { return null; } })();
async function pkDexLoad(force) {
  if (!force && pkDexL && Date.now() - pkDexL.t < 7 * 864e5) return pkDexL.l;
  const r = await fetch(PK_CSV, { cache: "no-cache" }); if (!r.ok) throw new Error("PokeAPI: " + r.status);
  const m = new Map();
  for (const [id, lang, name] of csvRows(await r.text()).slice(1)) if (lang === "9" || lang === "8") { const x = m.get(+id) || [+id, "", ""]; x[lang === "9" ? 1 : 2] = name; m.set(+id, x); }
  pkDexL = { t: Date.now(), l: [...m.values()].filter((x) => x[0] > 0 && x[1]).sort((a, b) => a[0] - b[0]) };
  localStorage.setItem("fulltrak-pokedex", JSON.stringify(pkDexL)); return pkDexL.l;
}
const pkKey = (s) => String(s).normalize("NFKD").replace(/[^a-z0-9♂♀]/gi, "").toLowerCase();
const pkFind = (name) => pkDexL?.l.find((x) => pkKey(x[1]) === pkKey(name) || pkKey(x[2]) === pkKey(name));
const pkMatch = (name) => pkFind(name) || name.split(/[\s/]+/).map(pkFind).find(Boolean); // forme: «Charizard Mega X» → Charizard
const pkIdTxt = (dex, g) => `${dex ? "N. " + dex + " del Pokédex · " : ""}${g ? PK_GEN[g - 1] + " generazione" : ""}`;
const pkFixed = (t, i) => !!i.dex && !!pkDexL?.l.some((x) => x[0] === i.dex) && !t.items.some((x) => x !== i && x.dex === i.dex); // unico del suo numero nel Pokédex: non si toglie
const pkNamesHtml = () => (pkDexL?.l || []).map((x) => `<option value="${esc(x[1])}">${x[2] && x[2] !== x[1] ? `<option value="${esc(x[2])}">` : ""}`).join("");
const pkTab = () => (["stat", "cards"].includes(pref.pkTab) ? pref.pkTab : "list");
const pkVotes = (t, i) => t.people.map((p) => i.v?.[p.id]).filter((x) => Number.isFinite(x));
const pkMean = (l) => (l.length ? l.reduce((s, x) => s + x, 0) / l.length : null);
const pkAvg = (t, i) => pkMean(pkVotes(t, i));
const pkDiv = (t, i) => { const l = pkVotes(t, i), m = pkMean(l); return l.length < 3 ? 0 : Math.sqrt(pkMean(l.map((x) => (x - m) ** 2))); }; // quanto non sono d'accordo
const pkNum = (x, d = 1) => (x == null ? "–" : x.toLocaleString("it-IT", { minimumFractionDigits: d, maximumFractionDigits: d }));
const pkImg = (i, big) => (i.dex > 0 ? `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${big ? "other/official-artwork/" : ""}${i.dex}.png` : "");
const pkCls = (a) => (a == null ? "" : a >= 8 ? "good" : a >= 6 ? "mid" : "bad");
const pkPic = (i, cls = "pk-img") => `<span class="${cls}" ${pkImg(i) ? `data-act="pk-zoom" data-id="${esc(i.id)}" title="Ingrandisci"` : ""}>${pkImg(i) ? `<img src="${esc(pkImg(i))}" alt="" loading="lazy">` : ""}</span>`;
const pkSort = (t) => { const s = pref.pkSort || "num"; return s.startsWith("p:") && !t.people.some((p) => "p:" + p.id === s) ? "num" : s; };
// Filtri dell'elenco (pref.pkF): m = media (8 | 6 | 0 | none), p = "y:<amico>" votati da / "n:<amico>" da votare, k = base | form
const PK_FORM = /\b(mega|gigantamax|gmax|alola|alolan|galar|galarian|hisui|hisuian|paldea|paldean|forma|forme|form|origin|primal|archeo)\b/i;
const pkF = (t) => { const f = { m: "", p: "", k: "", ...(pref.pkF || {}) }; if (f.p && !t.people.some((p) => p.id === f.p.slice(2))) f.p = ""; return f; };
function pkFilt(t, i, f) {
  const a = pkAvg(t, i);
  if (f.m && !(f.m === "none" ? a == null : a != null && (f.m === "8" ? a >= 8 : f.m === "6" ? a >= 6 && a < 8 : a < 6))) return false;
  if (f.p && Number.isFinite(i.v?.[f.p.slice(2)]) !== (f.p[0] === "y")) return false;
  return !f.k || PK_FORM.test(i.n) === (f.k === "form");
}
function pokemonCard(t) {
  const seen = new Set(), top = t.items.filter((i) => pkVotes(t, i).length >= 3).sort((a, b) => pkAvg(t, b) - pkAvg(t, a)).filter((i) => i.dex && !seen.has(i.dex) && seen.add(i.dex)).slice(0, 4); // forme dello stesso Pokémon: una volta
  const all = pkMean(t.items.flatMap((i) => pkVotes(t, i)));
  return `<span class="card-covers pk-covers">${top.map((i) => pkImg(i) ? `<img src="${esc(pkImg(i))}" alt="" loading="lazy">` : "").join("") || tile("#e53935", "⚡", t.items.length, "Pokémon")}</span>
    ${cardTxt(t)}`;
}
/* Tutto il Pokédex di PokeAPI è nell'elenco (chiesto il 21/12/2026): all'apertura della sezione (una volta per sessione, elenco riletto
   ogni 7 giorni) le specie che mancano si aggiungono da sole, senza voti, con id fisso pk-d<numero> (niente doppioni tra dispositivi). */
let pkAutoDone = false;
async function pkAuto() {
  if (pkAutoDone) return; pkAutoDone = true;
  try {
    const l = await pkDexLoad(), t = db.trackers.find((x) => x.type === "pokemon"), have = new Set(t.items.map((i) => i.dex));
    const add = l.filter((x) => !have.has(x[0]) && !t.items.some((i) => i.id === "pk-d" + x[0]));
    if (!add.length) return;
    let o = Math.max(0, ...t.items.map((i) => i.o || 0)); const now = Date.now();
    for (const x of add) { delete t.deleted["pk-d" + x[0]]; t.items.push({ id: "pk-d" + x[0], n: x[1], g: Math.min(pkGenOf(x[0]), PK_GEN.length), o: ++o, dex: x[0], v: {}, u: now }); }
    persist(); if (tr()?.type === "pokemon") renderPokemon();
    toast(add.length === 1 ? `Aggiunto ${add[0][1]} dal Pokédex` : `Aggiunti ${add.length} Pokémon dal Pokédex`);
  } catch { pkAutoDone = false; } // senza internet: si riprova alla prossima apertura
}
function renderPokemon() {
  const t = tr(), tab = pkTab();
  pkAuto();
  if (!$("#pkin")) app.innerHTML = `<header class="bar"><button class="pill" data-act="home" aria-label="Torna a FullTrak">←<span class="pill-t"> FullTrak</span></button>
      <h1>${esc(t.name)}</h1><span id="sync">${syncHtml()}</span>
      <button type="button" class="icon-btn" data-act="track-look" title="Aspetto di questo tracciamento">🎨</button></header><main class="wrap"><div id="pkin"></div></main>`;
  $("#sync").innerHTML = syncHtml();
  const tabBtn = (k, l) => `<button type="button" role="tab" class="${tab === k ? "on" : ""}" aria-selected="${tab === k}" data-act="pk-tab" data-v="${k}">${l}</button>`;
  const g = pref.pkG || 0, inG = (i) => !g || i.g === g;
  const gChips = `<div class="fchips" role="group" aria-label="Generazione">${[0, ...new Set(t.items.map((i) => i.g).filter(Boolean))].sort((a, b) => a - b).map((k) => `<button type="button" class="fchip ${g === k ? "on" : ""}" aria-pressed="${g === k}" data-act="pk-g" data-v="${k}">${k ? k + "ª gen." : "Tutte"}</button>`).join("")}</div>`;
  let body;
  if (tab === "cards") body = pcBody();
  else if (tab === "list") {
    const q = pkQ.trim().toLowerCase(), s = pkSort(t), pid = s.startsWith("p:") ? s.slice(2) : "";
    const key = { avg: (i) => -(pkAvg(t, i) ?? -99), low: (i) => pkAvg(t, i) ?? 99, div: (i) => -pkDiv(t, i), agree: (i) => (pkVotes(t, i).length < 3 ? 99 : pkDiv(t, i)), num: (i) => i.o || 1e9, numd: (i) => -(i.o || 0),
      many: (i) => -pkVotes(t, i).length, few: (i) => pkVotes(t, i).length, az: () => 0, za: () => 0 }[s] || ((i) => -(i.v?.[pid] ?? -99));
    const byName = s === "az" ? 1 : s === "za" ? -1 : 0, f = pkF(t);
    const l = t.items.filter((i) => inG(i) && (!q || i.n.toLowerCase().includes(q)) && pkFilt(t, i, f)).map((i) => [key(i), i])
      .sort((a, b) => a[0] - b[0] || byName * a[1].n.localeCompare(b[1].n, "it") || (a[1].o || 0) - (b[1].o || 0)).map(([, i]) => i);
    const opts = [["num", "Numero"], ["numd", "Numero (dal più alto)"], ["az", "Nome A → Z"], ["za", "Nome Z → A"], ["avg", "Media più alta"], ["low", "Media più bassa"],
      ["div", "Più discussi"], ["agree", "Più d'accordo"], ["many", "Più voti"], ["few", "Meno voti"], ...t.people.map((p) => ["p:" + p.id, "Voto di " + p.name])];
    const sel = (k, label, l2) => `<select class="num" data-pk-f="${k}" aria-label="${label}">${l2.map(([v, n]) => `<option value="${esc(v)}" ${f[k] === v ? "selected" : ""}>${esc(n)}</option>`).join("")}</select>`;
    const filters = `<div class="pk-filters">${sel("m", "Media", [["", "Tutte le medie"], ["8", "Media da 8 in su"], ["6", "Media da 6 a 8"], ["0", "Media sotto 6"], ["none", "Senza voti"]])}
      ${sel("p", "Amico", [["", "Tutti gli amici"], ...t.people.flatMap((p) => [["y:" + p.id, "Votati da " + p.name], ["n:" + p.id, "Da votare per " + p.name]])])}
      ${sel("k", "Forme", [["", "Base e forme"], ["base", "Solo base"], ["form", "Solo forme (Mega, regionali…)"]])}
      ${f.m || f.p || f.k ? `<button type="button" class="text small" data-act="pk-fclear">Togli i filtri</button>` : ""}</div>`;
    body = `<form class="todo-add" autocomplete="off" onsubmit="return false"><input id="pk-q" class="search" type="search" placeholder="Cerca un Pokémon…" aria-label="Cerca un Pokémon" value="${esc(pkQ)}">
        <select id="pk-sort" class="num" aria-label="Ordina">${opts.map(([k, n]) => `<option value="${esc(k)}" ${s === k ? "selected" : ""}>${esc(n)}</option>`).join("")}</select>
        <button type="button" class="filled" data-act="pk-new">+ Nuovo</button><button type="button" class="tonal" data-act="pk-people">Amici</button></form>${gChips}
${filters}
      <p class="sub">${l.length} Pokémon</p>
      <ol class="pays pk-list">${l.slice(0, pkMore).map((i) => { const a = pkAvg(t, i);
        return `<li><button type="button" class="pay pk-row" data-act="pk-edit" data-id="${esc(i.id)}">${pkPic(i)}
          <span class="pay-w"><b>${esc(i.n)}</b><small>${i.g ? i.g + "ª gen." : ""}${i.dex ? " · n. " + i.dex : ""}</small>
          <span class="pk-votes">${t.people.filter((p) => Number.isFinite(i.v?.[p.id])).map((p) => `<span class="${p.id === pid ? "on" : ""}">${esc(p.name)} <b>${pkNum(i.v[p.id])}</b></span>`).join("")}</span></span>
          <span class="pk-avg ${pkCls(a)}" title="Media">${pkNum(a)}</span></button></li>`; }).join("") || `<li class="sub">Nessun Pokémon${q ? " con questo nome" : ""}.</li>`}</ol>
      ${l.length > pkMore ? `<p><button type="button" class="tonal" data-act="pk-more">Mostra altri (${l.length - pkMore})</button></p>` : ""}`;
  } else {
    const avgOf = (items, p) => pkMean(items.flatMap((i) => (p ? (Number.isFinite(i.v?.[p.id]) ? [i.v[p.id]] : []) : pkVotes(t, i))));
    const rows = [...PK_GEN.map((n, k) => [`${k + 1}ª`, t.items.filter((i) => i.g === k + 1)]), ["Tutte", t.items]];
    const voted = t.items.filter((i) => inG(i) && pkVotes(t, i).length >= 3);
    const top = (l, f, v) => `<ol class="pays pk-top">${l.map((i) => `<li><button type="button" class="pay pk-row" data-act="pk-edit" data-id="${esc(i.id)}">${pkPic(i)}<span class="pay-w"><b>${esc(i.n)}</b><small>${pkVotes(t, i).length} voti${v ? " · " + v(i) : ""}</small></span>
      <span class="pk-avg ${pkCls(f(i))}">${pkNum(f(i))}</span></button></li>`).join("")}</ol>`;
    const by = (f) => [...voted].sort((a, b) => f(a) - f(b));
    body = `<h3 class="td-cat">Media dei voti per generazione</h3>
      <div class="pk-tab-w"><table class="pk-tab"><thead><tr><th>Gen.</th>${t.people.map((p) => `<th>${esc(p.name)}</th>`).join("")}<th>Tutti</th></tr></thead>
        <tbody>${rows.map(([n, items]) => `<tr class="${n === "Tutte" ? "tot" : ""}"><th>${n}</th>${[...t.people, null].map((p) => { return `<td>${pkNum(avgOf(items, p), 2)}</td>`; }).join("")}</tr>`).join("")}
        <tr class="cnt"><th>Voti</th>${t.people.map((p) => `<td>${t.items.filter((i) => Number.isFinite(i.v?.[p.id])).length}</td>`).join("")}<td>${t.items.reduce((s, i) => s + pkVotes(t, i).length, 0)}</td></tr></tbody></table></div>
      ${gChips}
      <h3 class="td-cat">I più amati</h3>${top(by((i) => -pkAvg(t, i)).slice(0, 10), (i) => pkAvg(t, i))}
      <h3 class="td-cat">I meno amati</h3>${top(by((i) => pkAvg(t, i)).slice(0, 10), (i) => pkAvg(t, i))}
      <h3 class="td-cat">I più discussi <small>(voti più lontani tra loro)</small></h3>${top(by((i) => -pkDiv(t, i)).slice(0, 10), (i) => pkAvg(t, i), (i) => { const l = pkVotes(t, i); return `da ${pkNum(Math.min(...l))} a ${pkNum(Math.max(...l))}`; })}`;
  }
  const ae = document.activeElement, fid = ["pk-q", "pc-q"].includes(ae?.id) ? ae.id : null, f = fid && ae.selectionStart;
  $("#pkin").innerHTML = `<div class="seg cibo-tabs" role="tablist">${tabBtn("list", "📋 Voti")}${tabBtn("cards", "🃏 Carte")}${tabBtn("stat", "📊 Statistiche")}</div>${body}`;
  if (fid && $("#" + fid)) { const q = $("#" + fid); q.focus(); q.setSelectionRange(f, f); }
}
app.addEventListener("input", (e) => { if (e.target.id === "pk-q") { pkQ = e.target.value; pkMore = 100; renderPokemon(); } });
app.addEventListener("change", (e) => { if (e.target.dataset.pkF) { pref.pkF = { ...pkF(tr()), [e.target.dataset.pkF]: e.target.value }; savePref(); pkMore = 100; renderPokemon(); } else if (e.target.id === "pk-sort") { pref.pkSort = e.target.value; savePref(); renderPokemon(); } });
const pkVal = (s) => { const x = String(s ?? "").trim().replace(",", "."); if (!x) return null; const n = Number(x); return Number.isFinite(n) && n >= 0 && n <= 10 ? Math.round(n * 100) / 100 : NaN; };
function pkDialog(i) {
  const t = tr();
  dlg.innerHTML = `<form class="sheet" method="dialog"><h2>${i ? esc(i.n) : "Nuovo Pokémon"}</h2>
    ${i && pkImg(i) ? `<img class="pk-big" src="${esc(pkImg(i, true))}" alt="" data-act="pk-zoom" data-id="${esc(i.id)}" title="Ingrandisci">` : ""}
    <label class="f"><span>Nome</span><input id="pk-n" data-list="pk-names" value="${esc(i?.n || pkQ.trim())}" placeholder="Scrivi e scegli dall'elenco" autocomplete="off"></label><datalist id="pk-names">${pkNamesHtml()}</datalist>
    <p class="sub pk-id" id="pk-id">${i ? pkIdTxt(i.dex, i.g) : "Qui aggiungi i Pokémon che mancano nel Pokédex (es. una forma): scrivi anche il nome del Pokémon, così prende numero e generazione."}</p>
    <h3 class="td-cat">Voti <small>(da 0 a 10, vuoto = non ha votato)</small></h3>
    <div class="pk-vote-grid">${t.people.map((p) => `<label class="f"><span>${esc(p.name)}</span><input class="pk-v" data-p="${esc(p.id)}" inputmode="decimal" value="${Number.isFinite(i?.v?.[p.id]) ? esc(pkNum(i.v[p.id], 1).replace(",0", "")) : ""}" autocomplete="off"></label>`).join("") || `<p class="sub">Aggiungi prima gli amici con «Amici».</p>`}</div>
    <div class="actions">${i && !pkFixed(t, i) ? `<button type="button" class="text danger" data-act="pk-del" data-id="${esc(i.id)}">Elimina</button>` : ""}<span class="grow"></span>
      <button type="button" class="text" data-act="close">Annulla</button><button type="button" class="filled" data-act="pk-save" data-id="${esc(i?.id || "")}">Salva</button></div></form>`;
  dlg.showModal();
  if (!pkDexL?.l.length || Date.now() - pkDexL.t > 7 * 864e5) pkDexLoad().then(() => { const l = dlg.querySelector("#pk-names"); if (l) l.innerHTML = pkNamesHtml(); }).catch(() => {}); // senza internet: si scrive a mano
}
// Nome scelto dall'elenco del Pokédex: numero e generazione si mettono da soli
dlg.addEventListener("change", (e) => {
  if (e.target.id !== "pk-n") return;
  if (dlg.querySelector('[data-act="pk-save"]')?.dataset.id) return; // Pokémon già in elenco: numero e generazione non cambiano
  const x = pkMatch(e.target.value); $("#pk-id").textContent = x ? pkIdTxt(x[0], pkGenOf(x[0])) : "Non è nel Pokédex: si salva senza numero e senza generazione.";
});
let pkPeople = null; // bozza della finestra Amici
function renderPkPeople() {
  dlg.innerHTML = `<form class="sheet" method="dialog"><h2>Amici</h2><p class="sub">Chi dà i voti. Togliendo un amico i suoi voti non si vedono più.</p>
    ${pkPeople.map((p, k) => `<div class="ml-r pk-pr"><input class="num" data-pk-p="${k}" value="${esc(p.name)}" placeholder="Nome" aria-label="Nome dell'amico ${k + 1}" autocomplete="off">
      <button type="button" class="x" data-act="pk-p-del" data-i="${k}" aria-label="Togli ${esc(p.name)}">×</button></div>`).join("")}
    <div><button type="button" class="tonal small" data-act="pk-p-add">+ Amico</button></div>
    <div class="actions"><span class="grow"></span><button type="button" class="text" data-act="close">Annulla</button><button type="button" class="filled" data-act="pk-p-save">Salva</button></div></form>`;
}
dlg.addEventListener("input", (e) => { if (pkPeople && e.target.dataset.pkP) pkPeople[+e.target.dataset.pkP].name = e.target.value; });
dlg.addEventListener("close", () => { pkPeople = null; });
Object.assign(act, {
  "pk-tab"(b) { pref.pkTab = b.dataset.v; savePref(); renderPokemon(); },
  "pk-g"(b) { pref.pkG = +b.dataset.v || 0; savePref(); pkMore = 100; renderPokemon(); },
  "pk-zoom"(b) { // immagine grande sopra tutto (Pokémon: data-id; carta: data-src + data-title): si chiude con «Chiudi», toccandola, con Esc o con Indietro
    const i = b.dataset.id && pkT().items.find((x) => x.id === b.dataset.id), src = i ? pkImg(i, true) : httpsUrl(b.dataset.src), title = i ? i.n : b.dataset.title || "", z = $("#zoom");
    if (!src) return;
    z.innerHTML = `<form class="sheet pk-zoom" method="dialog"><h2>${esc(title)}</h2><button class="pk-zoom-img ${i ? "" : "pc-zoom"}" value="ok" aria-label="Chiudi"><img src="${esc(src)}" alt="${esc(title)}"></button>
      <div class="actions"><span class="grow"></span><button class="filled" value="ok">Chiudi</button></div></form>`;
    z.showModal();
  },
  "pk-fclear"() { pref.pkF = {}; savePref(); renderPokemon(); },
  "pk-more"() { pkMore += 200; renderPokemon(); },
  "pk-new"() { pkDialog(null); },
  "pk-edit"(b) { pkDialog(tr().items.find((x) => x.id === b.dataset.id)); },
  "pk-save"(b) {
    const t = tr(), n = $("#pk-n").value.trim(), v = {}, old = b.dataset.id && t.items.find((x) => x.id === b.dataset.id);
    if (!n) return ask("Scrivi il nome.", { cancel: null });
    const m = old ? null : pkMatch(n); // numero e generazione: dal Pokédex per i nuovi, fissi per quelli già in elenco
    if (!old && pkFind(n) && t.items.some((x) => x.dex === pkFind(n)[0] && pkKey(x.n) === pkKey(n))) return ask(`${n} c'è già nell'elenco.`, { cancel: null });
    for (const x of dlg.querySelectorAll(".pk-v")) { const y = pkVal(x.value); if (Number.isNaN(y)) return ask(`Il voto di ${t.people.find((p) => p.id === x.dataset.p)?.name} dev'essere un numero da 0 a 10.`, { cancel: null }); if (y != null) v[x.dataset.p] = y; }
    const keep = old ? Object.fromEntries(Object.entries(old.v || {}).filter(([k]) => !t.people.some((p) => p.id === k))) : {}; // voti di amici tolti: restano
    const o = { n, ...(old ? {} : m ? { dex: m[0], g: Math.min(pkGenOf(m[0]), PK_GEN.length) } : { dex: 0, g: 0 }), v: { ...keep, ...v }, u: Date.now() };
    if (old) Object.assign(old, o); else { t.items.push({ id: uid(), o: Math.max(0, ...t.items.map((x) => x.o || 0)) + 1, ...o }); pkQ = ""; }
    persist(); dlg.close(); renderPokemon(); toast(old ? "Salvato ✓" : "Aggiunto ✓");
  },
  async "pk-del"(b) {
    const t = tr(), i = t.items.find((x) => x.id === b.dataset.id);
    if (pkFixed(t, i)) return ask(`${i.n} è nel Pokédex e resta nell'elenco: puoi solo cancellarne i voti.`, { cancel: null });
    if (!(await ask(`Togliere "${i.n}" e i suoi voti?`, { ok: "Togli" }))) return;
    todoDel(t, [i.id]); persist(); dlg.close(); renderPokemon();
  },
  "pk-people"() { pkPeople = tr().people.map((p) => ({ ...p })); renderPkPeople(); dlg.showModal(); },
  "pk-p-add"() { pkPeople.push({ id: uid(), name: "" }); renderPkPeople(); dlg.querySelector(`[data-pk-p="${pkPeople.length - 1}"]`)?.focus(); },
  async "pk-p-del"(b) {
    const k = +b.dataset.i, p = pkPeople[k];
    if (p.name.trim() && !(await ask(`Togliere ${p.name.trim()}? I suoi voti non si vedranno più.`, { ok: "Togli" }))) return;
    pkPeople.splice(k, 1); renderPkPeople();
  },
  "pk-p-save"() {
    const t = tr(), l = pkPeople.map((p) => ({ ...p, name: p.name.trim() })).filter((p) => p.name);
    if (new Set(l.map((p) => p.name.toLowerCase())).size < l.length) return ask("Ci sono due amici con lo stesso nome.", { cancel: null });
    t.people = l; t.peopleU = Date.now(); persist(); dlg.close(); renderPokemon(); toast("Salvato ✓");
  },
});

/* ---------- Carte Pokémon: la carta preferita di ogni amico per ogni Pokémon (tracker type "pkcarte", id "pkcarte") ----------
   Pokémon e amici sono quelli della sezione Pokémon (pkT()). items: {id: "c-<id del Pokémon>", pk: id del Pokémon, c: {id amico: {img, tid?, n?, set?}}, u}.
   Carte da TCGdex (api.tcgdex.net, gratis, senza chiave, aperta: carte per numero del Pokédex, set in ordine di uscita) oppure link di un'immagine.
   Storico: importa-pokemon.py (foglio "carte": =image("link") per amico). */
const pkT = () => db.trackers.find((x) => x.type === "pokemon"), pcT = () => db.trackers.find((x) => x.type === "pkcarte");
const TCG = "https://api.tcgdex.net/v2/en";
let pcQ = "", pcMore = 60, pcDraft = null; // ricerca, quanti in elenco, bozza della finestra
const pcCards = new Map(); // carte di TCGdex per Pokémon (per sessione)
let pcSets = (() => { try { return JSON.parse(localStorage.getItem("fulltrak-tcgsets")) || null; } catch { return null; } })(); // {t, l: [[id, nome]]} in ordine di uscita
const pcOf = (t, pk) => t.items.find((x) => x.pk === pk);
const pcImg = (c) => httpsUrl(c?.img) || "";
async function pcSetsLoad() {
  if (pcSets && Date.now() - pcSets.t < 7 * 864e5) return pcSets.l;
  const r = await fetch(TCG + "/sets"); if (!r.ok) throw new Error("TCGdex: " + r.status);
  pcSets = { t: Date.now(), l: (await r.json()).map((s) => [s.id, s.name]) }; localStorage.setItem("fulltrak-tcgsets", JSON.stringify(pcSets)); return pcSets.l;
}
// Tutte le carte di un Pokémon (per numero del Pokédex, o per nome se non ce l'ha), dalla più nuova; senza immagine non si possono scegliere
async function pcLoad(p) {
  const k = p.dex ? "d" + p.dex : "n" + p.n;
  if (!pcCards.has(k)) {
    const [sets, r] = await Promise.all([pcSetsLoad(), fetch(TCG + "/cards?" + (p.dex ? "dexId=eq:" + p.dex : "name=" + encodeURIComponent(p.n.split(" ")[0])))]);
    if (!r.ok) throw new Error("TCGdex: " + r.status);
    const pos = new Map(sets.map(([id], i) => [id, i])), name = new Map(sets);
    pcCards.set(k, (await r.json()).filter((c) => c.image).map((c) => { const set = c.id.slice(0, c.id.length - String(c.localId).length - 1);
      return { tid: c.id, n: c.name, set: name.get(set) || set, num: c.localId, img: c.image + "/high.webp", lo: c.image + "/low.webp", o: pos.get(set) ?? -1, pocket: c.image.includes("/tcgp/") }; }).sort((a, b) => b.o - a.o));
  }
  return pcCards.get(k);
}
function pcBody() { // scheda «🃏 Carte» della sezione Pokémon
  const t = pcT(), P = pkT();
  const g = pref.pcG || 0, q = pcQ.trim().toLowerCase(), f = P.people.some((p) => p.id === (pref.pcF || "").slice(2)) ? pref.pcF : "";
  const has = (p, i) => !!pcImg(pcOf(t, p.id)?.c?.[i]);
  const l = P.items.filter((p) => (!g || p.g === g) && (!q || p.n.toLowerCase().includes(q)) && (!f || has(p, f.slice(2)) === (f[0] === "y")))
    .sort((a, b) => (a.o || 1e9) - (b.o || 1e9));
  const cnt = (id) => t.items.filter((i) => P.items.some((p) => p.id === i.pk) && pcImg(i.c?.[id])).length;
  const gs = [0, ...new Set(P.items.map((i) => i.g).filter(Boolean))].sort((a, b) => a - b);
  return `<form class="todo-add" autocomplete="off" onsubmit="return false"><input id="pc-q" class="search" type="search" placeholder="Cerca un Pokémon…" aria-label="Cerca un Pokémon" value="${esc(pcQ)}">
      <select id="pc-f" class="num" aria-label="Amico"><option value="">Tutti</option>${P.people.flatMap((p) => [["y:" + p.id, `Con la carta di ${p.name} (${cnt(p.id)})`], ["n:" + p.id, `Senza la carta di ${p.name}`]])
        .map(([v, n]) => `<option value="${esc(v)}" ${f === v ? "selected" : ""}>${esc(n)}</option>`).join("")}</select></form>
    <div class="fchips" role="group" aria-label="Generazione">${gs.map((k) => `<button type="button" class="fchip ${g === k ? "on" : ""}" aria-pressed="${g === k}" data-act="pc-g" data-v="${k}">${k ? k + "ª gen." : "Tutte"}</button>`).join("")}</div>
    <p class="sub">${l.length} Pokémon</p>
    <ol class="pays pc-list">${l.slice(0, pcMore).map((p) => { const c = pcOf(t, p.id)?.c || {}, who = P.people.filter((x) => pcImg(c[x.id]));
      return `<li><button type="button" class="pay pc-row" data-act="pc-edit" data-id="${esc(p.id)}">${pkPic(p)}<span class="pay-w"><b>${esc(p.n)}</b>
        ${who.length ? `<span class="pc-cards">${who.map((x) => `<span class="pc-card" data-act="pk-zoom" data-src="${esc(c[x.id].img)}" data-title="${esc(`${p.n} · ${x.name}`)}"><img src="${esc(pcImg(c[x.id]))}" alt="" loading="lazy"><small>${esc(x.name)}</small></span>`).join("")}</span>`
        : `<small>Nessuna carta scelta</small>`}</span></button></li>`; }).join("") || `<li class="sub">Nessun Pokémon.</li>`}</ol>
    ${l.length > pcMore ? `<p><button type="button" class="tonal" data-act="pc-more">Mostra altri (${l.length - pcMore})</button></p>` : ""}`;
}
app.addEventListener("input", (e) => { if (e.target.id === "pc-q") { pcQ = e.target.value; pcMore = 60; renderPokemon(); } });
app.addEventListener("change", (e) => { if (e.target.id === "pc-f") { pref.pcF = e.target.value; savePref(); pcMore = 60; renderPokemon(); } });
// Finestra del Pokémon: una carta per amico; «Scegli» apre le carte di TCGdex (o un link). Si salva solo con «Salva».
function renderPcDialog() {
  const d = pcDraft, P = pkT(), p = P.items.find((x) => x.id === d.pk);
  if (d.pick) {
    const who = P.people.find((x) => x.id === d.pick)?.name || "", kind = pref.pcKind || "", all = Array.isArray(d.cards) ? d.cards : [];
    const cards = all.filter((c) => !kind || c.pocket === (kind === "pocket")), seg = (k, n) => `<button type="button" class="${kind === k ? "on" : ""}" data-act="pc-kind" data-v="${k}">${n}</button>`;
    const grid = d.cards === null ? `<p class="sub">Carico le carte da TCGdex…</p>` : d.cards === "err" ? `<p class="sub">Non riesco a leggere le carte da TCGdex (serve internet). Puoi incollare il link di un'immagine qui sotto.</p>`
      : cards.length ? `<div class="pc-grid">${cards.map((c) => `<button type="button" class="pc-pick ${d.c[d.pick]?.tid === c.tid ? "on" : ""}" data-act="pc-take" data-k="${all.indexOf(c)}" title="${esc(`${c.n} · ${c.set} ${c.num}`)}">
          <img src="${esc(c.lo)}" alt="${esc(c.n)}" loading="lazy"><small>${c.pocket ? "<b>Pocket</b> · " : ""}${esc(c.set)} · ${esc(c.num)}</small></button>`).join("")}</div>` : all.length ? `<p class="sub">Nessuna carta di questo tipo.</p>` : `<p class="sub">TCGdex non ha carte per questo Pokémon: incolla il link di un'immagine qui sotto.</p>`;
    dlg.innerHTML = `<form class="sheet" method="dialog"><h2>Carta di ${esc(who)} · ${esc(p.n)}</h2>
      ${all.length ? `<div class="seg pc-kind">${seg("", "Tutte")}${seg("tcg", "Carte fisiche")}${seg("pocket", "Pocket")}</div><p class="sub">${cards.length} carte, dalla più nuova. Tocca quella preferita.</p>` : ""}${grid}
      <label class="f"><span>Oppure il link di un'immagine (https://…)</span><span class="ml-r"><input id="pc-url" class="num" inputmode="url" placeholder="https://…" autocomplete="off"><button type="button" class="tonal small" data-act="pc-url">Usa</button></span></label>
      <div class="actions"><button type="button" class="text" data-act="pc-back">← Indietro</button><span class="grow"></span></div></form>`;
    return;
  }
  dlg.innerHTML = `<form class="sheet" method="dialog"><h2>${esc(p.n)}</h2><p class="sub">La carta preferita di ognuno.</p>
    <div class="pc-slots">${P.people.map((x) => { const c = d.c[x.id];
      return `<div class="pc-slot"><b>${esc(x.name)}</b>${pcImg(c) ? `<button type="button" class="pc-big" data-act="pk-zoom" data-src="${esc(c.img)}" data-title="${esc(`${p.n} · ${x.name}`)}"><img src="${esc(pcImg(c))}" alt=""></button>
<small>${c.set ? `${c.img.includes("/tcgp/") ? "Pocket · " : ""}${esc(c.set)}${c.num ? " · " + esc(c.num) : ""}` : "&nbsp;"}</small>` : `<span class="pc-none">Nessuna</span><small>&nbsp;</small>`}
        <span class="pc-sb"><button type="button" class="tonal small" data-act="pc-choose" data-p="${esc(x.id)}">${pcImg(c) ? "Cambia" : "Scegli"}</button>${pcImg(c) ? `<button type="button" class="x" data-act="pc-clear" data-p="${esc(x.id)}" aria-label="Togli la carta di ${esc(x.name)}">×</button>` : ""}</span></div>`; }).join("")}</div>
    <div class="actions"><span class="grow"></span><button type="button" class="text" data-act="close">Annulla</button><button type="button" class="filled" data-act="pc-save">Salva</button></div></form>`;
}
Object.assign(act, {
  "pc-g"(b) { pref.pcG = +b.dataset.v || 0; savePref(); pcMore = 60; renderPokemon(); },
  "pc-more"() { pcMore += 120; renderPokemon(); },
  "pc-edit"(b) { const i = pcOf(pcT(), b.dataset.id); pcDraft = { pk: b.dataset.id, c: { ...(i?.c || {}) }, pick: null, cards: null }; renderPcDialog(); dlg.showModal(); },
  async "pc-choose"(b) {
    const d = pcDraft, p = pkT().items.find((x) => x.id === d.pk); d.pick = b.dataset.p; d.cards = null; renderPcDialog(); dlg.scrollTop = 0;
    try { const l = await pcLoad(p); if (pcDraft === d && d.pick) { d.cards = l; renderPcDialog(); } } catch { if (pcDraft === d && d.pick) { d.cards = "err"; renderPcDialog(); } }
  },
  "pc-take"(b) { const d = pcDraft, c = d.cards[+b.dataset.k]; d.c[d.pick] = { img: c.img, tid: c.tid, n: c.n, set: c.set, num: c.num }; d.pick = null; dlg.dataset.dirty = "1"; renderPcDialog(); },
  "pc-url"() {
    const v = $("#pc-url").value.trim(), u = httpsUrl(/^http:\/\//i.test(v) ? "https://" + v.slice(7) : v);
    if (!u) return ask("Incolla il link di un'immagine che inizia con https://.", { cancel: null });
    pcDraft.c[pcDraft.pick] = { img: u }; pcDraft.pick = null; dlg.dataset.dirty = "1"; renderPcDialog();
  },
  "pc-kind"(b) { pref.pcKind = b.dataset.v; savePref(); renderPcDialog(); },
  "pc-back"() { pcDraft.pick = null; renderPcDialog(); },
  async "pc-clear"(b) {
    const n = pkT().people.find((x) => x.id === b.dataset.p)?.name;
    if (!(await ask(`Togliere la carta di ${n}? (Si toglie davvero solo con «Salva».)`, { ok: "Togli" }))) return;
    delete pcDraft.c[b.dataset.p]; dlg.dataset.dirty = "1"; renderPcDialog();
  },
  "pc-save"() {
    const t = pcT(), d = pcDraft, i = pcOf(t, d.pk), c = Object.fromEntries(Object.entries(d.c).filter(([, x]) => pcImg(x)));
    if (i) Object.assign(i, { c, u: Date.now() }); else t.items.push({ id: "c-" + d.pk, pk: d.pk, c, u: Date.now() });
    persist(); dlg.close(); renderPokemon(); toast("Salvato ✓");
  },
});
dlg.addEventListener("close", () => { pcDraft = null; });

/* ---------- Stadi: le mie valutazioni degli stadi visitati (tracker type "stadi", id "stadi"; 1.14) ----------
   Tutto configurabile: groups [{id, name}] e crit [{id, name, g: id gruppo}] (blocco unico con critU, finestra «Voci»).
   items: {id, n, team, city, country, d: "AAAA-MM-GG", img?, v: {crit: voto 0–10}, c: {crit: commento}, tot: voto totale (scritto da te, come nel documento) | null, note, u}.
   Storico: importa-stadi.py (stadi.docx). */
let stQ = "", stDraft = null, stVoci = null; // ricerca, bozza della finestra dello stadio, bozza della finestra «Voci»
const stDate = (d) => (d ? d.split("-").reverse().join("/") : "");
const stCrit = (t) => t.crit.filter((c) => t.groups.some((g) => g.id === c.g)); // voci di un gruppo che esiste
const stMean = (t, i, g) => pkMean(stCrit(t).filter((c) => !g || c.g === g).map((c) => i.v?.[c.id]).filter(Number.isFinite)); // media delle voci (di un gruppo)
const stTot = (t, i) => (Number.isFinite(i.tot) ? i.tot : stMean(t, i)); // senza totale scritto: la media
const stImg = (i) => httpsUrl(i.img) || "";
function stadiCard(t) {
  const l = [...t.items].sort((a, b) => (stTot(t, b) ?? -1) - (stTot(t, a) ?? -1)), ph = l.filter(stImg).slice(0, 4);
  return `<span class="card-covers">${ph.map((i) => `<img src="${esc(stImg(i))}" alt="" loading="lazy">`).join("") || tile("#2e7d32", "🏟️", t.items.length, "Stadi")}</span>
    ${cardTxt(t)}`;
}
function renderStadi() {
  const t = tr(), tab = pref.stTab === "stat" ? "stat" : "list";
  if (!$("#stin")) app.innerHTML = `<header class="bar"><button class="pill" data-act="home" aria-label="Torna a FullTrak">←<span class="pill-t"> FullTrak</span></button>
      <h1>${esc(t.name)}</h1><span id="sync">${syncHtml()}</span>
      <button type="button" class="icon-btn" data-act="track-look" title="Aspetto di questo tracciamento">🎨</button></header><main class="wrap"><div id="stin"></div></main>`;
  $("#sync").innerHTML = syncHtml();
  const tabBtn = (k, l) => `<button type="button" role="tab" class="${tab === k ? "on" : ""}" aria-selected="${tab === k}" data-act="st-tab" data-v="${k}">${l}</button>`;
  const C = stCrit(t), row = (i, v, sub) => `<li><button type="button" class="pay st-row" data-act="st-edit" data-id="${esc(i.id)}">
      <span class="st-img">${stImg(i) ? `<img src="${esc(stImg(i))}" alt="" loading="lazy">` : "🏟️"}</span>
      <span class="pay-w"><b>${esc(i.n)}</b><small>${esc(sub ?? [i.team, i.city, i.country, stDate(i.d)].filter(Boolean).join(" · "))}</small>
      ${sub == null ? `<span class="pk-votes">${t.groups.map((g) => [g, stMean(t, i, g.id)]).filter(([, m]) => m != null).map(([g, m]) => `<span>${esc(g.name)} <b>${pkNum(m)}</b></span>`).join("")}</span>` : ""}</span>
      <span class="pk-avg ${pkCls(v)}" title="${Number.isFinite(i.tot) || sub != null ? "Voto" : "Media delle voci (manca il totale)"}">${pkNum(v)}${v != null && !Number.isFinite(i.tot) && sub == null ? "<small>≈</small>" : ""}</span></button></li>`;
  let body;
  if (tab === "list") {
    const s = ["tot", "avg", "az", "new", "old"].includes(pref.stSort) || C.some((c) => "c:" + c.id === pref.stSort) ? pref.stSort : "tot", q = stQ.trim().toLowerCase();
    const key = { tot: (i) => -(stTot(t, i) ?? -99), avg: (i) => -(stMean(t, i) ?? -99), az: () => 0, new: (i) => -(Date.parse(i.d) || 0), old: (i) => Date.parse(i.d) || 9e15 }[s] || ((i) => -(i.v?.[s.slice(2)] ?? -99));
    const l = t.items.filter((i) => !q || [i.n, i.team, i.city, i.country].join(" ").toLowerCase().includes(q)).sort((a, b) => key(a) - key(b) || a.n.localeCompare(b.n, "it"));
    const opts = [["tot", "Voto più alto"], ["avg", "Media delle voci"], ["az", "Nome A → Z"], ["new", "Visitati di recente"], ["old", "Visitati per primi"], ...C.map((c) => ["c:" + c.id, c.name])];
    body = `<form class="todo-add" autocomplete="off" onsubmit="return false"><input id="st-q" class="search" type="search" placeholder="Cerca uno stadio, una squadra, una città…" aria-label="Cerca" value="${esc(stQ)}">
        <select id="st-sort" class="num" aria-label="Ordina">${opts.map(([k, n]) => `<option value="${esc(k)}" ${s === k ? "selected" : ""}>${esc(n)}</option>`).join("")}</select>
        <button type="button" class="filled" data-act="st-new">+ Nuovo</button><button type="button" class="tonal" data-act="st-voci">Voci</button></form>
      <p class="sub">${l.length} stadi</p>
      <ol class="pays">${l.map((i) => row(i, s.startsWith("c:") ? i.v?.[s.slice(2)] ?? null : s === "avg" ? stMean(t, i) : stTot(t, i))).join("") || `<li class="sub">${q ? "Nessuno stadio con questo nome." : "Nessuno stadio: aggiungine uno con «+ Nuovo»."}</li>`}</ol>`;
  } else {
    const L = t.items, avg = (f) => pkMean(L.map(f).filter(Number.isFinite)), best = (f, dir) => L.filter((i) => Number.isFinite(f(i))).sort((a, b) => dir * (f(b) - f(a)))[0];
    const cnt = (f) => Object.entries(L.reduce((o, i) => { const k = f(i); if (k) o[k] = (o[k] || 0) + 1; return o; }, {})).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "it"));
    const chips = (l) => l.length ? `<div class="pk-votes st-cnt">${l.map(([k, n]) => `<span>${esc(k)} <b>${n}</b></span>`).join("")}</div>` : `<p class="sub">–</p>`;
    body = !L.length ? `<p class="sub">Ancora nessuno stadio.</p>` : `<p class="sub">${L.length} stadi · voto medio ${pkNum(avg((i) => stTot(t, i)), 2)}</p>
      <h3 class="td-cat">Classifica</h3><ol class="pays st-rank">${[...L].sort((a, b) => (stTot(t, b) ?? -99) - (stTot(t, a) ?? -99)).map((i) => row(i, stTot(t, i))).join("")}</ol>
      <h3 class="td-cat">Voce per voce</h3>
      <div class="pk-tab-w"><table class="pk-tab st-tab"><thead><tr><th>Voce</th><th>Media</th><th>Il migliore</th><th>Il peggiore</th></tr></thead><tbody>
        ${t.groups.map((g) => { const cs = C.filter((c) => c.g === g.id); if (!cs.length) return "";
          const gm = (i) => stMean(t, i, g.id), gb = best(gm, 1), gw = best(gm, -1);
          return `<tr class="tot"><th>${esc(g.name)}</th><td>${pkNum(avg(gm), 2)}</td><td>${gb ? esc(gb.n) + " · " + pkNum(gm(gb)) : "–"}</td><td>${gw ? esc(gw.n) + " · " + pkNum(gm(gw)) : "–"}</td></tr>` +
            cs.map((c) => { const f = (i) => i.v?.[c.id], b = best(f, 1), w = best(f, -1);
              return `<tr><th>${esc(c.name)}</th><td>${pkNum(avg(f), 2)}</td><td>${b ? esc(b.n) + " · " + pkNum(f(b)) : "–"}</td><td>${w ? esc(w.n) + " · " + pkNum(f(w)) : "–"}</td></tr>`; }).join(""); }).join("")}
      </tbody></table></div>
      <h3 class="td-cat">Paesi</h3>${chips(cnt((i) => i.country))}
      <h3 class="td-cat">Città</h3>${chips(cnt((i) => i.city))}
      <h3 class="td-cat">Visite per anno</h3>${chips(cnt((i) => i.d?.slice(0, 4)).sort((a, b) => b[0] - a[0]))}`;
  }
  const ae = document.activeElement, f = ae?.id === "st-q" ? ae.selectionStart : null;
  $("#stin").innerHTML = `<div class="seg cibo-tabs" role="tablist">${tabBtn("list", "🏟️ Stadi")}${tabBtn("stat", "📊 Statistiche")}</div>${body}`;
  if (f != null) { const q = $("#st-q"); q.focus(); q.setSelectionRange(f, f); }
}
app.addEventListener("input", (e) => { if (e.target.id === "st-q") { stQ = e.target.value; renderStadi(); } });
app.addEventListener("change", (e) => { if (e.target.id === "st-sort") { pref.stSort = e.target.value; savePref(); renderStadi(); } });
function stDialog(i) {
  const t = tr(), C = stCrit(t), val = (x) => (Number.isFinite(x) ? esc(pkNum(x, 1).replace(",0", "")) : "");
  const fld = (k, label, ph = "") => `<label class="f"><span>${label}</span><input data-st="${k}" value="${esc(i?.[k] || "")}" placeholder="${ph}" autocomplete="off"></label>`;
  dlg.innerHTML = `<form class="sheet" method="dialog"><h2>${i ? esc(i.n) : "Nuovo stadio"}</h2>
    ${i && stImg(i) ? `<img class="st-big" src="${esc(stImg(i))}" alt="" data-act="pk-zoom" data-src="${esc(stImg(i))}" data-title="${esc(i.n)}" title="Ingrandisci">` : ""}
    ${fld("n", "Nome")}<div class="st-2">${fld("team", "Squadra")}${fld("city", "Città")}${fld("country", "Paese")}
    <label class="f"><span>Visitato il</span><input type="date" data-st="d" value="${esc(i?.d || "")}"></label></div>
    ${fld("img", "Foto (link https://…)", "https://…")}
    ${t.groups.map((g) => { const cs = C.filter((c) => c.g === g.id); return cs.length ? `<h3 class="td-cat">${esc(g.name)}</h3>${cs.map((c) => `<div class="st-v">
      <label class="f"><span>${esc(c.name)}</span><input class="pk-v" data-v="${esc(c.id)}" inputmode="decimal" value="${val(i?.v?.[c.id])}" placeholder="0–10" autocomplete="off"></label>
      <label class="f"><span>Commento</span><textarea data-c="${esc(c.id)}" rows="2">${esc(i?.c?.[c.id] || "")}</textarea></label></div>`).join("")}` : ""; }).join("")}
    <h3 class="td-cat">Totale</h3><div class="st-v"><label class="f"><span>Voto totale</span><input class="pk-v" data-st="tot" inputmode="decimal" value="${val(i?.tot)}" placeholder="0–10" autocomplete="off"></label>
      <label class="f"><span>Note</span><textarea data-st="note" rows="2">${esc(i?.note || "")}</textarea></label></div>
    <div class="actions">${i ? `<button type="button" class="text danger" data-act="st-del" data-id="${esc(i.id)}">Elimina</button>` : ""}<span class="grow"></span>
      <button type="button" class="text" data-act="close">Annulla</button><button type="button" class="filled" data-act="st-save" data-id="${esc(i?.id || "")}">Salva</button></div></form>`;
  dlg.showModal();
}
function renderStVoci() {
  const d = stVoci;
  dlg.innerHTML = `<form class="sheet" method="dialog"><h2>Voci</h2><p class="sub">I gruppi e le voci da votare. Togliendo una voce i suoi voti non si vedono più.</p>
    ${d.groups.map((g, gi) => `<div class="st-grp"><div class="ml-r"><input class="num" data-sv="g.${gi}" value="${esc(g.name)}" placeholder="Nome del gruppo" aria-label="Nome del gruppo ${gi + 1}" autocomplete="off">
        <button type="button" class="x" data-act="st-v-up" data-k="g.${gi}" aria-label="Sposta su ${esc(g.name)}" ${gi ? "" : "disabled"}>↑</button>
        <button type="button" class="x" data-act="st-v-del" data-k="g.${gi}" aria-label="Togli il gruppo ${esc(g.name)}">×</button></div>
      ${d.crit.map((c, ci) => [c, ci]).filter(([c]) => c.g === g.id).map(([c, ci], k) => `<div class="ml-r st-ci"><input class="num" data-sv="c.${ci}" value="${esc(c.name)}" placeholder="Nome della voce" aria-label="Voce ${k + 1} di ${esc(g.name)}" autocomplete="off">
        <button type="button" class="x" data-act="st-v-up" data-k="c.${ci}" aria-label="Sposta su ${esc(c.name)}" ${k ? "" : "disabled"}>↑</button>
        <button type="button" class="x" data-act="st-v-del" data-k="c.${ci}" aria-label="Togli ${esc(c.name)}">×</button></div>`).join("")}
      <div class="st-ci"><button type="button" class="tonal small" data-act="st-v-add" data-g="${esc(g.id)}">+ Voce</button></div></div>`).join("")}
    <div><button type="button" class="tonal small" data-act="st-v-addg">+ Gruppo</button></div>
    <div class="actions"><span class="grow"></span><button type="button" class="text" data-act="close">Annulla</button><button type="button" class="filled" data-act="st-v-save">Salva</button></div></form>`;
}
dlg.addEventListener("input", (e) => { const k = e.target.dataset.sv; if (stVoci && k) { const [w, n] = k.split("."); stVoci[w === "g" ? "groups" : "crit"][+n].name = e.target.value; } });
dlg.addEventListener("close", () => { stVoci = null; });
Object.assign(act, {
  "st-tab"(b) { pref.stTab = b.dataset.v; savePref(); renderStadi(); },
  "st-new"() { stDialog(null); },
  "st-edit"(b) { stDialog(tr().items.find((x) => x.id === b.dataset.id)); },
  "st-save"(b) {
    const t = tr(), old = b.dataset.id && t.items.find((x) => x.id === b.dataset.id), g = (k) => dlg.querySelector(`[data-st="${k}"]`).value.trim();
    const o = { n: g("n"), team: g("team"), city: g("city"), country: g("country"), d: g("d"), img: "", note: g("note"), v: {}, c: {} };
    if (!o.n) return ask("Scrivi il nome dello stadio.", { cancel: null });
    if (g("img")) { o.img = httpsUrl(g("img")); if (!o.img) return ask("Il link della foto deve iniziare con https://.", { cancel: null }); }
    if (t.items.some((x) => x !== old && x.n.toLowerCase() === o.n.toLowerCase())) return ask(`${o.n} c'è già.`, { cancel: null });
    for (const x of dlg.querySelectorAll("[data-v]")) { const y = pkVal(x.value); if (Number.isNaN(y)) return ask(`Il voto di «${t.crit.find((c) => c.id === x.dataset.v)?.name}» dev'essere un numero da 0 a 10.`, { cancel: null }); if (y != null) o.v[x.dataset.v] = y; }
    for (const x of dlg.querySelectorAll("[data-c]")) if (x.value.trim()) o.c[x.dataset.c] = x.value.trim();
    o.tot = pkVal(g("tot")); if (Number.isNaN(o.tot)) return ask("Il voto totale dev'essere un numero da 0 a 10.", { cancel: null });
    if (old) { // voti e commenti di voci tolte: restano
      const gone = (k) => !t.crit.some((c) => c.id === k);
      for (const w of ["v", "c"]) for (const [k, x] of Object.entries(old[w] || {})) if (gone(k)) o[w][k] = x;
      Object.assign(old, o, { u: Date.now() });
    } else t.items.push({ id: uid(), ...o, u: Date.now() });
    persist(); dlg.close(); renderStadi(); toast("Salvato ✓");
  },
  async "st-del"(b) {
    const t = tr(), i = t.items.find((x) => x.id === b.dataset.id);
    if (!(await ask(`Eliminare ${i.n} con tutti i suoi voti?`, { ok: "Elimina" }))) return;
    t.items = t.items.filter((x) => x !== i); t.deleted[i.id] = Date.now(); persist(); dlg.close(); renderStadi();
  },
  "st-voci"() { const t = tr(); stVoci = { groups: t.groups.map((g) => ({ ...g })), crit: t.crit.map((c) => ({ ...c })) }; renderStVoci(); dlg.showModal(); },
  "st-v-add"(b) { stVoci.crit.push({ id: uid(), name: "", g: b.dataset.g }); dlg.dataset.dirty = "1"; renderStVoci(); dlg.querySelector(`[data-sv="c.${stVoci.crit.length - 1}"]`)?.focus(); },
  "st-v-addg"() { stVoci.groups.push({ id: uid(), name: "" }); dlg.dataset.dirty = "1"; renderStVoci(); dlg.querySelector(`[data-sv="g.${stVoci.groups.length - 1}"]`)?.focus(); },
  "st-v-up"(b) {
    const [w, n] = b.dataset.k.split("."), l = stVoci[w === "g" ? "groups" : "crit"], k = +n;
    const j = w === "g" ? k - 1 : l.map((c, x) => [c, x]).filter(([c, x]) => x < k && c.g === l[k].g).pop()?.[1]; // la voce sopra dello stesso gruppo
    if (j == null || j < 0) return; [l[j], l[k]] = [l[k], l[j]]; dlg.dataset.dirty = "1"; renderStVoci();
  },
  async "st-v-del"(b) {
    const [w, n] = b.dataset.k.split("."), x = stVoci[w === "g" ? "groups" : "crit"][+n], nm = x.name.trim();
    if (w === "g" && !(await ask(`Togliere il gruppo ${nm || "senza nome"} con tutte le sue voci? I loro voti non si vedranno più.`, { ok: "Togli" }))) return;
    if (w === "c" && nm && !(await ask(`Togliere la voce ${nm}? I suoi voti non si vedranno più.`, { ok: "Togli" }))) return;
    if (w === "g") { stVoci.groups.splice(+n, 1); stVoci.crit = stVoci.crit.filter((c) => c.g !== x.id); } else stVoci.crit.splice(+n, 1);
    dlg.dataset.dirty = "1"; renderStVoci();
  },
  "st-v-save"() {
    const t = tr(), groups = stVoci.groups.map((g) => ({ ...g, name: g.name.trim() })), crit = stVoci.crit.map((c) => ({ ...c, name: c.name.trim() })).filter((c) => c.name);
    if (groups.some((g) => !g.name)) return ask("Dai un nome a ogni gruppo.", { cancel: null });
    t.groups = groups; t.crit = crit.filter((c) => groups.some((g) => g.id === c.g)); t.critU = Date.now(); persist(); dlg.close(); renderStadi(); toast("Salvato ✓");
  },
});

/* ---------- Partite: le partite di calcio viste (tracker type "partite", id "partite") ----------
   Dati da ESPN (site.api.espn.com: pubblico, senza chiave, non ufficiale, può cambiare). Segnando una partita se ne salvano subito risultato,
   chi è sceso in campo ed eventi (gol, rigori, espulsioni): le statistiche restano anche se ESPN cambia. Niente stadi (chiesto il 20/12/2026).
   items: {id:"e<id ESPN>", eid, lg (slug ESPN), comp, ss ("25/26" o "2025"), date "AAAA-MM-GG", h/a:{id, n, l (stemma)}, hs, as, so:[h,a]|null (rigori),
           pl:[[nome, "h"|"a"]], ev:[[g|p|og|r|pm, nome, "h"|"a"]], ok (dettagli presi), u}. Rimossa = deleted (ri-segnandola torna, u più nuovo). */
const ESPN = "https://site.api.espn.com/apis/site/v2/sports/soccer";
const PA_COMPS = [["ita.1", "Serie A"], ["eng.1", "Premier League"], ["esp.1", "LaLiga"], ["ger.1", "Bundesliga"], ["fra.1", "Ligue 1"], ["ned.1", "Eredivisie"],
  ["por.1", "Liga Portugal"], ["ita.coppa_italia", "Coppa Italia"], ["ita.super_cup", "Supercoppa Italiana"], ["eng.fa", "FA Cup"], ["eng.league_cup", "Carabao Cup"],
  ["esp.copa_del_rey", "Copa del Rey"], ["ger.dfb_pokal", "DFB-Pokal"], ["fra.coupe_de_france", "Coupe de France"], ["uefa.champions", "Champions League"],
  ["uefa.europa", "Europa League"], ["uefa.europa.conf", "Conference League"], ["uefa.champions_qual", "Qual. Champions League"], ["uefa.europa_qual", "Qual. Europa League"],
  ["uefa.europa.conf_qual", "Qual. Conference League"], ["uefa.super_cup", "Supercoppa UEFA"], ["uefa.nations", "Nations League"], ["uefa.euro", "Europei"],
  ["uefa.euroq", "Qual. Europei"], ["fifa.world", "Mondiali"], ["fifa.worldq.uefa", "Qual. Mondiali (Europa)"], ["fifa.cwc", "Mondiale per club"],
  ["fifa.intercontinental_cup", "Coppa Intercontinentale"], ["fifa.friendly", "Amichevoli nazionali"], ["club.friendly", "Amichevoli club"]];
// Nazionali in italiano (ESPN le scrive in inglese); le squadre di club restano come le scrive ESPN
const PA_IT = { Italy: "Italia", Germany: "Germania", France: "Francia", Spain: "Spagna", England: "Inghilterra", Portugal: "Portogallo", Netherlands: "Paesi Bassi",
  Belgium: "Belgio", Switzerland: "Svizzera", Croatia: "Croazia", Poland: "Polonia", Hungary: "Ungheria", Denmark: "Danimarca", Sweden: "Svezia", Norway: "Norvegia",
  Greece: "Grecia", "Türkiye": "Turchia", Turkey: "Turchia", Scotland: "Scozia", Wales: "Galles", "Republic of Ireland": "Irlanda", "Northern Ireland": "Irlanda del Nord",
  Israel: "Israele", Moldova: "Moldavia", "North Macedonia": "Macedonia del Nord", "Bosnia-Herzegovina": "Bosnia ed Erzegovina", Slovakia: "Slovacchia", Czechia: "Repubblica Ceca",
  Romania: "Romania", Ukraine: "Ucraina", Serbia: "Serbia", Slovenia: "Slovenia", Albania: "Albania", Austria: "Austria", Estonia: "Estonia", Iceland: "Islanda", Finland: "Finlandia",
  Brazil: "Brasile", Argentina: "Argentina", "United States": "Stati Uniti", Mexico: "Messico", Japan: "Giappone", Morocco: "Marocco", Cyprus: "Cipro", Malta: "Malta",
  Lithuania: "Lituania", Latvia: "Lettonia", Georgia: "Georgia", Armenia: "Armenia", Kosovo: "Kosovo", Montenegro: "Montenegro", Luxembourg: "Lussemburgo", "Faroe Islands": "Isole Fær Øer" };
const paN = (n) => PA_IT[n] || n;
const paComp = (lg, en) => PA_COMPS.find(([k]) => k === lg)?.[1] || en || lg;
const paLg = () => (PA_COMPS.some(([k]) => k === pref.paLg) ? pref.paLg : "ita.1");
const paYear = (y) => `${String(y).slice(2)}/${String(y + 1).slice(2)}`; // stagione che inizia nell'anno y
// Stagione "aa/aa" dalla data della partita (20/12/2026: l'anno di ESPN è l'inizio per la Champions, la fine per altre):
// luglio–dicembre = anno/anno+1, gennaio–giugno = anno−1/anno; i tornei d'estate delle nazionali e il Mondiale per club = anno−1/anno.
// Dichiarata con function perché normalize (all'avvio) la usa prima di questa riga.
function paSsDate(date, lg) {
  const m = /^(\d{4})-(\d{2})/.exec(date || ""); if (!m) return "";
  const y = Number(m[1]), start = /^(fifa\.world|uefa\.euro|fifa\.cwc|conmebol\.america)$/.test(lg || "") || Number(m[2]) < 7 ? y - 1 : y;
  return `${String(start).slice(2)}/${String(start + 1).slice(2)}`;
}
const paCache = new Map();
async function paGet(url) { // risposte di ESPN tenute finché la pagina è aperta
  if (!paCache.has(url)) paCache.set(url, fetch(url).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).catch((e) => { paCache.delete(url); throw e; }));
  return paCache.get(url);
}
// Stato da ESPN: done = finita (solo allora i dettagli contano: ok), st = "pre" da giocare | "in" in corso | "post"
const paSt = (ty) => ({ done: !!ty?.completed, st: ty?.state || "" });
const paPlayed = (i) => i.done !== false; // le partite di prima non hanno done: sono tutte finite
// Partita da un evento di ESPN (elenco del giorno o calendario della squadra): solo risultato e squadre
function paBase(e, lg) {
  const c = e.competitions?.[0] || {}, side = (k) => c.competitors?.find((x) => x.homeAway === k) || {};
  const tm = (x) => ({ id: String(x.team?.id || ""), n: x.team?.displayName || "?", l: x.team?.logo || x.team?.logos?.[0]?.href || "" });
  const sc = (x) => { const v = typeof x.score === "object" ? x.score?.displayValue ?? x.score?.value : x.score; return v === undefined || v === null || v === "" ? null : Number(v); };
  const H = side("home"), A = side("away"), so = H.shootoutScore != null && A.shootoutScore != null ? [Number(H.shootoutScore), Number(A.shootoutScore)] : null;
  lg = e.league?.slug || lg;
  return { id: "e" + e.id, eid: String(e.id), lg, comp: paComp(lg, e.league?.name), ss: paSsDate((e.date || "").slice(0, 10), lg),
    date: (e.date || "").slice(0, 10), h: tm(H), a: tm(A), hs: sc(H), as: sc(A), so, pl: [], ev: [], ok: false,
    ...paSt((c.status || e.status)?.type) };
}
// Dettagli dal riassunto di ESPN: chi ha giocato (titolari + entrati) ed eventi; i rigori della lotteria finale non contano
function paDetail(it, d) {
  const side = (id) => (String(id) === it.h.id ? "h" : "a");
  it.pl = (d.rosters || []).flatMap((r) => (r.roster || []).filter((p) => p.starter || p.subbedIn).map((p) => [p.athlete?.displayName || "?", side(r.team?.id)]));
  it.ev = [];
  for (const k of d.keyEvents || []) {
    const t = k.type?.text || "", who = k.participants?.[0]?.athlete?.displayName;
    if (!who || k.shootout || (k.period?.number || 0) >= 5) continue;
    const ty = t === "Own Goal" ? "og" : t.startsWith("Penalty - Scored") ? "p" : t.startsWith("Penalty") ? "pm" : t.startsWith("Goal") ? "g" : /Red Card|Second Yellow/i.test(t) ? "r" : "";
    if (ty) it.ev.push([ty, who, side(k.team?.id)]);
  }
  const cs = d.header?.competitions?.[0]?.competitors || [], H = cs.find((x) => x.homeAway === "home"), A = cs.find((x) => x.homeAway === "away");
  if (H?.score != null && A?.score != null) { it.hs = Number(H.score); it.as = Number(A.score); }
  if (H?.shootoutScore != null && A?.shootoutScore != null) it.so = [Number(H.shootoutScore), Number(A.shootoutScore)];
  const ty = d.header?.competitions?.[0]?.status?.type;
  if (ty) Object.assign(it, paSt(ty));
  it.ok = paPlayed(it); // non finita: si riprende alla prossima apertura, finché non c'è il risultato
  return it;
}
// Ridisegno per dati arrivati da ESPN (ricerca, dettagli): mai mentre si usa una tendina, se no si richiude sotto il dito
// (Progetti, 20/12/2026); si ridisegna appena la tendina non è più in uso. Le scelte dell'utente chiamano renderPartite.
let paLate = false;
function paRefresh() {
  if (tr()?.type !== "partite") return;
  const ae = document.activeElement;
  if (ae?.tagName === "SELECT" && $("#pain")?.contains(ae)) {
    if (!paLate) { paLate = true; setTimeout(() => { paLate = false; paRefresh(); }, 500); } // si ricontrolla finché la tendina è in uso
    return;
  }
  renderPartite();
}
let paFilling = false;
const paTried = new Set(); // non finite già chieste in questa sessione (se no si richiederebbero a ogni ridisegno)
const paTodo = (t) => t.items.filter((i) => !i.ok && i.date <= ymd() && !paTried.has(i.id)); // quelle future si aspettano
async function paFill() { // partite senza dettagli (ESPN non rispondeva, o inserite da fuori): una alla volta
  const t = db.trackers.find((x) => x.type === "partite");
  if (paFilling || !t) return;
  paFilling = true;
  try {
    for (const it of paTodo(t)) {
      try { paTried.add(it.id); paDetail(it, await paGet(`${ESPN}/${it.lg || "all"}/summary?event=${it.eid}`)); it.u = Date.now(); persist(); } catch { break; } // senza rete: si riprova la prossima volta
      paRefresh();
    }
  } finally { paFilling = false; }
}
const paScore = (i) => (!paPlayed(i) ? `<small>${i.st === "in" ? "in corso" : "da giocare"}</small>` : i.hs == null ? "–" : `${i.hs}:${i.as}${i.so ? ` <small>(${i.so[0]}:${i.so[1]} rig.)</small>` : ""}`);
const paLogo = (x) => (httpsUrl(x.l) ? `<img class="pa-logo" src="${esc(x.l)}" alt="" loading="lazy">` : `<span class="pa-logo"></span>`);
const paTeams = (i) => `<span class="pa-h">${esc(paN(i.h.n))} ${paLogo(i.h)}</span><b class="pa-sc">${paScore(i)}</b><span class="pa-a">${paLogo(i.a)} ${esc(paN(i.a.n))}</span>`;
const paMeta = (i) => `${showDate(i.date)} · ${esc(i.comp)}${i.ss ? ` · ${esc(i.ss)}` : ""}`;
// Statistiche (come «I miei dati» di Transfermarkt, senza stadi né allenatori)
function paStats(items) {
  items = items.filter(paPlayed);
  const count = (pairs) => { const m = new Map(); for (const [k, v = 1] of pairs) m.set(k, (m.get(k) || 0) + v); return [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "it")); };
  const teams = new Map();
  for (const i of items) for (const [x, my, ot] of [[i.h, i.hs, i.as], [i.a, i.as, i.hs]]) {
    const o = teams.get(x.id || x.n) || { n: paN(x.n), l: x.l, p: 0, w: 0 }; o.p++;
    if (my != null && (my > ot || (my === ot && i.so && (x === i.h ? i.so[0] > i.so[1] : i.so[1] > i.so[0])))) o.w++;
    teams.set(x.id || x.n, o);
  }
  const ev = items.flatMap((i) => i.ev || []), goals = ev.filter(([ty]) => ty === "g" || ty === "p");
  return {
    tot: { partite: items.length, squadre: teams.size, comp: new Set(items.map((i) => i.comp)).size, giocatori: new Set(items.flatMap((i) => (i.pl || []).map(([n]) => n))).size,
      gol: items.reduce((s, i) => s + (i.hs || 0) + (i.as || 0), 0), marcatori: new Set(goals.map(([, n]) => n)).size,
      espulsioni: ev.filter(([ty]) => ty === "r").length, rigori: ev.filter(([ty]) => ty === "p" || ty === "pm").length },
    teams: [...teams.values()].sort((a, b) => b.p - a.p || a.n.localeCompare(b.n, "it")),
    bomber: count(goals.map(([, n]) => [n])), comps: count(items.map((i) => [i.comp])), pres: count(items.flatMap((i) => (i.pl || []).map(([n]) => [n]))),
  };
}
function partiteCard(t) {
  const last = t.items.filter(paPlayed).sort((a, b) => (b.date > a.date ? 1 : -1))[0];
  return `<span class="card-covers">${tile("#2e7d32", "⚽", t.items.length, "Partite viste")}</span>
    ${cardTxt(t)}`;
}
// Filtri di «Le mie» e delle statistiche (pref.paF, per dispositivo) e ordine dell'elenco (pref.paSort)
const PA_SORT = [["new", "Più recenti"], ["old", "Meno recenti"], ["comp", "Competizione"], ["gol", "Più gol"]];
const paF = () => (pref.paF && typeof pref.paF === "object" ? pref.paF : (pref.paF = {}));
const paTk = (x) => x.id || x.n;
const paFv = { comp: (i) => [i.comp], ss: (i) => [i.ss], year: (i) => [(i.date || "").slice(0, 4)], team: (i) => [paTk(i.h), paTk(i.a)] };
function paFiltered(t) {
  const f = paF();
  // un filtro che non c'è più tra le partite (es. stagione col vecchio formato) si toglie: se no la tendina dice «Tutte» e l'elenco è vuoto
  for (const k of Object.keys(paFv)) if (f[k] && !t.items.some((i) => paFv[k](i).includes(f[k]))) { delete f[k]; savePref(); }
  return t.items.filter((i) => (!f.comp || i.comp === f.comp) && (!f.ss || i.ss === f.ss) && (!f.year || (i.date || "").startsWith(f.year)) && (!f.team || paTk(i.h) === f.team || paTk(i.a) === f.team));
}
function paFilterHtml(t, sort) { // tendine fatte con le partite segnate; «Togli i filtri» se ce n'è uno
  const f = paF(), it = t.items, uniq = (l) => [...new Set(l.filter(Boolean))];
  const teams = new Map(); for (const i of it) for (const x of [i.h, i.a]) teams.set(paTk(x), paN(x.n));
  const sel = (id, label, all, opts, v) => `<label class="f"><span>${label}</span><select id="${id}"><option value="">${all}</option>${opts.map(([k, n]) => `<option value="${esc(k)}" ${v === k ? "selected" : ""}>${esc(n)}</option>`).join("")}</select></label>`;
  const on = ["comp", "ss", "team", "year"].some((k) => f[k]);
  return `<div class="pa-form pa-filt">${sel("pa-f-comp", "Competizione", "Tutte", uniq(it.map((i) => i.comp)).sort((a, b) => a.localeCompare(b, "it")).map((x) => [x, x]), f.comp)}
    ${sel("pa-f-ss", "Stagione", "Tutte", uniq(it.map((i) => i.ss)).sort().reverse().map((x) => [x, x]), f.ss)}
    ${sel("pa-f-team", "Squadra", "Tutte", [...teams].sort((a, b) => a[1].localeCompare(b[1], "it")), f.team)}
    ${sel("pa-f-year", "Anno", "Tutti", uniq(it.map((i) => (i.date || "").slice(0, 4))).sort().reverse().map((x) => [x, x]), f.year)}
    ${sort ? `<label class="f"><span>Ordine</span><select id="pa-sort">${PA_SORT.map(([k, n]) => `<option value="${k}" ${(pref.paSort || "new") === k ? "selected" : ""}>${n}</option>`).join("")}</select></label>` : ""}</div>
    ${on ? `<div class="actions"><span class="sub">Filtrate: ${paFiltered(t).length} di ${it.length}</span><span class="grow"></span><button type="button" class="text" data-act="pa-fclear">Togli i filtri</button></div>` : ""}`;
}
let paQ = "", paRes = null; // paRes = {key, list:[partite], cal:[date], err, busy}
const paMore = {}; // «Mostra tutti» delle statistiche
const paTab = () => (["mie", "cerca", "stat"].includes(pref.paTab) ? pref.paTab : "mie");
const paMode = () => (pref.paMode === "squadra" ? "squadra" : "giornata");
const paNowY = () => { const n = new Date(); return n.getMonth() >= 6 ? n.getFullYear() : n.getFullYear() - 1; }; // anno d'inizio della stagione in corso
// «Per squadra»: Squadra 1 (obbligatoria), Squadra 2 = scontri diretti, competizione e stagione facoltative (pref.paLg2, pref.paSs2 = "" tutte)
const paT = (k) => (pref[k]?.id ? pref[k] : null); // {id, n, l}
const paSs2 = () => (Number(pref.paSs2) >= 2003 && Number(pref.paSs2) <= paNowY() ? Number(pref.paSs2) : null);
const paSsG = () => (Number(pref.paSsG) >= 2003 && Number(pref.paSsG) <= paNowY() ? Number(pref.paSsG) : paNowY()); // stagione di «Per giornata»
const paKey = () => (paMode() === "giornata" ? `r|${paLg()}|${paSsG()}` : `t|${paT("paT1")?.id || ""}|${paT("paT2")?.id || ""}|${paSs2() ?? ""}`);
// Turni delle coppe (season.slug degli eventi di ESPN); nei campionati lo slug è la stagione ("2025-26-…") → giornate
const PA_RD = { "league-phase": "Fase campionato", "group-stage": "Fase a gironi", "knockout-round-playoffs": "Spareggi", "round-of-32": "Sedicesimi", "round-of-16": "Ottavi",
  quarterfinals: "Quarti", semifinals: "Semifinali", "3rd-place-match": "Finale 3º posto", final: "Finale", "preliminary-round": "Turno preliminare", "qualifying-round": "Turno di qualificazione",
  "first-round": "Primo turno", "second-round": "Secondo turno", "third-round": "Terzo turno", "fourth-round": "Quarto turno", "fifth-round": "Quinto turno", "playoff-round": "Spareggi",
  "relegation-playoffs": "Spareggi retrocessione", "playoff-semifinals": "Spareggi · semifinali", "playoff-finals": "Spareggi · finali" };
// Giornate: ESPN non le dà. Partite raggruppate per giorni vicini (ogni squadra una volta per gruppo); i gruppi piccoli (recuperi) tornano
// nella giornata in cui mancavano tutte e due le squadre. Provato il 20/12/2026: Serie A 25/26 e 26/27 uguali a Transfermarkt.
// shortcut: con molti rinvii (LaLiga, Bundesliga) qualche partita può finire in una giornata vicina o in una in più alla fine.
function paMatchdays(L) { // L: partite in ordine di data → numero di giornata di ognuna
  const D = (s) => Date.parse(s) / 864e5, g = [], r = [];
  L.forEach((m, i) => {
    const c = g[g.length - 1];
    if (c && !c.t.has(m.h.id) && !c.t.has(m.a.id) && D(m.date) - D(c.d) <= 5) { c.m.push(i); c.t.add(m.h.id).add(m.a.id); }
    else g.push({ d: m.date, m: [i], t: new Set([m.h.id, m.a.id]) });
  });
  const big = Math.max(...g.map((x) => x.m.length)), full = g.filter((x) => x.m.length * 2 > big);
  full.forEach((x, n) => x.m.forEach((i) => (r[i] = n + 1)));
  for (const x of g.filter((y) => y.m.length * 2 <= big)) for (const i of x.m) {
    const { h, a } = L[i], ok = (f) => !f.t.has(h.id) && !f.t.has(a.id), f = full.find((y) => y.t.size < big * 2 && ok(y)) || full.find(ok);
    if (f) { f.t.add(h.id).add(a.id); r[i] = full.indexOf(f) + 1; } else r[i] = full.length + 1;
  }
  return r;
}
function paRounds(all) { // [[partita, slug]] in ordine di data → [{k, name, from, to, list}] in ordine di calendario
  const st = new Map(), out = new Map();
  for (const [it, slug] of all) { const k = /\d{4}/.test(slug) ? "" : slug; if (!st.has(k)) st.set(k, []); st.get(k).push(it); }
  const put = (k, name, it) => { if (!out.has(k)) out.set(k, { k, name, list: [] }); out.get(k).list.push(it); };
  for (const [k, L] of st) {
    const stage = PA_RD[k] || k.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase());
    if (!k || k === "league-phase" || k === "group-stage") { const r = paMatchdays(L); L.forEach((it, i) => put(`${k}|${r[i]}`, `${k ? `${stage} · ` : ""}${r[i]}ª giornata`, it)); }
    else L.forEach((it) => put(k, stage, it));
  }
  const by = (x) => x.list.map((i) => i.date).sort();
  return [...out.values()].map((x) => ({ ...x, from: by(x)[0], to: by(x).at(-1) })).sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0));
}
const paRd = (r) => { // giornata scelta, se no l'ultima già cominciata (o la prima)
  const l = r?.rounds || [], today = ymd();
  return l.find((x) => x.k === pref.paRd) || [...l].reverse().find((x) => x.from <= today) || l[0];
};
async function paLoad() { // cerca le partite (della giornata o della squadra) e poi ridisegna
  const lg = paLg(), key = paKey();
  if (paRes?.key === key) return;
  paRes = { key, list: [], cal: [], busy: true };
  try {
    if (paMode() === "giornata") { // tutta la stagione della competizione (due anni di calendario), divisa in giornate/turni
      const y = paSsG(), all = new Map();
      for (const yy of [y, y + 1]) {
        const d = await paGet(`${ESPN}/${lg}/scoreboard?dates=${yy}&limit=1000`);
        if (paRes.key !== key) return;
        for (const e of d.events || []) { const it = paBase(e, lg); if (it.ss === paYear(y)) all.set(it.id, [it, e.season?.slug || ""]); }
      }
      paRes = { key, list: [], rounds: paRounds([...all.values()].sort((a, b) => (a[0].date < b[0].date ? -1 : a[0].date > b[0].date ? 1 : 0))) };
    } else { // calendario della squadra 1 stagione per stagione (quella scelta, se no dalla più recente al 2003); con la squadra 2 solo i loro scontri
      const a = paT("paT1").id, b = paT("paT2")?.id, ys = paSs2(), seen = new Set();
      paRes.y = ys ?? paNowY();
      for (let y = paRes.y; y >= (ys ?? 2003); y--) {
        const d = await paGet(`${ESPN}/all/teams/${encodeURIComponent(a)}/schedule?season=${y}`);
        if (paRes.key !== key) return;
        const ev = d.events || [];
        if (ev.length && ev.every((e) => seen.has(e.id))) break; // le nazionali danno sempre le stesse (solo gli ultimi anni)
        for (const e of ev) {
          if (seen.has(e.id)) continue; seen.add(e.id);
          if (b && !(e.competitions?.[0]?.competitors || []).some((x) => String(x.team?.id) === b)) continue;
          const it = paBase(e, "all");
          if (ys == null || it.ss === paYear(ys)) paRes.list.push(it); // le nazionali ignorano la stagione: si filtra qui
        }
        paRes.list.sort((x, z) => (x.date < z.date ? 1 : -1)); paRes.y = y;
        paRefresh();
      }
      paRes.busy = false;
    }
  } catch { if (paRes.key === key) paRes = { key, list: [], cal: [], err: true }; }
  paRefresh();
}
// Ricerca delle squadre per nome (API di ricerca di ESPN, CORS aperto): niente squadre femminili né giovanili
const paTq = {}, paTr = {}; let paTqT = 0; // testo scritto e risultati per paT1/paT2 (paTr: undefined | "busy" | "err" | [squadre])
const PA_EN = Object.fromEntries(Object.entries(PA_IT).map(([en, it]) => [it.toLowerCase(), en])); // «Italia» → cerca «Italy»
async function paTeamSearch(k) {
  const q = (paTq[k] || "").trim();
  if (q.length < 2) paTr[k] = undefined;
  else {
    paTr[k] = "busy";
    try {
      const d = await paGet(`https://site.api.espn.com/apis/common/v3/search?query=${encodeURIComponent(PA_EN[q.toLowerCase()] || q)}&type=team&sport=soccer&limit=25`);
      if ((paTq[k] || "").trim() !== q) return;
      const ids = new Set();
      paTr[k] = (d.items || []).filter((x) => x.id && !/wchampions|wworld|weuro|\.w\.|femen|women|nwsl|wsl/i.test(x.defaultLeagueSlug || "") && !/\bU-?\d{2}\b|\bII\b|women|femenin/i.test(x.displayName || "") && !ids.has(x.id) && ids.add(x.id))
        .map((x) => ({ id: String(x.id), n: x.displayName, l: x.logos?.[0]?.href || "", lg: paComp(x.defaultLeagueSlug, "") }));
    } catch { if ((paTq[k] || "").trim() === q) paTr[k] = "err"; }
  }
  if (tr()?.type !== "partite") return;
  renderPartite(); const f = $(`#pa-q-${k}`); f?.focus(); f?.setSelectionRange(f.value.length, f.value.length);
}
function renderPartite() {
  const t = tr(), tab = paTab();
  if (!$("#pain")) app.innerHTML = `<header class="bar"><button class="pill" data-act="home" aria-label="Torna a FullTrak">←<span class="pill-t"> FullTrak</span></button>
      <h1>${esc(t.name)}</h1><span id="sync">${syncHtml()}</span>
      <button type="button" class="icon-btn" data-act="track-look" title="Aspetto di questo tracciamento">🎨</button></header><main class="wrap"><div id="pain"></div></main>`;
  $("#sync").innerHTML = syncHtml();
  const tabBtn = (k, l) => `<button type="button" role="tab" class="${tab === k ? "on" : ""}" aria-selected="${tab === k}" data-act="pa-tab" data-v="${k}">${l}</button>`;
  const seen = new Set(t.items.map((i) => i.id)), todo = paTodo(t).length, wait = t.items.filter((i) => !paPlayed(i)).length;
  let body = "";
  if (tab === "mie") {
    const q = paQ.trim().toLowerCase(), so = pref.paSort || "new", byDate = (a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0);
    const cmp = { new: byDate, old: (a, b) => byDate(b, a), comp: (a, b) => a.comp.localeCompare(b.comp, "it") || byDate(a, b), gol: (a, b) => ((b.hs || 0) + (b.as || 0)) - ((a.hs || 0) + (a.as || 0)) || byDate(a, b) }[so] || byDate;
    const l = paFiltered(t).filter((i) => !q || [paN(i.h.n), paN(i.a.n), i.h.n, i.a.n, i.comp, i.ss].some((s) => (s || "").toLowerCase().includes(q))).sort(cmp);
    body = `<div class="todo-add"><input id="pa-q" class="search" type="search" placeholder="Cerca squadra o competizione…" aria-label="Cerca tra le tue partite" value="${esc(paQ)}" autocomplete="off"></div>
      ${paFilterHtml(t, true)}
      ${todo ? `<p class="sub">Prendo da ESPN i dettagli di ${todo} partite…</p>` : ""}
      <ol class="pa-list">${l.map((i) => `<li class="pa-row"><button type="button" class="pa-m" data-act="pa-info" data-id="${esc(i.id)}"><small class="pa-meta">${paMeta(i)}</small><span class="pa-teams">${paTeams(i)}</span></button>
        <button type="button" class="x" data-act="pa-del" data-id="${esc(i.id)}" aria-label="Togli ${esc(i.h.n)}–${esc(i.a.n)}" title="Togli dalle partite viste">×</button></li>`).join("")
        || `<li class="sub">${q ? "Nessuna partita trovata." : "Nessuna partita: cercale in «🔍 Cerca» e tocca «L'ho vista»."}</li>`}</ol>`;
  } else if (tab === "cerca") {
    const mode = paMode(), modeBtn = (k, l) => `<button type="button" class="fchip ${mode === k ? "on" : ""}" aria-pressed="${mode === k}" data-act="pa-mode" data-v="${k}">${l}</button>`;
    const y0 = new Date().getMonth() >= 6 ? new Date().getFullYear() : new Date().getFullYear() - 1, years = Array.from({ length: y0 - 2003 + 1 }, (_, k) => y0 - k);
    const teamBox = (k, label) => { const v = paT(k), r = paTr[k]; return `<div class="f"><span>${label}</span>${v
      ? `<div class="pa-pick"><span class="pa-chosen">${paLogo(v)} ${esc(paN(v.n))}</span><button type="button" class="x" data-act="pa-unpick" data-k="${k}" aria-label="Togli ${esc(paN(v.n))}" title="Togli la squadra">×</button></div>`
      : `<input id="pa-q-${k}" class="search" type="search" placeholder="Scrivi il nome…" aria-label="${label}: cerca la squadra" value="${esc(paTq[k] || "")}" autocomplete="off">
        ${r === "busy" ? `<small class="sub">Cerco…</small>` : r === "err" ? `<small class="sub">ESPN non risponde.</small>` : Array.isArray(r) ? `<div class="pa-sug">${r.map((x) => `<button type="button" data-act="pa-pick" data-k="${k}" data-id="${esc(x.id)}" data-n="${esc(x.n)}" data-l="${esc(x.l)}">${paLogo(x)} <span>${esc(paN(x.n))}</span> <small class="sub">${esc(x.lg)}</small></button>`).join("") || `<small class="sub">Nessuna squadra con questo nome.</small>`}</div>` : ""}`}</div>`; };
    const opt = (v, cur, n) => `<option value="${esc(v)}" ${String(cur ?? "") === String(v) ? "selected" : ""}>${esc(n)}</option>`;
    const r0g = mode === "giornata" && paRes?.key === paKey() ? paRes : null, rd = paRd(r0g), rl = r0g?.rounds || [];
    const dd = (s) => s.slice(8, 10) + "/" + s.slice(5, 7);
    body = `<div class="fchips pr-chips" role="group" aria-label="Come cercare">${modeBtn("giornata", "📅 Per giornata")}${modeBtn("squadra", "👕 Per squadra")}</div>
      ${mode === "giornata" ? `<div class="pa-form"><label class="f"><span>Competizione</span><select id="pa-lg">${PA_COMPS.map(([k, n]) => opt(k, paLg(), n)).join("")}</select></label>
        <label class="f"><span>Stagione</span><select id="pa-ssg">${years.map((y) => opt(y, paSsG(), paYear(y))).join("")}</select></label>
        <div class="f"><span>Giornata</span><div class="pa-day"><button type="button" class="tonal" data-act="pa-rd" data-v="-1" aria-label="Giornata prima" ${!rd || rl.indexOf(rd) <= 0 ? "disabled" : ""}>‹</button>
          <select id="pa-rd" aria-label="Giornata">${rl.length ? rl.map((x) => opt(x.k, rd?.k, `${x.name} (${x.from === x.to ? dd(x.from) : `${dd(x.from)}–${dd(x.to)}`})`)).join("") : `<option>${r0g?.err ? "—" : "Carico…"}</option>`}</select>
          <button type="button" class="tonal" data-act="pa-rd" data-v="1" aria-label="Giornata dopo" ${!rd || rl.indexOf(rd) >= rl.length - 1 ? "disabled" : ""}>›</button></div></div></div>`
      : `<div class="pa-form">${teamBox("paT1", "Squadra")}${teamBox("paT2", "Contro (facoltativa)")}
        <label class="f"><span>Competizione (facoltativa)</span><select id="pa-lg2">${opt("", pref.paLg2, "Tutte")}${PA_COMPS.map(([k, n]) => opt(k, pref.paLg2, n)).join("")}</select></label>
        <label class="f"><span>Stagione (facoltativa)</span><select id="pa-ss2">${opt("", paSs2(), "Tutte (dal 2003)")}${years.map((y) => opt(y, paSs2(), paYear(y))).join("")}</select></label></div>`}`;
    const need = mode === "giornata" || paT("paT1");
    if (need) paLoad();
    const r00 = paRes?.key === paKey() ? paRes : null, lg2 = mode === "squadra" && pref.paLg2;
    const r0 = r00 && mode === "giornata" && !r00.busy && !r00.err ? { ...r00, list: [...(rd?.list || [])].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)) } : r00;
    const r = r0 && lg2 ? { ...r0, list: r0.list.filter((i) => i.lg === lg2) } : r0; // la competizione filtra soltanto: non serve ricaricare
    body += !need ? `<p class="sub">Scrivi il nome della squadra: vedrai tutte le sue partite, in ogni competizione. Con «Contro» solo gli scontri diretti tra le due. Per le nazionali ESPN dà solo gli ultimi anni.</p>`
      : !r || (r.busy && !(mode === "squadra" && r.y)) ? `<p class="sub">${mode === "giornata" ? "Carico la stagione…" : "Cerco le partite…"}</p>` : r.err ? `<p class="sub">ESPN non risponde: controlla la connessione. <button type="button" class="text" data-act="pa-retry">Riprova</button></p>`
      : `${r.busy ? `<p class="sub">Cerco… stagione ${paYear(r.y)}${paSs2() == null ? " (si torna fino al 2003)" : ""}</p>` : mode === "squadra" ? `<p class="sub">${r.list.length} partite.</p>` : ""}${r.list.length ? `<p class="sub">Tocca ＋ sulle partite che hai visto (anche in corso o da giocare: le statistiche le contano quando finiscono).</p>` : ""}<ol class="pa-list">${r.list.map((i) => { const on = seen.has(i.id); return `<li class="pa-row ${on ? "seen" : ""}"><div class="pa-m"><small class="pa-meta">${paMeta(i)}</small><span class="pa-teams">${paTeams(i)}</span></div>
          ${`<button type="button" class="${on ? "filled" : "tonal"} pa-tog" data-act="pa-tog" data-id="${esc(i.id)}" aria-pressed="${on}" aria-label="${on ? "Vista" : "L'ho vista"}: ${esc(i.h.n)}–${esc(i.a.n)}" title="${on ? "Vista (tocca per toglierla)" : "L'ho vista"}">${on ? "✓" : "＋"}</button>`}</li>`; }).join("")
        || (r.busy ? "" : `<li class="sub">Nessuna partita${mode === "giornata" ? " in questa stagione." : "."}</li>`)}</ol>`;
  } else {
    const s = paStats(paFiltered(t)), more = (k, l, n = 10) => (l.length > n ? `<button type="button" class="text" data-act="pa-more" data-v="${k}">${paMore[k] ? "Mostra meno" : `Mostra tutti (${l.length})`}</button>` : "");
    const cut = (k, l, n = 10) => (paMore[k] ? l : l.slice(0, n));
    const tab2 = (title, k, head, rows, l) => `<section class="pa-stat"><h3>${title}</h3><table class="pa-tab"><thead><tr>${head}</tr></thead><tbody>${rows || `<tr><td class="sub" colspan="3">Ancora niente.</td></tr>`}</tbody></table>${more(k, l)}</section>`;
    const T = s.tot, num = (l, n) => `<tr><th>${l}</th><td>${n.toLocaleString("it-IT")}</td></tr>`;
    body = `${paFilterHtml(t, false)}${todo ? `<p class="sub">Prendo da ESPN i dettagli di ${todo} partite: giocatori, gol e rigori si completano tra poco.</p>` : ""}
      ${wait ? `<p class="sub">${wait === 1 ? "1 partita in corso o da giocare non conta" : `${wait} partite in corso o da giocare non contano`} finché non finisce.</p>` : ""}
      <div class="pa-stats"><section class="pa-stat"><h3>I miei dati</h3><table class="pa-tab pa-tot"><tbody>${num("⚽ Partite viste", T.partite)}${num("👕 Squadre viste", T.squadre)}${num("🏆 Competizioni", T.comp)}
        ${num("🧍 Giocatori", T.giocatori)}${num("🥅 Gol", T.gol)}${num("🎯 Marcatori", T.marcatori)}${num("🟥 Espulsioni", T.espulsioni)}${num("⚪ Rigori", T.rigori)}</tbody></table></section>
      ${tab2("Le squadre più viste", "teams", `<th>Squadra</th><th>Vittorie</th><th>Partite</th>`, cut("teams", s.teams).map((x) => `<tr><td>${paLogo(x)} ${esc(x.n)}</td><td>${(Math.round((x.w / x.p) * 1000) / 10).toLocaleString("it-IT")} %</td><td>${x.p}</td></tr>`).join(""), s.teams)}
      ${tab2("I miei bomber", "bomber", `<th>Giocatore</th><th colspan="2">Gol</th>`, cut("bomber", s.bomber).map(([n, v]) => `<tr><td>${esc(n)}</td><td colspan="2">${v}</td></tr>`).join(""), s.bomber)}
      ${tab2("Competizioni più viste", "comps", `<th>Competizione</th><th colspan="2">Partite</th>`, cut("comps", s.comps).map(([n, v]) => `<tr><td>${esc(n)}</td><td colspan="2">${v}</td></tr>`).join(""), s.comps)}
      ${tab2("I giocatori più visti", "pres", `<th>Giocatore</th><th colspan="2">Presenze</th>`, cut("pres", s.pres).map(([n, v]) => `<tr><td>${esc(n)}</td><td colspan="2">${v}</td></tr>`).join(""), s.pres)}</div>`;
  }
  const fid = /^pa-q/.test(document.activeElement?.id || "") ? document.activeElement.id : ""; // chi sta scrivendo tiene il cursore
  $("#pain").innerHTML = `<div class="seg cibo-tabs" role="tablist">${tabBtn("mie", `⚽ Le mie (${t.items.length})`)}${tabBtn("cerca", "🔍 Cerca")}${tabBtn("stat", "📊 Statistiche")}</div>${body}`;
  if (fid) { const f = $(`#${fid}`); f?.focus(); f?.setSelectionRange(f.value.length, f.value.length); }
  if (todo && !paFilling) paFill();
}
app.addEventListener("input", (e) => { if (/^pa-q-paT[12]$/.test(e.target.id)) { const k = e.target.id.slice(5); paTq[k] = e.target.value; clearTimeout(paTqT); paTqT = setTimeout(() => paTeamSearch(k), 350); } });
app.addEventListener("input", (e) => { if (e.target.id === "pa-q") { paQ = e.target.value; renderPartite(); const q = $("#pa-q"); q?.focus(); q?.setSelectionRange(q.value.length, q.value.length); } });
app.addEventListener("change", (e) => {
  const id = e.target.id;
  if (id === "pa-lg") { pref.paLg = e.target.value; pref.paRd = ""; }
  else if (id === "pa-ssg") { pref.paSsG = e.target.value; pref.paRd = ""; }
  else if (id === "pa-rd") pref.paRd = e.target.value;
  else if (id === "pa-lg2") pref.paLg2 = e.target.value;
  else if (id === "pa-ss2") pref.paSs2 = e.target.value;
  else if (id.startsWith("pa-f-")) paF()[id.slice(5)] = e.target.value;
  else if (id === "pa-sort") pref.paSort = e.target.value;
  else return;
  savePref(); renderPartite();
});
function paInfo(i) { // finestra della partita: risultato, gol, rigori sbagliati, espulsioni
  const L = { g: "⚽", p: "⚽ (rig.)", og: "⚽ (autogol)", pm: "❌ rigore sbagliato", r: "🟥" };
  const ev = (s) => (i.ev || []).filter((x) => x[2] === s).map(([ty, n]) => `<li>${L[ty]} ${esc(n)}</li>`).join("") || `<li class="sub">—</li>`;
  dlg.innerHTML = `<form class="sheet" method="dialog"><h2>${esc(paN(i.h.n))} – ${esc(paN(i.a.n))}</h2><p class="sub">${paMeta(i)}</p>
    <p class="pa-teams pa-big">${paTeams(i)}</p>
    ${i.ok ? `<div class="pa-ev"><ul>${ev("h")}</ul><ul>${ev("a")}</ul></div><p class="sub">${(i.pl || []).length} giocatori in campo.</p>` : `<p class="sub">${paPlayed(i) ? "Dettagli non ancora presi da ESPN." : "Non ancora finita: gol, giocatori e statistiche arrivano da ESPN quando finisce (all'apertura delle Partite)."}</p>`}
    <div class="actions"><button type="button" class="text danger" data-act="pa-del" data-id="${esc(i.id)}">Togli</button><span class="grow"></span><button type="button" class="filled" data-act="close">Chiudi</button></div></form>`;
  dlg.showModal();
}
Object.assign(act, {
  "pa-tab"(b) { pref.paTab = b.dataset.v; savePref(); renderPartite(); },
  "pa-mode"(b) { pref.paMode = b.dataset.v; savePref(); renderPartite(); },
  "pa-retry"() { paRes = null; renderPartite(); },
  "pa-pick"(b) { const k = b.dataset.k; pref[k] = { id: b.dataset.id, n: b.dataset.n, l: b.dataset.l }; paTq[k] = ""; paTr[k] = undefined; savePref(); renderPartite(); },
  "pa-unpick"(b) { // togliendo la prima resta la seconda (diventa la ricerca di una squadra sola)
    if (b.dataset.k === "paT1") { pref.paT1 = pref.paT2 || null; pref.paT2 = null; } else pref.paT2 = null;
    savePref(); renderPartite();
  },
  "pa-fclear"() { pref.paF = {}; savePref(); renderPartite(); },
  "pa-more"(b) { paMore[b.dataset.v] = !paMore[b.dataset.v]; renderPartite(); },
  "pa-info"(b) { const i = tr().items.find((x) => x.id === b.dataset.id); if (i) paInfo(i); },
  "pa-rd"(b) { // giornata prima/dopo
    const l = paRes?.key === paKey() ? paRes.rounds || [] : [], i = l.indexOf(paRd(paRes)) + Number(b.dataset.v);
    if (l[i]) { pref.paRd = l[i].k; savePref(); renderPartite(); }
  },
  async "pa-tog"(b) {
    const t = tr(), id = b.dataset.id;
    if (t.items.some((x) => x.id === id)) return act["pa-del"](b);
    const base = paRes?.list.find((x) => x.id === id);
    if (!base) return;
    const it = { ...base, h: { ...base.h }, a: { ...base.a }, u: Date.now() };
    t.items.push(it); persist(); renderPartite(); toast(`✓ ${paN(it.h.n)}–${paN(it.a.n)}: aggiunta alle partite viste`);
    paFill();
  },
  async "pa-del"(b) {
    const t = tr(), i = t.items.find((x) => x.id === b.dataset.id);
    if (!i || !(await ask(`Togliere ${paN(i.h.n)}–${paN(i.a.n)} (${showDate(i.date)}) dalle partite viste?`, { ok: "Togli" }))) return;
    todoDel(t, [i.id]); persist(); if (dlg.open) dlg.close(); renderPartite(); toast(`${paN(i.h.n)}–${paN(i.a.n)}: tolta dalle partite viste`);
  },
});

/* ---------- Cibo: Spesa, Dispensa e Menù della dieta (tracker type "cibo", id "cibo") ----------
   items: {id, kind:"spesa", name, rec?, u} | {id, kind:"disp", name, cat, st:"ok"|"low"|"out", rec?, u}  (rec = nome del gruppo ricetta)
          | {id:"m-<giorno 0-6>-<pasto>", kind:"pasto", day, meal, note, ing:[nome | {n, alt?, qty?, unit?, b?}], blocks?:[nomi delle ricette], u}
   cats/catsU = categorie della dispensa (blocco unico, come Cose da fare). Ingredienti ↔ dispensa per nome, senza maiuscole. */
const MEALS = [["colazione", "Colazione"], ["spuntino", "Spuntino"], ["pranzo", "Pranzo"], ["merenda", "Merenda"], ["cena", "Cena"]];
const DAYS = ["Lunedì", "Martedì", "Mercoledì", "Giovedì", "Venerdì", "Sabato", "Domenica"];
const DST = { ok: "C'è", low: "Sta finendo", out: "Finito" };
const lc = (x) => String(x).trim().toLowerCase();
const cKind = (t, k) => t.items.filter((i) => i.kind === k);
const dispOf = (t, name) => cKind(t, "disp").find((i) => lc(i.name) === lc(name));
const inSpesa = (t, name) => cKind(t, "spesa").some((i) => lc(i.name) === lc(name));
// Un ingrediente "manca" se non è in dispensa o è finito; "low" se sta finendo
const ingSt = (t, name) => { const d = dispOf(t, name); return !d || d.st === "out" ? "out" : d.st === "low" ? "low" : "ok"; };
const pastoOf = (t, d, m) => t.items.find((i) => i.id === `m-${d}-${m}`);
// Ingrediente del pasto: nome semplice, oppure {n, alt (= «oppure»: ne basta uno dei due), qty, unit} (Progetti, 20/12/2026)
const ingO = (x) => (typeof x === "string" ? { n: x } : x || { n: "" });
const ingSt2 = (t, x) => { const o = ingO(x), a = ingSt(t, o.n), b = o.alt ? ingSt(t, o.alt) : "out"; return a === "ok" || b === "ok" ? "ok" : a === "low" || b === "low" ? "low" : "out"; };
const ingTxt = (x) => { const o = ingO(x); return [qTxt(o), o.n, o.alt ? "o " + o.alt : ""].filter(Boolean).join(" "); };
// Ricette del pasto (Progetti, 21/12/2026): ingrediente con b = numero della ricetta (assente = 0), nomi in p.blocks; le versioni di prima vedono un elenco solo
const pastoBl = (p) => { const bl = (p?.blocks?.length ? p.blocks : [""]).map((name) => ({ name, ing: [] }));
  for (const x of p?.ing || []) bl[Math.min(bl.length - 1, ingO(x).b || 0)].ing.push(x); return bl; };
const pastoSt = (t, p) => { const x = (p?.ing || []).map((n) => ingSt2(t, n)); return x.includes("out") ? "out" : x.includes("low") ? "low" : ""; };
const todayIdx = () => (new Date().getDay() + 6) % 7;
// Gruppi ricetta di spesa e dispensa (Progetti, 22/12/2026): le voci con lo stesso rec stanno insieme; proposti anche i nomi delle ricette del menù
const recNames = (t) => [...new Map(t.items.flatMap((i) => (i.kind === "pasto" ? i.blocks || [] : [i.rec])).filter(Boolean).map((n) => [lc(n), n])).values()].sort((a, b) => a.localeCompare(b, "it"));
const recRead = (t, id) => { const v = $(id)?.value.trim() || ""; return recNames(t).find((n) => lc(n) === lc(v)) || v; }; // stesso nome, stesso gruppo
const recGroups = (l) => { const m = new Map();
  for (const i of l) if (i.rec) { const k = lc(i.rec); m.has(k) || m.set(k, [i.rec, []]); m.get(k)[1].push(i); }
  return [...m.values()].sort((a, b) => a[0].localeCompare(b[0], "it")); };
const recHead = (n, c) => `<h3 class="td-cat rc-h"><span class="grow">🍳 ${esc(n)} <small>(${c})</small></span><button type="button" class="tonal small" data-act="rc-edit" data-n="${esc(n)}" aria-label="Modifica il gruppo ${esc(n)}" title="Cambia nome o sciogli il gruppo">✏️</button></h3>`;
const recField = (id, v) => `<input id="${id}" class="num c-rec" data-list="ricette" value="${esc(v)}" placeholder="Ricetta (se serve)" aria-label="Ricetta (se serve)" autocomplete="off">`;
function ciboCard(t) {
  const sp = cKind(t, "spesa"), d = cKind(t, "disp"), fin = d.filter((i) => i.st !== "ok").length, outN = d.filter((i) => i.st === "out").length;
  const oggi = MEALS.map(([k]) => pastoSt(t, pastoOf(t, todayIdx(), k))), ms = oggi.includes("out") ? "bad" : oggi.includes("low") ? "mid" : "good";
  return `<span class="card-covers">${tile("#2196f3", "🛒", sp.length, "Da comprare")}${tile("", "🏠", fin || "✓", "Dispensa", outN ? "bad" : fin ? "mid" : "good")}${
    tile("", "📅", DAYS[todayIdx()].slice(0, 3), "Menù di oggi", ms)}</span>
    ${cardTxt(t)}`;
}
function renderCibo() {
  const t = tr(), tab = ["spesa", "disp", "menu"].includes(pref.ciboTab) ? pref.ciboTab : "spesa";
  if (!$("#cibo")) app.innerHTML = `<header class="bar"><button class="pill" data-act="home" aria-label="Torna a FullTrak">←<span class="pill-t"> FullTrak</span></button>
      <h1>${esc(t.name)}</h1><span id="sync">${syncHtml()}</span>
      <button type="button" class="icon-btn" data-act="track-look" title="Aspetto di questo tracciamento">🎨</button></header><main class="wrap"><div id="cibo"></div></main>`;
  $("#sync").innerHTML = syncHtml();
  const sp = cKind(t, "spesa"), disp = cKind(t, "disp"), out = disp.filter((i) => i.st !== "ok").length;
  const names = [...new Map([...disp, ...sp].map((i) => [lc(i.name), i.name])).values()].sort((a, b) => a.localeCompare(b, "it"));
  const tabBtn = (k, l) => `<button type="button" role="tab" class="${tab === k ? "on" : ""}" aria-selected="${tab === k}" data-act="cibo-tab" data-v="${k}">${l}</button>`;
  let body = "";
  const rec = $("#c-rec")?.value || ""; // resta scritta: si aggiungono di fila gli ingredienti della stessa ricetta
  if (tab === "spesa") {
    const rg = recGroups(sp), rest = sp.filter((i) => !i.rec);
    const row = (i) => { const d = dispOf(t, i.name); return `<li class="todo-row"><button class="td-check" data-act="sp-buy" data-id="${esc(i.id)}" aria-label="Comprato: ${esc(i.name)}" title="Comprato: va in dispensa">✓</button>
        <button type="button" class="sp-name" data-act="dp-edit" data-id="${esc(i.id)}"><b>${esc(i.name)}${qTxt(i) ? ` <span class="c-q">${esc(qTxt(i))}</span>` : ""}</b>${d ? `<small>in dispensa: ${DST[d.st] || DST.ok}${qTxt(d) ? ` (${esc(qTxt(d))})` : ""}</small>` : ""}</button>
        <button type="button" class="x" data-act="sp-del" data-id="${esc(i.id)}" aria-label="Togli ${esc(i.name)} dalla spesa">×</button></li>`; };
    body = `<form id="sp-add" class="todo-add" autocomplete="off"><input id="sp-text" class="search" data-list="cibi" placeholder="Cosa devi comprare…" aria-label="Cosa devi comprare">
      ${qFields("sp")}${recField("c-rec", rec)}<button class="filled">+ Aggiungi</button></form>
    ${rg.map(([n, l]) => `${recHead(n, l.length)}<ol class="pays todo">${l.map(row).join("")}</ol>`).join("")}${rg.length && rest.length ? `<h3 class="td-cat">Senza ricetta <small>(${rest.length})</small></h3>` : ""}
    ${rest.length || !sp.length ? `<ol class="pays todo">${rest.map(row).join("") || `<li class="sub">Lista della spesa vuota 🎉</li>`}</ol>` : ""}`;
  } else if (tab === "disp") {
    const cur = $("#dp-cat")?.value || "";
    const groups = [...t.cats, { id: "", name: "Senza categoria", color: "" }].map((x) => [x, disp.filter((i) => !i.rec && (t.cats.some((c) => c.id === i.cat) ? i.cat : "") === x.id)
      .sort((a, b) => a.name.localeCompare(b.name, "it"))]).filter(([, l]) => l.length);
    const az = (a, b) => a.name.localeCompare(b.name, "it"), heads = [...recGroups(disp).map(([n, l]) => [recHead(n, l.length), l.sort(az)]),
      ...groups.map(([x, l]) => [`<h3 class="td-cat"><span class="dot" style="--c:${col(x.color) || "var(--muted)"}"></span>${esc(x.name)} <small>(${l.length})</small></h3>`, l])];
    body = `<form id="dp-add" class="todo-add" autocomplete="off"><input id="dp-text" class="search" data-list="cibi" placeholder="Cosa hai in casa…" aria-label="Cosa hai in casa">${qFields("dp")}
        ${t.cats.length ? `<span id="td-catbox"><select id="dp-cat" class="num" aria-label="Categoria"><option value="">Senza categoria</option>${t.cats.map((x) => `<option value="${esc(x.id)}" ${cur === x.id ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select></span>` : ""}
        ${recField("c-rec", rec)}<button class="filled">+ Aggiungi</button><button type="button" class="tonal" data-act="tcats">Categorie</button></form>
      ${heads.map(([h, l]) => `${h}
        <ol class="pays">${l.map((i) => `<li class="disp-row"><button type="button" class="dp-name" data-act="dp-edit" data-id="${esc(i.id)}">${esc(i.name)}${qTxt(i) ? ` <span class="c-q">${esc(qTxt(i))}</span>` : ""}</button>
          <span class="dp-st" role="group" aria-label="Stato di ${esc(i.name)}">${Object.entries(DST).map(([k, l]) => `<button type="button" class="${(i.st || "ok") === k ? "on" : ""}" aria-pressed="${(i.st || "ok") === k}"
            data-act="dp-st" data-id="${esc(i.id)}" data-v="${k}">${l}</button>`).join("")}</span></li>`).join("")}</ol>`).join("") || `<ol class="pays"><li class="sub">Dispensa vuota: scrivi qui sopra cosa hai in casa.</li></ol>`}`;
  } else body = `<div class="menu-days">${DAYS.map((dn, di) => `<section class="menu-day ${di === todayIdx() ? "today" : ""}"><h3 class="td-cat">${dn}${di === todayIdx() ? " <small>(oggi)</small>" : ""}</h3>
      <ol class="pays">${MEALS.map(([k, n]) => { const p = pastoOf(t, di, k), st = pastoSt(t, p); return `<li><button type="button" class="pay meal ${st ? "m-" + st : ""}" data-act="ml-edit" data-d="${di}" data-m="${k}">
        <span class="pay-w"><b>${n}${st ? ` <small class="ml-warn">${st === "out" ? "manca qualcosa" : "qualcosa sta finendo"}</small>` : ""}</b>${p?.note ? `<small class="ml-note">${esc(p.note)}</small>` : ""}${
        p?.ing?.length ? pastoBl(p).map((b, i) => ({ ...b, i })).filter((b) => b.ing.length).map((b, _, a) => `${a.length > 1 || b.name ? `<small class="ml-bn">${esc(b.name || "Ricetta " + (b.i + 1))}</small>` : ""}<span class="chips">${b.ing.map((x) => `<span class="chip ing-${ingSt2(t, x)}">${esc(ingTxt(x))}</span>`).join("")}</span>`).join("") : ""}${!p?.note && !p?.ing?.length ? `<small>+ scrivi</small>` : ""}</span></button></li>`; }).join("")}</ol></section>`).join("")}</div>`;
  $("#cibo").innerHTML = `<div class="seg cibo-tabs" role="tablist">${tabBtn("spesa", `🛒 Spesa (${sp.length})`)}${tabBtn("disp", `🏠 Dispensa${out ? ` (${out})` : ""}`)}${tabBtn("menu", "📅 Menù")}</div>
    ${body}<datalist id="cibi">${names.map((n) => `<option value="${esc(n)}">`).join("")}</datalist><datalist id="ricette">${recNames(t).map((n) => `<option value="${esc(n)}">`).join("")}</datalist>`;
}
// Quantità e unità delle voci di spesa e dispensa: qty = numero (o assente), unit = una chiave di CU
const CU = [["", "—"], ["pz", "pezzi"], ["g", "g"], ["kg", "kg"], ["ml", "ml"], ["l", "l"], ["conf", "confezioni"]];
const CU_SHORT = { pz: "pz", conf: "conf." };
const qNum = (v) => { let x = String(v ?? "").trim(); x = /^\d{1,3}(\.\d{3})+(,\d+)?$/.test(x) ? x.replace(/\./g, "") : x; // "1.000" = mille, "1.5" = uno e mezzo
  const n = Number(x.replace(",", ".")); return n > 0 ? Math.round(n * 1000) / 1000 : null; };
const qTxt = (i) => (i.qty ? `${i.qty.toLocaleString("it-IT")}${i.unit ? " " + (CU_SHORT[i.unit] || i.unit) : ""}` : "");
const qFields = (id, i = {}) => `<input id="${id}-qty" class="num c-qty" inputmode="decimal" value="${i.qty ? esc(i.qty.toLocaleString("it-IT")) : ""}" placeholder="Quantità" aria-label="Quantità" autocomplete="off">
  <select id="${id}-unit" class="num c-unit" aria-label="Unità di misura">${CU.map(([k, l]) => `<option value="${k}" ${(i.unit || "") === k ? "selected" : ""}>${l}</option>`).join("")}</select>`;
const qRead = (id) => { const qty = qNum($(`#${id}-qty`)?.value); return { qty, unit: qty ? $(`#${id}-unit`)?.value || "" : "" }; };
const qBuy = (d, i) => (!i.qty ? {} : d?.qty && d.st !== "out" && (d.unit || "") === (i.unit || "") ? { qty: Math.round((d.qty + i.qty) * 1000) / 1000, unit: i.unit || "" } : { qty: i.qty, unit: i.unit || "" });
const cAdd = (t, o) => { const it = { id: uid(), ...o, u: Date.now() }; t.items.push(it); return it; };
const recSet = (t, k, rec) => { for (const i of t.items) if (i.rec && lc(i.rec) === k) Object.assign(i, { rec, u: Date.now() }); persist(); renderCibo(); };
const ingChip = (t, o) => { const n = o.n.trim(), a = (o.alt || "").trim(), s = ingSt2(t, { n, alt: a });
  return n || a ? `<span class="chip ing-${s}">${s !== "out" ? DST[s] : a ? "mancano tutti e due" : dispOf(t, n) ? "finito" : "non in dispensa"}</span>` : `<span></span>`; };
function renderMeal() {
  const m = mdraft, t = tr();
  dlg.innerHTML = `<form class="sheet" method="dialog"><h2>${DAYS[m.day]} · ${MEALS.find(([k]) => k === m.meal)[1]}</h2>
    <label class="f"><span>Cosa mangiare</span><textarea id="ml-note" rows="7">${esc(m.note)}</textarea></label>
    ${m.bl.map((bk, bi) => `<div class="ml-blk"><div class="ml-r ml-bh"><h3 class="td-cat">${m.bl.length > 1 ? "" : "Ingredienti"}</h3>${m.bl.length > 1 ? `<input class="num" data-bn="${bi}" value="${esc(bk.name)}" placeholder="Ricetta ${bi + 1}" aria-label="Nome della ricetta ${bi + 1}" autocomplete="off">
      <button type="button" class="x" data-act="ml-bl-del" data-b="${bi}" aria-label="Togli la ricetta ${bi + 1}">×</button>` : ""}</div>
    ${bk.ing.map((x, i) => { const k = `${bi}.${i}`; return `<div class="ml-ing"><div class="ml-r"><input class="num" data-ing="${k}" data-f="n" data-list="cibi" value="${esc(x.n)}" aria-label="Ingrediente ${i + 1}" placeholder="es. riso basmati" autocomplete="off">
      ${ingChip(t, x)}<button type="button" class="x" data-act="ml-ing-del" data-i="${k}" aria-label="Togli l'ingrediente">×</button></div>
      ${x.alt != null ? `<div class="ml-r"><span class="ml-o">oppure</span><input class="num" data-ing="${k}" data-f="alt" data-list="cibi" value="${esc(x.alt)}" aria-label="In alternativa a ingrediente ${i + 1}" placeholder="es. pasta integrale" autocomplete="off">
        <button type="button" class="x" data-act="ml-alt" data-i="${k}" aria-label="Togli l'alternativa">×</button></div>` : ""}
      <div class="ml-r"><input class="num c-qty" data-ing="${k}" data-f="qty" inputmode="decimal" value="${esc(x.qty)}" placeholder="Quantità" aria-label="Quantità di ingrediente ${i + 1}" autocomplete="off">
        <select class="num c-unit" data-ing="${k}" data-f="unit" aria-label="Unità di misura">${CU.map(([k, l]) => `<option value="${k}" ${(x.unit || "") === k ? "selected" : ""}>${l}</option>`).join("")}</select>
        ${x.alt == null ? `<button type="button" class="tonal small" data-act="ml-alt" data-i="${k}" title="Uno dei due deve esserci">+ oppure…</button>` : ""}</div></div>`; }).join("")}
    <div><button type="button" class="tonal small" data-act="ml-ing-add" data-b="${bi}">+ Ingrediente</button></div></div>`).join("")}
    <div><button type="button" class="tonal small" data-act="ml-bl-add">+ Altra ricetta</button></div>
    <div class="actions"><span class="grow"></span><button type="button" class="text" data-act="close">Annulla</button>
      <button type="button" class="filled" data-act="ml-save">Salva</button></div></form>`;
}
let mdraft = null;
const mlIng = (k) => { const [b, i] = k.split(".").map(Number); return mdraft.bl[b].ing[i]; };
dlg.addEventListener("input", (e) => {
  if (!mdraft) return;
  if (e.target.id === "ml-note") mdraft.note = e.target.value;
  else if (e.target.dataset.ing) mlIng(e.target.dataset.ing)[e.target.dataset.f] = e.target.value;
  else if (e.target.dataset.bn) mdraft.bl[+e.target.dataset.bn].name = e.target.value;
});
dlg.addEventListener("change", (e) => { // aggiorna "c'è / finito" accanto (e i select delle unità)
  if (!mdraft || !e.target.dataset.ing) return;
  const x = mlIng(e.target.dataset.ing); x[e.target.dataset.f] = e.target.value;
  if (e.target.dataset.f === "n" || e.target.dataset.f === "alt") e.target.closest(".ml-ing").querySelector(".chip").outerHTML = ingChip(tr(), x);
});
app.addEventListener("submit", (e) => {
  if (e.target.id !== "sp-add" && e.target.id !== "dp-add") return;
  e.preventDefault();
  const t = tr(), sp = e.target.id === "sp-add", inp = $(sp ? "#sp-text" : "#dp-text"), name = inp.value.trim();
  if (!name) return;
  const q = qRead(sp ? "sp" : "dp"), rec = recRead(t, "#c-rec"), r = rec ? { rec } : {};
  if (sp) {
    const s = cKind(t, "spesa").find((i) => lc(i.name) === lc(name));
    if (s && (!rec || s.rec === rec)) return toast("È già nella spesa");
    if (s) { Object.assign(s, { rec, u: Date.now() }); toast(`Era già nella spesa: ora è in «${rec}» ✓`); }
    else { cAdd(t, { kind: "spesa", name, ...q, ...r }); toast("Aggiunto ✓"); }
  }
  else {
    const d = dispOf(t, name), cat = $("#dp-cat")?.value || "";
    if (d) Object.assign(d, { st: "ok", cat: cat || d.cat, ...(q.qty ? q : {}), ...r, u: Date.now() }); else cAdd(t, { kind: "disp", name, cat, st: "ok", ...q, ...r });
    toast(d ? "C'era già: ora «c'è» ✓" : "In dispensa ✓");
  }
  persist(); renderCibo();
  $(sp ? "#sp-text" : "#dp-text").value = ""; $(sp ? "#sp-qty" : "#dp-qty").value = "";
  if (matchMedia("(pointer: fine)").matches) $(sp ? "#sp-text" : "#dp-text").focus();
});
Object.assign(act, {
  "cibo-tab"(b) { pref.ciboTab = b.dataset.v; savePref(); renderCibo(); if (b.dataset.v === "menu") $(".menu-day.today")?.scrollIntoView({ block: "start" }); },
  "sp-buy"(b) { // comprato: esce dalla spesa e in dispensa diventa "c'è"
    const t = tr(), i = t.items.find((x) => x.id === b.dataset.id), d = dispOf(t, i.name);
    todoDel(t, [i.id]);
    const q = { ...qBuy(d, i), ...(i.rec ? { rec: i.rec } : {}) }; // la quantità comprata va in dispensa (stessa unità e c'era ancora: si somma)
    if (d) Object.assign(d, { st: "ok", ...q, u: Date.now() }); else cAdd(t, { kind: "disp", name: i.name, cat: "", st: "ok", ...q });
    persist(); renderCibo(); toast("Comprato: in dispensa ✓");
  },
  async "sp-del"(b) {
    const t = tr(), i = t.items.find((x) => x.id === b.dataset.id);
    if (!(await ask(`Togliere "${i.name}" dalla spesa?`, { ok: "Togli" }))) return;
    todoDel(t, [i.id]); persist(); renderCibo();
  },
  async "dp-st"(b) {
    const t = tr(), i = t.items.find((x) => x.id === b.dataset.id), st = b.dataset.v;
    if ((i.st || "ok") === st) return;
    i.st = st; i.u = Date.now(); persist(); renderCibo();
    if (st !== "ok" && !inSpesa(t, i.name) && await ask(`"${i.name}" ${st === "out" ? "è finito" : "sta finendo"}: lo metto nella lista della spesa?`, { ok: "Metti nella spesa", cancel: "No" })) {
      cAdd(t, { kind: "spesa", name: i.name, ...(i.rec ? { rec: i.rec } : {}) }); persist(); renderCibo(); toast("Nella spesa ✓");
    }
  },
  "dp-edit"(b) {
    const t = tr(), i = t.items.find((x) => x.id === b.dataset.id);
    const sp = i.kind === "spesa";
    dlg.innerHTML = `<form class="sheet" method="dialog"><h2>${sp ? "Da comprare" : "In dispensa"}</h2>
      <label class="f"><span>Nome</span><input id="dpe-name" value="${esc(i.name)}" autocomplete="off"></label>
      <div class="f"><span>Quantità e unità</span><div class="c-qrow">${qFields("dpe", i)}</div></div>
      ${!sp && t.cats.length ? `<label class="f"><span>Categoria</span><select id="dpe-cat"><option value="">Senza categoria</option>${t.cats.map((x) => `<option value="${esc(x.id)}" ${i.cat === x.id ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select></label>` : ""}
      <label class="f"><span>Ricetta (se serve)</span>${recField("dpe-rec", i.rec || "")}</label>
      <div class="actions"><button type="button" class="text danger" data-act="dp-del" data-id="${esc(i.id)}">Elimina</button><span class="grow"></span>
        <button type="button" class="text" data-act="close">Annulla</button><button type="button" class="filled" data-act="dp-save" data-id="${esc(i.id)}">Salva</button></div></form>`;
    dlg.showModal();
  },
  "dp-save"(b) {
    const i = tr().items.find((x) => x.id === b.dataset.id), name = $("#dpe-name").value.trim();
    if (!name) return ask("Scrivi il nome.", { cancel: null });
    if ($("#dpe-qty").value.trim() && !qNum($("#dpe-qty").value)) return ask("La quantità dev'essere un numero, es. 2 o 1,5 (o lasciala vuota).", { cancel: null });
    Object.assign(i, { name, ...qRead("dpe"), cat: $("#dpe-cat")?.value ?? i.cat, rec: recRead(tr(), "#dpe-rec"), u: Date.now() }); persist(); dlg.close(); renderCibo();
  },
  "rc-edit"(b) { // gruppo ricetta: il nome vale sia in spesa sia in dispensa
    const n = b.dataset.n;
    dlg.innerHTML = `<form class="sheet" method="dialog"><h2>Gruppo ricetta</h2>
      <label class="f"><span>Nome</span><input id="rc-name" data-list="ricette" value="${esc(n)}" autocomplete="off"></label>
      <p class="sub">Vale sia nella spesa sia nella dispensa.</p>
      <div class="actions"><button type="button" class="text danger" data-act="rc-off" data-n="${esc(n)}">Sciogli</button><span class="grow"></span>
        <button type="button" class="text" data-act="close">Annulla</button><button type="button" class="filled" data-act="rc-save" data-n="${esc(n)}">Salva</button></div></form>`;
    dlg.showModal();
  },
  "rc-save"(b) {
    const n = $("#rc-name").value.trim(), t = tr(), k = lc(b.dataset.n);
    if (!n) return ask("Scrivi il nome della ricetta.", { cancel: null });
    recSet(t, k, lc(n) === k ? n : recRead(t, "#rc-name")); dlg.close(); toast("Salvato ✓");
  },
  async "rc-off"(b) {
    if (!(await ask(`Sciogliere il gruppo "${b.dataset.n}"? Le voci restano nella spesa e nella dispensa, senza ricetta.`, { ok: "Sciogli" }))) return;
    recSet(tr(), lc(b.dataset.n), ""); delete dlg.dataset.dirty; dlg.close();
  },
  async "dp-del"(b) {
    const t = tr(), i = t.items.find((x) => x.id === b.dataset.id);
    if (!(await ask(`Togliere "${i.name}" dalla ${i.kind === "spesa" ? "spesa" : "dispensa"}?`, { ok: "Togli" }))) return;
    todoDel(t, [i.id]); persist(); dlg.close(); renderCibo();
  },
  "ml-edit"(b) {
    const d = +b.dataset.d, m = b.dataset.m, p = pastoOf(tr(), d, m);
    mdraft = { day: d, meal: m, note: p?.note || "", bl: pastoBl(p).map((b) => ({ name: b.name, ing: b.ing.map((x) => { const o = ingO(x); return { n: o.n, alt: o.alt ?? null, qty: o.qty ? o.qty.toLocaleString("it-IT") : "", unit: o.unit || "" }; }) })) };
    renderMeal(); dlg.showModal();
  },
  "ml-alt"(b) { const x = mlIng(b.dataset.i); x.alt = x.alt == null ? "" : null; renderMeal(); if (x.alt != null) dlg.querySelector(`[data-ing="${b.dataset.i}"][data-f="alt"]`)?.focus(); },
  "ml-ing-add"(b) { const bi = +b.dataset.b, l = mdraft.bl[bi].ing; l.push({ n: "", alt: null, qty: "", unit: "" }); renderMeal(); dlg.querySelector(`[data-ing="${bi}.${l.length - 1}"][data-f="n"]`)?.focus(); },
  "ml-ing-del"(b) { const [bi, i] = b.dataset.i.split(".").map(Number); mdraft.bl[bi].ing.splice(i, 1); renderMeal(); },
  "ml-bl-add"() { mdraft.bl.push({ name: "", ing: [{ n: "", alt: null, qty: "", unit: "" }] }); renderMeal(); dlg.querySelector(`[data-bn="${mdraft.bl.length - 1}"]`)?.focus(); },
  async "ml-bl-del"(b) { const bi = +b.dataset.b, bk = mdraft.bl[bi];
    if (bk.ing.some((x) => x.n.trim() || (x.alt || "").trim()) && !(await ask(`Togliere ${bk.name.trim() ? `«${bk.name.trim()}»` : `la ricetta ${bi + 1}`} con i suoi ingredienti?`, { ok: "Togli" }))) return;
    mdraft.bl.splice(bi, 1); renderMeal(); },
  "ml-save"() {
    const t = tr(), id = `m-${mdraft.day}-${mdraft.meal}`, p = t.items.find((x) => x.id === id);
    const ing = [], blocks = [];
    for (const bk of mdraft.bl) { // ricette vuote e senza nome si tolgono
      const seen = new Set(), n0 = ing.length;
      for (const x of bk.ing) { // senza nome ma con l'alternativa: l'alternativa diventa il nome; uguali = uno solo
      let n = x.n.trim(), alt = (x.alt || "").trim(); if (!n) [n, alt] = [alt, ""];
      if (!n || seen.has(lc(n))) continue; seen.add(lc(n));
      const qty = qNum(x.qty), o = { n, ...(alt && lc(alt) !== lc(n) ? { alt } : {}), ...(qty ? { qty, unit: x.unit || "" } : {}) };
      if (blocks.length) o.b = blocks.length;
      ing.push(Object.keys(o).length === 1 ? n : o); // solo il nome = testo come prima
    }
      if (ing.length > n0 || bk.name.trim()) blocks.push(bk.name.trim());
    }
    const v = { note: mdraft.note.trim(), ing, blocks: blocks.length > 1 || blocks[0] ? blocks : [], u: Date.now() };
    if (p) Object.assign(p, v); else t.items.push({ id, kind: "pasto", day: mdraft.day, meal: mdraft.meal, ...v });
    persist(); dlg.close(); renderCibo(); toast("Salvato ✓");
  },
});
dlg.addEventListener("close", () => { mdraft = null; });

/* Progetti = bacheca come le card di uno sviluppo: Da fare → Prossimo prompt → Fatte.
   item.stage: "" (da fare) | "next" (prossimo prompt); fatta = done (lo stage resta: "Rifai" la rimette dov'era). */
function projBoard(t, open, done, tcat, all) {
  const btn = (i, to, ic, label) => `<button type="button" class="x b-move" data-act="td-stage" data-id="${esc(i.id)}" data-to="${to}" title="${label}" aria-label="${label}: ${esc(i.text)}">${ic}</button>`;
  const card = (i, n, btns) => `<li class="todo-row bcard"><button class="pay td-text" data-act="td-edit" data-id="${esc(i.id)}"><span class="pay-w">
      <b>${n >= 0 ? `<span class="td-n">${n + 1}.</span> ` : ""}${esc(i.text)}</b>${(all && tcat(i)) || i.due || i.wait ? `<small>${[
      all && tcat(i) ? `${catDot(t, i.cat, tcat(i).color)}${esc(tcat(i).name)}` : "",
      i.due ? `<span class="${!i.done && i.due < ymd() ? "danger" : ""}">entro ${esc(showDate(i.due))}</span>` : "", i.wait ? `in attesa di ${esc(i.wait)}` : ""].filter(Boolean).join(" · ")}</small>` : ""}</span></button>
    <span class="b-btns">${btns(i)}</span></li>`;
  const col3 = (cls, title, l, btns, empty, extra = "") => `<section class="bcol ${cls}"><h3 class="td-cat">${title} <small>(${l.length})</small></h3>
    <ol class="pays todo">${l.map((i, n) => card(i, cls === "b-todo" ? n : -1, btns)).join("") || `<li class="sub">${empty}</li>`}</ol>${extra}</section>`;
  return `<div class="board">
    ${col3("b-todo", "Da fare", open.filter((i) => i.stage !== "next"), (i) => btn(i, "next", "→", "Al prossimo prompt"), "Niente da fare 🎉")}
    ${col3("b-next", "Prossimo prompt", open.filter((i) => i.stage === "next"), (i) => btn(i, "todo", "←", "Torna in Da fare") + btn(i, "done", "✓", "Fatta"), "Sposta qui con → le cose da fare nel prossimo prompt")}
    ${col3("b-done", "Fatte", done, (i) => btn(i, "undo", "↩", "Rifai"), "Ancora niente",
      done.length ? `<div class="actions"><span class="grow"></span><button class="text danger" data-act="td-clear">Togli le fatte</button></div>` : "")}</div>`;
}
act["td-stage"] = (b) => {
  const i = tr().items.find((x) => x.id === b.dataset.id), to = b.dataset.to;
  if (to === "done" || to === "undo") i.done = to === "done"; else i.stage = to === "next" ? "next" : "";
  i.u = Date.now(); persist(); renderTodo();
  toast({ next: "Nel prossimo prompt ✓", todo: "In Da fare", done: "Fatta ✓", undo: "Da rifare" }[to]);
};
// Vista per categoria/progetto (di questo dispositivo, per lista): null = tutte, "" = senza
function tdView(t) { const v = pref.tdView?.[t.id]; return t.cats.length && (v === "" || t.cats.some((x) => x.id === v)) ? v : null; }
// Tag delle voci (item.tags = ["salotto", …]): vista per dispositivo in pref.tdTag[id tracker], null = tutti
const tdTags = (t) => [...new Set(t.items.flatMap((i) => i.tags || []))].sort((a, b) => a.localeCompare(b, "it"));
function tdTag(t) { const v = pref.tdTag?.[t.id]; return v != null && tdTags(t).includes(v) ? v : null; }
function tdIn(t, i) { const vc = tdView(t), tg = tdTag(t); return (vc === null || (t.cats.some((x) => x.id === i.cat) ? i.cat : "") === vc) && (tg === null || !!i.tags?.includes(tg)); }
const tagsParse = (s) => s.split(",").map((g) => g.trim().replace(/^#+/, "").trim()).filter((g, k, l) => g && l.findIndex((h) => h.toLowerCase() === g.toLowerCase()) === k); // senza doppioni (vale il primo)
act["td-tag"] = (b) => { pref.tdTag = { ...pref.tdTag, [tr().id]: b.dataset.v === "*" ? null : b.dataset.v }; savePref(); renderTodo(); };
act["td-tagadd"] = (b) => { const f = dlg.querySelector('[data-o="tagsTxt"]'), l = tagsParse(f.value);
  if (!l.some((g) => g.toLowerCase() === b.dataset.tag.toLowerCase())) f.value = [...l, b.dataset.tag].join(", ");
  odraft.tagsTxt = f.value; f.dispatchEvent(new Event("input", { bubbles: true })); };
act["td-view"] = (b) => { const v = b.dataset.v === "*" ? null : b.dataset.v;
  if (v === null && navTop === "cat") { history.back(); return; } // "Tutte" = come Indietro: toglie il passo (popstate rimette l'elenco)
  if (v !== null && navTop === "sezione") navPush("cat");
  pref.tdView = { ...pref.tdView, [tr().id]: v }; savePref(); if ($("#td-cat")) $("#td-cat").value = v || ""; render(); scrollTo(0, 0); };
function renderTodoEdit() {
  const o = odraft;
  dlg.innerHTML = `<form class="sheet" method="dialog"><h2>${tr().names ? "Nome" : "Cosa da fare"}</h2>
    <label class="f"><span>${tr().names ? "Nome" : "Cosa"}</span><input data-o="text" value="${esc(o.text)}" autocomplete="off"></label>
    ${tr().names ? "" : `<div class="grid2"><label class="f"><span>Entro (se c'è)</span><input type="date" data-o="due" value="${esc(o.due || "")}"></label>
      <label class="f"><span>In attesa di</span><input data-o="wait" value="${esc(o.wait || "")}" placeholder="es. risposta del medico" autocomplete="off"></label></div>`}
    <label class="f"><span>Link (se c'è)</span><input data-o="url" type="url" inputmode="url" value="${esc(o.url || "")}" placeholder="https://…" autocomplete="off"></label>
    <label class="f"><span>Tag (separati da virgola)</span><input data-o="tagsTxt" value="${esc(o.tagsTxt)}" placeholder="es. salotto, regali" autocomplete="off"></label>
    ${tdTags(tr()).length ? `<div class="chips td-tagpick" role="group" aria-label="Aggiungi un tag già usato">${tdTags(tr()).map((g) => `<button type="button" class="fchip" data-act="td-tagadd" data-tag="${esc(g)}">+ #${esc(g)}</button>`).join("")}</div>` : ""}
    ${tr().cats.length ? `<label class="f"><span>${tdw(tr()).cat}</span><select data-o="cat"><option value="">${tdw(tr()).none}</option>${tr().cats.map((x) =>
      `<option value="${esc(x.id)}" ${o.cat === x.id ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select></label>` : ""}
    <div class="actions"><button type="button" class="text danger" data-act="td-del">Elimina</button><span class="grow"></span>
      <button type="button" class="text" data-act="close">Annulla</button><button type="button" class="filled" data-act="td-save">Salva</button></div></form>`;
}
dlg.addEventListener("input", (e) => { const k = e.target.dataset.o; if (k && odraft) odraft[k] = e.target.value; });
app.addEventListener("submit", (e) => {
  if (e.target.id !== "todo-add") return;
  e.preventDefault();
  const text = $("#td-text").value.trim();
  if (!text) return;
  const now = Date.now();
  tr().items.push({ id: uid(), text, done: false, due: "", wait: "", cat: $("#td-cat")?.value || "", c: now, u: now });
  persist(); renderTodo(); toast(tr().names ? "Aggiunto ✓" : "Aggiunta ✓");
  $("#td-text").value = "";
  if (matchMedia("(pointer: fine)").matches) $("#td-text").focus();
});
function renderTodoCats() {
  const t = tr(), W = tdw(t), n = (id) => t.items.filter((i) => i.cat === id).length;
  dlg.innerHTML = `<form class="sheet" method="dialog"><h2>${t.proj ? "Progetti" : t.type === "quiz" ? "Categorie dei quiz" : t.type === "libri" ? "Collezioni della libreria" : t.type === "cibo" ? "Categorie della dispensa" : t.names ? "Categorie delle liste" : "Categorie delle cose da fare"}</h2>
    ${tdraft.map((x, i) => `<div class="tier-edit cat-edit"><input type="color" value="${col(x.color)}" data-t="${i}.color" aria-label="Colore">
        <input class="num" type="text" value="${esc(x.name)}" data-t="${i}.name" aria-label="Nome" placeholder="${W.ex}">
        <span class="sub grow">${n(x.id)} ${t.type === "quiz" ? "quiz" : t.type === "libri" ? "elementi" : t.type === "cibo" ? "voci" : t.names ? "nomi" : "cose"}</span>
        <button type="button" class="x" data-act="cat-move" data-i="${i}" data-d="-1" aria-label="Su" ${i ? "" : "disabled"}>↑</button>
        <button type="button" class="x" data-act="cat-move" data-i="${i}" data-d="1" aria-label="Giù" ${i < tdraft.length - 1 ? "" : "disabled"}>↓</button>
        <button type="button" class="x" data-act="cat-del" data-i="${i}" aria-label="Togli">×</button></div>`).join("") || `<p class="sub">${W.nocats}</p>`}
    <div><button type="button" class="tonal small" data-act="cat-add">${W.add}</button></div>
    <div class="actions"><span class="grow"></span><button type="button" class="text" data-act="close">Annulla</button>
      <button type="button" class="filled" data-act="tcats-save">Salva</button></div></form>`;
}
const todoDel = (t, ids) => { const now = Date.now(); for (const id of ids) t.deleted[id] = now; t.items = t.items.filter((i) => !ids.includes(i.id)); };
Object.assign(act, {
  tcats() { tdraft = structuredClone(tr().cats); renderTodoCats(); dlg.showModal(); },
  "tcats-save"() {
    const t = tr(), now = Date.now();
    if (tdraft.some((x) => !x.name.trim())) return ask(t.proj ? "Dai un nome a ogni progetto (o toglilo con ×)." : "Dai un nome a ogni categoria (o toglila con ×).", { cancel: null });
    t.cats = tdraft.map((x) => ({ ...x, name: x.name.trim() })); t.catsU = now;
    for (const i of t.items) if (i.cat && !t.cats.some((x) => x.id === i.cat)) { i.cat = ""; i.u = now; } // categoria tolta: "Senza categoria"
    persist(); dlg.close(); render();
  },
  "td-tog"(b) { const i = tr().items.find((x) => x.id === b.dataset.id); i.done = !i.done; i.u = Date.now(); persist(); renderTodo(); if (i.done) toast("Fatto ✓"); },
  "li-link"(b) { openWeb(b.dataset.url); },
  "td-edit"(b) { odraft = structuredClone(tr().items.find((x) => x.id === b.dataset.id)); odraft.tagsTxt = (odraft.tags || []).join(", "); renderTodoEdit(); dlg.showModal(); },
  "td-save"() {
    const t = tr(), i = t.items.find((x) => x.id === odraft.id);
    if (!odraft.text.trim()) return ask(t.names ? "Scrivi il nome." : "Scrivi cosa devi fare.", { cancel: null });
    let url = (odraft.url || "").trim();
    if (url && !/^[a-z]+:\/\//i.test(url)) url = "https://" + url; // "www.sito.it" → https://www.sito.it
    if (url && !httpsUrl(url)) return ask("Il link deve iniziare con https://", { cancel: null });
    if (i) Object.assign(i, { text: odraft.text.trim(), due: odraft.due || "", wait: (odraft.wait || "").trim(), cat: odraft.cat || "", url, tags: tagsParse(odraft.tagsTxt || ""), u: Date.now() });
    persist(); dlg.close(); renderTodo();
  },
  async "td-del"() {
    if (!(await ask(`Eliminare "${odraft.text}"?`, { ok: "Elimina" }))) return;
    todoDel(tr(), [odraft.id]); persist(); dlg.close(); renderTodo();
  },
  async "td-clear"() {
    const t = tr(); // solo quelle della vista (categoria e tag)
    const ids = t.items.filter((i) => i.done && tdIn(t, i)).map((i) => i.id);
    if (!(await ask(`Togliere ${ids.length === 1 ? "la cosa fatta" : `le ${ids.length} cose fatte`} dall'elenco?`, { ok: "Togli" }))) return;
    todoDel(tr(), ids); persist(); renderTodo();
  },
});

/* ---------- Libreria: copia della biblioteca di Libib (tracker type "libri", id "libri") ----------
   items: {id, cat, kind (tipo di Libib: book, boardgame…), title, authors, isbn, isbn10, desc, pub, date:"AAAA-MM-GG", pages, copies, added,
   st:""|"reading"|"done"|"dropped", began, finished, rating 0–5, tags:[], notes, cover (https, se scelta), imp (ms dell'import), u}.
   cats/catsU = collezioni (finestra Categorie di Cose da fare, parole da tdw). Importa da Libib = i .csv esportati: id "lb-<id Libib>",
   collezione "lc-<nome>" → reimportando non fa doppioni; un elemento cambiato qui dopo l'import (u > imp) resta com'è. */
const LST = { "": "Da leggere", reading: "In lettura", done: "Letto", dropped: "Abbandonato" };
const LKIND = { book: "Libro", boardgame: "Gioco da tavolo", videogame: "Videogioco", movie: "Film", music: "Musica" };
const LSORT = { az: "Titolo A→Z", au: "Autore", new: "Aggiunti di recente", year: "Uscita" };
let lbQ = "", bdraft = null;
const isbnOf = (i) => String(i.isbn || i.isbn10 || "").replace(/[^0-9X]/gi, "");
// Copertina: quella scelta, se no da Open Library per ISBN; se manca prova Google Libri, poi resta il riquadro col titolo
const coverHtml = (i, cls = "") => { const src = httpsUrl(i.cover) || (isbnOf(i) ? `https://covers.openlibrary.org/b/isbn/${isbnOf(i)}-M.jpg?default=false` : "");
  return `<span class="lb-c ${cls}" data-k="${esc(i.id)}"><span class="lb-ph">${esc(i.title || "?")}</span>${src ? `<img class="lb-cov" src="${esc(src)}" alt="" loading="lazy" data-isbn="${esc(isbnOf(i))}">` : ""}</span>`; };
document.addEventListener("error", (e) => {
  const im = e.target;
  if (!im.classList?.contains("lb-cov")) return;
  if (im.dataset.isbn && !im.dataset.g) { im.dataset.g = 1; im.src = gBook(im.dataset.isbn); } else covGone(im);
}, true);
// Libri senza copertina trovata (per dispositivo): nelle schede delle collezioni vanno dopo quelli con l'immagine
const KNOCOV = "fulltrak-senzacopertina", noCov = new Set(JSON.parse(localStorage.getItem(KNOCOV) || "[]"));
const hasCov = (i) => !!(httpsUrl(i.cover) || isbnOf(i)) && !noCov.has(i.id);
function covGone(im) {
  const c = im.closest(".lb-c"); im.remove();
  if (!c?.dataset.k || noCov.has(c.dataset.k)) return;
  noCov.add(c.dataset.k); localStorage.setItem(KNOCOV, JSON.stringify([...noCov]));
  if (c.parentNode?.classList.contains("lb-peek")) c.parentNode.append(c); // al suo posto entra il prossimo con l'immagine (se ce n'è)
}
// Google Libri senza copertina (gNone): si tiene il riquadro col titolo
document.addEventListener("load", (e) => { const im = e.target; if (im.classList?.contains("lb-cov") && im.dataset.g && gNone(im)) covGone(im); }, true);
// Collegamento a una serie di Anime & Manga: book.serie = id della serie (in un tracker "animanga")
// Tipi con «📚 Libri» (di base Manga, Manhwa, Manhua): un libro collegato a una serie di quei tipi diventa letto (con solo l'anime no)
const libT = (t) => (t.types.some((x) => "lib" in x) ? t.types.filter((x) => x.lib).map((x) => x.id) : ["M", "W", "H"]);
const amSeries = () => db.trackers.filter((x) => x.type === "animanga").flatMap((x) => x.items);
const libRead = (s) => db.trackers.some((x) => x.type === "animanga" && x.items.includes(s) && s.types.some((k) => libT(x).includes(k)));
const serieOf = (i) => (i.serie ? amSeries().find((s) => s.id === i.serie) : null);
// Nome (titolo o alternativo) che è l'inizio del titolo del libro senza numero: "Grand Blue (Vol. 3)" → serie "Grand Blue"
const lbMatch = (title, names) => { const b = lbBase(title) || lc(title).trim(); return names.map(lc).filter((n) => n.length >= 3 && (b === n || [" ", ".", ":", ","].some((c) => b.startsWith(n + c)))); };
// Prima ricerca automatica nella scheda del libro: la serie col nome più lungo che corrisponde
const lbGuess = (o) => amSeries().map((s) => [s, Math.max(0, ...lbMatch(o.title || "", [s.title, ...(s.alt || [])]).map((n) => n.length))]).filter(([, n]) => n).sort((a, b) => b[1] - a[1])[0]?.[0];
// Titolo senza il numero del volume (e quello che segue): "Bleach Gazzetta 12" → "bleach gazzetta"; serve a collegare tutti i volumi insieme
const lbBase = (s) => { const x = lc(s).replace(/\[.*?\]/g, " ").replace(/\s+/g, " ").trim(), b = x.replace(/\(?\s*(vol(ume)?\.?|n\.?|n°|nº|#)?\s*\d+\)?[^\d]*$/, "").replace(/[\s.,:;(–-]+$/, "").trim();
  return b !== x && b.length >= 3 ? b : ""; };
// Nella finestra di una serie di Anime & Manga: le copertine dei libri collegati
// Libri non collegati il cui titolo (senza numero) è il nome della serie o uno dei nomi alternativi
function lbFound(d) {
  const names = [d.title, ...(d.alt || [])];
  return (db.trackers.find((x) => x.type === "libri")?.items || []).filter((i) => !i.serie && lbMatch(i.title, names).length);
}
let lbQ2 = ""; // ricerca nella Libreria dalla finestra della serie (si azzera aprendo un'altra serie)
// Righe dei libri da collegare o scollegare: senza ricerca quelli trovati col nome della serie, se no quelli col testo nel titolo
function lbResHtml(d) {
  const all = db.trackers.find((x) => x.type === "libri")?.items || [], q = lc(lbQ2.trim()), cats = db.trackers.find((x) => x.type === "libri")?.cats || [];
  const l = (q ? all.filter((i) => lc(`${i.title} ${i.authors || ""} ${i.isbn || ""}`).includes(q)) : lbFound(d)).sort((a, b) => a.title.localeCompare(b.title, "it", { numeric: true }));
  if (!l.length) return `<p class="sub">${q ? "Nessun libro con questo testo." : "Nessun altro libro trovato col nome della serie: cerca qui sopra."}</p>`;
  return `${!q && l.length > 1 ? `<div><button type="button" class="tonal small" data-act="lb-link-all">📚 Collega tutti (${l.length})</button></div>` : ""}
    <ol class="pays lb-scanned">${l.slice(0, 40).map((i) => { const other = i.serie && i.serie !== d.id ? serieOf(i)?.title : "";
      return `<li class="todo-row">${coverHtml(i, "mini")}<span class="pay-w"><b>${esc(i.title)}</b><small>${esc([cats.find((c) => c.id === i.cat)?.name, other && `collegato a ${other}`].filter(Boolean).join(" · "))}</small></span>
      ${i.serie === d.id ? `<button type="button" class="text" data-act="lb-link1" data-id="${esc(i.id)}" data-v="">Scollega</button>`
        : `<button type="button" class="tonal" data-act="lb-link1" data-id="${esc(i.id)}" data-v="1">Collega</button>`}</li>`; }).join("")}</ol>
    ${l.length > 40 ? `<p class="sub">Altri ${l.length - 40}: scrivi di più per restringere.</p>` : ""}`;
}
function lbLinkedHtml(d, box) {
  const l = (db.trackers.find((x) => x.type === "libri")?.items || []).filter((i) => i.serie === d.id).sort((a, b) => a.title.localeCompare(b.title, "it", { numeric: true }));
  const read = l.filter((i) => i.st === "done").length;
  // Compatto: una riga col numero; copertine e ricerca dentro (riquadro "lbl")
  return box("lbl", `📚 Nella libreria (${l.length}${read ? `, ${read} ${read === 1 ? "letto" : "letti"}` : ""})`, `
    ${l.length ? `<div class="lb-linked">${l.map((i) => `<span title="${esc(i.title)}">${coverHtml(i, "mini")}</span>`).join("")}</div>` : ""}
    ${box("lbs", `🔎 Cerca nella Libreria e collega${lbFound(d).length ? ` (${lbFound(d).length} trovati col nome)` : ""}`, `<input class="search" id="lb-q2" value="${esc(lbQ2)}" placeholder="Titolo, autore o ISBN…" aria-label="Cerca nella Libreria" autocomplete="off">
      <div class="lb-res">${lbResHtml(d)}</div>`)}`);
}
const lbSt = () => (pref.lbSt in LST ? pref.lbSt : null); // filtro per stato (null = tutti)
const lbSort = () => (LSORT[pref.lbSort] ? pref.lbSort : "az");
const lbFind = (i, words) => { const s = `${i.title} ${i.authors} ${i.isbn} ${i.isbn10} ${i.pub} ${(i.tags || []).join(" ")}`.toLowerCase(); return words.every((w) => s.includes(w)); };
function lbList(t, vc) {
  const words = lbQ.toLowerCase().split(/\s+/).filter(Boolean), at = (i) => (t.cats.some((c) => c.id === i.cat) ? i.cat : "");
  const l = t.items.filter((i) => (vc === null || at(i) === vc) && lbFind(i, words) && !(pref.lbNoLink && i.serie) && (lbSt() === null || (i.st || "") === lbSt())), by = lbSort(), ttl = (a, b) => a.title.localeCompare(b.title, "it", { numeric: true });
  return l.sort(by === "au" ? (a, b) => (a.authors || "~").localeCompare(b.authors || "~", "it") || ttl(a, b) : by === "new" ? (a, b) => (b.added || "").localeCompare(a.added || "") || ttl(a, b)
    : by === "year" ? (a, b) => (b.date || "").localeCompare(a.date || "") || ttl(a, b) : ttl);
}
function libriCard(t) {
  const byCat = [...t.cats, { id: "", name: "Senza collezione", color: "" }].map((x) => [x, t.items.filter((i) => (t.cats.some((c) => c.id === i.cat) ? i.cat : "") === x.id).length]).filter(([x, n]) => n || x.id).sort((a, b) => b[1] - a[1]); // in home le collezioni più grandi
  // in home le copertine degli ultimi libri aggiunti (Progetti, 20/12/2026); senza copertine i riquadri delle collezioni
  const cov = [...t.items].filter(hasCov).sort((a, b) => (b.added || "").localeCompare(a.added || "") || (b.u || 0) - (a.u || 0)).slice(0, 6);
  return `<span class="card-covers${cov.length ? " lb-peek" : ""}">${cov.length ? cov.map((i) => coverHtml(i, "mini")).join("") // come nelle schede delle collezioni
    : byCat.slice(0, 6).map(([x, n]) => tile(x.id ? col(x.color) : "", x.id ? catIcon(x) : "📚", n, x.name, x.id ? "" : "none", x.id || "none")).join("") || tile("", "📚", "", "Vuota", "none")}</span>
    ${cardTxt(t)}`;
}
function renderLibri() {
  const t = tr(), vc = tdView(t);
  if (!$("#libri")) app.innerHTML = `<header class="bar"><button class="pill" data-act="home" aria-label="Torna a FullTrak">←<span class="pill-t"> FullTrak</span></button>
      <h1>${esc(t.name)}</h1><span id="sync"></span>
      <button type="button" class="icon-btn" data-act="track-look" title="Aspetto di questo tracciamento">🎨</button></header>
    <main class="wrap"><div class="todo-add"><input id="lb-q" class="search" type="search" value="${esc(lbQ)}" placeholder="Cerca titolo, autore, ISBN…" aria-label="Cerca nella libreria" autocomplete="off">
      <button type="button" class="filled" data-act="lb-add">+ Aggiungi</button><button type="button" class="filled" data-act="lb-scan">📷 Scansiona</button><button type="button" class="tonal" data-act="tcats">Collezioni</button>
      <label class="tonal lb-imp">📥 Importa da Libib<input type="file" id="lb-imp" accept=".csv,text/csv" multiple hidden></label></div>
      <div id="libri"></div></main>`;
  $("#sync").innerHTML = syncHtml();
  const at = (i) => (t.cats.some((c) => c.id === i.cat) ? i.cat : ""), nIn = (id) => t.items.filter((i) => id === null || at(i) === id).length;
  const vbtn = (id, label, c) => `<button type="button" class="fchip ${vc === id ? "on" : ""}" aria-pressed="${vc === id}" data-act="td-view" data-v="${id === null ? "*" : esc(id)}">${
    c !== undefined ? `<span class="dot" style="--c:${col(c) || "var(--muted)"}"></span>` : ""}${esc(label)} <small>${nIn(id)}</small></button>`;
  const views = t.cats.length ? (setTimeout(hsAll), `<div class="hscroll td-views"><button type="button" class="hs-btn hs-l" data-act="hs" data-d="-1" aria-label="Collezioni precedenti">‹</button>
    <div class="fchips" role="group" aria-label="Collezione">${vbtn(null, "Tutte")}${t.cats.map((x) => vbtn(x.id, x.name, x.color)).join("")}${vc === "" || nIn("") ? vbtn("", "Senza collezione", "") : ""}</div>
    <button type="button" class="hs-btn hs-r" data-act="hs" data-d="1" aria-label="Altre collezioni">›</button></div>`) : "";
  const noLink = `<button type="button" class="fchip ${pref.lbNoLink ? "on" : ""}" aria-pressed="${!!pref.lbNoLink}" data-act="lb-nolink">Non collegati</button>`;
  const stBtn = (k, l) => `<button type="button" class="fchip ${lbSt() === k ? "on" : ""}" aria-pressed="${lbSt() === k}" data-act="lb-stf" data-v="${k ?? "*"}">${l}</button>`;
  const filt = `${noLink}<span class="lb-sep" aria-hidden="true"></span>${stBtn(null, "Tutti gli stati")}${Object.entries(LST).map(([k, l]) => stBtn(k, l)).join("")}`;
  const sorts = `<div class="fchips lb-sorts" role="group" aria-label="Filtra">${filt}</div><div class="fchips lb-sorts lb-sorts2" role="group" aria-label="Ordina">${Object.entries(LSORT).map(([k, l]) => `<button type="button" class="fchip ${lbSort() === k ? "on" : ""}" aria-pressed="${lbSort() === k}" data-act="lb-sort" data-v="${k}">${l}</button>`).join("")}</div>`;
  const book = (i) => `<button type="button" class="lb-book" data-act="lb-edit" data-id="${esc(i.id)}">${i.serie ? `<span class="lb-linkb" title="Collegato a ${esc(serieOf(i)?.title || "una serie")} in Anime &amp; Manga">🔗</span>` : ""}${coverHtml(i)}<span class="lb-t">${esc(i.title)}</span>${
    i.authors ? `<small>${esc(i.authors)}</small>` : ""}${i.st ? `<span class="lb-st lb-${i.st}">${LST[i.st]}</span>` : ""}</button>`;
  let body;
  if (!t.items.length) body = `<p class="sub lb-empty">La libreria è vuota. Su <b>libib.com</b>: Impostazioni → Esporta, scarica i file .csv delle tue collezioni e caricali qui con «📥 Importa da Libib». Oppure aggiungi un libro con «+ Aggiungi».</p>`;
  else if (vc === null && !lbQ.trim() && t.cats.length && !pref.lbNoLink && lbSt() === null) { // come la home di Libib: una scheda per collezione con le copertine degli ultimi aggiunti
    const groups = [...t.cats, { id: "", name: "Senza collezione", color: "" }].map((x) => [x, lbList(t, x.id)]).filter(([x, l]) => l.length || x.id);
    body = `<div class="fchips lb-sorts">${filt}</div><div class="home cat-cards lb-cards" data-sort="cats">${groups.map(catCard(t)).join("")}</div>`;
  } else { const l = lbList(t, vc); body = `${sorts}<p class="sub lb-n">${l.length} ${l.length === 1 ? "elemento" : "elementi"}</p>${l.length ? `<div class="lb-grid">${l.map(book).join("")}</div>` : `<p class="sub">Nessun elemento trovato.</p>`}`; }
  $("#libri").innerHTML = views + body;
}
app.addEventListener("input", (e) => { if (e.target.id !== "lb-q") return; lbQ = e.target.value; renderLibri(); });
function renderBook() {
  scanStop?.(); // dalla scansione a una scheda: si spegne la fotocamera
  const o = bdraft, t = tr(), f = (k, label, extra = "") => `<label class="f"><span>${label}</span><input data-b="${k}" value="${esc(o[k] ?? "")}" autocomplete="off" ${extra}></label>`;
  const kinds = { ...LKIND, ...(LKIND[o.kind] ? {} : { [o.kind]: o.kind }) };
  dlg.innerHTML = `<form class="sheet" method="dialog"><h2>${o.isNew ? "Nuovo elemento" : esc(o.title || "Scheda")}</h2>
    <div class="lb-head">${coverHtml(o, "big")}<div class="lb-headf">${f("title", "Titolo")}${f("authors", "Autori")}</div></div>
    <div class="grid2"><label class="f"><span>Collezione</span><select data-b="cat"><option value="">Senza collezione</option>${t.cats.map((x) => `<option value="${esc(x.id)}" ${o.cat === x.id ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select></label>
      <label class="f"><span>Tipo</span><select data-b="kind">${Object.entries(kinds).map(([k, l]) => `<option value="${esc(k)}" ${o.kind === k ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></label></div>
    <div class="lb-isbn">${f("isbn", "ISBN / codice a barre", 'inputmode="numeric"')}<button type="button" class="tonal" data-act="lb-look">🔍 Prendi i dati dall'ISBN</button><button type="button" class="tonal" data-act="lb-amazon">🔎 Cerca su Amazon</button></div>
    <div class="grid2">${f("pub", "Editore")}<label class="f"><span>Data di uscita</span><input type="date" data-b="date" value="${esc(o.date || "")}"></label></div>
    <div class="grid2">${f("pages", "Pagine", 'inputmode="numeric"')}${f("copies", "Copie", 'inputmode="numeric"')}</div>
    <label class="f"><span>Serie in Anime &amp; Manga (se c'è)</span><input data-b="serieTxt" data-list="lb-series" value="${esc(o.serieTxt ?? serieOf(o)?.title ?? "")}" placeholder="Scrivi il nome della serie…" autocomplete="off"></label>
    ${(() => { const g = !(o.serieTxt ?? serieOf(o)) && lbGuess(o); return g ? `<div class="lb-guess"><span class="sub">Forse è <b>${esc(g.title)}</b>${libRead(g) ? "" : " (solo anime: non diventa letto)"}</span>
      <button type="button" class="tonal" data-act="lb-guess" data-v="${esc(g.title)}">Collega</button></div>` : ""; })()}
    <datalist id="lb-series">${[...new Set(amSeries().map((s) => s.title))].sort((a, b) => a.localeCompare(b, "it")).map((n) => `<option value="${esc(n)}">`).join("")}</datalist>
    <h3>Lettura</h3>
    <div class="seg lb-stsel" role="group" aria-label="Stato">${Object.entries(LST).map(([k, l]) => `<button type="button" class="${(o.st || "") === k ? "on" : ""}" aria-pressed="${(o.st || "") === k}" data-act="lb-st" data-v="${k}">${l}</button>`).join("")}</div>
    <div class="grid2"><label class="f"><span>Iniziato il</span><input type="date" data-b="began" value="${esc(o.began || "")}"></label>
      <label class="f"><span>Finito il</span><input type="date" data-b="finished" value="${esc(o.finished || "")}"></label></div>
    <div class="seg lb-stars" role="group" aria-label="Voto">${[0, 1, 2, 3, 4, 5].map((n) => `<button type="button" class="${(+o.rating || 0) === n ? "on" : ""}" aria-pressed="${(+o.rating || 0) === n}" data-act="lb-rate" data-v="${n}" aria-label="${n ? `Voto ${n} su 5` : "Senza voto"}">${n ? n + "★" : "–"}</button>`).join("")}</div>
    ${f("tagsTxt", "Tag (separati da virgola)", 'placeholder="es. preferiti, prestato"')}
    <label class="f"><span>Note</span><textarea data-b="notes" rows="3">${esc(o.notes || "")}</textarea></label>
    <label class="f"><span>Descrizione</span><textarea data-b="desc" rows="5">${esc(o.desc || "")}</textarea></label>
    ${f("cover", "Copertina (link https, se vuoi cambiarla)", 'type="url" inputmode="url" placeholder="https://…"')}
    ${o.added ? `<p class="sub">Aggiunto il ${esc(showDate(o.added))}${o.imp ? " (da Libib)" : ""}</p>` : ""}
    <div class="actions">${o.isNew ? "" : `<button type="button" class="text danger" data-act="lb-del">Elimina</button>`}<span class="grow"></span>
      <button type="button" class="text" data-act="close">Annulla</button><button type="button" class="filled" data-act="lb-save">Salva</button></div></form>`;
}
dlg.addEventListener("input", (e) => { const k = e.target.dataset.b; if (k && bdraft) bdraft[k] = e.target.value; });
// Solo date intere: con solo anno o mese resta vuota (il campo data vuole il giorno, e non lo si inventa)
const lbDate = (v) => { const m = String(v || "").trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})/); return m ? `${m[1]}-${pad2(+m[2])}-${pad2(+m[3])}` : ""; };
// Righe di un CSV (virgolette doppie, a capo dentro i campi)
function csvRows(s) {
  const rows = []; let row = [], f = "", q = false;
  for (let k = 0; k < s.length; k++) {
    const c = s[k];
    if (q) { if (c !== '"') f += c; else if (s[k + 1] === '"') { f += '"'; k++; } else q = false; }
    else if (c === '"') q = true; else if (c === ",") { row.push(f); f = ""; } else if (c === "\n") { row.push(f); rows.push(row); row = []; f = ""; } else if (c !== "\r") f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  return rows;
}
// Una riga dell'esportazione di Libib → elemento della libreria (cat = nome della collezione, lo cambia lbImport)
function libibItem(r) {
  const v = (k) => { const x = String(r[k] ?? "").trim(); return x === "-" ? "" : x; }, day = (k) => (/^\d{4}-\d{2}-\d{2}$/.test(v(k)) ? v(k) : "");
  return { id: "lb-" + v("id"), cat: v("collection"), kind: v("item_type") || "book", title: v("title") || "Senza titolo",
    authors: [v("creators"), v("ensemble")].filter(Boolean).join(", "), isbn: v("ean_isbn13"), isbn10: v("upc_isbn10"), desc: v("description"),
    pub: v("publisher"), date: "", pages: +v("length") || 0, copies: +v("copies") || 1, added: day("added"),
    st: { Completed: "done", "In progress": "reading", Abandoned: "dropped" }[v("status")] || "", began: day("began"), finished: day("completed"),
    rating: Math.min(5, Math.max(0, Math.round(+v("rating") || 0))), tags: tagsParse([v("group"), v("tags")].filter(Boolean).join(",")),
    notes: [v("notes"), v("review")].filter(Boolean).join("\n\n"), cover: "" };
}
const lbCatId = (name) => "lc-" + name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
async function lbImport(files) {
  const t = tr(), got = [];
  for (const file of files) {
    const rows = csvRows((await file.text()).replace(/^\uFEFF/, "")), head = (rows.shift() || []).map((h) => h.trim());
    if (!head.includes("id") || !head.includes("title")) return ask(`"${file.name}" non sembra un'esportazione di Libib (mancano le colonne id e title).`, { cancel: null });
    for (const r of rows) if (r.length > 1) { const o = Object.fromEntries(head.map((h, k) => [h, r[k]])); if (o.id?.trim()) got.push(libibItem(o)); }
  }
  if (!got.length) return ask("Nei file non c'è nessun elemento.", { cancel: null });
  const old = new Map(t.items.map((i) => [i.id, i])), mine = got.filter((g) => old.get(g.id) && old.get(g.id).u > (old.get(g.id).imp || 0));
  const upd = got.filter((g) => old.has(g.id) && !mine.includes(g)), add = got.filter((g) => !old.has(g.id));
  const newCats = [...new Set(got.map((g) => g.cat).filter((c) => c && !t.cats.some((x) => x.id === lbCatId(c))))];
  if (!(await ask(`Importo da Libib ${got.length} elementi: ${add.length} nuovi${upd.length ? `, ${upd.length} già qui da aggiornare` : ""}${mine.length ? `, ${mine.length} che hai cambiato qui (restano come sono)` : ""}${
    newCats.length ? ` e ${newCats.length === 1 ? "una collezione nuova" : `${newCats.length} collezioni nuove`}` : ""}.${upd.length ? " Prima scarico una copia di sicurezza di tutti i dati." : ""}`, { ok: "Importa" }))) return;
  if (upd.length) act.export();
  const now = Date.now();
  if (newCats.length) { t.cats = [...t.cats, ...newCats.map((name, k) => ({ id: lbCatId(name), name, color: CONTO_CATS[(t.cats.length + k) % CONTO_CATS.length][2] }))]; t.catsU = now; }
  for (const g of [...add, ...upd]) {
    const it = { ...old.get(g.id), ...g, cat: g.cat ? lbCatId(g.cat) : "", imp: now, u: now };
    if (old.has(g.id)) Object.assign(old.get(g.id), it); else t.items.push(it);
    delete t.deleted[g.id];
  }
  persist(); render(); toast(`Importati ${add.length + upd.length} elementi ✓`);
}
app.addEventListener("change", (e) => { if (e.target.id !== "lb-imp" || !e.target.files.length) return; const files = [...e.target.files]; e.target.value = "";
  lbImport(files).catch((err) => ask("Non riesco a importare: " + err.message, { cancel: null })); });
const lbBlank = (cat = "", isbn = "") => ({ isNew: true, id: uid(), cat, kind: "book", title: "", authors: "", isbn, pub: "", date: "", pages: "", copies: "1", st: "", began: "", finished: "",
  rating: 0, tagsTxt: "", notes: "", desc: "", cover: "" });
const LB_BUSY = "Google Libri o Open Library adesso non rispondono (manca internet o troppe richieste oggi): riprova più tardi o scrivi tu i dati.";
// Come Libib: dall'ISBN prende titolo, autori, editore, data, pagine, descrizione e copertina, solo nei campi vuoti di o: prima Google Libri, poi Open Library
async function lbLookup(isbn, o) {
  const put = (k, x) => { if (x && !String(o[k] ?? "").trim()) o[k] = x; }, https = (u) => httpsUrl(String(u || "").replace(/^http:/, "https:").replace("&edge=curl", ""));
  let found = false, busy = false;
  try {
    const g = await fetch(`https://www.googleapis.com/books/v1/volumes?q=isbn:${isbn}`), v = g.ok ? (await g.json()).items?.[0]?.volumeInfo : null;
    busy = !g.ok;
    if (v) { found = true; put("title", [v.title, v.subtitle].filter(Boolean).join(": ")); put("authors", (v.authors || []).join(", ")); put("pub", v.publisher);
      put("pages", v.pageCount ? String(v.pageCount) : ""); put("desc", v.description); put("cover", https(v.imageLinks?.thumbnail)); }
  } catch { busy = true; }
  try {
    const d = (await fetch(`https://openlibrary.org/api/books?bibkeys=ISBN:${isbn}&format=json&jscmd=data`).then((x) => x.json()))[`ISBN:${isbn}`];
    if (d) { found = true; put("title", [d.title, d.subtitle].filter(Boolean).join(": ")); put("authors", (d.authors || []).map((a) => a.name).join(", ")); put("pub", d.publishers?.[0]?.name);
      put("pages", d.number_of_pages ? String(d.number_of_pages) : ""); put("cover", https(d.cover?.medium)); }
  } catch { busy = true; }
  return { found, busy };
}
/* Scansione dei codici a barre come Libib: fotocamera (BarcodeDetector: telefono Android; sul PC di solito no) o codice scritto a mano
   (anche un lettore USB, che scrive come una tastiera). Trovato = aggiunto subito alla collezione scelta; già presente = avviso; non trovato = scheda da scrivere. */
let scanStop = null, scanLast = { code: "", at: 0 };
function renderScan() {
  const t = tr(), cur = $("#sc-cat")?.value ?? (tdView(t) || "");
  dlg.innerHTML = `<form class="sheet" method="dialog"><h2>📷 Scansiona i codici a barre</h2>
    <label class="f"><span>Aggiungi nella collezione</span><select id="sc-cat"><option value="">Senza collezione</option>${t.cats.map((x) => `<option value="${esc(x.id)}" ${cur === x.id ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select></label>
    <div class="lb-cam" id="sc-cam" hidden></div>
    <p class="sub" id="sc-say" aria-live="polite">Accendo la fotocamera…</p>
    <div class="lb-isbn"><label class="f"><span>Oppure scrivi il codice</span><input id="sc-code" inputmode="numeric" autocomplete="off" placeholder="978…"></label>
      <button type="button" class="tonal" data-act="lb-scan-code">Aggiungi</button></div>
    <ol class="pays lb-scanned" id="sc-list"></ol>
    <div class="actions"><span class="grow"></span><button type="button" class="filled" data-act="close">Fine</button></div></form>`;
}
const scSay = (text, cls = "") => { const p = $("#sc-say"); if (p) { p.textContent = text; p.className = "sub " + cls; } };
async function scanStart() {
  if (!("BarcodeDetector" in window) || !navigator.mediaDevices?.getUserMedia) return scSay("Qui la fotocamera non legge i codici a barre (funziona sul telefono): scrivi il codice qui sotto.");
  const fm = (await BarcodeDetector.getSupportedFormats().catch(() => [])).filter((f) => ["ean_13", "ean_8", "upc_a", "upc_e"].includes(f));
  if (!fm.length) return scSay("Qui la fotocamera non legge i codici a barre: scrivi il codice qui sotto.");
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } }); }
  catch { return scSay("Fotocamera non disponibile: dai il permesso alla fotocamera, oppure scrivi il codice qui sotto.", "danger"); }
  const box = $("#sc-cam");
  if (!dlg.open || !box) { stream.getTracks().forEach((x) => x.stop()); return; }
  const video = document.createElement("video");
  video.playsInline = true; video.muted = true; video.srcObject = stream; box.hidden = false; box.append(video);
  await video.play().catch(() => {});
  const det = new BarcodeDetector({ formats: fm });
  let on = true;
  scanStop = () => { on = false; stream.getTracks().forEach((x) => x.stop()); scanStop = null; };
  scSay("Inquadra il codice a barre del libro.");
  while (on) {
    try { const c = (await det.detect(video))[0]?.rawValue; if (c) await scanCode(c); } catch { /* fotogramma non leggibile */ }
    await new Promise((r) => setTimeout(r, 200));
  }
}
let scanBusy = false;
async function scanCode(raw) {
  const code = String(raw).replace(/[^0-9X]/gi, ""), t = tr();
  if (!code || scanBusy || code === scanLast.code) return; // lo stesso codice ancora davanti alla fotocamera: una volta sola (scritto a mano si può ripetere)
  scanLast = { code, at: Date.now() };
  const same = t.items.filter((i) => isbnOf(i) === code || String(i.isbn10 || "").replace(/[^0-9X]/gi, "") === code) // con più numeri: quello col titolo più alto (es. Gazzetta 27)
    .sort((a, b) => a.title.localeCompare(b.title, "it", { numeric: true })).at(-1);
  if (same) { navigator.vibrate?.([40, 60, 40]); // le uscite da edicola hanno lo stesso codice per tutti i numeri: si può aggiungerne un altro
    $("#sc-list")?.insertAdjacentHTML("afterbegin", `<li class="todo-row">${coverHtml(same, "mini")}<span class="pay-w"><b>${esc(same.title)}</b><small>già nella libreria (${esc(code)})</small></span>
      <button type="button" class="tonal" data-act="lb-scan-copy" data-id="${esc(same.id)}">Aggiungi un altro numero</button></li>`);
    return scSay(`Già nella libreria: «${same.title}». Se è un altro numero della stessa serie (stesso codice), premi «Aggiungi un altro numero».`, "danger"); }
  scanBusy = true; scSay(`Cerco ${code}…`);
  const o = lbBlank($("#sc-cat")?.value || "", code), r = await lbLookup(code, o);
  scanBusy = false;
  if (!r.found) { navigator.vibrate?.([40, 60, 40]);
    $("#sc-list")?.insertAdjacentHTML("afterbegin", `<li class="todo-row"><span class="pay-w"><b>${esc(code)}</b><small>${r.busy ? "le ricerche non rispondono" : "non trovato"}</small></span>
      <span class="lb-btns"><button type="button" class="tonal" data-act="lb-amazon" data-code="${esc(code)}">🔎 Amazon</button><button type="button" class="tonal" data-act="lb-scan-man" data-code="${esc(code)}">Scrivi i dati</button></span></li>`);
    return scSay(r.busy ? LB_BUSY : `Non trovato: ${code}. Puoi scrivere i dati tu (pulsante qui sotto) e continuare a scansionare.`, "danger"); }
  const now = Date.now(), it = { id: o.id, cat: o.cat, kind: "book", title: o.title || code, authors: o.authors, isbn: code.length === 13 ? code : "", isbn10: code.length === 10 ? code : "",
    desc: o.desc, pub: o.pub, date: o.date, pages: +o.pages || 0, copies: 1, added: ymd(), st: "", began: "", finished: "", rating: 0, tags: [], notes: "", cover: o.cover, imp: 0, u: now };
  t.items.push(it); persist(); navigator.vibrate?.(80);
  $("#sc-list")?.insertAdjacentHTML("afterbegin", `<li class="todo-row">${coverHtml(it, "mini")}<button type="button" class="pay td-text" data-act="lb-edit" data-id="${esc(it.id)}"><span class="pay-w"><b>${esc(it.title)}</b><small>${esc(it.authors || code)}</small></span></button></li>`);
  scSay(`Aggiunto ✓ «${it.title}». Inquadra il prossimo.`);
}
dlg.addEventListener("close", () => scanStop?.());
dlg.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.id === "sc-code") { e.preventDefault(); act["lb-scan-code"](); } }); // Invio (anche dal lettore USB) = Aggiungi
Object.assign(act, {
  "lb-scan"() { scanLast = { code: "", at: 0 }; renderScan(); dlg.showModal(); scanStart(); },
  async "lb-scan-code"() { const f = $("#sc-code"), c = f.value.replace(/[^0-9X]/gi, "");
    if (c.length !== 8 && c.length !== 10 && c.length !== 12 && c.length !== 13) return scSay("Il codice ha 13 cifre (a volte 10): controlla e riprova.", "danger");
    scanLast = { code: "", at: 0 }; await scanCode(c); f.value = ""; },
  // Altro numero con lo stesso codice (edicola): scheda nuova con i dati di quello già presente, da cambiare (di solito il numero nel titolo)
  "lb-scan-copy"(b) { const s = tr().items.find((x) => x.id === b.dataset.id); if (!s) return; scanStop?.();
    bdraft = { ...lbBlank(s.cat, s.isbn), isbn10: s.isbn10 || "", kind: s.kind, title: s.title, authors: s.authors, pub: s.pub, desc: s.desc, cover: s.cover || "", serie: s.serie || "" };
    renderBook(); dlg.dataset.dirty = 1; toast("Cambia il numero nel titolo e salva"); },
  // Terzo modo per i codici che le ricerche non trovano: apre la ricerca di Amazon nel browser (la persona guarda e ricopia; FullTrak non legge Amazon)
  "lb-guess"(b) { bdraft.serieTxt = b.dataset.v; dlg.dataset.dirty = 1; renderBook(); toast("Premi Salva per collegarlo"); },
  "lb-amazon"(b) { const c = (b.dataset.code || isbnOf(bdraft || {})).replace(/[^0-9X]/gi, "");
    if (!c) return ask("Scrivi prima l'ISBN o il codice a barre.", { cancel: null });
    openWeb(`https://www.amazon.it/s?k=${encodeURIComponent(c)}`); },
  "lb-scan-man"(b) { scanStop?.(); bdraft = lbBlank($("#sc-cat")?.value || "", b.dataset.code); renderBook(); },
  "lb-stf"(b) { pref.lbSt = b.dataset.v === "*" ? null : b.dataset.v; savePref(); renderLibri(); },
  "lb-nolink"() { pref.lbNoLink = !pref.lbNoLink; savePref(); renderLibri(); }, // solo i libri senza serie di Anime & Manga
  "lb-sort"(b) { pref.lbSort = b.dataset.v; savePref(); renderLibri(); },
  "lb-add"() { bdraft = lbBlank(tdView(tr()) || ""); renderBook(); dlg.showModal(); },
  "lb-edit"(b) { const i = tr().items.find((x) => x.id === b.dataset.id); bdraft = { ...structuredClone(i), pages: i.pages || "", copies: i.copies || 1, tagsTxt: (i.tags || []).join(", ") }; renderBook(); dlg.showModal(); },
  "lb-st"(b) { bdraft.st = b.dataset.v; // date di lettura solo a mano
    dlg.dataset.dirty = 1; renderBook(); },
  "lb-rate"(b) { bdraft.rating = +b.dataset.v; dlg.dataset.dirty = 1; renderBook(); },
  async "lb-look"(b) {
    const isbn = isbnOf(bdraft);
    if (isbn.length !== 10 && isbn.length !== 13) return ask("Scrivi prima l'ISBN (10 o 13 cifre, è il numero sopra il codice a barre).", { cancel: null });
    b.disabled = true; b.textContent = "Cerco…";
    const r = await lbLookup(isbn, bdraft);
    if (b.isConnected) { b.disabled = false; b.textContent = "🔍 Prendi i dati dall'ISBN"; }
    if (!r.found) return ask(r.busy ? LB_BUSY : "Né Google Libri né Open Library conoscono questo ISBN: scrivi tu i dati.", { cancel: null });
    dlg.dataset.dirty = 1; renderBook(); toast("Dati trovati ✓");
  },
  async "lb-save"() {
    const t = tr(), o = bdraft, num = (x) => Math.max(0, Math.round(+String(x).replace(",", ".") || 0));
    if (!o.title.trim()) return ask("Scrivi il titolo.", { cancel: null });
    const sTxt = (o.serieTxt ?? serieOf(o)?.title ?? "").trim(), cur = serieOf(o);
    const serie = !sTxt ? null : cur && lc(cur.title) === lc(sTxt) ? cur : amSeries().find((s) => lc(s.title) === lc(sTxt));
    if (sTxt && !serie) return ask(`In Anime & Manga non c'è una serie che si chiama "${sTxt}": scegline una dai suggerimenti o lascia vuoto.`, { cancel: null });
    const cover = (o.cover || "").trim();
    if (cover && !httpsUrl(cover)) return ask("Il link della copertina deve iniziare con https://", { cancel: null });
    const it = { id: o.id, cat: o.cat || "", kind: o.kind || "book", title: o.title.trim(), authors: (o.authors || "").trim(), isbn: (o.isbn || "").trim(), isbn10: o.isbn10 || "",
      desc: (o.desc || "").trim(), pub: (o.pub || "").trim(), date: o.date || "", pages: num(o.pages), copies: num(o.copies) || 1, added: o.added || ymd(),
      st: o.st || "", began: o.began || "", finished: o.finished || "", rating: +o.rating || 0, tags: tagsParse(o.tagsTxt || ""), notes: (o.notes || "").trim(), cover, imp: o.imp || 0, serie: serie?.id || "", u: Date.now() };
    const i = t.items.findIndex((x) => x.id === o.id), was = i >= 0 ? t.items[i].serie || "" : "";
    const read = serie && serie.id !== was && libRead(serie); // collegato a una serie di fumetti (tipi «📚 Libri») = letto
    if (read) it.st = "done";
    if (i >= 0) t.items[i] = it; else t.items.push(it);
    // Appena collegato: gli altri volumi della stessa serie (stesso titolo senza numero) non ancora collegati, insieme
    const base = serie && serie.id !== was ? lbBase(it.title) : "", others = base ? t.items.filter((x) => x.id !== it.id && !x.serie && lbBase(x.title) === base) : [];
    dlg.close();
    if (others.length && (await ask(`Collegare a "${serie.title}" anche ${others.length === 1 ? "l'altro libro" : `gli altri ${others.length} libri`} di "${it.title.replace(/\s*\[.*$/, "")}" (stesso titolo, altro numero)?${read ? " Saranno segnati come letti." : ""}`, { ok: "Collega", cancel: "Solo questo" }))) {
      const now = Date.now(); for (const x of others) { x.serie = serie.id; if (read) x.st = "done"; x.u = now; } }
    persist(); renderLibri(); toast("Salvato ✓");
  },
  async "lb-del"() {
    if (!(await ask(`Eliminare "${bdraft.title}" dalla libreria?`, { ok: "Elimina" }))) return;
    todoDel(tr(), [bdraft.id]); persist(); dlg.close(); renderLibri();
  },
});

/* ---------- Settimana: le abitudini giorno per giorno (foglio HABIT di Deh pefforza) e il riassunto di ogni settimana ----------
   Tracker type "week": voci:[voce] + vociU (blocco unico, tutte modificabili; quelle di partenza in weekVoci), days:{"AAAA-MM-GG":{[id voce]: valore, u}},
   weeks:{"lunedì AAAA-MM-GG":{note, tot:{[id voce]: totale importato dal riassunto}, u}}; l'unione va giorno per giorno e settimana per settimana (u).
   voce = {id, name, icon, kind, opts, unit, avg, dir:""|"min" (almeno)|"max" (al massimo), goal, mid (giallo fino a)}; valore del giorno per kind:
   "x" spunta: true, oppure con opts (più pulsanti) l'elenco delle scelte toccate → conta i giorni / le scelte;
   "n" numero: si somma (avg: media dei giorni scritti); "pasti": {pasto: voto 1–5} → sgarri = pasti da 4 + 2 × pasti da 5 (come nel foglio). */
// Voci in forma di statistica (colore: good verde, mid giallo, bad rosso; atLeast: nella settimana in corso non è ancora rosso)
const wStats = (t) => t.voci.map((v) => ({ id: v.id, name: v.name, icon: v.icon, atLeast: v.dir === "min",
  label: v.kind === "pasti" ? `${v.name} (sgarri)` : v.name, unit: v.kind === "n" ? (v.unit ? " " + v.unit : "") + (v.avg ? "/g" : "") : "",
  lvl: !v.dir || v.goal == null ? null : (x) => { const ok = (lim) => (v.dir === "min" ? x >= lim : x <= lim); return ok(v.goal) ? "good" : v.mid != null && ok(v.mid) ? "mid" : "bad"; } }));
const dayAdd = (d, n) => { const [y, m, g] = d.split("-").map(Number); return ymd(new Date(y, m - 1, g + n)); };
const dayIdx = (d) => { const [y, m, g] = d.split("-").map(Number); return (new Date(y, m - 1, g).getDay() + 6) % 7; }; // 0 = lunedì
const mondayOf = (d) => dayAdd(d, -dayIdx(d));
const GIORNI = ["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"];
const MESI_C = ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"];
const dShort = (d) => `${+d.slice(8)} ${MESI_C[+d.slice(5, 7) - 1]}`;
const weekName = (k) => { const e = dayAdd(k, 6); return `${+k.slice(8)}${k.slice(5, 7) === e.slice(5, 7) ? "" : " " + MESI_C[+k.slice(5, 7) - 1]}–${dShort(e)} ${e.slice(0, 4)}`; };
const filled = (v) => (Array.isArray(v) ? v.length > 0 : v && typeof v === "object" ? Object.values(v).some(Boolean) : !!v);
const dayHas = (x) => !!x && Object.entries(x).some(([k, v]) => k !== "u" && filled(v));
const nIt = (v) => (Math.round(v * 10) / 10).toLocaleString("it-IT");
function weekCalc(t, k) {
  const ds = [0, 1, 2, 3, 4, 5, 6].map((i) => t.days[dayAdd(k, i)]).filter(dayHas);
  if (!ds.length) return t.weeks[k]?.tot ? { ...t.weeks[k].tot, old: true } : null; // settimane del riassunto: solo i totali
  return Object.fromEntries(t.voci.map((v) => {
    const vals = ds.map((x) => x[v.id]);
    if (v.kind === "pasti") return [v.id, sum(vals.flatMap((p) => Object.values(p && typeof p === "object" && !Array.isArray(p) ? p : {}).map((n) => (n === 5 ? 2 : n === 4 ? 1 : 0))))];
    if (v.kind === "x") return [v.id, sum(vals.map((x) => (Array.isArray(x) ? x.length : filled(x) ? 1 : 0)))];
    const ns = vals.map((x) => +x || 0);
    if (!v.avg) return [v.id, sum(ns)];
    const pos = ns.filter((n) => n > 0);
    return [v.id, pos.length ? Math.round(sum(pos) / pos.length) : null];
  }));
}
const wLvl = (s, v, k) => (v == null || !s.lvl ? "" : s.atLeast && k === mondayOf(ymd()) && s.lvl(v) === "bad" ? "" : s.lvl(v));
const wVal = (s, v) => (v == null ? "–" : nIt(v) + (s.unit || ""));
function weekCard(t) {
  const k = mondayOf(ymd()), c = weekCalc(t, k) || {}, sts = wStats(t).filter((s) => s.lvl), ok = sts.filter((s) => wLvl(s, c[s.id], k) === "good").length;
  return `<span class="card-covers tight">${sts.map((s) => `<span class="cat-tile ${wLvl(s, c[s.id], k) || "none"}" data-ck="${esc(s.id)}" title="${esc(s.label)}: ${esc(wVal(s, c[s.id]))}"><span>${esc(s.icon)}</span></span>`).join("")}</span>
    ${cardTxt(t)}`;
}
// Tabella come il foglio HABIT: una riga per giorno, una colonna per pasto/scelta/voce, in fondo la riga dei totali della settimana
function renderWeek() {
  const t = tr();
  if (!$("#week")) {
    app.innerHTML = `<header class="bar"><button class="pill" data-act="home" aria-label="Torna a FullTrak">←<span class="pill-t"> FullTrak</span></button>
        <h1>${esc(t.name)}</h1><span id="sync">${syncHtml()}</span></header>
      <main class="wrap"><div class="tools"><button class="tonal" data-act="w-hist">Storico</button><button class="tonal" data-act="w-voci">Voci</button>
        <button class="tonal" data-act="track-look" title="Aspetto di questo tracciamento">🎨</button></div><div id="week"></div></main>`;
  }
  $("#sync").innerHTML = syncHtml();
  const sl = $("#week .tscroll")?.scrollLeft || 0; // la tabella resta dov'era dopo ogni tocco
  const ae = document.activeElement; if (ae?.closest?.("#week .wtab tbody td")) wMark({ target: ae });
  const keep = wLast && (!ae || ae === document.body || !!ae.closest?.("#week .wtab tbody") || wpick.contains(ae));
  const k = view.week, today = ymd(), cur = mondayOf(today), c = weekCalc(t, k) || {}, S = wStats(t);
  const cols = t.voci.map((v) => ({ v, subs: v.kind === "pasti" || (v.kind === "x" && v.opts.length) ? v.opts : null }));
  const unit = (v) => (v.kind === "n" && v.unit ? ` (${v.unit}${v.avg ? "/g" : ""})` : "");
  const hd = (x) => esc(x).replace(/\//g, "/<wbr>"); // "Calcetto/padel" può andare a capo dopo la barra
  const cell = (v, d, g, o) => {
    const x = t.days[d] || {}, val = x[v.id], what = `${esc(g)}, ${esc(o ?? v.name)}`;
    if (v.kind === "pasti") { const n = val && typeof val === "object" && !Array.isArray(val) ? val[o] : 0;
      return `<td><button class="wcell ${n ? "v" + n : ""}" data-act="w-pick" data-d="${d}" data-id="${esc(v.id)}" data-m="${esc(o)}" aria-label="${what}: ${n || "vuoto"}">${n || ""}</button></td>`; }
    if (v.kind === "x") { const on = o == null ? filled(val) : [].concat(val || []).includes(o);
      return `<td><button class="wcell chk ${on ? "on" : ""}" aria-pressed="${on}" data-act="w-x" data-d="${d}" data-v="${esc(v.id)}"${o == null ? "" : ` data-o="${esc(o)}"`} aria-label="${what}">${on ? "✓" : ""}</button></td>`; }
    return `<td><input class="wnum" data-w="${esc(v.id)}" data-d="${d}" inputmode="decimal" value="${typeof val === "number" && val ? nIt(val) : ""}" aria-label="${what}" autocomplete="off"></td>`;
  };
  $("#week").innerHTML = `<div class="month-nav">
      <button class="icon-btn" data-act="w-go" data-v="${dayAdd(k, -7)}" aria-label="Settimana prima">‹</button>
      <h2>${esc(weekName(k))}</h2>
      <button class="icon-btn" data-act="w-go" data-v="${dayAdd(k, 7)}" aria-label="Settimana dopo">›</button></div>
    ${k !== cur ? `<div class="notice"><span>${k < cur ? "Settimana passata." : "Settimana futura."}</span><span class="grow"></span><button class="text" data-act="w-go" data-v="${cur}">Vai a questa settimana</button></div>` : ""}
    ${c.old ? `<div class="notice"><span>Dal riassunto: ci sono solo i totali. Se scrivi i giorni, contano quelli.</span></div>` : ""}
    ${t.voci.length ? `<div class="wbox"><div class="tscroll"><table class="wtab">
      <thead><tr><th class="wday" rowspan="2"></th>${cols.map(({ v, subs }) => (subs
        ? `<th colspan="${subs.length}" class="grp">${esc(v.icon)} ${esc(v.name)}</th>`
        : `<th rowspan="2">${esc(v.icon)}<br>${hd(v.name)}<br><small>${hd(unit(v).trim())}</small></th>`)).join("")}</tr>
        <tr>${cols.flatMap(({ subs }) => (subs || []).map((o) => `<th>${hd(o)}</th>`)).join("")}</tr></thead>
      <tbody>${GIORNI.map((g, i) => { const d = dayAdd(k, i), gl = `${g} ${+d.slice(8)}`;
        return `<tr class="${d === today ? "today" : ""}"><th class="wday" scope="row">${gl}</th>${cols.flatMap(({ v, subs }) => (subs ? subs.map((o) => cell(v, d, gl, o)) : [cell(v, d, gl)])).join("")}</tr>`; }).join("")}</tbody>
      <tfoot><tr class="wtot"><th class="wday" scope="row">Settimana</th>${cols.map(({ v, subs }, i) => `<td colspan="${subs ? subs.length : 1}" class="${wLvl(S[i], c[v.id], k)}"
        title="${esc(S[i].label)}${S[i].lvl ? "" : " (senza obiettivo)"}">${c[v.id] == null ? "–" : nIt(c[v.id])}${v.kind === "pasti" ? " <small>sgarri</small>" : ""}</td>`).join("")}</tr></tfoot>
    </table></div></div>
    <p class="sub">Pasti: tocca la casella e scegli 1–2 bene · 3 così così · 4 sgarro · 5 sgarro grosso (conta doppio). Spunte: tocca per ✓. Numeri: scrivili nella casella.
      Riga "Settimana": verde = obiettivo raggiunto, giallo = quasi, rosso = no.</p>`
    : `<p class="notice">Nessuna voce: aggiungile da "Voci".</p>`}
    <label class="f wnote"><span>Note della settimana</span><textarea data-w="note" rows="2" placeholder="es. infortunio, viaggio, compleanno…">${esc(t.weeks[k]?.note || "")}</textarea></label>`;
  const ts = $("#week .tscroll");
  if (ts) ts.scrollLeft = sl;
  if (keep) wCell(wLast[0], wLast[1])?.focus({ preventScroll: true }); // dopo un tocco il cursore resta sulla casella
}
// Frecce della tastiera tra le caselle della settimana (Progetti, 20/12/2026): ↑↓ stessa colonna, ←→ casella vicina
// (nei numeri ←→ solo col cursore già all'inizio/alla fine del testo). wLast = [riga, colonna] dell'ultima casella usata.
let wLast = null;
const wCell = (r, c) => $("#week .wtab tbody")?.rows[r]?.cells[c]?.querySelector(".wcell, .wnum");
const wMark = (e) => { const td = e.target.closest?.("#week .wtab tbody td"); if (td) wLast = [td.parentElement.sectionRowIndex, td.cellIndex]; };
app.addEventListener("focusin", wMark); app.addEventListener("click", wMark, true); // anche col clic: prima che la tabella si ridisegni
app.addEventListener("keydown", (e) => {
  const td = e.target.closest?.("#week .wtab tbody td");
  if (!td || !["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key) || e.altKey || e.ctrlKey || e.metaKey) return;
  const inp = e.target.tagName === "INPUT";
  if (inp && e.key === "ArrowLeft" && (e.target.selectionStart > 0 || e.target.selectionEnd > 0)) return;
  if (inp && e.key === "ArrowRight" && e.target.selectionStart < e.target.value.length) return;
  let r = td.parentElement.sectionRowIndex, c = td.cellIndex;
  const rows = td.closest("tbody").rows.length, cols = td.parentElement.cells.length;
  if (e.key === "ArrowUp") r--; else if (e.key === "ArrowDown") r++; else if (e.key === "ArrowLeft") c--; else c++;
  if (r < 0 || r >= rows || c < 1 || c >= cols) return; // colonna 0 = giorno
  const n = wCell(r, c);
  if (!n) return;
  e.preventDefault(); n.focus(); n.scrollIntoView({ block: "nearest", inline: "nearest" });
  if (n.tagName === "INPUT") n.select();
});
const setDay = (key, v, d) => { const t = tr(); t.days[d] = { ...t.days[d], [key]: v, u: Date.now() }; persist(); renderWeek(); };
app.addEventListener("change", (e) => {
  const key = e.target.dataset.w;
  if (!key || tr()?.type !== "week") return;
  if (key === "note") { const t = tr(); t.weeks[view.week] = { ...t.weeks[view.week], note: e.target.value.trim(), u: Date.now() }; persist(); return toast("Salvato ✓"); }
  const v = e.target.value.trim() ? Math.round(+e.target.value.replace(",", ".") * 10) / 10 : 0;
  if (!(v >= 0)) { e.target.value = ""; return ask("Scrivi un numero, es. 30 o 2,5.", { cancel: null }); }
  const t = tr(), d = e.target.dataset.d;
  t.days[d] = { ...t.days[d], [key]: v, u: Date.now() }; persist();
  requestAnimationFrame(() => { // ridisegna dopo che il cursore è passato alla casella dopo (Tab), e ce lo rimette
    const a = document.activeElement, w = a?.dataset?.w, ad = a?.dataset?.d;
    renderWeek();
    if (w && ad) $(`[data-w="${CSS.escape(w)}"][data-d="${ad}"]`)?.focus();
  });
});
// Scelta del voto di un pasto: piccolo riquadro sotto la casella (si chiude con Esc o toccando fuori)
const wpick = Object.assign(document.createElement("div"), { className: "ctxmenu wpick", popover: "auto" });
wpick.addEventListener("click", (e) => {
  const b = e.target.closest("[data-n]");
  if (!b) return;
  wpick.hidePopover();
  const { d, id, m } = wpick.dataset, old = tr().days[d]?.[id], p = old && typeof old === "object" && !Array.isArray(old) ? { ...old } : {};
  if (+b.dataset.n) p[m] = +b.dataset.n; else delete p[m];
  setDay(id, p, d);
});
function renderWeekHist() {
  const t = tr(), S = wStats(t), g = view.wh || "w", cur = mondayOf(ymd());
  const weeks = [...new Set([...Object.keys(t.weeks), ...Object.keys(t.days).map(mondayOf)])].sort().reverse().map((k) => [k, weekCalc(t, k)]).filter(([, c]) => c);
  const avg = (cs, id) => { const v = cs.map((c) => c[id]).filter((x) => x != null); return v.length ? sum(v) / v.length : null; };
  const avgAll = (cs) => Object.fromEntries(S.map((s) => [s.id, avg(cs, s.id)]));
  let rows;
  if (g === "w") rows = weeks.map(([k, c]) => ({ k, c, note: t.weeks[k]?.note || "",
    label: `<button type="button" class="text" data-act="w-go" data-v="${k}" title="${esc(weekName(k))}">${esc(dShort(k))}${k.slice(0, 4) === ymd().slice(0, 4) ? "" : " " + k.slice(2, 4)}</button>` }));
  else { // una settimana sta nel mese (e nell'anno) del suo giovedì, dove ha più giorni
    const grp = new Map();
    for (const w of weeks) { const gk = dayAdd(w[0], 3).slice(0, g === "m" ? 7 : 4); if (!grp.has(gk)) grp.set(gk, []); grp.get(gk).push(w); }
    rows = [...grp].map(([gk, l]) => ({ k: l.some(([k]) => k === cur) ? cur : l[0][0], c: avgAll(l.map(([, c]) => c)), note: `${l.length} sett.`,
      label: g === "m" ? `<button type="button" class="text" data-act="w-hm" data-v="${gk}">${MESI_C[+gk.slice(5) - 1]} ${gk.slice(0, 4)}</button>` : esc(gk) }));
  }
  const cell = (v) => (v == null ? "–" : nIt(v));
  const seg = [["w", "Settimane"], ["m", "Mesi"], ["y", "Anni"]].map(([v, l]) => `<button type="button" class="${g === v ? "on" : ""}" aria-pressed="${g === v}" data-act="w-hg" data-v="${v}">${l}</button>`).join("");
  dlg.className = "wide";
  dlg.innerHTML = `<form class="sheet" method="dialog"><h2>Storico</h2>
    <div class="seg" role="group" aria-label="Raggruppa per">${seg}</div>
    <p>${g === "w" ? "Ogni riga è la settimana che parte da quel lunedì: toccala per aprirla." : `Ogni riga è la <b>media a settimana</b> di quel${g === "m" ? " mese (toccalo per vederne le settimane)" : "l'anno"}.`}
      Verde = obiettivo raggiunto, giallo = quasi, rosso = no.</p>
    ${view.whm && g === "w" ? `<div class="notice"><span>Solo ${MESI_C[+view.whm.slice(5) - 1]} ${view.whm.slice(0, 4)}</span><span class="grow"></span><button type="button" class="text" data-act="w-hm" data-v="">Tutte</button></div>` : ""}
    <div class="tscroll"><table class="whist"><thead><tr><th>${g === "w" ? "Dal" : g === "m" ? "Mese" : "Anno"}</th>${S.map((s) => `<th title="${esc(s.label)}">${esc(s.icon)}</th>`).join("")}<th>${g === "w" ? "Note" : ""}</th></tr></thead><tbody>
    <tr class="sum"><td>Media (${weeks.length} sett.)</td>${S.map((s) => `<td>${cell(avg(weeks.map(([, c]) => c), s.id))}</td>`).join("")}<td></td></tr>
    ${rows.filter((r) => g !== "w" || !view.whm || dayAdd(r.k, 3).startsWith(view.whm)).map((r) => `<tr><td>${r.label}</td>
      ${S.map((s) => `<td class="${wLvl(s, r.c[s.id], r.k)}">${cell(r.c[s.id])}</td>`).join("")}<td>${esc(r.note)}</td></tr>`).join("")}
    </tbody></table></div>
    <p class="sub">${S.map((s) => `${esc(s.icon)} ${esc(s.label)}${s.unit ? ` (${esc(s.unit.trim())})` : ""}`).join(" · ")}.</p>
    <div class="actions"><span class="grow"></span><button type="button" class="filled" data-act="close">Chiudi</button></div></form>`;
}
/* Voci: elenco (con ↑ per l'ordine), poi la finestra della voce (edraft) */
let edraft = null;
const KINDS = { x: "Spunta", n: "Numero", pasti: "Pasti (voti da 1 a 5)" };
function vDesc(v) {
  const how = v.kind === "pasti" ? `${v.opts.length} pasti: conta gli sgarri` : v.kind === "x" ? (v.opts.length ? `Scelte: ${v.opts.join(", ")}` : "Spunta: conta i giorni")
    : `Numero${v.unit ? ` in ${v.unit}` : ""}: ${v.avg ? "media al giorno" : "si somma"}`;
  return how + (v.dir && v.goal != null ? ` · obiettivo ${v.dir === "min" ? "almeno" : "al massimo"} ${nIt(v.goal)}${v.mid != null ? ` (giallo fino a ${nIt(v.mid)})` : ""}` : "");
}
function renderVoci() {
  const t = tr();
  delete dlg.dataset.dirty;
  dlg.innerHTML = `<form class="sheet" method="dialog"><h2>Voci della settimana</h2>
    <p>Tocca una voce per cambiarla (nome, icona, scelte, obiettivo) o eliminarla; ↑ la sposta più in alto.</p>
    <ol class="pays">${t.voci.map((v, i) => `<li class="todo-row"><button type="button" class="pay td-text" data-act="w-vedit" data-id="${esc(v.id)}"><span class="pay-w"><b>${esc(v.icon)} ${esc(v.name)}</b><small>${esc(vDesc(v))}</small></span></button>
      ${i ? `<button type="button" class="icon-btn" data-act="w-vup" data-i="${i}" aria-label="Sposta su ${esc(v.name)}">↑</button>` : `<span class="icon-btn" aria-hidden="true"></span>`}</li>`).join("")
      || `<li class="sub">Nessuna voce.</li>`}</ol>
    <div class="actions"><button type="button" class="tonal" data-act="w-vedit">+ Nuova voce</button><span class="grow"></span><button type="button" class="filled" data-act="close">Chiudi</button></div></form>`;
}
function renderVoce() {
  const e = edraft, seg = (k, opts) => `<div class="seg" role="group">${opts.map(([v, l]) => `<button type="button" class="${e[k] === v ? "on" : ""}" aria-pressed="${e[k] === v}" data-act="w-vset" data-k="${k}" data-v="${v}">${l}</button>`).join("")}</div>`;
  const goalL = e.kind === "pasti" ? "Quanti sgarri" : e.kind === "x" ? (e.opts.trim() ? "Quante volte" : "Quanti giorni") : e.avg === "1" ? "Quanto al giorno (in media)" : "Quanto in tutta la settimana";
  dlg.innerHTML = `<form class="sheet" method="dialog"><h2>${e.isNew ? "Nuova voce" : "Voce"}</h2>
    <div class="grid2"><label class="f"><span>Nome</span><input data-e="name" value="${esc(e.name)}" placeholder="es. Acqua" autocomplete="off"></label>
      <label class="f"><span>Icona (un'emoji)</span><input data-e="icon" value="${esc(e.icon)}" placeholder="es. 💧" autocomplete="off"></label></div>
    <div class="f"><span>Tipo</span>${seg("kind", Object.entries(KINDS).map(([v, l]) => [v, l.replace(/ \(.*/, "")]))}</div>
    ${!e.isNew && e.kind !== e.kind0 ? `<p class="notice">Cambiando tipo, i valori già scritti come "${esc(KINDS[e.kind0])}" non contano più (restano salvati: tornando al tipo di prima ricompaiono).</p>` : ""}
    ${e.kind === "pasti" ? `<label class="f"><span>Pasti (uno per riga)</span><textarea data-e="opts" rows="5">${esc(e.opts)}</textarea></label>
      <p class="sub">Ogni pasto si segna da 1 a 5: 4 = sgarro, 5 = sgarro grosso (conta doppio).</p>` : ""}
    ${e.kind === "x" ? `<label class="f"><span>Scelte (una per riga, se vuoi più pulsanti, es. Calcetto ed Esercizi)</span><textarea data-e="opts" rows="3" placeholder="Lascia vuoto per una spunta sola">${esc(e.opts)}</textarea></label>` : ""}
    ${e.kind === "n" ? `<label class="f"><span>Unità (se c'è)</span><input data-e="unit" value="${esc(e.unit)}" placeholder="es. min, km, pagine" autocomplete="off"></label>
      <div class="f"><span>Nel totale della settimana</span>${seg("avg", [["", "Somma"], ["1", "Media al giorno"]])}</div>` : ""}
    <div class="f"><span>Obiettivo a settimana</span>${seg("dir", [["", "Nessuno"], ["min", "Almeno"], ["max", "Al massimo"]])}</div>
    ${e.dir ? `<div class="grid2"><label class="f"><span>${goalL}</span><input data-e="goal" inputmode="decimal" value="${esc(e.goal)}" placeholder="es. 3" autocomplete="off"></label>
      <label class="f"><span>Giallo fino a (se vuoi)</span><input data-e="mid" inputmode="decimal" value="${esc(e.mid)}" placeholder="es. ${e.dir === "max" ? "2" : "1"}" autocomplete="off"></label></div>` : ""}
    <div class="actions">${e.isNew ? "" : `<button type="button" class="text danger" data-act="w-vdel">Elimina</button>`}<span class="grow"></span>
      <button type="button" class="text" data-act="w-voci">Annulla</button><button type="button" class="filled" data-act="w-vsave">Salva</button></div></form>`;
}
dlg.addEventListener("input", (e) => { const k = e.target.dataset.e; if (k && edraft) edraft[k] = e.target.value; });
const saveVoci = (t, list) => { t.voci = list; t.vociU = Date.now(); persist(); renderWeek(); renderVoci(); };
const numIn = (s) => (String(s).trim() ? +String(s).replace(",", ".") : null);
Object.assign(act, {
  "w-go"(b) { view.week = b.dataset.v; if (dlg.open) dlg.close(); renderWeek(); scrollTo(0, 0); },
  "w-pick"(b) {
    const { d, id, m } = b.dataset, old = tr().days[d]?.[id], cur = old && typeof old === "object" ? old[m] : 0;
    Object.assign(wpick.dataset, { d, id, m });
    wpick.innerHTML = `<span class="wpick-t">${esc(m)}</span>${[1, 2, 3, 4, 5].map((n) => `<button type="button" class="wcell v${n} ${cur === n ? "sel" : ""}" data-n="${n}" aria-pressed="${cur === n}">${n}</button>`).join("")}
      <button type="button" class="wclear" data-n="0">Togli</button>`;
    document.body.append(wpick); wpick.showPopover();
    const z = Z(), r = b.getBoundingClientRect(), h = wpick.offsetHeight * z, w = wpick.offsetWidth * z;
    wpick.style.left = Math.max(8, Math.min(r.left + r.width / 2 - w / 2, innerWidth - w - 8)) / z + "px";
    wpick.style.top = (r.bottom + 6 + h < innerHeight ? r.bottom + 6 : Math.max(8, r.top - h - 6)) / z + "px";
    wpick.querySelector(".sel, [data-n]").focus();
  },
  "w-x"(b) {
    const { d, v: id, o } = b.dataset, cur = tr().days[d]?.[id];
    if (o == null) return setDay(id, !filled(cur), d);
    const l = [].concat(cur || []).filter((x) => typeof x === "string");
    setDay(id, l.includes(o) ? l.filter((x) => x !== o) : [...l, o], d);
  },
  "w-hist"() { view.whm = ""; renderWeekHist(); dlg.showModal(); },
  "w-hg"(b) { view.wh = b.dataset.v; view.whm = ""; renderWeekHist(); },
  "w-hm"(b) { view.wh = "w"; view.whm = b.dataset.v; renderWeekHist(); },
  "w-voci"() { edraft = null; renderVoci(); if (!dlg.open) dlg.showModal(); },
  "w-vup"(b) { const l = [...tr().voci], i = +b.dataset.i; [l[i - 1], l[i]] = [l[i], l[i - 1]]; saveVoci(tr(), l); },
  "w-vedit"(b) {
    const v = tr().voci.find((x) => x.id === b.dataset.id), s = (n) => (n == null ? "" : nIt(n));
    edraft = v ? { ...v, kind0: v.kind, opts: v.opts.join("\n"), avg: v.avg ? "1" : "", goal: s(v.goal), mid: s(v.mid) }
      : { id: "x_" + uid(), name: "", icon: "", kind: "x", opts: "", unit: "", avg: "", dir: "", goal: "", mid: "", isNew: true };
    renderVoce(); dlg.querySelector('[data-e="name"]')?.focus();
  },
  "w-vset"(b) {
    const { k, v } = b.dataset;
    if (k === "kind" && v === "pasti" && !edraft.opts.trim()) edraft.opts = "Colazione\nPranzo\nCena";
    edraft[k] = v; dlg.dataset.dirty = 1; renderVoce();
  },
  "w-vsave"() {
    const e = edraft, t = tr(), name = e.name.trim(), goal = numIn(e.goal), mid = numIn(e.mid);
    const opts = [...new Set(e.opts.split("\n").map((x) => x.trim()).filter(Boolean))];
    if (!name) return ask("Scrivi il nome della voce.", { cancel: null });
    if (e.kind === "pasti" && !opts.length) return ask("Scrivi almeno un pasto.", { cancel: null });
    if (e.dir && !(goal >= 0)) return ask("Scrivi l'obiettivo come numero, es. 3.", { cancel: null });
    if (e.dir && mid != null && !(mid >= 0)) return ask("\"Giallo fino a\" dev'essere un numero, o lascialo vuoto.", { cancel: null });
    const v = { id: e.id, name, icon: [...e.icon.trim()].slice(0, 2).join("") || "•", kind: e.kind, opts: e.kind === "n" ? [] : opts,
      unit: e.kind === "n" ? e.unit.trim() : "", avg: e.kind === "n" && e.avg === "1", dir: e.dir, goal: e.dir ? goal : null, mid: e.dir ? mid : null };
    saveVoci(t, e.isNew ? [...t.voci, v] : t.voci.map((x) => (x.id === v.id ? v : x)));
    edraft = null; toast("Salvato ✓");
  },
  async "w-vdel"() {
    const e = edraft;
    if (!(await ask(`Eliminare la voce "${e.name}"? Sparisce dai giorni e dallo storico.`, { ok: "Elimina" }))) return;
    edraft = null; saveVoci(tr(), tr().voci.filter((x) => x.id !== e.id));
  },
});

/* ---------- Trascinare le serie (mouse e dito, dalla maniglia ⠿) ---------- */
let drag = null;
app.addEventListener("pointerdown", (e) => {
  const h = e.target.closest(".handle");
  if (!h) return;
  e.preventDefault();
  h.setPointerCapture(e.pointerId);
  const li = h.closest(".row");
  drag = { li, prev: li.previousElementSibling, tier: li.closest(".tier") };
  li.classList.add("dragging");
  if (!calm()) li.animate([{ scale: "1" }, { scale: "1.03" }], { duration: 150, easing: "ease-out" });
});
app.addEventListener("pointermove", (e) => {
  if (!drag) return;
  const y = e.clientY;
  if (y < 80) scrollBy(0, -14); else if (y > innerHeight - 80) scrollBy(0, 14);
  const over = document.elementFromPoint(e.clientX, y)?.closest(".row, .tier");
  if (!over || over === drag.li) return;
  flip(() => {
    if (over.classList.contains("row")) {
      const r = over.getBoundingClientRect();
      over.before(drag.li);
      if (y > r.top + r.height / 2) over.after(drag.li);
    } else {
      const ol = over.querySelector(".rows"), onHead = y < over.querySelector(".tier-head").getBoundingClientRect().bottom;
      if (onHead && ol.contains(drag.li)) over.previousElementSibling?.querySelector(".rows").append(drag.li); // su dalla testa → fine fascia sopra
      else if (onHead) ol.prepend(drag.li);
      else if (!ol.children.length || !ol.contains(drag.li)) ol.append(drag.li);
    }
  });
  drag.li.style.setProperty("--c", getComputedStyle(drag.li.closest(".tier")).getPropertyValue("--c"));
});
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
// Ingrandimento dello schermo grande (index.html, html { zoom }): mouse e getBoundingClientRect sono in pixel dello schermo, offset*/style in pixel della pagina
const Z = () => parseFloat(getComputedStyle(document.documentElement).zoom) || 1;
/* Le righe vicine scivolano al loro nuovo posto invece di saltare (si misura prima e dopo lo spostamento). */
function flip(move) {
  const rows = calm() ? [] : [...document.querySelectorAll("#list .row")];
  const before = new Map(rows.map((r) => [r, r.getBoundingClientRect().top]));
  move();
  for (const r of rows) {
    const d = (before.get(r) - r.getBoundingClientRect().top) / Z();
    if (d) r.animate([{ transform: `translateY(${d}px)` }, { transform: "none" }], { duration: 160, easing: "ease-out" });
  }
}
function endDrag() {
  if (!drag) return;
  const { li } = drag, moved = li.previousElementSibling !== drag.prev || li.closest(".tier") !== drag.tier;
  drag = null;
  if (moved) {
    const t = tr(), get = (el) => t.items.find((i) => i.id === el?.dataset.id), it = get(li);
    const a = get(li.previousElementSibling), b = get(li.nextElementSibling);
    // shortcut: posizioni a metà tra i vicini; dopo ~50 spostamenti nello stesso punto i decimali finiscono, allora andrebbero rinumerate
    it.pos = a && b ? (a.pos + b.pos) / 2 : a ? a.pos + 1 : b ? b.pos - 1 : 0;
    it.tier = li.closest(".tier").dataset.tier;
    it.u = Date.now();
    persist();
  }
  render();
  // Piccolo "atterraggio" della serie spostata.
  if (moved && !calm()) document.querySelector(`#list .row[data-id="${CSS.escape(li.dataset.id)}"]`)
    ?.animate([{ transform: "scale(1.03)", background: "var(--m4)" }, { transform: "none", background: "transparent" }], { duration: 450, easing: "ease-out" });
}
app.addEventListener("pointerup", endDrag);
app.addEventListener("pointercancel", endDrag);

/* ---------- Sincronizzazione con GitHub ---------- */
let syncState = cfg ? "pending" : "off", syncErr = "", syncTimer = 0, syncing = null, again = false, newerTold = false;
function setSync(s, err = "") {
  syncState = s; syncErr = err;
  document.querySelectorAll("button.sync").forEach((b) => (b.outerHTML = syncHtml()));
  if (dlg.open && $("#sync-info")) renderSyncInfo(); // la finestra della sincronizzazione segue lo stato
}
function scheduleSync() {
  if (!cfg) return;
  setSync("pending");
  clearTimeout(syncTimer); syncTimer = setTimeout(sync, 1500);
}
const b64enc = (s) => {
  const b = new TextEncoder().encode(s); let r = "";
  for (let i = 0; i < b.length; i += 0x8000) r += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(r);
};
const b64dec = (s) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, "")), (c) => c.charCodeAt(0)));
// L'API "contents" dà il testo del file solo fino a 1 MB: oltre (content vuoto, encoding "none") si legge con la API git blobs (fino a 100 MB)
const ghText = async (j) => {
  if (j.content && j.encoding !== "none") return b64dec(j.content);
  const r = await fetch(`https://api.github.com/repos/${cfg.repo}/git/blobs/${j.sha}`, { cache: "no-store", headers: { Authorization: "Bearer " + cfg.token, Accept: "application/vnd.github+json" } });
  if (!r.ok) throw new Error("GitHub " + r.status);
  return b64dec((await r.json()).content);
};
const gh = (method, body, file = FILE) => fetch(`https://api.github.com/repos/${cfg.repo}/contents/${file}`, { method, cache: "no-store",
  headers: { Authorization: "Bearer " + cfg.token, Accept: "application/vnd.github+json" }, body: body && JSON.stringify(body) });

/* Unione: per ogni serie vince la modifica più recente (u); le cancellate restano cancellate; le fasce come blocco unico. */
function merge(a, b) {
  const ids = [...new Set([...a.trackers, ...b.trackers].map((t) => t.id))];
  const look = ((a.look?.u || 0) >= (b.look?.u || 0) ? a.look : b.look) || undefined;
  const order = ((a.order?.u || 0) >= (b.order?.u || 0) ? a.order : b.order) || undefined; // ordine delle schede in home (blocco unico)
  return { app: "fulltrak", v: FT_FORMAT, look, order, trackers: ids.map((id) => {
    const x = a.trackers.find((t) => t.id === id), y = b.trackers.find((t) => t.id === id);
    if (!x || !y) return x || y;
    const deleted = { ...y.deleted };
    for (const [k, v] of Object.entries(x.deleted || {})) deleted[k] = Math.max(v, deleted[k] || 0);
    const m = new Map();
    for (const it of [...y.items, ...x.items]) { const o = m.get(it.id); if (!o || it.u > o.u) m.set(it.id, it); }
    const tw = x.tiersU >= y.tiersU ? x : y, yw = (x.typesU || 0) >= (y.typesU || 0) ? x : y;
    const hw = (x.homeU || 0) >= (y.homeU || 0) ? x : y, lw = (x.look?.u || 0) >= (y.look?.u || 0) ? x : y;
    const mw = (x.metaU || 0) >= (y.metaU || 0) ? x : y; // nome e foto della sezione (Impostazioni)
    const base = { ...x, home: hw.home, homeU: hw.homeU, look: lw.look, name: mw.name, img: mw.img, ph: (x.metaU || 0) === (y.metaU || 0) ? x.ph ?? y.ph : mw.ph, cov: (x.metaU || 0) === (y.metaU || 0) ? x.cov ?? y.cov : mw.cov, dt: (x.metaU || 0) === (y.metaU || 0) ? x.dt ?? y.dt : mw.dt, metaU: mw.metaU, deleted,
      items: [...m.values()].filter((it) => !(deleted[it.id] >= it.u)).sort((p, r) => (p.id < r.id ? -1 : 1)) };
    if (x.type === "conto") { // categorie come blocco unico; i mesi (stipendio, chiuso) uno per uno
      const cw = (x.catsU || 0) >= (y.catsU || 0) ? x : y, months = { ...y.months };
      for (const [k, v] of Object.entries(x.months || {})) if ((v.u || 0) >= (months[k]?.u || 0)) months[k] = v;
      return { ...base, cats: cw.cats, catsU: cw.catsU, saveGoal: cw.saveGoal, months };
    }
    if (x.type === "todo" || x.type === "cibo" || x.type === "libri" || x.type === "quiz") { const cw = (x.catsU || 0) >= (y.catsU || 0) ? x : y; return { ...base, cats: cw.cats || [], catsU: cw.catsU || 0 }; }
    if (x.type === "stadi") { const w = (x.critU || 0) >= (y.critU || 0) ? x : y; return { ...base, groups: w.groups, crit: w.crit, critU: w.critU || 0 }; } // voci: blocco unico
    if (x.type === "pokemon") { const pw = (x.peopleU || 0) >= (y.peopleU || 0) ? x : y; return { ...base, people: pw.people || [], peopleU: pw.peopleU || 0 }; } // amici: blocco unico
    if (x.type === "week") { // giorno per giorno e settimana per settimana
      const byU = (p, q) => { const o = { ...q }; for (const [k, v] of Object.entries(p || {})) if ((v.u || 0) >= (o[k]?.u || 0)) o[k] = v; return o; };
      const vw = (x.vociU || 0) >= (y.vociU || 0) ? x : y; // voci: blocco unico
      return { ...base, days: byU(x.days, y.days), weeks: byU(x.weeks, y.weeks), voci: vw.voci, vociU: vw.vociU || 0 };
    }
    return { ...base, tiers: tw.tiers, tiersU: tw.tiersU, types: yw.types, typesU: yw.typesU };
  }) };
}

function sync() {
  if (!cfg) { setSync("off"); return Promise.resolve(); }
  if (syncing) { again = true; return syncing; }
  syncing = (async () => {
    setSync("busy");
    try {
      for (let tries = 0; ; tries++) {
        const r = await gh("GET");
        let remote = null, sha;
        if (r.ok) { const j = await r.json(); sha = j.sha; remote = JSON.parse(await ghText(j)); }
        else if (r.status !== 404) throw new Error(r.status === 401 ? "token non valido" : r.status === 404 ? "repo non trovato" : "GitHub " + r.status);
        if (isNewer(remote) || isNewer(db)) {
          if (!newerTold && !document.querySelector("dialog[open]")) { newerTold = true; ask(`Sincronizzazione ferma: ${NEWER}. Quello che cambi adesso resta su questo dispositivo e si sincronizza dopo l'aggiornamento.`, { cancel: null }); }
          throw new Error(NEWER);
        }
        const merged = remote ? merge(db, normalize(remote)) : db;
        if (JSON.stringify(merged) !== JSON.stringify(db)) { db = merged; localStorage.setItem(KEY, JSON.stringify(db)); applyLook(); render(); }
        if (remote && JSON.stringify(remote) === JSON.stringify(merged)) break;
        const p = await gh("PUT", { message: "FullTrak " + new Date().toISOString().slice(0, 16).replace("T", " "), content: b64enc(JSON.stringify(merged, null, 1)), sha });
        if (p.ok) break;
        if ((p.status === 409 || p.status === 422) && tries < 3) continue; // qualcun altro ha salvato nel frattempo: riprendo e riunisco
        throw new Error(p.status === 404 ? "repo non trovato o token senza permesso di scrittura" : "GitHub " + p.status);
      }
      setSync("ok");
    } catch (err) { console.error(err); setSync("err", err.message); }
    syncing = null;
    if (again) { again = false; sync(); }
  })();
  return syncing;
}
document.addEventListener("visibilitychange", () => { if (!document.hidden) sync(); });

/* Prova da console: FT_SELFTEST() */
window.FT_SELFTEST = () => {
  const mk = (items, deleted = {}, tiersU = 0) => ({ app: "fulltrak", trackers: [{ id: "a", tiers: [{ id: "t", name: String(tiersU) }], tiersU, items, deleted }] });
  const m = merge(mk([{ id: "1", u: 5, title: "nuovo" }, { id: "2", u: 1 }], {}, 2), mk([{ id: "1", u: 3, title: "vecchio" }, { id: "3", u: 1 }], { 2: 4 }, 1)).trackers[0];
  console.assert(m.items.length === 2 && m.items[0].title === "nuovo" && m.items[1].id === "3", "unione serie");
  console.assert(m.tiers[0].name === "2" && m.deleted[2] === 4, "unione fasce/cancellate");
  console.assert(isNewer({ v: FT_FORMAT + 1 }) && !isNewer({ v: FT_FORMAT }) && !isNewer({}) && !isNewer(null) && normalize({ trackers: [] }).v === FT_FORMAT && normalize({ v: FT_FORMAT + 1, trackers: [] }).v === FT_FORMAT + 1, "formato dei dati");
  console.assert(b64dec(b64enc("AMALA ♥ è")) === "AMALA ♥ è", "base64");
  console.assert(dtParse("13/12/2026") === "2026-12-13" && dtParse("1-2-26") === "2026-02-01" && dtParse("31022026") === null && dtParse("") === "" && dtShow("2026-12-13") === "13/12/2026", "date all'europea");
  const lk = linkFromUrl("https://myanimelist.net/manga/23751/Nanatsu"), ok = linkFromUrl("https://mangadex.org/title/x");
  console.assert(lk.mal === 23751 && lk.t === "MANGA" && !lk.al && ok.url && !linkFromUrl("javascript:alert(1)"), "collegamenti a mano");
  const n = normalize({ trackers: [{ tiers: [], items: [{ title: "A", rereads: [], chapters: 1, links: [{ name: "B", alt: ["a", "C", "C"] }] }] }] }).trackers[0].items[0];
  console.assert(n.mangaList.length === 1 && n.mangaList[0].chapters === 1 && !("mangaLk" in n), "manga di prima → elenco");
  const it = { title: "X", links: [], seasons: [{ eps: 10, lk: "5/7", d: ["", "2020-01-02"] }], chapters: 0, rereads: [] };
  const plan = trackPlan([it], { al: { ANIME: new Map([[5, { n: 12, d0: "2019-12-01", d1: "2020-01-02" }]]) },
    mal: { ANIME: new Map([[7, { n: 12, d0: "2019-12-01", d1: "" }]]) } });
  const by = Object.fromEntries(plan.map((c) => [c.f, c]));
  console.assert(by.n.final === undefined && by.d0.final === "2019-12-01" && by.d1.final === "2020-01-02" && plan.length === 3, "confronto tracciamenti");
  const capIt = { title: "C", seasons: [], chapters: 171, mangaLk: "8/9", readD: ["", ""], sequels: [] };
  const cap = trackPlan([capIt], { al: { MANGA: new Map([[8, { n: 170, max: 170, d0: "", d1: "" }]]) }, mal: { MANGA: new Map([[9, { n: 171, max: 171, d0: "", d1: "" }]]) } });
  console.assert(!cap.length, "sito fermo al suo massimo = d'accordo");
  const L = (a, m) => ({ al: { MANGA: new Map([[8, { ...a, d0: "", d1: "" }]]) }, mal: { MANGA: new Map([[9, { ...m, d0: "", d1: "" }]]) } });
  console.assert(!trackPlan([{ ...capIt, chapters: 115, mangaFrom: "292" }], L({ n: 407, max: 407 }, { n: 115, max: 407 })).length, "completato sul sito: 407 dal 292 = 115 letti");
  console.assert(!trackPlan([{ ...capIt, chapters: 240, mangaFrom: "192" }], L({ n: 240, max: 430 }, { n: 240, max: 0 })).length, "capitoli letti uguali ovunque");
  const film = trackPlan([{ title: "F", seasons: [], chapters: 0, sequels: [], filmList: [{ name: "Film", lk: "3/4", d: ["", ""], rw: [] }] }],
    { al: { ANIME: new Map([[3, { n: 1, max: 1, d0: "2021-01-02", d1: "2021-01-02" }]]) }, mal: { ANIME: new Map() } });
  console.assert(film.length === 2 && film.every((c) => c.final === "2021-01-02"), "film collegato: date prese dal sito");
  console.assert(!trackPlan([{ ...capIt, chapters: 124, mangaFrom: "64", mangaUntil: "188" }], L({ n: 271, max: 271 }, { n: 124, max: 271 })).length, "completato: dal 64 al 188 = 124");
  const ct = { ...contoBlank(), months: { "2026-01": { inc: 1000, u: 1 } }, items: [{ id: "a", what: "x", amount: 100, date: "2026-01-05", cat: "spesa", u: 1 },
    { id: "b", what: "bus", amount: 243.8, date: "2026-01-07", cat: "trasporti", amm: 3, u: 1 }, { id: "c", what: "g", amount: 400, date: "2026-01-02", cat: "rimb", u: 1 },
    { id: "d", what: "v", amount: 25, date: "2026-01-09", cat: "vendite", u: 1 }, { id: "e", what: "y", amount: 9, date: "2026-02-01", cat: "spesa", u: 1 }] };
  const mc = monthCalc(ct, "2026-01");
  console.assert(Math.abs(mc.spent - 318.8) < 1e-9 && Math.abs(mc.saved - 681.2) < 1e-9 && Math.abs(mc.amm - 162.533333) < 1e-5 && mc.its.length === 4, "conto: totale, risparmiato, ammortati");
  const cm = merge({ trackers: [{ ...ct, months: { "2026-01": { inc: 1, u: 5 } } }] }, { trackers: [{ ...ct, months: { "2026-01": { inc: 2, u: 3 }, "2026-02": { inc: 3, u: 1 } } }] }).trackers[0];
  console.assert(cm.months["2026-01"].inc === 1 && cm.months["2026-02"].inc === 3 && cm.cats.length === CONTO_CATS.length && !cm.tiers, "conto: unione dei mesi");
  console.assert(money("1.234,5") === 1234.5 && money("12.5") === 12.5 && money("-225") === -225 && Number.isNaN(money("")) && Number.isNaN(money("abc")), "importi");
  console.assert(mAdd("2026-12", 1) === "2027-01" && mAdd("2026-01", -1) === "2025-12", "mesi");
  console.assert(n.alt.join() === "B,C" && !("alt" in n.links[0]) && JSON.stringify(normalize(structuredClone({ trackers: [{ tiers: [], items: [n] }] })).trackers[0].items[0]) === JSON.stringify(n), "nomi alternativi");
  // Settimana: sgarri (4 = 1, 5 = 2), media Instagram, unione giorno per giorno; Cose da fare: ordine per scadenza
  console.assert(mondayOf("2026-12-13") === "2026-12-07" && mondayOf("2026-12-07") === "2026-12-07" && dayAdd("2026-12-28", 7) === "2027-01-04", "settimana: lunedì");
  const wt = normalize({ trackers: [{ ...weekBlank(), days: { "2026-12-07": { pasti: [0, 4, 5, 0, 3], insta: 30, film: true, u: 1 }, "2026-12-08": { pasti: [1, 0, 0, 0, 0], insta: 61, calcetto: true, esercizi: true, u: 1 } },
    weeks: { "2026-11-30": { note: "x", tot: { sgarri: 2 }, u: 1 } } }] }).trackers.find((t) => t.type === "week");
  console.assert(wt.days["2026-12-07"].sgarri["Prima merenda"] === 4 && wt.days["2026-12-08"].sport.length === 2 && !("pasti" in wt.days["2026-12-07"]), "settimana: giorni del formato di prima");
  wt.voci.push({ id: "x_a", name: "Acqua", icon: "💧", kind: "x", opts: [], unit: "", avg: false, dir: "min", goal: 2, mid: null }, { id: "x_k", name: "Corsa", icon: "🏃", kind: "n", opts: [], unit: "km", avg: false, dir: "", goal: null, mid: null });
  wt.days["2026-12-07"].x_a = true; wt.days["2026-12-07"].x_k = 2.5; wt.days["2026-12-08"].x_k = 4;
  const wc = weekCalc(wt, "2026-12-07"), ws = wStats(wt);
  console.assert(wc.x_a === 1 && wc.x_k === 6.5 && ws.at(-2).lvl(2) === "good" && ws.at(-2).lvl(1) === "bad" && !ws.at(-1).lvl, "settimana: voci aggiunte");
  console.assert(ws[0].lvl(1) === "good" && ws[0].lvl(2) === "mid" && ws[0].lvl(3) === "bad", "settimana: sgarri verde/giallo/rosso");
  console.assert(wc.sgarri === 3 && wc.insta === 46 && wc.film === 1 && wc.sport === 2 && weekCalc(wt, "2026-11-30").old && !weekCalc(wt, "2026-11-23"), "settimana: totali");
  const wm = merge({ trackers: [{ ...wt, vociU: 5, days: { ...wt.days, "2026-12-07": { film: true, u: 9 } } }] }, { trackers: [{ ...wt, voci: [], vociU: 3, days: { "2026-12-09": { bagno: true, u: 1 } } }] }).trackers[0];
  console.assert(Object.keys(wm.days).length === 3 && !wm.days["2026-12-07"].sgarri && wm.weeks["2026-11-30"].note === "x" && wm.voci.length === 10, "settimana: unione");
  { const d = normalize({ trackers: [] }), p = d.trackers.find((t) => t.type === "pringles"), n = p.items.length; // pringles: catalogo una volta sola, i tolti non tornano
    todoDel(p, [prId("Original")]); normalize(d);
    console.assert(n > 200 && p.items.length === n - 1 && new Set(p.items.map((i) => i.id)).size === p.items.length, "pringles: catalogo"); }
  { const t = { people: [{ id: "a" }, { id: "b" }, { id: "c" }] }, i = { v: { a: 6, b: 8, c: 7, x: 1 } }; // pokémon: media e distanza solo degli amici presenti
    console.assert(pkAvg(t, i) === 7 && Math.abs(pkDiv(t, i) - Math.sqrt(2 / 3)) < 1e-9 && pkVal("7,5") === 7.5 && Number.isNaN(pkVal("11")), "pokemon: conti");
    const d1 = normalize({ trackers: [] }), d2 = normalize({ trackers: [] }), p1 = d1.trackers.find((x) => x.type === "pokemon"), p2 = d2.trackers.find((x) => x.type === "pokemon");
    p2.people = [{ id: "a", name: "A" }]; p2.peopleU = 5;
    console.assert(merge(d1, d2).trackers.find((x) => x.type === "pokemon").people.length === 1, "pokemon: amici nell'unione"); }
  { const d1 = normalize({ trackers: [] }), d2 = normalize({ trackers: [] }), z = (d) => d.trackers.find((x) => x.type === "quiz"), a = z(d1), b = z(d2); // quiz: unione, tolti, link
    a.items.push({ id: "a", text: "A", u: 1 }, { id: "x", text: "X", u: 1 }); b.items.push({ id: "b", text: "B", u: 1 }); b.deleted.x = 5; b.cats = b.cats.slice(1); b.catsU = 5;
    const m = merge(d1, d2), s = JSON.stringify(m);
    console.assert(z(m).items.map((i) => i.id).join() === "a,b" && z(m).cats.length === a.cats.length - 1 && JSON.stringify(normalize(m)) === s, "quiz: unione");
    console.assert(qzUrl("www.x.it") === "https://www.x.it/" && !qzUrl("http://x.it") && !qzUrl("javascript:alert(1)") && !qzUrl("ciao") && !qzUrl(""), "quiz: link"); }
  { const d1 = normalize({ trackers: [] }), d2 = normalize({ trackers: [] }), s1 = d1.trackers.find((x) => x.type === "stadi"), s2 = d2.trackers.find((x) => x.type === "stadi");
    s2.crit = s2.crit.slice(1); s2.critU = 5; s1.items.push({ id: "a", n: "X", v: { zona: 6, esterno: 8 }, tot: null, u: 1 });
    const m = merge(d1, d2).trackers.find((x) => x.type === "stadi");
    console.assert(m.crit.length === ST_CRIT.length - 1 && m.items.length === 1, "stadi: voci e stadi nell'unione");
    console.assert(stTot(s1, s1.items[0]) === 7 && stMean(s1, s1.items[0], "sg-tour") === null, "stadi: media delle voci"); }
  { const d = normalize(normalize({ trackers: [] })); console.assert(d.trackers.filter((t) => t.id === "progetti").length === 1 && d.trackers.find((t) => t.id === "progetti").cats.length === 2, "progetti: una lista sola"); }
  { const r = csvRows('id,title,creators\r\nab1,"Uno, ""due""",-\r\nab2,"a\ncapo",X\r\n'), o = libibItem(Object.fromEntries(r[0].map((h, k) => [h, r[1][k]])));
    { const t = { items: [1, 2, 3, 4].map((o) => ({ id: "s" + o, order: o })) }, d = { id: "s4", order: 2 };
      console.assert(orderShift(t, d, 4) === 2 && t.items.map((i) => i.order).join() === "1,3,4,4" && orderShift(t, { id: "x", order: 9 }, null) === 0, "ordine di visione: scala"); }
    console.assert(r.length === 3 && r[1][1] === 'Uno, "due"' && r[2][1] === "a\ncapo" && o.id === "lb-ab1" && o.authors === "" && lbCatId("Fumetto Italiano") === "lc-fumetto-italiano" && lbDate("2020") === "" && lbDate("2020-5-7") === "2020-05-07", "libreria: CSV di Libib"); }
  console.assert(qNum("1,5") === 1.5 && qNum("1.5") === 1.5 && qNum("1.000") === 1000 && qNum("2 kg") === null && qNum("0") === null && qNum("") === null, "cibo: quantità");
  console.assert(qBuy({ qty: 2, unit: "kg", st: "low" }, { qty: 1, unit: "kg" }).qty === 3 && qBuy({ qty: 2, unit: "kg", st: "out" }, { qty: 1, unit: "kg" }).qty === 1 && qBuy({ qty: 2, unit: "g", st: "ok" }, { qty: 1, unit: "kg" }).unit === "kg", "cibo: comprato");
  { const g = recGroups([{ name: "a", rec: "Curry" }, { name: "b" }, { name: "c", rec: "curry" }, { name: "d", rec: "Arrosto" }]);
    console.assert(g.map(([n, l]) => n + l.length).join() === "Arrosto1,Curry2", "cibo: gruppi ricetta");
    console.assert(!photoHtml("https://x/a.jpg").includes("ph\"") && photoHtml("https://x/a.jpg", { ar: 2, z: 999 }).includes("style=\"height:96px;--ar:2;--z:3;"), "foto delle sezioni: misure");
    console.assert(cardAttr({ img: "https://x/a.jpg", ph: { side: true, pw: 99 } }).includes("photo-side\" style=\"--pw:0.7") && cardAttr({ img: "https://x/a.jpg" }).includes("has-photo"), "foto delle sezioni: a lato");
    console.assert(cardAttr({ img: "https://x/a.jpg", ph: { full: true, tr: 30 } }).includes("photo-full\" style=\"min-height:200px;--ta:0.7"), "foto delle sezioni: scheda intera");
    { const t = { type: "partite", name: "P", items: [] }, h = (cov) => cardBody({ ...t, cov }), J = "data:image/jpeg;base64,AA==";
      console.assert(h({ "Partite viste": J }).includes("tile-img") && h({ x0: "https://x/a.png" }).includes("https://x/a.png") && !h({ x0: "javascript:1" }).includes("javascript") && !covUrl("data:text/html;base64,AA=="), "immagini dei riquadri");
      const L = { type: "todo", id: "liste", names: true, items: [], cats: [{ id: "a", name: "A", color: "#ff0000", cov: { a: J }, img: "https://x/a.jpg", ph: { side: true } }] }, c = catCard(L)([L.cats[0], []]);
      console.assert(c.includes("cat-card photo-side") && c.includes("tile-img") && c.includes("cat-peek") && catDot({ cov: { a: J } }, "a", "").includes("cat-logo") && catDot({}, "a", "").includes("dot"), "schede delle categorie: foto e loghi");
      const S = { ...stadiBlank(), dt: { ts: 150, on: { n: false, name: false }, txt: "<ciao>" } }, d = (dt) => cardTxt({ ...S, dt });
      console.assert(!d(S.dt).includes("card-name") && d(S.dt).includes(">&lt;ciao&gt;<") && d().includes("0 stadi") && !d({ on: { name: false, n: false } }).trim() && cardAttr(S).includes("--ts:1.5") && d({ cn: "#ff0000", cs: "red;x" }).includes('card-name" style="color:#ff0000"') && !d({ cs: "red;x" }).includes("style") && dtVal({ cs: "#00ff00" })?.cs === "#00ff00" && dtVal({ on: {} }) === null && merge(normalize({ trackers: [{ ...S, metaU: 1 }] }), normalize({ trackers: [{ ...S, dt: null, metaU: 1 }] })).trackers.find((t) => t.id === S.id).dt?.ts === 150, "scritte delle schede");
      const G = (c) => cardBody({ ...S, dt: null, cov: { "c:Stadi": c } });
      console.assert(G("#123456").includes("--tb: #123456") && !G("red").includes("own-bg"), "colore dei riquadri");
      const P = (p) => cardBody({ ...S, dt: null, cov: { Stadi: "https://x/a.png", "p:Stadi": p } });
      console.assert(P("150,20,80,1.5").includes("--ar:1.5;--z:1.5;--x:0.2;--y:0.8") && P("999,0,0,1").includes("--z:3;") && !P('1,2,3,"x').includes("cov-ph"), "posizione delle immagini dei riquadri"); }
    const f = (u, ph) => normalize({ trackers: [{ ...ciboBlank(), metaU: u, ph }] }), m = merge(f(1, { z: 50, ar: 2 }), f(2, { z: 200, ar: 2 }));
    console.assert(m.trackers.find((x) => x.type === "cibo").ph.z === 200, "foto delle sezioni: unione");
    for (const [a, b] of [[f(3), f(3, { z: 70, ar: 2 })], [f(3, { z: 70, ar: 2 }), f(3)]]) // un dispositivo con la versione vecchia perde ph a parità di metaU: deve tornare
      console.assert(merge(a, b).trackers.find((x) => x.type === "cibo").ph?.z === 70, "foto delle sezioni: dispositivo con la versione vecchia"); }
  console.assert(tagsParse(" #Salotto, cucina,salotto ,, ").join() === "Salotto,cucina", "tag: lettura");
  console.assert([{ due: "", c: 1 }, { due: "2026-12-20", c: 3 }, { due: "2026-12-01", c: 2 }].sort(todoSort).map((x) => x.c).join() === "2,3,1", "cose da fare: ordine");
  { const k = (...l) => VD_LIV.slice(0, 8).map((_, i) => l[i] || []), // video: ricerca, livelli, indirizzi, unione
      idx = vdIndex({ video: { aaaaaaaaaaa: { c: "1", t: "Gatti", d: "2026-01-01", k: k(["Gatto"], [], [], [], [], [], [], ["cane"]) }, bbbbbbbbbbb: { c: "1", t: "Città", d: "2026-02-01", k: k(["cane"]) }, "no": { k: k(["cane"]) } } });
    const ids = (q) => vdSearch(idx, q).map((e) => e.id[0] + e.lv).join();
    console.assert(vdByDate(idx).map((e) => e.id[0]).join() === "b,a", "video: ultimi usciti");
    console.assert(ids("gatt") === "a0" && ids("cane") === "b0,a7" && ids("CANE, gatto") === "a7" && ids("citta") === "b8" && !ids("atto") && !ids("(") && !ids(" , "), "video: ricerca");
    console.assert(vdChan("@Nome") === "https://www.youtube.com/@Nome" && vdChan("youtube.com/@Nome/videos") === "https://www.youtube.com/@Nome" && vdChan("https://m.youtube.com/channel/UCx") === "https://www.youtube.com/channel/UCx"
      && !vdChan("https://www.youtube.com/watch?v=x") && !vdChan("https://evil.com/@x") && !vdChan("ciao"), "video: indirizzi dei canali");
    const f = (items, deleted = {}) => normalize({ trackers: [{ ...videoBlank(), items, deleted }] }), m = merge(f([{ id: "a", u: 1 }, { id: "b", u: 1 }]), f([{ id: "c", u: 1 }], { b: 2 }));
    console.assert(m.trackers.find((x) => x.type === "video").items.map((i) => i.id).join() === "a,c", "video: unione"); }
  return "ok";
};

// "📲 Installa l'app": il browser la offre solo sul sito (https), non nella versione del PC (localhost) né se è già installata.
let installEvt = null;
const isApp = () => matchMedia("(display-mode: standalone)").matches || location.hostname === "localhost";
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installEvt = e; });
addEventListener("appinstalled", () => { installEvt = null; render(); });
// Ritorno dall'autorizzazione di MyAnimeList: scambia il codice col token (tramite server.ps1).
const malBack = new URLSearchParams(location.search);
if (malBack.get("code") && malHere()) {
  let pk = null;
  try { pk = JSON.parse(sessionStorage.getItem("fulltrak-mal-pkce")); } catch { /* niente */ }
  sessionStorage.removeItem("fulltrak-mal-pkce");
  history.replaceState(null, "", location.pathname);
  if (pk?.state === malBack.get("state")) malToken({ grant_type: "authorization_code", code: malBack.get("code"), code_verifier: pk.v, redirect_uri: MAL_REDIRECT })
    .then(async () => { malAcc.name = (await malApi("users/@me")).name; saveAcc(); ask("MyAnimeList collegato.", { cancel: null }); })
    .catch((err) => ask("MyAnimeList non collegato: " + err.message, { cancel: null }));
}
/* ---------- Sui siti (come Anikku/Komikku): stato, episodi/capitoli, voto e date modificati direttamente su AniList e MyAnimeList ---------- */
const SITE_ST = ["CURRENT", "PLANNING", "COMPLETED", "PAUSED", "DROPPED", "REPEATING"]; // stati di AniList; MAL non ha "REPEATING"
const MAL_ST = { CURRENT: ["watching", "reading"], PLANNING: ["plan_to_watch", "plan_to_read"], COMPLETED: ["completed", "completed"], PAUSED: ["on_hold", "on_hold"], DROPPED: ["dropped", "dropped"] };
const stName = (x, manga) => ({ CURRENT: manga ? "Sto leggendo" : "Sto guardando", PLANNING: manga ? "Da leggere" : "Da vedere", COMPLETED: "Completato",
  PAUSED: "In pausa", DROPPED: "Abbandonato", REPEATING: manga ? "Lo sto rileggendo" : "Lo sto rivedendo" })[x];
let sdraft = null; // {t, name, sites:[{k:"al"|"mal", id, max, st, was, n, score, d0, d1} | {k, err}]}
async function siteLoad(l, name) {
  const manga = l.t === "MANGA", out = { t: l.t, name, sites: [] };
  if (l.al && alAcc?.token) try {
    const m = (await alAuth(`query($id:Int){Media(id:$id){episodes chapters mediaListEntry{status progress score(format:POINT_100) startedAt{year month day} completedAt{year month day}}}}`, { id: +l.al })).Media, e = m.mediaListEntry;
    out.sites.push({ k: "al", id: +l.al, max: m.episodes || m.chapters || 0, st: e?.status || "", n: e?.progress || 0, score: e ? e.score / 10 : 0, d0: fromFuzzy(e?.startedAt), d1: fromFuzzy(e?.completedAt) });
  } catch (err) { out.sites.push({ k: "al", err: err.message }); }
  if (l.mal && malOn()) try {
    const m = await malApi(`${manga ? "manga" : "anime"}/${+l.mal}?fields=my_list_status,num_episodes,num_chapters`), e = m.my_list_status;
    out.sites.push({ k: "mal", id: +l.mal, max: m.num_episodes || m.num_chapters || 0, st: (e && Object.keys(MAL_ST).find((x) => MAL_ST[x].includes(e.status))) || "",
      n: (manga ? e?.num_chapters_read : e?.num_episodes_watched) || 0, score: e?.score || 0, d0: malDate(e?.start_date), d1: malDate(e?.finish_date) });
  } catch (err) { out.sites.push({ k: "mal", err: err.message }); }
  for (const x of out.sites) x.was = x.st;
  return out;
}
function renderSite() {
  const box = $("#pick"), d = sdraft, manga = d.t === "MANGA", top = box.scrollTop;
  box.innerHTML = `<form class="sheet" method="dialog"><h2>Sui siti: ${esc(d.name)}</h2>
    ${d.sites.map((x, i) => `<div class="season"><h3>${x.k === "al" ? "AniList" : "MyAnimeList"}</h3>${x.err ? `<p class="danger">${esc(x.err)}</p>` : `
      <label class="f"><span>Stato</span><select data-s="${i}.st">${x.was ? "" : `<option value="">— non in lista</option>`}${SITE_ST.filter((y) => x.k === "al" || MAL_ST[y]).map((y) =>
        `<option value="${y}" ${x.st === y ? "selected" : ""}>${stName(y, manga)}</option>`).join("")}</select></label>
      <div class="grid2"><div class="rwline"><label class="f"><span>${manga ? "Capitoli letti" : "Episodi visti"}${x.max ? ` (di ${x.max})` : ""}</span>
          <input type="number" min="0" inputmode="numeric" data-s="${i}.n" value="${x.n || ""}"></label>
          <button type="button" class="tonal small" data-act="site-plus" data-i="${i}" aria-label="Uno in più">+1</button></div>
        <label class="f"><span>Voto (da 0 a 10)</span><input type="number" min="0" max="10" step="${x.k === "al" ? "0.5" : "1"}" inputmode="decimal" data-s="${i}.score" value="${x.score || ""}"></label></div>
      <div class="grid2"><label class="f date"><span>Iniziato il</span><input type="date" data-s="${i}.d0" value="${esc(x.d0)}"></label>
        <label class="f date"><span>Finito il</span><input type="date" data-s="${i}.d1" value="${esc(x.d1)}"></label></div>`}</div>`).join("")}
    <div class="actions"><span class="grow"></span><button type="button" class="text" data-act="site-close">Annulla</button>
      ${d.sites.some((x) => !x.err) ? `<button type="button" class="filled" data-act="site-save">Salva sui siti</button>` : ""}</div></form>`;
  box.scrollTop = top;
}
$("#pick").addEventListener("input", (e) => {
  const k = e.target.dataset.s;
  if (!k || !sdraft) return;
  const [i, f] = k.split("."), x = sdraft.sites[i], v = e.target.value;
  x[f] = ["n", "score"].includes(f) ? Math.max(0, +v.replace(",", ".") || 0) : v;
  if (f === "st") { // come nelle app: completato = tutti gli episodi/capitoli e la data di fine; iniziato = la data d'inizio
    if (v === "COMPLETED") { if (x.max) x.n = x.max; x.d1 ||= ymd(); }
    if (["CURRENT", "COMPLETED"].includes(v)) x.d0 ||= ymd();
    renderSite();
  }
});
Object.assign(act, {
  async "site-open"(b) {
    const l = draft.links[b.dataset.j];
    if (!alAcc?.token && !malOn()) return ask(`Per modificare AniList${malHere() ? " o MyAnimeList" : ""} collega prima l'account: ⚙ Impostazioni → Account dei tracciamenti.`
      + (l.mal && !l.al && !malHere() ? " MyAnimeList si modifica solo dal programma FullTrak del PC." : ""), { cancel: null });
    progress("Leggo dai siti…");
    sdraft = await siteLoad(l, l.name || draft.title);
    progress(null);
    if (!sdraft.sites.length) return ask("Questo collegamento è solo su MyAnimeList: si modifica dal programma FullTrak del PC.", { cancel: null });
    renderSite();
    $("#pick").onclick = null; // la usa anche "Scegli i valori giusti"
    $("#pick").showModal();
  },
  "site-plus"(b) { const x = sdraft.sites[b.dataset.i]; x.n = x.max ? Math.min(x.max, x.n + 1) : x.n + 1; if (!x.st || x.st === "PLANNING") x.st = "CURRENT"; x.d0 ||= ymd();
    if (x.max && x.n === x.max) { x.st = "COMPLETED"; x.d1 ||= ymd(); } $("#pick").dataset.dirty = 1; renderSite(); },
  "site-close"() { $("#pick").close(); },
  async "site-save"() {
    const manga = sdraft.t === "MANGA", errs = [];
    progress("Salvo sui siti…");
    for (const x of sdraft.sites) if (!x.err && x.st) try { // "non in lista" e mai aggiunta: non si scrive niente
      if (x.k === "al") await alAuth(`mutation($m:Int,$s:MediaListStatus,$p:Int,$r:Int,$a:FuzzyDateInput,$c:FuzzyDateInput){SaveMediaListEntry(mediaId:$m,status:$s,progress:$p,scoreRaw:$r,startedAt:$a,completedAt:$c){id}}`,
        { m: x.id, s: x.st, p: x.n, r: Math.round(x.score * 10), a: toFuzzy(x.d0), c: toFuzzy(x.d1) });
      else {
        const body = new URLSearchParams({ status: MAL_ST[x.st][manga ? 1 : 0], score: Math.min(10, Math.round(x.score)), [manga ? "num_chapters_read" : "num_watched_episodes"]: x.n });
        if (x.d0) body.set("start_date", x.d0);
        if (x.d1) body.set("finish_date", x.d1);
        await malApi(`${manga ? "manga" : "anime"}/${x.id}/my_list_status`, { method: "PATCH", body });
      }
    } catch (err) { errs.push(err.message); }
    progress(null);
    if (errs.length) return ask("Non tutto è stato salvato: " + errs.join("; "), { cancel: null });
    $("#pick").close(); toast("Salvato sui siti ✓");
  },
});

// Dopo un aggiornamento: controllo delle incoerenze nei dati (solo avvisi: non cambia né cancella niente).
function checkData(d) {
  const out = [], isDay = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || ""), n = (k, a) => k === 1 ? a[0] : `${k} ${a[1]}`;
  for (const t of d.trackers) {
    const add = (k, a) => k && out.push(`${t.name}: ${n(k, a)}`);
    add(t.items.length - new Set(t.items.map((i) => i.id)).size, ["una voce doppia (stesso codice)", "voci doppie (stesso codice)"]);
    if (t.type === "conto") {
      const cats = new Set(t.cats.map((c) => c.id));
      add(t.items.filter((i) => !cats.has(i.cat)).length, ["una voce senza categoria valida", "voci senza categoria valida"]);
      add(t.items.filter((i) => !isDay(i.date)).length, ["una voce con la data sbagliata", "voci con la data sbagliata"]);
      add(t.items.filter((i) => !Number.isFinite(+i.amount)).length, ["una voce con l'importo sbagliato", "voci con l'importo sbagliato"]);
    } else if (t.type === "todo") add(t.items.filter((i) => i.due && !isDay(i.due)).length, ["una scadenza sbagliata", "scadenze sbagliate"]);
    else if (t.type === "week") add(Object.keys(t.days).filter((k) => !isDay(k)).length, ["un giorno con la data sbagliata", "giorni con la data sbagliata"]);
    else if (t.tiers) {
      const ty = new Set(t.types.map((x) => x.id));
      add(t.items.filter((i) => !t.tiers.some((x) => x.id === i.tier)).length, ["una serie in una fascia che non c'è più", "serie in fasce che non ci sono più"]);
      add(t.items.filter((i) => i.types.some((k) => !ty.has(k))).length, ["una serie con un tipo che non c'è più", "serie con tipi che non ci sono più"]);
      add(t.items.filter((i) => !String(i.title || "").trim()).length, ["una serie senza titolo", "serie senza titolo"]);
    }
  }
  return out;
}
applyLook();
render();
sync();
{ // nuova versione: una volta sola, il controllo dei dati
  const last = localStorage.getItem("fulltrak-versione");
  localStorage.setItem("fulltrak-versione", FT_VERSION);
  if (last && last !== FT_VERSION) {
    const bad = checkData(db);
    ask(`FullTrak aggiornato alla versione ${FT_VERSION}. Controllo dei dati: ${bad.length ? `da sistemare a mano —\n• ${bad.join("\n• ")}` : "tutto a posto ✓"}`, { cancel: null });
  }
}
// Aggiornamenti: si controlla a ogni ritorno nell'app; quando la nuova versione è pronta la pagina si ricarica (non con una finestra aperta).
if ("serviceWorker" in navigator && location.protocol === "https:") {
  navigator.serviceWorker.register("sw.js", { updateViaCache: "none" })
    .then((r) => addEventListener("visibilitychange", () => { if (!document.hidden) r.update().catch(() => {}); }));
  let had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (had && !document.querySelector("dialog[open]")) location.reload(); had = true; });
}
