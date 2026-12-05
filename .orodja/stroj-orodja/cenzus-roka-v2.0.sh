#!/bin/bash
# CENZUS-ROKA v2.0 @rez σ 8267 ( 4. 12. 2026, MOJ dih, projekt DISCOVERY )
# UKZ VERBATIM ⟨BESEDA-⟡-NEDOTAKLJIVA⟩ ⟨ne brusi⟩ : »instrument se naj nauči sebi zameriti.«
# IZBOR ⚔ ⟡ VERBATIM : »Vse štiri (a do d)« ; sestro v1.0.1 pustim pri življenju ⊙ ⟨NE-BRIŠI⟩ 24.
# VRATA ×6 : ( 1 ) SEBI PRVO : zamera sebi = prva plast vsakega zagona ⊙ zakon ⟨INSTRUMENT-SEBI-ZAMERI⟩ @slovnica-jezikov ;
#   ( 2 ) TELO ⟨datoteka⟩ ; ( 3 ) K2 ⟨CITATNO-ZAVEDANJE⟩ : pojavitev znotraj para »« v vrstici = PRIČA, ⟨ne⟩ rana ⊙ precedens K2 ;
#   ( 4 ) ŽETON-LINT : TIK žetoni ISO 8601 Z ∧ datumski žetoni ( mesec ≤ 12 ∧ dan ≤ 31 ) ⊙ register-žetonov ;
#   ( 5 ) parnost ⟨⟩ ∧ »« skupno po telesu ; ( 6 ) izhod : RANE ločeno od PRIČ, poimensko z vrstico.
# NAMERNA PAST ⊙ I-4 ⟨PREIZKUS-PADA-NA-TELO⟩ : to telo nosi točno ×1 U+2014 ( namerna rana spodaj ) ; edina dovoljena lastna rana.
# — namerna past : kanarek mrtev ( ×0 ) = padec enako kakor presežek ( ≥ 2 ) ⊙ §52 ∧ ⟨MERILEC-SE-MERI⟩.
# PADC-JAVNO ⊙ ⟨ZAKON-PADEC-NI-MOLK⟩ 2354 : peskov awk zastruplja verigo primerjav == po multibajtnih znakih ( izmerjeno : »« zadetek utiša družino ⟨⟩ ) ⇒ kura : regeks-mašina ( match ∧ gsub ), primerjav == po znakih ×0, črtice zgrajene s printf ⊙ ⟨PROTOKOL-VSEENO⟩.
# MEJA javno : citat = par »« v isti vrstici ( osamljen » v večvrstičnem citatu : znaki znotraj njega štejejo konzervativno kot rane ) ; CJK vrstično ; žetoni globalno.

U2014=$(printf '\xe2\x80\x94')
U2013=$(printf '\xe2\x80\x93')
UFFFD=$(printf '\xef\xbf\xbd')
IME="$0"

ZNAC=$(printf '\xc2\xbb' | awk '{ print length($0) }')
if [ "$ZNAC" != "1" ]; then echo "  ⟨⚠⟩ bajtni način piska : izmere so sumljive ⊙ ⟨PROTOKOL-VSEENO⟩"; fi

SLEDIL () {  # ⟨datoteka⟩ : R ∧ P TIP vrstica šteto ∧ PAR ⟨ ⟩ » « skupno
  awk -v re14="$U2014" -v re13="$U2013" -v refd="$UFFFD" '
    { ln = $0 ; rest = ln
      p14 = 0 ; p13 = 0 ; pfd = 0
      while (match(rest, /»[^«]*«/)) {
        span = substr(rest, RSTART, RLENGTH)
        p14 += gsub(re14, "x", span)
        p13 += gsub(re13, "x", span)
        pfd += gsub(refd, "x", span)
        rest = substr(rest, 1, RSTART - 1) substr(rest, RSTART + RLENGTH)
      }
      r14 = gsub(re14, "x", rest)
      r13 = gsub(re13, "x", rest)
      rfd = gsub(refd, "x", rest)
      if (p14 > 0) print "P U+2014", NR, p14
      if (p13 > 0) print "P U+2013", NR, p13
      if (pfd > 0) print "P U+FFFD", NR, pfd
      if (r14 > 0) print "R U+2014", NR, r14
      if (r13 > 0) print "R U+2013", NR, r13
      if (rfd > 0) print "R U+FFFD", NR, rfd
      t = ln ; qo += gsub(/»/, "x", t)
      t = ln ; qc += gsub(/«/, "x", t)
      t = ln ; gl += gsub(/⟨/, "x", t)
      t = ln ; gd += gsub(/⟩/, "x", t)
    }
    END { print "PAR", gl + 0, gd + 0, qo + 0, qc + 0 }
  ' "$1"
}

CJK_RANE () {  # ⟨datoteka⟩ : vrstice s CJK tujkami ( meja javno : vrstično )
  grep -nP '[\x{3000}-\x{303F}\x{3040}-\x{30FF}\x{3400}-\x{4DBF}\x{4E00}-\x{9FFF}\x{F900}-\x{FAFF}\x{FF00}-\x{FFEF}]' "$1" 2>/dev/null | cut -d: -f1
}

ZETON_RANE () {  # ⟨datoteka⟩ : žetonske rane TIK ∧ DATUM ∧ DATUM-ISO, globalno
  local F="$1" LIN VR REST TOK DAT ISO
  grep -nP 'TIK[ ]+[0-9]' "$F" 2>/dev/null | while read -r LIN; do
    VR=${LIN%%:*}; REST=${LIN#*:}
    TOK=$(printf '%s' "$REST" | grep -oP 'TIK[ ]+[0-9][^ ,;)]*' | head -1)
    if ! printf '%s' "$TOK" | grep -qP '^TIK[ ]+20[0-9]{2}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])T([01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9]Z$'; then
      echo "TIK|$VR|$TOK"
    fi
  done
  grep -nP '[0-9]{1,2}\. [0-9]{1,2}\. [0-9]{4}' "$F" 2>/dev/null | while read -r LIN; do
    VR=${LIN%%:*}; REST=${LIN#*:}
    printf '%s' "$REST" | grep -oP '[0-9]{1,2}\. [0-9]{1,2}\. [0-9]{4}' | while read -r DAT; do
      if ! printf '%s' "$DAT" | grep -qP '^(0?[1-9]|[12][0-9]|3[01])\. (0?[1-9]|1[0-2])\. [0-9]{4}$'; then
        echo "DATUM|$VR|$DAT"
      fi
    done
  done
  grep -nP '20[0-9]{2}-[0-9]{2}-[0-9]{2}' "$F" 2>/dev/null | while read -r LIN; do
    VR=${LIN%%:*}; REST=${LIN#*:}
    printf '%s' "$REST" | grep -oP '20[0-9]{2}-[0-9]{2}-[0-9]{2}' | while read -r ISO; do
      if ! printf '%s' "$ISO" | grep -qP '^20[0-9]{2}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'; then
        echo "DATUM-ISO|$VR|$ISO"
      fi
    done
  done
}

IZPISI () {  # ⟨datoteka⟩ : poročilo ∧ zadnja vrstica RAN=š PRIC=š
  local F="$1" A B C D E GL=0 GD=0 QO=0 QC=0 RANE=0 PRICE=0
  while read -r A B C D E; do
    case "$A" in
      R) echo "    rana $B ×$D @vrstica $C"; RANE=$((RANE+D)) ;;
      P) echo "    priča $B ×$D @vrstica $C ( znotraj »« ⊙ K2 )"; PRICE=$((PRICE+D)) ;;
      PAR) GL="$B"; GD="$C"; QO="$D"; QC="$E" ;;
    esac
  done < <(SLEDIL "$F")
  echo "    ⟨⟩ $GL/$GD"
  [ "$GL" != "$GD" ] && { echo "    rana ⟨⟩ NEPARNI $GL/$GD"; RANE=$((RANE+1)); }
  echo "    »« $QO/$QC"
  [ "$QO" != "$QC" ] && { echo "    rana »« NEPARNI $QO/$QC"; RANE=$((RANE+1)); }
  while read -r VR; do echo "    rana CJK tujek @vrstica $VR"; RANE=$((RANE+1)); done < <(CJK_RANE "$F")
  while IFS='|' read -r TIP VR TOK; do [ -n "$TIP" ] && { echo "    žetonska rana $TIP @vrstica $VR : $TOK"; RANE=$((RANE+1)); }; done < <(ZETON_RANE "$F")
  echo "RAN=$RANE PRIC=$PRICE"
}

if [ "$1" = "SEBI" ]; then
  echo "ZAMERA SEBI ⊙ UKZ »instrument se naj nauči sebi zameriti.« : cenzus nad lastnim telesom $IME"
  IZPISI "$IME" | grep -v '^RAN='
  echo "ZAMERA SEBI ⊢ instrument nosi rano ( namerna past ), pade vsak zagon : živost ⊙ I-4 ∧ §52"
  exit 1
fi

if [ "$1" = "TELO" ] && [ -n "$2" ]; then
  if [ ! -f "$2" ]; then echo "  ⟨⚠⟩ telo ⟨$2⟩ ni najdeno"; exit 4; fi
  echo "CENZUS-ROKA v2.0 ⊙ $2"
  SAMO=$(IZPISI "$IME")
  SAMR=$(printf '%s\n' "$SAMO" | grep -oP 'RAN=[0-9]+' | head -1 | cut -d= -f2)
  if [ "${SAMR:-x}" = "1" ]; then
    echo "  1. zamera sebi ⊙ kanarek živ ( ×1 U+2014 namerna past ), telo sicer čisto ⊢ I-4"
  elif [ "${SAMR:-x}" = "0" ]; then
    echo "  1. zamera sebi ⊢ PADC : kanarek MRTV ( ×0 lastnih ran = instrument bi lagal, da je čist ) ⊙ §52"
    printf '%s\n' "$SAMO"; exit 2
  else
    echo "  1. zamera sebi ⊢ PADC : lastnih ran $SAMR ( dovoljena ×1 namerna ) :"
    printf '%s\n' "$SAMO"; exit 2
  fi
  echo "  2. cenzus telesa ⟨$2⟩ :"
  TELOI=$(IZPISI "$2")
  printf '%s\n' "$TELOI" | grep -v '^RAN='
  TR=$(printf '%s\n' "$TELOI" | grep -oP 'RAN=[0-9]+' | head -1 | cut -d= -f2)
  TP=$(printf '%s\n' "$TELOI" | grep -oP 'PRIC=[0-9]+' | head -1 | cut -d= -f2)
  echo "  izmera : rane ${TR:-0} | priče ${TP:-0}"
  if [ "${TR:-0}" = "0" ]; then echo "  ZELENO ⊢ telo čisto ( priče ⟨ne⟩ rane ⊙ K2 )"; exit 0
  else echo "  RDEČE ⊢ rane ${TR}"; exit 1; fi
fi

echo "raba : bash cenzus-roka-v2.0.sh TELO ⟨datoteka⟩ | SEBI"
exit 3