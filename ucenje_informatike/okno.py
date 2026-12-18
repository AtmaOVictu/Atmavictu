"""Okno : PySide6, MVC ; aplikacija Učenje informatike.

Ena roka drži korpus ( logika ), druga okno ( Qt ) ; med njima stori
VMESNIK, edina skupna točka ⊙ ⟨DVOJE-ROK⟩ 2432. Okno nikoli ne tipka v
korpus neposredno, korpus nikoli ne vidi zaslona.

Cilj arhitekture je beseda lastnika VERBATIM : »jo delava tako da veva
da aplikacija zmore zaganjati adicije? ker to je cilj!«. Zato domača
plošča samo pokaže, koliko adicij je ta zagon zagnal, vsaka adicija pa
pride v meni iz registra, ne iz ročnega seznama.

Zagon pri lastniku ( Windows, iz korena repa ) :  py -m ucenje_informatike.okno
Zahteva : PySide6==6.x ( verzija zaklenjena, zapis @BERI.md ).
Ta datoteka ne teče v preizkusih ( preizkusi so maketa, brez zaslona ) ;
okvir se pečata po zagonu pri lastniku ⊙ meja @BERI.md.
"""

import sys

from PySide6.QtWidgets import (
    QApplication,
    QButtonGroup,
    QLabel,
    QMainWindow,
    QPushButton,
    QRadioButton,
    QScrollArea,
    QSplitter,
    QStackedWidget,
    QVBoxLayout,
    QWidget,
)
from PySide6.QtCore import Qt

from .korpus import Korpus
from .vmesnik import Vmesnik


class Vadnica(QWidget):
    """Vadnica ene adicije : fiksni vrstni red, razlaga takoj po odgovoru.

    Določenost : brez mešanja vprašanj, vsak zagon isti vrstni red.
    """

    def __init__(self, vprasanja):
        super().__init__()
        self._vprasanja = vprasanja
        self._stanje = {"trenutno": 0, "pravilnih": 0}
        self.lege = QVBoxLayout(self)
        self._izrisi()

    def _pocisti(self):
        """Počisti lego : odstrani vse pripadajoče gradnike."""
        while self.lege.count():
            predmet = self.lege.takeAt(0)
            gradnik = predmet.widget()
            if gradnik is not None:
                gradnik.deleteLater()

    def _izrisi(self):
        """Izriši trenutno vprašanje ali povzetek ; vsak klic izrisa na novo."""
        self._pocisti()
        trenutno = self._stanje["trenutno"]
        skupaj = len(self._vprasanja)
        if trenutno >= skupaj:
            povzetek = QLabel(
                "Vadnica je končana : "
                + str(self._stanje["pravilnih"])
                + " od "
                + str(skupaj)
                + " pravilnih."
            )
            self.lege.addWidget(povzetek)
            znova = QPushButton("Znova")
            znova.clicked.connect(self._znova)
            self.lege.addWidget(znova)
            return
        vprasanje = self._vprasanja[trenutno]
        stevilka = QLabel(
            "Vprašanje "
            + str(trenutno + 1)
            + " od "
            + str(skupaj)
            + " ( stopnica "
            + str(vprasanje["stopnica"])
            + " )"
        )
        self.lege.addWidget(stevilka)
        besedilo = QLabel(vprasanje["vprasanje"])
        besedilo.setWordWrap(True)
        self.lege.addWidget(besedilo)
        self._skupina = QButtonGroup(self)
        self._gumbi = []
        for moznost in vprasanje["moznosti"]:
            gumb = QRadioButton(moznost)
            self._skupina.addButton(gumb)
            self._gumbi.append(gumb)
            self.lege.addWidget(gumb)
        self._gumb_odgovori = QPushButton("Odgovori")
        self._gumb_odgovori.clicked.connect(self._odgovori)
        self.lege.addWidget(self._gumb_odgovori)
        self._povratna = QLabel("")
        self._povratna.setWordWrap(True)
        self.lege.addWidget(self._povratna)

    def _odgovori(self):
        """Oceni izbrano možnost ; razlaga pride takoj, možnosti se zaprejo."""
        vprasanje = self._vprasanja[self._stanje["trenutno"]]
        izbrano = None
        for mesto, gumb in enumerate(self._gumbi):
            if gumb.isChecked():
                izbrano = mesto
                break
        if izbrano is None:
            self._povratna.setText("Izberi enega od odgovorov.")
            return
        pravilno = vprasanje["moznosti"][vprasanje["odgovor"]]
        if izbrano == vprasanje["odgovor"]:
            self._stanje["pravilnih"] += 1
            self._povratna.setText("Pravilno. " + vprasanje["razlaga"])
        else:
            self._povratna.setText(
                "Narobe. Pravilen odgovor : "
                + pravilno
                + ". "
                + vprasanje["razlaga"]
            )
        for gumb in self._gumbi:
            gumb.setEnabled(False)
        self._gumb_odgovori.setEnabled(False)
        naprej = QPushButton("Naprej")
        naprej.clicked.connect(self._naprej)
        self.lege.addWidget(naprej)

    def _naprej(self):
        self._stanje["trenutno"] += 1
        self._izrisi()

    def _znova(self):
        self._stanje = {"trenutno": 0, "pravilnih": 0}
        self._izrisi()


class Okno(QMainWindow):
    """Glavno okno : domača plošča in ena plošča na vsako adicijo.

    Plošče se zidajo iz registra ob zagonu : nova adicija pride v okno
    brez dotika okna, to je dokaz, da aplikacija zmore zaganjati adicije.
    """

    def __init__(self):
        super().__init__()
        self._vmesnik = Vmesnik(Korpus())
        self._register = self._vmesnik.register()
        self._strani = {}
        self.setWindowTitle("Učenje informatike")
        self.resize(900, 700)
        self._sklad = QStackedWidget()
        self.setCentralWidget(self._sklad)
        self._zidi_domov()
        for vrstica in self._register:
            self._zidi_adicijo(vrstica)
        self._zidi_meni()
        self._sklad.setCurrentIndex(0)

    def _zidi_domov(self):
        """Domača plošča : koliko adicij teče, gumb za vsako."""
        stran = QWidget()
        lege = QVBoxLayout(stran)
        naslov = QLabel("Domov")
        lege.addWidget(naslov)
        mer = QLabel(
            "Zagnane adicije : " + str(self._vmesnik.stevilo_adicij())
        )
        lege.addWidget(mer)
        for vrstica in self._register:
            gumb = QPushButton(vrstica["naslov"] + " · " + vrstica["opis"])
            gumb.clicked.connect(
                lambda checked=False, ime=vrstica["ime"]: self._odpri(ime)
            )
            lege.addWidget(gumb)
        lege.addStretch(1)
        self._sklad.addWidget(stran)

    def _zidi_adicijo(self, vrstica):
        """Plošča ene adicije : razlage zgoraj ( drsnik ), vadnica spodaj."""
        dogodek = self._vmesnik.izvedi("odpri_adicijo", ime=vrstica["ime"])
        telo = QWidget()
        lege_postavk = QVBoxLayout(telo)
        for postavka in dogodek.podatki["postavke"]:
            poved = (
                str(postavka["stevilka"])
                + ". "
                + postavka["naslov"]
                + " : "
                + postavka["razlaga"]
            )
            if postavka.get("formula"):
                poved += " Formula : " + postavka["formula"]
            besedilo = QLabel(poved)
            besedilo.setWordWrap(True)
            lege_postavk.addWidget(besedilo)
        lege_postavk.addStretch(1)
        drsnik = QScrollArea()
        drsnik.setWidget(telo)
        drsnik.setWidgetResizable(True)
        vadnica = Vadnica(dogodek.podatki["vadnica"])
        plosca = QSplitter(Qt.Vertical)
        plosca.addWidget(drsnik)
        plosca.addWidget(vadnica)
        self._strani[vrstica["ime"]] = plosca
        self._sklad.addWidget(plosca)

    def _zidi_meni(self):
        """Meni : Domov in naslov vsake adicije, po vrstnem redu registra."""
        meni = self.menuBar().addMenu("Plošče")
        dejanje_domov = meni.addAction("Domov")
        dejanje_domov.triggered.connect(lambda: self._sklad.setCurrentIndex(0))
        for vrstica in self._register:
            dejanje = meni.addAction(vrstica["naslov"])
            dejanje.triggered.connect(
                lambda checked=False, ime=vrstica["ime"]: self._odpri(ime)
            )

    def _odpri(self, ime):
        """Odpri ploščo adicije po imenu iz registra."""
        self._sklad.setCurrentWidget(self._strani[ime])


def main():
    """Vstopna točka : py -m ucenje_informatike.okno"""
    aplikacija = QApplication(sys.argv)
    okno = Okno()
    okno.show()
    sys.exit(aplikacija.exec())


if __name__ == "__main__":
    main()
