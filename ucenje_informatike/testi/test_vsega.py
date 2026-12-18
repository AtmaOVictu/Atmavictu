"""Preizkusi aplikacije : maketa, brez zaslona, brez PySide6 ⊙ vzorec faze 1.

Tri izmere, ki jih zahteva beseda lastnika : ( 1 ) odkrivanje adicij je
določeno ( dva zagona, isti vrstni red ), ( 2 ) aplikacija zmore zaganjati
adicije, ki danes še niso rojene ( preizkus rodi novo adicijo v mapi
nastajanja in jo odkrije odkrivalnik ), ( 3 ) vsebina stopnic in vadnica
sta popolni in določeni.

Zagon ( iz korena repa ) :  py -m unittest discover -s ucenje_informatike/testi -t . -v
"""

import os
import sys
import tempfile
import textwrap
import types
import unittest

KOREN = os.path.dirname(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
)
if KOREN not in sys.path:
    sys.path.insert(0, KOREN)

from ucenje_informatike.adicije import stopnice
from ucenje_informatike.korpus import (
    Korpus,
    PadecAdicije,
    odkrij,
    preveri_pogodbo,
    POLJA,
)
from ucenje_informatike.vmesnik import NeznanUkaz, UKAZI, Vmesnik


class TestOdkrivanja(unittest.TestCase):
    """Izmera določenosti : odkrivanje adicij je sortirano in ponovljivo."""

    def test_dve_odkritji_sta_enaki(self):
        """Dve odkritji sta enaki : isti imeni v istem vrstnem redu."""
        prva = [ime for ime, _ in odkrij()]
        druga = [ime for ime, _ in odkrij()]
        self.assertEqual(prva, druga)
        self.assertEqual(prva, sorted(prva))

    def test_vsaka_adicija_izpolni_pogodbo(self):
        """Vsak odkrit modul nosi vsa POLJA."""
        for ime, modul in odkrij():
            for polje in POLJA:
                self.assertTrue(
                    hasattr(modul, polje),
                    ime + " brez polja " + repr(polje),
                )

    def test_register_ena_vrstica_na_adicijo(self):
        """Register : naslovi brez dvojnikov, opis vsake vrstice poln."""
        register = Korpus().register()
        naslovi = [vrstica["naslov"] for vrstica in register]
        self.assertEqual(len(naslovi), len(set(naslovi)))
        for vrstica in register:
            self.assertTrue(vrstica["opis"].strip())
            self.assertTrue(vrstica["naslov"].strip())

    def test_modul_brez_pogodbe_pade_javno(self):
        """Modul brez OPIS pade javno poimensko ( PadecAdicije ), ne tiho."""
        laz = types.ModuleType("laz")
        laz.IME = "laz"
        laz.NASLOV = "Laž"
        with self.assertRaises(PadecAdicije):
            preveri_pogodbo("laz", laz)


class TestNovaAdicija(unittest.TestCase):
    """Dokaz, da aplikacija zmore zaganjati še nerojene adicije.

    Preizkus sam napiše novo adicijo v mapo nastajanja, odkrivalnik jo
    odkrije in izpolni njene postavke ter vadnico.
    """

    def test_nova_adicija_se_zazna(self):
        with tempfile.TemporaryDirectory() as mapa:
            with open(
                os.path.join(mapa, "maticnik.py"), "w", encoding="utf-8"
            ) as datoteka:
                datoteka.write(
                    textwrap.dedent(
                        '''
                        IME = "maticnik"
                        NASLOV = "Matičnik"
                        OPIS = "Preizkusna adicija, rojena v preizkusu."

                        def POSTAVKE():
                            return [{
                                "stevilka": 1,
                                "naslov": "Vrtenje",
                                "razlaga": "Matičnik se vrti.",
                                "formula": "en obrat = 2 π",
                            }]

                        def VADNICA():
                            return [{
                                "stopnica": 1,
                                "vprasanje": "Koliko obratov ima en krog?",
                                "moznosti": ["enega", "dva"],
                                "odgovor": 0,
                                "razlaga": "En krog, en obrat.",
                            }]
                        '''
                    )
                )
            paket = types.ModuleType("adicije_preizkus")
            paket.__path__ = [mapa]
            sys.modules["adicije_preizkus"] = paket
            self.addCleanup(sys.modules.pop, "adicije_preizkus", None)
            self.addCleanup(sys.modules.pop, "adicije_preizkus.maticnik", None)
            nalezene = odkrij(paket)
            self.assertEqual([ime for ime, _ in nalezene], ["maticnik"])
            _, modul = nalezene[0]
            self.assertEqual(modul.NASLOV, "Matičnik")
            self.assertEqual(len(modul.POSTAVKE()), 1)
            self.assertEqual(len(modul.VADNICA()), 1)


class TestVsebine(unittest.TestCase):
    """Izmera vsebine : deset stopnic, vadnica jih pokrije vse."""

    def setUp(self):
        self.korpus = Korpus()
        self.postavke = self.korpus.postavke("stopnice")
        self.vadnica = self.korpus.vadnica("stopnice")

    def test_stopnic_je_deset_po_vrsti(self):
        """Postavk je deset, številke 1 do 10 v fiksnem vrstnem redu."""
        self.assertEqual(
            [postavka["stevilka"] for postavka in self.postavke],
            list(range(1, 11)),
        )

    def test_postavke_imajo_pomen(self):
        """Vsaka postavka nosi naslov in razlago; formula, če je, ni prazna."""
        for postavka in self.postavke:
            self.assertTrue(postavka["naslov"].strip())
            self.assertTrue(postavka["razlaga"].strip())
            if "formula" in postavka:
                self.assertTrue(postavka["formula"].strip())

    def test_vadnica_pokrije_vseh_deset_stopnic(self):
        """Pokritost : vsaka stopnica 1 do 10 ima vsaj eno vprašanje."""
        pokrite = {vprasanje["stopnica"] for vprasanje in self.vadnica}
        self.assertEqual(pokrite, set(range(1, 11)))

    def test_vprasanja_veljavna(self):
        """Vsako vprašanje : dve ali več možnosti, odgovor znotraj, razlaga."""
        for vprasanje in self.vadnica:
            self.assertTrue(vprasanje["vprasanje"].strip())
            self.assertGreaterEqual(len(vprasanje["moznosti"]), 2)
            self.assertIn(vprasanje["odgovor"], range(len(vprasanje["moznosti"])))
            self.assertTrue(vprasanje["razlaga"].strip())

    def test_vsebina_dolocena(self):
        """Dva klica ista : postavke in vadnica sta enaki ( sveža gradnja )."""
        self.assertEqual(self.postavke, self.korpus.postavke("stopnice"))
        self.assertEqual(self.vadnica, self.korpus.vadnica("stopnice"))

    def test_ocenjevalni_kviz_ostaja_v_klepetu(self):
        """Ključ kviza živi v klepetu : prepoznavne besede kviza ×0 tukaj."""
        zavesce = (
            "5 bitov",
            "beseda NE",
            "revolucija",
            "neskončna zanka",
            "prevede DNS",
            "dve nalogi",
        )
        besedilo = " ".join(
            vprasanje["vprasanje"] + " " + " ".join(vprasanje["moznosti"])
            for vprasanje in self.vadnica
        )
        for zavesca in zavesce:
            self.assertNotIn(zavesca, besedilo)


class TestVmesnika(unittest.TestCase):
    """Preizkusi vmesnika z maketo ( brez zaslona ) ⊙ vzorec faze 1."""

    def setUp(self):
        self.vmesnik = Vmesnik(Korpus())

    def test_ukazi_poimensko(self):
        """UKAZI poimenovani po besedah lastnika, brez dvojnikov."""
        self.assertEqual(UKAZI, ("domov", "odpri_adicijo"))
        self.assertEqual(len(UKAZI), len(set(UKAZI)))

    def test_domov(self):
        dogodek = self.vmesnik.izvedi("domov")
        self.assertEqual(dogodek.vrsta, "domov")
        self.assertEqual(dogodek.podatki, self.vmesnik.register())

    def test_odpri_adicijo(self):
        dogodek = self.vmesnik.izvedi("odpri_adicijo", ime="stopnice")
        self.assertEqual(dogodek.vrsta, "adicija")
        self.assertEqual(dogodek.ime, "stopnice")
        self.assertEqual(dogodek.naslov, stopnice.NASLOV)
        self.assertEqual(len(dogodek.podatki["postavke"]), 10)
        self.assertTrue(dogodek.podatki["vadnica"])

    def test_neznan_ukaz_pade_javno(self):
        with self.assertRaises(NeznanUkaz):
            self.vmesnik.izvedi("nepojmovano")

    def test_neznana_adicija_pade_javno(self):
        from ucenje_informatike.vmesnik import NeznanaAdicija

        with self.assertRaises(NeznanaAdicija):
            self.vmesnik.izvedi("odpri_adicijo", ime="duhovi")


class TestLocitve(unittest.TestCase):
    """Izmera ločitve : uvoz PySide po korpusu, vmesniku in adicijah ×0."""

    def test_logika_ne_ve_za_qt(self):
        zgode = []
        domene = (
            os.path.join(KOREN, "ucenje_informatike", "korpus.py"),
            os.path.join(KOREN, "ucenje_informatike", "vmesnik.py"),
            os.path.join(KOREN, "ucenje_informatike", "preverba.py"),
        )
        for koren, _, datoteke in os.walk(
            os.path.join(KOREN, "ucenje_informatike", "adicije")
        ):
            for ime in datoteke:
                if ime.endswith(".py"):
                    domene += (os.path.join(koren, ime),)
        for pot in domene:
            with open(pot, encoding="utf-8") as datoteka:
                if "PySide" in datoteka.read():
                    zgode.append(pot)
        self.assertEqual(zgode, [])
