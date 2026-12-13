"""Korpusna logika : pomen plosč, ⟨ne⟩ zaslon.

Faza 1 @canvas simulator-nacrt-faz : korpus ⟨ne⟩ ve za okno, okvir ⟨ne⟩ ve za
korpus, VMESNIK je edina skupna točka. Zaslonske odvisnosti po tej mapi ×0
( izmera : testi/test_okvirja.py ⊢ ) ⊙ ⟨ZLITA-ROKI⟩ je nasprotje.

Register oken : vsako okno svojo vrstico isti dih, okno brez registracije =
skrito okno ⊙ ZETEV-OKEN @σ 9190.
"""

DOMOV = "domov"
IGRE = "igre"
SIMULATOR = "simulator"

# Register oken : ena vrstica na okno ( naslov ∧ opis = pomen okna ).
REGISTER_OKEN = {
    DOMOV: {
        "naslov": "Domov",
        "opis": "Domača plošča : od tod se odpirajo igre ∧ simulator.",
    },
    IGRE: {
        "naslov": "Igre",
        "opis": "Plošča iger ( telesa vstopajo v fazi 2 ).",
    },
    SIMULATOR: {
        "naslov": "Simulator",
        "opis": "Simulator glave : semantike ∅ ⌇ ∇∞ ⌇ π ⌇ »v glavi« vstopajo v fazi 3.",
    },
}


class Korpus:
    """Korpus izpolnjuje ukaze ; pomen nosi, zaslona ⟨ne⟩ vidi."""

    def ukaz(self, ukaz):
        """Vrni podatke plosče za ukaz ; neznan ukaz pade javno."""
        if ukaz == "odpri_igro":
            return self._dogodek(IGRE)
        if ukaz == "odpri_simulator":
            return self._dogodek(SIMULATOR)
        if ukaz == "domov":
            return self._dogodek(DOMOV)
        raise ValueError("neznan ukaz : " + repr(ukaz))

    def register(self):
        """Izmera registra : poimenska pot do vseh oken."""
        return dict(REGISTER_OKEN)

    def _dogodek(self, plosca):
        okno = REGISTER_OKEN[plosca]
        return {
            "plosca": plosca,
            "naslov": okno["naslov"],
            "opis": okno["opis"],
        }
