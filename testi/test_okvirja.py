"""Preizkusi okvirja : maketa, brez zaslona ∧ brez PySide6 ⊙ faza 1 korak ( 4 ).

Maketa : razred, ki zapiše dogodke namesto, da bi risal ; izmera enaka izhodu
vmesnika, zaslon ×0. Peskovnik ⟨ne⟩ pozna PySide6 ( izmera : ModuleNotFoundError )
⇒ ti preizkusi ⟨ne⟩ uvažajo okvir/okno.py ; okvir se pečata po zagonu pri ⟡ ⊙ kritika ( c ).

Zagon ( iz korena repa ) :  python3 -m unittest discover -s testi -v
"""

import os
import unittest

from logika.korpus import Korpus, REGISTER_OKEN
from okvir.vmesnik import UKAZI, NeznanUkaz, Vmesnik

KOREN = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# Preslikava ukaz ⟡ VERBATIM ⭢ plosča ( zakaj po paru ⊙ tehtnica ).
UKAZ_PLOSCA = {
    "odpri_igro": "igre",
    "odpri_simulator": "simulator",
    "domov": "domov",
}


class MaketaOkno:
    """Maketa okna : zapisuje dogodke, ⟨ne⟩ riše."""

    def __init__(self, vmesnik):
        self._vmesnik = vmesnik
        self.zapis = []

    def ukaz(self, ukaz):
        dogodek = self._vmesnik.izvedi(ukaz)
        self.zapis.append((dogodek.vrsta, dogodek.ime, dogodek.naslov))
        return dogodek


class TestVmesnika(unittest.TestCase):
    """Preizkusi vmesnika z maketo, brez zaslona."""

    def setUp(self):
        self.maketa = MaketaOkno(Vmesnik(Korpus()))

    def test_ukazi_poimensko(self):
        """UKAZI so poimenovani po besedah ⟡ VERBATIM, poimensko ×3."""
        self.assertEqual(UKAZI, ("odpri_igro", "odpri_simulator", "domov"))
        self.assertEqual(len(UKAZI), len(set(UKAZI)), "ukaz brez dvojnika")

    def test_vsak_ukaz_odpre_plosco(self):
        """Vsak ukaz ⭢ dogodek plosče ∧ ime po paru UKAZ_PLOSCA."""
        for ukaz, plosca in UKAZ_PLOSCA.items():
            dogodek = self.maketa.ukaz(ukaz)
            self.assertEqual(dogodek.vrsta, "plosca")
            self.assertEqual(dogodek.ime, plosca)
            self.assertIn(dogodek.ime, REGISTER_OKEN, "okno brez registracije = skrito okno")

    def test_neznan_ukaz_pade_javno(self):
        """Ukaz zunaj UKAZI pade javno ( NeznanUkaz ), ⟨ne⟩ tiho."""
        with self.assertRaises(NeznanUkaz):
            self.maketa.ukaz("nepojmovano")

    def test_register_oken_ena_vrstica(self):
        """Register oken : vsako okno svojo vrstico, naslovi brez dvojnikov."""
        register = Korpus().register()
        self.assertEqual(set(register), {"domov", "igre", "simulator"})
        naslovi = [v["naslov"] for v in register.values()]
        self.assertEqual(len(naslovi), len(set(naslovi)))
        for v in register.values():
            self.assertIn("opis", v, "vrstica brez opisa = kip")


class TestLocitve(unittest.TestCase):
    """Izmera ločitve : uvoz PySide po logika/ ∧ po vmesniku ×0 ⊙ A-3."""

    def test_logika_ne_ve_za_qt(self):
        """grep PySide po logika/ ×0 ⊢."""
        zgode = []
        for koren, _, datoteke in os.walk(os.path.join(KOREN, "logika")):
            for ime in datoteke:
                if not ime.endswith(".py"):
                    continue  # __pycache__ ∧ ostalo niso telesa
                pot = os.path.join(koren, ime)
                with open(pot, encoding="utf-8") as d:
                    if "PySide" in d.read():
                        zgode.append(pot)
                        print("PADC-LOČITVE : PySide @", pot)
        self.assertEqual(zgode, [])

    def test_vmesnik_ne_ve_za_qt(self):
        """grep PySide po okvir/vmesnik.py ×0 ⊢ ( skupna točka ⟨ne⟩ pozna Qt )."""
        with open(os.path.join(KOREN, "okvir", "vmesnik.py"), encoding="utf-8") as d:
            self.assertNotIn("PySide", d.read())

    def test_okno_zebi_pri_viru(self):
        """okvir/okno.py stoji pri viru ∧ nosi uvoz PySide6 ( roka okna )."""
        pot = os.path.join(KOREN, "okvir", "okno.py")
        self.assertTrue(os.path.isfile(pot))
        with open(pot, encoding="utf-8") as d:
            self.assertIn("from PySide6.QtWidgets import", d.read())


if __name__ == "__main__":
    unittest.main()
