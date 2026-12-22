import Std

/-!
one integer vector represents a + b w + c w² + d w³ with w = exp(i pi/4).
all amplitudes share denominator sqrt(2)^k. the two coefficients returned by
born use denominator 2^k. these identities operate over unbounded integers.
-/
namespace qbit.cyclo

structure amp where
  a : Int
  b : Int
  c : Int
  d : Int
  deriving DecidableEq

def plus (x y : amp) : amp :=
  ⟨x.a + y.a, x.b + y.b, x.c + y.c, x.d + y.d⟩

def minus (x y : amp) : amp :=
  ⟨x.a - y.a, x.b - y.b, x.c - y.c, x.d - y.d⟩

def turn (x : amp) : amp := ⟨-x.d, x.a, x.b, x.c⟩
def back (x : amp) : amp := ⟨x.b, x.c, x.d, -x.a⟩

def had (x y : amp) : amp × amp := (plus x y, minus x y)
def cx (control : Bool) (x y : amp) : amp × amp :=
  if control then (y, x) else (x, y)

-- multiplication by w - w³ is multiplication by sqrt(2).
def root (x : amp) : amp :=
  ⟨x.b - x.d, x.a + x.c, x.b + x.d, x.c - x.a⟩

def divisible (x : amp) : Bool :=
  (x.a % 2 == x.c % 2) && (x.b % 2 == x.d % 2)

def reduce (x : amp) : amp :=
  ⟨(x.b - x.d) / 2, (x.a + x.c) / 2, (x.b + x.d) / 2, (x.c - x.a) / 2⟩

def born (x : amp) : Int × Int :=
  (x.a*x.a + x.b*x.b + x.c*x.c + x.d*x.d,
   x.a*(x.b - x.d) + x.c*(x.b + x.d))

theorem t_inverse (x : amp) : back (turn x) = x ∧ turn (back x) = x := by
  cases x
  simp [turn, back]

theorem cx_inverse (control : Bool) (x y : amp) :
    let z := cx control x y
    cx control z.1 z.2 = (x,y) := by
  cases control <;> rfl

theorem root_squared (x : amp) : root (root x) = plus x x := by
  simp [root, plus] <;> omega

theorem reduce_root (x : amp) :
    divisible (root x) = true ∧ reduce (root x) = x := by
  cases x
  simp [root, reduce, divisible] <;> omega

theorem root_reduce (x : amp) (h : divisible x = true) : root (reduce x) = x := by
  cases x
  simp [divisible] at h
  simp [root, reduce] <;> omega

-- the two factors of sqrt(2) acquired by h followed by h cancel exactly.
theorem h_inverse (x y : amp) :
    let z := had x y
    had z.1 z.2 = (root (root x), root (root y)) := by
  simp [had, root_squared, plus, minus] <;> omega

theorem t_born (x : amp) : born (turn x) = born x := by
  apply Prod.ext <;> simp only [born, turn] <;> grind

theorem root_born (x : amp) :
    born (root x) = (2 * (born x).1, 2 * (born x).2) := by
  apply Prod.ext <;> simp only [born, root] <;> grind

theorem h_born (x y : amp) :
    let z := had x y
    (born z.1).1 + (born z.2).1 = 2 * ((born x).1 + (born y).1) ∧
    (born z.1).2 + (born z.2).2 = 2 * ((born x).2 + (born y).2) := by
  constructor <;> simp only [born, had, plus, minus] <;> grind

def unitAmp : amp := ⟨1,0,0,0⟩
def zeroAmp : amp := ⟨0,0,0,0⟩

-- h t h from |0> gives (2 + sqrt(2))/4 and (2 - sqrt(2))/4.
theorem hth_born :
    let z := had unitAmp zeroAmp
    let u := had z.1 (turn z.2)
    born u.1 = (2,1) ∧ born u.2 = (2,-1) := by decide

#print axioms t_inverse
#print axioms cx_inverse
#print axioms root_squared
#print axioms reduce_root
#print axioms root_reduce
#print axioms h_inverse
#print axioms t_born
#print axioms root_born
#print axioms h_born
#print axioms hth_born
end qbit.cyclo
