#!/usr/bin/env python3
"""GUI smoke test za atma-gui.py: odpre VSA okna na začasnem projektu in preveri, da se ne sesujejo.
Zagon lokalno: python3 atma-gui.gui-test.py   |   v CI prek xvfb: xvfb-run -a python3 atma-gui.gui-test.py"""
import hashlib
import importlib.util
import json
import os
import shutil
import sys
import tempfile
import tkinter as tk
import tkinter.ttk as ttk

SPEC = importlib.util.spec_from_file_location(
    "atma_gui", os.path.join(os.path.dirname(os.path.abspath(__file__)), "atma-gui.py")
)
m = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(m)


def pripravi_projekt() -> str:
    tmp = tempfile.mkdtemp(prefix="gui-test-")
    os.makedirs(os.path.join(tmp, "canon"))
    shutil.copy(os.path.join(m.APP_DIR, "LICENSE-OSNOVA.md"), tmp)
    with open(os.path.join(tmp, "canon", "a.md"), "w", encoding="utf-8") as f:
        f.write("# Energija\n\nEnergija je sposobnost opravljanja dela.\n\n```math\nE = m c^2\n```\n")
    b = open(os.path.join(tmp, "LICENSE-OSNOVA.md"), "rb").read()
    with open(os.path.join(tmp, "LICENSE-MANIFEST"), "w", encoding="utf-8") as f:
        json.dump({"items": [{"path": "LICENSE-OSNOVA.md", "size_bytes": len(b), "sha256": hashlib.sha256(b).hexdigest()}]}, f)
    return tmp


def stevilo_gumbov(gui) -> int:
    n = 0
    def walk(w):
        nonlocal n
        for ch in w.winfo_children():
            if isinstance(ch, ttk.Button):
                n += 1
            walk(ch)
    walk(gui)
    return n


def main() -> int:
    tmp = pripravi_projekt()
    root = tk.Tk()
    root.withdraw()
    gui = m.AtmaGui(tmp)
    gui.withdraw()
    gui.update()
    assert stevilo_gumbov(gui) >= 18, "manjkajo gumbi"
    print("glavno okno: gumbov =", stevilo_gumbov(gui), flush=True)

    odprti = []
    for handler, ime in [
        (gui.on_structure, "StrukturaOkno"),
        (gui.on_vnos, "VnosKodeOkno"),
        (gui.on_mapa, "MapaOkno"),
        (gui.on_povezave, "PovezaveOkno"),
        (gui.on_drevo, "DrevoOkno"),
        (gui.on_oblak, "OblakOkno"),
        (gui.on_igra, "IgraOkno"),
        (gui.on_bojisce, "BojisceOkno"),
        (gui.on_kronika, "KronikaOkno"),
        (gui.on_slovar, "SlovarOkno"),
        (gui.on_simulacija, "SimulacijaOkno"),
        (gui.on_uganke, "UgankeOkno"),
        (gui.on_nastavitve, "NastavitveOkno"),
    ]:
        handler()
        gui.update()
        assert ime in gui._odprta, f"{ime} se ni odprl"
        w = gui._odprta[ime]
        assert type(w).__name__ == ime, f"{ime}: napačen razred {type(w).__name__}"
        odprti.append(w)
        print(f"odprto: {ime}", flush=True)

    # nacinOdpiranja=zavihek: _odpri odpre zavihtek v notebooku namesto Toplevel
    gui.nastavitve["nacinOdpiranja"] = "zavihek"
    tabs_pred = len(gui.notebook.tabs())
    gui._odpri("MapaZavihek", m.MapaOkno)
    gui.update()
    assert len(gui.notebook.tabs()) == tabs_pred + 1, "zavihek se ni dodal"
    assert type(gui._odprta["MapaZavihek"]).__name__ == "MapaOkno"
    gui.nastavitve["nacinOdpiranja"] = "okno"
    print("nacinOdpiranja: okno/zavihek OK", flush=True)

    # igra: ustvari urok in ga pokliči (celoten krog v verigi)
    igra = next(w for w in odprti if type(w).__name__ == "IgraOkno")
    igra.urok_ime_var.set("testni")
    igra.urok_ucinek_var.set("energija +1")
    igra.ustvari_urok()
    gui.update()
    gumbi_urokov = [c for c in igra.uroki_frame.winfo_children() if isinstance(c, ttk.Button)]
    assert len(gumbi_urokov) == 1, "gumb za urok se ni naredil"
    igra.klic_uroka("testni")
    gui.update()
    assert "energija=1" in igra.resursi_lbl.cget("text"), igra.resursi_lbl.cget("text")
    igra.preveri()
    gui.update()
    assert "SPREJETO" in igra.sprejem_lbl.cget("text"), igra.sprejem_lbl.cget("text")
    print("igra: urok+gumb+klic+sprejem OK |", igra.sprejem_lbl.cget("text"), flush=True)

    # drevo: lenobno nalaganje - najprej razširi mapo canon, potem klik na datoteko
    drevo = next(w for w in odprti if type(w).__name__ == "DrevoOkno")
    assert "canon" in drevo.tree.get_children(""), "vrh drevesa mora vsebovati canon"
    drevo.tree.selection_set("canon")
    drevo._on_open()
    gui.update()
    assert "canon/a.md" in drevo.tree.get_children("canon"), "lenobno nalaganje mape canon ni uspelo"
    drevo.tree.selection_set("canon/a.md")
    drevo._on_select()
    gui.update()
    assert "E = m c^2" in drevo.vsebina.get("1.0", "end")
    print("drevo: lenobno nalaganje + branje datoteke OK", flush=True)

    # vnos kode: lokalna izvedba python kode (brez omrežja) mora izpisati rezultat
    vnos = next(w for w in odprti if type(w).__name__ == "VnosKodeOkno")
    vnos.jezik_var.set("python")
    vnos.koda.insert("1.0", "print(6*7)")
    vnos.izvedi()
    gui.update()
    assert "42" in vnos.log_txt.get("1.0", "end"), "izvedi ni izpisal rezultata"
    vnos.jezik_var.set("txt")
    vnos.izvedi()
    gui.update()
    assert "ni izvedeno" in vnos.log_txt.get("1.0", "end")
    # notarsko pravilo: python koda, ki poskuša pisati v projekt, mora biti zavrnjena z AST vrati
    # (opomba: GET /api/manifest prek svc sicer sam ustvari prazen manifest - zato primerjamo vsebino, ne obstoj)
    manifest_pot = os.path.join(tmp, "book.workbench.json")
    pred = open(manifest_pot, "rb").read() if os.path.exists(manifest_pot) else None
    vnos.jezik_var.set("python")
    vnos.koda.delete("1.0", "end")
    vnos.koda.insert("1.0", "open('book.workbench.json','w').write('{}')")
    vnos.izvedi()
    gui.update()
    assert "AST" in vnos.log_txt.get("1.0", "end"), "AST vrata niso zavrnila pisanja"
    po = open(manifest_pot, "rb").read() if os.path.exists(manifest_pot) else None
    assert po == pred, "manifest se je spremenil mimo CLI"
    print("vnos kode: izvedi lokalno (python + txt) + AST vrata OK", flush=True)

    # bojišče: izberi prvi žeton in ga premakni -> poteza mora biti v verigi (PASS)
    bojisce = next(w for w in odprti if type(w).__name__ == "BojisceOkno")
    assert bojisce.pozicije, "bojišče nima žetonov (celic)"
    zeton = next(iter(bojisce.pozicije))
    bojisce.izbran = zeton
    bojisce.premakni(zeton, 3, 4)
    gui.update()
    assert bojisce.pozicije[zeton] == (3, 4), "premik žetona ni bil zabeležen"
    assert "PASS" in bojisce.veriga_lbl.cget("text"), bojisce.veriga_lbl.cget("text")
    bojisce.preveri()
    gui.update()
    assert "SPREJETO" in bojisce.sprejem_lbl.cget("text"), bojisce.sprejem_lbl.cget("text")
    # vhod (tipkovnica): puscica desno premakne izbranega zetona za 1 polje (poteza v verigi)
    class _Ev:
        keysym = "Right"
    poz_pred = dict(bojisce.pozicije)
    zeton2 = bojisce.izbran
    bojisce._tipka(_Ev())
    gui.update()
    assert bojisce.pozicije[zeton2] != poz_pred[zeton2], "tipkovnica ni premaknila zetona"
    # percepcija: vidno polje izbranega zetona (Chebyshev <= 3) vsebuje sosede
    assert isinstance(bojisce.vidno_polje(3), list)
    print("bojišče: premik z miško + tipkovnica + vidno polje + SPREJETO OK", flush=True)

    # kronika: po potezi mora vsebovati vrstico IGRA
    kronika = next(w for w in odprti if type(w).__name__ == "KronikaOkno")
    kronika.osvezi()
    gui.update()
    assert "IGRA" in kronika.txt.get("1.0", "end"), "kronika ne vsebuje poteze iz igra.jsonl"
    # izvoz zgodbe v poglavje (manifest + materializirana datoteka)
    kronika.izvozi_v_poglavje()
    gui.update()
    assert "kronika.md" in kronika.izvoz_lbl.cget("text"), kronika.izvoz_lbl.cget("text")
    assert os.path.exists(os.path.join(tmp, "knjiga", "kronika.md")), "poglavje kronike ni materializirano"
    with open(os.path.join(tmp, "knjiga", "kronika.md"), encoding="utf-8") as f:
        assert "Kronika poti skozi svet" in f.read()
    print("kronika: register + igra berljivo + izvoz v poglavje OK", flush=True)

    # celica: formula se varno evaluira (canon/a.md ima E = m c^2, brez spremenljivk -> jasen opis napake)
    celica = m.CelicaOkno(gui, tmp, "canon/a.md")
    gui.update()
    celica.izracunaj_formulo()
    gui.update()
    assert "formula" in celica.formula_lbl.cget("text"), celica.formula_lbl.cget("text")
    print("celica: izračun formule OK |", celica.formula_lbl.cget("text"), flush=True)
    celica.destroy()

    # slovar: beseda "energija" mora imeti značajni list; shrani ga kot celico v slovar/
    slovar = next(w for w in odprti if type(w).__name__ == "SlovarOkno")
    slovar.beseda_var.set("energija")
    slovar.isci()
    gui.update()
    vsebina_slovar = slovar.txt.get("1.0", "end")
    assert "# energija" in vsebina_slovar and "Lastnosti" in vsebina_slovar, "slovar nima značajnega lista"
    slovar.opis_var.set("Sposobnost opravljanja dela.")
    slovar.shrani()
    gui.update()
    assert os.path.exists(os.path.join(tmp, "slovar", "energija.md")), "slovar/energija.md ni bil ustvarjen prek CLI"
    with open(os.path.join(tmp, "slovar", "energija.md"), encoding="utf-8") as f:
        assert "Sposobnost opravljanja dela." in f.read()
    assert "znak" in vsebina_slovar.lower(), "slovar ne prikazuje znaka iz implikacij"
    # ločeno okno za shranjeno besedo
    bo = m.BesedaOkno(gui, tmp, "slovar/energija.md")
    gui.update()
    assert "# energija" in bo.txt.get("1.0", "end"), "BesedaOkno ni prebral značajnega lista"
    bo.izracunaj_formulo()
    gui.update()
    assert "formula" in bo.formula_lbl.cget("text")
    # eksplicitne povezave med besedami: slovar-povezi (dvosmerno) + gumbi v BesedaOkno
    m.cli_json("slovar-shrani", tmp, "delo", "Sposobnost telesa za delo.")
    r = m.cli_json("slovar-povezi", tmp, "energija", "delo")
    assert "delo" in r["povezane"], r
    bo2 = m.BesedaOkno(gui, tmp, "slovar/delo.md")
    gui.update()
    gumbi = [w for w in bo2.povezave_frame.winfo_children() if isinstance(w, ttk.Button)]
    assert any(w.cget("text") == "energija" for w in gumbi), "povezava nazaj na energija manjka"
    bo.osvezi()
    gui.update()
    gumbi_energija = [w for w in bo.povezave_frame.winfo_children() if isinstance(w, ttk.Button)]
    assert any(w.cget("text") == "delo" for w in gumbi_energija), "gumb za povezavo energija->delo manjka"
    print("slovar: značajni list + znak + shranjeno v slovar/energija.md + ločeno okno + povezave OK", flush=True)

    # oblak: graf povezav (vozlišča = besede iz slovarja, rob = povezava energija-delo)
    oblak = next(w for w in odprti if type(w).__name__ == "OblakOkno")
    oblak.osvezi()
    gui.update()
    assert "energija" in oblak._vozlisca and "delo" in oblak._vozlisca, f"graf nima vozlišč: {sorted(oblak._vozlisca)}"
    robovi = [i for i in oblak.graf.find_all() if oblak.graf.type(i) == "line"]
    vozlisca = [i for i in oblak.graf.find_all() if oblak.graf.type(i) == "oval"]
    assert len(robovi) >= 1, "graf nima nobenega roba (povezave)"
    assert len(vozlisca) >= 2, "graf nima vozlišč"
    print("oblak: besede + graf povezav (vozlišča/robovi) OK", flush=True)
    bo.destroy()


    # simulacija: ustvari še 2 celici naenkrat, nato 5 korakov -> vse celice prečkajo prag; veriga PASS
    sim = next(w for w in odprti if type(w).__name__ == "SimulacijaOkno")
    sim.nove_var.set("delo,masa")
    sim.ustvari()
    gui.update()
    assert os.path.exists(os.path.join(tmp, "slovar", "delo.md"))
    assert os.path.exists(os.path.join(tmp, "slovar", "masa.md"))
    for _ in range(5):
        sim.korak()
    gui.update()
    celice_st = sim.stanje.get("celice", {})
    assert set(["energija", "delo", "masa"]).issubset(set(celice_st)), f"v stanju manjkajo celice: {sorted(celice_st)}"
    for ime in ("energija", "delo", "masa"):
        st = celice_st[ime]
        assert st["s"] >= 1, f"po 5 korakih mora {ime} imeti simbol, s={st['s']}"
        assert st["nadgradnje"] >= 1, f"shramba {ime} mora biti nadgrajena"
    assert "PASS" in sim.veriga_lbl.cget("text"), sim.veriga_lbl.cget("text")
    with open(os.path.join(tmp, "slovar", "energija.md"), encoding="utf-8") as f:
        assert "## Nadgradnja 1" in f.read(), "shramba nima nadgradnje"
    sim.preveri()
    gui.update()
    assert "SPREJETO" in sim.sprejem_lbl.cget("text"), sim.sprejem_lbl.cget("text")
    # pozri: prva celica po iniciativi požre izbrano žrtev -> h požiralca gor, h žrtve dol, veriga PASS
    # požri: požiralec = iniciativa[0] (največji z), žrtev = h>=4 z najmanjšim z; oba na isto polje (prostorsko pravilo)
    def _izberi():
        celice = sim.stanje["celice"]
        aa = (sim.stanje.get("iniciativa") or [[sorted(celice)[0], 0]])[0][0]
        bb = min((ime for ime in celice if ime != aa and celice[ime]["h"] >= 4), key=lambda k: celice[k]["z"], default=None)
        return aa, bb
    # požri prek CLI z izbranim parom: požiralec = ne-senca z največjim z in h<=7, žrtev h>=4; oba na (0,0)
    ok_pozri = False
    for _ in range(15):
        celice = sim.stanje["celice"]
        kandidati = [k for k, c in celice.items() if not (c.get("atributi", {}).get("steklo", 0) >= 3 or c["z"] < 0)]
        a = max(kandidati, key=lambda k: celice[k]["z"])
        ca = celice[a]
        if ca["h"] > 7:
            sim.korak()
            gui.update()
            continue
        b = min((ime for ime in celice if ime != a and celice[ime]["h"] >= 4 and celice[ime]["z"] <= ca["z"]), key=lambda k: celice[k]["z"], default=None)
        if not b:
            sim.korak()
            gui.update()
            continue
        m.cli_raw("simulacija", "premik", tmp, a, "0", "0")
        m.cli_raw("simulacija", "premik", tmp, b, "0", "0")
        sim.osvezi()
        gui.update()
        h_a = sim.stanje["celice"][a]["h"]
        h_b = sim.stanje["celice"][b]["h"]
        ok, out = m.cli_raw("simulacija", "pozri", tmp, a, b)
        assert ok, out
        sim.osvezi()
        gui.update()
        if sim.stanje["celice"][a]["h"] == min(10, h_a + 3) and sim.stanje["celice"][b]["h"] == max(0, h_b - 4):
            ok_pozri = True
            break
        sim.korak()
        gui.update()
    assert ok_pozri, "požri ni uspel v 15 poskusih: " + str(sim.opis_lbl.cget("text"))
    sim.preveri()
    gui.update()
    assert "SPREJETO" in sim.sprejem_lbl.cget("text")
    # interakcija: obe izbrani celici dobijta z+1 (poteza v verigi)
    za = sim.stanje["celice"][a]["z"]
    zb = sim.stanje["celice"][b]["z"]
    sim.inter_a_var.set(a)
    sim.inter_b_var.set(b)
    sim.ucinek_var.set("z+1")
    sim.interakcija_izbiro()
    gui.update()
    assert sim.stanje["celice"][a]["z"] == za + 1, f"A ni dobila nagrade (z={sim.stanje['celice'][a]['z']}, prej {za})"
    assert sim.stanje["celice"][b]["z"] == zb + 1, f"B ni dobila nagrade (z={sim.stanje['celice'][b]['z']}, prej {zb})"
    sim.preveri()
    gui.update()
    assert "SPREJETO" in sim.sprejem_lbl.cget("text")
    # vzdevek: celici A ime iz zgodovine -> karakter list
    sim.vzdevek_var.set("iskra")
    sim.vzdevek_izbiro()
    gui.update()
    kar = sim.stanje.get("karakterji") or []
    assert any(k.get("ime") == "iskra" for k in kar), f"vzdevek ni na karakter listu: {[k.get('ime') for k in kar]}"
    sim.preveri()
    gui.update()
    assert "SPREJETO" in sim.sprejem_lbl.cget("text")
    # stanja igre: korak -> teče, konec seje -> končana (poteza v verigi)
    assert "teče" in sim.stanje_lbl.cget("text"), sim.stanje_lbl.cget("text")
    sim.konec_seje()
    gui.update()
    assert "končana" in sim.stanje_lbl.cget("text"), sim.stanje_lbl.cget("text")
    assert "konec seje" in sim.opis_lbl.cget("text") or "celic=" in sim.opis_lbl.cget("text")
    print("simulacija: 5 korakov -> simbol + nadgradnja + pozri + interakcija(oboje) + vzdevek + stanja + SPREJETO OK", flush=True)

    # uganke: ustvari, napačen odgovor (brez poteze), praviln odgovor -> nagrada v verigi
    ug = next(w for w in odprti if type(w).__name__ == "UgankeOkno")
    ok, out = m.cli_raw("quest", "ustvari", tmp, "q1", "Koliko je 1+2?", "3", "z+2")
    assert ok, out
    ug.osvezi()
    gui.update()
    # izberemo vrstico q1 (na seznamu so lahko tudi avtougnanke polje-* iz dogodkov)
    vsi = list(ug.seznam.get(0, "end"))
    idx_q1 = next(i for i, v in enumerate(vsi) if "q1" in v)
    ug.seznam.selection_set(idx_q1)
    ug._izberi()
    ug.odgovor_var.set("999")
    ug.odgovori()
    gui.update()
    assert "NAPACNO" in ug.rezultat_lbl.cget("text")
    ug.odgovor_var.set("3")
    ug.celica_var.set("energija")
    ug.odgovori()
    gui.update()
    assert "PRAVILNO" in ug.rezultat_lbl.cget("text"), ug.rezultat_lbl.cget("text")
    st2 = m.cli_json("simulacija", "stanje", tmp)
    assert st2["celice"]["energija"]["z"] >= 2, "nagrada z+2 ni bila pripisana celici"
    print("uganke: napačen odgovor brez poteze, pravilen -> nagrada z+2 v verigi OK", flush=True)

    # karakter list + scenarij (po ugankah, da ne spremenimo z pred assertom)
    vrstice = sim.kar_tree.get_children()
    assert len(vrstice) >= 2, f"karakter list ima premalo vrstic: {len(vrstice)}"
    sim.kar_tree.selection_set(vrstice[0])
    sim._kar_klik()
    gui.update()
    assert sim.inter_a_var.get() == vrstice[0], "klik na karakterju ni izbral celice A"
    sim.scenarij()
    gui.update()
    assert "scenarij" in sim.opis_lbl.cget("text"), sim.opis_lbl.cget("text")
    sim.preveri()
    gui.update()
    assert "SPREJETO" in sim.sprejem_lbl.cget("text")
    print("karakter list (klik izbere celico A) + scenarij (pot skozi svet) OK", flush=True)

    # nastavitve igre (projekt): shrani prek GUI in preveri prek CLI
    nast = next(w for w in odprti if type(w).__name__ == "NastavitveOkno")
    nast.igre_vars["pragZnanja"].set("2")
    nast.igre_vars["vidnoPolje"].set("1")
    nast.shrani_igre()
    gui.update()
    assert "Shranjeno" in nast.sporocilo_igre.cget("text"), nast.sporocilo_igre.cget("text")
    ns = m.cli_json("nastavitve", tmp)
    assert ns["pragZnanja"] == 2 and ns["vidnoPolje"] == 1, ns
    assert os.path.exists(os.path.join(tmp, "nastavitve.json"))
    print("nastavitve igre (projekt): shranjevanje prek GUI + CLI branje OK", flush=True)

    for w in odprti:
        w.destroy()
    gui.update()
    gui.destroy()
    root.destroy()
    shutil.rmtree(tmp)
    print("GUI SMOKE TEST OK", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
