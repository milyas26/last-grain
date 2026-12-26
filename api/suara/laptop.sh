#!/bin/sh
# Server game dan server suara di laptop. Kuncinya hanya untuk laptop ini.
set -eu
cd "$(dirname "$0")/.."
LIVEKIT="${LIVEKIT:-../.suara/livekit-server}"
[ -x "$LIVEKIT" ] || { echo "Belum ada livekit-server. Lihat bagian Suara di README."; exit 1; }
export VOICE_URL=ws://localhost:7880 VOICE_KEY=laptop VOICE_SECRET=hanya-untuk-uji-di-laptop-bukan-rahasia
LIVEKIT_KEYS="$VOICE_KEY: $VOICE_SECRET" "$LIVEKIT" --config suara/laptop.yaml &
trap 'kill $!' EXIT INT TERM
node src/index.ts
