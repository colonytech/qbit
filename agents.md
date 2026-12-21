# qubit

read `intent.json`, `architecture-lock.json` and `proofs/lean/model.lean` before making changes. preserve the two complementary branches, exact integer quarter turns and the 4,096-byte state layout. keep gate semantics in the native core. the host handles input, output, sampling and the optional inverse check.

prove changes to the model first. update the lean vectors and the independent dense calculation together. rebuild with `make -B verify`. run `npm test` on the bundled module. check the public clone and the inverse circuit.

keep names and prose lowercase. keep the light and dark marks identical in geometry. use the canonical clone address in the readme. review internal proposals individually. carry forward each change only after it demonstrates a specific improvement and preserves the verified behavior.
