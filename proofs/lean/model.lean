import algebra
import cavity_core

/-!
# qbit — a complementary pair of branches with quarter-turn phase

the address map has an unbounded natural-number domain. the two-digit
implementation takes a finite window of that domain. a local edit needs
only the branch bit at the addressed site and the relative phase.
-/
namespace qbit
open leanonme.cavity_core leanonme.jolt_spec

abbrev phase := Fin 4

def nested (i : Nat) := leanonme.algebra.bank i

theorem address_roundtrip (i : Nat) :
    leanonme.algebra.from_bank (nested i) = i :=
  leanonme.algebra.bank_exact i

theorem address_unique {i j : Nat} (h : nested i = nested j) : i = j :=
  leanonme.algebra.bank_unique h

inductive gate where
  | x | y | z | s | sdg
  deriving DecidableEq, Repr

def inverse : gate → gate
  | .s => .sdg
  | .sdg => .s
  | g => g

def localStep (g : gate) (b : Bool) (p : phase) : Bool × phase :=
  match g with
  | .x => (!b, p)
  | .y => (!b, p + 2)
  | .z => (b, p + 2)
  | .s => (b, p + (if b then 3 else 1))
  | .sdg => (b, p + (if b then 1 else 3))

theorem local_inverse (g : gate) :
    ∀ (b : Bool) (p : phase),
      let t := localStep g b p
      localStep (inverse g) t.1 t.2 = (b,p) := by
  cases g <;> decide

structure pair where
  branch : Nat → Bool
  turn : phase

def applyAt (g : gate) (i : Nat) (q : pair) : pair :=
  let t := localStep g (q.branch i) q.turn
  ⟨fun j => if j = i then t.1 else q.branch j, t.2⟩

theorem undo_site (g : gate) (i : Nat) (q : pair) :
    applyAt (inverse g) i (applyAt g i q) = q := by
  have h := local_inverse g (q.branch i) q.turn
  dsimp only at h
  cases q with
  | mk branch turn =>
    simp [applyAt, h]
    funext j
    by_cases hj : j = i <;> simp [hj]

def czTurn (u v : Bool) (p : phase) : phase := if u = v then p + 2 else p

theorem cz_inverse : ∀ (u v : Bool) (p : phase),
    czTurn u v (czTurn u v p) = p := by decide

/-- a y projection contributes -i on an unflipped bit and +i on a flipped bit. -/
def yStep (b : Bool) (p : phase) : phase :=
  p + (if b then 1 else 3)

def project (p : phase) (ys : List Bool) : phase :=
  ys.foldl (fun a b => yStep b a) p

theorem y_order : ∀ (u v : Bool) (p : phase),
    yStep u (yStep v p) = yStep v (yStep u p) := by decide

def re (p : phase) : Int := if p = 0 then 1 else if p = 2 then -1 else 0
def im (p : phase) : Int := if p = 1 then 1 else if p = 3 then -1 else 0

/-- twice the even parity probability. -/
def even (p : phase) : Int := 1 + re p

theorem interference : ∀ p : phase,
    (1 + re p)^2 + (im p)^2 = 2 * even p := by decide

theorem half_turn : ∀ p : phase, even (p + 2) = 2 - even p := by decide

theorem parity_swaps (ys : List Bool) (p : phase) :
    even (project (p + 2) ys) = 2 - even (project p ys) := by
  have hc : ∀ (b : Bool) (a : phase), yStep b (a + 2) = yStep b a + 2 := by decide
  induction ys generalizing p with
  | nil => exact half_turn p
  | cons b bs ih =>
    change even (project (yStep b (p + 2)) bs) = 2 - even (project (yStep b p) bs)
    rw [hc, ih]

def zBit (mask branch : Bool) := xor mask branch

theorem z_marginal : ∀ m : Bool, zBit m true = !(zBit m false) := by decide

theorem z_pair : ∀ a b v : Bool,
    xor (zBit a v) (zBit b v) = xor a b := by decide

/-- an addressed phase edit couples the reversible carrier and signed phase. -/
def phaseEdit (delta : pass_h_carrier) (d : Int) : cavity_transition :=
  coupled_cavity_transition delta delta d d 1

theorem phase_rewind (s : unified_cavity) (m : pass_h_carrier) (d : Int) :
    (phaseEdit m d).rev ((phaseEdit m d).fwd s) = s :=
  (phaseEdit m d).h_left_inv s

theorem phase_confined (s : unified_cavity) (m : pass_h_carrier) (d : Int)
    (h : cavity_confined s) : cavity_confined ((phaseEdit m d).fwd s) :=
  (phaseEdit m d).h_preserves_confinement s h

theorem coupled_roundtrip (s : unified_cavity) (m : pass_h_carrier) (d : Int) :
    (phaseEdit m d).fwd ((phaseEdit m d).rev s) = s :=
  (phaseEdit m d).h_right_inv s

/-- this is the rank computation used by the native prefix query. -/
def shifted (p : phase) (k f : Nat) : phase :=
  ⟨(p.val + 3*k + 2*f) % 4, Nat.mod_lt _ (by decide)⟩

theorem prefix_rank (ys : List Bool) (p : phase) :
    project p ys = shifted p ys.length (ys.count true) := by
  induction ys generalizing p with
  | nil =>
    apply Fin.ext
    change p.val = (p.val + 3 * 0 + 2 * 0) % 4
    omega
  | cons b bs ih =>
    change project (yStep b p) bs = _
    rw [ih]
    apply Fin.ext
    cases b <;> simp [shifted, yStep, Fin.val_add] <;> omega

#print axioms prefix_rank
#print axioms coupled_roundtrip
#print axioms address_roundtrip
#print axioms address_unique
#print axioms local_inverse
#print axioms undo_site
#print axioms cz_inverse
#print axioms y_order
#print axioms interference
#print axioms half_turn
#print axioms parity_swaps
#print axioms z_marginal
#print axioms z_pair
#print axioms phase_rewind
#print axioms phase_confined

/-- the flipped sites of a register as a membership: a site stands in it or it does not -/
def flips := Nat → Bool
/-- one x gate toggles one site -/
def x_gate (i : Nat) (s : flips) : flips := fun j => if j = i then !(s j) else s j
/-- a layer toggles every site it names, in one merge -/
def x_layer (l : List Nat) (s : flips) : flips := fun j => if j ∈ l then !(s j) else s j

/-- a layer on distinct sites is the product of its gates -/
theorem layer_is_gate_product (l : List Nat) (h : l.Nodup) (s : flips) :
    x_layer l s = l.foldr x_gate s := by
  induction l with
  | nil => funext j; simp [x_layer]
  | cons a l ih =>
    have hn := List.nodup_cons.mp h
    rw [List.foldr_cons, ← ih hn.2]
    funext j
    by_cases e : j = a
    · subst e; simp [x_layer, x_gate, hn.1]
    · by_cases m : j ∈ l <;> simp [x_layer, x_gate, e, m]

/-- the same layer twice is nothing -/
theorem layer_involution (l : List Nat) (s : flips) : x_layer l (x_layer l s) = s := by
  funext j
  by_cases m : j ∈ l <;> simp [x_layer, m]

#print axioms layer_is_gate_product
#print axioms layer_involution

end qbit
