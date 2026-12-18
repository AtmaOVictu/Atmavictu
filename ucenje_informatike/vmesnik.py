"""VMESNIK : edina skupna točka med oknom in logiko.

Okno kliče vmesnik, korpus izpolnjuje. Okno nikoli ne tipka v korpus
neposredno, korpus nikoli ne vidi zaslona ⊙ ⟨DVOJE-ROK⟩ 2432. Ta
datoteka ne pozna zaslona ( izmera : testi/test_vsega.py ⊢ ).
"""

from collections import namedtuple

# Ukazi poimenovani po besedah lastnika VERBATIM ⊙ A-1 ⟨AKSIOM-BESEDE⟩ :
# domov ( prva plošča ) ⌇ odpri_adicijo ( odpiranje dopolnila ).
UKAZI = ("domov", "odpri_adicijo")

# Dogodek : edini izdelek, ki zapusti vmesnik.
# vrsta = "domov" ⌇ "adicija" ; ime = ime plošče ; naslov = naslov plošče ;
# podatki = vrstice registra ( domov ) ⌇ postavke in vadnica ( adicija ).
Dogodek = namedtuple("Dogodek", "vrsta ime naslov podatki")


class NeznanUkaz(Exception):
    """Ukaz zunaj UKAZI : padec javno klicalcu, ne tiho."""


class NeznanaAdicija(Exception):
    """Ime adicije izven registra : padec javno, ne molk."""


class Vmesnik:
    """Preslikava ukaz ⭢ dogodek : edina skupna točka obeh rok."""

    def __init__(self, logika):
        self._logika = logika

    def register(self):
        """Register adicij ( okno ga riše na domači plošči )."""
        return self._logika.register()

    def stevilo_adicij(self):
        """Izmera števila zagnanih adicij."""
        return self._logika.stevilo_adicij()

    def izvedi(self, ukaz, ime=None):
        """Preslikaj ukaz v dogodek ; neznan ukaz pade javno."""
        if ukaz not in UKAZI:
            raise NeznanUkaz("neznan ukaz : " + repr(ukaz))
        if ukaz == "domov":
            return Dogodek(
                vrsta="domov",
                ime="domov",
                naslov="Domov",
                podatki=self._logika.register(),
            )
        if ime is None:
            raise NeznanUkaz("odpri_adicijo brez imena adicije")
        naslov = None
        for vrstica in self._logika.register():
            if vrstica["ime"] == ime:
                naslov = vrstica["naslov"]
                break
        if naslov is None:
            raise NeznanaAdicija("neznana adicija : " + repr(ime))
        podatki = {
            "postavke": self._logika.postavke(ime),
            "vadnica": self._logika.vadnica(ime),
        }
        return Dogodek(vrsta="adicija", ime=ime, naslov=naslov, podatki=podatki)
