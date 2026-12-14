#!/usr/bin/env bash
# W13 TRI-ENOTNOST-ZRCAL : ena glavna licenca, zrcala se strinjajo
# Preveri: LICENSE-MANIFEST.version == LICENSE-MANIFEST.json.version == rod v 1. vrstici LICENSE.md == vrata.json status
# Izhod: exit 1 ce katerikoli zapisnik kaze drugo zivo vrata. Samo bere, ne pise.
set -uo pipefail
KOREN="$(CDPATH= cd -- "$(dirname -- "$0")/../../.." && pwd)"
cd "$KOREN"
echo "TIK $(date -u '+%Y-%m-%dT%H:%M:%SZ') - W13 tri-enotnost zrcal @ $KOREN"
python3 - <<'EOF'
import json, re, sys
def ver(p):
    return json.load(open(p, encoding='utf-8'))['version']
v_manifest = ver('LICENSE-MANIFEST')
v_manifest_json = ver('LICENSE-MANIFEST.json')
rod = re.search(r'rod ([0-9]+\.[0-9]+)', open('LICENSE.md', encoding='utf-8').readline())
rod = rod.group(1) if rod else None
vj = json.load(open('LICENSE.vrata.json', encoding='utf-8'))
m = re.search(r'([0-9]+\.[0-9]+) × 10', str(vj.get('status', '')))
v_vrata = m.group(1) if m else None
norm = lambda v: v.replace(' × 10⁴', '').strip() if v else v
vals = {
    'LICENSE-MANIFEST': norm(v_manifest),
    'LICENSE-MANIFEST.json': norm(v_manifest_json),
    'LICENSE.md (1. vrstica)': rod,
    'LICENSE.vrata.json': v_vrata,
}
for k, v in vals.items():
    print(' ', k, '=', v)
ok = len(set(vals.values())) == 1 and None not in vals.values()
print('W13 TRI-ENOTNOST:', 'ZELENA - ena ziva vrata, vsa zrcala se strinjajo' if ok else 'RDEČA - zrcala se ne strinjajo (kura: reizdaj zrcala v istem dihu, ne telesa)')
sys.exit(0 if ok else 1)
EOF
