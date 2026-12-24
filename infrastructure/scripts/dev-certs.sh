#!/bin/sh
# Self-signed certificate for https://localhost, used by the edge proxy in
# local Docker runs. Production uses real certificates (see docs/deployment.md).
set -eu
dir="$(cd "$(dirname "$0")/../nginx" && pwd)/certs"
mkdir -p "$dir"
if [ -f "$dir/fullchain.pem" ] && [ -f "$dir/privkey.pem" ]; then
  echo "Certificates already exist in $dir"
  exit 0
fi
openssl req -x509 -nodes -newkey rsa:2048 -days 365 \
  -subj "/CN=localhost" \
  -addext "subjectAltName=DNS:localhost,IP:127.0.0.1" \
  -keyout "$dir/privkey.pem" -out "$dir/fullchain.pem"
chmod 600 "$dir/privkey.pem"
echo "Wrote $dir/fullchain.pem and $dir/privkey.pem"
