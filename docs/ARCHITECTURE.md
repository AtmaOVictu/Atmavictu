/**
 * VBL LICENSE — VERIFICATION BEFORE ASSERTION LICENSE
 * Version 0.1460 × 10⁴ · November 0.3 × 10¹, 0.2026 × 10⁴
 * © 0.2026 × 10⁴ Luka Pintarič. All rights reserved beyond the grants below.
 * See LICENSE.md for the full license text.
 */

# Atmavictu Architecture

## Namen

Atmavictu je Book Workbench za tok `vir -> obdelava -> knjiga`. V tej fazi je prioriteta contract, ne izvedba.

## Trije prostori

### Knjiznica

Levi prostor je knjiznica lokalnih virov. Tu se hrani pregled nad vhodnimi besedili, datotekami in delovnimi enotami, ki se lahko kasneje uporabijo v knjigi.

Knjiznica ni sama knjiga in ni manifest odnosov. Je primarni filesystem pogled nad gradivom.

### Aktivna knjiga

Srednji prostor je aktivna knjiga. Tu obstajajo poglavja, ciljna struktura in mesta, kamor se lahko vstavi potrjen odlomek.

Aktivna knjiga je cilj uredniskega dela. Ne hrani sama po sebi celotne sledljivosti izvora; to odgovornost nosi manifest.

### Vhodni tekst

Desni prostor je vhodni tekst. To je surovi ali delovno pripravljeni zapis, iz katerega se izlocijo fragmenti za nadaljnjo obdelavo.

Vhodni tekst ni isto kot knjiznica kot celota in ni isto kot knjizni rezultat. Je delovni vir za ekstrakcijo, rez in urednisko odlocitev.

## Lokalni manifest pristop

Atmavictu uporablja lokalni manifest kot trajni zapis odnosov med:

- vhodnim tekstom
- izpeljanim fragmentom
- odlocitvijo o vstavitvi
- ciljnim poglavjem v knjigi

Manifest obstaja zato, da je sled `IncomingText -> Fragment -> Insertion -> targetChapterPath` deterministicka, preverljiva in neodvisna od trenutnega UI stanja.

## Filesystem tekst proti manifestu odnosov

Filesystem hrani besedila, osnutke in knjizne datoteke. To je plast vsebine.

Manifest ne hrani nujno vseh vsebin, ampak hrani odnose, identitete in minimalne odlocitve, ki povezejo:

- kateri vhodni tekst je bil uporabljen
- kateri fragment je bil izlocen
- kam je bil fragment vstavljen

To locuje:

- tekst kot material na disku
- manifest kot dokazno-relacijski contract

## Meja med plastmi

### Model

Najprej se zaklene contract: schema, identitete, statusi in relacije.

### Service plast

Sele nato pride service plast, ki zna:

- naloziti manifest
- validirati statusne prehode
- ustvariti fragment
- zapisati insertion sled

### UI

UI sele uporablja service plast. UI ne sme biti izvor resnice za relacije; velja notarsko pravilo (spodaj).

## Notarsko pravilo: verify kot edini arbiter

Pravilo ima eno samo merilo in je zato preverljivo (se lahko zlomi, torej lahko tudi ščiti; pravilo, ki se ne more zlomiti, ne ščiti ničesar):

```
S    = množica vseh sprememb stanja projekta
V    = podmnožica sprememb, ki jih `verify` vidi (manifest + hash-verige)
A(s) = "s je avtoritativna"

A(s)  <=>  s ∈ V        (resnica je natanko tisto, kar verify vidi; kar ne vidi, ne šteje)
```

Hash-veriga (append-only) definira V:

```
H_0 = SHA256("ATMA-GENESIS")
H_i = SHA256(H_{i-1} || payload_i)
verify = PASS  <=>  ∀ i ∈ {1..n}:  H_i == SHA256(H_{i-1} || p_i)
```

Cena preverjanja je O(n) na verigo, en sam deterministični prehod: ista stanja fajlov dajo vedno isti rezultat na vsakem stroju.

Tok pisanja je enosmeren:

```
UI --ukaz--> Service (CLI) --write--> Manifest/Veriga --read--> UI
```

Dovoljeni pisci projektnih shramov so samo service plast: W ⊆ Service, UI ∉ W za projektne shrambe. UI sme pisati samo deklarirane app-lokalne fajle (`atma-nastavitve.json`, `atma-gui.err.log`), vsaka s shemo in validacijo ob nalaganju.

Kill-test (ni skritega stanja):

```
s preživi kill + restart  <=>  s ∈ V
```

### Zakaj tako (in zakaj ne)

- Da: pravilo je falsifikabilno (lahko se zlomi, zato lahko ščiti); arbiter je edini in odločljiv v O(n) brez interpretacije; UI ostane osnutek (draft), nikoli arhiv.
- Ne / omejitve: verify preverja celovitost, ne semantiko (PASS pomeni "veriga cela", ne "odločitev dobra"); app-lokalno stanje UI je izvzeto po deklaraciji; vsak klik, ki odloča, mora takoj zapisati prek service plasti (sinhrona pisava stane čas).

### Tauri ali backend plast

Desktop ali backend integracija pride sele po zaklenjenem modelu in service contractu. Ta plast ne definira domenskega modela, ampak ga izvaja.

## Pravilo

Najprej contract, potem izvedba.
