#!/usr/bin/env bash
# Moving fractal layer for the AA house style (blended at 11% screen by master.mjs).
# Usage: FFMPEG=/path/to/ffmpeg ./fractal-layer.sh <total-seconds> <out.mp4>
set -euo pipefail
FF=${FFMPEG:-ffmpeg}; TOTAL=$1; OUT=$2
G="$HOME/Dropbox/htdocs/Gudasol-AI-Clone/Gudasol Fractal Art"
IMGS=("Electric Membrane 2" "Energy Clusters and their Influence on Space-Time" "Everlasting Bubblegum" "Flowing Gardens on Mount Olympus" "Ascending Pink Pentagram" "Electric Snowflake Flower")
N=${#IMGS[@]}; SEG=$(python3 -c "import math;print(math.ceil($TOTAL/$N)+1)")
args=(); fl=""; i=0
for n in "${IMGS[@]}"; do
  d=$(( i % 2 == 0 ? 1 : -1 ))
  args+=(-loop 1 -framerate 24000/1001 -t "$SEG" -i "$G/$n.jpg")
  fl+="[$i:v]scale=1600:1600,format=gbrp,rotate=a='$d*0.004*t':ow=1344:oh=756:c=black,fade=t=in:st=0:d=4,fade=t=out:st=$((SEG-4)):d=4,setsar=1[s$i];"
  i=$((i+1))
done
for ((j=0;j<N;j++)); do fl+="[s$j]"; done
fl+="concat=n=$N:v=1:a=0,trim=duration=$TOTAL,format=yuv444p[v]"
"$FF" -v error -y "${args[@]}" -filter_complex "$fl" -map "[v]" -c:v libx264 -preset medium -crf 16 -pix_fmt yuv444p "$OUT"
