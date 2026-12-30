#!/usr/bin/env bash
# First-time setup on a VPS: ./setup.sh aitutor.porio.bd
# Safe to run again: an existing .env is kept, and the containers are rebuilt.
set -euo pipefail
cd "$(dirname "$0")"

domain="${1:-}"
if [[ ! "$domain" =~ ^[A-Za-z0-9.-]+$ ]]; then
  echo "Usage: ./setup.sh your-domain   (no https://, for example aitutor.porio.bd)"; exit 1
fi
docker compose version >/dev/null 2>&1 || { echo "Docker is missing or not usable by this user. Install it: https://docs.docker.com/engine/install/"; exit 1; }

port_used() { command -v ss >/dev/null && ss -Hltn "sport = :$1" | grep -q .; }

if [[ -f .env ]]; then
  echo ".env already exists, keeping it."
else
  profile=https; api_port=8080
  if port_used 80 || port_used 443; then profile=""; fi
  while port_used "$api_port"; do api_port=$((api_port + 1)); done
  secret() { head -c 32 /dev/urandom | base64 | tr -d '\n'; }
  umask 077
  sed -e "s|^MASTER_KEY=.*|MASTER_KEY=$(secret)|" \
      -e "s|^ADMIN_TOKEN=.*|ADMIN_TOKEN=$(secret | tr '+/' '-_' | tr -d '=')|" \
      -e "s|^PUBLIC_URL=.*|PUBLIC_URL=https://$domain|" \
      -e "s|^CLIENT_IP_HEADER=.*|CLIENT_IP_HEADER=x-real-ip|" .env.example > .env.new
  printf '\n# Used by compose.yaml\nDOMAIN=%s\nAPI_PORT=%s\nCOMPOSE_PROFILES=%s\n' "$domain" "$api_port" "$profile" >> .env.new
  mv .env.new .env
fi

docker compose up -d --build --wait
if grep -q "^COMPOSE_PROFILES=https" .env; then docker compose restart caddy; fi # picks up a changed Caddyfile
api_port=$(sed -n 's/^API_PORT=//p' .env)
echo
echo "The backend is running."
if ! grep -q '^COMPOSE_PROFILES=https' .env; then
  echo
  echo "Another program already uses port 80 or 443, so HTTPS was left to it."
  echo "Forward https://$domain to http://127.0.0.1:${api_port:-8080} (see nginx.example.conf)."
fi
echo
echo "Admin page:      https://$domain/admin"
echo "Admin password:  run  grep ADMIN_TOKEN .env"
echo "Keep a copy of .env somewhere safe. Saved API keys cannot be read without it."
