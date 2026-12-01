#!/bin/zsh
# every text role on every ground, one theme at a time: design:contrast checks a whole file as one theme,
# and night's ink on paper's ground is no pair the page ever draws
set -eu
here=${0:A:h}/..
out=$(mktemp -d)
failed=0
for theme in paper night chrome; do
  jq --arg t $theme '{color: ({"$type": "color"} + (.color[$t] | {bg, fg, ui}))}' $here/design/tokens.json > $out/$theme.json
  echo "## $theme"
  bun --cwd ~/frame design:contrast $out/$theme.json || failed=1
done
exit $failed
