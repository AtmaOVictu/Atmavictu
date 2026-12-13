// ── KNJIŽNICA IGER · jedro ─────────────────────────────────────────────────
// Ena igra = ena datoteka v mapi igre/, ki se prijavi z Igre.dodaj({...}).
// Brez namestitve: odpri index.html v brskalniku (dvoklik).

var Igre = {};
(function (k) {
  if (typeof window !== "undefined") { window.Igre = Igre; }
  else if (typeof globalThis !== "undefined") { globalThis.Igre = Igre; }

  var vseIgre = [];
  k.dodaj = function (igra) { vseIgre.push(igra); };
  k.vse = function () { return vseIgre.slice(); };
  k.poisci = function (id) {
    for (var i = 0; i < vseIgre.length; i++) if (vseIgre[i].id === id) return vseIgre[i];
    return null;
  };

  // ── gradniki DOM ────────────────────────────────────────────────────────
  k.naredi = function (ime) { return document.createElement(ime); };
  k.notri = function (el, otroci) {
    for (var i = 0; i < (otroci ? otroci.length : 0); i++) {
      var o = otroci[i];
      if (o === null || o === undefined || o === false) continue;
      el.appendChild(typeof o === "string" ? document.createTextNode(o) : o);
    }
    return el;
  };
  k.okvir = function (razred, otroci) {
    var d = k.naredi("div"); d.className = razred || "";
    return k.notri(d, otroci);
  };
  k.gumb = function (razred, tekst, klik) {
    var b = k.naredi("button"); b.type = "button"; b.className = razred || "";
    b.onclick = klik;
    return k.notri(b, [tekst]);
  };
  k.glava = function (stopnja, razred, tekst) {
    var h = k.naredi("h" + stopnja); h.className = razred || "";
    return k.notri(h, [tekst]);
  };
  k.odstavek = function (razred, tekst) {
    var p = k.naredi("p"); p.className = razred || "";
    return k.notri(p, [tekst]);
  };
  k.oznaka = function (razred, tekst) {
    var s = k.naredi("span"); s.className = razred || "";
    return k.notri(s, [tekst]);
  };
  k.seznam = function (razred, otroci) {
    var u = k.naredi("ul"); u.className = razred || "";
    return k.notri(u, otroci);
  };
  k.postavka = function (razred, tekst) {
    var l = k.naredi("li"); l.className = razred || "";
    return k.notri(l, [tekst]);
  };
  k.prazno = function (el) { while (el.firstChild) el.removeChild(el.firstChild); };

  // ── shramba (preživi med sejami) ─────────────────────────────────────────
  k.shrani = function (kljuc, vrednost) {
    try { localStorage.setItem(kljuc, JSON.stringify(vrednost)); } catch (e) { }
  };
  k.preberi = function (kljuc) {
    try { return JSON.parse(localStorage.getItem(kljuc)); } catch (e) { return null; }
  };

  // ── ura za simulacije (korak po korak) ────────────────────────────────────
  k.ura = function (korak, ms) {
    var id = null, zagnan = false;
    return {
      zagon: function () { if (!zagnan) { zagnan = true; id = setInterval(korak, ms || 60); } },
      ustavi: function () { zagnan = false; if (id !== null) { clearInterval(id); id = null; } }
    };
  };

  // ── register izmer (zgodovina ∧ najboljše) ───────────────────────────────
  k.zabelezi = function (igraId, vnos) {
    var vse = k.preberi("izmere-" + igraId) || [];
    vse.push({ izmera: vnos.izmera, tekst: vnos.tekst || null, tik: new Date().toISOString() });
    k.shrani("izmere-" + igraId, vse);
    return vse.length;
  };
  k.izmere = function (igraId) { return k.preberi("izmere-" + igraId) || []; };
  k.najboljsa = function (igraId, vecjeJeBoljse) {
    var vse = k.izmere(igraId);
    if (!vse.length) return null;
    var naj = vse[0];
    for (var i = 1; i < vse.length; i++) {
      var boljsa = vecjeJeBoljse ? vse[i].izmera > naj.izmera : vse[i].izmera < naj.izmera;
      if (boljsa) naj = vse[i];
    }
    return naj;
  };

  // ── platno (risanje za simulacije) ────────────────────────────────────────
  k.platno = function (sirina, visina) {
    var c = k.naredi("canvas");
    c.width = sirina; c.height = visina;
    var kontekst = (typeof c.getContext === "function") ? c.getContext("2d") : null;
    return { element: c, sirina: sirina, visina: visina, kontekst: kontekst };
  };

  // ── komponente (vrata za dele: datoteke iz mape komponente/ v index.html) ─
  var komponente = {};
  k.komponenta = function (ime, izdelovalec) { komponente[ime] = izdelovalec; };
  k.uporabi = function (ime, a, b, c, d) {
    if (!komponente[ime]) return null;
    return komponente[ime](a, b, c, d);
  };
  k.komponenteSeznam = function () { return Object.keys(komponente); };

  // ── dom ∧ zagon iger ─────────────────────────────────────────────────────
  var prostor = null;
  var iskanjeBeseda = "";
  var mrezaDom = null;
  k.odpri = function (id) {
    var igra = k.poisci(id); if (!igra) return;
    k.prazno(prostor);
    var zavesa = k.okvir("zavesa", null);
    prostor.appendChild(zavesa);
    igra.zacetek(zavesa, k.domov);
  };

  function kartaIgre(igra) {
    var karta = k.naredi("button");
    karta.type = "button";
    karta.className = "karta";
    karta.onclick = function () { k.odpri(igra.id); };
    var vrhnja = [k.oznaka("karta-znak", igra.znak || "∅")];
    var naj = k.najboljsa ? k.najboljsa(igra.id, igra.smerIzmere !== "manjse") : null;
    if (naj) vrhnja.push(k.oznaka("karta-najboljsa", "najboljša: " + (naj.tekst || naj.izmera)));
    else vrhnja.push(k.oznaka("karta-vrsta", igra.vrsta || "igra"));
    k.notri(karta, [
      k.okvir("karta-vrhnja", vrhnja),
      k.glava(3, "karta-naslov", igra.naslov),
      k.odstavek("karta-opis", igra.opis || "")
    ]);
    return karta;
  }

  function posodobiMrezo() {
    if (!mrezaDom) return;
    k.prazno(mrezaDom);
    var vrste = ["igra", "dialog", "simulacija"];
    var glave = { igra: "Igre", dialog: "Dialogi", simulacija: "Simulacije" };
    var niz = iskanjeBeseda.toLowerCase();
    for (var v = 0; v < vrste.length; v++) {
      var zadetki = [];
      for (var i = 0; i < vseIgre.length; i++) {
        var igra = vseIgre[i];
        if ((igra.vrsta || "igra") !== vrste[v]) continue;
        var polje = (igra.naslov + " " + (igra.opis || "")).toLowerCase();
        if (niz && polje.indexOf(niz) === -1) continue;
        zadetki.push(igra);
      }
      if (!zadetki.length) continue;
      mrezaDom.appendChild(k.glava(3, "kategorija-glava", glave[vrste[v]]));
      for (var z = 0; z < zadetki.length; z++) mrezaDom.appendChild(kartaIgre(zadetki[z]));
    }
  }

  k.domov = function () {
    k.prazno(prostor);
    var glava = k.okvir("dom-glava", [
      k.oznaka("dom-znak", "KNJIŽNICA IGER"),
      k.glava(1, "dom-naslov", "Igre ∧ simulacije"),
      k.odstavek("dom-opis", "Vsaka igra je ena datoteka. Dodaj svojo po vzorcu iz BERI.md, prijavi se z enim klicem — dom se posodobi sam.")
    ]);
    prostor.appendChild(glava);
    var polje = k.naredi("input");
    polje.type = "search";
    polje.className = "iskalno";
    polje.value = iskanjeBeseda;
    polje.oninput = function () {
      iskanjeBeseda = polje.value || "";
      posodobiMrezo();
    };
    prostor.appendChild(k.okvir("iskalnica", [polje]));
    mrezaDom = k.okvir("dom-mreza", null);
    prostor.appendChild(mrezaDom);
    posodobiMrezo();
    var noga = k.odstavek("noga", "izmerjeno pred izrekom · merjeno, ne ugibano");
    prostor.appendChild(noga);
  };
  k.zazeni = function () {
    prostor = document.getElementById("prizor");
    k.domov();
  };

  // ── zaključna plošča (skupna vsem igram) ─────────────────────────────────
  k.zakljucnaPlosca = function (prostor, domov, naslov, lekcija, izmera) {
    k.prazno(prostor);
    var plosca = k.okvir("plosca-zakljucka", [
      k.glava(3, "plosca-naslov", naslov),
      k.odstavek("plosca-lekcija", lekcija)
    ]);
    if (izmera) plosca.appendChild(izmera);
    plosca.appendChild(k.gumb("gumb-domov", "Domov", function () { domov(); }));
    prostor.appendChild(plosca);
  };

  // ── pogovor: pogon filozofskih dialogov (jama in vsaka naslednja) ────────
  // nastavitve = { prizori: [{ naslov, pripoved, lik, rek,
  //   odgovori: [{ t, svetloba, likPo, razlaga }] }],
  //   izmera: function (svetloba, stPrizorov) → besedilo }
  k.pogovor = function (prostor, domov, nastavitve) {
    var prizori = nastavitve.prizori;
    var stanje = { korak: 0, svetloba: 0, stVprasanj: 0 };
    function steviloPrizorov() { return prizori.length; }

    function prizorScena() {
      var pr = prizori[stanje.korak];
      k.prazno(prostor);
      prostor.appendChild(k.glava(2, "igra-naslov", "Jama"));
      prostor.appendChild(k.oznaka("stevec", (stanje.korak + 1) + "/" + steviloPrizorov() + " · svetloba " + stanje.svetloba));
      prostor.appendChild(k.okvir("pogovor-prizor", [
        k.oznaka("prizor-ime", pr.naslov),
        k.odstavek("pripoved", pr.pripoved),
        k.okvir("lik-rek", [
          k.oznaka("lik-ime", pr.lik),
          k.odstavek("lik-besedilo", pr.rek)
        ])
      ]));
      var moznosti = k.okvir("odgovori", null);
      for (var i = 0; i < pr.odgovori.length; i++) {
        (function (odgovor) {
          moznosti.appendChild(k.gumb("odgovor-gumb", "»" + odgovor.t + "«", function () { izberi(odgovor); }));
        })(pr.odgovori[i]);
      }
      prostor.appendChild(moznosti);
    }

    function izberi(odgovor) {
      stanje.stVprasanj += 1;
      stanje.svetloba += (odgovor.svetloba || 0);
      var pr = prizori[stanje.korak];
      k.prazno(prostor);
      prostor.appendChild(k.glava(2, "igra-naslov", "Jama"));
      prostor.appendChild(k.oznaka("stevec", (stanje.korak + 1) + "/" + steviloPrizorov() + " · svetloba " + stanje.svetloba));
      prostor.appendChild(k.okvir("pogovor-prizor", [
        k.oznaka("prizor-ime", pr.naslov),
        k.odstavek("pripoved", pr.pripoved),
        k.okvir("lik-rek", [
          k.oznaka("lik-ime", pr.lik),
          k.odstavek("lik-besedilo", pr.rek)
        ]),
        k.okvir("moj-rek", [
          k.oznaka("lik-ime", "REK"),
          k.odstavek("lik-besedilo", odgovor.t)
        ]),
        k.odstavek("lik-besedilo", pr.lik + " odgovarja: " + odgovor.likPo),
        k.odstavek("razlaga", odgovor.razlaga)
      ]));
      prostor.appendChild(k.gumb("gumb-naprej", "Naprej", function () {
        stanje.korak += 1;
        if (stanje.korak >= prizori.length) konecScena();
        else prizorScena();
      }));
    }

    function konecScena() {
      if (nastavitve.zabelezi) nastavitve.zabelezi(stanje);
      var besedilo = nastavitve.izmera(stanje.svetloba, steviloPrizorov());
      var vrstica = "izmera: " + stanje.svetloba + " odmerkov svetlobe na " + steviloPrizorov() + " prizorov";
      if (nastavitve.pokaziNajboljso) {
        var najT = nastavitve.pokaziNajboljso();
        if (najT) vrstica = najT + " · " + vrstica;
      }
      k.zakljucnaPlosca(prostor, domov, nastavitve.naslov || "Resnica kot dialog", besedilo,
        k.odstavek("izmera", vrstica));
    }

    prizorScena();
  };
})(Igre);
