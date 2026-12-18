# Atmavictu - začni tukaj

Lokalna delovna miza za knjige: zajameš vhodno besedilo, ga razrežeš na odlomke in potrjen odlomek vstaviš v poglavje svoje knjige. Vse ostane na tvojem računalniku.

## Zagon (ena sama datoteka za dvoklik)

**Klikni:** [atma-app.cmd](atma-app.cmd)  -  edina datoteka, ki jo potrebuješ. Odpre python kontrolno okno (`atma-gui.py`), ki preveri verigo, zažene lokalni API in odpre aplikacijo (exe ali brskalnik).

```
atma-app.cmd                 (projekt = trenutna mapa)
atma-app.cmd C:\moj\projekt
```

Ob zagonu se licenca in veriga projekta preverita samodejno; če je kaj narobe, to izpiše po človeško.

## Kaj lahko narediš zdaj - en primer

1. Odpri `http://127.0.0.1:4173`
2. Zajemi besedilo (npr. vsebino kakega dokumenta)
3. Razreži ga na odlomke
4. Potrdi odlomek in ga vstavi v poglavje knjige
5. Ob vsakem koraku vidiš, ali je vse v redu

## Tvoji podatki

- Vse je lokalno: manifest `book.workbench.json` v mapi projekta
- Nič ne gre na internet
- Vsaka sprememba je zapisana v verigi - nič se ne izgubi
- Kadarkoli lahko izvoziš backup (bundle) projekta

## Licenca

Vse v tem repozitoriju je pod licenco VBL - preberi `LICENSE.md`. Kratko: prosto uporabljaš, citiraš in gradiš naprej; licenca in avtorstvo potujeta s vsako kopijo.

## Pomoč (če kaj ne veš)

```
node build/src/atmaCli.js show <projekt>     # prikaže stanje projekta
node build/src/atmaCli.js verify <projekt>   # preveri, ali je vse skladno
```

## Namizna aplikacija proti brskalniku

`atma-app.cmd` najprej poskusi zagnati **namizno aplikacijo** `src-tauri\target\release\atmavictu.exe`  -  to je pravi lokalni program: celoten vmesnik je vgrajen v exe (ni brskalnika, ni strežnika, ni interneta), podatki pa ostanejo v mapi projekta. Če exeja ni (ni zgrajen), odpre brskalnik na `http://127.0.0.1:4173` prek lokalnega API strežnika  -  takrat je aplikacija vidna tudi v brskalniku, a vedno samo na tvojem računalniku.

Zagon namizne aplikacije ročno:

```
src-tauri\target\release\atmavictu.exe
```

## Revizija (VBL case ledger)

V aplikaciji odpri razdelek **VBL / Case ledger**: vsaka trditev (claim) je primer (case), nanj pripneš dokaze (evidence), nato zapišeš **neodvisno revizijo** (reviewer ≠ executor, rezultat SUPPORTED / DISPUTED / INCONCLUSIVE, obseg in ugotovitve) in akcije (OPEN/DONE). V namizni aplikaciji revizija teče prek nativnih ukazov exeja  -  brez strežnika in brez omrežja; vsak dogodek se zapiše v verigo primera in ostane preverljiv.
