"""Samopreverba : poteče brez zaslona in brez okvira.

Dokaz, da aplikacija zmore zaganjati adicije, še pred zaslonom : toče
brez okna, odkrije adicije, izpiše vrstico vsake ( koliko postavk, koliko
vprašanj ) in odpre vse preizkuse.

Zagon ( iz korena repa ) :  py -m ucenje_informatike.preverba
Izhod : poročilo adicij + preizkusi ; izhodna koda 0, če so vsi zeleni.
"""

import os
import sys
import unittest

from .korpus import Korpus

KOREN = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def porocilo():
    """Poročilo adicij : ena vrstica na adicijo, izmera ob odkritju."""
    korpus = Korpus()
    vrstice = korpus.register()
    print("Zagnane adicije : " + str(len(vrstice)))
    for vrstica in vrstice:
        postavke = korpus.postavke(vrstica["ime"])
        vadnica = korpus.vadnica(vrstica["ime"])
        print(
            "  "
            + vrstica["naslov"]
            + " · "
            + vrstica["opis"]
            + " : "
            + str(len(postavke))
            + " postavk, "
            + str(len(vadnica))
            + " vprašanj"
        )
    return vrstice


def main():
    porocilo()
    nakladalo = unittest.defaultTestLoader
    suita = nakladalo.discover(
        os.path.join(KOREN, "ucenje_informatike", "testi"),
        top_level_dir=KOREN,
    )
    zagon = unittest.TextTestRunner(verbosity=2)
    izid = zagon.run(suita)
    sys.exit(0 if izid.wasSuccessful() else 1)


if __name__ == "__main__":
    main()
