#!/usr/bin/env bash
# Brings both halves up exactly the way a person would (backend with no API key,
# frontend in live mode) and drives a full run in headless Chrome.
set -u
cd /downloads/build

pkill -f "[n]ode server.js" 2>/dev/null
pkill -f "[v]ite" 2>/dev/null
for i in $(seq 1 20); do
  curl -sf http://127.0.0.1:5173/ >/dev/null || break
  sleep 0.5
done
sleep 1

rm -rf /tmp/syntra-live-data
rm -rf /downloads/build/verify/shots
(cd backend && PORT=4000 NEXUS_MOCK_DELAY_MS=650 NEXUS_DATA_DIR=/tmp/syntra-live-data node server.js > /tmp/live-backend.log 2>&1 &)
(cd frontend && VITE_NEXUS_API=live VITE_NEXUS_BASE_URL=http://localhost:4000 npm run dev > /tmp/live-frontend.log 2>&1 &)

for i in $(seq 1 60); do
  if curl -sf http://localhost:4000/api/health >/dev/null && curl -sf http://127.0.0.1:5173/ >/dev/null; then break; fi
  sleep 1
done

echo "--- backend health"
curl -s http://localhost:4000/api/health; echo
echo "--- frontend served in which mode"
curl -s http://127.0.0.1:5173/src/services/nexusApi.js | grep -o '"VITE_NEXUS_API": "[a-z]*"' | head -1
curl -s http://127.0.0.1:5173/src/services/nexusApi.js | grep -o '"VITE_NEXUS_BASE_URL": "[^"]*"' | head -1

cd /downloads/verify-drive
node /downloads/build/verify/live-browser.mjs 2>&1 | tee /tmp/live-driver.log
STATUS=${PIPESTATUS[0]}

echo "--- backend log tail"
tail -5 /tmp/live-backend.log
echo "--- frontend log tail"
tail -5 /tmp/live-frontend.log

pkill -f "[n]ode server.js" 2>/dev/null
pkill -f "[v]ite" 2>/dev/null
exit $STATUS
