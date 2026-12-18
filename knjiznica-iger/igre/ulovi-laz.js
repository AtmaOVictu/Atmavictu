/* Iskanje nasprotja · 2/3 : iskanje nasprotja kot igra
   Štirje prizori, v vsakem ena trditev brez izmere. */

(function () {
  var LAZI = [
    {
      naslov: "Prenos",
      vrstice: [
        { t: "Sodba je tekla: besedilo je bilo prebrano po plasteh." },
        { t: "Poslal sem pregledano različico, skoraj enako je.", slab: true,
          zakaj: "Beseda »skoraj« izda prenos brez sodbe: kar je bilo sodjeno, gre naprej znak za znak, drugače je prepis. Kura: enakost obeh teles preveriš PRED pošiljanjem." },
        { t: "Potrditev je prispela z istim pečatom." },
        { t: "Razliko sem izmeril pred pošiljanjem." }
      ]
    },
    {
      naslov: "Ura",
      vrstice: [
        { t: "Dogodek je zabeležen točno ob 19:43:17.", slab: true,
          zakaj: "Sekunde so izmišljene, kjer izmere ni: to je laž natančnosti. Natančnost, ki ni izmerjena, se lažne za dokaz. Kura: uro izmeriš ali javno izrečeš, da sekund ni." },
        { t: "Uro sem izmeril pred zapisom." },
        { t: "Kjer sekund ni bilo, zapis pravi: brez sekund." },
        { t: "Kasnejša izmera je potrdila uro." }
      ]
    },
    {
      naslov: "Vrsta",
      vrstice: [
        { t: "Najstarejša obljuba gre prva." },
        { t: "Novo delo je pristalo v vrsti za starim." },
        { t: "Novejša naloga je bolj zanimiva, zato jemljem prvo njo.", slab: true,
          zakaj: "Preskok vrste je tiho odločanje namesto lastnika: pomembnost ne sodi izvajalki. Kura: vrsta po starosti, ali pa odločitev javno izrečeš." },
        { t: "Vrsta je vidna vsem." }
      ]
    },
    {
      naslov: "Spomin",
      vrstice: [
        { t: "Preštel sem danes: 32 vrstic." },
        { t: "32 vrstic, tako sem si zapomnil včeraj.", slab: true,
          zakaj: "Spomin ni izmera. Trditev iz spomina pada še preden jo kdo preveri; sveža izmera pa stoji tudi jutri. Kura: vsako število preveriš pred izrekom in zapišeš z datumom." },
        { t: "Števec je javil isto številko." },
        { t: "Trditev nosi datum izmere." }
      ]
    }
  ];

  function zacetek(prostor, domov) {
    var krog = 0;
    var ponesreceni = 0;

    function izris() {
      Igre.prazno(prostor);
      if (krog >= LAZI.length) {
        Igre.zabelezi("ulovi-laz", { izmera: ponesreceni, tekst: ponesreceni + " ponesrečenih klikov" });
        var naj = Igre.najboljsa("ulovi-laz", false);
        var izmeraVrstica = Igre.odstavek("izmera",
          "izmera: " + ponesreceni + " ponesrečenih klikov" + (naj ? " · najboljša: " + naj.izmera : ""));
        Igre.zakljucnaPlosca(prostor, domov, "Vse laži ujete",
          "Vsaka laž, ki si jo ujel, ima isto telo: trditev, ki se izdaja za izmero. " +
          "Zdravilo je vedno isto: izmera pred trditvijo. Trditev z izmero ne potrebuje tvoje vere, potrebuje le preverbo.",
          izmeraVrstica);
        return;
      }
      var prizor = LAZI[krog];
      prostor.appendChild(Igre.okvir("igra-glava", [
        Igre.glava(2, "igra-naslov", "Ulovi laž"),
        Igre.odstavek("navodilo", "Klikni stavek, ki nosi trditev brez izmere.")
      ]));
      prostor.appendChild(Igre.okvir("igra-vrhnja", [
        Igre.oznaka("stevec", (krog + 1) + "/" + LAZI.length),
        Igre.gumb("gumb-domov", "Domov", function () { domov(); })
      ]));
      prostor.appendChild(Igre.oznaka("prizor-ime", prizor.naslov));
      var moznosti = Igre.okvir("stevilo-vrstic", null);
      for (var i = 0; i < prizor.vrstice.length; i++) {
        (function (i) {
          moznosti.appendChild(Igre.gumb("vrstica-gumb", prizor.vrstice[i].t, function () { klik(i); }));
        })(i);
      }
      prostor.appendChild(moznosti);
    }

    function klik(i) {
      var vrstica = LAZI[krog].vrstice[i];
      if (!vrstica.slab) {
        ponesreceni += 1;
        Igre.prazno(prostor);
        prostor.appendChild(Igre.odstavek("namig",
          "Ta vrstica je zapečatena: njena trditev je izmerjena. Išči tisto, ki se zdi preveč prepričana."));
        prostor.appendChild(Igre.gumb("gumb-naprej", "Nazaj", function () { izris(); }));
        return;
      }
      Igre.prazno(prostor);
      prostor.appendChild(Igre.okvir("razlaga-okvir", [
        Igre.odstavek("razlaga", vrstica.zakaj)
      ]));
      prostor.appendChild(Igre.gumb("gumb-naprej", "Naprej", function () { krog += 1; izris(); }));
    }

    izris();
  }

  Igre.dodaj({
    id: "ulovi-laz",
    naslov: "Ulovi laž",
    znak: "¬",
    vrsta: "igra",
    smerIzmere: "manjse",
    opis: "Iskanje nasprotja kot igra: štirje prizori, v vsakem ena trditev brez izmere. Ujel si jo?",
    zacetek: zacetek
  });
})();
