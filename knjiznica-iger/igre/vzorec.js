/* VZOREC NOVE IGRE — skopiraj to datoteko, preimenuj (npr. moja-igra.js),
   spremeni spodnje vrstice in dodaj eno vrstico v index.html:
   <script src="igre/moja-igra.js"></script>
   To je vse. Dom se posodobi sam. */

(function () {
  function zacetek(prostor, domov) {
    Igre.prazno(prostor);
    prostor.appendChild(Igre.okvir("igra-glava", [
      Igre.glava(2, "igra-naslov", "Ime moje igre"),
      Igre.odstavek("navodilo", "Kratek ukaz igralcu.")
    ]));
    prostor.appendChild(Igre.okvir("igra-vrhnja", [
      Igre.oznaka("stevec", "1/1"),
      Igre.gumb("gumb-domov", "Domov", function () { domov(); })
    ]));
    // telo igre: gradi z Igre.okvir, Igre.gumb, Igre.odstavek …
    prostor.appendChild(Igre.odstavek("pripoved", "Tukaj živi igra."));
    prostor.appendChild(Igre.gumb("gumb-naprej", "Zaključi", function () {
      Igre.zakljucnaPlosca(prostor, domov, "Konec", "Lekcija moje igre v enem dihu.");
    }));

    /* Za simulacije uporabljaj uro iz knjižnice (korak, milisekunde):
       var ura = Igre.ura(function () { /* en korak *\/ }, 100);
       ura.zagon();  // ko igra zapusti igralca: ura.ustavi();
       Stanje, ki naj preživi med sejami:
       Igre.shrani("moja-igra", { stevec: 1 });
       var nazaj = Igre.preberi("moja-igra"); */
  }

  Igre.dodaj({
    id: "vzorec",
    naslov: "Vzorec",
    znak: "∅",
    vrsta: "igra",
    opis: "Prazna igra: skopiraj jo (BERI.md) in spremeni v svojo.",
    zacetek: zacetek
  });
})();
