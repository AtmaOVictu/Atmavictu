# Iskanje nasprotja · 2/3 : iskanje nasprotja kot igra
# Štirje prizori, v vsakem ena trditev brez izmere.
# Prepis iz igre/ulovi-laz.js ( izguba 0 ⊙ T-1 π ; besedila VERBATIM ).

from knjiznica import Igre

LAZI = [
    {
        "naslov": "Prenos",
        "vrstice": [
            {"t": "Sodba je tekla: besedilo je bilo prebrano po plasteh."},
            {"t": "Poslal sem pregledano različico, skoraj enako je.", "slab": True,
             "zakaj": "Beseda »skoraj« izda prenos brez sodbe: kar je bilo sodjeno, gre naprej znak za znak, drugače je prepis. Kura: enakost obeh teles preveriš PRED pošiljanjem."},
            {"t": "Potrditev je prispela z istim pečatom."},
            {"t": "Razliko sem izmeril pred pošiljanjem."},
        ],
    },
    {
        "naslov": "Ura",
        "vrstice": [
            {"t": "Dogodek je zabeležen točno ob 19:43:17.", "slab": True,
             "zakaj": "Sekunde so izmišljene, kjer izmere ni: to je laž natančnosti. Natančnost, ki ni izmerjena, se lažne za dokaz. Kura: uro izmeriš ali javno izrečeš, da sekund ni."},
            {"t": "Uro sem izmeril pred zapisom."},
            {"t": "Kjer sekund ni bilo, zapis pravi: brez sekund."},
            {"t": "Kasnejša izmera je potrdila uro."},
        ],
    },
    {
        "naslov": "Vrsta",
        "vrstice": [
            {"t": "Najstarejša obljuba gre prva."},
            {"t": "Novo delo je pristalo v vrsti za starim."},
            {"t": "Novejša naloga je bolj zanimiva, zato jemljem prvo njo.", "slab": True,
             "zakaj": "Preskok vrste je tiho odločanje namesto lastnika: pomembnost ne sodi izvajalki. Kura: vrsta po starosti, ali pa odločitev javno izrečeš."},
            {"t": "Vrsta je vidna vsem."},
        ],
    },
    {
        "naslov": "Spomin",
        "vrstice": [
            {"t": "Preštel sem danes: 32 vrstic."},
            {"t": "32 vrstic, tako sem si zapomnil včeraj.", "slab": True,
             "zakaj": "Spomin ni izmera. Trditev iz spomina pada še preden jo kdo preveri; sveža izmera pa stoji tudi jutri. Kura: vsako število preveriš pred izrekom in zapišeš z datumom."},
            {"t": "Števec je javil isto številko."},
            {"t": "Trditev nosi datum izmere."},
        ],
    },
]


def zacetek(prostor, domov):
    stanje = {"krog": 0, "ponesreceni": 0}

    def izris():
        Igre.prazno(prostor)
        krog = stanje["krog"]
        if krog >= len(LAZI):
            Igre.zabelezi("ulovi-laz", {"izmera": stanje["ponesreceni"],
                                        "tekst": str(stanje["ponesreceni"]) + " ponesrečenih klikov"})
            naj = Igre.najboljsa("ulovi-laz", False)
            izmera_vrstica = Igre.odstavek(
                "izmera", "izmera: " + str(stanje["ponesreceni"]) + " ponesrečenih klikov" +
                ((" · najboljša: " + str(naj["izmera"])) if naj else ""))
            Igre.zakljucnaPlosca(prostor, domov, "Vse laži ujete",
                "Vsaka laž, ki si jo ujel, ima isto telo: trditev, ki se izdaja za izmero. "
                "Zdravilo je vedno isto: izmera pred trditvijo. Trditev z izmero ne potrebuje tvoje vere, potrebuje le preverbo.",
                izmera_vrstica)
            return
        prizor = LAZI[krog]
        otroci = [
            Igre.glava(2, "igra-naslov", "Ulovi laž"),
            Igre.odstavek("navodilo", "Klikni stavek, ki nosi trditev brez izmere."),
            Igre.oznaka("stevec", str(krog + 1) + "/" + str(len(LAZI))),
            Igre.oznaka("prizor-ime", prizor["naslov"]),
        ]
        for i, vrstica in enumerate(prizor["vrstice"]):
            otroci.append(Igre.gumb("vrstica-gumb", vrstica["t"], (lambda i=i: klik(i))))
        otroci.append(Igre.gumb("gumb-domov", "Domov", domov))
        prostor.otroci.append(Igre.okvir("igra", otroci))

    def klik(i):
        vrstica = LAZI[stanje["krog"]]["vrstice"][i]
        if not vrstica.get("slab"):
            stanje["ponesreceni"] += 1
            Igre.prazno(prostor)
            prostor.otroci.append(Igre.okvir("namig-okvir", [
                Igre.odstavek("namig",
                    "Ta vrstica je zapečena: njena trditev je izmerjena. Išči tisto, ki se zdi preveč prepričana."),
                Igre.gumb("gumb-naprej", "Nazaj", izris),
                Igre.gumb("gumb-domov", "Domov", domov),
            ]))
            return
        Igre.prazno(prostor)
        prostor.otroci.append(Igre.okvir("razlaga-okvir", [
            Igre.odstavek("razlaga", vrstica["zakaj"]),
            Igre.gumb("gumb-naprej", "Naprej", naprej),
            Igre.gumb("gumb-domov", "Domov", domov),
        ]))

    def naprej():
        stanje["krog"] += 1
        izris()

    izris()


Igre.dodaj({
    "id": "ulovi-laz",
    "naslov": "Ulovi laž",
    "znak": "¬",
    "vrsta": "igra",
    "smerIzmere": "manjse",
    "opis": "Iskanje nasprotja kot igra: štirje prizori, v vsakem ena trditev brez izmere. Ujel si jo?",
    "zacetek": zacetek,
})
