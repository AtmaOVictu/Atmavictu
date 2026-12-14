# POSTOPKI-CI (javno) - mehanizmi, ki preprečujejo ponavljanje napak

Datum: 2026-12-14. Lokalni postopki (zasebni, PREMIK-2026-10-28): `organi/stroj/postopki/` (W13 lokalno, zakleni-pulz, brez-ziga, kolizije-rez, vrste-padcev). Tukaj so samo javno-varni mehanizmi.

## Kaj teče v CI (enotnost-zrcal.yml)

- **W13a**: `LICENSE-MANIFEST.version` == `LICENSE-MANIFEST.json.version` (zrcala med sabo se strinjajo)
- **W13b**: rod v 1. vrstici `LICENSE.md` == rod v `LICENSE.vrata.json` (proza vlada, §0.10 × 10²)
- **W14 isti-PR pravilo**: če PR spreminja `LICENSE.md`, morajo v istem PR pasti tudi `LICENSE-MANIFEST`, `LICENSE-MANIFEST.json`, `LICENSE.vrata.json` - zrcala se reizdajo v istem dihu, ne po njem

Skript: `.github/scripts/enotnost_zrcal.py` (bere samo javne datoteke).

## Kaj teče lokalno (pre-commit hook)

```sh
git config core.hooksPath .github/hooks
```

`.github/hooks/pre-commit`:
1. linti sporočilo komita (`gajica-lint --besedilo`), če je `organi/` prisoten - sicer preskoči
2. zavrne commit, če je kakšna `*pulz*` datoteka spremenjena, a ni staged (zakleni pulz v isti dih)

## Doktrina (zakaj tako)

Vsak razred padca iz `REGISTER-PADCEV` se mora preleviti iz enkratne kure v mehanizem. Ko razred doseže n≥3 ponovitev, je to dokaz, da mehanizem manjka - ne nova zgodovina. Register zato hrani vse **vrste** napak (ena brazgotina na razred + število ponovitev), ne vseh napak.
