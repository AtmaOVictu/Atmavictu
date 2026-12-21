"""Korpusna logika : odkriva adicije, pomen nosi, zaslona ne vidi.

Ena roka drži korpus ( ta datoteka ), druga okno ( okno.py ) ; med njima
stori VMESNIK, edina skupna točka ⊙ ⟨DVOJE-ROK⟩ 2432. Korpus nikoli ne
vidi zaslona ( izmera : testi/test_vsega.py ⊢ ).

ADICIJA = dopolnilo, ki ga aplikacija zazna sama : vsak modul v mapi
adicije/, ki izpolni pogodbo ( POLJA ), se naloži ob vsakem zagonu.
Odkrivanje je DETERMINIRANO : sortirano po imenu modula, brez naključja,
dva zagona odkrijeta isti seznam v istem vrstnem redu.
"""

import importlib
import pkgutil

from . import adicije

DOMOV = "domov"

# Pogodba adicije : polja, ki jih vsako dopolnilo mora nositi.
# IME = identiteta ⌇ NASLOV = ime plošče v meniju ⌇ OPIS = ena poved pomena
# ⌇ POSTAVKE = funkcija, ki vrne seznam razlag ⌇ VADNICA = funkcija, ki
# vrne seznam vprašanj z razlago.
POLJA = ("IME", "NASLOV", "OPIS", "POSTAVKE", "VADNICA")


class PadecAdicije(Exception):
    """Modul v adicije/ brez pogodbe : padec javno poimensko, ne tiho."""


class NeznanaAdicija(Exception):
    """Zahteva po adiciji izven registra : padec javno, ne molk."""


def odkrij(paket=None):
    """Odkrij adicije paketa ; vrni sortiran seznam parov ( ime, modul ).

    Sortiranje po imenu modula je dogovor določenosti : enak vhod, enak
    izhod, vsak zagon isti vrstni red. Modul brez pogodbe pade javno
    poimensko ⊙ PadecAdicije.
    """
    paket = paket or adicije
    nalezene = []
    for podatek in sorted(pkgutil.iter_modules(paket.__path__), key=lambda p: p.name):
        modul = importlib.import_module(paket.__name__ + "." + podatek.name)
        preveri_pogodbo(podatek.name, modul)
        nalezene.append((podatek.name, modul))
    return nalezene


def preveri_pogodbo(ime, modul):
    """Preveri pogodbo enega modula ; manjkajoče polje pade javno."""
    for polje in POLJA:
        if not hasattr(modul, polje):
            raise PadecAdicije(
                "adicija brez pogodbe : " + repr(ime) + " manjka " + repr(polje)
            )


class Korpus:
    """Korpus izpolnjuje zahteve ; pomen nosi, zaslona ne vidi."""

    def __init__(self):
        self._adicije = odkrij()

    def register(self):
        """Register adicij : vsaka adicija svojo vrstico ( ime, naslov, opis ).

        Adicija brez registracije = skrita adicija ⊙ ZETEV-OKEN @σ 9190.
        """
        return [
            {"ime": ime, "naslov": modul.NASLOV, "opis": modul.OPIS}
            for ime, modul in self._adicije
        ]

    def stevilo_adicij(self):
        """Izmera : koliko adicij je zagnalo ob tem zagonu."""
        return len(self._adicije)

    def _modul(self, ime):
        for kandidat, modul in self._adicije:
            if kandidat == ime:
                return modul
        raise NeznanaAdicija("neznana adicija : " + repr(ime))

    def postavke(self, ime):
        """Postavke adicije ( razlage po stopnicah ) ; sveža vsak klic."""
        return self._modul(ime).POSTAVKE()

    def vadnica(self, ime):
        """Vadnica adicije ( vprašanja, možnosti, odgovori, razlage )."""
        return self._modul(ime).VADNICA()
