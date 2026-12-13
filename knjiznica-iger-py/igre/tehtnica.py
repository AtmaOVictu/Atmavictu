# Iskanje nasprotja · 1/3 : nasprotje kot igrača
# Poveži vsak pojem z njegovim nasprotjem; klik velja v obeh smereh.
# Prepis iz igre/tehtnica.js ( izguba 0 ⊙ T-1 π ).

from knjiznica import Igre

PARI = [
    {"a": "kip", "b": "telo", "zakaj": "Kip stoji in se ne dotika sveta; telo hodi in se izmeri v gibanju. Kar se nikoli ne spremeni, je nasprotje živega."},
    {"a": "spomin", "b": "izmera", "zakaj": "Spomin pravi »bilo je tako«; izmera pokaže »preverjeno zdaj«. Eno nosi preteklost, drugo stoji tudi jutri."},
    {"a": "molk", "b": "berba", "zakaj": "Molk pusti pričo nezapisano; berba jo izreče pri viru. Kar ni prebrano, še ne pričuje."},
    {"a": "ugibanje", "b": "preverba", "zakaj": "Ugibanje steče brez dokaza; preverba stopi pred trditev. Eno je hitro, drugo drži."},
    {"a": "laž", "b": "dokaz", "zakaj": "Laž je trditev z izmero ×0; dokaz je izmera, ki jo pretehta. Ena se izdaja, druga se izmeri."},
    {"a": "sklep", "b": "prehod", "zakaj": "Sklep zapre vrata in ostane na mestu; prehod jih odpre in gre. Nasprotje je v gibanju."},
]
PARI_DESNO = ["izmera", "telo", "dokaz", "prehod", "berba", "preverba"]


def zacetek(prostor, domov):
    stanje = {"izbran_levi": None, "izbrana_desna": None, "najdeni": [], "zmote": 0,
               "zadnja_razlaga": None}

    def presoji(leva, desna):
        if PARI[leva]["b"] == desna:
            stanje["zadnja_razlaga"] = PARI[leva]["zakaj"]   # najden par pokaže razlago isti klik
            stanje["najdeni"] = stanje["najdeni"] + [leva]
            stanje["izbran_levi"] = None
            stanje["izbrana_desna"] = None
            izris(False)
        else:
            stanje["zmote"] += 1
            stanje["izbran_levi"] = None
            stanje["izbrana_desna"] = None
            izris(True)

    def izris(zmota):
        Igre.prazno(prostor)
        if len(stanje["najdeni"]) == len(PARI):
            Igre.zabelezi("tehtnica", {"izmera": stanje["zmote"], "tekst": str(stanje["zmote"]) + " zmot"})
            naj = Igre.najboljsa("tehtnica", False)
            izmera_vrstica = Igre.odstavek(
                "izmera", "izmera: " + str(stanje["zmote"]) + " zmot" +
                ((" · najboljša: " + str(naj["izmera"]) + " zmot") if naj else ""))
            Igre.zakljucnaPlosca(prostor, domov, "Tehtnica se iztehta",
                "Zakon kazalcev: vsaka posebnost ima vsak kazalec v smeri svojega nasprotja. "
                "Pojem, ki nima nasprotja, nima kam peljati: stoji kot kip. Nasprotje ni sovražnik pojma, je njegov edini kompas.",
                izmera_vrstica)
            return
        otroci = [
            Igre.glava(2, "igra-naslov", "Tehtnica"),
            Igre.odstavek("navodilo",
                "Poveži vsak pojem z njegovim nasprotjem. Izbira velja v katerikoli smeri. " +
                ("Ta par se ne iztehta, poskusi drugače." if zmota else "")),
            Igre.oznaka("stevec", str(len(stanje["najdeni"])) + "/" + str(len(PARI))),
        ]
        if stanje.get("zadnja_razlaga"):
            otroci.append(Igre.odstavek("razlaga", "zakaj: " + stanje["zadnja_razlaga"]))
        if stanje["izbran_levi"] is not None:
            otroci.append(Igre.odstavek("izbrano", "izbrano levo: " + PARI[stanje["izbran_levi"]]["a"]))
        if stanje["izbrana_desna"] is not None:
            otroci.append(Igre.odstavek("izbrano", "izbrano desno: " + stanje["izbrana_desna"]))
        for i, par in enumerate(PARI):
            if i in stanje["najdeni"]:
                continue
            otroci.append(Igre.gumb("par-gumb", "levo: " + par["a"], (lambda i=i: izberi_levo(i))))
        for beseda in PARI_DESNO:
            porabljen = any(PARI[m]["b"] == beseda and m in stanje["najdeni"] for m in range(len(PARI)))
            if porabljen:
                continue
            otroci.append(Igre.gumb("par-gumb", "desno: " + beseda, (lambda b=beseda: izberi_desno(b))))
        otroci.append(Igre.gumb("gumb-domov", "Domov", domov))
        prostor.otroci.append(Igre.okvir("igra", otroci))

    def izberi_levo(i):
        if stanje["izbrana_desna"] is not None:
            presoji(i, stanje["izbrana_desna"])
        else:
            stanje["izbran_levi"] = i
            izris(False)

    def izberi_desno(beseda):
        if stanje["izbran_levi"] is not None:
            presoji(stanje["izbran_levi"], beseda)
        else:
            stanje["izbrana_desna"] = beseda
            izris(False)

    izris(False)


Igre.dodaj({
    "id": "tehtnica",
    "naslov": "Tehtnica",
    "znak": "∅ ⇌ ∆",
    "vrsta": "igra",
    "smerIzmere": "manjse",
    "opis": "Nasprotje kot igrača: poveži vsak pojem z njegovim nasprotjem, dokler se tehtnica ne iztehta.",
    "zacetek": zacetek,
})
