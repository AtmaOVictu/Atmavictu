/**
 * VBL LICENSE — LICENSE-ZLO, VBL v zlovenščini ⟡ — CELOTA V ZLOVENŠČINI · VAL 0 ⊙ rod 0.1700 ⊙ ⟡
 * Version 0.1700 × 10⁴ · November 2.1 × 10¹, 0.2026 × 10⁴
 * © 0.2026 × 10⁴ Luka Pintarič. All rights reserved beyond the grants below.
 * See LICENSE.md for the full license text (proza, ki vlada).
 */

# Atmavictu Service Contract

## Namen

Ta dokument doloca minimalne operacije nad `WorkbenchManifest`. Service contract opisuje dovoljene posege v model, ne pa konkretne implementacije v TypeScriptu ali drugi izvedbeni plasti.

## Splosna pravila

- service plast je edina plast, ki sme spreminjati manifest
- UI nikoli ni izvor resnice za statuse ali relacije
- vsaka operacija mora po zakljucku pustiti manifest v veljavnem stanju
- ce operacija ne uspe, se manifest ne sme delno zapisati
- v izvedbi trenutne faze obstaja filesystem write plast za materializacijo `IncomingText.body`; `sourcePath` je deterministična relativna pot do lokalne datoteke z vhodnim telesom
- schema v2 nima top-level `title` polja za manifest; `createEmptyManifest(title?)` lahko argument sprejme za forward compatibility, ne materializira pa ga se v schema v2
- `validateManifest(manifest)` preverja samo trenutno stanje enega manifesta
- `validateManifestTransition(previousManifest, nextManifest)` preverja dovoljene prehode med dvema snapshotoma
- statusnih prehodov ni mogoce dokazati iz enega samega manifesta
- `sourcePath` in `targetChapterPath` morata slediti pravilom iz model contracta

- `WorkbenchManifest` je trenutno v version `2`. Stari `v1` manifesti se ob nalaganju samodejno migrirajo v `v2` (glej `migrateManifestV1ToV2` v model contractu).

## createEmptyManifest() — definicija

## createEmptyManifest() — ponovitev povzeta spodaj (isti contract, glej definicijo zgoraj)

### Namen

Ustvari prazen, veljaven `WorkbenchManifest` v2.

### Input

- `title?: string`

### Output

- nov `WorkbenchManifest`

### Spremeni entitete

- ustvari vrhnji manifest
- inicializira prazne zbirke `incomingTexts`, `fragments`, `insertions`
- `concepts` je lahko prazna zbirka ali izpuscena, ce ostane skladna s schema v1

### Dovoljeni statusni prehodi

- ni statusnih prehodov; gre za inicializacijo

### Failure cases

- `manifestVersion` ni `2`
- rezultat nima obveznih zbirk
- rezultat ni skladen s schema v1

### Minimalni proof / acceptance check

- rezultat validira proti schema v1
- `incomingTexts.length === 0`
- `fragments.length === 0`
- `insertions.length === 0`

## addIncomingText(title?, body)

### Namen

Doda nov vhodni tekst v manifest in ga pripravi za nadaljnjo obdelavo.

### Input

- `title?: string`
- `body: string`

### Output

- nov `IncomingText`
- posodobljen manifest

### Spremeni entitete

- doda en `IncomingText`
- sama operacija ne zapisuje vsebine na filesystem; to naredi repository/persistence plast, ki materializira `body` na `sourcePath`

### Dovoljeni statusni prehodi

- nov zapis se ustvari v statusu `new`

### Failure cases

- `title` je prazen, ce implementacija to prepove
- `body` je prazen ali whitespace-only
- ni mogoce ustvariti stabilnega `sourcePath` ali ekvivalentne lokalne reference
- ustvarjeni zapis krsi schema v1

### Minimalni proof / acceptance check

- v manifestu obstaja nov `IncomingText`
- `status === "new"`
- `sourcePath` je ne-prazen string
- `title` in vhodni vir sta sledljiva
- nov `IncomingText` se ustvari brez povezanih `Fragment`
- ce klic poteka prek repository capture toka, `body` obstaja kot lokalna datoteka na `sourcePath`

## startProcessingIncoming(incomingId)

### Namen

Premakne `IncomingText` iz stanja `new` v aktivno obdelavo.

### Input

- `incomingId: string`

### Output

- posodobljen `IncomingText`
- posodobljen manifest

### Spremeni entitete

- spremeni status enega `IncomingText`

### Dovoljeni statusni prehodi

- `new -> processing`

### Failure cases

- `incomingId` ne obstaja
- `IncomingText` ni v statusu `new`
- ciljni prehod bi krsil invariants

### Minimalni proof / acceptance check

- tocno en `IncomingText` spremeni status v `processing`
- nobena druga entiteta se ne spremeni

## createFragmentFromIncoming(incomingId, body)

### Namen

Iz obstojecega `IncomingText` ustvari delovni `Fragment`.

### Input

- `incomingId: string`
- `body: string`

### Output

- nov `Fragment`
- posodobljen manifest

### Spremeni entitete

- doda en `Fragment`
- ne spremeni `IncomingText.status`; status `used` je rezerviran za vhodni vir z dejansko insertion sledjo

### Dovoljeni statusni prehodi

- `IncomingText` mora biti v `processing` ali `used`
- ta operacija ne izvaja statusnega prehoda na `IncomingText`
- `Fragment` se vedno ustvari kot `draft`

### Failure cases

- `incomingId` ne obstaja
- `IncomingText` je `archived`
- `IncomingText` je `new`; predhodno je potreben `startProcessingIncoming`
- `body` je prazen ali whitespace-only
- ustvarjeni `Fragment` ne kaze na veljaven `IncomingText`

### Minimalni proof / acceptance check

- v manifestu obstaja nov `Fragment`
- `Fragment.incomingTextId === incomingId`
- `Fragment.status === "draft"`
- `Fragment.text` je ne-prazen string

## insertFragmentIntoChapter(fragmentId, targetChapterPath)

### Namen

Zabelezi, da je `Fragment` vstavljen v ciljno poglavje aktivne knjige.

### Input

- `fragmentId: string`
- `targetChapterPath: string`

### Output

- nov `Insertion`
- posodobljen `Fragment`
- po potrebi posodobljen povezani `IncomingText`
- posodobljen manifest

### Spremeni entitete

- doda en `Insertion`
- spremeni `Fragment.status`
- lahko spremeni status povezanega `IncomingText`

### Dovoljeni statusni prehodi

- `Fragment: draft -> inserted`
- `IncomingText: processing -> used`, ce je to prva insertion sled za ta vhodni vir
- `IncomingText` lahko ostane `used`, ce vhodni vir insertion sled ze ima

### Failure cases

- `fragmentId` ne obstaja
- `Fragment` ni v statusu `draft`
- `targetChapterPath` je prazen ali whitespace-only
- `targetChapterPath` krsi path pravila iz model contracta
- `Insertion.fragmentId` ne bi kazal na veljaven `Fragment`
- povezani `IncomingText` je `new`
- povezani `IncomingText` je `archived`

### Minimalni proof / acceptance check

- obstaja nov `Insertion` z ne-praznim `targetChapterPath`
- `Fragment.status === "inserted"`
- novi `Insertion.fragmentId === fragmentId`
- povezani `IncomingText.status === "used"`

## archiveIncoming(incomingId)

### Namen

Arhivira `IncomingText`, ko aktivna obdelava ni vec potrebna.

### Input

- `incomingId: string`

### Output

- posodobljen `IncomingText`
- posodobljen manifest

### Spremeni entitete

- spremeni status enega `IncomingText`

### Dovoljeni statusni prehodi

- `new -> archived`
- `processing -> archived`
- `used -> archived`

### Failure cases

- `incomingId` ne obstaja
- `IncomingText` je ze `archived`
- `IncomingText` ima povezani `Fragment` s statusom `draft`
- arhiviranje bi krsilo sledljivost, ki jo zahteva implementacija

### Minimalni proof / acceptance check

- ciljni `IncomingText.status === "archived"`
- relacije `Fragment` in `Insertion` ostanejo nespremenjene

## archiveFragment(fragmentId)

### Namen

Arhivira `Fragment`, kadar ni vec del aktivnega uredniskega toka.

### Input

- `fragmentId: string`

### Output

- posodobljen `Fragment`
- posodobljen manifest

### Spremeni entitete

- spremeni status enega `Fragment`

### Dovoljeni statusni prehodi

- `draft -> archived`
- `inserted -> archived`

### Failure cases

- `fragmentId` ne obstaja
- `Fragment` je ze `archived`
- prehod iz `archived` v drugo stanje

### Minimalni proof / acceptance check

- ciljni `Fragment.status === "archived"`
- ce obstaja povezan `Insertion`, ta ostane nespremenjen kot dokazna sled

## updateIncomingText(incomingId, { title?, note? })

### Namen

Posodobi meta-podatke vhodnega teksta (obnova odlomka / preimenovanje vira). Operacija ne spreminja statusa in ne premika filesystem `sourcePath`; samo `title` in `note` se lahko spremenita. `undefined` pomeni "pusti pri miru", `null` pomeni "odstrani polje", ne-prazn string pomeni "nastavi novo vrednost".

### Input

- `incomingId: string`
- `title?: string | null`
- `note?: string | null`

### Output

- posodobljen `IncomingText`
- posodobljen manifest

### Spremeni entitete

- spremeni `title` in/ali `note` enega `IncomingText`

### Dovoljeni statusni prehodi

- ni statusnih prehodov; operacija ohrani trenutni status

### Failure cases

- `incomingId` ne obstaja
- podan `title` je prazen ali whitespace-only
- rezultat krsi schema ali invariante

### Minimalni proof / acceptance check

- ciljni `IncomingText` ima posodobljen `title`/`note`
- status ostane nespremenjen
- manifest ostane veljaven snapshot

## updateFragment(fragmentId, { text?, note? })

### Namen

Posodobi delovni odlomek (obnova teksta). Operacija ne spreminja statusa; lahko spremeni `text` (obvezen ne-prazen, ce je podan) in `note`. `undefined` pomeni "pusti pri miru", `null` pomeni "odstrani polje".

### Input

- `fragmentId: string`
- `title?: string | null`
- `text?: string`
- `note?: string | null`

### Output

- posodobljen `Fragment`
- posodobljen manifest

### Spremeni entitete

- spremeni `text` in/ali `note` enega `Fragment`

### Dovoljeni statusni prehodi

- ni statusnih prehodov; operacija ohrani trenutni status

### Failure cases

- `fragmentId` ne obstaja
- podan `text` je prazen ali whitespace-only
- rezultat krsi schema ali invariante

### Minimalni proof / acceptance check

- ciljni `Fragment` ima posodobljen `text`/`note`
- status ostane nespremenjen
- manifest ostane veljaven snapshot

## updateInsertion(insertionId, { targetChapterPath?, positionNote?, note? })

### Namen

Posodobi insertion sled (preimenovanje/obnova ciljnega mesta). Operacija ne spreminja statusa pripadajocega `Fragment`; spremeni lahko `targetChapterPath` (obvezen ne-prazen relativni path, ce je podan), `positionNote` in `note`. `undefined` pomeni "pusti pri miru", `null` pomeni "odstrani polje".

### Input

- `insertionId: string`
- `targetChapterPath?: string`
- `positionNote?: string | null`
- `note?: string | null`

### Output

- posodobljen `Insertion`
- posodobljen manifest

### Spremeni entitete

- spremeni `targetChapterPath`, `positionNote` in/ali `note` enega `Insertion`

### Dovoljeni statusni prehodi

- ni statusnih prehodov; operacija ohrani status odlomka in vira

### Failure cases

- `insertionId` ne obstaja
- podan `targetChapterPath` je prazen ali whitespace-only
- podan `targetChapterPath` je absoluten ali vsebuje traversal segmente (preverjeno prek validacije ne `nextManifest`)
- rezultat krsi schema ali invariante

### Minimalni proof / acceptance check

- ciljni `Insertion` ima posodobljen `targetChapterPath`/`positionNote`/`note`
- pripadajoci `Fragment` in `IncomingText` ohranita status
- manifest ostane veljaven snapshot

## addConcept({ label, note? })

### Namen

Ustvari nov `Concept` v manifestu, na katerega se lahko sklicujejo `Fragment.conceptIds`. To je prvi korak k medsebojno povezanim izračunom: fragmenti se lahko grupirajo po konceptih.

### Input

- `label: string` (obvezen, ne-prazen)
- `note?: string`

### Output

- nov `Concept`
- posodobljen manifest

### Spremeni entitete

- doda en `Concept` v zbirko `concepts`

### Dovoljeni statusni prehodi

- ni statusnih prehodov

### Failure cases

- `label` je prazen ali whitespace-only
- rezultat krsi schema ali invariante

### Minimalni proof / acceptance check

- v manifestu obstaja nov `Concept` z unikatenim `id` (`concept-NNNN`) in `label`
- manifest ostane veljaven snapshot

## updateFragment (razsirjen)

`updateFragment` zdaj sprejema tudi `conceptIds?: string[] | null` — polni seznam konceptov, ki naj bodo pripisani odlomku. `undefined` = pusti pri miru, `null` = pocisti, array = nastavi. Vsak id mora kazati na obstojec `Concept` (preverjeno prek validacije).

## getConcepts / getAnalysisSource / getOverview (read-only)

Analiticni pogledi, ki izracunajo medsebojne povezave med entitetami:

- `getConcepts()` — seznam konceptov z `fragmentCount` (koliko odlomkov uporablja vsak koncept).
- `getAnalysisSource()` — per-vir: `fragmentCount`, `draftCount`, `insertedCount`, `archivedCount`.
- `getOverview()` — knjizni agregat: `incomingTotal`, `fragmentTotal`, `insertionTotal`, `conceptTotal`, `chapters` (ciljna poglavja s stevci vstavitev).

Te operacije so read-only; ne spreminjajo manifesta.

## suggestFragment(text)

### Namen

Opcijska LLM-naslovana pomoc: iz danega odlomka predlaga `title` (naslov) in `concepts` (koncepte). Rezultat je predlog — nikoli se samodejno ne zapise v manifest; uporabnik ga potrdi v UI. To je "medsebojna komputacija" med LLM in WorkbenchManifestom.

### Input

- `text: string` (obvezen, ne-prazen)

### Output

- `{ ok: true, title?, concepts: string[] }` — `title` je opcijski, `concepts` je seznam (max 5).

### Spremeni entitete

- nobene; operacija je read-only (predlog se ne zapise)

### Failure cases

- `text` je prazen → 400
- model/dostop ni dosegljiv → 502 (gracilni degradacija, workbench se nikoli ne blokira)

### Minimalni proof / acceptance check

- veljaven tekst vrne `{ ok: true, ... }`
- nedosegljiv model vrne `{ ok: false, error }` z 502, ne napake serverja

## createFragmentFromIncoming (razsirjen)

`createFragmentFromIncoming` zdaj sprejema opcijski `{ title?, conceptIds? }` — tako se fragment lahko ustvari ze z naslovom in koncepti. `conceptIds` se preverijo proti obstojecem Conceptom prek validacije.

## semantic indexFragments / search (read-only, opcijsko)

Medsebojna komputecija s Smisel Qdrant RAG-korpusom. Fragmenti se vektorizirajo (Ollama `bge-m3`) in indeksirajo v Qdrant zbirko `workbench_fragments`; nato se jih da semanticno iskati po vsebini.

- `POST /api/semantic/index-fragments` — vektorizira vse fragmente in jih upsertira v Qdrant.
- `POST /api/semantic/search` — body `{ query, limit? }` → vektorizira poizvedbo, isce po Qdrant, vrne `{ fragmentId, title, text, score }[]`.

Obe operaciji sta **gracilno degradabilni**: ko Ollama ali Qdrant nista dosegljiva, vrneta `{ ok: false }` z 502 in nikoli ne blokirata workbencha. To je edina povezava Atmavictu do zunanjega vektorskega indeksa (isti Qdrant, ki ga Smisel ze uporablja).

## validateManifest(manifest)
<!-- ⊙ KURA @rez σ 3743 (5. 11. 2026 02:53:14Z): ⟨PADC-POGODBE-GLAVE ×5⟩ — mehanski dvojnik glave ×4 odstranjen (5 zaporednih identičnih glav → 1), telo bajt-isto nedotaknjeno ⊙ ⟨NE-BRIŠI⟩ 24 ∧ KORENINA 0.2 -->

### Namen

Preveri, ali je trenutni snapshot `WorkbenchManifest` skladen s schema, relacijami, trenutno statusno skladnostjo in invariants.

### Input

- `manifest: WorkbenchManifest`

### Output

- validacijski rezultat z vsaj:
  - `isValid: boolean`
  - `errors: array`

### Spremeni entitete

- nobene; operacija je read-only

### Dovoljeni statusni prehodi

- ni statusnih prehodov; funkcija preverja samo snapshot

### Failure cases

- schema shape ni veljaven
- manjkajoci ali podvojeni `id`
- `Fragment.incomingTextId` ne kaze na obstoječ `IncomingText`
- `Insertion.fragmentId` ne kaze na obstoječ `Fragment`
- `Fragment.status === "inserted"` brez ustreznega `Insertion`
- `Fragment.status === "draft"` z obstojeco `Insertion` sledjo
- `IncomingText.status === "used"` brez vsaj ene insertion sledi prek povezanega `Fragment`
- `IncomingText.status === "new"` s povezanim `Fragment`
- `IncomingText.status === "archived"` s povezanim `Fragment.status === "draft"`

### Minimalni proof / acceptance check

- veljaven manifest vrne `isValid === true`
- neveljaven manifest vrne `isValid === false`
- `errors` jasno opisujejo schema, relacijske ali invariant napake snapshota

## validateManifestTransition(previousManifest, nextManifest)

### Namen

Preveri, ali je prehod iz `previousManifest` v `nextManifest` skladen z dovoljenimi statusnimi prehodi in ali `nextManifest` po spremembi ostane veljaven snapshot.

### Input

- `previousManifest: WorkbenchManifest`
- `nextManifest: WorkbenchManifest`

### Output

- validacijski rezultat z vsaj:
  - `isValid: boolean`
  - `errors: array`

### Spremeni entitete

- nobene; operacija je read-only

### Dovoljeni statusni prehodi

- preveri samo prehode, ki jih dovoljuje model contract
- ne sme dovoliti prehoda, ki pusti `nextManifest` v neveljavnem stanju

### Failure cases

- `IncomingText` ali `Fragment` izvede prepovedan statusni prehod
- prehod ustvari relacijsko nekonsistenten `nextManifest`
- `nextManifest` po prehodu ne validira kot veljaven snapshot

### Minimalni proof / acceptance check

- dovoljen prehod vrne `isValid === true`
- prepovedan prehod vrne `isValid === false`
- `errors` jasno opisujejo, kateri prehod ni dovoljen

## Operativni vrstni red

Minimalni pricakovani tok je:

1. `createEmptyManifest()`
2. `addIncomingText(title, body)`
3. `startProcessingIncoming(incomingId)`
4. `createFragmentFromIncoming(incomingId, body)`
5. `insertFragmentIntoChapter(fragmentId, targetChapterPath)`
6. `validateManifest(manifest)`
7. `validateManifestTransition(previousManifest, nextManifest)` za operacije, ki spreminjajo statuse

V `addIncomingText(title, body)` je prazen `title` dovoljen, prazen ali whitespace-only `body` pa prepovedan (napaka operacije).

Arhiviranje je dopolnilna operacija po zakljucku aktivne uporabe.

## bulkInsert(insertions)

### Namen
Vstavi več fragmentov v poglavja aktivne knjige v enem atomskem poskušku — vsak fragment preide `draft → inserted`, povezani vhodni viri `processing → used`.

### Input
- `insertions: { fragmentId: string; targetChapterPath: string }[]`

### Output
- posodobljeni manifest z novimi `Insertion` zapisi

### Spremeni entitete
- doda en `Insertion` na vsak vhodni `fragmentId`
- posodobi status vsakega `Fragment` na `inserted`
- posodobi status vsakega povezane `IncomingText` na `used`

### Dovoljeni statusni prehodi
- vsak `Fragment`: `draft → inserted`
- vsak `IncomingText`: `processing → used` (le kadar vsaj eden fragment iz tega vira prevzete)

### Failure cases
- kateri koli `fragmentId` ne kaze na obstoječ `Fragment`
- kateri koli `Fragment` ni v statusu `draft`
- podvojen `fragmentId` (en fragment se ne sme vstavljati dvakrat)
- kateri koli `targetChapterPath` prazen ali whitespace-only
- kateri koli `targetChapterPath` izveni dovoljenega root prostora aktivne knjige
- rezultat krši schema v1 (npr. fragment `inserted` brez ustreznega `Insertion`)

### Minimalni proof / acceptance check
- vsak vhodni `fragmentId` dobije ustrezen `Insertion`
- vsi vhodni `Fragment` imajo status `inserted`
- povezani `IncomingText` imajo status `used`
- `validateManifest(result.manifest).isValid === true`
- atomskost: kadar kateri koli vhod ni veljaven, manifest ostaja nespremenjen

## Matrika operacija × entiteta (plastificirano)

Vsaka vrstica: operacija, zelena ploskev = spremeni, read-only = samo bere. Statusne spremembe sme sprožiti samo vrstica z "prehod".

| Operacija | IncomingText | Fragment | Insertion | Concept |
|---|---|---|---|---|
| `createEmptyManifest` | ustvari | ustvari | ustvari | — |
| `addIncomingText` | + nov (`new`) | — | — | — |
| `startProcessingIncoming` | `new → processing` | — | — | — |
| `createFragmentFromIncoming` | bere | + nov (`draft`) | — | — |
| `insertFragmentIntoChapter` | `processing → used` | `draft → inserted` | + nov | — |
| `bulkInsert` | `processing → used` | `draft → inserted` | + N novih (atomsko, ali vse ali nič) | — |
| `archiveIncoming` | → `archived` | bere | — | — |
| `archiveFragment` | bere | → `archived` | — | — |
| `updateIncomingText` | polja, brez prehoda | — | — | — |
| `updateFragment` | — | polja/`conceptIds`, brez prehoda | — | bere |
| `updateInsertion` | — | — | polja, brez prehoda | — |
| `addConcept` | — | — | — | + nov |
| `validateManifest` | bere | bere | bere | bere |
| `validateManifestTransition` | bere prehod | bere prehod | bere | bere |

Pravila matrike, ki jih pogodba zaklene:
- Vsak statusni prehod gre skozi `ALLOWED_*_TRANSITIONS`; drugega prehoda ni.
- Atomskost: `bulkInsert` validira vse vnose PRED prvim pisanjem; napaka = manifest nespremenjen.
- Read-only operaciji ne ustvarita entitet: `validateManifest`, `validateManifestTransition`.
- `update*` ne sme spremeniti statusa — samo `insert*/archive*/startProcessing/bulkInsert` ga.

