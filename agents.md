# qbit

start with [the program theorem](nested/proofs/universal.lean) and [the execution path](docs/recognition.md). the protocol covers every finite nesting depth. for a general circuit, use `make recognize` and the native nested runner. choose a fresh width and carrier. check the exact phase and the return. report boundary bytes, inner storage, work and readout separately. attach every capacity to the layout that imposes it. use the dense path as an independent cross-check within its range.

start with [the coordinate proof](proofs/lean/state.lean). split a register at its first bit and join the branches. every amplitude returns to its address. the proof covers every finite depth. for a density matrix the split acts on both indices. follow a gate through the change of coordinates, then apply its inverse to recover the original state.

## working on the implementation

read [the original experiment](intent.json), [the architecture lock](architecture-lock.json) and [the branch model](proofs/lean/model.lean) before making changes. preserve the two complementary branches and exact integer quarter turns in the ghz model. keep the 4,096-byte layout of the three examples compatible with existing callers. state the storage cost of each new representation with its implementation.

keep gate semantics in the native core. the host handles input, output, sampling and the optional inverse check for the webassembly layouts.

prove changes to the model first. update the lean vectors and the independent calculations together. rebuild with `make -B verify`. run `npm test` on the bundled module. check the public clone and the inverse circuit.

keep names and prose lowercase. keep the light and dark marks identical in geometry. use the canonical clone address in the readme. review internal proposals individually. carry forward each change only after it demonstrates a specific improvement and preserves the verified behavior.
