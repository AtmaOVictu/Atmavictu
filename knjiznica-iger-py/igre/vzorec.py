# VZOREC NOVE IGRE — skopiraj to datoteko, preimenuj ( npr. moja_igra.py ),
# spremeni spodnje vrstice in dodaj eno vrstico v igre/__init__.py :
#   from . import moja_igra
# To je vse. Dom se posodobi sam.
# Prepis iz igre/vzorec.js ( izguba 0 ⊙ T-1 π ).

from knjiznica import Igre

# ZAKON IGRE ⊙ ⟨LAŽ-DEFINIRANA-KOT-LAŽ⟩ @σ 9232 : kalup novih iger nosi zakon,
# da igra, rojena iz vzorca, zakona ne pozabi.
ZAKON_IGRE = ("Vsaka trditev v igri nosi izmero; kar je laž, je definirana kot laž "
              "( izmera ×0 ∧ zakaj ). Igra brez izmere je kip.")


def zacetek(prostor, domov):
    Igre.prazno(prostor)
    prostor.otroci.append(Igre.okvir("igra-glava", [
        Igre.glava(2, "igra-naslov", "Ime moje igre"),
        Igre.odstavek("navodilo", "Kratek ukaz igralcu."),
        Igre.odstavek("zakon", ZAKON_IGRE),
    ]))
    prostor.otroci.append(Igre.okvir("igra-vrhnja", [
        Igre.oznaka("stevec", "1/1"),
        Igre.gumb("gumb-domov", "Domov", domov),
    ]))
    # telo igre : gradi z Igre.okvir, Igre.gumb, Igre.odstavek …
    prostor.otroci.append(Igre.odstavek("pripoved", "Tukaj živi igra."))
    prostor.otroci.append(Igre.gumb("gumb-naprej", "Zaključi", lambda: Igre.zakljucnaPlosca(
        prostor, domov, "Konec", "Lekcija moje igre v enem dihu.")))

    # Za simulacije uporabljaj uro iz knjižnice ( korak, milisekunde ) :
    #   ura = Igre.ura(lambda: ...   # en korak, 100 )
    #   ura.zagon()  # ko igra zapusti igralca : ura.ustavi()
    # Stanje, ki naj preživi med sejami :
    #   Igre.shrani("moja-igra", {"stevec": 1})
    #   nazaj = Igre.preberi("moja-igra")


Igre.dodaj({
    "id": "vzorec",
    "naslov": "Vzorec",
    "znak": "∅",
    "vrsta": "igra",
    "opis": "Prazna igra: skopiraj jo ( BERI.md ) in spremeni v svojo.",
    "zacetek": zacetek,
})
