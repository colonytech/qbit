CC ?= cc
WASM_CC ?= $(shell if test -x /opt/homebrew/opt/llvm/bin/clang; then echo /opt/homebrew/opt/llvm/bin/clang; else echo clang; fi)
CFLAGS := -std=c11 -Wall -Wextra -Werror -ffp-contract=off
WFLAGS := --target=wasm32 -msimd128 -mbulk-memory -nostdlib -fno-builtin -fvisibility=hidden
EXPORTS := q_init q_gate q_cz q_phase q_used q_same q_bit q_bytes q_ptr q_even
EXPORTS += q_pair_init q_pair_gate q_pair_cz q_pair_bit q_pair_phase q_link q_mesh q_rank q_joint q_capacity q_soft_init q_drive q_clock
INPUT := native/qubit.c native/qubit.h
.PHONY: all native wasm lean check verify clean
all: native wasm
native: .build/o0 .build/o3
wasm: wasm/qubit.wasm

.build/o0: $(INPUT) tools/trace.c
	@mkdir -p .build
	$(CC) $(CFLAGS) -O0 native/qubit.c tools/trace.c -o $@
.build/o3: $(INPUT) tools/trace.c
	@mkdir -p .build
	$(CC) $(CFLAGS) -O3 native/qubit.c tools/trace.c -o $@
wasm/qubit.wasm: $(INPUT) makefile
	@mkdir -p wasm
	$(WASM_CC) $(CFLAGS) $(WFLAGS) -Oz -Wl,--no-entry -Wl,--strip-all -Wl,-z,stack-size=16384 -Wl,--initial-memory=65536 -Wl,--max-memory=65536 $(foreach sym,$(EXPORTS),-Wl,--export=$(sym)) native/qubit.c -o $@.tmp
	mv $@.tmp $@
lean:
	python3 tools/prove.py
check: native wasm
	node tools/verify.mjs
	node tools/check-pair.mjs
	node tools/check-pair.mjs --soft
verify: lean native wasm
	node tools/verify.mjs --lean
	node tools/check-pair.mjs --lean
	node tools/check-pair.mjs --lean --soft
	node tools/limits.mjs
	node tools/limits.mjs --soft
	node bin/qubit.mjs demo
	node bin/qubit.mjs entangle
clean:
	rm -rf .build
