/* KOMPONENTA: drsnik — plavajoča vrednost med min in maks.
   Vsaka datoteka v mapi komponente/ se naloži v index.html in
   prijavi svoje dele z Igre.komponenta(ime, izdelovalec).
   Igre uporabljajo komponento z Igre.uporabi("drsnik", ...). */

(function () {
  Igre.komponenta("drsnik", function (oznaka, zacetnaVrednost, min, maks, sprememba) {
    var vrednost = zacetnaVrednost;
    var besedilo = Igre.oznaka("drsnik-oznaka", oznaka + ": " + vrednost);
    var polje = Igre.naredi("input");
    polje.type = "range";
    polje.min = min;
    polje.max = maks;
    polje.value = String(vrednost);
    polje.oninput = function () {
      vrednost = Number(polje.value);
      var vozlisce = besedilo.childNodes[0];
      if (vozlisce) vozlisce.textContent = oznaka + ": " + vrednost;
      if (sprememba) sprememba(vrednost);
    };
    var ovoj = Igre.okvir("drsnik-ovoj", [besedilo, polje]);
    return {
      element: ovoj,
      vrednost: function () { return vrednost; }
    };
  });
})();
