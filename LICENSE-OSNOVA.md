# LICENSE-OSNOVA - gojišče (ward: ai stem cells)

Osnova igre "gojišče" (angleško ward): zaščiten lokalni prostor, kjer iz osnovnih
celic logike grajimo pravila in poteze. Brez AI, brez strežnika, brez zunanjega omrežja.

## Kaj je celica

Celica je najmanjši del logike: trditev, pogoj, posledica, dokaz, pravilo, poteza,
veriga, hash. Celice so zapečatene v tej osnovi; vsaka poteza sme uporabljati samo
te celice.

## Kaj je poteza

Poteza sestavi pravilo iz izbranih celic in besedila pravila. Zapiše se v
`igra.jsonl` v projektni mapi kot hash-vezana vrstica (previousHash + hash).
Če poteza vsebuje celico "dokaz", mora polje `dokaz` vsebovati hash obstoječe
poteze iz iste verige (sklepanje na prejšnje poteze).

## Strojno berljiv del (aplikacija ga bere pri vsaki potezi)

```json
{
  "osnova": "gojišće-ward-ai-stem-cells",
  "verzija": 2,
  "celice": ["trditev", "pogoj", "posledica", "dokaz", "pravilo", "poteza", "veriga", "hash"],
  "pravila": {
    "poteza_rabiti_celice": ["pogoj", "posledica"],
    "poteza_najvec_celic": 6,
    "pravilo_najvec_znakov": 500,
    "veriga_datoteka": "igra.jsonl",
    "dokaz_mora_biti_v_verigi": true,
    "zacetni_hash": "0000000000000000000000000000000000000000000000000000000000000000"
  }
}
```

## Pečat

Ta datoteka je navedena v LICENSE-MANIFEST in jo veriga preverja ob vsakem zagonu
(skupaj z vsemi LICENSE* datotekami). Če se osnova spremeni brez novega pečata,
je to napaka verige, ne tiha sprememba.
