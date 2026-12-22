import «exact»

open qbit.cyclo

-- three wires with site zero in the least significant bit.
inductive step where
  | h (j : Nat)
  | t (j : Nat)
  | tdg (j : Nat)
  | cx (control target : Nat)

def circuit : List step :=
  [.h 0, .t 0, .h 0, .cx 0 1, .h 2, .tdg 2, .cx 2 0,
   .h 1, .t 1, .cx 1 2, .h 0, .h 0]

def select (f : amp → amp → amp × amp) (x : Nat → amp) (j i : Nat) : amp :=
  let high := i.testBit j
  let low := if high then i - 2^j else i
  let pair := f (x low) (x (low + 2^j))
  if high then pair.2 else pair.1

def applyStep (x : Nat → amp) (g : step) (i : Nat) : amp :=
  match g with
  | .h j => select had x j i
  | .t j => if i.testBit j then turn (x i) else x i
  | .tdg j => if i.testBit j then back (x i) else x i
  | .cx j l => select (cx (i.testBit j)) x l i

def canonical (xs : List amp) : Nat → Nat × List amp
  | 0 => (0,xs)
  | k+1 => if xs.all divisible then canonical (xs.map reduce) k else (k+1,xs)

def main : IO Unit := do
  for basis in [0:8] do
    let mut xs := (List.range 8).map fun i => if i == basis then unitAmp else zeroAmp
    let mut k := 0
    let mut index := 0
    for g in circuit do
      let raw := (List.range 8).map (applyStep (fun i => xs[i]?.getD zeroAmp) g)
      let next := canonical raw (match g with | .h _ => k+1 | _ => k)
      k := next.1
      xs := next.2
      index := index + 1
      let coeffs := xs.flatMap fun z => [z.a,z.b,z.c,z.d]
      let row : List Int := [Int.ofNat basis, Int.ofNat index, Int.ofNat k] ++ coeffs
      IO.println ("[" ++ String.intercalate "," (row.map toString) ++ "]")
