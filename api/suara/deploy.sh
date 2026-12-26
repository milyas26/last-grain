#!/bin/sh
# Pasang server suara di VPS. Tidak menyentuh server game.
set -eu
cd "$(dirname "$0")/.."
VPS="${VPS:?Isi dulu, misalnya: VPS=ubuntu@alamat-vps npm run deploy:suara}"
DIR=projects/ayam-suara
ssh "$VPS" "mkdir -p $DIR projects/ayam-api"
rsync -az suara/compose.yaml suara/vps.yaml "$VPS:$DIR/"
# Kuncinya dibuat sekali di VPS dan dibaca kedua server, jadi tidak pernah lewat laptop atau repo.
ssh "$VPS" "NODE_IP='${VPS#*@}' DIR='$DIR' sh -s" <<'REMOTE'
set -eu
umask 077
[ -s "$DIR/.env" ] || printf 'VOICE_KEY=ayam\nVOICE_SECRET=%s\nVOICE_URL=wss://api-ayam.hubbit.city\nNODE_IP=%s\n' "$(openssl rand -hex 32)" "$NODE_IP" > "$DIR/.env"
grep '^VOICE_' "$DIR/.env" > projects/ayam-api/.suara.env
cd "$DIR" && sudo docker compose up -d
REMOTE
