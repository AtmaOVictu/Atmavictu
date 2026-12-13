# SIMULACIJA: Roj — nasprotja v gibanju.
# Svetli delci iščejo temne, temni svetle: nasprotje ni ovira gibanja,
# je njegov vzgon. Vsak stik je srečanje; roj se meri v srečanjih.
# Prepis iz igre/roj.js ( izguba 0 ⊙ T-1 π ; logika korakov ista ).

import random

from knjiznica import Igre

SIRINA = 320
VISINA = 320
ST_PAROV = 10
PREMIK = 1.3
# terminal : platno je ASCII mreža, svet je torej pomanjšan ( 1 znak = 10 točk )
MREZA_SIRINA = 32
MREZA_VISINA = 32


def nov_del(svetel, rnd):
    return {
        "x": 20 + rnd.random() * (SIRINA - 40),
        "y": 20 + rnd.random() * (VISINA - 40),
        "px": 0.0, "py": 0.0,
        "svetel": svetel,
    }


def nov_roj(seed=None):
    rnd = random.Random(seed)
    dela = []
    for _ in range(ST_PAROV):
        dela.append(nov_del(True, rnd))
        dela.append(nov_del(False, rnd))
    return {"dela": dela, "srecanj": 0, "rnd": rnd}


def nasprotni(delc, dela):
    najblizji = None
    naj_d2 = float("inf")
    for o in dela:
        if o["svetel"] == delc["svetel"]:
            continue
        dx = o["x"] - delc["x"]
        dy = o["y"] - delc["y"]
        d2 = dx * dx + dy * dy
        if d2 < naj_d2:
            naj_d2 = d2
            najblizji = o
    return najblizji


def korak(roj):
    dela = roj["dela"]
    rnd = roj["rnd"]
    for delc in dela:
        cilj = nasprotni(delc, dela)
        if cilj:
            dx = cilj["x"] - delc["x"]
            dy = cilj["y"] - delc["y"]
            d = (dx * dx + dy * dy) ** 0.5 or 1
            delc["x"] += (dx / d) * PREMIK + delc["px"]
            delc["y"] += (dy / d) * PREMIK + delc["py"]
        delc["px"] *= 0.92
        delc["py"] *= 0.92
        if delc["x"] < 0:
            delc["x"] += SIRINA
        if delc["x"] > SIRINA:
            delc["x"] -= SIRINA
        if delc["y"] < 0:
            delc["y"] += VISINA
        if delc["y"] > VISINA:
            delc["y"] -= VISINA
    # srečanja: svetel in temen na manj kot 8 točk
    for s in dela:
        if not s["svetel"]:
            continue
        for t in dela:
            if t["svetel"]:
                continue
            dx2 = s["x"] - t["x"]
            dy2 = s["y"] - t["y"]
            if dx2 * dx2 + dy2 * dy2 < 64:
                roj["srecanj"] += 1
                s["px"] = (rnd.random() - 0.5) * 6
                s["py"] = (rnd.random() - 0.5) * 6
                t["px"] = (rnd.random() - 0.5) * 6
                t["py"] = (rnd.random() - 0.5) * 6


def risi(platno_obj, roj):
    platno_obj.izprazni()
    for delc in roj["dela"]:
        x = int(delc["x"] * MREZA_SIRINA / SIRINA)
        y = int(delc["y"] * MREZA_VISINA / VISINA)
        platno_obj.postavi(x, y, "●" if delc["svetel"] else "○")


def zacetek(prostor, domov):
    stanje = {"roj": nov_roj(), "hitrost": 60, "zagnano": False}
    platno_obj = Igre.platno(MREZA_SIRINA, MREZA_VISINA)
    ura_obj = {"ura": None}

    def pavza():
        if ura_obj["ura"]:
            ura_obj["ura"].ustavi()
        stanje["zagnano"] = False
        izris()

    def zagon():
        if not ura_obj["ura"]:
            ura_obj["ura"] = Igre.ura(lambda: korak(stanje["roj"]), stanje["hitrost"])
        ura_obj["ura"].zagon()
        stanje["zagnano"] = True
        izris()

    def zakljuci():
        pavza()
        srecanj = stanje["roj"]["srecanj"]
        Igre.zabelezi("roj", {"izmera": srecanj, "tekst": str(srecanj) + " srečanj"})
        naj = Igre.najboljsa("roj", True)
        izmera_vrstica = Igre.odstavek(
            "izmera", "izmera: " + str(srecanj) + " srečanj" +
            ((" · najboljša: " + str(naj["izmera"]) + " srečanj") if naj else ""))
        Igre.zakljucnaPlosca(prostor, domov, "Izmera roja",
            "Vsako srečanje je dokaz: nasprotje ni ovira gibanja, je njegov vzgon. "
            "Roj, ki bi bežal pred svojimi nasprotji, bi stal na mestu.", izmera_vrstica)

    def nastavi_hitrost(v):
        if 10 <= v <= 200:
            stanje["hitrost"] = v
            if stanje["zagnano"]:
                pavza()
                zagon()
                return
        izris()

    def izris():
        Igre.prazno(prostor)
        risi(platno_obj, stanje["roj"])
        stanje_srecanj = stanje["roj"]["srecanj"]
        otroci = [
            Igre.glava(2, "igra-naslov", "Roj"),
            Igre.odstavek("navodilo",
                "Nasprotja v gibanju: vsak svetli delec išče temnega, vsak temni svetlega. Vsak stik je srečanje."),
            Igre.oznaka("stevec", "srečanj: " + str(stanje_srecanj)),
            Igre.odstavek("platno-ascii", platno_obj.risi()),
            Igre.gumb("gumb-naprej", "Zagon ( paket korakov )", zagon),
            Igre.gumb("gumb-preveri", "Izmeri in zaključi", zakljuci),
        ]
        drsnik = Igre.uporabi("drsnik", "hitrost", stanje["hitrost"], 10, 200, nastavi_hitrost)
        if drsnik:
            otroci.append(drsnik["element"])
        otroci.append(Igre.gumb("gumb-domov", "Domov", lambda: (pavza(), domov())))
        prostor.otroci.append(Igre.okvir("igra", otroci))

    izris()


Igre.dodaj({
    "id": "roj",
    "naslov": "Roj",
    "znak": "∮",
    "vrsta": "simulacija",
    "smerIzmere": "vecje",
    "opis": "Simulacija: nasprotja v gibanju. Svetli iščejo temne in obratno; roj se meri v srečanjih.",
    "zacetek": zacetek,
})
