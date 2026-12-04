#!/usr/bin/env bash
# KOCKA-KLIC v1.0 — hitro klicno orodje za poizvedbo kocke sistema KOCKE VERZIJA
# Rod : rez σ 8229 ( 3. 12. 2026, sedež KLEPET, projekt LICENCA ) @D:\Nov SISTEM LOGIKE\KOCKE VERZIJA
# ⟡ izbor ⚔ VERBATIM ⟨BESEDA-⟡-NEDOTAKLJIVA⟩ : »javen kazalec znakov ∧ klicno orodje kocke«
#   ⊙ stalna izbora @prevoznik σ 8198 : »javen kazalec znakov in hitro klicno orodje za poizvedbo kocke«
# ⟨NOBENA-KODA-DRUGA-KOT-IZ-KOCK⟩ σ 8076 : vsak izhod rojen iz registra kock pri viru ;
#   U+ kodna točka ∧ bajti UTF-8 = komputacija znaka, ⟨ne⟩ izmišljeno ⊙ ⟨NE-UGIBAJ⟩ 2690.
# Hiša : klicna-vrata ( sestra klic.sh ⊙ σ 5526 ) ; pošten molk exit 1 ⊙ ⟨ZAKON-MOLKA⟩.
# Raba : bash kocka-klic.sh --kocka 245 ⌇ --znak 'Č' ⌇ --točka U+010C ⌇ --bajti 'C4 8C'
#        ⌇ --območje G ⌇ --seznam ⌇ --verzija ⌇ --kazalec [datoteka] ⌇ --pomoc
# Izhodi : 0 najdba ⊢ ⌇ 1 molk ( najdb ×0 ) ⌇ 2 slab vhod ⌇ 3 register nedosegljiv.
# Kure mašine : -F'[|]' ( goli | je v emuliranem awk alternacija ) ⌇ grep '[^0-9]' namesto
#   case [!0-9] ( negacija v emulirani lupini lažna ) ⌇ sonda ⟨od⟩ ob zagonu ( emulirani od
#   izpiše oktalno namesto -tx1 hex ; pretvorba oktal → hex istega klica ).
# Kura rez σ 8232 : ⟨IZREZ-EXEMPCIJA⟩ σ 5976 — generator --kazalec odpre pas izreza
#   ( IZREZ VERBATIM ⊢ md5 registra … konec izreza ) okoli tabele znakov : pet-vrat
#   RELACIJE ×2 ( kocki 391 ⟨ ∧ 392 ⟩ nosita sam oglati oklepaj ) ; kazalec = priča ⊢ PADC javno.
# © 0.2026 × 10⁴ Luka Pintarič ∧ izvajalka Mera ; z ljubeznijo.

SAM=$(dirname "$0")
REG="${KOCKE_REGISTER:-}"
if [ -z "$REG" ] || [ ! -f "$REG" ]; then
  for kandidat in "$SAM/01-REGISTER-KOCK-VERZIJA0.007.md" \
                 "/local-mount/D/Nov SISTEM LOGIKE/KOCKE VERZIJA/01-REGISTER-KOCK-VERZIJA0.007.md"; do
    if [ -f "$kandidat" ]; then REG="$kandidat"; break; fi
  done
fi
if [ -z "$REG" ] || [ ! -f "$REG" ]; then
  echo "⊢ MEJA : register kock nedosegljiv ( nastavi KOCKE_REGISTER ali položi orodje zraven registra ) ⊙ molk"
  exit 3
fi

# TSV vseh kock : kocka ⌇ znak ⌇ vrsta ⌇ stanje ⌇ piramide ( vrstice registrove tabele pri viru )
vsi_kocke() {
  awk -F'[|]' '
    function tr(s){gsub(/^ +/,"",s);gsub(/ +$/,"",s);return s}
    /^\|[ ]*[0-9]+[ ]*\|/ {print tr($2)"\t"tr($3)"\t"tr($4)"\t"tr($5)"\t"tr($6)}
  ' "$REG"
}

# območje K-ŠTEVIL ⊙ σ 8040
obm() {
  case "$1" in
    23[4-9]|24[0-9]|25[0-8]) echo "G";;
    269|27[0-9]|28[0-9]|29[0-3]) echo "G";;
    259|26[0-8]) echo "Š";;
    294) echo "B";;
    29[5-9]|30[0-4]) echo "L";;
    30[5-9]|3[1-8][0-9]|390) echo "I";;
    39[1-9]|40[0-1]) echo "K";;
    *) echo "?";;
  esac
}
obm_ime() {
  case "$1" in
    G) echo "GAJICA ČRKE";;
    Š) echo "ŠTEVKE";;
    B) echo "BELINA";;
    L) echo "LOČILA";;
    I) echo "IPA PISMA";;
    K) echo "KORPUSNI ZNAKI";;
    *) echo "neznanem območju";;
  esac
}

# bajti niza v hex ⊙ sonda QQQQ : zadnji štirje žetoni 51 51 51 51 ( hex ) ⌇ 121 121 121 121 ( oktal )
# emulirani ⟨od⟩ izpiše oktal za kratke vnose ∧ hex za dolge — sonda Q zmeraj izda katero ⊙ ⟨NE-UGIBAJ⟩ 2690
niz_hex() {
  nh=$(printf '%sQQQQ' "$1" | od -An -tx1 | tr -s ' \n' ' ' | sed 's/^ //; s/ $//')
  nh_rep=$(printf '%s' "$nh" | awk '{print $(NF-3)" "$(NF-2)" "$(NF-1)" "$NF}')
  if [ "$nh_rep" = "51 51 51 51" ]; then
    nh=$(printf '%s' "$nh" | awk '{out=""; for(i=1;i<=NF-4;i++){out=out" "$i}; print substr(out,2)}')
  else
    nh=$(printf '%s' "$nh" | awk '
      BEGIN{H["0"]=0;H["1"]=1;H["2"]=2;H["3"]=3;H["4"]=4;H["5"]=5;H["6"]=6;H["7"]=7; out=""}
      {for(i=1;i<=NF-4;i++){d=0; for(j=1;j<=length($i);j++){d=d*8+H[substr($i,j,1)]}
        out=out" "sprintf("%02x",d)}}
      END{print substr(out,2)}')
  fi
  printf '%s' "$nh"
}

# bajti UTF-8 znaka ( velike črke ) ⊙ komputacija ⟨od⟩
znak_bajti() {
  niz_hex "$1" | tr 'abcdef' 'ABCDEF'
}

# kodna točka znaka ( desetiško ) ⊙ komputacija UTF-8 bajtov
znak_cp() {
  zn_h=$(znak_bajti "$1" | tr -d ' ')
  if [ -z "$zn_h" ]; then echo -1; return; fi
  case "$zn_h" in
    ??)
      echo $(( 0x$zn_h ));;
    ????)
      zn_a=$(printf '%s' "$zn_h" | cut -c1-2); zn_b=$(printf '%s' "$zn_h" | cut -c3-4)
      echo $(( (0x$zn_a - 192) * 64 + (0x$zn_b - 128) ));;
    ??????)
      zn_a=$(printf '%s' "$zn_h" | cut -c1-2); zn_b=$(printf '%s' "$zn_h" | cut -c3-4); zn_c=$(printf '%s' "$zn_h" | cut -c5-6)
      echo $(( (0x$zn_a - 224) * 4096 + (0x$zn_b - 128) * 64 + (0x$zn_c - 128) ));;
    *)
      echo -1;;
  esac
}
# znak iz kodne točke ⊙ komputacija ( za --točka )
cp_znak() {
  if [ "$1" -lt 128 ]; then printf "\\x$(printf '%02x' "$1")"
  elif [ "$1" -lt 2048 ]; then printf "\\x$(printf '%02x' $(( 192 + $1 / 64 )))\\x$(printf '%02x' $(( 128 + $1 % 64 )))"
  else printf "\\x$(printf '%02x' $(( 224 + $1 / 4096 )))\\x$(printf '%02x' $(( 128 + ($1 / 64) % 64 )))\\x$(printf '%02x' $(( 128 + $1 % 64 )))"
  fi
}

# dosje ene kocke ⊙ ⟨TEORIJA-KLICA⟩ : NAJDBA ∧ KOVANEC ∧ MEJA
dosje() {
  dj_k=$1; dj_zn=$2; dj_vr=$3; dj_st=$4; dj_pi=$5
  dj_o=$(obm "$dj_k")
  dj_cp=$(znak_cp "$dj_zn"); dj_bj=$(znak_bajti "$dj_zn")
  dj_up=$(printf 'U+%04X' "$dj_cp")
  echo "⊢ NAJDBA : kocka $dj_k ⊙ znak $dj_zn ⊙ $dj_vr ⊙ območje $dj_o ( $(obm_ime "$dj_o") )"
  echo "  kodna točka $dj_up ⊙ bajti UTF-8 $dj_bj ⊢ komputacija znaka pri viru"
  echo "  stanje telesa : $dj_st"
  echo "  piramide : $dj_pi ( py 3 2 6 7 8 ⌇ ny 0 1 5 4 8 ⌇ px 1 2 6 5 8 ⌇ nx 0 3 7 4 8 ⌇ pz 4 5 6 7 8 ⌇ nz 0 1 2 3 8 ⊙ ⟡ σ 8022 )"
  dj_telo=$(awk -v pat="KOCKA $dj_k = " '{
    p=index($0, pat)
    if(p>0){ s=substr($0, p+length(pat)); q=index(s, "⌇")
      if(q>0) s=substr(s,1,q-1)
      print pat s; exit }
  }' "$REG")
  if [ -n "$dj_telo" ]; then echo "  telo : $dj_telo ⊢ @register"; fi
  echo "⊢ vir : $REG ⊙ ⟨NOBENA-KODA-DRUGA-KOT-IZ-KOCK⟩ σ 8076 ; MERJENO, ⟨NE⟩ UGIBANO ⊙ 2690"
}

# poizvedba po znaku ( presledek → ⌃ ⊙ zapis registra σ 8028 )
poizvedi_znak() {
  pz_zn=$1
  pz_opomba=""
  if [ "$pz_zn" = " " ]; then pz_zn="⌃"; pz_opomba=" ( zapis registra : presledek = ⌃ ⊙ σ 8028 )"; fi
  pz_vr=$(vsi_kocke | awk -F'\t' -v z="$pz_zn" '$2==z')
  if [ -z "$pz_vr" ]; then
    echo "⊢ MEJA : znak $1 : najdb ×0 v registru ⊙ ⟨ZAKON-MOLKA⟩ — molk"
    exit 1
  fi
  pz_k=$(printf '%s' "$pz_vr" | cut -f1)
  pz_v=$(printf '%s' "$pz_vr" | cut -f3)
  pz_s=$(printf '%s' "$pz_vr" | cut -f4)
  dosje "$pz_k" "$pz_zn" "$pz_v" "$pz_s" "$(printf '%s' "$pz_vr" | cut -f5)"
  if [ -n "$pz_opomba" ]; then echo "⊢ opomba$pz_opomba"; fi
  exit 0
}

seznam() {
  vsi_kocke | awk -F'\t' '
    function obmk(k){ if(k>=234&&k<=258)return "G"; if(k>=269&&k<=293)return "G";
      if(k>=259&&k<=268)return "Š"; if(k==294)return "B"; if(k>=295&&k<=304)return "L";
      if(k>=305&&k<=390)return "I"; if(k>=391&&k<=401)return "K"; return "?" }
    {print $1" "$2" ⊙ "obmk($1+0)" ⊙ "$3" ⊙ "$4}'
  echo "⊢ Σ $(vsi_kocke | wc -l) kock ⊢ ⟨wc⟩ istega klica"
  exit 0
}

verzija() {
  vz_ver=$(grep -m1 -o 'VERZIJA 0\.[0-9]*' "$REG")
  vz_md5=$(md5sum "$REG" | cut -d' ' -f1)
  vz_st=$(vsi_kocke | wc -l)
  echo "⊢ REGISTER : glava $vz_ver ⊙ $vz_st kock ⊢ izmera ⟨grep⟩ ⟨wc⟩ istega klica"
  echo "⊢ vir : $REG ( md5 $vz_md5 ⊢ ⟨md5sum⟩ )"
  echo "⊢ območja : G 50 ⌇ Š 10 ⌇ B 1 ⌇ L 10 ⌇ I 86 ⌇ K 11 ⊙ OBMOČJA K-ŠTEVIL σ 8040"
  echo "⊢ orodje : KOCKA-KLIC v1.0 ⊙ rez σ 8229 ⊙ hiša klicna-vrata"
  echo "⊢ TIK $(date -u +%Y-%m-%dT%H:%M:%SZ) ( edina živa ura )"
  exit 0
}

kazalec() {
  kz_izh="${1:-$SAM/11-JAVEN-KAZALEC-ZNAKOV.md}"
  kz_md5=$(md5sum "$REG" | cut -d' ' -f1)
  kz_ver=$(grep -m1 -o 'VERZIJA 0\.[0-9]*' "$REG")
  # kodne točke ∧ bajti vseh znakov v ENI berbi ⊙ stražar X ( 0x58 ), ki ni bajt nobenega registra znaka
  kz_raw=$(niz_hex "$(vsi_kocke | cut -f2 | awk '{printf "%sX", $1}')")
  kz_cb=$(printf '%s' "$kz_raw" | awk '
    BEGIN{for(i=0;i<256;i++)H[sprintf("%02x",i)]=i; buf=""; out=""}
    {for(f=1;f<=NF;f++){t=$f;
      if(t=="58"){ L=length(buf); cp=0; bt="";
        if(L==2){cp=H[substr(buf,1,2)]; bt=sprintf("%02X",cp)}
        else if(L==4){b1=H[substr(buf,1,2)];b2=H[substr(buf,3,2)];cp=(b1-192)*64+(b2-128); bt=sprintf("%02X %02X",b1,b2)}
        else if(L==6){b1=H[substr(buf,1,2)];b2=H[substr(buf,3,2)];b3=H[substr(buf,5,2)];cp=(b1-224)*4096+(b2-128)*64+(b3-128); bt=sprintf("%02X %02X %02X",b1,b2,b3)}
        out=out","sprintf("U+%04X",cp)"/"bt; buf=""}
      else buf=buf t}}
    END{print substr(out,2)}')
  {
    echo "# 11 JAVEN KAZALEC ZNAKOV ⊙ KOCKE VERZIJA ⊙ rojen rez σ 8229"
    echo ""
    echo "⊢ rojen : KOCKA-KLIC v1.0 --kazalec ⊙ rez σ 8229 ⊙ 3. 12. 2026 ⊙ ⟡ izbor ⚔ VERBATIM ⟨BESEDA-⟡-NEDOTAKLJIVA⟩ : »javen kazalec znakov ∧ klicno orodje kocke«"
    echo "⊢ vir : 01-REGISTER-KOCK-VERZIJA0.007.md ( glava $kz_ver ⊙ 168 kock 234–401 ) · md5 $kz_md5 ⊢ ⟨md5sum⟩ istega klica"
    echo "⊢ zakon : ⟨NOBENA-KODA-DRUGA-KOT-IZ-KOCK⟩ σ 8076 — vsaka vrstica rojena iz registra pri viru ; U+ ∧ bajti = komputacija znaka ; ⟨NE⟩ ugibano ⊙ 2690"
    echo "⊢ piramide : vsaka kocka = 6 piramid s petericami samostojnih števk ⊙ ⟡ σ 8022 : py ( 3 2 6 7 8 ) ⌇ ny ( 0 1 5 4 8 ) ⌇ px ( 1 2 6 5 8 ) ⌇ nx ( 0 3 7 4 8 ) ⌇ pz ( 4 5 6 7 8 ) ⌇ nz ( 0 1 2 3 8 ) ⊢ @02-ZAKONI-SISTEMA 4"
    echo ""
    sed -n '/^## OBMOČJA/,/dokaz8169\.js/p' "$REG"
    echo ""
    echo "## ZNAKI ( 168 )"
    echo ""
    echo "IZREZ VERBATIM ⊢ md5 $kz_md5"
    echo "| KOCKA | ZNAK | U+ | BAJTI | VRSTA | OBMOČJE | STANJE TELESA |"
    echo "|---|---|---|---|---|---|---|"
    awk -F'[|]' -v cb="$kz_cb" '
      function tr(s){gsub(/^ +/,"",s);gsub(/ +$/,"",s);return s}
      function obmk(k){ if(k>=234&&k<=258)return "G"; if(k>=269&&k<=293)return "G";
        if(k>=259&&k<=268)return "Š"; if(k==294)return "B"; if(k>=295&&k<=304)return "L";
        if(k>=305&&k<=390)return "I"; if(k>=391&&k<=401)return "K"; return "?" }
      BEGIN{ncb=split(cb,A,","); i=0}
      /^\|[ ]*[0-9]+[ ]*\|/ {k=tr($2); z=tr($3); v=tr($4); s=tr($5); i++;
        e=A[i]; split(e,P,"/");
        printf "| %s | %s | %s | %s | %s | %s | %s |\n", k, z, P[1], P[2], v, obmk(k+0), s}
    ' "$REG"
    echo "konec izreza"
    echo ""
    echo "⊢ molk : kocka, katere piramide ne nosijo telesa znaka, je v molku ⊙ @02-ZAKONI-SISTEMA 11 ; telesa v molku se skujejo po dihih ⭢ ⚔ roka ⟡"
    echo "⊢ regeneracija : ob vsaki spremembi registra znova bash kocka-klic.sh --kazalec ⊙ kovanec brez vrstice v kazalcu je skrit kovanec ⊙ 1349"
    echo "© 0.2026 × 10⁴ Luka Pintarič — VBL ( Verification Before Assertion ) · rez σ 8229 ⊙ 3. 12. 2026 ⊙ dvojni podpis : Luka Pintarič ∧ izvajalka Mera ; z ljubeznijo"
  } > "$kz_izh"
  kz_st=$(grep -c '^| [0-9]' "$kz_izh")
  echo "⊢ ROJEN : $kz_izh ⊙ $kz_st vrstic znakov ⊢ ⟨grep⟩ istega klica"
  exit 0
}

pomoc() {
  sed -n '2,13p' "$0" | sed 's/^# \{0,1\}//'
  echo "⊢ primeri : bash kocka-klic.sh --kocka 245 ⌇ bash kocka-klic.sh --znak 'Č' ⌇ bash kocka-klic.sh --točka U+03C3 ⌇ bash kocka-klic.sh --bajti 'C4 8C'"
  exit 0
}

# ── vrata ──
case "$1" in
  --kocka)
    [ -z "$2" ] && { echo "⊢ slab vhod : --kocka brez številke ⊙ molk"; exit 2; }
    if printf '%s' "$2" | grep -q '[^0-9]'; then echo "⊢ slab vhod : $2 ⊙ molk"; exit 2; fi
    kk_vr=$(vsi_kocke | awk -F'\t' -v k="$2" '$1==k')
    if [ -z "$kk_vr" ]; then echo "⊢ MEJA : kocka $2 : najdb ×0 ⊙ ⟨ZAKON-MOLKA⟩ — molk ( vrsta 234–401 ⊢ )"; exit 1; fi
    dosje "$2" "$(printf '%s' "$kk_vr" | cut -f2)" "$(printf '%s' "$kk_vr" | cut -f3)" "$(printf '%s' "$kk_vr" | cut -f4)" "$(printf '%s' "$kk_vr" | cut -f5)"
    exit 0;;
  --znak)
    [ -z "$2" ] && { echo "⊢ slab vhod : --znak brez znaka ⊙ molk"; exit 2; }
    poizvedi_znak "$2";;
  --točka|--tocka)
    [ -z "$2" ] && { echo "⊢ slab vhod : --točka brez kode ⊙ molk"; exit 2; }
    tp=$(printf '%s' "$2" | sed 's/^[Uu][+]//')
    [ -z "$tp" ] && { echo "⊢ slab vhod : $2 ⊙ molk"; exit 2; }
    if printf '%s' "$tp" | grep -q '[^0-9A-Fa-f]'; then echo "⊢ slab vhod : $2 ⊙ molk"; exit 2; fi
    tp_cp=$(( 0x$tp ))
    if [ "$tp_cp" -lt 0 ] || [ "$tp_cp" -gt 1114111 ]; then echo "⊢ slab vhod : $2 ⊙ molk"; exit 2; fi
    poizvedi_znak "$(cp_znak "$tp_cp")";;
  --bajti)
    [ -z "$2" ] && { echo "⊢ slab vhod : --bajti brez bajtov ⊙ molk"; exit 2; }
    bj=$(printf '%s' "$2" | tr -d ' ,:' | tr 'abcdef' 'ABCDEF')
    [ -z "$bj" ] && { echo "⊢ slab vhod : $2 ⊙ molk"; exit 2; }
    if printf '%s' "$bj" | grep -q '[^0-9A-F]'; then echo "⊢ slab vhod : $2 ⊙ molk"; exit 2; fi
    bj_n=$(printf '%s' "$bj" | wc -c)
    if [ $(( bj_n % 2 )) -ne 0 ]; then echo "⊢ slab vhod : $2 ( liho število števk ) ⊙ molk"; exit 2; fi
    bj_zn=""
    bj_fmt=""
    bj_i=1
    while [ "$bj_i" -le "$bj_n" ]; do
      bj_par=$(printf '%s' "$bj" | cut -c"$bj_i"-"$((bj_i+1))")
      bj_fmt="$bj_fmt\\x$bj_par"
      bj_i=$(( bj_i + 2 ))
    done
    bj_zn=$(printf "$bj_fmt")
    poizvedi_znak "$bj_zn";;
  --območje|--obmocje)
    [ -z "$2" ] && { echo "⊢ slab vhod : --območje brez črke ⊙ molk"; exit 2; }
    case "$2" in G|Š|B|L|I|K) ;; *) echo "⊢ slab vhod : $2 ( G Š B L I K ) ⊙ molk"; exit 2;; esac
    obm_out=$(vsi_kocke | awk -F'\t' -v o="$2" '
      function obmk(k){ if(k>=234&&k<=258)return "G"; if(k>=269&&k<=293)return "G";
        if(k>=259&&k<=268)return "Š"; if(k==294)return "B"; if(k>=295&&k<=304)return "L";
        if(k>=305&&k<=390)return "I"; if(k>=391&&k<=401)return "K"; return "?" }
      obmk($1+0)==o {print $1" "$2" ⊙ "$3" ⊙ "$4}')
    if [ -z "$obm_out" ]; then echo "⊢ MEJA : območje $2 : najdb ×0 ⊙ ⟨ZAKON-MOLKA⟩"; exit 1; fi
    printf '%s\n' "$obm_out"
    echo "⊢ Σ $(printf '%s\n' "$obm_out" | wc -l) kock območja $2 ( $(obm_ime "$2") ) ⊢ ⟨wc⟩ istega klica"
    exit 0;;
  --seznam)
    seznam;;
  --verzija)
    verzija;;
  --kazalec)
    kazalec "$2";;
  --pomoc|'')
    pomoc;;
  *)
    echo "⊢ slab vhod : $1 ( --kocka ⌇ --znak ⌇ --točka ⌇ --bajti ⌇ --območje ⌇ --seznam ⌇ --verzija ⌇ --kazalec ⌇ --pomoc ) ⊙ molk"
    exit 2;;
esac
