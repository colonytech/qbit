CC ?= cc
WASM_CC ?= $(shell if test -x /opt/homebrew/opt/llvm/bin/clang; then echo /opt/homebrew/opt/llvm/bin/clang; else echo clang; fi)
CFLAGS := -std=c11 -Wall -Wextra -Werror -ffp-contract=off
WFLAGS := --target=wasm32 -msimd128 -mbulk-memory -nostdlib -fno-builtin -fvisibility=hidden
EXPORTS := q_init q_gate q_cz q_phase q_used q_same q_bit q_bytes q_ptr q_even
EXPORTS += q_bind q_layer q_sites
EXPORTS += q_pair_init q_pair_gate q_pair_cz q_pair_bit q_pair_phase q_link q_mesh q_rank q_joint q_capacity q_soft_init q_drive q_clock
EXPORTS += q_exact_init q_exact_gate q_exact_n q_exact_k q_exact_coeff q_exact_prob
INPUT := native/qbit.c native/qbit.h native/exact.inc
.PHONY: all native wasm lean check verify clean
all: native wasm
native: .build/o0 .build/o3 .build/exact-o0 .build/exact-o3
wasm: wasm/qbit.wasm

.build/o0: $(INPUT) tools/trace.c
	@mkdir -p .build
	$(CC) $(CFLAGS) -O0 native/qbit.c tools/trace.c -o $@
.build/o3: $(INPUT) tools/trace.c
	@mkdir -p .build
	$(CC) $(CFLAGS) -O3 native/qbit.c tools/trace.c -o $@
.build/exact-o0: $(INPUT) tools/exact-trace.c
	@mkdir -p .build
	$(CC) $(CFLAGS) -O0 native/qbit.c tools/exact-trace.c -o $@
.build/exact-o3: $(INPUT) tools/exact-trace.c
	@mkdir -p .build
	$(CC) $(CFLAGS) -O3 native/qbit.c tools/exact-trace.c -o $@
wasm/qbit.wasm: $(INPUT) makefile
	@mkdir -p wasm
	$(WASM_CC) $(CFLAGS) $(WFLAGS) -Oz -Wl,--no-entry -Wl,--strip-all -Wl,-z,stack-size=16384 -Wl,--initial-memory=65536 -Wl,--max-memory=65536 $(foreach sym,$(EXPORTS),-Wl,--export=$(sym)) native/qbit.c -o $@.tmp
	mv $@.tmp $@
lean:
	python3 tools/prove.py
check: native wasm
	node tools/verify.mjs
	node tools/check-pair.mjs
	node tools/check-pair.mjs --soft
	node tools/check-exact.mjs
	node tools/check-bound.mjs
verify: lean native wasm
	node tools/verify.mjs --lean
	node tools/check-pair.mjs --lean
	node tools/check-pair.mjs --lean --soft
	node tools/check-exact.mjs --lean
	node tools/limits.mjs
	node tools/limits.mjs --soft
	node tools/check-bound.mjs 200000
	node bin/qbit.mjs demo
	node bin/qbit.mjs entangle
	node bin/qbit.mjs interfere
clean:
	rm -rf .build
