#!/usr/bin/env bash
# BREZ-ZIGA : vsak organ nosi svež pečat (TIK) - organ brez žiga je kip, ne vrata
# Uporaba: bash brez-ziga.sh [--warn] [dni]   (privzeto 7 dni, --warn samo opozori)
set -uo pipefail
KOREN="$(CDPATH= cd -- "$(dirname -- "$0")/../../.." && pwd)"
cd "$KOREN"
NOW=$(date -u +%s)
WARN=0; DNI=7
for a in "$@"; do case "$a" in --warn) WARN=1;; [0-9]*) DNI="$a";; esac; done
LIMIT=$((DNI * 86400))
echo "TIK $(date -u '+%Y-%m-%dT%H:%M:%SZ') - brez-ziga (meja ${DNI} dni)"
STALE=0
for f in organi/*/KNOWLEDGE.md; do
  [ -e "$f" ] || continue
  organ=$(dirname "$f" | sed 's|organi/||')
  last=$(grep -oE 'TIK 20[0-9]{2}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z' "$f" | tail -1 | sed 's/^TIK //; s/Z$//')
  if [ -z "$last" ]; then
    echo "⚠ $organ : brez TIK (brez žiga)"
    STALE=$((STALE+1))
    continue
  fi
  ts=$(date -u -d "$last" +%s 2>/dev/null || echo 0)
  age=$(( (NOW - ts) / 86400 ))
  if [ "$age" -gt "$DNI" ]; then
    echo "⚠ $organ : zadnji pečat $last (pred ${age} dnevi) - zastarel"
    STALE=$((STALE+1))
  else
    echo "⊢ $organ : pečat $last (pred ${age} dnevi)"
  fi
done
echo "organov brez svežega žiga: $STALE"
if [ "$STALE" -gt 0 ] && [ "$WARN" -eq 0 ]; then
  echo "RDEČE: vsak organ naj ima pečat v ${DNI} dneh - osveži z novim dih pečatom (TIK izmerjen pred zapisom)"
  exit 1
fi
exit 0
