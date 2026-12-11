#!/usr/bin/env bash
# End-to-end proof of the mock path, with real curl calls:
#   phase 1 - create a project, read the SSE stream, approve/approve/approve -> delivered
#   phase 2 - create a second project and reject the architecture gate -> scope is deferred
#   phase 3 - restart the server on the same data dir -> runs survive, logs stay bounded
# Requires: node, curl, jq.
set -uo pipefail
cd "$(dirname "$0")/.."

PORT=${PORT:-4100}
BASE="http://127.0.0.1:$PORT"
DATA=$(mktemp -d)
export PORT NEXUS_MOCK_DELAY_MS=${NEXUS_MOCK_DELAY_MS:-40} NEXUS_DATA_DIR="$DATA" NEXUS_API_KEY=""
PASS=0
FAIL=0
ok()   { echo "  PASS  $1"; PASS=$((PASS+1)); }
bad()  { echo "  FAIL  $1"; FAIL=$((FAIL+1)); }
check() { case "$1" in 1|true|yes) ok "$2" ;; *) bad "$2  [got: $1]" ;; esac; }

start_server() {
  node server.js >> "$DATA/server.log" 2>&1 &
  SRV=$!
  for _ in $(seq 1 100); do
    curl -sf "$BASE/api/health" >/dev/null 2>&1 && return 0
    sleep 0.2
  done
  echo "server did not start"; tail -20 "$DATA/server.log"; exit 1
}
stop_server() { kill "$SRV" 2>/dev/null; wait "$SRV" 2>/dev/null; }

trap 'stop_server 2>/dev/null; echo; echo "PASS=$PASS FAIL=$FAIL"' EXIT

decide() { # $1 approvalId  $2 decision  $3 note
  curl -s -X POST "$BASE/api/projects/$ID/approvals/$1" -H 'content-type: application/json' \
    -d "$(jq -nc --arg d "$2" --arg n "$3" '{decision:$d,note:$n}')"
}

drive_to_delivery() { # $1 = mode: approve|reject-arch
  local mode="$1"
  for _ in $(seq 1 240); do
    local run status pending
    run=$(curl -s "$BASE/api/projects/$ID")
    status=$(echo "$run" | jq -r .run.status)
    pending=$(echo "$run" | jq -r '[.run.approvals[]|select(.status=="pending")][0].id // empty')
    if [ -n "$pending" ]; then
      case "$pending" in
        ap_architecture) if [ "$mode" = "reject-arch" ]; then
                           decide "$pending" reject "too much scope for one release" >/dev/null
                         else
                           decide "$pending" approve "ship it" >/dev/null
                         fi ;;
        ap_migration)    decide "$pending" approve "additive only" >/dev/null ;;
        ap_release)      decide "$pending" approve "go" >/dev/null ;;
        *)               decide "$pending" approve "" >/dev/null ;;
      esac
    fi
    [ "$status" = "delivered" ] && return 0
    [ "$status" = "failed" ] && return 1
    sleep 0.25
  done
  return 1
}

echo "=============================================================="
echo "PHASE 1  mock run, all gates approved"
echo "=============================================================="
start_server
echo "\$ curl -s \$BASE/api/health"
curl -s "$BASE/api/health" | jq -c .
check "$(curl -s "$BASE/api/health" | jq -r '.ok and .mode=="mock"')" "health reports ok + mode=mock"

IDEA='a library management system for a university, with borrowing, reservations and overdue fines'
echo
echo "\$ curl -s -X POST \$BASE/api/projects -d '{\"idea\":\"$IDEA\"}'"
CREATE=$(curl -s -X POST "$BASE/api/projects" -H 'content-type: application/json' -d "$(jq -nc --arg i "$IDEA" '{idea:$i}')")
echo "$CREATE" | jq -c '{projectId, status: .run.status, phase: .run.phase.key, agents: [.run.agents[].id]}'
ID=$(echo "$CREATE" | jq -r .projectId)
check "$(echo "$CREATE" | jq -r 'has("projectId") and has("run")')" "POST /api/projects returns { projectId, run }"

curl -sN "$BASE/api/projects/$ID/stream" > "$DATA/stream.log" 2>/dev/null &
CURLPID=$!
sleep 0.4

echo
echo "(streaming; approving each gate as it appears)"
drive_to_delivery approve && ok "run reached delivered" || bad "run did not reach delivered"
sleep 0.6
kill "$CURLPID" 2>/dev/null; wait "$CURLPID" 2>/dev/null

RUN=$(curl -s "$BASE/api/projects/$ID")
echo
echo "\$ curl -s \$BASE/api/projects/\$ID | jq '{status,progress,metrics,approvals,boardroom}'"
echo "$RUN" | jq -c '{status: .run.status, progress: .run.progress, metrics: .run.metrics}'
echo "$RUN" | jq -c '{projectName: .run.projectName, phase: .run.phase}'
echo "$RUN" | jq -c '[.run.approvals[] | {id, status, decidedAt: (.decidedAt != null)}]'
echo "$RUN" | jq -c '{topic: .run.boardroom.topic, status: .run.boardroom.status, messages: [.run.boardroom.messages[] | {agentId, stance}], consensus: .run.boardroom.consensus}'
echo "$RUN" | jq -c '[.run.artifacts[] | {name, type, status}]'
echo "$RUN" | jq -r '"tasks: \(.run.metrics.tasksDone)/\(.run.metrics.tasksTotal) done, logs: \(.run.logs|length), agents active: \(.run.metrics.agentsActive)"'

check "$(echo "$RUN" | jq -r '.run.status=="delivered"')" "status is delivered"
check "$(echo "$RUN" | jq -r '.run.progress==100')" "progress is 100"
check "$(echo "$RUN" | jq -r '[.run.approvals[].status]|all(.=="approved")')" "all three approvals approved"
check "$(echo "$RUN" | jq -r '((.run.boardroom.messages|length)==5) and (.run.boardroom.status=="consensus")')" "boardroom has 5 positions and a consensus"
check "$(echo "$RUN" | jq -r '.run.metrics.tasksDone==.run.metrics.tasksTotal and .run.metrics.tasksTotal>8')" "every task done"
check "$(echo "$RUN" | jq -r '.run.artifacts|length>=5')" "artifacts produced"
check "$(echo "$RUN" | jq -r '[.run.agents[].status]|all(.=="done")')" "every agent finished"
check "$(echo "$RUN" | jq -r '.run.logs|length>15')" "activity log populated"

echo
echo "\$ node test/check-stream.mjs $DATA/stream.log"
node test/check-stream.mjs "$DATA/stream.log" && ok "stream contract valid" || bad "stream contract valid"
check "$(grep -c '^data: ' "$DATA/stream.log" | awk '{print ($1>20)?1:0}')" "stream carried the full run repeatedly"
check "$(grep -q '\"type\":\"done\"' "$DATA/stream.log" && echo 1 || echo 0)" "stream emitted a done event"

echo
echo "=============================================================="
echo "PHASE 2  rejection changes the path"
echo "=============================================================="
IDEA2='a food delivery app for students with live order tracking'
CREATE2=$(curl -s -X POST "$BASE/api/projects" -H 'content-type: application/json' -d "$(jq -nc --arg i "$IDEA2" '{idea:$i}')")
ID=$(echo "$CREATE2" | jq -r .projectId)
echo "project $ID"
drive_to_delivery reject-arch && ok "run reached delivered after a rejection" || bad "run did not reach delivered"
RUN2=$(curl -s "$BASE/api/projects/$ID")
echo "$RUN2" | jq -c '{status: .run.status, approvals: [.run.approvals[]|{id,status,note}]}'
echo "$RUN2" | jq -c '[.run.tasks[] | select(.status=="blocked") | {title, agentId, status}]'
echo "$RUN2" | jq -r '.run.logs[] | select(.message|test("Deferring|deferred|rejected";"i")) | "[\(.level)] \(.message)"'
check "$(echo "$RUN2" | jq -r '.run.approvals[]|select(.id=="ap_architecture")|.status=="rejected"')" "architecture gate recorded as rejected"
check "$(echo "$RUN2" | jq -r '[.run.tasks[]|select(.status=="blocked")]|length==1')" "rejection deferred exactly one task (blocked)"
check "$(echo "$RUN2" | jq -r '.run.status=="delivered"')" "rejected path still delivers"

echo
echo "=============================================================="
echo "PHASE 3  restart: persistence, resume state, bounded logs"
echo "=============================================================="
stop_server
export NEXUS_LOG_LIMIT=40
start_server
HEALTH=$(curl -s "$BASE/api/health")
echo "\$ curl -s \$BASE/api/health   (after restart)"
echo "$HEALTH" | jq -c .
check "$(echo "$HEALTH" | jq -r '.runs>=2')" "runs reloaded from disk after restart"
PERSISTED=$(curl -s "$BASE/api/projects/$(echo "$CREATE2" | jq -r .projectId)")
check "$(echo "$PERSISTED" | jq -r '.run.status=="delivered"')" "delivered run survived the restart"

IDEA3='an inventory control system for a small warehouse'
CREATE3=$(curl -s -X POST "$BASE/api/projects" -H 'content-type: application/json' -d "$(jq -nc --arg i "$IDEA3" '{idea:$i}')")
ID=$(echo "$CREATE3" | jq -r .projectId)
drive_to_delivery approve && ok "third run delivered" || bad "third run failed"
RUN3=$(curl -s "$BASE/api/projects/$ID")
echo "$RUN3" | jq -r '"logs kept: \(.run.logs|length) (cap 40), status: \(.run.status)"'
check "$(echo "$RUN3" | jq -r '.run.logs|length<=40')" "log ring buffer respects NEXUS_LOG_LIMIT"

echo
echo "\$ curl -s -X POST \$BASE/api/projects/\$ID/reset | jq '{status:.run.status, progress:.run.progress, tasks:(.run.tasks|length)}'"
RESET=$(curl -s -X POST "$BASE/api/projects/$ID/reset")
echo "$RESET" | jq -c '{status: .run.status, progress: .run.progress, tasks: (.run.tasks|length), approvals: (.run.approvals|length)}'
check "$(echo "$RESET" | jq -r '.run.status=="running" and (.run.tasks|length)==0 and .run.progress<10')" "reset restarts the same project id from zero"

echo
echo "=============================================================="
echo "PHASE 4  restart while paused at a gate, then resume"
echo "=============================================================="
IDEA4='a student course registration portal for a university'
CREATE4=$(curl -s -X POST "$BASE/api/projects" -H 'content-type: application/json' -d "$(jq -nc --arg i "$IDEA4" '{idea:$i}')")
ID=$(echo "$CREATE4" | jq -r .projectId)
for _ in $(seq 1 200); do
  ST=$(curl -s "$BASE/api/projects/$ID" | jq -r .run.status)
  [ "$ST" = "awaiting_approval" ] && break
  sleep 0.2
done
echo "paused at gate: $(curl -s "$BASE/api/projects/$ID" | jq -c '{status: .run.status, pending: [.run.approvals[]|select(.status=="pending")|.id]}')"
check "$(curl -s "$BASE/api/projects/$ID" | jq -r '.run.status=="awaiting_approval"')" "run paused at the first gate"

stop_server
start_server
AFTER=$(curl -s "$BASE/api/projects/$ID")
check "$(echo "$AFTER" | jq -r '.run.status=="awaiting_approval"')" "paused run reloaded from disk still awaiting the CEO"
check "$(echo "$AFTER" | jq -r '.run.tasks|length>0')" "its plan survived the restart"
echo "\$ curl -s -X POST \$BASE/api/projects/\$ID/approvals/ap_architecture -d '{\"decision\":\"approve\"}'"
curl -s -X POST "$BASE/api/projects/$ID/approvals/ap_architecture" -H 'content-type: application/json' -d '{"decision":"approve","note":"after restart"}' | jq -c '{status:.run.status}'
drive_to_delivery approve && ok "resumed after restart and delivered" || bad "did not resume after restart"
FINAL4=$(curl -s "$BASE/api/projects/$ID")
echo "$FINAL4" | jq -c '{status: .run.status, tasks: "\(.run.metrics.tasksDone)/\(.run.metrics.tasksTotal)", approvals: [.run.approvals[].status]}'
check "$(echo "$FINAL4" | jq -r '.run.status=="delivered"')" "resumed run reached delivered"

echo
echo "server stderr/stdout:"; tail -6 "$DATA/server.log"
echo
echo "PASS=$PASS FAIL=$FAIL"
[ "$FAIL" = "0" ]
