#!/bin/sh
cd C:/code/wt/ground
for i in 1 2 3; do
  node tools/capture.mjs --out shots/ground/ --scene terrain,battle --w 1600 --h 900 --url http://127.0.0.1:5212/ --port 9342 2>&1 | tail -3
  if [ -f shots/ground/terrain.png ]; then break; fi
  sleep 3
done
node tools/gate.mjs shots/ground/ 2>&1 | grep -E "FAIL|PASS|L=|LOW|HIGH"
