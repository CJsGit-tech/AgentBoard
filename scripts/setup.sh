#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
umask 077
mkdir -p .local
if [ ! -s .local/db_password ]; then
  (set -C; openssl rand -hex 32 > .local/db_password)
fi
docker compose up --build -d --wait
