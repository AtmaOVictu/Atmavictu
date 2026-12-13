# ── KNJIŽNICA IGER · dom ( terminal ) ───────────────────────────────────────
# Lupina : tukaj tečejo igre ; na dnu je seznam naloženih datotek iger in komponent.
# Prepis iz index.html ( izguba 0 ⊙ T-1 π ; dom je v terminalu, ⟨ne⟩ v brskalniku ).

import knjiznica
from knjiznica import Igre
from igre import *          # noqa: F401,F403  ( igre se prijavijo z Igre.dodaj )
from komponente import *     # noqa: F401,F403  ( komponente se prijavijo z Igre.komponenta )


class DomovSignal(Exception):
    pass


def izrisi_element(el, globina=0):
    zamik = "  " * globina
    vrstice = []
    if el.vrsta == "glava":
        vrstice.append(el.tekst)
    elif el.vrsta == "odstavek":
        vrstice.append(zamik + str(el.tekst))
    elif el.vrsta == "oznaka":
        vrstice.append(zamik + str(el.tekst))
    elif el.vrsta == "postavka":
        vrstice.append(zamik + "· " + str(el.tekst))
    elif el.vrsta == "okvir":
        for o in el.otroci:
            vrstice.extend(izrisi_element(o, globina))
    elif el.vrsta == "seznam":
        for o in el.otroci:
            vrstice.extend(izrisi_element(o, globina + 1))
    return vrstice


def prostor_gumbi(otroci):
    gumbi = []
    for el in otroci:
        if el.vrsta == "gumb":
            if not el.onemogocen:
                gumbi.append(el)
        elif el.vrsta in ("okvir", "seznam"):
            gumbi.extend(prostor_gumbi(el.otroci))
    return gumbi


def izrisi_prostor(prostor):
    print()
    for el in prostor.otroci:
        for vrstica in izrisi_element(el):
            print(vrstica)
    gumbi = prostor_gumbi(prostor.otroci)
    if gumbi:
        print()
        for i, g in enumerate(gumbi):
            print(f"  [{i + 1}] {g.tekst}")
    return gumbi


def dom():
    while True:
        print("\n" + "═" * 60)
        print("  KNJIŽNICA IGER · dom")
        print("═" * 60)
        kategorije = ["igra", "dialog", "simulacija"]
        glave = {"igra": "Igre", "dialog": "Dialogi", "simulacija": "Simulacije"}
        for vrsta in kategorije:
            igre_vrste = [i for i in Igre.vse() if i.get("vrsta", "igra") == vrsta]
            if not igre_vrste:
                continue
            print("\n" + glave[vrsta] + ":")
            for igra in igre_vrste:
                naj = Igre.najboljsa(igra["id"], igra.get("smerIzmere", "vecje") != "manjse")
                naj_vrstica = ""
                if naj:
                    naj_vrstica = "  · najboljša: " + str(naj.get("tekst") or naj["izmera"])
                print(f"  {igra['znak'] or '∅'}  {igra['naslov']}{naj_vrstica}")
                print(f"     {igra.get('opis', '')}")
        print("\nKomponente: " + ", ".join(Igre.komponenteSeznam()) + " ( komponente/ )")
        print("Igre: ena igra = ena datoteka v igre/ ( vzorec : igre/vzorec.py )")
        vse_igre = Igre.vse()
        print("\nIzberi igro ( številka ), 0 za konec:")
        for i, igra in enumerate(vse_igre):
            print(f"  [{i + 1}] {igra['naslov']}")
        izbira = input("> ")
        try:
            n = int(izbira)
        except ValueError:
            continue
        if n == 0:
            print("Nasvidenje. Kar tu zapišeš, je tvoje.")
            return
        if 1 <= n <= len(vse_igre):
            odpri(vse_igre[n - 1]["id"])


def odpri(id_igre):
    igra = Igre.poisci(id_igre)
    if not igra:
        return

    def domov():
        raise DomovSignal()

    prostor = knjiznica.Element("okvir", "prostor")
    try:
        igra["zacetek"](prostor, domov)
        while True:
            gumbi = izrisi_prostor(prostor)
            if not gumbi:
                return
            izbira = input("izbira: ")
            try:
                n = int(izbira)
            except ValueError:
                continue
            if 1 <= n <= len(gumbi):
                gumbi[n - 1].klik()
    except DomovSignal:
        return


if __name__ == "__main__":
    dom()
