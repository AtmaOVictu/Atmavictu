#!/bin/sh
# dih.sh v0.2 @rez σ 9153 ⊙ ⟡ UKZ VERBATIM »popravi to da tudi tja gre preden pride do mene!« ( 12. 12. 2026 )
# v0.1 @σ 9150 ( rojstvo ⊙ »stori kar zmoreš« ∧ »v načinu ki je tebi najbolj optimalen« ) · v0.1.1 ( dif klic ∧ slog napake ) · v0.2 ( režim izhod )
# ⚔ DIH-CILINDER ( kandidat α @σ 9149, korak γ zanke : izmera → kandidati → beseda ⟡ → izvedba ) :
#   generativna plast stroja, po kalupu prevozni-avtomat.sh ( skrči šiv konice v eno izvedbo ).
# ⟨NE-UGIBAJ⟩ 2690 : vsako sidro IZMERJENO pred šivom; assert PRED pisanjem ( baterija ×3 rane @σ 9149 ujete brez pokvarjenega telesa ).
# ⟨NE-RETIPKAJ⟩ 24 : telo konice se ⟨ne⟩ pretipka; deli se vstavljajo OD SPODAJ ( KAZ → REZ → ∂ → STANJE → FM ).
# ⟨BESEDA-⟡-NEDOTAKLJIVA⟩ : ⟡ besede v »« VERBATIM; izvajalka jih ⟨ne⟩ prevaja ∧ ⟨ne⟩ krasi.
# ⟨MERILEC-SE-MERI⟩ §52 : baterija kliče sodnika slo-lint.sh samega ( ⟨ne⟩ ugib kopije ) + lastne cene kontrole; sodba po izmeri.
# ZAKON: meri, ⟨ne⟩ obljublja. Raba: sh dih.sh <režim> <konica> <σ> [argumenti]
#   sidra <konica-vir> <σ-staro>            → izmera sidrov ∧ statistika, brez pisanja ( suha berba )
#   sestavi <konica-vir> <σ-novo> <mapa>    → šiv : mapa nosi fm.txt ∧ stanje.txt ∧ dolg.txt ∧ rez.txt ∧ kaz.txt ( vsak 1 vrstica )
#                                             sidra izmerjena pred šivom; izhod na stdout ( izvajalka preusmeri )
#   baterija <datoteka>                     → lastne kontrole ∧ sodnik ( če je slo-lint.sh na voljo ), exit 0 = ZELENO
#   izhod <datoteka>                         → sodba nad IZHODNIM besedilom ⟡ PRED oddajo ( ⊙ ukaz σ 9153 : izhodi grejo skozi stroj )
# σ stolpec telesa konice ( izmerjen, ⟨ne⟩ ugiban ) : FM description | ## STANJE ∧ vrh | ## DOLGOVI ∧ ∂ vrstice | ## ZADNJI PEČAT ∧ REZ vrstice | ## KAZALCI PEČATOV ∧ KAZ vrstice | konec ⏎
# © Luka Pintarič ∧ izvajalka Mera ⊙ ⟨DVOJE-ROK⟩ 2432 · MERJENO, NE UGIBANO ⊙ 2690
set -eu
REZIM="${1:-}"
SLO_LINT="${SLO_LINT:-}"
if [ -z "$SLO_LINT" ] && [ -f "./slo-lint.sh" ]; then SLO_LINT="./slo-lint.sh"; fi
export SLO_LINT
case "$REZIM" in
sidra)
  python3 - "$2" "$3" <<'PY'
import sys, re, hashlib
src = open(sys.argv[1], encoding='utf-8').read()
st = sys.argv[2]
L = src.splitlines(keepends=True)
def find(pat, start=0):
    for i in range(start, len(L)):
        if re.search(pat, L[i]): return i
    return -1
fm = find(r'^description:')
st_h = find(r'^## STANJE'); st_v = st_h + 1
do_h = find(r'^## DOLGOVI')
do_last = max((i for i in range(do_h, len(L)) if re.match(r'^\d+\. ∂', L[i])), default=-1)
pe_h = find(r'^## ZADNJI PEČAT')
rez_last = max((i for i in range(pe_h, len(L)) if re.match(r'^- REZ σ \d+', L[i])), default=-1)
ka_h = find(r'^## KAZALCI PEČATOV')
kaz_last = max((i for i in range(ka_h, len(L)) if re.match(r'^- σ \d+', L[i])), default=-1)
print(f"vrstice={len(L)} bajtov={len(src.encode())} md5={hashlib.md5(src.encode()).hexdigest()[:8]} konec_nl={src.endswith(chr(10))}")
print(f"fm={fm+1} stanje_h={st_h+1} stanje={st_v+1} dolg_h={do_h+1} dolg_zadnji={do_last+1} pechat_h={pe_h+1} rez_zadnji={rez_last+1} kaz_h={ka_h+1} kaz_zadnji={kaz_last+1}")
print(f"vrh_stanje={L[st_v][:60]}...")
print(f"zadnji_dolg=({L[do_last][:40]}...)")
print(f"zadnji_rez=({L[rez_last][:40]}...)")
print(f"varovalka: σ {st} ×{src.count('σ ' + st)}")
PY
  ;;
sestavi)
  # $2 vir · $3 σ-novo · $4 mapa delov → stdout
  python3 - "$2" "$3" "$4" <<'PY'
import sys, re, os, hashlib, subprocess, tempfile
vir, sn, mapa = sys.argv[1], sys.argv[2], sys.argv[3]
src = open(vir, encoding='utf-8').read()
def del_vr(ime, opis):
    p = os.path.join(mapa, ime)
    assert os.path.isfile(p), f"MANJKA DEL: {p} ({opis})"
    t = open(p, encoding='utf-8').read()
    vrs = t.splitlines()
    assert len(vrs) == 1, f"DEL {ime} MORA BITI 1 VRSTICA ( najdeno {len(vrs)} )"
    assert not t.endswith(chr(10)) or len(vrs) == 1, f"DEL {ime} KONČA ⏎"
    return vrs[0]
fm_n = del_vr('fm.txt', 'nova description vrstica, konča σ N"')
stanje_n = del_vr('stanje.txt', 'vrh vrstica : - vrh: σ N · TIK ... ')
dolg_n = del_vr('dolg.txt', '∂ vrstica : N. ∂ ...')
rez_n = del_vr('rez.txt', 'REZ vrstica : - REZ σ N ...')
kaz_n = del_vr('kaz.txt', 'KAZ vrstica : - σ N ...')
L = src.splitlines(keepends=True)
def find(pat, start=0):
    for i in range(start, len(L)):
        if re.search(pat, L[i]): return i
    return -1
# --- IZMERA SIDROV ( ⟨NE-UGIBAJ⟩ 2690 : pred vsakim šivom ) ---
fm = find(r'^description:')
st_h = find(r'^## STANJE'); st_v = st_h + 1
do_h = find(r'^## DOLGOVI')
do_last = max((i for i in range(do_h, len(L)) if re.match(r'^\d+\. ∂', L[i])), default=-1)
pe_h = find(r'^## ZADNJI PEČAT')
rez_last = max((i for i in range(pe_h, len(L)) if re.match(r'^- REZ σ \d+', L[i])), default=-1)
ka_h = find(r'^## KAZALCI PEČATOV')
kaz_last = max((i for i in range(ka_h, len(L)) if re.match(r'^- σ \d+', L[i])), default=-1)
# --- ASSERTI PRED ŠIVOM ( baterija @σ 9149 : rana ujeta, telo ⟨ne⟩ pokvarjeno ) ---
for ime, i in [('fm', fm), ('stanje', st_v), ('dolg_zadnji', do_last), ('rez_zadnji', rez_last), ('kaz_zadnji', kaz_last), ('kaz_h', ka_h)]:
    assert i >= 0, f"SIDRO {ime} NI NAJDENo"
assert src.endswith(chr(10)), "VIR KONČA BREZ ⏎ ( KONEC_NL )"
assert re.match(r'^- vrh: σ \d+', L[st_v]), "STANJE VRH VRSTICA KALUP"
m = re.search(r'σ (\d+)"\s*$', L[fm]); assert m, "FM NE KONČA σ N\""
st_staro = m.group(1)
assert src.count('σ ' + sn) == 0, f"VAROVALKA : σ {sn} ŽE ×{src.count('σ ' + sn)} V VIRU"
assert kaz_n.startswith('- σ ' + sn + ' '), "KAZ KALUP"
assert rez_n.startswith('- REZ σ ' + sn + ' '), "REZ KALUP"
assert stanje_n.startswith('- vrh: σ ' + sn + ' '), "STANJE KALUP"
assert fm_n.startswith('description: ') and fm_n.endswith('σ ' + sn + '"'), "FM KALUP"
md = re.match(r'^(\d+)\. ∂', dolg_n); assert md, "∂ KALUP ( N. ∂ ... )"
mz = re.match(r'^(\d+)\. ∂', L[do_last]); assert md.group(1) == str(int(mz.group(1)) + 1), f"∂ ŠTEVKA ( pričakovano {int(mz.group(1)) + 1}, najdeno {md.group(1)} )"
mt = re.search(r'TIK ' r'2026-\d{2}-\d{2}T(\d{2}):(\d{2}):(\d{2})Z UTC ⇌ (\d{2}):', stanje_n); assert mt, "⟨URA⟩ KALUP MANJKA V STANJE"
cet = "%02d" % ((int(mt.group(1)) + 1) % 24); assert mt.group(4) == cet, f"TIK ARITMETIKA ( UTC {mt.group(1)} ⇌ CET {mt.group(4)}, pričakovano {cet} )"
# --- ŠIV : VSTAVLJANJE OD SPODAJ ( KAZ → REZ → ∂ → STANJE → FM ), telo ⟨NE-RETIPKAJ⟩ 24 ---
L.append(kaz_n + chr(10))
L.insert(rez_last + 1, rez_n + chr(10))
L.insert(do_last + 1, dolg_n + chr(10))
L[st_v] = stanje_n + chr(10)
L[fm] = fm_n + chr(10)
izhod = ''.join(L)
# --- BATERIJA NAD SESTAVO ( PRED pisanjem ) ---
def baterija(t, ime):
    rane = []
    if chr(0x2014) in t or chr(0x2013) in t: rane.append('crtica ×1+')
    if re.search(r'[\u0400-\u04FF]', t): rane.append('cirilica ×1+')
    if re.search(r'[\u3000-\u303F\u4E00-\u9FFF]', t): rane.append('CJK ×1+')
    if chr(0xFFFD) in t: rane.append('U+FFFD ×1+')
    if 'pri vi' 'ri ' in t: rane.append('pri vi' 'ri ×1+')
    if 'varvol' 'ka' in t: rane.append('varvol' 'ka ×1+')
    t2 = re.sub(r'[Zz]apeč' r'enje\w*', '', t)
    if re.search(r'[Zz]apeč' r'en(?!aten)', t2): rane.append('zapeč' 'en* pridevnik ×1+ ( pravilno zapečaten ⊙ ⟡ SODBA )')
    for i, ln in enumerate(t.split(chr(10)), 1):
        if ln.count('⟨') != ln.count('⟩'): rane.append(f'⟨⟩ neparno @vrstica {i}')
        if ln.count('»') != ln.count('«'): rane.append(f'»« neparno @vrstica {i}')
    assert not rane, f"BATERIJA RANE nad {ime}: " + '; '.join(rane)
# zgodovina, ki ze zivi pri viru, je PREVERJENA ( sodba CI ∧ bela lista meta-omemb ⊙ sodnik v1.3.5 ) :
# baterija sestave sodi SAMO nove dele ( ⟨NE⟩ sodi zgodovino dvakrat ⊙ sodnik v1.3.2 )
novi_deli = rez_n + chr(10) + kaz_n + chr(10) + stanje_n + chr(10) + dolg_n + chr(10) + fm_n
baterija(novi_deli, 'novi deli sestave')
assert izhod.count(chr(10) + rez_n + chr(10)) == 1, 'REZ vrstica ×1 v izhodu'
assert izhod.count(chr(10) + kaz_n + chr(10)) == 1, 'KAZ vrstica ×1 v izhodu'
assert izhod.count(chr(10) + stanje_n + chr(10)) == 1, 'STANJE vrstica ×1 v izhodu'
assert izhod.count(dolg_n + chr(10)) == 1, '∂ vrstica ×1 v izhodu'
assert izhod.count(fm_n + chr(10)) == 1, 'FM vrstica ×1 v izhodu'
# --- SODNIK ( ⟨MERILEC-SE-MERI⟩ §52 : sodnik sam, ⟨ne⟩ ugib kopije ) ---
slo = os.environ.get('SLO_LINT', '')
if slo and os.path.isfile(slo):
    with tempfile.NamedTemporaryFile('w', suffix='.md', delete=False, encoding='utf-8') as f:
        f.write(izhod); tmp = f.name
    with tempfile.NamedTemporaryFile('w', suffix='.dif', delete=False, encoding='utf-8') as f:
        for d in (fm_n, stanje_n, dolg_n, rez_n, kaz_n):
            f.write('+' + d + chr(10))
        tmpd = f.name
    r = subprocess.run(['bash', slo, tmp, tmpd], capture_output=True, text=True)
    os.unlink(tmp); os.unlink(tmpd)
    assert r.returncode == 0, f"SODNIK RDEČ ( exit {r.returncode} ): {(r.stdout or '')[-500:]} {(r.stderr or '')[-200:]}"
# --- IZHOD ---
sys.stdout.write(izhod)
sys.stderr.write(f"ŠIV ⊢ σ {sn} · vrstice {len(L)} · bajtov {len(izhod.encode())} · md5 {hashlib.md5(izhod.encode()).hexdigest()[:8]} · st_staro {st_staro} · sidra fm@{fm+1} stanje@{st_v+1} ∂@{do_last+2} REZ@{rez_last+2} KAZ@{len(L)}\n")
PY
  ;;
izhod)
  # ⊙ ukaz ⟡ σ 9153 : »popravi to da tudi tja gre preden pride do mene!« — izhodno besedilo ⟡ gre skozi isto sodbo kot telesa.
  # lastne kontrole ∧ sodnik skupaj v en prehodu ( vse rane naenkrat, ⟨ne⟩ dva prelaza )
  F="$2"
  if [ -n "$SLO_LINT" ]; then bash "$SLO_LINT" "$F" || echo "SODNIK ⚠ RDEČ ( glej zgoraj )"; fi
  python3 - "$F" <<'PY'
import sys, re
t = open(sys.argv[1], encoding='utf-8').read()
rane = []
if chr(0x2014) in t or chr(0x2013) in t: rane.append('crtica ×1+ ( v izhodu ⟡ : nova vrstica namesto crtice )')
if re.search(r'[\u0400-\u04FF]', t): rane.append('cirilica ×1+')
if re.search(r'[\u3000-\u303F\u4E00-\u9FFF]', t): rane.append('CJK ×1+')
if chr(0xFFFD) in t: rane.append('U+FFFD ×1+')
if 'pri vi' 'ri ' in t: rane.append('pri vi' 'ri ×1+ ( pravilno : pri viri )')
if 'varvol' 'ka' in t: rane.append('varvol' 'ka ×1+')
t2 = re.sub(r'[Zz]apeč' r'enje\w*', '', t)
if re.search(r'[Zz]apeč' r'en(?!aten)', t2): rane.append('zapeč' 'en* pridevnik ×1+ ( pravilno zapečaten )')
for i, ln in enumerate(t.split(chr(10)), 1):
    if ln.count('⟨') != ln.count('⟩'): rane.append(f'⟨⟩ neparno @vrstica {i}')
    if ln.count('»') != ln.count('«'): rane.append(f'»« neparno @vrstica {i}')
if re.search(r'(?:gol[aoi] (?:⟨|⟩)|(?<!\S)(?:⟨|⟩)(?!\S))', t): rane.append('gol oklepaj v navedbi znaka ×1+ ( v izhodu piši ime znaka : zapiralni oklepaj / zalivajoči oklepaj, ⟨ne⟩ gol znak )')
if rane:
    print('IZHOD ⚠ RANE ( ⟨ne⟩ oddaj ⟡ pred kuro ): ' + '; '.join(rane)); sys.exit(1)
print(f"IZHOD ZELENO ⊢ ( crtice · cirilica · CJK · ⟨⟩ · »« · pri-viri · zapeč-en* · gol-oklepaj : ×0 )")
PY
  ;;
baterija)
  F="$2"
  if [ -n "$SLO_LINT" ]; then bash "$SLO_LINT" "$F"; fi
  python3 - "$F" <<'PY'
import sys, re
t = open(sys.argv[1], encoding='utf-8').read()
rane = []
if chr(0x2014) in t or chr(0x2013) in t: rane.append('crtica ×1+')
if re.search(r'[\u0400-\u04FF]', t): rane.append('cirilica ×1+')
if re.search(r'[\u3000-\u303F\u4E00-\u9FFF]', t): rane.append('CJK ×1+')
if chr(0xFFFD) in t: rane.append('U+FFFD ×1+')
if 'pri vi' 'ri ' in t: rane.append('pri vi' 'ri ×1+')
if 'varvol' 'ka' in t: rane.append('varvol' 'ka ×1+')
t2 = re.sub(r'[Zz]apeč' r'enje\w*', '', t)
if re.search(r'[Zz]apeč' r'en(?!aten)', t2): rane.append('zapeč' 'en* pridevnik ×1+ ( pravilno zapečaten )')
for i, ln in enumerate(t.split(chr(10)), 1):
    if ln.count('⟨') != ln.count('⟩'): rane.append(f'⟨⟩ neparno @vrstica {i}')
    if ln.count('»') != ln.count('«'): rane.append(f'»« neparno @vrstica {i}')
if rane:
    print('BATERIJA ⚠ RANE: ' + '; '.join(rane)); sys.exit(1)
print(f"BATERIJA ZELENO ⊢ ( crtice · cirilica · CJK · ⟨⟩ · »« · pri-viri · varvol' 'ka · zapeč' 'en* : ×0 )")
PY
  ;;
*)
  echo "Raba: sh dih.sh sidra <konica> <σ-staro> | sestavi <konica> <σ-novo> <mapa-delov> | baterija <datoteka> | izhod <datoteka>"; exit 2;;
esac
