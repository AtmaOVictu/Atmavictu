#!/usr/bin/env bash
# KOLIZIJE-REZ : čemu so kolizije? Vsaka podvojena rez-σ številka mora imeti odgovor (renum/precedens/kolizija v istem zapisu).
# Kolizija = dve roki, ista številka, isti dih = dokaz sočasnega dela. Brez odgovora ni vredna zgodovine.
# Samo bere, ne piše. Izhod: poročilo; exit 1, če je podvojena številka brez razrešitve.
set -uo pipefail
KOREN="$(CDPATH= cd -- "$(dirname -- "$0")/../../.." && pwd)"
cd "$KOREN"
REG="${1:-organi/stroj/REZ-REGISTER.md}"
echo "TIK $(date -u '+%Y-%m-%dT%H:%M:%SZ') - kolizije-rez @ $REG"
python3 - "$REG" <<'EOF'
import re, sys, collections
reg = sys.argv[1]
lines = open(reg, encoding='utf-8', errors='replace').read().splitlines()
groups = collections.defaultdict(list)
pat = re.compile(r'^- rez (?:σ )?(\d+)')
for i, l in enumerate(lines, 1):
    m = pat.match(l)
    if m:
        groups[int(m.group(1))].append((i, l))
dups = {n: v for n, v in groups.items() if len(v) > 1}
print(f"rez vrstic: {sum(len(v) for v in groups.values())} · unikaten številk: {len(groups)} · kolizij (podvojenih): {len(dups)}")
unresolved = 0
for n in sorted(dups):
    rows = dups[n]
    resolved = any(re.search(r'renum|kolizija|precedens|⟨NE-ZLITEJ⟩|NE-ZLIZEJ', l, re.I) for _, l in rows)
    tag = '⊢ razrešena' if resolved else '⚠ BREZ ODGOVORA'
    if not resolved:
        unresolved += 1
    print(f"\nrez σ {n} x{len(rows)} {tag}")
    for i, l in rows:
        print(f"  r.{i}: {l[:180]}")
print(f"\nkolizije brez odgovora 'čemu': {unresolved}")
print("Dokaz sočasnosti: kolizija je merilo, da sta dva procesa tekla v istem dihu; razrešitev (renum na 1+max) mora biti zapisana v istem dihu, sicer zgodovina laže.")
sys.exit(1 if unresolved else 0)
EOF
