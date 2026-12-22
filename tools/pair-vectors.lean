import link
open qubit

def emitLinked (c : coupling) (u v : Nat) : IO Unit := do
  let mut row : Array Int := #[schmidt c, c.a.val, c.b.val]
  for k in [0:3] do
    let p := project c.a ((List.range k).map fun j => u.testBit j)
    for l in [0:3] do
      let q := project c.b ((List.range l).map fun j => v.testBit j)
      for x in [p,p+2] do
        for y in [q,q+2] do
          row := row.push (joint x y c.edge)
  IO.println ("[" ++ String.intercalate "," (row.toList.map toString) ++ "]")

def main : IO Unit := do
  for p in [0:4] do
    for q in [0:4] do
      let c : coupling := ⟨⟨p%4, Nat.mod_lt _ (by decide)⟩, ⟨q%4, Nat.mod_lt _ (by decide)⟩, false⟩
      for u in [0:4] do
        for v in [0:4] do
          for i in [0:2] do
            for j in [0:2] do
              emitLinked (mesh c (u.testBit i) (v.testBit j) true true) u v
