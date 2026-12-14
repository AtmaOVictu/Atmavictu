#!/usr/bin/env python3
# W13 TRI-ENOTNOST-ZRCAL + W14 ISTI-PR PRAVILO
# W13: LICENSE-MANIFEST.version == LICENSE-MANIFEST.json.version (zrcala med sabo)
#      rod v 1. vrstici LICENSE.md == rod v LICENSE.vrata.json (proza vlada)
# W14: ce se je v PR spremenil LICENSE.md, morajo pasti tudi LICENSE-MANIFEST,
#      LICENSE-MANIFEST.json in LICENSE.vrata.json (zrcala v istem dihu, ne po)
# Uporaba: python3 enotnost_zrcal.py [koren]   (brez argumenta: koren repa po git)
import json, os, re, subprocess, sys

def koren():
    if len(sys.argv) > 1:
        return sys.argv[1]
    return subprocess.run(["git", "rev-parse", "--show-toplevel"],
                          capture_output=True, text=True).stdout.strip()

K = koren()
def read(p):
    with open(os.path.join(K, p), encoding="utf-8") as f:
        return f.read()

def ver(p):
    return json.loads(read(p))["version"]

def norm(v):
    return v.replace(" × 10⁴", "").strip() if v else v

ok = True

v1, v2 = norm(ver("LICENSE-MANIFEST")), norm(ver("LICENSE-MANIFEST.json"))
print(("⊢" if v1 == v2 else "⚠"), "W13a manifesti med sabo:", v1, "==" if v1 == v2 else "⊥", v2)
ok &= v1 == v2

rod_telo = re.search(r"rod ([0-9]+\.[0-9]+)", read("LICENSE.md").splitlines()[0])
rod_telo = rod_telo.group(1) if rod_telo else None
vj = json.loads(read("LICENSE.vrata.json"))
m = re.search(r"([0-9]+\.[0-9]+) × 10", str(vj.get("status", "")))
rod_vrata = m.group(1) if m else None
print(("⊢" if rod_telo == rod_vrata and rod_telo else "⚠"),
      "W13b proza vlada: LICENSE.md rod =", rod_telo, "| vrata.json =", rod_vrata)
ok &= bool(rod_telo) and rod_telo == rod_vrata

# W14: isti-PR pravilo (samo ko tece git in je na voljo osnova)
try:
    base = os.environ.get("GITHUB_BASE_REF", "main")
    diff = subprocess.run(
        ["git", "diff", "--name-only", f"origin/{base}...HEAD"],
        capture_output=True, text=True, cwd=K).stdout.split()
    if "LICENSE.md" in diff:
        zahtevani = {"LICENSE-MANIFEST", "LICENSE-MANIFEST.json", "LICENSE.vrata.json"}
        manjkajo = zahtevani - set(diff)
        print(("⊢" if not manjkajo else "⚠"),
              "W14 isti-PR: LICENSE.md spremenjen; zrcala v istem PR:",
              sorted(zahtevani & set(diff)), ("manjkajo: " + str(sorted(manjkajo))) if manjkajo else "")
        ok &= not manjkajo
except Exception as e:
    print("W14 preskocen (brez git okolja):", e)

print("ENOTNOST-ZRCAL:", "ZELENA" if ok else "RDEČA")
sys.exit(0 if ok else 1)
