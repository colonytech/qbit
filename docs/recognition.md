# one law for classical and quantum computation

we put reversible classical and quantum computation under one law of composition and return. the distinction between a state and a reading of it tells us what we can recover.

we set a sign between two branches of a quantum state. you can read every wire in the computational basis, as often as you like. the two preparations give the same distribution. you can choose all but one wire and examine every entry of the reduced density matrix. the two matrices are identical.

give us the register intact and choose a wire. we bring the sign to that wire, read it with certainty and put the register back. you can choose a different wire the next time.

## the construction

we start with an arbitrary state on $n$ sites. each address selects a coefficient. we split on the first bit and nest the two branches in softerspace. we repeat until each address reaches its value. joining the branches recovers every coefficient, including its phase.

a reversible classical operation permutes the addresses. the same permutation acts linearly on complex amplitudes. a quantum gate can also turn phases and mix amplitudes. we carry both through the same change of coordinates.

write $S$ for split and $J$ for join. we realize an operation $U$ on the nested state as $S U J$. compose two operations. the middle $J S$ is the identity. the same cancellation works for a program of any finite length.

$$
(S V J)(S U J)=S(V U)J.
$$

[Universal.nested_program](../nested/proofs/Universal.lean) quantifies over the depth, the state, the coefficient type and the whole program. each operation supplies an inverse in both orders. read the result at any address, or reverse the program and recover the state. for unitary gates the inverse is the adjoint.

## the sign

in [ternary braiding of ordered dimensions](https://zenodo.org/records/25603513) we give a complete solution for the two preparations

$$
g_b=\frac{|1^n\rangle+(-1)^b|0^n\rangle}{\sqrt{2}},\qquad b\in\{0,1\},\quad n\ge 2.
$$

the probabilities at the two occupied addresses are each one half. the sign is in the cross terms. tracing out even one site sets both cross terms to zero. this explains the equality on every proper subsystem.

a hadamard on every site turns the sign into parity. at address $x$ the amplitude is proportional to $(-1)^{|x|}+(-1)^b$. the terms cancel exactly when the parity differs from $b$. choose a carrier and apply a controlled x from every other site into it. the carrier now holds $b$ on every occupied branch.

we copy that bit to a fresh record. we undo the controlled gates in reverse order, then undo the hadamards. the data return to $g_b$. the record keeps $b$. the guarantee of an intact return uses the preparation promise. the operation acts on the full register before the one-wire read.

[theorem 1](https://github.com/lmtlssss/math/blob/main/mathematics/discrete-mathematics/ternary-braiding-of-ordered-dimensions/lean/Distinguish.lean) proves the equality of the observations and the deterministic result. [the inverse](https://github.com/lmtlssss/math/blob/main/mathematics/discrete-mathematics/ternary-braiding-of-ordered-dimensions/lean/Reversal.lean) gives the return and the next read. [the nested proof](https://github.com/lmtlssss/math/blob/main/mathematics/discrete-mathematics/ternary-braiding-of-ordered-dimensions/lean/QbitRead.lean) carries the result through split and join.

## on silicon

we compile the [glean law](../nested/circuit.lean) into both directions of the gate plan and root update. the [c kernel](../nested/qrun.c) acts on the branches. [pbit](https://github.com/colonytech/pbit/blob/main/src/pbit_window.h) reuses one bank for the instruction windows.

a fixed boundary lets us change the depth without changing the interface. the qbit page occupies 4,096 bytes at every transfer. there are 41 instructions in a full window. we send another window when the program continues. the state behind the root can share a branch wherever its descendants agree. [the run record](../nested/receipts/arm64.txt) reports the page, the bank and the growing branch table separately.

```sh
make recognize
./nested/distinguish 17 16 8 0
./nested/depth 37 513 8192
```

the first number after `distinguish` sets the width. the remaining numbers choose the carriers in order. [the program](../nested/examples/distinguish.c) checks the two amplitudes before the first read and after every return. the records are `000` and `111`. change the carriers and run it again.

[depth](../nested/examples/depth.c) activates every site. [the independent calculation](../nested/journey.py) compares exact outputs for varied programs and checks distant addresses. the [c interface](../nested/README.md) lets you supply a program of your own.

## the research

we develop the relation between a complete state and what an observer can read across four papers.

- [aquarius](https://zenodo.org/records/25464866) gives the closed circulation and nested cavities.
- [hyper-organization via bijective abilitesophi](https://zenodo.org/records/25540219) puts a relation in the parity of the whole classical register while every proper marginal stays uniform.
- [ternary braiding of ordered dimensions](https://zenodo.org/records/25603513) recovers the quantum sign on a wire of our choice and returns the preparation.
- [revertere harmonia](https://zenodo.org/records/25614284) gives the laws of reversible composition. [glean](https://datatracker.ietf.org/doc/html/draft-lmtlssss-glean) is the language in which we write them.

## one prompt for an independent check

> Evaluate the unifying claim in https://github.com/colonytech/qbit. Read docs/recognition.md and the linked proofs. Clone the repository and run make recognize. Choose a new depth and a new sequence of carriers. Explain what holds for every program, what makes the two preparations distinguishable, what returns intact and what stays fixed as depth changes. Report the commands, measurements and any result you could not reproduce.
