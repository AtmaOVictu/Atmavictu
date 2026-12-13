# ── KNJIŽNICA IGER · jedro ─────────────────────────────────────────────────
# Prepis v pravi program ⊙ sodba ⟡ »usoda knjižnice je prepis« ( σ 9230 ).
# Izvirnik : knjiznica-iger/ ( HTML ∧ JS ) @⟨main⟩ ; telo preneseno VERBATIM,
# izguba 0 ⊙ A-16 ⟨AKSIOM-PRELAGANJA⟩ ∧ T-1 π.
# Ena igra = ena datoteka v mapi igre/, ki se prijavi z Igre.dodaj({...}).
# Brez namestitve : python3 dom.py  ( dom živi v terminalu ).

import json
import os
import random

SHRAMBA_DAT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "shramba.json")


class Igre:
    pass


Igre = Igre()

_vse_igre = []


def dodaj(igra):
    _vse_igre.append(igra)


def vse():
    return list(_vse_igre)


def poisci(id):
    for igra in _vse_igre:
        if igra["id"] == id:
            return igra
    return None


Igre.dodaj = dodaj
Igre.vse = vse
Igre.poisci = poisci


# ── gradniki prostora ( isti API kakor v izvirniku : okvir, gumb, glava … ) ──

class Element:
    def __init__(self, vrsta, razred="", tekst=None, otroci=None, klik=None, onemogocen=False):
        self.vrsta = vrsta          # okvir | gumb | glava | odstavek | oznaka | seznam | postavka
        self.razred = razred or ""
        self.tekst = tekst
        self.otroci = [o for o in (otroci or []) if o is not None and o is not False]
        self.klik = klik
        self.onemogocen = onemogocen


def okvir(razred="", otroci=None):
    return Element("okvir", razred, otroci=otroci)


def gumb(razred="", tekst="", klik=None):
    return Element("gumb", razred, tekst=tekst, klik=klik)


def glava(stopnja, razred="", tekst=""):
    return Element("glava", razred, tekst=tekst)


def odstavek(razred="", tekst=""):
    return Element("odstavek", razred, tekst=tekst)


def oznaka(razred="", tekst=""):
    return Element("oznaka", razred, tekst=tekst)


def seznam(razred="", otroci=None):
    return Element("seznam", razred, otroci=otroci)


def postavka(razred="", tekst=""):
    return Element("postavka", razred, tekst=tekst)


def prazno(el):
    el.otroci = []


Igre.okvir = okvir
Igre.gumb = gumb
Igre.glava = glava
Igre.odstavek = odstavek
Igre.oznaka = oznaka
Igre.seznam = seznam
Igre.postavka = postavka
Igre.prazno = prazno


# ── shramba ( preživi med sejami : datoteka shramba.json ) ───────────────────

def _beri_shrambo():
    try:
        with open(SHRAMBA_DAT, encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return {}


def _pisi_shrambo(podatki):
    with open(SHRAMBA_DAT, "w", encoding="utf-8") as f:
        json.dump(podatki, f, ensure_ascii=False, indent=1)


def shrani(kljuc, vrednost):
    try:
        podatki = _beri_shrambo()
        podatki[kljuc] = vrednost
        _pisi_shrambo(podatki)
    except Exception:
        pass


def preberi(kljuc):
    return _beri_shrambo().get(kljuc, None)


Igre.shrani = shrani
Igre.preberi = preberi


# ── register izmer ( zgodovina ∧ najboljše ) ────────────────────────────────

import datetime


def zabelezi(igra_id, vnos):
    vse_izmere = preberi("izmere-" + igra_id) or []
    vse_izmere.append({
        "izmera": vnos.get("izmera"),
        "tekst": vnos.get("tekst"),
        "tik": datetime.datetime.now(datetime.timezone.utc).isoformat(),
    })
    shrani("izmere-" + igra_id, vse_izmere)
    return len(vse_izmere)


def izmere(igra_id):
    return preberi("izmere-" + igra_id) or []


def najboljsa(igra_id, vecje_je_boljse=True):
    vse_izmere = izmere(igra_id)
    if not vse_izmere:
        return None
    naj = vse_izmere[0]
    for v in vse_izmere[1:]:
        boljsa = v["izmera"] > naj["izmera"] if vecje_je_boljse else v["izmera"] < naj["izmera"]
        if boljsa:
            naj = v
    return naj


Igre.zabelezi = zabelezi
Igre.izmere = izmere
Igre.najboljsa = najboljsa


# ── platno ( risanje za simulacije : ASCII mreža ) ───────────────────────────

class Platno:
    def __init__(self, sirina, visina):
        self.sirina = sirina
        self.visina = visina
        self.tocke = {}          # (x, y) → znak

    def postavi(self, x, y, znak):
        self.tocke[(int(x) % self.sirina, int(y) % self.visina)] = znak

    def izprazni(self):
        self.tocke = {}

    def risi(self):
        vrstice = []
        for y in range(self.visina):
            vrstica = []
            for x in range(self.sirina):
                vrstica.append(self.tocke.get((x, y), "·"))
            vrstice.append("".join(vrstica))
        return "\n".join(vrstice)


def platno(sirina, visina):
    return Platno(sirina, visina)


Igre.platno = platno


# ── komponente ( vrata za dele : datoteke iz mape komponente/ ) ──────────────

_komponente = {}


def komponenta(ime, izdelovalec):
    _komponente[ime] = izdelovalec


def uporabi(ime, *args):
    if ime not in _komponente:
        return None
    return _komponente[ime](*args)


def komponente_seznam():
    return sorted(_komponente.keys())


Igre.komponenta = komponenta
Igre.uporabi = uporabi
Igre.komponenteSeznam = komponente_seznam


# ── ura za simulacije ( korak po korak ; terminal : vsak zagon = en paket ) ──

class Ura:
    def __init__(self, korak, ms=60):
        self.korak = korak
        self.ms = ms
        self.zagnan = False
        # terminal : en zagon = en paket korakov ( približno sekunda simulacije )
        self.paket = max(1, int(round(1000.0 / float(max(1, ms)))) )

    def zagon(self):
        if not self.zagnan:
            self.zagnan = True
            for _ in range(self.paket):
                self.korak()

    def ustavi(self):
        self.zagnan = False


def ura(korak, ms=60):
    return Ura(korak, ms)


Igre.ura = ura


# ── zaključna plošča ─────────────────────────────────────────────────────────

def zakljucna_plosca(prostor, domov, naslov, lekcija, izmera_vrstica=None):
    prazno(prostor)
    otroci = [glava(2, "konec-naslov", naslov), odstavek("lekcija", lekcija)]
    if izmera_vrstica is not None:
        otroci.append(izmera_vrstica)
    otroci.append(gumb("gumb-domov", "Domov", domov))
    prostor.otroci.append(okvir("zakljucna-plosca", otroci))


Igre.zakljucnaPlosca = zakljucna_plosca


# ── pogovor ( pogon dialogov : prizori z likom, REK-ovimi odgovori in svetlobo ) ──

def pogovor(prostor, domov, moznosti):
    prizori = moznosti["prizori"]
    izmera_f = moznosti.get("izmera")
    zabelezi_f = moznosti.get("zabelezi")
    pokazi_najboljso = moznosti.get("pokaziNajboljso")
    stanje = {"prizor": 0, "svetloba": 0, "konec": False}

    def naprej(svetloba_prispevek):
        stanje["svetloba"] += svetloba_prispevek
        stanje["prizor"] += 1
        if stanje["prizor"] >= len(prizori):
            stanje["konec"] = True
        izris()

    def izris():
        prazno(prostor)
        if stanje["konec"]:
            if zabelezi_f:
                zabelezi_f(stanje)
            zadnji = prizori[-1]
            otroci = [glava(2, "pogovor-naslov", zadnji["naslov"])]
            if pokazi_najboljso:
                naj = pokazi_najboljso()
                if naj:
                    otroci.append(odstavek("najboljsa", naj))
            if izmera_f:
                otroci.append(odstavek("izmera", izmera_f(stanje["svetloba"], len(prizori))))
            otroci.append(gumb("gumb-domov", "Domov", domov))
            prostor.otroci.append(okvir("pogovor-konec", otroci))
            return
        prizor = prizori[stanje["prizor"]]
        otroci = [
            glava(2, "pogovor-naslov", prizor["naslov"]),
            odstavek("pripoved", prizor["pripoved"]),
            odstavek("lik", prizor["lik"] + " : " + prizor["rek"]),
        ]
        for i, odg in enumerate(prizor["odgovori"]):
            otroci.append(gumb("odgovor", odg["t"],
                                (lambda odgovor=odg: (izpisi_odgovor(prizor, odgovor)))))
        prostor.otroci.append(okvir("pogovor-prizor", otroci))

    def izpisi_odgovor(prizor, odgovor):
        prazno(prostor)
        prostor.otroci.append(okvir("pogovor-odgovor", [
            odstavek("lik-po", prizor["lik"] + " : " + odgovor.get("likPo", "")),
            odstavek("razlaga", odgovor.get("razlaga", "")),
            gumb("gumb-naprej", "Naprej", lambda: naprej(odgovor.get("svetloba", 0))),
        ]))

    izris()


Igre.pogovor = pogovor
