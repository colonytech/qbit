<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/mark-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="assets/mark.svg">
  <img alt="qubit" src="assets/mark.svg" width="112">
</picture>

# qubit

turn the last site twice. the parity of the entire register changes from even to odd. every individual site still gives a fair coin in the z basis.

**qubit** is an exact classical simulator for a family of ghz states. two nested [pbit](https://git.colony.technology/pbit) coordinates select one of up to $10^{30}$ logical sites. the register occupies **4,096 bytes**. the bundled webassembly module is 2,701 bytes and has zero imports. it uses one fixed 64 kib page of linear memory.

## run

use node 20 or later. the demo runs directly from a clone.

```sh
git clone https://git.colony.technology/qubit.git
cd qubit
node bin/qubit.mjs demo
```

the demo applies successive quarter turns at `999999999999999:999999999999999` and measures all sites in the x basis.

| quarter turns | even parity | odd parity |
| ---: | ---: | ---: |
| 0 | 1 | 0 |
| 1 | ½ | ½ |
| 2 | 0 | 1 |
| 3 | ½ | ½ |
| 4 | 1 | 0 |

try a three-site register. flip site zero, then turn its phase. measure y on the first site and x on the other two. compare sites zero and one in a separate z measurement.

```sh
node bin/qubit.mjs run --sites 3 x@0 s@0 --y-prefix 1 --pair 0,1 --rewind
```

the parity is always even. the two z results always differ. `--shot` samples each setting independently. `--rewind` runs the inverse gates in reverse order and compares every register byte with the starting state.

## representation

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

the kernel finds $f$ with a binary search over the sorted flip addresses. it evaluates the angle in integer quarter turns. the mark draws the two complementary amplitude curves. their squared radii trace the two parity probabilities.

## memory and scope

the register holds a 16-byte size, a 16-byte header and 254 addresses of 16 bytes each. the header tracks phase, count and two reversible address folds. a flip at an existing address releases its slot. a new flip at full capacity returns `Q_FULL` and preserves the state.

the address range describes where a gate can act. the two branches and their shared phase determine which states fit. general quantum circuits can produce additional branches and require a different representation. this simulator runs on classical hardware.

one module instance owns one register. the register occupies part of that single memory page. the node runtime, input circuit and optional 4,096-byte comparison snapshot use host memory. the inverse uses the supplied circuit. the kernel stores no history.

## reproduce

```sh
npm test
make -B verify
```

`npm test` runs the bundled module. the full build needs make, python 3, lean 4.35.0, a c11 compiler and clang with wasm-ld. set `WASM_CC` to select a clang installation.

[model.lean](proofs/lean/model.lean) proves address recovery, gate inverses, phase projection, prefix counting and parity relations. [verify.mjs](tools/verify.mjs) compares the executable model with a dense integer state vector for one through five sites and checks both native builds and webassembly. the suite covers 6,936 transitions, register bounds, capacity and byte-exact reversal. it writes `.build/report.json`.

the six supporting lean modules come from [leanonme](https://git.colony.technology/leanonme) at `0c5788c3c732e47f786e4d30fd9c5328be8e70c4`. see [license](license).
