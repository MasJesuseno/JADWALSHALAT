#!/usr/bin/env bash
# ==============================================================================
# Script deploy ke server staging, dijalankan dari terminal server.
# Pemakaian:
#   bash deploy/deploy-staging.sh
# Opsional:
#   APP_DIR=/var/www/jadwal-shalat-tv-masjid bash deploy/deploy-staging.sh
#   FORCE_START=1 bash deploy/deploy-staging.sh   # start PM2 walau belum pernah jalan
# ==============================================================================
set -euo pipefail

APP_NAME="jadwal-shalat-tv-masjid"
BRANCH="${BRANCH:-main}"
PORT="${PORT:-3000}"
HEALTH_PORT="$PORT"

# Lokasi repo: default folder induk dari script ini
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="${APP_DIR:-$(cd "$SCRIPT_DIR/.." && pwd)}"

log() { printf '\n[deploy] %s\n' "$*"; }
die() { printf '\n[deploy][GAGAL] %s\n' "$*" >&2; exit 1; }

cd "$APP_DIR" || die "Folder aplikasi tidak ditemukan: $APP_DIR"
[ -d .git ] || die "$APP_DIR bukan repo git"

log "1/6 Ambil kode terbaru dari origin/$BRANCH"
git fetch origin "$BRANCH"
git checkout "$BRANCH"
git pull --ff-only "origin" "$BRANCH"

log "2/6 Install dependensi produksi"
npm install --omit=dev

log "3/6 Jalankan migrasi database (aman diulang)"
for f in scripts/migrate-*.js; do
  [ -f "$f" ] || continue
  echo "  -> node $f"
  node "$f"
done

log "4/6 Pastikan folder & aset pendukung ada"
mkdir -p logs public/uploads/slides public/uploads/audio public/uploads/mosques
if [ -f .env ]; then
  echo "  .env ditemukan"
else
  echo "  PERINGATAN: .env tidak ada, aplikasi memakai nilai default"
fi

log "5/6 Restart aplikasi lewat PM2"
if pm2 describe "$APP_NAME" >/dev/null 2>&1; then
  pm2 restart ecosystem.config.js --env staging --update-env
else
  echo "  Proses $APP_NAME belum terdaftar di PM2, menjalankan baru..."
  pm2 start ecosystem.config.js --env staging
fi
pm2 save >/dev/null 2>&1 || true

log "6/6 Cek kesehatan server (http://127.0.0.1:$HEALTH_PORT/api/health)"
OK=0
for i in 1 2 3 4 5 6 7 8 9 10; do
  if curl -fsS --max-time 3 "http://127.0.0.1:$HEALTH_PORT/api/health" 2>/dev/null; then
    echo
    OK=1
    break
  fi
  sleep 2
done

if [ "$OK" -ne 1 ]; then
  echo
  echo "Health check gagal. 50 baris log terakhir:"
  pm2 logs "$APP_NAME" --lines 50 --nostream || true
  die "Aplikasi tidak merespons di port $HEALTH_PORT"
fi

log "Deploy selesai. Commit aktif: $(git rev-parse --short HEAD)"
pm2 status "$APP_NAME" || true
