/* Iskanje nasprotja · 1/3 : nasprotje kot igrača
   Poveži vsak pojem z njegovim nasprotjem; klik velja v obeh smereh. */

(function () {
  var PARI = [
    { a: "kip", b: "telo" },
    { a: "spomin", b: "izmera" },
    { a: "molk", b: "berba" },
    { a: "ugibanje", b: "preverba" },
    { a: "laž", b: "dokaz" },
    { a: "sklep", b: "prehod" }
  ];
  var PARI_DESNO = ["izmera", "telo", "dokaz", "prehod", "berba", "preverba"];

  function zacetek(prostor, domov) {
    var izbranLevi = null;
    var izbranaDesna = null;
    var najdeni = [];
    var zmote = 0;

    function presoji(leva, desna) {
      if (PARI[leva].b === desna) {
        najdeni = najdeni.concat([leva]);
        izbranLevi = null; izbranaDesna = null;
        izris();
      } else {
        zmote += 1;
        izbranLevi = null; izbranaDesna = null;
        izris(true);
      }
    }

    function izris(zmota) {
      Igre.prazno(prostor);
      if (najdeni.length === PARI.length) {
        Igre.zabelezi("tehtnica", { izmera: zmote, tekst: zmote + " zmot" });
        var naj = Igre.najboljsa("tehtnica", false);
        var izmeraVrstica = Igre.odstavek("izmera",
          "izmera: " + zmote + " zmot" + (naj ? " · najboljša: " + naj.izmera + " zmot" : ""));
        Igre.zakljucnaPlosca(prostor, domov, "Tehtnica se iztehta",
          "Zakon kazalcev: vsaka posebnost ima vsak kazalec v smeri svojega nasprotja. " +
          "Pojem, ki nima nasprotja, nima kam peljati: stoji kot kip. Nasprotje ni sovražnik pojma, je njegov edini kompas.",
          izmeraVrstica);
        return;
      }
      var glava = Igre.okvir("igra-glava", [
        Igre.glava(2, "igra-naslov", "Tehtnica"),
        Igre.odstavek("navodilo", "Poveži vsak pojem z njegovim nasprotjem. Klik velja v katerikoli smeri. " +
          (zmota ? "Ta par se ne iztehta, poskusi drugače." : ""))
      ]);
      prostor.appendChild(glava);
      var stevec = Igre.oznaka("stevec", najdeni.length + "/" + PARI.length);
      var domovGumb = Igre.gumb("gumb-domov", "Domov", function () { domov(); });
      prostor.appendChild(Igre.okvir("igra-vrhnja", [stevec, domovGumb]));

      var mreza = Igre.okvir("tehtnica-mreza", null);
      var levi = Igre.okvir("tehtnica-stolpec", null);
      var desni = Igre.okvir("tehtnica-stolpec", null);
      for (var i = 0; i < PARI.length; i++) {
        (function (i) {
          var najden = najdeni.indexOf(i) !== -1;
          var b = Igre.gumb(najden ? "par-gumb najden" : "par-gumb", PARI[i].a, function () {
            if (najdeni.indexOf(i) !== -1) return;
            if (izbranaDesna !== null) presoji(i, izbranaDesna);
            else { izbranLevi = i; izris(); }
          });
          b.disabled = najden;
          levi.appendChild(b);
        })(i);
      }
      for (var j = 0; j < PARI_DESNO.length; j++) {
        (function (j) {
          var beseda = PARI_DESNO[j];
          var porabljen = false;
          for (var m = 0; m < PARI.length; m++) {
            if (PARI[m].b === beseda && najdeni.indexOf(m) !== -1) porabljen = true;
          }
          var b = Igre.gumb(porabljen ? "par-gumb najden" : "par-gumb", beseda, function () {
            if (porabljen) return;
            if (izbranLevi !== null) presoji(izbranLevi, beseda);
            else { izbranaDesna = beseda; izris(); }
          });
          b.disabled = porabljen;
          desni.appendChild(b);
        })(j);
      }
      mreza.appendChild(levi);
      mreza.appendChild(desni);
      prostor.appendChild(mreza);
    }

    izris(false);
  }

  Igre.dodaj({
    id: "tehtnica",
    naslov: "Tehtnica",
    znak: "∅ ⇌ ∆",
    vrsta: "igra",
    smerIzmere: "manjse",
    opis: "Nasprotje kot igrača: poveži vsak pojem z njegovim nasprotjem, dokler se tehtnica ne iztehta.",
    zacetek: zacetek
  });
})();
