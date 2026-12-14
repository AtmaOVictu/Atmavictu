#!/usr/bin/env bash
# VRSTE-PADCEV : register hrani vse VRSTE napak, ne vseh napak
# Vsaka vrsta = ena brazgotina (scar) + število ponovitev. Vrsta brez zdravila = odprta kura. Vrstica brez polja vrsta = ⚠.
# Samo bere, ne piše. Izhod: poročilo; exit 0 (poročilo), --strogo exit 1 če obstaja vrsta brez zdravila.
set -uo pipefail
KOREN="$(CDPATH= cd -- "$(dirname -- "$0")/../../.." && pwd)"
cd "$KOREN"
REG="${1:-REGISTER-PADCEV.jsonl}"
STROGO=0; [ "${1:-}" = "--strogo" ] && STROGO=1 && REG="REGISTER-PADCEV.jsonl"
echo "TIK $(date -u '+%Y-%m-%dT%H:%M:%SZ') - vrste-padcev @ $REG"
python3 - "$REG" "$STROGO" <<'EOF'
import json, sys, collections
reg, strogo = sys.argv[1], int(sys.argv[2])
classes = collections.defaultdict(lambda: {'n': 0, 'zdravilo': False, 'prvi': None, 'ids': []})
brez_vrste = 0
n = 0
for line in open(reg, encoding='utf-8'):
    line = line.strip()
    if not line:
        continue
    n += 1
    try:
        e = json.loads(line)
    except Exception:
        brez_vrste += 1
        continue
    v = (e.get('vrsta') or '').strip()
    if not v:
        brez_vrste += 1
        v = '(brez vrste) ⚠'
    c = classes[v]
    c['n'] += 1
    c['ids'].append(e.get('id', '?'))
    if e.get('zdravilo'):
        c['zdravilo'] = True
    if c['prvi'] is None:
        c['prvi'] = e.get('id', '?')
print(f"vrstic: {n} · vrst (razredov): {len(classes)} · vrstic brez polja vrsta: {brez_vrste} ⚠")
print("\nvrste po številu ponovitev (vsaka vrsta = ena brazgotina, ponovitve štejejo):")
open_wounds = 0
for v, c in sorted(classes.items(), key=lambda kv: -kv[1]['n']):
    tag = '⊢ ozdravljena' if c['zdravilo'] else '⚠ ODPRTA RANA'
    if not c['zdravilo']:
        open_wounds += 1
    recidiv = ' (recidiv - ista brazgotina)' if c['n'] >= 3 else ''
    print(f"  {c['n']:3d}x {v}{recidiv} {tag} prvi: {c['prvi']}")
print(f"\nodprtih ran (vrsta brez zdravila): {open_wounds}")
print("Pravilo: licenca ne hrani vseh napak, hrani vse vrste napak - vsaka vrsta enkrat z brazgotino; recidiv se šteje, ne prepisuje.")
sys.exit(1 if (strogo and open_wounds) else 0)
EOF
