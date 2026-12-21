#ifndef QUBIT_H
#define QUBIT_H
#include <stdint.h>

/* Two base-10^15 digits. Sizes are inclusive through (10^15, 0).
 * Site indices are zero based, strictly smaller than the configured size.
 * All operations refer to the current register in this module instance. */
enum q_gate_id { Q_X, Q_Y, Q_Z, Q_S, Q_SDG };
enum q_status { Q_OK = 0, Q_INVALID = -1, Q_FULL = -2 };
int q_init(uint64_t hi, uint64_t lo, unsigned phase);
int q_gate(unsigned gate, uint64_t bank, uint64_t offset);
int q_cz(uint64_t a, uint64_t b, uint64_t c, uint64_t d);
int q_bit(uint64_t bank, uint64_t offset, unsigned branch);
int q_same(uint64_t a, uint64_t b, uint64_t c, uint64_t d);
int q_even(uint64_t prefix_hi, uint64_t prefix_lo);
int q_phase(void);
int q_used(void);
int q_bytes(void);
const void *q_ptr(void);
#endif
