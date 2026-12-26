#!/bin/sh
# Kirim server ke VPS lalu bangun ulang. Ruangan yang sedang main akan terputus.
set -eu
cd "$(dirname "$0")/.."
VPS="${VPS:?Isi dulu, misalnya: VPS=ubuntu@alamat-vps npm run deploy:api}"
DIR=projects/ayam-api
ssh "$VPS" "mkdir -p $DIR"
rsync -azR --delete package.json package-lock.json .dockerignore app/package.json game/package.json game/src api/package.json api/src api/Dockerfile api/compose.yaml "$VPS:$DIR/"
ssh "$VPS" "cd $DIR && sudo docker compose -f api/compose.yaml up -d --build --wait"
