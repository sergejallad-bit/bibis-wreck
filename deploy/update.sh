#!/bin/sh
# Brings the newest main version online. Waits while somebody is playing. Runs every five minutes on the server.
set -eu
cd "$(dirname "$0")/.."
# ADDRESS is the web address. Without a domain of your own it is made from the server's number, for example 203-0-113-7.sslip.io
if [ ! -f deploy/.env ]; then
  ip=$(curl -fsS -m 5 http://169.254.169.254/hetzner/v1/metadata/public-ipv4 || curl -fsS -4 https://api.ipify.org)
  echo "ADDRESS=$(echo "$ip" | tr . -).sslip.io" > deploy/.env
fi
up() { docker compose -f deploy/compose.yaml --env-file deploy/.env "$@"; }
git fetch -q origin main
running=$(up ps -q --status running game 2>/dev/null || true)
if [ -n "$running" ]; then
  [ "$(git rev-parse HEAD)" = "$(git rev-parse origin/main)" ] && exit 0
  up exec -T game wget -qO- http://127.0.0.1:8080/health | grep -q '"players":0' || exit 0
fi
git merge -q --ff-only origin/main
up up -d --build --remove-orphans
docker image prune -f > /dev/null
