import glean.speak
open glean

/-! closed-world structured GHZ cavity law for qbit:
    single and paired GHZ phase turns modulo 4, bilinear entanglement coupling,
    signed mod-2^28 nested clocks, 23-bit folded XOR accumulators, and Pass H 56-bit carrier. -/

world ghz_cavity closed where
  registers
    phase[s < 2]      : 0..<4
    edge[k < 1]       : u32
    clock[k < 3]      : 0..<268435456
    bank_xor[k < 1]   : u32
    offset_xor[k < 1] : u32
    cell[k < 4]       : u32
  fns
    ghz_fold23(x) = (x ^ (x >> 23) ^ (x >> 46)) & 8388607
    ghz_par17(x, y, z) = (x ^ y ^ (z << 1) ^ 88666) & 131071

/-- local GHZ phase action for gate in {0=X, 1=Y, 2=Z, 3=S, 4=SDG} given membership bit flipped -/
law ghz_local_phase(side, gate, flipped) of ghz_cavity {
  when gate == 1 || gate == 2 { phase[side] += 2 }
  when gate == 3 { phase[side] += flipped ? 3 : 1 }
  when gate == 4 { phase[side] += flipped ? 1 : 3 }
}

/-- XOR fold update for a site (bank, offset) toggled in the sparse flip set -/
law ghz_toggle_fold(bank, offset) of ghz_cavity {
  bank_xor[0] ^= ghz_fold23(bank)
  offset_xor[0] ^= ghz_fold23(offset)
}

/-- bilinear cross-register coupling (link / mesh): phase turns + rank edge bit -/
law ghz_couple(a, b, k, l) of ghz_cavity {
  phase[0] += 2 * (k & b)
  phase[1] += 2 * (l & a)
  edge[0] ^= (k & l) & 1
}

/-- nested softerspace signed clocks modulo 2^28 (outer + two child cavities) -/
law ghz_drive_clocks(which, dt) of ghz_cavity {
  when which != 1 { clock[0] += dt }
  when which != 0 { clock[1] += dt }
  when which == 2 { clock[2] += dt }
}

/-- Pass H 56-bit payload + mode trit + D12 vessel + 17-bit parity XOR transition from vacuum -/
law ghz_pass_h_cell(slot, val, trit) of ghz_cavity {
  let x = val & 524287
  let y = (val >> 19) & 524287
  let z = (val >> 38) & 262143
  cell[0] ^= x << 4
  cell[1] ^= y << 4
  cell[2] ^= z << 5
  cell[3] ^= ((trit & 3) << 21) | ((slot % 12) << 17) | ghz_par17(x, y, z)
}

def main : IO Unit := speak "" ghz_cavity [ghz_local_phase.c, ghz_toggle_fold.c, ghz_couple.c, ghz_drive_clocks.c, ghz_pass_h_cell.c]
