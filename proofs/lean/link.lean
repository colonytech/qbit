import model

/- Two independently addressed complementary pairs. The rows and columns
   of the amplitude matrix are indexed by their branch bits r and s.
   All four amplitudes have magnitude 1/2. Exponents are quarter turns. -/
set_option maxHeartbeats 4000000
namespace qubit

structure coupling where
  a : phase
  b : phase
  edge : Bool
  deriving DecidableEq

def mark (x : Bool) : phase := if x then 2 else 0

def exponent (c : coupling) (r s : Bool) : phase :=
  (if r then c.a else 0) + (if s then c.b else 0) + mark (c.edge && r && s)

-- a, b are parities of the selected bits on the first branches.
-- k, l are parities of the two selection lengths.
def mesh (c : coupling) (a b k l : Bool) : coupling :=
  ⟨c.a + mark (k && b), c.b + mark (l && a), xor c.edge (k && l)⟩

theorem mesh_phase : ∀ (p q : phase) (e a b k l r s : Bool),
    exponent (mesh ⟨p,q,e⟩ a b k l) r s + mark (a && b) =
    exponent ⟨p,q,e⟩ r s + mark (xor a (k && r) && xor b (l && s)) := by
  decide +kernel

theorem mesh_inverse (c : coupling) (a b k l : Bool) :
    mesh (mesh c a b k l) a b k l = c := by
  rcases c with ⟨p,q,e⟩
  revert p q e a b k l
  decide +kernel

def parity : List Bool → Bool
  | [] => false
  | b :: bs => xor b (parity bs)

theorem branch_parity (xs : List Bool) (r : Bool) :
    parity (xs.map fun b => xor b r) =
    xor (parity xs) (parity (xs.map fun _ => true) && r) := by
  induction xs with
  | nil => simp [parity]
  | cons x xs h =>
    simp only [List.map_cons, parity, h]
    generalize parity xs = a
    generalize parity (xs.map fun _ => true) = k
    cases x <;> cases r <;> cases a <;> cases k <;> rfl

def edges : List Bool → List Bool → Bool
  | [], _ => false
  | x :: xs, ys => xor (parity (ys.map fun y => x && y)) (edges xs ys)

-- the sign of the full product of controlled-z gates needs two parities.
theorem mesh_product (xs ys : List Bool) :
    edges xs ys = (parity xs && parity ys) := by
  have row (x : Bool) : parity (ys.map fun y => x && y) = (x && parity ys) := by
    induction ys with
    | nil => simp [parity]
    | cons y ys h =>
      simp only [List.map_cons, parity, h]
      generalize parity ys = z
      cases x <;> cases y <;> cases z <;> rfl
  induction xs with
  | nil => rfl
  | cons x xs h =>
    simp only [edges, h, parity, row]
    generalize parity xs = u
    generalize parity ys = v
    cases u <;> cases v <;> cases x <;> rfl

-- sixteen times the squared magnitude of the determinant of the normalized
-- amplitude matrix. the determinant of the unscaled matrix is i^(p+q)
-- times ((-1)^edge - 1).
def detNorm16 (c : coupling) : Int :=
  let x := exponent c true true
  let y := exponent c true false + exponent c false true
  (re x - re y)^2 + (im x - im y)^2

def schmidt (c : coupling) : Nat := if c.edge then 2 else 1

theorem rank_witness : ∀ (p q : phase) (e : Bool),
    detNorm16 ⟨p,q,e⟩ = 4 * ((schmidt ⟨p,q,e⟩ : Int) - 1) := by decide

-- four times the probability for one joint parity outcome. x and y
-- already include both basis rotations and the requested parity signs.
def joint (x y : phase) (e : Bool) : Int :=
  if e then 1 + im x * im y else even x * even y

theorem joint_born : ∀ (x y : phase) (e : Bool),
    let z := x + y + mark e
    (1 + re x + re y + re z)^2 + (im x + im y + im z)^2 = 4 * joint x y e := by
  decide

theorem joint_total : ∀ (x y : phase) (e : Bool),
    joint x y e + joint x (y+2) e + joint (x+2) y e + joint (x+2) (y+2) e = 4 := by
  decide

theorem linked_marginals : ∀ (x y : phase),
    joint x y true + joint x (y+2) true = 2 ∧
    joint x y true + joint (x+2) y true = 2 := by decide

-- A tick runs s on a and inverse s on b, then connects the endpoints.
-- Endpoint mask bits stay fixed. All exponents are relative to branch 00.
def tick (c : coupling) (a b : Bool) : coupling :=
  mesh ⟨(localStep .s a c.a).2, (localStep .sdg b c.b).2, c.edge⟩ a b true true

theorem tick_four (c : coupling) (a b : Bool) :
    tick (tick (tick (tick c a b) a b) a b) a b = c := by
  rcases c with ⟨p,q,e⟩
  revert p q e a b
  decide +kernel

theorem child_four : ∀ (p : phase) (b : Bool),
    let step := fun (x : phase) => (localStep .s b x).2
    let back := fun (x : phase) => (localStep .sdg b x).2
    step (step (step (step p))) = p ∧ back (back (back (back p))) = p := by decide

-- signed time is projected to the same period in both directions.
theorem clock_projection (t : Int) : t % 268435456 % 4 = t % 4 := by omega

theorem clock_inverse (t n : Int) (h : 0 ≤ t) (h' : t < 268435456) :
    ((t + n) % 268435456 - n) % 268435456 = t := by
  rw [Int.sub_emod, Int.emod_emod, ← Int.sub_emod, Int.add_sub_cancel]
  exact Int.emod_eq_of_lt h h'

#print axioms tick_four
#print axioms child_four
#print axioms clock_projection
#print axioms clock_inverse
#print axioms mesh_phase
#print axioms mesh_inverse
#print axioms branch_parity
#print axioms mesh_product
#print axioms rank_witness
#print axioms joint_born
#print axioms joint_total
#print axioms linked_marginals
end qubit
