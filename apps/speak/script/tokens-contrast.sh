#!/bin/zsh
# every text role on every ground, one theme at a time: design:contrast checks a whole file as one theme,
# and night's ink on paper's ground is no pair the page ever draws. then the text a filled button wears on the accent
set -eu
here=${0:A:h}/..
tokens=$here/design/tokens.json
out=$(mktemp -d)
failed=0
for theme in paper night chrome; do
  jq --arg t $theme '{color: ({"$type": "color"} + (.color[$t] | {bg, fg, ui}))}' $tokens > $out/$theme.json
  echo "## $theme"
  bun --cwd ~/frame design:contrast $out/$theme.json || failed=1
done
for theme in paper night; do
  jq --arg t $theme '{color: {"$type": "color", bg: {accent: .color[$t].fg.accent}, fg: {"on-accent": .color[$t].decor["on-accent"]}}}' $tokens > $out/$theme-accent.json
  echo "## $theme, on the accent"
  bun --cwd ~/frame design:contrast $out/$theme-accent.json || failed=1
done
exit $failed
