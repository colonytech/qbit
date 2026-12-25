#include <inttypes.h>
#include <stdio.h>
#include <string.h>

/* the core held to the law. ghz_cavity.inc is what glean prints for laws/ghz_cavity.glean (make laws): each law out and its
   way back. gates, coupling, clocks and one carrier cell go through the laws and through the core, and the two agree. */
#include "ghz_cavity.inc"
#include "../native/qbit.c"

static uint64_t fnv64(uint64_t h, uint64_t v) {
    for (int i = 0; i < 8; i++) {
        h ^= (v >> (i * 8)) & 0xFFu;
        h *= 1099511628211ULL;
    }
    return h;
}

int main(void) {
    ghz_cavity w;
    memset(&w, 0, sizeof(w));
    vacuum(&w);
    const ghz_cavity init_snap = w;

    uint64_t digest = 1469598103934665603ULL;

    /* 1. Single & paired GHZ local phases + fold XOR + bilinear coupling parity vs native qbit.c */
    if (q_pair_init(0, 1000000000ULL, 0, 2000000000ULL, 0, 0) != Q_OK) return 1;
    static const struct { unsigned side, gate; uint64_t bank, off; } ops[] = {
        {0, Q_X, 0, 17}, {0, Q_S, 0, 17}, {0, Q_Y, 0, 42}, {1, Q_X, 0, 99},
        {1, Q_SDG, 0, 99}, {1, Q_Z, 0, 3}, {0, Q_S, 0, 17}, {1, Q_Y, 0, 12345},
    };
    const size_t n_ops = sizeof(ops) / sizeof(ops[0]);
    unsigned flipped_hist[8];
    for (size_t i = 0; i < n_ops; i++) {
        int b = q_pair_bit(ops[i].side, ops[i].bank, ops[i].off, 0);
        if (b < 0) return 2;
        flipped_hist[i] = (unsigned)b;
        if (q_pair_gate(ops[i].side, ops[i].gate, ops[i].bank, ops[i].off) != Q_OK) return 3;
        ghz_local_phase(&w, (int64_t)ops[i].side, (int64_t)ops[i].gate, (int64_t)b);
        if (ops[i].gate == Q_X || ops[i].gate == Q_Y) {
            uint64_t keyed_bank = ops[i].bank | (SIDE * ops[i].side);
            ghz_toggle_fold(&w, (int64_t)keyed_bank, (int64_t)ops[i].off);
        }
        if ((int)w.phase[0] != q_pair_phase(0) || (int)w.phase[1] != q_pair_phase(1)) {
            fprintf(stderr, "phase mismatch at op %zu\n", i);
            return 4;
        }
        if ((w.bank_xor[0] ^ ONE) != state.header.bank_xor ||
            (w.offset_xor[0] ^ ONE) != state.header.offset_xor) {
            fprintf(stderr, "fold xor mismatch at op %zu\n", i);
            return 5;
        }
        digest = fnv64(digest, ((uint64_t)w.phase[0] << 8) | (uint64_t)w.phase[1]);
    }

    /* Cross-register link parity */
    int la = q_pair_bit(0, 0, 17, 0);
    int lb = q_pair_bit(1, 0, 99, 0);
    if (la < 0 || lb < 0 || q_link(0, 17, 0, 99) != Q_OK) return 6;
    ghz_couple(&w, (int64_t)la, (int64_t)lb, 1, 1);
    if ((int)w.phase[0] != q_pair_phase(0) || (int)w.phase[1] != q_pair_phase(1) ||
        (int)(1u + (w.edge[0] & 1u)) != q_rank()) {
        fprintf(stderr, "couple mismatch\n");
        return 7;
    }
    digest = fnv64(digest, ((uint64_t)w.edge[0] << 16) | ((uint64_t)w.phase[0] << 8) | w.phase[1]);

    /* 2. Softspace nested clocks + Pass H carrier parity vs q_soft_init / q_drive */
    if (q_soft_init(0, 1000, 0, 2000, 1, 2) != Q_OK) return 8;
    static const struct { unsigned which; int32_t dt; } drives[] = {
        {0, 13}, {1, -7}, {2, 100001}, {2, -50000}, {0, 1234567},
    };
    for (size_t i = 0; i < sizeof(drives) / sizeof(drives[0]); i++) {
        if (q_drive(drives[i].which, drives[i].dt) != Q_OK) return 9;
        ghz_drive_clocks(&w, (int64_t)drives[i].which, (int64_t)drives[i].dt);
        for (unsigned k = 0; k < 3; k++) {
            int32_t got = w.clock[k] >= 134217728 ? (int32_t)w.clock[k] - 268435456 : (int32_t)w.clock[k];
            if (got != q_clock(k)) {
                fprintf(stderr, "clock[%u] mismatch at %zu: %d vs %d\n", k, i, got, q_clock(k));
                return 10;
            }
            digest = fnv64(digest, (uint64_t)(uint32_t)got);
        }
    }

    /* Pass H cell parity vs native encode(slot, val, trit) */
    const uint64_t test_val = UINT64_C(0x00abcdef12345678) & ((UINT64_C(1) << 56) - 1);
    encode(7u, test_val, 2u);
    ghz_pass_h_cell(&w, 7, (int64_t)test_val, 2);
    if (w.cell[0] != slab.cells[7].x || w.cell[1] != slab.cells[7].y ||
        w.cell[2] != slab.cells[7].z || w.cell[3] != slab.cells[7].w) {
        fprintf(stderr, "pass_h cell mismatch\n");
        return 11;
    }
    digest = fnv64(digest, ((uint64_t)w.cell[0] << 32) | w.cell[3]);

    /* Reverse every law in exact opposite order and confirm byte-exact return */
    ghz_pass_h_cell_back(&w, 7, (int64_t)test_val, 2);
    for (int i = (int)(sizeof(drives) / sizeof(drives[0])) - 1; i >= 0; i--) {
        ghz_drive_clocks_back(&w, (int64_t)drives[i].which, (int64_t)drives[i].dt);
    }
    ghz_couple_back(&w, (int64_t)la, (int64_t)lb, 1, 1);
    for (int i = (int)n_ops - 1; i >= 0; i--) {
        if (ops[i].gate == Q_X || ops[i].gate == Q_Y) {
            uint64_t keyed_bank = ops[i].bank | (SIDE * ops[i].side);
            ghz_toggle_fold_back(&w, (int64_t)keyed_bank, (int64_t)ops[i].off);
        }
        ghz_local_phase_back(&w, (int64_t)ops[i].side, (int64_t)ops[i].gate, (int64_t)flipped_hist[i]);
    }
    if (memcmp(&w, &init_snap, sizeof(w)) != 0) {
        fprintf(stderr, "ghz_cavity did not return to initial bytes\n");
        return 12;
    }

    printf("%zu bytes, ghz phase/couple/clock/pass_h parity, %016" PRIx64 ", returned\n",
           sizeof(ghz_cavity), digest);
    return 0;
}
