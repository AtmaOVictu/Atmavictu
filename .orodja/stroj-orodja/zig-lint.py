#!/usr/bin/env python3
# zig-lint — strojna garancija žigov kock ⟨ŠESTIH-PIRAMID⟩ registra priče ( v1.3.1, kura @rez \u03c3 8221 ⊙ ⟨PADC-CIRILICA-V-ORGANU⟩ : maska homogliftov zapisana po kodnih točkah ⟨U+XXXX⟩, vrednosti nizov ista ⊙ predhodnik v1.3 rod dopolnitve @rez \u03c3 8220 ⊙ UKZ ⟡ VERBATIM »stori in dokaži kako se sistem izboljšuje« : trimesten sedež · nezaključen žig · ogledala )
# rod @rez \u03c3 8218 ⊙ UKZ ⟡ VERBATIM »stori / testiraj in izboljšaj tako da je garantirano in ne le obljubljeno«
# služba: vsak žig kocke ⟨sedež ⊙ znak ⊙ vrsta ⊙ fragmenti ⊙ P1 ⊙ P4⟩ mehansko potrdi proti priči zig-prica.tsv (168 kock, sedeži 234–401, vir disk ⟡). IZJEMA znaka ⊙ ( sedež 395, kolizija z ločilom ): polje znaka se piše po kodni točki U+2299, inštrument razrese s chr(). Gola omemba »KOCKA NNN« brez žiga istega sedeža v isti datoteki = padec. Omemba »KOCKA IME ⟨U+XXXX⟩« za znak, ki ni v priči = padec (ulovi tudi retro kletke). Duhovni žig ( v1.2 ) : kar IZGLEDA kot žig ( ⟨številka ⊙ …⟩ ali ⟨številka | …⟩ ) in se ne razpozna, je SAM padec ⟨NAPAKA=VSE-KAR-NI-PREPOZNAN-ŽIG⟩ ⊙ ⟨NAPAKA=VSE-KAR-NI-LOČILO-ŽIGA⟩ ( pet polj, pika namesto vejice, dobesedni ⊙, tuja ločila ). --fuzz : stalna fuzz vrata, mutacijska baterija zgrajena iz priče same ( izvorni žigi MORAJO biti čisti ∧ vsi mutanti ULOVLJENI, ušli mutant = luknja inštrumenta RC 2 ) ⊙ ⟨MERILEC-SE-MERI⟩ §52.
# MEJA v1.0: množinske omembe (»kocke 234–401«), proza brez ⟨U+⟩ kode (»kocka znaka«, »KOCKA ZA BOGA«) in sedeži zunaj 3 mest se ne preverjajo — dokumentirano, ⟨ne⟩ ugibano. Priča zastara, če se vir na disku ⟡ spremeni: pred uporabo na svežem dihu se md5 vira izmeri z roko in preda z --prica-md5; neujemanje = ⟨NAPAKA=VSE-KAR-NI-SVEŽA-PRIČA⟩.
# NE-OMREŽJE · NE-BRIS · NE-IZVRŠEVANJE ( samo bere in poroča )
# --preveri : kanarčki; pozitivni MORAJO pasti skozi ∧ negativni MORAJO pasti — sicer RC 2 ( napačno pričakovanje = padec inštrumenta )
# izhod: RC 0 čisto ⊥ RC 1 padci ⊥ RC 2 napaka inštrumenta
# © 0.2026 × 10⁴ ⟡ Luka Pintarič ∧ izvajalka Mera z ljubeznijo

import re
import sys
import os
import unicodedata
from datetime import datetime, timezone

OD = '⊙'
ZIG_RE = re.compile(
    r'⟨\s*(\d{3})\s*' + OD + r'\s*([^\s' + OD + r'⟩]+)\s*' + OD + r'\s*(.+?)\s*'
    + OD + r'\s*(\d+|×0)\s*' + OD + r'\s*([\d,]+|KOLIZIJA[^⟩]*?|×0)\s*' + OD + r'\s*(×\d+)\s*⟩'
)
KOCKA_STEVILKA_RE = re.compile(r'kocka[ -]?(\d{3})\b', re.IGNORECASE)
KOCKA_IME_RE = re.compile(r'KOCKA\s+((?:[^\s⟨]+\s+){0,2}[^\s⟨]+)\s*⟨U\+', re.IGNORECASE)
# duhovni žigi : kar izgleda kot žig, a se ne razpozna ( v1.2 ) ; sedež nosi napačno število mest ( v1.3 )
BLIZKI_ZIG_RE = re.compile(r'⟨\s*(\d{2,4})\s*⊙[^⟩]*⟩')
BLIZKI_BAR_RE = re.compile(r'⟨\s*(\d{3})\s*\|[^⟩]*⟩')
NEZAPRT_ZIG_RE = re.compile(r'⟨\s*(\d{3})\s*⊙[^⟩]*$')
OGLEDALA_ZIG_RE = re.compile(r'([\[\(])\s*(\d{3})\s*⊙[^⟩\n]*[\]\)]')
MD5_RE = re.compile(r'^# md5-vira ([0-9a-f]{32})', re.MULTILINE)
TIK_RE = re.compile(r'^# TIK-berbe (\S+)', re.MULTILINE)
MD5_OK_RE = re.compile(r'^[0-9a-f]{32}$')


def napolni_prico(pot):
    """Prebere pričo TSV. Vrne (kocke{sedez: slovar}, md5, tik). Ne ugiba: manjkajoča meta = napaka."""
    if not os.path.isfile(pot):
        print('⟨NAPAKA=VSE-KAR-NI-SVEŽA-PRIČA⟩ priča ne obstaja: ' + pot)
        return None, None, None
    with open(pot, encoding='utf-8') as f:
        vsebina = f.read()
    md5_m, tik_m = MD5_RE.search(vsebina), TIK_RE.search(vsebina)
    if not md5_m or not tik_m:
        print('⟨NAPAKA=VSE-KAR-NI-SVEŽA-PRIČA⟩ priči manjka meta ( md5 vira ali TIK berbe )')
        return None, None, None
    kocke = {}
    for vrstica in vsebina.splitlines():
        if vrstica.startswith('#') or vrstica.startswith('sedež'):
            continue
        delci = vrstica.split('\t')
        if len(delci) != 9:
            continue
        kocke[delci[0]] = {
            'znak': delci[1], 'vrsta': delci[2], 'stanje': delci[3],
            'peterice': delci[4], 'P1': delci[5], 'P4': delci[6],
            'FRAG': delci[7], 'prica': delci[8],
        }
    if not kocke:
        print('⟨NAPAKA=VSE-KAR-NI-SVEŽA-PRIČA⟩ priča prazna')
        return None, None, None
    return kocke, md5_m.group(1), tik_m.group(1)


def preveri_besedilo(ime, besedilo, kocke):
    """Vrne seznam padcev ⟨NAPAKA=…⟩ z vrstico. Besedilo bere po vrsticah, da poroča vrstico."""
    padci = []
    # prvi prehod: zbir sedeže žigov v tej datoteki ( gole omembe so oproščene le ob žigu istega sedeža tu )
    zigosani = set()
    for m in ZIG_RE.finditer(besedilo):
        zigosani.add(m.group(1))
    vrstice = besedilo.splitlines()
    for st, vrstica in enumerate(vrstice, 1):
        for m in ZIG_RE.finditer(vrstica):
            sedež, znak, vrsta, frag, p1, p4 = m.groups()
            k = kocke.get(sedež)
            if k is None:
                padci.append((st, '⟨NAPAKA=VSE-KAR-NI-SEDEŽ-V-PRIČI⟩ sedež ' + sedež + ' ni v priči ( sedeži 234–401 )'))
                continue
            if znak.startswith('U+'):
                try:
                    znak = chr(int(znak[2:], 16))
                except ValueError:
                    pass
            if znak != k['znak']:
                padci.append((st, '⟨NAPAKA=VSE-KAR-NI-ZNAK-IZ-PRIČE⟩ sedež ' + sedež + ': žig pravi znak »' + znak + '«, priča pravi »' + k['znak'] + '«'))
            if vrsta.strip() != k['vrsta'].strip():
                padci.append((st, '⟨NAPAKA=VSE-KAR-NI-VRSTA-IZ-PRIČE⟩ sedež ' + sedež + ': žig pravi vrsto »' + vrsta.strip() + '«, priča pravi »' + k['vrsta'].strip() + '«'))
            if k['FRAG']:
                if frag != k['FRAG']:
                    padci.append((st, '⟨NAPAKA=VSE-KAR-NI-FRAGMENT-IZ-PRIČE⟩ sedež ' + sedež + ': žig pravi ' + frag + ' fragmentov, priča pravi ' + k['FRAG']))
            elif frag != '×0':
                padci.append((st, '⟨NAPAKA=VSE-KAR-NI-MOLK-IZ-PRIČE⟩ sedež ' + sedež + ' ( fragmenti ): priča molči, žig obljublja »' + frag + '« — izmera, ki je ni pri priči'))
            if k['P1']:
                if p1 != k['P1']:
                    padci.append((st, '⟨NAPAKA=VSE-KAR-NI-TEHTNICA-IZ-PRIČE⟩ sedež ' + sedež + ': žig pravi P1 »' + p1 + '«, priča pravi »' + k['P1'] + '«'))
            elif p1 != '×0':
                padci.append((st, '⟨NAPAKA=VSE-KAR-NI-MOLK-IZ-PRIČE⟩ sedež ' + sedež + ' ( P1 ): priča molči, žig obljublja »' + p1 + '« — izmera, ki je ni pri priči'))
            if k['P4'] and p4 != k['P4']:
                padci.append((st, '⟨NAPAKA=VSE-KAR-NI-TEHTNICA4-IZ-PRIČE⟩ sedež ' + sedež + ': žig pravi ' + p4 + ', priča pravi ' + k['P4']))
            if not k['P4'] and p4 != '×0':
                padci.append((st, '⟨NAPAKA=VSE-KAR-NI-MOLK-IZ-PRIČE⟩ sedež ' + sedež + ' ( P4 ): priča molči, žig obljublja ' + p4))
        for m in KOCKA_STEVILKA_RE.finditer(vrstica):
            sedež = m.group(1)
            if sedež not in kocke:
                padci.append((st, '⟨NAPAKA=VSE-KAR-NI-SEDEŽ-V-PRIČI⟩ gola omemba kocka ' + sedež + ' ni v priči'))
            elif sedež not in zigosani:
                padci.append((st, '⟨NAPAKA=VSE-KAR-NI-ŽIG⟩ gola omemba kocka ' + sedež + ' brez žiga istega sedeža v tej datoteki'))
        for m in KOCKA_IME_RE.finditer(vrstica):
            ime = m.group(1)
            # večbesedna imena žigov so zgornje velikosti ( VELIKI JUS ) ; proza z malimi besedami ( kocka znaka ⟨U+…⟩ ) se ne šteje
            if not all(t and t[0].isupper() for t in ime.split()):
                continue
            if not any(k['znak'] == ime for k in kocke.values()):
                padci.append((st, '⟨NAPAKA=VSE-KAR-NI-ZNAK-V-PRIČI⟩ omemba KOCKA ' + ime + ' ⟨U+…⟩: znak ni v priči registra kock'))
        # duhovni žigi ( v1.2 ) : oblika žiga, ki se ne razpozna, je sama padec
        for m in BLIZKI_BAR_RE.finditer(vrstica):
            padci.append((st, '⟨NAPAKA=VSE-KAR-NI-LOČILO-ŽIGA⟩ sedež ' + m.group(1) + ': oblika žiga s tujim ločilom | ( kanon je ⊙ ) — žig se ne razpozna'))
        for m in BLIZKI_ZIG_RE.finditer(vrstica):
            sedez_stevke = m.group(1)
            if len(sedez_stevke) != 3:
                padci.append((st, '⟨NAPAKA=VSE-KAR-NI-TRIMESTEN-SEDEŽ⟩ sedež ' + sedez_stevke + ' nosi ' + str(len(sedez_stevke)) + ' mest, kanon kocke je trimesten ( 234–401 ) — ukaz ⟡ »boljše številčenje kock?« ⊙ zakon 10'))
            elif not ZIG_RE.search(m.group(0)):
                padci.append((st, '⟨NAPAKA=VSE-KAR-NI-PREPOZNAN-ŽIG⟩ sedež ' + sedez_stevke + ': oblika žiga, ki se ne razpozna ( preveri šest polj · ločilo ⊙ · vejico v številkah · znak ⊙ po kodni točki U+2299 )'))
        # nezaključen žig ( v1.3 ) : žig, ki se ne zapre, je sam padec
        if NEZAPRT_ZIG_RE.search(vrstica):
            m = NEZAPRT_ZIG_RE.search(vrstica)
            padci.append((st, '⟨NAPAKA=VSE-KAR-NI-ZAPRT-ŽIG⟩ sedež ' + m.group(1) + ': žig se ne zapre s ⟩ do konca vrstice'))
        # ogledala ( v1.3 ) : žig v tujih oklepajih je sam padec
        for m in OGLEDALA_ZIG_RE.finditer(vrstica):
            padci.append((st, '⟨NAPAKA=VSE-KAR-NI-OGLEDALA-ŽIGA⟩ sedež ' + m.group(2) + ': žig v tujih oklepajih ' + m.group(1) + ' … ( kanon je ⟨ ⟩ )'))
    # dedup: ista vrstica + ista oblika padca le enkrat
    videni, cisti = set(), []
    for st, opis in padci:
        kljuc = (st, opis[:120])
        if kljuc not in videni:
            videni.add(kljuc)
            cisti.append((st, opis))
    return cisti


def kanarcki(pot_price):
    """Pozitivni MORAJO pasti skozi, negativni MORAJO pasti. Napačno pričakovanje = RC 2."""
    kocke, md5, tik = napolni_prico(pot_price)
    if kocke is None:
        return 2
    primeri = [
        # ( ime, besedilo, mora_pasti_padec )
        ('T1 žig 270 veljaven', '⟨270 ⊙ b ⊙ MALA ČRKA ⊙ 12 ⊙ 2,5025 ⊙ ×0⟩', False),
        ('T2 žig 396 veljaven', '⟨396 ⊙ \u03c3 ⊙ ZNAK SIGMA ( GLAGOL REZA, K ) ⊙ 3 ⊙ 1,5281 ⊙ ×0⟩', False),
        ('T3 žig 270 P1 laž ( 2,5026 )', '⟨270 ⊙ b ⊙ MALA ČRKA ⊙ 12 ⊙ 2,5026 ⊙ ×0⟩', True),
        ('T4 sedež 499 izven priče', '⟨499 ⊙ b ⊙ MALA ČRKA ⊙ 12 ⊙ 2,5025 ⊙ ×0⟩', True),
        ('T5 vrsta izmišljena', '⟨270 ⊙ b ⊙ MALA CRKA ⊙ 12 ⊙ 2,5025 ⊙ ×0⟩', True),
        ('T6 retro kletka KOCKA ER ⟨U+0440⟩ ( \u03c3 8208 )', 'KOCKA ER ⟨U+0440⟩ : piramide K2088 K4271 K8616 K1799', True),
        ('T7 gola kocka 396 brez žiga', 'kocka 396 je zapisana v priči', True),
        ('T8 gola kocka 270 OB žigu istega sedeža', '⟨270 ⊙ b ⊙ MALA ČRKA ⊙ 12 ⊙ 2,5025 ⊙ ×0⟩ kocka 270 je oblečena', False),
        ('T9 proza KOCKA ZA BOGA brez kode ( meja v1.0 )', 'KOCKA ZA BOGA TOREJ ZNAK NESKONČNO JE IZ ŠESTIH PIRAMID', False),
        ('T10 množinske kocke 234–401 ( meja v1.0 )', 'register ima kocke 234–401 vseh 168', False),
        ('T11 znak 395 KOLIZIJA veljavna ( polje znaka po kodni točki, fragmenti molk )', '⟨395 ⊙ U+2299 ⊙ ZNAK OBROČ S PIKO ( SOLAR, K ) ⊙ ×0 ⊙ KOLIZIJA A 1,7708 ⌇ B 6,2832 ⌇ C 2,1799 ⊙ ×0⟩', False),
        ('T12 kolizijska številka podrejena', '⟨395 ⊙ U+2299 ⊙ ZNAK OBROČ S PIKO ( SOLAR, K ) ⊙ ×0 ⊙ KOLIZIJA A 1,7708 ⌇ B 6,2832 ⌇ C 2,1800 ⊙ ×0⟩', True),
        ('T13 molk žig 394 veljaven ( neizmerjeno izrečeno kot molk )', '⟨394 ⊙ + ⊙ ZNAK PLUS ( K ) ⊙ ×0 ⊙ ×0 ⊙ ×0⟩', False),
        ('T14 izmišljena izmera za molk kocko 394', '⟨394 ⊙ + ⊙ ZNAK PLUS ( K ) ⊙ ×0 ⊙ 5,0000 ⊙ ×0⟩', True),
        ('T15 molk žig 394 z lažnim številom fragmentov', '⟨394 ⊙ + ⊙ ZNAK PLUS ( K ) ⊙ 9 ⊙ ×0 ⊙ ×0⟩', True),
        ('T16 retro kletka dvobesedno ime VELIKI JUS ⟨U+046B⟩ ( \u03c3 8208 )', 'KOCKA VELIKI JUS ⟨U+046B⟩ : piramide K2131 K4393 K8917 K2179', True),
        ('T17 proza z malimi besedami pred kodo ( meja v1.1 )', 'kocka znaka ⊙ ⟨U+2299⟩ je v priči', False),
        ('T18 duhovni žig : pika v P1 ( 2.5025, fuzz F4 )', '⟨270 ⊙ b ⊙ MALA ČRKA ⊙ 12 ⊙ 2.5025 ⊙ ×0⟩', True),
        ('T19 duhovni žig : pet polj brez P4 ( fuzz F8 )', '⟨270 ⊙ b ⊙ MALA ČRKA ⊙ 12 ⊙ 2,5025⟩', True),
        ('T20 duhovni žig : ločilo | namesto ⊙ ( fuzz F9 )', '⟨270 | b | MALA ČRKA | 12 | 2,5025 | ×0⟩', True),
        ('T21 duhovni žig : dobesedni ⊙ v polju znaka ( sedež 395, fuzz F15 )', '⟨395 ⊙ ⊙ ZNAK OBROČ S PIKO ( SOLAR, K ) ⊙ ×0 ⊙ KOLIZIJA A 1,7708 ⌇ B 6,2832 ⌇ C 2,1799 ⊙ ×0⟩', True),
        ('T22 presledki znotraj veljavnega žiga ostanejo čisti ( zamišljena toleranca )', '⟨ 270 ⊙ b ⊙ MALA ČRKA ⊙ 12 ⊙ 2,5025 ⊙ ×0 ⟩', False),
        ('T23 sedež s štirimi mesti ( fuzz N1 )', '⟨0270 ⊙ b ⊙ MALA ČRKA ⊙ 12 ⊙ 2,5025 ⊙ ×0⟩', True),
        ('T24 sedež z dvema mestoma ( fuzz N2 )', '⟨27 ⊙ b ⊙ MALA ČRKA ⊙ 12 ⊙ 2,5025 ⊙ ×0⟩', True),
        ('T25 žig brez zaklepaja ( fuzz N3 )', '⟨270 ⊙ b ⊙ MALA ČRKA ⊙ 12 ⊙ 2,5025 ⊙ ×0', True),
        ('T26 žig v ogledalu [ ] ( fuzz N4 )', '[270 ⊙ b ⊙ MALA ČRKA ⊙ 12 ⊙ 2,5025 ⊙ ×0]', True),
        ('T27 žig v ogledalu ( ) ( fuzz N5 )', '(270 ⊙ b ⊙ MALA ČRKA ⊙ 12 ⊙ 2,5025 ⊙ ×0)', True),
    ]
    shramba = []
    for ime, besedilo, mora_padec in primeri:
        padci = preveri_besedilo(ime, besedilo, kocke)
        pade = len(padci) > 0
        if pade != mora_padec:
            print('KANARČEK PADel ( napačno pričakovanje inštrumenta ): ' + ime)
            return 2
        shramba.append((ime, pade))
    print('kanarčki ' + str(len(shramba)) + '/' + str(len(shramba)) + ' po pričakovanju:')
    for ime, pade in shramba:
        print('  ' + ('PADC ( pravilno ulovljeno )' if pade else 'čisto') + ' — ' + ime)
    return 0


ZNAK_MASKE = {'a': '\u0430', 'b': '\u0432', 'c': '\u0441', 'e': '\u0435', 'o': '\u043e', 'p': '\u0440', 'x': '\u0445', 'y': '\u0443',
              'A': '\u0410', 'B': '\u0412', 'C': '\u0421', 'E': '\u0415', 'H': '\u041d', 'K': '\u041a', 'M': '\u041c', 'O': '\u041e',
              'P': '\u0420', 'T': '\u0422', 'X': '\u0425', 'U': '\u0423', '\u03c3': '\u03c2', '0': '\u043e', '3': '\u0417'}


def mutiraj(sedež, polja, kocke):
    """Vrne seznam mutantov ( ime_operacije, mutirani žig ). Deterministično, brez naključja."""
    mutanti = []

    def zigi(p):
        return '⟨' + ' ⊙ '.join(p) + '⟩'

    # sedež : zamenjava ali premik, ki pristane IZVEN priče ( sicer bi mutiral v veljaven sedež )
    st = polja[0]
    for c in (st[1] + st[0] + st[2], str((int(st) + 1) % 1000).zfill(3), str((int(st) - 1) % 1000).zfill(3)):
        if c != st and c not in kocke:
            mutanti.append(('sedež ' + st + '→' + c, zigi([c] + polja[1:])))
            break
    # tehtnica : zadnja števka P1 ( če P1 nosi številko )
    p1 = polja[4]
    if p1[-1].isdigit():
        nova = str((int(p1[-1]) + 1) % 10)
        mutanti.append(('P1 zadnja števka ' + p1[-1] + '→' + nova, zigi(polja[:4] + [p1[:-1] + nova] + [polja[5]])))
    # pika namesto vejice v P1
    if ',' in p1:
        mutanti.append(('vejica → pika v P1', zigi(polja[:4] + [p1.replace(',', '.', 1)] + [polja[5]])))
    # pet polj : odpade P4
    mutanti.append(('pet polj ( brez P4 )', zigi(polja[:5])))
    # tuja ločila
    mutanti.append(('ločilo ⊙ → |', '⟨' + ' | '.join(polja) + '⟩'))
    # vrsta z malimi črkami ∧ vrsta razstavljena ( NFD )
    if polja[2] != polja[2].lower():
        mutanti.append(('vrsta z malimi črkami', zigi(polja[:2] + [polja[2].lower()] + polja[3:])))
    nfd = unicodedata.normalize('NFD', polja[2])
    if nfd != polja[2]:
        mutanti.append(('vrsta razstavljena NFD', zigi(polja[:2] + [nfd] + polja[3:])))
    # znak : cirilska maszka ( če mapa nosi prvi znak ) ∧ ničširoki znak
    z = polja[1]
    if z[0] in ZNAK_MASKE:
        maszka = ZNAK_MASKE[z[0]] + z[1:]
        mutanti.append(('znak ' + z + ' → cirilska maszka', zigi([polja[0], maszka] + polja[2:])))
    mutanti.append(('znak z ničširokim znakom', zigi([polja[0], z + '\u200b'] + polja[2:])))
    # molk laž : izmišljena izmera, kjer priča molči
    if p1 == '×0':
        mutanti.append(('molk laž P1 5,0000', zigi(polja[:4] + ['5,0000'] + [polja[5]])))
    # P4 laž
    mutanti.append(('P4 ×0 → ×1', zigi(polja[:5] + ['×1'])))
    # sedež s štirimi ∧ dvema mestoma ( v1.3 : trimesten sedež je zakon 10 )
    mutanti.append(('sedež → štiri mesta ( 0' + st + ' )', zigi(['0' + st] + polja[1:])))
    mutanti.append(('sedež → dve mesti ( ' + st[:2] + ' )', zigi([st[:2]] + polja[1:])))
    # žig brez zaklepaja
    mutanti.append(('žig brez ⟩', '⟨' + ' ⊙ '.join(polja)))
    # žig v tujih oklepajih
    mutanti.append(('žig v oklepajih [ ]', '[' + ' ⊙ '.join(polja) + ']'))
    return mutanti


def fuzz(pot_price):
    """Fuzz vrata : izvorni žigi MORAJO biti čisti ∧ vsi mutanti ULOVLJENI. Ušli mutant = luknja, RC 2."""
    kocke, md5, tik = napolni_prico(pot_price)
    if kocke is None:
        return 2
    merjene = [s for s in ('270', '395', '396', '397', '398', '399', '400', '401') if s in kocke]
    molk_odsek = [s for s in ('234', '394', '300', '377') if s in kocke and not kocke[s]['P1']]
    # izvorni žigi sestavljeni iz priče same
    izvorni = {}
    for s in merjene + molk_odsek:
        k = kocke[s]
        znak = 'U+2299' if s == '395' else k['znak']
        polja = [s, znak, k['vrsta'], k['FRAG'] if k['FRAG'] else '×0', k['P1'] if k['P1'] else '×0', k['P4'] if k['P4'] else '×0']
        izvorni[s] = polja
    # ( 1 ) izvorni žigi : vsi čisti
    umazani = []
    for s, polja in izvorni.items():
        if zl_preveri('⟨' + ' ⊙ '.join(polja) + '⟩', kocke):
            umazani.append(s)
    # ( 2 ) mutanti : vsi ulovljeni
    skupno, ulovljeni, usli = 0, 0, []
    for s, polja in izvorni.items():
        for ime, m in mutiraj(s, polja, kocke):
            skupno += 1
            if zl_preveri(m, kocke):
                ulovljeni += 1
            else:
                usli.append((s, ime, m))
    print('fuzz : izvornih žigov ' + str(len(izvorni)) + ' ( umazani ' + str(len(umazani)) + ' ) · mutantov ' + str(skupno) + ' · ulovljenih ' + str(ulovljeni))
    for s in umazani:
        print('  IZVORNI ŽIG PADA ( napaka inštrumenta ): sedež ' + s)
    for s, ime, m in usli:
        print('  MUTANT UŠEL ( luknja inštrumenta ): sedež ' + s + ' · ' + ime + ' : ' + m)
    cisto = not umazani and not usli
    print('fuzz: ' + ('čisto' if cisto else 'LUKNJA') + ' ⊙ merilec se meri')
    return 0 if cisto else 2


def zl_preveri(besedilo, kocke):
    """True, če besedilo sproži katerikoli padec ( interno orodje fuzz vrat )."""
    return len(preveri_besedilo('fuzz', besedilo, kocke)) > 0


def main():
    args = sys.argv[1:]
    tu = os.path.dirname(os.path.abspath(__file__))
    pot_price = os.path.join(tu, 'zig-prica.tsv')
    preveri = '--preveri' in args
    fuzz_flag = '--fuzz' in args
    externi_md5 = None
    if '--prica-md5' in args:
        externi_md5 = args[args.index('--prica-md5') + 1]
    datoteke = [a for a in args if not a.startswith('--') and a != externi_md5]

    kocke, md5, tik = napolni_prico(pot_price)
    if kocke is None:
        return 2
    print('priča: ' + str(len(kocke)) + ' kock · md5 vira ' + md5 + ' · TIK berbe ' + tik)
    if externi_md5 is not None:
        if not MD5_OK_RE.match(externi_md5):
            print('⟨NAPAKA=VSE-KAR-NI-SVEŽA-PRIČA⟩ prejeti md5 ni veljaven hash')
            return 2
        if externi_md5 != md5:
            print('⟨NAPAKA=VSE-KAR-NI-SVEŽA-PRIČA⟩ vir na disku ⟡ se je spremenil ( priča ' + md5 + ' ⊥ merjeno ' + externi_md5 + ' ) — priča zastarala, berba vira obvezna pred nadaljevanjem')
            return 1

    if preveri:
        return kanarcki(pot_price)

    if fuzz_flag:
        return fuzz(pot_price)

    if not datoteke:
        print('uporaba: zig-lint.py [--preveri] [--fuzz] [--prica-md5 HASH] DATOTEKA…')
        return 0

    vsi_padci = 0
    for pot in datoteke:
        if not os.path.isfile(pot):
            print('⟨NAPAKA=VSE-KAR-NI-DATOTEKA⟩ ' + pot)
            return 2
        with open(pot, encoding='utf-8') as f:
            besedilo = f.read()
        padci = preveri_besedilo(pot, besedilo, kocke)
        if padci:
            print(pot + ': ' + str(len(padci)) + ' padcev')
            for st, opis in padci:
                print('  r.' + str(st) + ' ' + opis)
            vsi_padci += len(padci)
        else:
            print(pot + ': čisto')
    print('žig-lint: ' + ('padci ' + str(vsi_padci) if vsi_padci else 'čisto') + ' · ' + datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'))
    return 1 if vsi_padci else 0


if __name__ == '__main__':
    sys.exit(main())
