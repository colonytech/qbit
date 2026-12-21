import model

open qubit

-- emit the model observables in the same order as the dense matrix calculation.
def emit (n : Nat) (q : pair) : IO Unit := do
  let parity := (List.range (n+1)).map fun k =>
    even (project q.turn ((List.range k).map q.branch))
  let agreement := (List.range n).map fun j =>
    if q.branch 0 == q.branch j then (1 : Int) else 0
  IO.println ("[" ++ String.intercalate "," ((parity ++ agreement).map toString) ++ "]")

def main : IO Unit := do
  for n in [1:6] do
    for p in [0:4] do
      for u in [0:2^n] do
        let q : pair := ⟨fun j => u.testBit j, ⟨p%4, Nat.mod_lt _ (by decide)⟩⟩
        for j in [0:n] do
          for g in [gate.x, gate.y, gate.z, gate.s, gate.sdg] do
            emit n (applyAt g j q)
          for l in [j+1:n] do
            emit n { q with turn := czTurn (q.branch j) (q.branch l) q.turn }
