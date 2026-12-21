"""Adicije : dopolnila, ki jih aplikacija zazna sama.

Pogodba vsake adicije ( vsak modul v tej mapi ) :

- IME : identiteta adicije ( niz ),
- NASLOV : naslov plošče v meniju ( niz ),
- OPIS : ena poved pomena ( niz ),
- POSTAVKE() : seznam razlag ; vsaka postavka je slovar s ključi
  stevilka, naslov, razlaga, formula ( formula je neobvezna ),
- VADNICA() : seznam vprašanj ; vsako vprašanje je slovar s ključi
  stopnica, vprasanje, moznosti ( seznam nizov ), odgovor ( mesto
  pravilne možnosti, štetje od nič ), razlaga.

Vsak nov modul, ki izpolni pogodbo, se naloži ob naslednjem zagonu :
aplikacija zmore zaganjati adicije, ki danes še niso rojene ( preizkus
TestNovaAdicija v testi/test_vsega.py rodi adicijo v preizkusu in jo
odkrije odkrivalnik ). Odkrivanje je določeno : sortirano po imenu.
"""
