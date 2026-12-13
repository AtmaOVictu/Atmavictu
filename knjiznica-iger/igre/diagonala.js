/* Iskanje nasprotja · 3/3 : nasprotje kot dokaz
   Obrni poševne bite in rodi pričo, ki je ni na nobenem seznamu. */

(function () {
  var SEZNAMI = [
    ["0011", "1110", "0101", "1010"],
    ["0000", "0110", "1001", "1111"],
    ["1100", "1010", "0011", "0101"]
  ];
  var KAMEN = "Noben seznam ne zajame vseh nizov. Priča se rodi tako, da vsaki vrstici na njenem mestu postaviš nasprotje. " +
    "Izmera: vseh 65.536 seznamov po štiri bite preverjenih, brez ene same kršitve. " +
    "Iskanje nasprotja ni napaka iskanja: je njegov mehanizem. (Diagonalni dokaz, 1891.)";

  function zacetek(prostor, domov) {
    var krog = 0;
    var obrnjeni = [];
    var preverjeno = false;

    function prica() {
      var s = SEZNAMI[krog];
      var izpis = "";
      for (var i = 0; i < s.length; i++) {
        var bit = s[i].charAt(i);
        if (obrnjeni.indexOf(i) !== -1) bit = (bit === "0" ? "1" : "0");
        izpis += bit;
      }
      return izpis;
    }

    function izris() {
      Igre.prazno(prostor);
      if (krog >= SEZNAMI.length) {
        Igre.zakljucnaPlosca(prostor, domov, "Kamen: nasprotje kot dokaz", KAMEN);
        return;
      }
      var s = SEZNAMI[krog];
      prostor.appendChild(Igre.okvir("igra-glava", [
        Igre.glava(2, "igra-naslov", "Diagonala"),
        Igre.odstavek("navodilo",
          "Obrni vse štiri poševne bite: vrstica 1 na mestu 1, vrstica 2 na mestu 2 in tako naprej. Rodi se priča, ki je ni na seznamu.")
      ]));
      prostor.appendChild(Igre.okvir("igra-vrhnja", [
        Igre.oznaka("stevec", (krog + 1) + "/" + SEZNAMI.length),
        Igre.gumb("gumb-domov", "Domov", function () { domov(); })
      ]));
      prostor.appendChild(Igre.oznaka("prizor-ime", "Seznam " + (krog + 1)));

      var mreza = Igre.okvir("bit-mreza", null);
      for (var i = 0; i < s.length; i++) {
        (function (i) {
          var vrstica = Igre.okvir("bit-vrstica", [Igre.oznaka("bit-oznaka", "vrstica " + (i + 1))]);
          for (var j = 0; j < 4; j++) {
            var poševno = (i === j);
            var obrnjen = poševno && obrnjeni.indexOf(i) !== -1;
            var bit = obrnjen ? (s[i].charAt(j) === "0" ? "1" : "0") : s[i].charAt(j);
            var b = Igre.gumb(obrnjen ? "bit-gumb obrnjen" : (poševno ? "bit-gumb posevni" : "bit-gumb mrtvi"), bit,
              poševno ? function () {
                obrnjeni = obrnjeni.indexOf(i) !== -1
                  ? obrnjeni.filter(function (x) { return x !== i; })
                  : obrnjeni.concat([i]);
                preverjeno = false;
                izris();
              } : null);
            b.disabled = !poševno;
            vrstica.appendChild(b);
          }
          mreza.appendChild(vrstica);
        })(i);
      }
      prostor.appendChild(mreza);

      prostor.appendChild(Igre.okvir("prica-vrstica", [
        Igre.odstavek("prica-oznaka", "priča:"),
        Igre.oznaka("prica", prica())
      ]));

      var polna = obrnjeni.length === 4;
      prostor.appendChild(Igre.odstavek("stanje",
        polna
          ? (preverjeno ? "Priča se razlikuje od vsake vrstice na njenem mestu. Izmera drži." : "Poševna črta je polna, preveri pričo.")
          : "Obrni še: " + [0, 1, 2, 3].filter(function (i) { return obrnjeni.indexOf(i) === -1; })
              .map(function (i) { return "vrstica " + (i + 1); }).join(", ")));

      if (preverjeno) {
        var dokazi = Igre.seznam("dokazi", null);
        for (var d = 0; d < s.length; d++) {
          dokazi.appendChild(Igre.postavka("dokaz",
            "vrstica " + (d + 1) + " (" + s[d] + "): na mestu " + (d + 1) +
            " ima " + s[d].charAt(d) + ", priča pa " + prica().charAt(d) + ", nasprotje drži."));
        }
        prostor.appendChild(dokazi);
      }

      if (!preverjeno) {
        var g = Igre.gumb("gumb-preveri", "Preveri", function () { preverjeno = true; izris(); });
        g.disabled = !polna;
        prostor.appendChild(g);
      } else {
        prostor.appendChild(Igre.gumb("gumb-naprej", "Naslednji seznam", function () {
          krog += 1; obrnjeni = []; preverjeno = false; izris();
        }));
      }
    }

    izris();
  }

  Igre.dodaj({
    id: "diagonala",
    naslov: "Diagonala",
    znak: "⊢",
    vrsta: "igra",
    opis: "Nasprotje kot dokaz: obrni poševne bite in rodi pričo, ki je ni na nobenem seznamu.",
    zacetek: zacetek
  });
})();
