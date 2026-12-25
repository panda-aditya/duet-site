#!/bin/bash
# The browser build, from the C++ that build.sh made. Needs Emscripten's em++ (EMXX to point at it).
set -e
cd "$(dirname "$0")"; EMXX=${EMXX:-em++}; V=gen/vl; rm -rf obj; mkdir -p obj
F="-std=c++20 -O2 -I gen -I $V -I $V/vltstd -I . -Wno-everything -include cstdint"
i=0; for f in scene.cpp lab.cpp gen/*.cpp $V/verilated.cpp $V/verilated_threads.cpp; do "$EMXX" $F -c "$f" -o "obj/$i.o" & i=$((i+1)); done; wait
[ "$(ls obj | wc -l)" = "$i" ] || { echo "a file did not compile"; exit 1; }
"$EMXX" -O2 obj/*.o -o ../page/duet.js -sMODULARIZE=1 -sEXPORT_ES6=1 -sEXPORT_NAME=createDuet -sSINGLE_FILE=1 -sFILESYSTEM=0 -sENVIRONMENT=web,node \
  -sALLOW_MEMORY_GROWTH=1 -sSTACK_SIZE=262144 -sEXPORTED_RUNTIME_METHODS=HEAPU8,HEAPU16 -sEXPORTED_FUNCTIONS=_malloc,_free
ls -la ../page/duet.js
