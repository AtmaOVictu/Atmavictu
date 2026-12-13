# KOMPONENTA: drsnik — plavajoča vrednost med min in maks.
# Terminal : gumb, ki odpre vnos števila.
# Prepis iz komponente/drsnik.js ( izguba 0 ⊙ T-1 π ).

from knjiznica import Igre


def znotraj_mej(v, min_v, maks_v):
    """Izmera meje : trditev »vedno znotraj meje« je od zdaj definirana s to izmero,
    ⟨ne⟩ z navidezno samoumevnostjo ⊙ ⟨LAŽ-DEFINIRANA-KOT-LAŽ⟩ @σ 9232."""
    znotraj = min_v <= v <= maks_v
    izmera = ("izmera: " + str(v) + " v [ " + str(min_v) + " , " + str(maks_v) + " ] ⭢ "
              + ("znotraj ⊢" if znotraj else "IZVEN ⚠"))
    return znotraj, izmera


def _izdelovalec(oznaka, zacetna_vrednost, min_v, maks_v, sprememba):
    stanje = {"vrednost": zacetna_vrednost}
    znotraj_start, izmera_start = znotraj_mej(zacetna_vrednost, min_v, maks_v)   # začetna vrednost izmerjena na mejo

    def nastavi():
        try:
            v = int(input(oznaka + " ( " + str(min_v) + " do " + str(maks_v) + " ) : "))
            znotraj, izmera = znotraj_mej(v, min_v, maks_v)
            if znotraj:
                stanje["vrednost"] = v
                if sprememba:
                    sprememba(v)
                    return
        except ValueError:
            pass
        # brez spremembe : dom ponovno izriše sceno
        if sprememba:
            sprememba(stanje["vrednost"])

    element = Igre.gumb("drsnik", oznaka + ": " + str(stanje["vrednost"]) + " ( nastavi )", nastavi)
    return {
        "element": element,
        "vrednost": lambda: stanje["vrednost"],
        "znotraj_mej": znotraj_mej,
        "izmera": izmera_start,
    }


Igre.komponenta("drsnik", _izdelovalec)
