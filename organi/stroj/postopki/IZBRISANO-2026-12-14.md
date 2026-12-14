# IZBRISANO 2026-12-14 - opisi artefaktov, ki ne pomagajo kot osnova

TIK 2026-12-14 (izmerjeno pri viru `date -u`). Pravilo: najden primer, ki ne pomaga kot osnova, opišemo tukaj in zbrišemo, da ne moti prihodnjega razvoja. Brisanje je zabeleženo v komitu; artefakti so bili nezapisani (git-ignored) in nereferencirani (grep po dokumentih: 0 zadetkov).

## Izbrisano 2026-12-14

| artefakt | kaj je bil | zakaj ne pomaga kot osnova | kaj ga nadomešča |
|---|---|---|---|
| `Atma.exe` (85.252.608 B, 2026-11-05 10:34) | Node SEA build CLI-ja (`atmaCli`, PE32+ konzolni exe) | CLI samo, brez UI; stara build pred 161 testi; vzorec SEA gradnje je že dokumentiran v `lucius/zgradi-exe.cmd` | `npm run atma -- ...` (isti CLI iz vira); namizni app: `src-tauri/target/release/atmavictu.exe` |
| `Atma-debeli.exe` (85.316.096 B, 2026-11-05 11:26) | podvojena "debela" SEA build istega CLI-ja (razlikuje se za ~64 kB) | enako kot zgoraj + podvojena različica istega artefakta | isto |

Če kdaj spet potrebuješ samostojen CLI exe: vzorec Node SEA je v `lucius/zgradi-exe.cmd`; ukaz za build novega exe iz vira: `node --experimental-sea-config` + `postject` (glej lucius). Ne ohranjamo starih binarjev v korenu repa.

## Ostalo, kar sem našel in raziskavi (NE izbrisano - uporabno kot osnova)

- `src-tauri/` — Tauri 2 lupina: 17 ukazov (read_manifest, verify_manifest, read_seal, verify_wreath, detect_drift, primeri CRUD, backup/bundle export-preview-restore-import), plugin-i log/dialog/fs, `beforeBuildCommand` sam zgradi `web/dist`, že zgrajen `target/release/atmavictu.exe` (11,7 MB, 2026-11-14) + bundle/msi + nsis.
- `web/src/api.ts` — dvojni vstop že obstaja: `workbenchApi` (fetch, za API strežnik) in `tauriApi` (invoke, "standalone desktop app, no separate Node server needed").
- `web/src/useWorkbench.ts` — `isTauri()` že preklaplja: v Tauri načinu bere manifest/pečat prek invoke.
- `src/workbenchApiServer.ts` — HTTP API (9+ operacij), vrata 4173.
- `src-tauri/src/local_bundles.rs` — export/import svežnjev s testom povratne poti (cargo test).
