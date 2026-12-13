# Okvir ( faza 1 ) · BERI

Okvir okna : PySide6, MVC ⊙ faza 1 @canvas simulator-nacrt-faz ( v peskovniku :
`canvases/simulator-nacrt-faz` ). Ena roka drži korpus ( logika/ ), druga okno
( okvir/ ) ; med njima stori `okvir/vmesnik.py`, edina skupna točka ⊙ ⟨DVOJE-ROK⟩ 2432.

## Zahteva ( verzija zaklenjena )

- `PySide6==6.x` ( kritika ( a ) @canvas : večji posodobitvi Qt prelomita gradnjo,
  zato verzija zaklenjena na glavno vejo 6 ).
- Namestitev : `pip install PySide6`
- Licenca PySide6 = LGPLv3 ( meja uporabe orodja, ⟨ne⟩ gradivo ⊙ PAR.23 ) ;
  telo korpusa ostane lastnina.

## Zagon pri ⟡ ( Windows, iz korena repa )

```
py -m okvir.okno
```

Prikaže se eno glavno okno : meni Igre ⌇ Simulator ⌇ Domov ∧ plosča.
Klik ⭢ ukaz ⭢ dogodek ⭢ plosča ; korpus ⟨ne⟩ vidi zaslona, okvir ⟨ne⟩ ve za korpus.

## Semantika ( pomen teles ⊙ ukaz ⟡ »posodobiti semantiko vsepovsod kjer je smiselno« )

- Ukaz ⭢ dogodek : edina skupna točka obeh rok ⊙ ⟨DVOJE-ROK⟩ 2432 ; okvir nikoli
  ⟨ne⟩ tipka v korpus neposredno, korpus nikoli ⟨ne⟩ vidi zaslona.
- Register oken : vsako okno svojo vrstico isti dih, okno brez registracije =
  skrito okno ⊙ ZETEV-OKEN @σ 9190.
- Pomen oken : domov = dom ( prva plosča, od tod se odpirajo igre ∧ simulator ) ⌇
  igre = telesa iger ( faza 2, izpeljava ob delu ⊙ ⟨PAR-BREZ-DELA⟩ ) ⌇
  simulator = simulator glave ( faza 3 : semantike ∅ ⌇ ∇∞ ⌇ π ⌇ »v glavi«
  @canvas simulator-nacrt-faz, sanja ⟡ VERBATIM »sanjam da zmore simulirati kar
  imam v glavi.« @σ 9208 ).

## Preizkusi ( brez zaslona, brez PySide6 )

```
python3 -m unittest discover -s testi -v
```

Preizkusi tečejo z maketo ( zapisuje dogodke, ⟨ne⟩ riše ) ⊙ korak ( 4 ) @canvas.
Izmera ločitve : uvoz PySide po `logika/` ∧ po `vmesnik.py` ×0 ⊢.

## Meja ⚠ ( poštena )

- Okvir se pečata šele po zagonu pri ⟡ ( potrditev zaslona = roka ⟡ ) ⊙ kritika ( c ).
- Faza 2 prinese igre ( adapter plosče ) ; faza 3 simulator ; ta okvir je
  najmanjši možen ( vsak gumb danes = dolg jutri ⊙ mnenje @canvas ).
