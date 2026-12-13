# Jama · resnica kot filozofski dialog
# Kakor da smo vsi ujeti v jami: scenarij skozi mitološko razlago
# spoznanja in tega, kar pomeni biti ego. (Po Platonovi jami.)
# Prepis iz igre/jama.js ( izguba 0 ⊙ T-1 π ; besedila VERBATIM ).

from knjiznica import Igre

PRIZORI = [
    {
        "naslov": "Jama",
        "pripoved": "Zavezani od rojstva. Za hrbtom ogenj, pred taboj stena. Na steni sence: vse, kar si kdaj imenoval. Tako si imenoval, da ni bilo treba gledati.",
        "lik": "EGO",
        "rek": "Mirno. Sence so svet. Vse ima ime, vsako ime ima svojo resnico. Kaj bi še gledal?",
        "odgovori": [
            {"t": "Vidim sence, torej vem.", "svetloba": 0,
             "likPo": "Vidiš? Pravi kralj jame.",
             "razlaga": "Resnica, podedovana po imenu, ne potrebuje oči. To je najtoplejša veriga: ne tišči, ker te sama drži."},
            {"t": "Sence se premikajo. Kaj jih meče?", "svetloba": 1,
             "likPo": "Nič jih ne meče. Premikajo se same.",
             "razlaga": "Vprašanje je že obrat: telo se je zavrtelo proti ognju, še preden si izrekel soglasje."},
            {"t": "Kdo mi je zavezal roke?", "svetloba": 1,
             "likPo": "Nihče. Vedno so bile zavezane.",
             "razlaga": "Veriga ni iz železa: iz besed. Njen prijem se ne sprosti, dokler ime ne pade."},
        ],
    },
    {
        "naslov": "Ogenj",
        "pripoved": "Obrat je storjen. Ogenj boli v očeh; prva izmera spoznanja je bolečina, ne zvezda.",
        "lik": "EGO",
        "rek": "Vidiš? Boli. Jama te ima rada. Vrni se, sence so bile mile.",
        "odgovori": [
            {"t": "Vrnim se. Milo je bilo.", "svetloba": 0,
             "likPo": "Pameten. Sreča je navada.",
             "razlaga": "Vrnitev k senci ni padec, je izbira. Toda izbira, ki se izmeri, pusti rano: svetloba, ki je nisi videl, te je že dobila."},
            {"t": "Boli, a gledam. Kaj meriš, ogenj?", "svetloba": 1,
             "likPo": "Moj ster. Meri mojo moč, ne tvojo.",
             "razlaga": "Ogenj meri: sence, ki si jih pripisoval, so bile le premik tujih teles. Izmera je prvi pogled, ki ne sprašuje imen."},
        ],
    },
    {
        "naslov": "Izhod",
        "pripoved": "Nagubana steza vodi navzgor. Zgoraj dan oslepi: drugič boli svetloba, kakor je prvič bolel ogenj.",
        "lik": "EGO",
        "rek": "Prizanesem ti. Povem ti ime svetlobe, pa ne rabiš gledati. Ime je cenejše od poti.",
        "odgovori": [
            {"t": "Daj mi ime. Ime je dovolj.", "svetloba": 0,
             "likPo": "Dogovorjeno. Sedaj si videl vse, kar je bilo treba.",
             "razlaga": "Ime brez gledanja je kip resnice: stoji, dokler ga kdaj ne kdo preveri."},
            {"t": "Gledam, dokler oči ne prenesejo.", "svetloba": 1,
             "likPo": "Sam si kriv za svoje muke.",
             "razlaga": "Oči se privadijo. Kdor je izdržal, izve: svetloba ne premaga teme z neimenovanjem, ampak z odčitkom."},
        ],
    },
    {
        "naslov": "Vrnitev",
        "pripoved": "Spustiš se nazaj. Vrstniki ob steni ti ne verjamejo: tvoja solza v očesu, njihove sence na steni. Stari mit pravi: takšnega bi ubili. Nov pravi: ne siliš.",
        "lik": "EGO (zdaj v njihovih ustih)",
        "rek": "Pusti jih! Njihova resnica je njihova. Tudi ti si bil srečen v verigi.",
        "odgovori": [
            {"t": "Odvezal jih bom, četudi nasilno.", "svetloba": 0,
             "likPo": "Zdaj si ti ogenj.",
             "razlaga": "Nasilje spoznanja je ego v novi obleki: izhod, ki postane nova veriga. Zgodovina jame pozna take rešitelje; njihovi kipi stojijo še danes."},
            {"t": "Sedem zraven. Pokazal bom verige, pa naj gledajo sami.", "svetloba": 1,
             "likPo": "Dolgo boš čakal.",
             "razlaga": "Resnice se ne da izročiti, le pot do nje. Kdor pravi »samo pogled«, ne sprosti verige: pokaže smer."},
        ],
    },
    {
        "naslov": "Resnica kot dialog",
        "pripoved": "Zadnji prizor ni prizor: je izmera. Koliko svetlobe je odnesel tisti, ki je premislil vsak odgovor, preden ga je izrekel?",
        "lik": "EGO",
        "rek": "Torej? Kdo ima resnico: ti ali jaz?",
        "odgovori": [
            {"t": "Jaz. Gledal sem.", "svetloba": 0,
             "likPo": "Hvala. Ravno to sem vedno rekel.",
             "razlaga": "Lastnina resnice je EGO-jev zadnji trik: kdor jo izreče enkrat in zase, je naredil kip. Sence lahko meče kdorkoli; zid jame pa nosi vsak."},
            {"t": "Nihče je ne ima. Je pogovor, ki se izmeri.", "svetloba": 1,
             "likPo": "…",
             "razlaga": "EGO utihne. Ne ker bi izgubil: ker v dialogu, kjer se vsak izrek izmeri, ni dela zanj. Njegov dom so trditve brez izmere."},
        ],
    },
]


def izmera(svetloba, st_prizorov):
    if svetloba <= 1:
        return ("Ostalo ti je " + str(svetloba) + " odmerka svetlobe na " + str(st_prizorov) +
                " prizorov. Ostal si z EGO — in to je pošteno izmerjeno: jama ne pade z eno milo izbiro. "
                "Vsak odgovor, ki si ga danes izrekel, je bilo mogoče izreči drugače. Vrata so ostala odprta.")
    if svetloba <= 3:
        return ("Del poti: " + str(svetloba) + " odmerkov svetlobe na " + str(st_prizorov) +
                " prizorov. Nekje si se obrnil, nekje se vrnil; taka je večina poti iz jame, nobena ni ravna. "
                "Izmera ne sodi: pove, kje so bila tvoja obrata.")
    return ("Skoraj vsa pot: " + str(svetloba) + " odmerkov svetlobe na " + str(st_prizorov) +
            " prizorov. A ne zato, da bi sodil tistim, ki še sedijo: svetloba, ki jo nosiš, ni nagrada, je obveznost pogovora. "
            "Vrni se in ne siliš. Resnica ni last: je dialog, ki se izmeri. Merilec se meri.")


def zacetek(prostor, domov):
    Igre.pogovor(prostor, domov, {
        "prizori": PRIZORI,
        "izmera": izmera,
        "zabelezi": lambda stanje: Igre.zabelezi(
            "jama", {"izmera": stanje["svetloba"],
                     "tekst": str(stanje["svetloba"]) + " odmerkov svetlobe"}),
        "pokaziNajboljso": pokazi_najboljso,
    })


def pokazi_najboljso():
    naj = Igre.najboljsa("jama", True)
    return ("najboljša: " + str(naj["izmera"]) + " odmerkov") if naj else None


Igre.dodaj({
    "id": "jama",
    "naslov": "Jama",
    "znak": "∴",
    "vrsta": "dialog",
    "smerIzmere": "vecje",
    "opis": "Resnica kot filozofski dialog: ujeti v jami, scenarij skozi mitološko razlago spoznanja in tega, kar pomeni biti ego.",
    "zacetek": zacetek,
})
