import glean.speak
open glean

/-! closed-world exact Clifford+T ring arithmetic, unitary gate laws, and Born probability witness for qbit.
    each amplitude holds four signed integer coordinates (a, b, c, d) in Z[zeta_8] (a + b*zeta_8 + c*i + d*zeta_8^3).
    written once and forward: T, S, Z, X, Y, Hadamard butterfly with exact sqrt(2) reduction, and Born witness. -/

world exact_ring closed where
  registers
    amp[i < 128, p < 4]  : i64
    out[i < 128, p < 4]  : i64
    prob[i < 128, p < 2] : i64
  fns
    red0(a, b, d, cut) = cut == 1 ? (b - d) / 2 : (cut == 2 ? a / 2 : a)
    red1(a, b, c, cut) = cut == 1 ? (a + c) / 2 : (cut == 2 ? b / 2 : b)
    red2(b, c, d, cut) = cut == 1 ? (b + d) / 2 : (cut == 2 ? c / 2 : c)
    red3(a, c, d, cut) = cut == 1 ? (c - a) / 2 : (cut == 2 ? d / 2 : d)

/-- multiply amplitude at idx by zeta_8 = exp(i*pi/4): (a, b, c, d) -> (-d, a, b, c); inverse is T^dagger -/
law ring_rotate_t(idx) of exact_ring {
  turn amp[idx, 3]
  amp[idx, 3] <-> amp[idx, 2]
  amp[idx, 2] <-> amp[idx, 1]
  amp[idx, 1] <-> amp[idx, 0]
}

/-- phase gate S (multiply by i); inverse is S^dagger -/
law ring_gate_s(idx) of exact_ring {
  do ring_rotate_t
  do ring_rotate_t
}

/-- Pauli Z gate (negate amplitude) -/
law ring_gate_z(idx) of exact_ring {
  turn amp[idx, 0]
  turn amp[idx, 1]
  turn amp[idx, 2]
  turn amp[idx, 3]
}

/-- Pauli X / controlled-X / SWAP amplitude pair exchange -/
law ring_gate_x(u, v) of exact_ring {
  each p < 4 { amp[u, p] <-> amp[v, p] }
}

/-- Pauli Y amplitude pair transform: u gets +i*y, v gets -i*x -/
law ring_gate_y(u, v) of exact_ring {
  each p < 4 { amp[u, p] <-> amp[v, p] }
  let idx = u
  do ring_gate_s
  let idx = v
  undo ring_gate_s
}

/-- exact reduced Hadamard butterfly on pair (u, v) accumulated into out -/
law ring_hadamard_pair(u, v, cut) of exact_ring {
  let sa = amp[u, 0] + amp[v, 0]
  let sb = amp[u, 1] + amp[v, 1]
  let sc = amp[u, 2] + amp[v, 2]
  let sd = amp[u, 3] + amp[v, 3]
  let da = amp[u, 0] - amp[v, 0]
  let db = amp[u, 1] - amp[v, 1]
  let dc = amp[u, 2] - amp[v, 2]
  let dd = amp[u, 3] - amp[v, 3]
  out[u, 0] += red0(sa, sb, sd, cut)
  out[u, 1] += red1(sa, sb, sc, cut)
  out[u, 2] += red2(sb, sc, sd, cut)
  out[u, 3] += red3(sa, sc, sd, cut)
  out[v, 0] += red0(da, db, dd, cut)
  out[v, 1] += red1(da, db, dc, cut)
  out[v, 2] += red2(db, dc, dd, cut)
  out[v, 3] += red3(da, dc, dd, cut)
}

/-- exact Born probability pair (a^2+b^2+c^2+d^2, a*(b-d)+c*(b+d)) -/
law ring_born_witness(idx) of exact_ring {
  prob[idx, 0] += amp[idx, 0] * amp[idx, 0] + amp[idx, 1] * amp[idx, 1] + amp[idx, 2] * amp[idx, 2] + amp[idx, 3] * amp[idx, 3]
  prob[idx, 1] += amp[idx, 0] * (amp[idx, 1] - amp[idx, 3]) + amp[idx, 2] * (amp[idx, 1] + amp[idx, 3])
}

def main : IO Unit := speak "" exact_ring [ring_rotate_t.c, ring_gate_s.c, ring_gate_z.c, ring_gate_x.c, ring_gate_y.c, ring_hadamard_pair.c, ring_born_witness.c]
