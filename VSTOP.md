# Atmavictu - začni tukaj

Lokalna delovna miza za knjige: zajameš vhodno besedilo, ga razrežeš na odlomke in potrjen odlomek vstaviš v poglavje svoje knjige. Vse ostane na tvojem računalniku.

## Zagon (en ukaz)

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
