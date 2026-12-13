"""Okvir okna : PySide6, MVC ; faza 1 @canvas simulator-nacrt-faz.

Ena roka drži korpus ( logika ), druga okno ( Qt ) ; med njima stori VMESNIK,
edina skupna točka ⊙ ⟨DVOJE-ROK⟩ 2432. Okvir nikoli ⟨ne⟩ tipka v korpus
neposredno, korpus nikoli ⟨ne⟩ vidi zaslona.

Zagon pri ⟡ na Windows ( iz korena repa ) :  py -m okvir.okno
Zahteva : PySide6==6.x, verzija zaklenjena ( zapis @okvir/BERI.md ).
Ta datoteka ⟨ne⟩ teče v preizkusih ( preizkusi so maketa, brez zaslona,
brez PySide6 ⊙ kritika ( c ) @canvas ) ; okvir se pečata po zagonu pri ⟡.
"""

from PySide6.QtWidgets import (
    QApplication,
    QLabel,
    QMainWindow,
    QStackedWidget,
    QWidget,
)

from okvir.vmesnik import Vmesnik
from logika.korpus import Korpus

# Meni : Igre ⌇ Simulator ⌇ Domov ( naslov menija, ukaz ⟡ VERBATIM ).
MENI = (
    ("Igre", "odpri_igro"),
    ("Simulator", "odpri_simulator"),
    ("Domov", "domov"),
)


class Okno(QMainWindow):
    """Glavno okno : meni ∧ plosča ( QStackedWidget )."""

    def __init__(self):
        super().__init__()
        self._vmesnik = Vmesnik(Korpus())
        self._sklad = QStackedWidget()
        self._plosce = {}
        self.setCentralWidget(self._sklad)
        self._naredi_meni()
        self.ukaz("domov")

    def _naredi_meni(self):
        for naslov, ukaz in MENI:
            dejanje = self.menuBar().addAction(naslov)
            dejanje.triggered.connect(lambda _, u=ukaz: self.ukaz(u))

    def ukaz(self, ukaz):
        """Ukaz ⭢ dogodek ⭢ plosča : edina pot skozi vmesnik."""
        dogodek = self._vmesnik.izvedi(ukaz)
        plosca = self._plosce.get(dogodek.ime)
        if plosca is None:
            plosca = self._naredi_plosco(dogodek)
        self._sklad.setCurrentWidget(plosca)
        self.setWindowTitle("Smisel : " + dogodek.naslov)

    def _naredi_plosco(self, dogodek):
        """Nariši plosčo iz dogodka ( izpolni logika, nariše okno )."""
        plosca = QWidget()
        plosca.setObjectName("plosca_" + dogodek.ime)
        opis = QLabel(dogodek.naslov + "\n\n" + dogodek.opis)
        opis.setMargin(24)
        plosca.setLayout(_Postavitev(opis))  # telo plosče prinese faza 2
        self._sklad.addWidget(plosca)
        self._plosce[dogodek.ime] = plosca
        return plosca


def _Postavitev(otrok):
    from PySide6.QtWidgets import QVBoxLayout

    postavitev = QVBoxLayout()
    postavitev.addWidget(otrok)
    return postavitev


def main():
    app = QApplication([])
    okno = Okno()
    okno.show()
    app.exec()


if __name__ == "__main__":
    main()
