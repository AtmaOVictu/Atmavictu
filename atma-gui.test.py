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


class TestNotarskoPravilo(unittest.TestCase):
    """I1/I3: UI ne piše projektnih shramov direktno; izvedena python koda je AST-omejena; nastavitve imajo pogodbo."""

    def test_ast_gate_dovoli_in_zavrne(self):
        ok, _ = m.ast_gate("print(6*7)")
        self.assertTrue(ok)
        ok, _ = m.ast_gate("x = [i*i for i in range(10)]\nprint(sum(x))")
        self.assertTrue(ok)
        for koda in [
            "import os",
            "from os import path",
            "open('book.workbench.json','w').write('{}')",
            "eval('1+1')",
            "exec('pass')",
            "__import__('os')",
            "x.__class__",
            "breakpoint()",
            "input()",
            "print('",  # sintaksna napaka
        ]:
            ok, razlog = m.ast_gate(koda)
            self.assertFalse(ok, koda)
            self.assertTrue(razlog)

    def test_validiraj_nastavitve(self):
        n = m.validiraj_nastavitve({"tema": "svetla", "pisava": 12, "globinaDrevesa": 8, "samodejnoPreveri": False, "projekt": None})
        self.assertEqual(n["tema"], "svetla")
        self.assertFalse(n["samodejnoPreveri"])
        with self.assertRaises(ValueError):
            m.validiraj_nastavitve({"tema": "neznana"})
        with self.assertRaises(ValueError):
            m.validiraj_nastavitve({"tema": "temna", "pisava": 99})
        with self.assertRaises(ValueError):
            m.validiraj_nastavitve({"tema": "temna", "globinaDrevesa": 99})
        with self.assertRaises(ValueError):
            m.validiraj_nastavitve("ni objekt")

    def test_ui_ne_pise_projektnih_shramb_direktno(self):
        # I1, preverljivo z grep: edine pisne poti v atma-gui.py so NASTAVITVE_POT in err.log
        with open(os.path.join(m.APP_DIR, "atma-gui.py"), encoding="utf-8") as f:
            src = f.read()
        for line in src.splitlines():
            if "open(" in line and ('"w"' in line or "'w'" in line):
                self.assertTrue("NASTAVITVE_POT" in line or "err.log" in line, line)
        for shram in (m.MANIFEST, m.REGISTER, "igra.jsonl"):
            self.assertNotIn(f'open({shram}', src)


class TestKronikaInFormula(unittest.TestCase):
    def test_kronika_vrstice_zdruzi_register_in_igro(self):
        tmp = tempfile.mkdtemp(prefix="kronika-test-")
        try:
            with open(os.path.join(tmp, "REGISTER-PREVERJANJ.jsonl"), "w", encoding="utf-8") as f:
                f.write(json.dumps({"method": "capture", "occurredAt": "2026-01-01T00:00:00Z", "hash": "aaa"}) + "\n")
            with open(os.path.join(tmp, "igra.jsonl"), "w", encoding="utf-8") as f:
                f.write(json.dumps({"seq": 1, "pravilo": "met: 4d6 seed=x = [1, 2, 3, 4] suma=10", "occurredAt": "2026-01-02T00:00:00Z", "hash": "bbb", "previousHash": "0" * 64}) + "\n")
            vr = m.kronika_vrstice(tmp)
            self.assertEqual(len(vr), 2)
            self.assertIn("REGISTER", vr[0])
            self.assertIn("capture", vr[0])
            self.assertIn("IGRA", vr[1])
            self.assertIn("met: 4d6", vr[1])
        finally:
            shutil.rmtree(tmp)

    def test_formula_prek_cli_z_spremenljivkami(self):
        tmp = tempfile.mkdtemp(prefix="formula-test-")
        try:
            os.makedirs(os.path.join(tmp, "canon"))
            with open(os.path.join(tmp, "canon", "x.md"), "w", encoding="utf-8") as f:
                f.write("# Energija\n\n```math\nE = m c^2\n```\n")
            r = m.cli_json("formula", tmp, "canon/x.md", "m=2", "c=3")
            self.assertEqual(r["rezultat"], 18)
            self.assertEqual(r["formula"], "E = m c^2")
            r2 = m.cli_json("formula", tmp, "canon/x.md")
            self.assertIsNone(r2["rezultat"])
            self.assertIn("neznana spremenljivka", r2["napaka"])
        finally:
            shutil.rmtree(tmp)


class TestSlovar(unittest.TestCase):
    def test_slovar_prek_cli(self):
        tmp = tempfile.mkdtemp(prefix="slovar-gui-test-")
        try:
            os.makedirs(os.path.join(tmp, "canon"))
            with open(os.path.join(tmp, "canon", "energija.md"), "w", encoding="utf-8") as f:
                f.write("# Energija\n\nEnergija je sposobnost opravljanja dela. Delo prenaša energijo.\n")
            r = m.cli_json("slovar", tmp, "energija")
            self.assertEqual(r["beseda"], "energija")
            self.assertGreaterEqual(r["steviloZadetrov"], 1)
            self.assertFalse(r["shranjeno"])
            ok, out = m.cli_raw("slovar-shrani", tmp, "energija", "opis test")
            self.assertTrue(ok, out)
            self.assertTrue(os.path.exists(os.path.join(tmp, "slovar", "energija.md")))
            s = m.cli_json("slovar-seznam", tmp)
            self.assertEqual(s["datoteke"], ["energija.md"])
        finally:
            shutil.rmtree(tmp)


if __name__ == "__main__":
    unittest.main(verbosity=2)
