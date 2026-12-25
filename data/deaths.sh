#!/bin/bash
# The device dies at every clock of both messages, with the understudy and without. usage: data/deaths.sh JOBS OUT (needs sim/native, made by sim/build.sh)
set -e
here=$(cd "$(dirname "$0")/.." && pwd); jobs=$1; w=$(mktemp -d); cp "$here/sim/native" "$w/native"
for k in $(seq 0 $((jobs - 1))); do "$w/native" sweep "$k" "$jobs" > "$w/$k" & done; wait
cat "$w"/[0-9]* > "$2"; rm -rf "$w"; wc -l "$2"
