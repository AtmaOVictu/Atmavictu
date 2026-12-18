"""Prva adicija : učenje informatike po desetih stopnicah.

Stopnice izrečene @rez σ 9522 ( dih ⟨STOPNICE-INFORMATIKE⟩ ) : bit ⭢
podatek ⭢ strojna ⭢ algoritem ⭢ program ⌇ jeziki ⭢ operacijski sistem ⭢
omrežje ⭢ baze ⭢ kakovost. Vadnica nosi SVEŽA vprašanja z razlago takoj :
ocenjevalni kviz ( ključ skrit ) živi v klepetu, ne v tej aplikaciji.
"""

IME = "stopnice"

NASLOV = "Stopnice informatike"

OPIS = "Deset stopnic od bita do kakovosti, vsaka z razlago in formulo, z vadnico ob vsaki."


def POSTAVKE():
    """Deset stopnic : vsaka pojav, razlaga in formula, vrstni red fiksen."""
    return [
        {
            "stevilka": 1,
            "naslov": "Bit",
            "razlaga": "Informacija je presenečenje, podatek je le nosilec. "
            "Redki dogodek nosi več informacije kot pričakovani.",
            "formula": "I = −log₂ p ; n bitov zapiše 2ⁿ stanj",
        },
        {
            "stevilka": 2,
            "naslov": "Podatek",
            "razlaga": "En bajt je osem bitov, torej 256 stanj. Kilo je tisoč, "
            "kibi pa dva na deseto : kB ni enak KiB.",
            "formula": "1 B = 8 bitov ; kB = 10³ B ; KiB = 2¹⁰ B",
        },
        {
            "stevilka": 3,
            "naslov": "Strojna",
            "razlaga": "Pomnilnik RAM ob izklopu izgubi vsebino, disk jo ohrani. "
            "Von Neumannova ugotovitev : program in podatki živita v istem "
            "pomnilniku, torej je program podatek.",
            "formula": "RAM je hlapni, disk je trajen",
        },
        {
            "stevilka": 4,
            "naslov": "Algoritem",
            "razlaga": "Evklidov algoritem za največji skupni delitelj je "
            "najstarejša izmera : drugi člen strogo pada, zato se konča. "
            "Algoritem mora biti končen, določen in izvedljiv.",
            "formula": "gcd(a, b) = gcd(b, a mod b)",
        },
        {
            "stevilka": 5,
            "naslov": "Program",
            "razlaga": "Program je prevod algoritma v strojni jezik. Procesor "
            "razume le ukaze kot številke ; vse ostalo mora priti do njih "
            "prevedeno.",
            "formula": "algoritem → prevod → ukazi kot številke",
        },
        {
            "stevilka": 6,
            "naslov": "Jeziki",
            "razlaga": "Prevajalnik prevede celo datoteko vnaprej, tolmač "
            "izvaja vrstico po vrstici. Python : vir se najprej prevede v "
            "bajtno kodo, ki jo tolmač izvaja.",
            "formula": "Python : vir → bajtna koda → tolmač",
        },
        {
            "stevilka": 7,
            "naslov": "Operacijski sistem",
            "razlaga": "Deli čas procesorja med programe in jih drži ločene : "
            "en program ne more brati pomnilnika drugega.",
            "formula": "razdelilnik časa + izolacija pomnilnika",
        },
        {
            "stevilka": 8,
            "naslov": "Omrežje",
            "razlaga": "Sporočilo se razreže na pakete, vsak potuje sam. "
            "IP je naslov ; DNS pretvori ime v naslov, eno ime lahko nosi "
            "več naslovov.",
            "formula": "sporočilo → paketi P₁ … Pₖ → sestavitev",
        },
        {
            "stevilka": 9,
            "naslov": "Baze",
            "razlaga": "Primarni ključ pomeni, da ima vsaka vrstica svoj "
            "enoličen ključ. Transakcija je atomarna : vse ali nič.",
            "formula": "ključ je injektiven : dve vrstici, dva ključa",
        },
        {
            "stevilka": 10,
            "naslov": "Kakovost",
            "razlaga": "Testiranje pokaže prisotnost napak, odsotnosti ne "
            "more dokazati. Vsak člen verige nosi svoj delež napake, "
            "vidna gotovost je najnevarnejša.",
            "formula": "∏(1 − cᵢ) > 0 : ubežna veriga ostaja odprta",
        },
    ]


def VADNICA():
    """Vadnica : fiksni vrstni red, ena ali več vprašanj na stopnico.

    Vprašanja so sveža ( niso ocenjevalni kviz ) ; po odgovoru pride
    razlaga takoj. Pokritost : vseh deset stopnic ima vsaj eno vprašanje
    ( izmera : testi/test_vsega.py ⊢ ).
    """
    return [
        {
            "stopnica": 1,
            "vprasanje": "Koliko stanj zapiše 4 biti?",
            "moznosti": ["4 stanja", "8 stanj", "16 stanj", "64 stanja"],
            "odgovor": 2,
            "razlaga": "N biti zapišejo 2 na n stanj : 2⁴ = 16.",
        },
        {
            "stopnica": 1,
            "vprasanje": "Kateri izid nosi več informacije?",
            "moznosti": [
                "izid, ki ga pričakuješ",
                "izid, ki te preseneti",
            ],
            "odgovor": 1,
            "razlaga": "I = −log₂ p : redki, presenetljivi izid nosi več "
            "informacije kot pričakovani.",
        },
        {
            "stopnica": 2,
            "vprasanje": "Koliko bajtov je 40 bitov?",
            "moznosti": ["5", "8", "40", "320"],
            "odgovor": 0,
            "razlaga": "En bajt je osem bitov, torej 40 / 8 = 5.",
        },
        {
            "stopnica": 2,
            "vprasanje": "Koliko bajtov je 1 KiB?",
            "moznosti": ["1000", "1024", "8000", "256"],
            "odgovor": 1,
            "razlaga": "KiB je 2 na deseto bajtov, torej 1024 ; kB pa je "
            "tisoč bajtov.",
        },
        {
            "stopnica": 3,
            "vprasanje": "Kaj se zgodi z vsebino pomnilnika RAM, ko računalnik izklopiš?",
            "moznosti": [
                "ostane v njem",
                "izgubi se",
                "preide sama na disk",
                "se podvoji na disku",
            ],
            "odgovor": 1,
            "razlaga": "RAM je hlapni pomnilnik ; disk je trajen.",
        },
        {
            "stopnica": 3,
            "vprasanje": "Zakaj je program podatek?",
            "moznosti": [
                "ker je vedno kratek",
                "ker živi v istem pomnilniku kot podatki",
                "ker ga piše uporabnik",
                "ker je shranjen na disku",
            ],
            "odgovor": 1,
            "razlaga": "Von Neumann : program in podatki živita v istem "
            "pomnilniku, torej jih stroj ne loči po vrsti.",
        },
        {
            "stopnica": 4,
            "vprasanje": "Kaj vrne prvi korak gcd(48, 18)?",
            "moznosti": ["gcd(18, 12)", "gcd(12, 18)", "gcd(48, 12)", "gcd(18, 48)"],
            "odgovor": 0,
            "razlaga": "48 mod 18 je 12, torej gcd(48, 18) nadaljuje kot "
            "gcd(18, 12) : drugi člen strogo pada.",
        },
        {
            "stopnica": 4,
            "vprasanje": "Kateri pogoj pravi, da se algoritem po končnem številu korakov konča?",
            "moznosti": ["izvedljivost", "končnost", "določenost"],
            "odgovor": 1,
            "razlaga": "Končnost : algoritem se po končnem številu korakov "
            "konča ; določenost pravi, da je vsak korak jasen, izvedljivost "
            "pa, da ga stroj zmore.",
        },
        {
            "stopnica": 5,
            "vprasanje": "Kaj procesor razume neposredno?",
            "moznosti": ["Python", "C", "ukaze kot številke", "SQL"],
            "odgovor": 2,
            "razlaga": "Procesor izvaja le ukaze v strojnem jeziku, zapisane "
            "kot številke ; višji jeziki se prevajajo do njih.",
        },
        {
            "stopnica": 6,
            "vprasanje": "Kako izvaja tolmač?",
            "moznosti": [
                "prevede celo datoteko vnaprej",
                "izvaja vrstico po vrstici",
                "prevede se ob namestitvi",
                "ne izvaja ničesar",
            ],
            "odgovor": 1,
            "razlaga": "Tolmač izvaja korak po koraku ; prevajalnik prevede "
            "vse vnaprej. Python : vir → bajtna koda → tolmač.",
        },
        {
            "stopnica": 7,
            "vprasanje": "Kaj deli operacijski sistem med programe?",
            "moznosti": ["zaslon", "čas procesorja", "tipkovnico", "elektriko"],
            "odgovor": 1,
            "razlaga": "Razdelilnik časa : vsak program dobi del "
            "procesorjevega časa, pomnilnik pa je med programi izoliran.",
        },
        {
            "stopnica": 8,
            "vprasanje": "Na kaj omrežje razreže dolgo sporočilo?",
            "moznosti": ["na črke", "na pakete", "na baze", "na ikone"],
            "odgovor": 1,
            "razlaga": "Sporočilo se razreže na pakete, ki potujejo sami, "
            "na drugi strani se sestavijo.",
        },
        {
            "stopnica": 9,
            "vprasanje": "Kaj pomeni primarni ključ?",
            "moznosti": [
                "vrstica brez podatkov",
                "vsaka vrstica ima svoj enoličen ključ",
                "ključ je skrit",
                "tabela ima eno vrstico",
            ],
            "odgovor": 1,
            "razlaga": "Primarni ključ je injektiven : dve vrstici ne moreta "
            "nositi istega ključa.",
        },
        {
            "stopnica": 10,
            "vprasanje": "Kaj lahko testiranje dokazuje o napakah?",
            "moznosti": [
                "da jih ni",
                "le prisotnost odkritih, odsotnosti ne",
                "da jih je natanko deset",
                "nič, testi so za okras",
            ],
            "odgovor": 1,
            "razlaga": "Testiranje pokaže prisotnost napak, odsotnosti ne "
            "more dokazati : zato ubežna veriga ostaja odprta.",
        },
    ]
