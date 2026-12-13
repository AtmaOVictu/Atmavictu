"""VMESNIK : edina skupna točka med okvirjem ( okno ) in logiko ( korpus ).

Faza 1 @canvas simulator-nacrt-faz : ukaz ⭢ dogodek ; okvir kliče vmesnik,
logika izpolnjuje. Okvir nikoli ⟨ne⟩ tipka v korpus neposredno, korpus nikoli
⟨ne⟩ vidi zaslona ⊙ ⟨DVOJE-ROK⟩ 2432. Ta datoteka ⟨ne⟩ pozna zaslona
( izmera : testi/test_okvirja.py, grep ×0 ⊢ ) ⊙ A-3 ⟨AKSIOM-IZMERE⟩.
"""

from collections import namedtuple

# Ukazi poimenovani po besedah ⟡ VERBATIM ⊙ A-1 ⟨AKSIOM-BESEDE⟩ : odpri_igro ⌇ odpri_simulator ⌇ domov.
UKAZI = ("odpri_igro", "odpri_simulator", "domov")

# Pomen ukazov ( po paru ) : odpri_igro ⭢ igre ( telesa faze 2 ) ⌇
# odpri_simulator ⭢ simulator ( semantike faze 3 ) ⌇ domov ⭢ domov ( prva plosča ).

# Dogodek : edini izdelek, ki zapusti vmesnik ( vrsta ⌇ ime plosče ⌇ naslov ⌇ opis ).
Dogodek = namedtuple("Dogodek", "vrsta ime naslov opis")


class NeznanUkaz(Exception):
    """Ukaz zunaj UKAZI : padec javno klicalcu, ⟨ne⟩ tiho ⊙ ⟨IZHOD-BREZ-SODBE⟩."""


class Vmesnik:
    """Preslikava ukaz ⭢ dogodek : edina skupna točka obeh rok."""

    def __init__(self, logika):
        self._logika = logika

    def izvedi(self, ukaz):
        """Preslikaj ukaz v dogodek ; neznan ukaz pade javno."""
        if ukaz not in UKAZI:
            raise NeznanUkaz("neznan ukaz : " + repr(ukaz))
        odgovor = self._logika.ukaz(ukaz)
        return Dogodek(
            vrsta="plosca",
            ime=odgovor["plosca"],
            naslov=odgovor["naslov"],
            opis=odgovor["opis"],
        )
