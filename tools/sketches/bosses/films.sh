#!/bin/bash
# films.sh <page folder> <name> <out folder> <boss...>: records each boss from its announcement to the end of its fall (one after another) and packs an mp4
set -e
export NODE_PATH=$(npm root -g); H=$(cd "$(dirname "$0")" && pwd); DIR=$1; NAME=$2; OUT=$3; shift 3; mkdir -p "$OUT"
for k in "$@"; do
  D="$OUT/f-$NAME-$k"; mkdir -p "$D"; node "$H/film.js" "$DIR" "$D" "$k" --scale 1.4 --from start --to 6 | tail -1
  ffmpeg -v error -y -framerate 30 -i "$D/%04d.jpg" -vf "scale=540:-2:flags=lanczos,format=yuv420p" -c:v libx264 -crf 25 -preset fast -movflags +faststart -an "$OUT/$k-$NAME.mp4"
done
