#!/bin/bash
# Verilog to C++ (needs verilator) and a native build for checks. Usage: sim/build.sh DUET_REPO; then sim/wasm.sh for the browser
set -e
here=$(cd "$(dirname "$0")" && pwd); duet=$(cd "$1" && pwd); gen="$here/gen"; mkdir -p "$gen"
w=$(mktemp -d); cp "$duet"/src/duet_*.v "$duet"/src/project.v "$w"
echo '`verilator_config
public_flat_rd -module "duet_core" -var "pcs"
public_flat_rd -module "duet_core" -var "oe_f"
public_flat_rd -module "duet_core" -var "val_f"
public_flat_rd -module "duet_core" -var "st_rds"' > "$w/look.vlt"
cd "$w"; verilator --cc -O3 -Wno-fatal -Wno-lint --no-timing -DSIM --prefix Vduet --top-module tt_um_panda_aditya_duet --Mdir out look.vlt *.v > log 2>&1 || { cat log; exit 1; }
root=$(verilator --getenv VERILATOR_ROOT)
rm -rf "$gen"; mkdir -p "$gen"; cp out/*.cpp out/*.h "$gen"; mkdir -p "$gen/vl"; cp -r "$root"/include/. "$gen/vl"
g++ -std=c++20 -O2 -I out -I "$root/include" -I "$root/include/vltstd" -I "$here" "$here/scene.cpp" "$here/lab.cpp" "$here/dump.cpp" out/*.cpp "$root"/include/verilated.cpp "$root"/include/verilated_threads.cpp -pthread -o "$here/native" 2>&1 | grep -E "error|warning: unused" | head -20
ls -la "$here/native" "$gen" | head -30; rm -rf "$w"
