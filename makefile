CC ?= cc
WASM_CC ?= $(shell if test -x /opt/homebrew/opt/llvm/bin/clang; then echo /opt/homebrew/opt/llvm/bin/clang; else echo clang; fi)
CFLAGS := -std=c11 -Wall -Wextra -Werror -ffp-contract=off
WFLAGS := --target=wasm32 -msimd128 -mbulk-memory -nostdlib -fno-builtin -fvisibility=hidden
EXPORTS := q_init q_gate q_cz q_phase q_used q_same q_bit q_bytes q_ptr q_even
EXPORTS += q_bind q_layer q_sites
EXPORTS += q_pair_init q_pair_gate q_pair_cz q_pair_bit q_pair_phase q_link q_mesh q_rank q_joint q_capacity q_soft_init q_drive q_clock
EXPORTS += q_exact_init q_exact_gate q_exact_n q_exact_k q_exact_coeff q_exact_prob
INPUT := native/qbit.c native/qbit.h native/exact.inc
.PHONY: all native wasm nested nested-check lean laws check verify clean
all: native wasm
native: .build/o0 .build/o3 .build/exact-o0 .build/exact-o3 nested
nested:
	$(MAKE) -C nested qrun
nested-check: nested
	$(MAKE) -C nested check
	node bin/qbit.mjs nested --probe 0,1000000000000 --sites 1000000000001 h@0 t@0 h@0 cx@0,1000000000000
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
laws: laws/exact_clifford_t.c laws/exact_clifford_t.inc laws/ghz_cavity.c laws/ghz_cavity.inc $(INPUT)
	@set -eu; d=$$(mktemp -d); trap 'rm -rf "$$d"' EXIT; \
	 for name in exact_clifford_t ghz_cavity; do \
	   $(CC) $(CFLAGS) -O3 -Ilaws "laws/$$name.c" -o "$$d/$$name-o3" -lm; \
	   $(CC) $(CFLAGS) -O0 -Ilaws "laws/$$name.c" -o "$$d/$$name-o0" -lm; \
	   $(CC) $(CFLAGS) -O2 -DGLEAN_TRUE -Ilaws "laws/$$name.c" -o "$$d/$$name-true" -lm; \
	   O3=$$("$$d/$$name-o3"); O0=$$("$$d/$$name-o0"); TR=$$("$$d/$$name-true" 2>"$$d/$$name.w"); \
	   test "$$O3" = "$$O0" && test "$$O3" = "$$TR"; \
	   grep -Eq '^[0-9]+ numbers were asked for and 0 of them were wrong$$' "$$d/$$name.w"; \
	   echo "$$name: $$O3"; \
	 done
check: native wasm nested-check laws
	node tools/verify.mjs
	node tools/check-pair.mjs
	node tools/check-pair.mjs --soft
	node tools/check-exact.mjs
	node tools/check-bound.mjs
verify: lean native wasm recognize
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
	$(MAKE) -C nested clean
	rm -rf .build

.PHONY: recognize
recognize: nested-check
	cmp proofs/lean/state.lean nested/proofs/qbit/state.lean
	$(MAKE) -C nested proof
	python3 tools/recognize.py
