# ⟨PREIZKUSI KNJIŽNICE IGER⟩ · dokaz z dejanjem ⊙ ⟨ZAKON-DAJ=RECI⟩
# Python 3.12.14 ⊢ ( izmera @σ 9206 ). Pogon : python3 preizkusi.py

import itertools
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import knjiznica
from knjiznica import Igre
from igre import *          # noqa: F401,F403
from komponente import *     # noqa: F401,F403

import unittest


def gumbi(prostor):
    """Vsi živi gumbi v prostoru, po vrstnem redu izrisa."""
    zbrani = []
    for el in prostor.otroci:
        if el.vrsta == "gumb" and not el.onemogocen:
            zbrani.append(el)
        elif el.vrsta in ("okvir", "seznam"):
            zbrani.extend(_gumbi_rec(el))
    return zbrani


def _gumbi_rec(el):
    zbrani = []
    for o in el.otroci:
        if o.vrsta == "gumb" and not o.onemogocen:
            zbrani.append(o)
        elif o.vrsta in ("okvir", "seznam"):
            zbrani.extend(_gumbi_rec(o))
    return zbrani


def klik_po_tekstu(prostor, del_teksta):
    for g in gumbi(prostor):
        if del_teksta in str(g.tekst):
            g.klik()
            return True
    raise AssertionError("gumba z besedilom ni: " + del_teksta)


def tekst_prostora(prostor):
    vrstice = []
    for el in prostor.otroci:
        vrstice.extend(dom_tekst(el))
    return "\n".join(vrstice)


def dom_tekst(el, globina=0):
    zamik = "  " * globina
    out = []
    if el.vrsta == "glava":
        out.append(str(el.tekst))
    elif el.vrsta in ("odstavek", "oznaka"):
        out.append(zamik + str(el.tekst))
    elif el.vrsta == "postavka":
        out.append(zamik + "· " + str(el.tekst))
    elif el.vrsta in ("okvir", "seznam"):
        for o in el.otroci:
            out.extend(dom_tekst(o, globina + (1 if el.vrsta == "seznam" else 0)))
    return out


class TestRegister(unittest.TestCase):
    def test_six_iger_prijavljene(self):
        ids = [i["id"] for i in Igre.vse()]
        self.assertEqual(sorted(ids),
                         ["diagonala", "jama", "roj", "tehtnica", "ulovi-laz", "vzorec"])

    def test_poisci(self):
        self.assertEqual(Igre.poisci("jama")["naslov"], "Jama")
        self.assertIsNone(Igre.poisci("ne-obstaja"))


class TestDiagonala(unittest.TestCase):
    def test_prica_izracun(self):
        from igre import diagonala
        s = diagonala.SEZNAMI[0]
        p = diagonala.prica(s, [0, 1, 2, 3])
        for i in range(4):
            self.assertNotEqual(p[i], s[i][i], "priča mora biti nasprotje na mestu i")

    def test_kamen_65536(self):
        # Izmera iz KAMENA : vsi 65.536 seznamov po štiri bite, brez kršitve.
        from igre import diagonala
        for seznam in itertools.product("01", repeat=16):
            s = ["".join(seznam[i * 4:(i + 1) * 4]) for i in range(4)]
            p = diagonala.prica(s, [0, 1, 2, 3])
            for i in range(4):
                self.assertNotEqual(p[i], s[i][i])

    def test_zacetek_domov(self):
        from igre import diagonala
        prostor = knjiznica.Element("okvir")
        koncano = []
        diagonala.zacetek(prostor, lambda: koncano.append(1))
        klik_po_tekstu(prostor, "Obrni vrstico 1")
        klik_po_tekstu(prostor, "Obrni vrstico 2")
        klik_po_tekstu(prostor, "Obrni vrstico 3")
        klik_po_tekstu(prostor, "Obrni vrstico 4")
        klik_po_tekstu(prostor, "Preveri")
        self.assertIn("nasprotje drži", tekst_prostora(prostor))


class TestJama(unittest.TestCase):
    def test_prizori(self):
        from igre import jama
        self.assertEqual(len(jama.PRIZORI), 5)
        for prizor in jama.PRIZORI:
            self.assertGreaterEqual(len(prizor["odgovori"]), 2)
            for odg in prizor["odgovori"]:
                self.assertIn(odg["svetloba"], (0, 1))

    def test_izmera_plasti(self):
        from igre import jama
        self.assertIn("Ostalo ti je", jama.izmera(0, 5))
        self.assertIn("Ostalo ti je", jama.izmera(1, 5))
        self.assertIn("Del poti", jama.izmera(2, 5))
        self.assertIn("Del poti", jama.izmera(3, 5))
        self.assertIn("Skoraj vsa pot", jama.izmera(4, 5))
        self.assertIn("Skoraj vsa pot", jama.izmera(5, 5))

    def test_pogovor_do_konca(self):
        from igre import jama
        prostor = knjiznica.Element("okvir")
        jama.zacetek(prostor, lambda: None)
        svetloba = 0
        from igre import jama as j
        for prizor in j.PRIZORI:
            klik_po_tekstu(prostor, prizor["odgovori"][-1]["t"])   # svetloba 1
            svetloba += prizor["odgovori"][-1]["svetloba"]
            klik_po_tekstu(prostor, "Naprej")
        self.assertIn("Skoraj vsa pot", tekst_prostora(prostor))
        naj = Igre.najboljsa("jama", True)
        self.assertIsNotNone(naj)
        self.assertEqual(naj["izmera"], svetloba)


class TestTehtnica(unittest.TestCase):
    def test_podatki(self):
        from igre import tehtnica
        self.assertEqual(len(tehtnica.PARI), 6)
        self.assertEqual(sorted(tehtnica.PARI_DESNO), sorted(p["b"] for p in tehtnica.PARI))

    def test_par_nosi_zakaj_razlago(self):
        from igre import tehtnica
        for par in tehtnica.PARI:
            self.assertTrue(par["zakaj"], "par brez zakaja: " + par["a"])   # vsak par nosi zakaj
        prostor = knjiznica.Element("okvir")
        tehtnica.zacetek(prostor, lambda: None)
        par = tehtnica.PARI[0]
        klik_po_tekstu(prostor, "levo: " + par["a"])
        klik_po_tekstu(prostor, "desno: " + par["b"])
        self.assertIn(par["zakaj"], tekst_prostora(prostor))   # najden par pokaže razlago isti klik

    def test_igra_do_konca(self):
        from igre import tehtnica
        prostor = knjiznica.Element("okvir")
        tehtnica.zacetek(prostor, lambda: None)
        for par in tehtnica.PARI:
            klik_po_tekstu(prostor, "levo: " + par["a"])
            klik_po_tekstu(prostor, "desno: " + par["b"])
        self.assertIn("Tehtnica se iztehta", tekst_prostora(prostor))
        naj = Igre.najboljsa("tehtnica", False)
        self.assertIsNotNone(naj)
        self.assertEqual(naj["izmera"], 0)   # brez zmot


class TestUloviLaz(unittest.TestCase):
    def test_struktura(self):
        from igre import ulovi_laz
        self.assertEqual(len(ulovi_laz.LAZI), 4)
        for prizor in ulovi_laz.LAZI:
            slabih = [v for v in prizor["vrstice"] if v.get("slab")]
            self.assertEqual(len(slabih), 1)
            self.assertTrue(slabih[0]["zakaj"])

    def test_definicija_pred_igro(self):
        from igre import ulovi_laz
        prostor = knjiznica.Element("okvir")
        ulovi_laz.zacetek(prostor, lambda: None)
        self.assertIn(ulovi_laz.DEFINICIJA_LAZI[:20], tekst_prostora(prostor))   # izrečena PRED igro, na prvem prizoru

    def test_vsaka_vrstica_nosi_izmero(self):
        from igre import ulovi_laz
        for prizor in ulovi_laz.LAZI:
            for v in prizor["vrstice"]:
                self.assertTrue(v["izmera"], "vrstica brez izmere: " + v["t"])   # vsaka vrstica nosi izmero
                if v.get("slab"):
                    self.assertTrue(v["laz"], "laž brez zastavice laz: " + v["t"])   # laž nosi laz
                    self.assertEqual(v["izmera"], "×0 : izmere ni")   # laž je definirana kot laž
                    self.assertTrue(v["zakaj"])

    def test_igra(self):
        from igre import ulovi_laz
        prostor = knjiznica.Element("okvir")
        ulovi_laz.zacetek(prostor, lambda: None)
        for prizor in ulovi_laz.LAZI:
            slab = next(v for v in prizor["vrstice"] if v.get("slab"))
            klik_po_tekstu(prostor, slab["t"])
            klik_po_tekstu(prostor, "Naprej")
        self.assertIn("Vse laži ujete", tekst_prostora(prostor))
        naj = Igre.najboljsa("ulovi-laz", False)
        self.assertIsNotNone(naj)
        self.assertEqual(naj["izmera"], 0)   # brez ponesrečenih klikov


class TestVzorec(unittest.TestCase):
    def test_zakon_igre(self):
        from igre import vzorec
        self.assertIn("izmero", vzorec.ZAKON_IGRE)   # kalup novih iger nosi zakon
        prostor = knjiznica.Element("okvir")
        vzorec.zacetek(prostor, lambda: None)
        self.assertIn(vzorec.ZAKON_IGRE, tekst_prostora(prostor))   # zakon viden na igri


class TestRoj(unittest.TestCase):
    def test_determinizem_semena(self):
        from igre import roj
        r1 = roj.nov_roj(seed=42)
        r2 = roj.nov_roj(seed=42)
        for _ in range(500):
            roj.korak(r1)
            roj.korak(r2)
        self.assertEqual(r1["srecanj"], r2["srecanj"])

    def test_meje(self):
        from igre import roj
        r = roj.nov_roj(seed=7)
        for _ in range(200):
            roj.korak(r)
        for delc in r["dela"]:
            self.assertGreaterEqual(delc["x"], 0)
            self.assertLessEqual(delc["x"], roj.SIRINA)
            self.assertGreaterEqual(delc["y"], 0)
            self.assertLessEqual(delc["y"], roj.VISINA)

    def test_nasprotni(self):
        from igre import roj
        r = roj.nov_roj(seed=1)
        svetel = next(d for d in r["dela"] if d["svetel"])
        cilj = roj.nasprotni(svetel, r["dela"])
        self.assertFalse(cilj["svetel"])

    def test_srecanja_rastejo(self):
        from igre import roj
        r = roj.nov_roj(seed=3)
        for _ in range(2000):
            roj.korak(r)
        self.assertGreater(r["srecanj"], 0)


class TestJedro(unittest.TestCase):
    def test_shramba(self):
        Igre.shrani("preizkus-kljuc", {"a": 1})
        self.assertEqual(Igre.preberi("preizkus-kljuc"), {"a": 1})

    def test_izmere_najboljsa(self):
        Igre.shrani("izmere-preizkus", None)
        Igre.shrani("izmere-preizkus", [])
        Igre.zabelezi("preizkus", {"izmera": 5, "tekst": "5"})
        Igre.zabelezi("preizkus", {"izmera": 9, "tekst": "9"})
        Igre.zabelezi("preizkus", {"izmera": 2, "tekst": "2"})
        self.assertEqual(len(Igre.izmere("preizkus")), 3)
        self.assertEqual(Igre.najboljsa("preizkus", True)["izmera"], 9)
        self.assertEqual(Igre.najboljsa("preizkus", False)["izmera"], 2)

    def test_platno(self):
        p = Igre.platno(4, 3)
        p.postavi(1, 1, "●")
        risba = p.risi()
        self.assertEqual(risba.split("\n")[1][1], "●")
        self.assertEqual(len(risba.split("\n")), 3)

    def test_komponenta_drsnik(self):
        self.assertIn("drsnik", Igre.komponenteSeznam())
        viden = []
        d = Igre.uporabi("drsnik", "hitrost", 60, 10, 200, lambda v: viden.append(v))
        self.assertEqual(d["vrednost"](), 60)
        self.assertIsNotNone(d["element"])

    def test_drsnik_znotraj_mej(self):
        from komponente import drsnik
        self.assertFalse(drsnik.znotraj_mej(5, 10, 200)[0])    # izven meje : izmera IZVEN ⚠
        self.assertTrue(drsnik.znotraj_mej(10, 10, 200)[0])    # meja sama je znotraj
        self.assertTrue(drsnik.znotraj_mej(60, 10, 200)[0])
        self.assertIn("znotraj ⊢", drsnik.znotraj_mej(60, 10, 200)[1])   # izmera zapisana besedno
        d = Igre.uporabi("drsnik", "hitrost", 60, 10, 200, None)
        self.assertIn("znotraj ⊢", d["izmera"])   # začetna vrednost izmerjena na mejo

    def test_zakljucna_plosca(self):
        prostor = knjiznica.Element("okvir")
        Igre.zakljucnaPlosca(prostor, lambda: None, "Konec", "Lekcija.")
        self.assertIn("Konec", tekst_prostora(prostor))


if __name__ == "__main__":
    unittest.main(verbosity=2)
