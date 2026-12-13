# Iskanje nasprotja · 3/3 : nasprotje kot dokaz
# Obrni poševne bite in rodi pričo, ki je ni na nobenem seznamu.
# Prepis iz igre/diagonala.js ( izguba 0 ⊙ T-1 π ).

from knjiznica import Igre

SEZNAMI = [
    ["0011", "1110", "0101", "1010"],
    ["0000", "0110", "1001", "1111"],
    ["1100", "1010", "0011", "0101"],
]
KAMEN = ("Noben seznam ne zajame vseh nizov. Priča se rodi tako, da vsaki vrstici na njenem mestu "
         "postaviš nasprotje. "
         "Izmera: vseh 65.536 seznamov po štiri bite preverjenih, brez ene same kršitve. "
         "Iskanje nasprotja ni napaka iskanja: je njegov mehanizem. (Diagonalni dokaz, 1891.)")


def prica(seznam, obrnjeni):
    """Priča : na mestu i vzame bit vrstice i in ga obrne ( diagonala )."""
    izpis = ""
    for i in range(len(seznam)):
        bit = seznam[i][i]
        if i in obrnjeni:
            bit = "1" if bit == "0" else "0"
        izpis += bit
    return izpis


def zacetek(prostor, domov):
    stanje = {"krog": 0, "obrnjeni": [], "preverjeno": False}

    def izris():
        Igre.prazno(prostor)
        krog = stanje["krog"]
        if krog >= len(SEZNAMI):
            Igre.zakljucnaPlosca(prostor, domov, "Kamen: nasprotje kot dokaz", KAMEN)
            return
        s = SEZNAMI[krog]
        glavni = [
            Igre.glava(2, "igra-naslov", "Diagonala"),
            Igre.odstavek("navodilo",
                          "Obrni vse štiri poševne bite: vrstica 1 na mestu 1, vrstica 2 na mestu 2 in tako naprej. Rodi se priča, ki je ni na seznamu."),
            Igre.oznaka("stevec", str(krog + 1) + "/" + str(len(SEZNAMI))),
            Igre.oznaka("prizor-ime", "Seznam " + str(krog + 1)),
            Igre.odstavek("seznam-vrstice", "  ".join(s)),
        ]
        gumbi = [Igre.gumb("bit-gumb", "Obrni vrstico " + str(i + 1), (lambda i=i: obrni(i)))
                 for i in range(4)]
        glavni += gumbi
        p = prica(s, stanje["obrnjeni"])
        glavni.append(Igre.odstavek("prica-vrstica", "priča: " + p))
        polna = len(stanje["obrnjeni"]) == 4
        if not polna:
            manjkajo = [i for i in range(4) if i not in stanje["obrnjeni"]]
            glavni.append(Igre.odstavek("stanje",
                "Obrni še: " + ", ".join("vrstica " + str(i + 1) for i in manjkajo)))
        elif not stanje["preverjeno"]:
            glavni.append(Igre.odstavek("stanje", "Poševna črta je polna, preveri pričo."))
        else:
            glavni.append(Igre.odstavek("stanje",
                "Priča se razlikuje od vsake vrstice na njenem mestu. Izmera drži."))
            dokazi = []
            for d in range(len(s)):
                dokazi.append(Igre.postavka("dokaz",
                    "vrstica " + str(d + 1) + " (" + s[d] + "): na mestu " + str(d + 1) +
                    " ima " + s[d][d] + ", priča pa " + p[d] + ", nasprotje drži."))
            glavni.append(Igre.seznam("dokazi", dokazi))
        if not stanje["preverjeno"]:
            glavni.append(Igre.gumb("gumb-preveri", "Preveri", preveri))
        else:
            glavni.append(Igre.gumb("gumb-naprej", "Naslednji seznam", naslednji))
        prostor.otroci.append(Igre.okvir("igra", glavni + [Igre.gumb("gumb-domov", "Domov", domov)]))

    def obrni(i):
        obrnjeni = stanje["obrnjeni"]
        stanje["obrnjeni"] = [x for x in obrnjeni if x != i] if i in obrnjeni else obrnjeni + [i]
        stanje["preverjeno"] = False
        izris()

    def preveri():
        stanje["preverjeno"] = True
        izris()

    def naslednji():
        stanje["krog"] += 1
        stanje["obrnjeni"] = []
        stanje["preverjeno"] = False
        izris()

    izris()


Igre.dodaj({
    "id": "diagonala",
    "naslov": "Diagonala",
    "znak": "⊢",
    "vrsta": "igra",
    "opis": "Nasprotje kot dokaz: obrni poševne bite in rodi pričo, ki je ni na nobenem seznamu.",
    "zacetek": zacetek,
})
