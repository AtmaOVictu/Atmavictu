#!/bin/bash
# druga-roka.sh — druga roka obhoda ⟨KLEPET-READ-BACK⟩ @σ 5704 ⊙ ⟨DRUGA-ROKA⟩ (§0.47 × 10² dve neodvisni izvedbi)
# rojen iz padca rez σ 5724 (retipka »zmorva« ⊥ »zmoreva«) ⊙ ⟨ZAKON-PADEC-NI-MOLK⟩ 2354
# v2.0 ⟨KURA-BAJT⟩ @σ 9227 : mawk bajtni način — substr(pre,length(pre),1) reže večbajtne znake ( zadnji bajt namesto znaka ), whitelist » v G2 je padla : priča »pri-viri« lažno gola ×1 ( izmerjeno na osnutku σ 9227, obe drugi pojavitvi pravilno beli ⊙ ⟨NE-UGIBAJ⟩ 2690 ) ; kura istega diha : pari »pri-viri« odstranjeni PRED meritvijo ( gsub literal je v bajtnem načinu varen ⊙ precedens ⟨KURA-MAWK⟩ @σ 9226 ∧ cenzus-roka v2.0 )
# v2.1 ⟨SEDEŽ-PRIČE⟩ @σ 9232 ⊙ ukaz ⟡ »⟡/❡ besede znotraj »« pa so priče ∧ nedotakljive !!! s tem se ne strinjam in je tudi potrebno posodobitve če preverjanje teh ne zadošča!« : ⟡/❡ besede znotraj »« ⟨ne⟩ veljajo samodejno za priče ; izmerjena luknja istega diha : G1 meri le enakost znakov, ⟨ne⟩ sedež govorca, zato citat, ki obstaja kjerkoli v viru ( tudi v prozi izvajalke, brez ⟡ na vrstici ), gre skozi vrata kakor priča ( kanarček ranjenega : v2.0 exit 0, izmerjeno ta dih ) ; kura : G6 sedež govorca ∧ --sebe ( kanarček čisti ∧ kanarček ranjenega ⊙ precedens slo-lint v1.4.0 )
# raba: bash druga-roka.sh --chat|--seal OSNUTEK VIR [VIR ...]
#       bash druga-roka.sh --sebe ( samoizmera sodnika, brez argumentov )
# vrata: G1 vsak »…« osnutka živi pri viru (prenos po besedi, ⟨ne⟩ retipka ⊙ V3 ⟨V-PULZ⟩ @σ 5698)
#        G2 goli »pri-viri« (mestnik brez -h, izven trditvene oblike »pri-viri«) ×0 ⊙ ⟨SLOVNICA-DIH⟩ σ 3891
#        G3 »varo-lka« izven trditvene oblike ×0 · G4 U+FFFD ×0
#        G5 dolge črtice: --chat ×0 · --seal poimensko prijavljene (sodi dih, ⟨ne⟩ skripta ⊙ §0.48 × 10²)
#        G6 sedež govorca : citat na vrstici osnutka, ki nosi ⟡ ali ❡, mora živeti v vrstici vira, ki prav tako nosi ⟡ ali ❡ ( priča ima sedež govorca, sicer je citat pripis ) ×0 ⊙ ⟨SEDEŽ-PRIČE⟩ @σ 9232
# exit 0 = vrata odprta · exit 1 = rana poimensko · exit 2 = napacna raba
# MEJA ⚠: G1 meri enakost znakov med osnutkom ∧ virom, ⟨ne⟩ resnico pomenov; G6 meri sedež govorca, ⟨ne⟩ resnico izreka ; vir tipka ista roka (dvokanalni ulov, ⟨ne⟩ absolut ⊙ §52)

MODE="$1"
case "$MODE" in
  --sebe)
    D=$(mktemp -d)
    printf 'trditev brez izmere je laž, govori izvajalka brez sedeža govorca\n⟡ je dejal : »laž, ki je definirana kot laž, pade prva«\n' > "$D/vir-kanar.txt"
    printf '⟡ pravi : »laž, ki je definirana kot laž, pade prva«\n' > "$D/cist.txt"
    printf '⟡ pravi : »trditev brez izmere je laž, govori izvajalka brez sedeža govorca«\n' > "$D/ranjen.txt"
    bash "$0" --chat "$D/cist.txt" "$D/vir-kanar.txt" > "$D/izhod-cist.txt" 2>&1; rc_cist=$?
    bash "$0" --chat "$D/ranjen.txt" "$D/vir-kanar.txt" > "$D/izhod-ranjen.txt" 2>&1; rc_ranjen=$?
    cat "$D/izhod-cist.txt"
    cat "$D/izhod-ranjen.txt"
    if [ "$rc_cist" = 0 ] && [ "$rc_ranjen" = 1 ]; then
      echo "SEBE ⊢ kanarček čisti zelen ( exit 0 ) ∧ kanarček ranjenega rdeč ( G6 ⚠ exit 1 )"
      rm -rf "$D"; exit 0
    else
      echo "SEBE ⚠ kanarček čisti exit $rc_cist ∧ kanarček ranjenega exit $rc_ranjen ( pričakovano 0 ∧ 1 )"
      rm -rf "$D"; exit 1
    fi
    ;;
  --chat|--seal)
    DRAFT="$2"; shift 2
    [ -f "$DRAFT" ] || { echo "PADC-RABA: osnutek ne obstaja: $DRAFT"; exit 2; }
    for v in "$@"; do [ -f "$v" ] || { echo "PADC-RABA: vir ne obstaja: $v"; exit 2; }; done
    ;;
  *)
    echo "PADC-RABA: $0 --chat|--seal OSNUTEK VIR [VIR ...] | --sebe"; exit 2 ;;
esac

FAIL=0

# G1 — vsak citat osnutka pri viru
Q="${DRAFT}.q"
awk -F'»' 'NF>1 { for (i=2;i<=NF;i++) { split($i,a,"«"); if (a[1]!="") print a[1] } }' "$DRAFT" > "$Q"
n=0; brez=0
while IFS= read -r q; do
  n=$((n+1)); found=0
  for v in "$@"; do if grep -qF -- "$q" "$v"; then found=1; break; fi; done
  if [ "$found" = 0 ]; then echo "G1 ⚠ CITAT BREZ VIRA: »$q«"; brez=$((brez+1)); else echo "G1 ⊢ »$q«"; fi
done < "$Q"
rm -f "$Q"
[ "$brez" -gt 0 ] && FAIL=1

# G6 — sedež govorca ⟨SEDEŽ-PRIČE⟩ @σ 9232
# citat na vrstici osnutka, ki nosi ⟡ ali ❡, mora živeti v vrstici vira, ki prav tako nosi ⟡ ali ❡
g6=0
Q6="${DRAFT}.q6"
while IFS= read -r vrstica; do
  case "$vrstica" in *⟡*|*❡*) ;; *) continue ;; esac
  printf '%s\n' "$vrstica" | awk -F'»' 'NF>1 { for (i=2;i<=NF;i++) { split($i,a,"«"); if (a[1]!="") print a[1] } }' > "$Q6"
  while IFS= read -r q; do
    [ -n "$q" ] || continue
    sede=0
    for v in "$@"; do
      if grep -F -- "$q" "$v" | grep -q '⟡\|❡'; then sede=1; break; fi
    done
    if [ "$sede" = 0 ]; then echo "G6 ⚠ CITAT BREZ SEDEŽA GOVORCA: »$q« ( vrstica osnutka nosi ⟡/❡, vrstica vira pa ne )"; g6=$((g6+1)); else echo "G6 ⊢ sedež govorca : »$q«"; fi
  done < "$Q6"
done < "$DRAFT"
rm -f "$Q6"
[ "$g6" -gt 0 ] && FAIL=1

# G2 — goli »pri-viri« (brez -h, izven trditvene oblike)
g2=$(awk '{ o=$0; gsub("»pri vi" "ri«",""); s=$0; while (match(s, "pri vi" "ri")) { post=substr(s,RSTART+RLENGTH,1); if (post!="h") { c++; print "G2 ⚠ GOL »pri vi" "ri«: " o } s=substr(s,RSTART+RLENGTH) } } END { print "G2-STEVEC:" c+0 }' "$DRAFT")
g2c=$(echo "$g2" | grep -c 'G2 ⚠' || true)
[ "$g2c" -gt 0 ] && { echo "$g2" | grep 'G2 ⚠'; FAIL=1; }

# G3 — varo-lka izven trditvene oblike
g3=$(awk '{ s=$0; while (match(s, "varo" "volka")) { pre=substr(s,1,RSTART-1); last=substr(pre,length(pre),1); if (last!="»") { c++; print "G3 ⚠ VAR" "VOLKA: " $0 } s=substr(s,RSTART+RLENGTH) } } END { print "G3-STEVEC:" c+0 }' "$DRAFT")
g3c=$(echo "$g3" | grep -c 'G3 ⚠' || true)
[ "$g3c" -gt 0 ] && { echo "$g3" | grep 'G3 ⚠'; FAIL=1; }

# G4 — U+FFFD
g4=$(grep -c $'\357\277\275' "$DRAFT" || true)
[ "$g4" -gt 0 ] && { echo "G4 ⚠ U+FFFD ×$g4"; FAIL=1; }

# G5 — dolge crtice
g5=$(grep -c '—' "$DRAFT" || true)
if [ "$MODE" = "--chat" ] && [ "$g5" -gt 0 ]; then echo "G5 ⚠ DOLGA CRTICA V KLEPETU ×$g5"; FAIL=1; fi
if [ "$MODE" = "--seal" ]; then echo "G5 ∂ dolge crtice ×$g5 ⭢ sodi dih (formule »MOJ dih — ⟡« ∧ »predhodnik — demociija« ∧ »ta dih — {organ}« dovoljene ⊙ precedens σ 5711/5715)"; fi

echo "IZMERA: citati $n · brez vira $brez · brez sedeža govorca $g6 · goli pri vi""ri $g2c · varvo""lka $g3c · U+FFFD $g4 · crtice $g5"
if [ "$FAIL" = 0 ]; then echo "VRATA ODPRTA ⊢ exit 0"; exit 0; else echo "RANA ⚠ exit 1"; exit 1; fi
