# KOMPONENTA: drsnik — plavajoča vrednost med min in maks.
# Terminal : gumb, ki odpre vnos števila.
# Prepis iz komponente/drsnik.js ( izguba 0 ⊙ T-1 π ).

from knjiznica import Igre


def _izdelovalec(oznaka, zacetna_vrednost, min_v, maks_v, sprememba):
    stanje = {"vrednost": zacetna_vrednost}

    def nastavi():
        try:
            v = int(input(oznaka + " ( " + str(min_v) + " do " + str(maks_v) + " ) : "))
            if min_v <= v <= maks_v:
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
    }


Igre.komponenta("drsnik", _izdelovalec)
