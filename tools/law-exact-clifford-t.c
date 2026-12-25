#include <inttypes.h>
#include <stdio.h>
#include <string.h>

/* the core held to the law. exact_clifford_t.inc is what glean prints for laws/exact_clifford_t.glean (make laws): each law
   out and its way back. fifteen gates go through the laws and through the core, and the two agree on every coefficient,
   every power of the root of two and every probability. no register is written here by hand. */
#include "exact_clifford_t.inc"
#include "../native/qbit.c"

static uint64_t fnv64(uint64_t h, uint64_t v) {
    for (int i = 0; i < 8; i++) {
        h ^= (v >> (i * 8)) & 0xFFu;
        h *= 1099511628211ULL;
    }
    return h;
}

static unsigned compute_cut(const exact_ring *w, unsigned n, unsigned mask, unsigned next_k) {
    unsigned cut = next_k < 2u ? next_k : 2u;
    const unsigned size = 1u << n;
    for (unsigned i = 0; i < size && cut; i++) {
        if (i & mask) continue;
        unsigned j = i | mask;
        for (int sign = 1; sign >= -1; sign -= 2) {
            int64_t a = w->amp[i][0] + sign * w->amp[j][0];
            int64_t b = w->amp[i][1] + sign * w->amp[j][1];
            int64_t c = w->amp[i][2] + sign * w->amp[j][2];
            int64_t d = w->amp[i][3] + sign * w->amp[j][3];
            unsigned f = (((a ^ c) | (b ^ d)) & 1) ? 0u : (((a | b) & 1) ? 1u : 2u);
            if (f < cut) cut = f;
        }
    }
    return cut;
}

static void apply_glean_gate(exact_ring *w, unsigned n, unsigned *k_ptr, unsigned op, unsigned first, unsigned second) {
    const unsigned u = 1u << first;
    const unsigned v = 1u << second;
    const unsigned size = 1u << n;
    if (op == Q_H) {
        unsigned next_k = *k_ptr + 1u;
        unsigned cut = compute_cut(w, n, u, next_k);
        for (unsigned i = 0; i < size; i++) {
            if (!(i & u)) ring_hadamard(w, (int64_t)i, (int64_t)(i | u), (int64_t)cut);
        }
        *k_ptr = next_k - cut;
        return;
    }
    for (unsigned i = 0; i < size; i++) {
        if (!(i & u)) continue;
        if (op == Q_X || op == Q_Y || op == Q_CX || op == Q_SWAP) {
            if ((op == Q_CX || op == Q_SWAP) && (i & v)) continue;
            unsigned j = i ^ (op == Q_CX ? v : op == Q_SWAP ? (u | v) : u);
            if (op == Q_Y) ring_gate_y(w, (int64_t)i, (int64_t)j);
            else ring_gate_x(w, (int64_t)i, (int64_t)j);
        } else {
            if (op == Q_CZ && !(i & v)) continue;
            if (op == Q_T) ring_rotate_t(w, (int64_t)i);
            else if (op == Q_TDG) ring_rotate_t_back(w, (int64_t)i);
            else if (op == Q_S) ring_gate_s(w, (int64_t)i);
            else if (op == Q_SDG) ring_gate_s_back(w, (int64_t)i);
            else ring_gate_z(w, (int64_t)i);
        }
    }
}

int main(void) {
    static const struct { unsigned op, a, b; } prog[] = {
        {Q_H, 0, 0}, {Q_T, 0, 0}, {Q_H, 0, 0}, {Q_CX, 0, 1},
        {Q_S, 1, 0}, {Q_H, 2, 0}, {Q_T, 2, 0}, {Q_CZ, 1, 2},
        {Q_Y, 0, 0}, {Q_SWAP, 0, 2}, {Q_X, 1, 0}, {Q_TDG, 2, 0},
        {Q_SDG, 1, 0}, {Q_Z, 0, 0}, {Q_H, 1, 0},
    };
    const size_t n_prog = sizeof(prog) / sizeof(prog[0]);
    const unsigned n = 3u;
    const unsigned size = 1u << n;

    if (q_exact_init(n, 0u) != Q_OK) return 1;
    exact_ring w;
    memset(&w, 0, sizeof(w));
    ring_one(&w, 0);
    unsigned k = 0u;

    uint64_t digest = 1469598103934665603ULL;
    for (size_t s = 0; s < n_prog; s++) {
        if (q_exact_gate(prog[s].op, prog[s].a, prog[s].b) != Q_OK) return 2;
        apply_glean_gate(&w, n, &k, prog[s].op, prog[s].a, prog[s].b);
        if ((int)k != q_exact_k()) {
            fprintf(stderr, "k mismatch at step %zu: %u vs %d\n", s, k, q_exact_k());
            return 3;
        }
        for (unsigned i = 0; i < size; i++) {
            for (unsigned p = 0; p < 4; p++) {
                int32_t ref = q_exact_coeff(i, p);
                if (w.amp[i][p] != (int64_t)ref) {
                    fprintf(stderr, "coeff mismatch step=%zu i=%u p=%u\n", s, i, p);
                    return 4;
                }
                digest = fnv64(digest, (uint64_t)w.amp[i][p]);
            }
            ring_born_witness(&w, (int64_t)i);
            if (w.prob[i][0] != q_exact_prob(i, 0u) || w.prob[i][1] != q_exact_prob(i, 1u)) {
                fprintf(stderr, "prob mismatch step=%zu i=%u\n", s, i);
                return 5;
            }
            digest = fnv64(digest, (uint64_t)w.prob[i][0]);
            digest = fnv64(digest, (uint64_t)w.prob[i][1]);
            ring_born_witness_back(&w, (int64_t)i);
            if (w.prob[i][0] != 0 || w.prob[i][1] != 0) return 6;
        }
    }

    /* Full reversible round-trip check for every non-Hadamard law + Hadamard uncompute */
    exact_ring snap = w;
    for (unsigned i = 0; i < size; i++) {
        ring_rotate_t(&w, (int64_t)i);
        ring_gate_s(&w, (int64_t)i);
        ring_gate_z(&w, (int64_t)i);
    }
    ring_gate_x(&w, 0, 5);
    ring_gate_y(&w, 2, 7);
    ring_hadamard_pair(&w, 1, 3, 0);
    ring_hadamard_pair_back(&w, 1, 3, 0);
    ring_gate_y_back(&w, 2, 7);
    ring_gate_x_back(&w, 0, 5);
    for (int i = (int)size - 1; i >= 0; i--) {
        ring_gate_z_back(&w, (int64_t)i);
        ring_gate_s_back(&w, (int64_t)i);
        ring_rotate_t_back(&w, (int64_t)i);
    }
    if (memcmp(&w, &snap, sizeof(w)) != 0) return 7;

    /* Also rewind entire 15-gate Clifford+T circuit back to |000> */
    for (int s = (int)n_prog - 1; s >= 0; s--) {
        unsigned op = prog[s].op;
        unsigned inv = op == Q_T ? Q_TDG : op == Q_TDG ? Q_T : op == Q_S ? Q_SDG : op == Q_SDG ? Q_S : op;
        if (q_exact_gate(inv, prog[s].a, prog[s].b) != Q_OK) return 8;
        apply_glean_gate(&w, n, &k, inv, prog[s].a, prog[s].b);
    }
    if (k != 0u || w.amp[0][0] != 1) return 9;
    for (unsigned i = 0; i < size; i++) {
        for (unsigned p = 0; p < 4; p++) {
            int64_t want = (i == 0 && p == 0) ? 1 : 0;
            if (w.amp[i][p] != want || q_exact_coeff(i, p) != (int32_t)want) return 10;
        }
    }

    printf("%zu bytes, 15-gate Clifford+T exact parity and full rewind, %016" PRIx64 ", returned\n",
           sizeof(exact_ring), digest);
    return 0;
}
