<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/mark-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="assets/mark.svg">
  <img alt="qbit" src="assets/mark.svg" width="112">
</picture>

# qbit

**we represent arbitrary quantum states on classical silicon. we run reversible quantum programs in c at any finite nesting depth through one fixed boundary.**

we unify reversible classical and quantum computation under one law of composition and return. if we change the way we hold a state, can we still read every amplitude, apply the same operation and recover the entire state on the way back?

we can. split the addresses at the first bit. split each branch again. every coefficient has its place, every relative phase survives and joining the branches gives the original state. for a density matrix we split both indices. a reversible classical circuit permutes the addresses. a quantum circuit acts on their complex amplitudes. we use the same rule of composition and return for both.

[the program theorem](nested/proofs/universal.lean) proves this for **every state, every finite depth and every finite sequence of operations with two-sided inverses**. it gives the same answer at every address. the program followed by its inverse returns the input. the reverse order does too. [split and join](proofs/lean/state.lean) are the foundation.

## what we can read

we prepare two states with opposite relative phase. the complete classical records of the computational basis have the same distribution. give an observer any proper subset of the wires and even the reduced density matrices agree.

choose **any one wire**. we act on the whole register, read the sign on that wire with certainty and undo the operation. the preparation returns intact. choose another wire and read it again.

we prove this in [ternary braiding of ordered dimensions, theorem 1](https://zenodo.org/records/25603513). [the two preparations, the readout and the inverse](docs/recognition.md) give the construction. the result holds for either preparation at every register length from two onward.

## run the general construction

```sh
git clone https://git.colony.technology/qbit.git
cd qbit
make recognize
```

use a 64-bit c11 compiler, gmp, python 3, make, node 20 or later and lean 4.35.0. `make nested` builds the [native c runner](nested/readme.md) directly from the supplied c with python 3, make and gmp.

[glean](https://git.colony.technology/glean) compiles the gate plan and its inverse. [pbit](https://git.colony.technology/pbit) carries the instructions in reversible windows. we nest qbits in softerspace, keep equal branches once and read any address through the root. h, t and controlled x form a universal gate set. we evaluate the compiled gate sequence exactly.

the qbit boundary stays at **4,096 bytes** as depth changes. the same 237,600-byte pbit slab serves each window. the inner graph and exact coefficients grow with the structure of the state. [measure them separately](nested/readme.md#account-for-the-work).

in [one run](nested/receipts/arm64.txt) we put all 65,536 sites into superposition, turned the phase at one end and coupled it to the other. we checked the selected amplitude, checked the norm over all $2^{65536}$ addresses and reversed all 65,538 gates. choose your own depth with `./nested/depth 257 8192`.

## reference layouts

the bundled zero-import webassembly module and its native c11 counterpart offer three additional layouts. each occupies 4,096 bytes. their capacities describe the encoding in that row. the nested runner above accepts programs independently of these layouts.

| command | representation | operations |
| --- | --- | --- |
| `circuit` | every complex amplitude of 1 to 7 qubits | hadamard, t, controlled-x, toffoli and their inverses |
| `run` | a ghz register with up to $10^{30}$ sites | local gates, controlled-z and parity measurements |
| `pair` | two such registers in one softerspace cavity | independent clocks, cross-register gates and joint measurements |

## run the bundled module

use node 20 or later. the [canonical repository](https://git.colony.technology/qbit) includes the executable module.

```sh
git clone https://git.colony.technology/qbit.git
cd qbit
node bin/qbit.mjs interfere
```

## phase into probability

start with two qubits in $|00\rangle$. the first hadamard gives the right qubit two paths of equal weight. the t gate turns one path by $\pi/4$. the second hadamard recombines the paths. a controlled-x entangles the two qubits.

```sh
node bin/qbit.mjs circuit --sites 2 h@0 t@0 h@0 cx@0,1 --rewind
```

| outcome | exact probability | decimal |
| --- | ---: | ---: |
| `00` | $(2+\sqrt{2})/4$ | 0.8535533906 |
| `01` | $0$ | 0 |
| `10` | $0$ | 0 |
| `11` | $(2-\sqrt{2})/4$ | 0.1464466094 |

remove `t@0` and both hadamards cancel. the result is always `00`. replace `t@0` with `z@0` and the result is always `11`. the phase sets the outcome.

site zero is the rightmost bit. write the control before the target. use `--basis` to set the input, `--shot` to draw one outcome from the exact probabilities and `--rewind` to check the inverse. these commands prepare a bell pair and apply a toffoli gate to three qubits.

```sh
node bin/qbit.mjs circuit --sites 2 h@0 cx@0,1 --shot --rewind
node bin/qbit.mjs circuit --basis 011 ccx@0,1,2 --rewind
```

the kernel applies `x y z s sdg h t tdg cx cz swap`. the input reader expands `ccx` into fifteen gates. the hadamard, t and controlled-x gates form a universal gate set. qbit computes each accepted circuit exactly with integer arithmetic.

## exact amplitudes

let $w=e^{i\pi/4}$. each occupied basis state gives four amplitude coefficients and two probability coefficients. the register shares one exponent $k$.

$$
\alpha = \frac{a+bw+cw^2+dw^3}{(\sqrt{2})^k},\qquad
|\alpha|^2 = \frac{s+t\sqrt{2}}{2^k}.
$$

each amplitude occupies two pass h particles. each particle holds two signed 27-bit coefficients. the 256 particles hold up to 128 amplitudes. a hadamard removes common factors of $\sqrt{2}$ before it commits the result. a step that requires $k>50$ returns `Q_FULL` and preserves every byte. the decimal column is for display. sampling compares integers against the exact probabilities.

## linked registers

two nested [pbit](https://git.colony.technology/pbit) coordinates select a site in each structured register. let both registers evolve independently. link one site from each. their measured parities now agree. change the phase on one side and the parities disagree. each side still gives a fair coin.

```sh
node bin/qbit.mjs entangle
```

this circuit uses $10^{30}$ sites per side. it flips the last site of a and site one of b, then turns the phase of each side in opposite directions. one controlled-z connects the last site of a to site zero of b. each row gives the exact probabilities for repeating the circuit up to that step and measuring all sites in x. the inverse circuit restores every byte.

| step | schmidt rank | even, even | even, odd | odd, even | odd, odd |
|---|---:|---:|---:|---:|---:|
| independent | 1 | ¼ | ¼ | ¼ | ¼ |
| link | 2 | ½ | 0 | 0 | ½ |
| z on b | 2 | 0 | ½ | ½ | 0 |
| s on a and inverse s on b | 2 | ¼ | ¼ | ¼ | ¼ |
| separate | 1 | 0 | 0 | 1 | 0 |

the first and fourth rows have identical x statistics. their ranks differ. use the amplitude matrix below to distinguish entanglement from a coincidence in one measurement basis.

```sh
node bin/qbit.mjs pair --sites 3,4 --phase 1,2 a.x@2 b.s@0 a.cz@0,1 link@0,1 mesh@3,3 --y-prefix 0,1 --shot --rewind
```

give sizes, initial phases and y prefix lengths in a,b order. prefix a local gate with `a.` or `b.`. `link@i,j` applies one controlled-z across a and b. `mesh@k,l` applies the product of controlled-z gates between the first k sites of a and the first l sites of b. `--shot` samples the two parities jointly.

## independent time

```sh
node bin/qbit.mjs pair a.tick@-5 b.tick@7 tick@1 --rewind
```

a child tick applies s at the first site of a or inverse s at the last site of b. the outer tick advances both children and links those two endpoints. the example moves a backward five steps, b forward seven, then the parent forward one. the three clocks read `[-4,8,1]` before reversal.

the three signed clocks wrap modulo $2^{28}$. a tick accepts a signed decimal count. the input reader keeps the low 32 bits. the kernel uses the low 28 for the clock and the low two for the gate action. four identical ticks restore the quantum state up to global phase. the clock still advances by four. large tick counts evaluate this periodic evolution directly. arbitrary gate sequences still require their own operations.

## single register

`node bin/qbit.mjs demo` applies successive quarter turns at `999999999999999:999999999999999` and measures all sites in the x basis.

| quarter turns | even parity | odd parity |
| ---: | ---: | ---: |
| 0 | 1 | 0 |
| 1 | ½ | ½ |
| 2 | 0 | 1 |
| 3 | ½ | ½ |
| 4 | 1 | 0 |

try a three-site register. flip site zero, then turn its phase. measure y on the first site and x on the other two. compare sites zero and one in a separate z measurement.

```sh
node bin/qbit.mjs run --sites 3 x@0 s@0 --y-prefix 1 --pair 0,1 --rewind
```

the parity is always even. the two z results always differ. `--shot` samples each setting independently. `--rewind` runs the inverse gates in reverse order and compares every register byte with the starting state.

## ghz representation

the first branch is a bit string $u$. the second branch is its complement. a single phase index $p$ selects one of four relative phases.

$$
|\psi\rangle = \frac{|u\rangle + i^p |\bar u\rangle}{\sqrt{2}}, \qquad p \in \{0,1,2,3\}.
$$

each run starts with all bits of $u$ clear and phase zero. `--phase` sets the initial phase index. provide gates in execution order. each site is a zero-based integer or a `bank:offset` pair. each digit is below $10^{15}$.

| gate | effect on the first branch and relative phase |
| --- | --- |
| `x@j` | flip bit j |
| `y@j` | flip bit j and add two quarter turns |
| `z@j` | add two quarter turns |
| `s@j` | add one quarter turn if bit j is clear, subtract one if set |
| `sdg@j` | invert the s operation |
| `cz@j,k` | add two quarter turns when the two distinct sites agree |

for a y prefix of length $k$, let $f$ count the set bits of $u$ below $k$. each clear bit in the prefix contributes $-i$ to the relative measurement amplitude. each set bit contributes $+i$. the other sites use x. the probability of even parity is

$$
\frac{1+\cos\left((p+2f-k)\pi/2\right)}{2}.
$$

the kernel finds $f$ with a binary search over the sorted flip addresses. it evaluates the angle in integer quarter turns.

## two manifolds in softerspace

the same cavity holds both local masks and the relative phase across their four branch combinations. let $r,s$ be the two branch bits. the normalized amplitude matrix in those orthogonal local bases is

$$
c_{rs}=\tfrac12 i^{pr+qs+2ers},\qquad r,s,e\in\{0,1\}.
$$

the phases $p,q$ evolve independently under local gates. the coupling bit $e$ records the cross term. the squared magnitude of the determinant is zero when $e=0$ and $1/4$ when $e=1$. the latter has two equal schmidt coefficients, so the maximum entanglement across this split is one ebit.

for a mesh, let $a,b$ be the two mask parities over the selected prefixes and $k,l$ their lengths modulo two. the product contributes the sign

$$
(-1)^{(a\oplus kr)(b\oplus ls)}.
$$

drop the common sign and add $2kb$ to $p$, $2la$ to $q$ and toggle $e$ by $kl$. a single link uses the addressed mask bits and sets both length parities to one. local gates and mesh updates run inside the native core. two binary searches suffice for a mesh, independent of the number of gate factors.

try these on clean registers. each command measures y at the first site of both sides and x everywhere else.

```sh
node bin/qbit.mjs pair mesh@1000000000000000000000000000000,1000000000000000000000000000000 --y-prefix 1,1 --rewind
node bin/qbit.mjs pair mesh@999999999999999999999999999999,999999999999999999999999999999 --y-prefix 1,1 --rewind
```

the complete even mesh represents $10^{60}$ commuting factors. their signs cancel. removing one site from each prefix makes both lengths odd. that mesh entangles the registers. the count describes an equivalent circuit. the kernel evaluates its sign directly.

## the mark

let $q=(p+2f-k)\bmod 4$. the two parity outcomes have the following coordinates on the complex plane.

$$
z_{\text{even}}=1+i^q,\qquad z_{\text{odd}}=i(1-i^q).
$$

the factor $i$ turns the odd amplitude by a quarter turn and preserves its length. divide each squared distance from the origin by four to get the corresponding probability. adding two to $q$ exchanges those probabilities.

| $q$ | even point | odd point | even probability |
| ---: | ---: | ---: | ---: |
| 0 | $2$ | $0$ | 1 |
| 1 | $1+i$ | $1+i$ | ½ |
| 2 | $0$ | $2i$ | 0 |
| 3 | $1-i$ | $-1+i$ | ½ |

the points lie on two unit circles centred at $1$ and $i$. the circles meet at right angles at $0$ and $1+i$. their common chord sets the cut. the full span of three units maps to 377 drawing units. the cut takes its width from the 29-unit stroke of pbit.

at $q=1$ the points coincide. at $q=3$ they lie on opposite sides of the origin. both give even parity half the time. if the first site is clear, change its measurement from x to y. the first case now always gives even parity. the second always gives odd parity.

## memory in the reference implementation

single mode holds a 16-byte size, a 16-byte header and 254 addresses of 16 bytes each. the header tracks phase, count and two reversible address folds. a flip at an existing address releases its slot. a new flip at full capacity returns `Q_FULL` and preserves the state.

the default pair uses the composite reversible evolution from [softerspace section 5.3.3](https://datatracker.ietf.org/doc/draft-lmtlssss-softspace/04/). one 4,096-byte cavity contains 256 pass h particles. six hold sizes, phases, coupling, counts and three clocks. 250 hold the two-digit addresses of up to **125** simultaneous flips across both children. the trit selects the child. the 126th distinct flip leaves every byte unchanged.

the native codec follows the jolt pass h fabric at revision `2476d6eaa1e83de2075cd649e0eeb084122ce9e2`. each particle holds 56 payload bits, one trit, a vessel index and 17 parity bits. the checks cover the reversible model and the jolt carrier layout.

`pair --packed` trades the particle layout and clocks for more addresses. it uses 32 bytes for two sizes, 16 for the shared header, 4,040 for 320 sorted addresses and eight for read padding. each packed address uses two 50-bit digits and one side bit. the 321st distinct flip returns `Q_FULL` and leaves all bytes unchanged. each phase gate, link and mesh uses the existing header, even at full capacity.

at $10^{30}$ sites per side, arbitrary masks of weight 350 give $\binom{2\cdot10^{30}}{350}$ distinct possibilities. these need 32,772 bits, four more than the whole register. 320 is the packed implementation limit. 349 is an upper bound for arbitrary simultaneous flips under this budget.

the $10^{30}$ count measures addressable sites in a structured ghz state. the two branches and their shared phase determine which states fit. use `nested` for general branching and interference. `circuit` supplies a small dense cross-check.

`q_bind(page)` points the kernel at any 4,096 bytes on a 16-byte boundary, so one instance serves every register of a slab; `q_bind(0)` returns to its own. `q_layer(sites, n)` applies an x gate to each of `n` distinct sites in ascending order as one merge, refuses a repeated site or a register that would not fit before any byte changes, and undoes itself when it is applied again. `q_sites(out)` returns the flipped sites in order. `make check` runs 20,000 random layers over eight bound registers against the same gates one at a time, byte for byte; `make verify` runs 200,000. `layer_is_gate_product` and `layer_involution` in `model.lean` state both facts.

one webassembly instance owns one fixed 64 kib page of linear memory. the state occupies 4,096 bytes of that page. the node runtime, input circuit and optional 4,096-byte comparison snapshot use host memory. the inverse uses the supplied circuit. the kernel stores no history.

## reproduce

```sh
npm test
lean -DwarningAsError=true proofs/lean/state.lean
make -B verify
```

`npm test` runs the bundled module. the full build needs make, gmp, python 3, lean 4.35.0, a c11 compiler and clang with wasm-ld. set `WASM_CC` to select a clang installation.

[exact.lean](proofs/lean/exact.lean) proves gate identities, factor reduction and probability relations. [check-exact.mjs](tools/check-exact.mjs) checks all seven widths against an independent calculation. it compares both native builds and webassembly with the lean vectors and checks that rejected gates preserve the state. see `.build/exact-report.json`.

[model.lean](proofs/lean/model.lean) proves address recovery, gate inverses, phase projection, prefix counting and parity relations. [verify.mjs](tools/verify.mjs) compares the executable model with a dense integer state vector for one through five sites and checks both native builds and webassembly. the suite covers 6,936 transitions, register bounds, capacity and byte-exact reversal. it writes `.build/report.json`.

[link.lean](proofs/lean/link.lean) proves the mesh sign, inverse, determinant, joint measurement rules, clock projection and period. [check-pair.mjs](tools/check-pair.mjs) computes the reduced purity from dense amplitudes and compares joint probabilities at 21,488 settings in particle mode and 20,336 in packed mode. it also checks 360 meshes against explicit gate products. [limits.mjs](tools/limits.mjs) regenerates a sequence of 1,000,004 operations from their indices, runs it forward and backward at full capacity and checks exact restoration. see `.build/pair-report-soft.json` and `.build/limits-soft.json` for the particles, and `.build/pair-report.json` and `.build/limits.json` for packed mode.

the six supporting lean modules come from [leanonme](https://git.colony.technology/leanonme) at `0c5788c3c732e47f786e4d30fd9c5328be8e70c4`. see [license](license).
