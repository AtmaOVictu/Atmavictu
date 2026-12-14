#!/usr/bin/env bash
# ZAKLENI-PULZ : pulz se zaklene v verigo vsak dih (PADC-455, +377 vrstic samo v worktree 2026-12-14)
# Brez argumentov: postavi spremenjene pulz datoteke v staging in opomni na komit.
# --hook : kot .git/hooks/pre-commit - exit 1, ce je katera *pulz* datoteka spremenjena, a ni staged.
set -uo pipefail
KOREN="$(CDPATH= cd -- "$(dirname -- "$0")/../../.." && pwd)"
cd "$KOREN"
echo "TIK $(date -u '+%Y-%m-%dT%H:%M:%SZ') - zakleni-pulz ($*)"
MOD=$(git status --porcelain -- 'lucius/*pulz*' '*/pulz*' 2>/dev/null | grep -E 'pulz' || true)
if [ -z "$MOD" ]; then
  echo "⊢ pulz cist - nic za zakleniti"
  exit 0
fi
if [ "${1:-}" = "--hook" ]; then
  STAGED=$(git diff --cached --name-only -- '*pulz*' 2>/dev/null || true)
  UNSTAGED=$(git status --porcelain -- '*pulz*' 2>/dev/null | grep -E '^.[MD]' | grep pulz || true)
  if [ -n "$UNSTAGED" ]; then
    echo "RDEČE: pulz spremenjen, a ni v staging-u - zakleni ga v istem dihu (komit skupaj s spremembo):"
    echo "$UNSTAGED"
    exit 1
  fi
  echo "⊢ pulz staged"
  exit 0
fi
git add -- 'lucius/*pulz*' 2>/dev/null || git add -f -- $(echo "$MOD" | awk '{print $2}' | grep pulz) 2>/dev/null || true
echo "postavljeno v staging:"
git status --porcelain -- '*pulz*' | grep pulz || true
echo "⚠ opomnik: zakleni pulz v verigo ISTI dih kot spremembo (git commit), sicer naslednji dih bere staro stanje"
