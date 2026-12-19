#!/usr/bin/env python3
"""Headless testi za atma-gui.py (brez Tk zaslona). Zagon: python3 atma-gui.test.py
CI: teče v workflow tests.yml (korak po npm test)."""
import importlib.util
import json
import os
import shutil
import tempfile
import unittest

SPEC = importlib.util.spec_from_file_location(
    "atma_gui", os.path.join(os.path.dirname(os.path.abspath(__file__)), "atma-gui.py")
)
m = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(m)


class TestPomozneFunkcije(unittest.TestCase):
    def test_parse_igra_stanje(self):
        out = "IGRA CELICE: trditev, pogoj\nIGRA VERIGA: PASS (potez: 3)\nZADNJI HASH: abc123\n"
        st = m.parse_igra_stanje(out)
        self.assertEqual(st["celice"], ["trditev", "pogoj"])
        self.assertEqual(st["potez"], 3)
        self.assertEqual(st["zadnjiHash"], "abc123")
        st2 = m.parse_igra_stanje("IGRA VERIGA: FAIL (potez: 0)\nZADNJI HASH: ni potez\n")
        self.assertIsNone(st2["zadnjiHash"])
        self.assertEqual(st2["potez"], 0)

    def test_uroki_in_resursi_iz_potez(self):
        poteze = [
            {"pravilo": "urok: ozdravi | energija +2"},
            {"pravilo": "klic uroka: ozdravi"},
            {"pravilo": "klic uroka: ozdravi"},
            {"pravilo": "urok: ogenj | moc -1"},
            {"pravilo": "klic uroka: ogenj"},
            {"pravilo": "nekaj drugega"},
        ]
        self.assertEqual(m.uroki_iz_potez(poteze), {"ozdravi": "energija +2", "ogenj": "moc -1"})
        self.assertEqual(m.resursi_iz_potez(poteze), {"energija": 4, "moc": -1})
        self.assertEqual(m.uroki_iz_potez([]), {})
        self.assertEqual(m.resursi_iz_potez([]), {})

    def test_osnova_celice_prebere_json_blok(self):
        celice = m.osnova_celice(m.APP_DIR)
        self.assertIn("pogoj", celice)
        self.assertIn("posledica", celice)

    def test_nastavitve_shrani_nalozi_temp(self):
        tmp = tempfile.mkdtemp(prefix="nastavitve-test-")
        try:
            stara = m.NASTAVITVE_POT
            m.NASTAVITVE_POT = os.path.join(tmp, "atma-nastavitve.json")
            try:
                n = m.nalozi_nastavitve()
                self.assertEqual(n["tema"], "temna")
                n["tema"] = "svetla"
                n["pisava"] = 13
                m.shrani_nastavitve(n)
                n2 = m.nalozi_nastavitve()
                self.assertEqual(n2["tema"], "svetla")
                self.assertEqual(n2["pisava"], 13)
            finally:
                m.NASTAVITVE_POT = stara
        finally:
            shutil.rmtree(tmp)

    def test_igra_poteze_seznam_prazno(self):
        tmp = tempfile.mkdtemp(prefix="igra-prazno-")
        try:
            self.assertEqual(m.igra_poteze_seznam(tmp), [])
        finally:
            shutil.rmtree(tmp)

    def test_cli_json_beri_in_drevo(self):
        # CLI ukazi (besede/celice/drevo/beri) morajo vrniti parsiran JSON na pravem repo
        d = m.cli_json("beri", m.APP_DIR, "canon/DOKAZ.md")
        self.assertIn("vsebina", d)
        self.assertFalse(d["binarna"])
        try:
            m.cli_json("beri", m.APP_DIR, "../ven.txt")
            self.fail("izhod iz projekta mora biti zavrnjen")
        except RuntimeError:
            pass
        drevo = m.cli_json("drevo", m.APP_DIR, "2")
        self.assertIn("drevo", drevo)
        self.assertGreater(drevo["steviloVozlisc"], 0)


if __name__ == "__main__":
    unittest.main(verbosity=2)
