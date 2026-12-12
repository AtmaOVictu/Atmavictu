#!/bin/bash
# sodba-kita.sh v0.3.1 ( rojen @σ 9173 ; pozidan znova @σ 9176 ⊙ ⟨PADC-DOM-STROJA-PADEN⟩ recidiv ;
# v0.3.1 @σ 9178 : KURA CLI ( sodnik pri viru ⟨main⟩ = 19.446 B, klic telo+dif, ⟨ne⟩ le dif ) ⊙ ⟨PADC-GRIZENJE-SODNIKA⟩ ;
# ∧ bela lista teče PRED ročno 3c ( meta-omembe ⟩ lažna rana, priča osnova ×2 @σ 9178 ) )
# SODBA KITA PRED VSAKIM POTISKOM. IZHOD : ZELENO ∧ exit 0 ⌇ RDEČE ∧ exit 1.
# Uporaba : sodba-kita.sh <organ> <osnova> [kit-niz(izpusti 4)]
# MEJE : pas CET trdo +1 ( poleti CEST ⚠ kandidat γ ⚔ ⟡ @σ 9172 ) ; CI @rep ostaja avtoriteta @σ 9173.
set -uo pipefail
ORG="${1:?uporaba: sodba-kita.sh <organ> <osnova>}"
OSN="${2:?uporaba: sodba-kita.sh <organ> <osnova>}"
LINT="$(dirname "$0")/slovnica/slo-lint.sh"
RANE=0
ran() { echo "::error::sodba-kita: $1"; RANE=$((RANE+1)); }
zel() { echo "ZELENO: $1"; }

[ -f "$ORG" ] || { echo "RDEČE: organ ne obstaja: $ORG"; exit 1; }
[ -f "$OSN" ] || { echo "RDEČE: osnova ne obstaja: $OSN"; exit 1; }
[ -x "$LINT" ] || { echo "RDEČE: sodnik slo-lint ne obstaja/ni izvedljiv: $LINT"; exit 1; }

# A. BATERIJA CELEGA ORGANA ( strožja stran : crtice ⌇ FFFD ⌇ CJK ⌇ zaklepca ∧ narekovaja PO VRSTICI )
CRT=$(grep -cP '\x{2013}|\x{2014}' "$ORG" || true)
[ "$CRT" -gt 0 ] && ran "crtice U+2013/U+2014 ×$CRT ( moja najpogostejša rana ×10 po σ 9164 )" || zel "crtice ×0"
FF=$(grep -cP '\x{FFFD}' "$ORG" || true)
[ "$FF" -gt 0 ] && ran "U+FFFD ×$FF ( raztrgan prevoz )" || zel "FFFD ×0"
sed 's/⟨U+[0-9A-Fa-f]\{4\}⟩/ZET/g' "$ORG" > .sk-cisto.tmp
CJK=$(grep -cP '[\x{2E80}-\x{9FFF}\x{F900}-\x{FAFF}\x{FF00}-\x{FFEF}]' .sk-cisto.tmp || true)
[ "$CJK" -gt 0 ] && ran "CJK ×$CJK ( žetoni ⟨U+XXXX⟩ dovoljeni )" || zel "CJK ×0 ( žetoni očiščeni )"
AWKBAD=0
awk '{
  a=gsub(/⟨/,"x"); b=gsub(/⟩/,"x"); if (a!=b) { printf "::error::sodba-kita: vrstica %d: ⟨ ×%d ⊥ ⟩ ×%d\n", NR, a, b > "/dev/stderr"; bad++ }
  c=gsub(/»/,"x"); d=gsub(/«/,"x"); if (c!=d) { printf "::error::sodba-kita: vrstica %d: » ×%d ⊥ « ×%d\n", NR, c, d > "/dev/stderr"; bad++ }
} END { exit (bad>0) }' "$ORG" 2>.sk-zak.tmp || AWKBAD=1
[ "$AWKBAD" -gt 0 ] && { cat .sk-zak.tmp; ran "zaklepca/narekovaja PO VRSTICI neuravnovešeni" ; } || zel "⟨⟩ ∧ »« po vrstici ⊢"

# B. SODJENA MNOŽICA = + VRSTICE DFA v git obliki ( sodnik pri viru ⟩ 2026-12-12 bere ^\+ vrstice )
diff "$OSN" "$ORG" 2>/dev/null | sed -n 's/^> /+/p' > .sk-gitdif.tmp || true
sed 's/^+//' .sk-gitdif.tmp > .sk-dif.tmp || true
NDIF=$(wc -l < .sk-dif.tmp)
echo "sodjena množica : + vrstice difa ×$NDIF ( od tega sodi slo-lint zgodovinsko občutljive )"
# TIK kalup ∧ aritmetika UTC+1 ∧ pri-viri ( bela lista ) na sodjeni množici
grep -P 'TIK \d' .sk-dif.tmp > .sk-tik.tmp 2>/dev/null || : > .sk-tik.tmp
TB=$(grep -Pvc 'TIK \d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z UTC ⇌ \d{2}:\d{2}:\d{2} CET' .sk-tik.tmp || true)
[ "$TB" -gt 0 ] && ran "TIK brez kalupa ×$TB na novih vrsticah" || zel "TIK kalup ⊢ na novih vrsticah"
sek() { local IFS=:; set -- $1; echo $(( $1*3600 + $2*60 + $3 )); }
ABAD=0
while read -r lt; do
  [ -z "$lt" ] && continue
  u=$(printf '%s' "$lt" | grep -oP 'TIK \d{4}-\d{2}-\d{2}T\K\d{2}:\d{2}:\d{2}' || true)
  c=$(printf '%s' "$lt" | grep -oP 'UTC ⇌ \K\d{2}:\d{2}:\d{2}' || true)
  { [ -z "$u" ] || [ -z "$c" ]; } && continue
  uh=$(sek "$u"); ch=$(sek "$c")
  [ $(( (ch - uh + 86400) % 86400 )) -ne 3600 ] && ABAD=$((ABAD+1)) && echo "::error::sodba-kita: TIK aritmetika : $lt"
done < .sk-tik.tmp
[ "$ABAD" -gt 0 ] && ran "TIK aritmetika UTC+1 ×$ABAD" || zel "TIK aritmetika UTC+1 ⊢ ( decembra CET = UTC+1 )"
# pri-viri ∧ 3c : bela lista sodnika DOBESEDNO ( eval vrstice s slo-cisto ) ⊙ ⟨NE-RETIPKAJ⟩ @σ 9173, NATO priklica
WLN=$(grep -n "slo-cisto.tmp" "$LINT" | head -1 | cut -d: -f1)
WL=$(sed -n "${WLN}p" "$LINT")
SO=.sk-dif.tmp
eval "$WL" 2>/dev/null || : > .slo-cisto.tmp
GPV=$(grep -Pwc "pri vi""ri" .slo-cisto.tmp 2>/dev/null || true)
[ "${GPV:-0}" -gt 0 ] 2>/dev/null && ran "goli »pri viri« ×$GPV na novih vrsticah ( pravilno : pri viru / pri virih )" || zel "pri-viri ⊢ ( bela lista dobesedno, na novih vrsticah )"
# 3c ROČNO nad belo listo ( lokalni grep -P brez lookaheada, besedno enakovredno (?!j) @σ 9173 )
grep -oP '\b[Zz]apečen\w*' .slo-cisto.tmp 2>/dev/null | grep -vP '^(zapečenj|zapečaten|Zapečenj|Zapečaten)' > .sk-3c.tmp || : > .sk-3c.tmp
Z3=$(wc -l < .sk-3c.tmp)
[ "$Z3" -gt 0 ] && { cat .sk-3c.tmp; ran "3c : pridevnik zapečena oblika ×$Z3 ( izjeme zapečenj* ∧ zapečaten* )" ; } || zel "3c ročno ⊢ ( zapečenj* ∧ zapečaten* izjeme, po beli listi )"
rm -f .slo-cisto.tmp 2>/dev/null

# C. SODNIK slo-lint v1.4.0 ZVESTA KOPIJA pri viru ( klic : telo ∧ dif git oblike, CLI @v1.4.0 ⟨main⟩ )
if [ "$NDIF" -gt 0 ]; then
  if bash "$LINT" "$ORG" .sk-gitdif.tmp > .sk-lint.out 2>&1; then
    zel "slo-lint pri viru ZELENO nad sodjeno množico ( telo ∧ dif )"
  else
    cat .sk-lint.out; ran "slo-lint RDEČE nad sodjeno množico"
  fi
else
  zel "dif prazen : ni novih vrstic"
fi
rm -f .sk-cisto.tmp .sk-zak.tmp .sk-dif.tmp .sk-gitdif.tmp .sk-tik.tmp .sk-3c.tmp .sk-lint.out 2>/dev/null
if [ "$RANE" -gt 0 ]; then echo "IZHOD RDEČE : rane ×$RANE"; exit 1; fi
echo "IZHOD ZELENO ⊢ ( organ : $ORG ; osnova : $OSN )"
exit 0
