# nested qbit in c

a reversible program can reach any finite depth in softerspace. a single root selects the state. every gate takes that root to the next one. read an amplitude at any address, then take the same program back to its input.

[`Universal.nested_program`](proofs/universal.lean) proves the rule for every state, every natural depth and every finite list of operations with two-sided inverses. for a quantum circuit the inverse of each unitary is its adjoint. the readout agrees at every address. both orders of composition recover the input. [the coordinate proof](proofs/qbit/state.lean) supplies the split and join. [nest](proofs/nest.lean) derives the rules for missing and shared branches. [butterfly](proofs/butterfly.lean) checks the integer identities for phase and interference.

## run a program

use a 64-bit host, a c11 compiler, make, python 3 and the gmp development headers. on macos use `brew install gmp`. on debian or ubuntu install `build-essential libgmp-dev python3`. the generated c ships with the source. lean 4.35.0 checks the proofs.

```sh
make check
make proof
./depth 37 1025 65536
./qrun --probe 0,1000000000000 --sites 1000000000001 h@0 t@0 h@0 cx@0,1000000000000
./qrun --all 001 h@1 t@1 ccx@0,1,2
```

[depth.c](examples/depth.c) builds the program through the [c interface](qrun.h). choose any width of at least two for this two-site coupling. every site receives a hadamard. apply t at the high end and controlled z across the two ends. at the address with both ends set, the amplitude is `-w / sqrt(2)^n`. all 2^n addresses have probability `1 / 2^n`. one traversal of the shared branches checks the total probability. the program then reverses every gate and checks the original root, live node count, clocks and page contents.

## read the sign and recover the state

we start from either of the two preparations in [ternary braiding of ordered dimensions](https://zenodo.org/records/25603513). both give the same two basis probabilities. we apply a hadamard at every site, gather parity on a wire of our choice, copy the answer into a fresh record and undo the braid. we can then choose another wire. [the c program](examples/distinguish.c) checks both signed amplitudes and every record at each return.

```sh
./distinguish 17 16 8 0
./distinguish 1024 511
```

the first argument is the number of data sites. the other arguments choose the wires in order. the first command retains 000 for the plus state and 111 for the minus state.

## select the output

use `--all` to export each occupied address. a probe reads one coordinate. give the indices of the set bits in increasing order or use `--probe zero`. site zero is the rightmost bit. with no output selector, qrun reports the run and the reversal.

## write a program

start with `qr_program p = {0}`. append instructions with `qr_add` or `qr_ccx`. use `qr_run` for the complete register or `qr_probe` for one address. pass a binary input or use a null basis to start at zero. check the returned error pointer and call `qr_free`. each call owns the pbit slab for its duration. keep the program fixed during the call.

the c gate set is `x y z s sdg h t tdg cx cz swap ccx`. controls come first. the reader expands each toffoli into fifteen gates. the universal h, t and controlled x set supports approximation of arbitrary unitary circuits. every gate in the compiled sequence runs with exact integer arithmetic. add a gate by specifying its action and inverse on the two branches, or decompose it into existing gates.

an output tuple `[a,b,c,d,s,t]` gives the amplitude `(a+b*w+c*w^2+d*w^3)/sqrt(2)^power` and probability `(s+t*sqrt(2))/2^power`, with `w = exp(i*pi/4)`. the power counts hadamards in the expanded program. a null support count marks the unsigned 64-bit reporting sentinel. the branch calculation continues with exact coefficients.

## account for the work

| quantity | what determines it |
| --- | --- |
| qbit boundary | one 4,096-byte page, five header words and 41 instructions of three words each |
| glean cursor | nine 64-bit words in the generated gate logic, 72 bytes |
| pbit slab | 237,600 bytes reused for each transfer, three words rewound per gate per direction |
| inner state | distinct branches, exact integer coefficients and temporary work for each gate |
| program and readout | the supplied instructions and the addresses requested |

each equal subtree has one stored copy. a missing split means the high branch is zero. the graph keeps complex amplitudes through cancellation and releases branches after their final use. a state with few repeated subtrees can require exponentially many nodes. the c interface uses 64-bit site counts and indices. the program and the graph use available host memory. full export visits each occupied address. these costs vary independently of the size of the boundary.

`peak_node_bytes` measures the largest allocation of the branch table. the process also uses space for coefficients, the index, work queues, the tape and readout. see the [arm64](receipts/arm64.txt) and [x86-64](receipts/linux.txt) runs.

## build the laws

[the source](circuit.lean) declares a nested cursor. [the seal](generated/seal.json) fixes its fields. [the layout check](check_layout.py) checks the declaration, seal and generated c before each build. to regenerate, build [glean](https://git.colony.technology/glean) with nested worlds and supply the path to its executable.

```sh
make regenerate GLEAN=/path/to/glean/.build/toolchain/bin/glean
make verify
```

the theorem covers composition in nested coordinates. the executable checks cover the c implementation. [journey.py](journey.py) compares full complex outputs with an independent calculation, exercises both control orders and probes wide registers. the [law receipt](receipts/law.txt) records the checked inverse laws. the [revertere harmonia](https://zenodo.org/records/25614284) and [glean language](https://datatracker.ietf.org/doc/html/draft-lmtlssss-glean) links give the foundations.
