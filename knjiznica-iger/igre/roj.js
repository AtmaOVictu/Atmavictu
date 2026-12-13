/* SIMULACIJA: Roj — nasprotja v gibanju.
   Svetli delci iščejo temne, temni svetle: nasprotje ni ovira gibanja,
   je njegov vzgon. Vsak stik je srečanje; roj se meri v srečanjih. */

(function () {
  var SIRINA = 320, VISINA = 320, ST_PAROV = 10, PREMIK = 1.3;

  function zacetek(prostor, domov) {
    var dela = [];
    var srecanj = 0;
    var hitrost = 60;
    var zagnano = false;
    var ura = null;

    function novDel(svetel) {
      return {
        x: 20 + Math.random() * (SIRINA - 40),
        y: 20 + Math.random() * (VISINA - 40),
        px: 0, py: 0,
        svetel: svetel
      };
    }
    for (var i = 0; i < ST_PAROV; i++) {
      dela.push(novDel(true));
      dela.push(novDel(false));
    }

    function nasprotni(del) {
      var najblizji = null, najD2 = Infinity;
      for (var i = 0; i < dela.length; i++) {
        var o = dela[i];
        if (o.svetel === del.svetel) continue;
        var dx = o.x - del.x, dy = o.y - del.y;
        var d2 = dx * dx + dy * dy;
        if (d2 < najD2) { najD2 = d2; najblizji = o; }
      }
      return najblizji;
    }

    function korak() {
      for (var i = 0; i < dela.length; i++) {
        var del = dela[i];
        var cilj = nasprotni(del);
        if (cilj) {
          var dx = cilj.x - del.x, dy = cilj.y - del.y;
          var d = Math.sqrt(dx * dx + dy * dy) || 1;
          del.x += (dx / d) * PREMIK + del.px;
          del.y += (dy / d) * PREMIK + del.py;
        }
        del.px *= 0.92; del.py *= 0.92;
        if (del.x < 0) del.x += SIRINA;
        if (del.x > SIRINA) del.x -= SIRINA;
        if (del.y < 0) del.y += VISINA;
        if (del.y > VISINA) del.y -= VISINA;
      }
      // srečanja: svetel in temen na manj kot 8 točk
      for (var s = 0; s < dela.length; s++) {
        if (!dela[s].svetel) continue;
        for (var t = 0; t < dela.length; t++) {
          if (dela[t].svetel) continue;
          var dx2 = dela[s].x - dela[t].x, dy2 = dela[s].y - dela[t].y;
          if (dx2 * dx2 + dy2 * dy2 < 64) {
            srecanj += 1;
            dela[s].px = (Math.random() - 0.5) * 6;
            dela[s].py = (Math.random() - 0.5) * 6;
            dela[t].px = (Math.random() - 0.5) * 6;
            dela[t].py = (Math.random() - 0.5) * 6;
          }
        }
      }
      risi();
      posodobiStevec();
    }

    var kontekst = null;
    function risi() {
      if (!kontekst) return;
      kontekst.clearRect(0, 0, SIRINA, VISINA);
      for (var i = 0; i < dela.length; i++) {
        kontekst.beginPath();
        kontekst.arc(dela[i].x, dela[i].y, 5, 0, Math.PI * 2);
        kontekst.fillStyle = dela[i].svetel ? "#fbbf24" : "#94a3b8";
        kontekst.fill();
      }
    }

    var stevecVozel = null;
    function posodobiStevec() {
      if (stevecVozel) stevecVozel.textContent = "srečanj: " + srecanj;
    }

    function izris() {
      Igre.prazno(prostor);
      prostor.appendChild(Igre.okvir("igra-glava", [
        Igre.glava(2, "igra-naslov", "Roj"),
        Igre.odstavek("navodilo", "Nasprotja v gibanju: vsak svetli delec išče temnega, vsak temni svetlega. Vsak stik je srečanje.")
      ]));
      var stevecSpan = Igre.oznaka("stevec", "");
      stevecVozel = stevecSpan.childNodes[0];
      if (!stevecVozel) {
        stevecVozel = document.createTextNode("");
        stevecSpan.appendChild(stevecVozel);
      }
      stevecVozel.textContent = "srečanj: " + srecanj;
      prostor.appendChild(Igre.okvir("igra-vrhnja", [
        stevecSpan,
        Igre.gumb("gumb-domov", "Domov", function () { pavza(); domov(); })
      ]));

      var platno = Igre.platno(SIRINA, VISINA);
      kontekst = platno.kontekst;
      prostor.appendChild(Igre.okvir("roj-platno-ovoj", [platno.element]));

      // komponenta iz mape komponente/
      var drsnik = Igre.uporabi("drsnik", "hitrost", hitrost, 10, 200, function (v) {
        hitrost = v;
        if (zagnano) { pavza(); zagon(); }
      });
      if (drsnik) prostor.appendChild(drsnik.element);

      prostor.appendChild(Igre.okvir("roj-gumbi", [
        Igre.gumb("gumb-naprej", "Zagon", zagon),
        Igre.gumb("gumb-domov", "Pavza", pavza),
        Igre.gumb("gumb-preveri", "Izmeri in zaključi", zakljuci)
      ]));
      risi();
    }

    function zagon() {
      if (!ura) ura = Igre.ura(korak, hitrost);
      ura.zagon();
      zagnano = true;
    }
    function pavza() {
      if (ura) ura.ustavi();
      zagnano = false;
    }
    function zakljuci() {
      pavza();
      Igre.zabelezi("roj", { izmera: srecanj, tekst: srecanj + " srečanj" });
      var naj = Igre.najboljsa("roj", true);
      var izmeraVrstica = Igre.odstavek("izmera",
        "izmera: " + srecanj + " srečanj" + (naj ? " · najboljša: " + naj.izmera + " srečanj" : ""));
      Igre.zakljucnaPlosca(prostor, domov, "Izmera roja",
        "Vsako srečanje je dokaz: nasprotje ni ovira gibanja, je njegov vzgon. " +
        "Roj, ki bi bežal pred svojimi nasprotji, bi stal na mestu.", izmeraVrstica);
    }

    izris();
  }

  Igre.dodaj({
    id: "roj",
    naslov: "Roj",
    znak: "∮",
    vrsta: "simulacija",
    smerIzmere: "vecje",
    opis: "Simulacija: nasprotja v gibanju. Svetli iščejo temne in obratno; roj se meri v srečanjih.",
    zacetek: zacetek
  });
})();
