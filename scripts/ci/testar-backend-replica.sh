#!/usr/bin/env bash
# CI e desenvolvimento: este script nunca usa MONGO_URI nem a porta de um banco existente.
set -euo pipefail
cd "$(dirname "$0")/../.."
# Mesma versão do ensaio local (manifesto oficial multiarch); não muda o Compose do produto.
imagem=mongo:7.0.24@sha256:4c65244b50910461b9641a76131f84a2dcfd4da487f928298cea626b3842842c
container=$(docker run -d --rm -p 127.0.0.1::27017 "$imagem" \
  --bind_ip_all --replSet intergil-ci --oplogSize 32)
trap 'docker stop "$container" >/dev/null || true' EXIT
porta=$(docker port "$container" 27017/tcp)
porta=${porta#127.0.0.1:}
[[ "$porta" =~ ^[0-9]+$ ]]

# O driver conecta diretamente à porta publicada; o membro se enxerga como localhost no container.
pronto=false
for tentativa in {1..60}; do
  if docker exec "$container" mongosh --quiet --eval '
    const h = db.adminCommand({hello: 1});
    if (h.isWritablePrimary && h.setName === "intergil-ci") quit(0);
    if (!h.setName) {
      const r = db.adminCommand({replSetInitiate: {_id: "intergil-ci", members: [{_id: 0, host: "localhost:27017"}]}});
      if (!r.ok && r.codeName !== "AlreadyInitialized") quit(1);
    }
    quit(1);
  ' >/dev/null 2>&1; then
    pronto=true
    break
  fi
  sleep 1
done
if [[ "$pronto" != true ]]; then
  echo 'A réplica sintética não elegeu um primário; testes não executados.' >&2
  exit 1
fi
echo "Node $(node --version); npm $(npm --version); MongoDB $(docker exec "$container" mongosh --quiet --eval 'db.version()')"
export MONGO_TEST_URI="mongodb://127.0.0.1:$porta/?replicaSet=intergil-ci&directConnection=true"
node --test backend/test/*.test.js
