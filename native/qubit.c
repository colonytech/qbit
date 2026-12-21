/* Exact complementary-branch states. Every amplitude has a common
 * 1/sqrt(2) magnitude. The relative phase is in {1,i,-1,-i}.
 * The branch order is a gauge choice. No floating point or heap. */
#include "qubit.h"

#define RADIX UINT64_C(1000000000000000)
#define ONE UINT32_C(0x3f800000)
#define SLOTS 254u
typedef struct { uint64_t bank, offset; } site;
typedef struct { uint32_t phase, count, bank_xor, offset_xor; } pass_h;
typedef struct { site size; pass_h header; site flips[SLOTS]; } cavity;
static cavity state;
_Static_assert(sizeof(pass_h)==16, "four normal-shell lanes");
_Static_assert(sizeof(cavity)==4096, "one page of model state");
_Static_assert(RADIX % 4u == 0, "quarter turns depend only on the low digit");

static int before(site a, site b) {
    return a.bank < b.bank || (a.bank == b.bank && a.offset < b.offset);
}
static int equal(site a, site b) {
    return a.bank == b.bank && a.offset == b.offset;
}
static int valid(site s) {
    return s.offset < RADIX && before(s, state.size);
}
static int ready(void) { return state.header.count >= ONE; }
int q_phase(void) { return ready() ? (int)(state.header.phase ^ ONE) : Q_INVALID; }
int q_used(void) { return ready() ? (int)(state.header.count ^ ONE) : Q_INVALID; }
int q_bytes(void) { return (int)sizeof(state); }
const void *q_ptr(void) { return &state; }

int q_init(uint64_t hi, uint64_t lo, unsigned phase) {
    if (hi > RADIX || lo >= RADIX || (hi == RADIX && lo) ||
        (!hi && !lo) || phase > 3u) return Q_INVALID;
    state.size = (site){hi,lo};
    state.header = (pass_h){ONE | phase, ONE, ONE, ONE};
    for (unsigned i=0; i<SLOTS; ++i) state.flips[i] = (site){0,0};
    return Q_OK;
}

/* Keeping a canonical sorted set makes an inverse stream restore the
 * exact byte layout regardless of the order in which flips appeared. */
static unsigned rank_before(site s) {
    unsigned lo=0, hi=(unsigned)q_used();
    while (lo<hi) {
        unsigned mid=lo+(hi-lo)/2u;
        if (before(state.flips[mid],s)) lo=mid+1u;
        else hi=mid;
    }
    return lo;
}
static unsigned has(site s, unsigned i) {
    return i < (unsigned)q_used() && equal(state.flips[i],s);
}
static uint32_t fold(uint64_t x) {
    return (uint32_t)((x ^ (x>>23) ^ (x>>46)) & UINT64_C(0x7fffff));
}
static void turn(unsigned t) {
    unsigned p=(unsigned)q_phase();
    state.header.phase ^= p ^ ((p+t)&3u);
}

int q_gate(unsigned gate, uint64_t bank, uint64_t offset) {
    const site s={bank,offset};
    if (!valid(s) || gate>Q_SDG) return Q_INVALID;
    const unsigned i=rank_before(s), b=has(s,i), n=(unsigned)q_used();
    if (gate==Q_X || gate==Q_Y) {
        if (b) {
            for (unsigned j=i+1u; j<n; ++j) state.flips[j-1u]=state.flips[j];
            state.flips[n-1u]=(site){0,0};
            state.header.count ^= n ^ (n-1u);
        } else {
            if (n==SLOTS) return Q_FULL;
            for (unsigned j=n; j>i; --j) state.flips[j]=state.flips[j-1u];
            state.flips[i]=s;
            state.header.count ^= n ^ (n+1u);
        }
        state.header.bank_xor ^= fold(s.bank);
        state.header.offset_xor ^= fold(s.offset);
    }
    if (gate==Q_Y || gate==Q_Z) turn(2u);
    if (gate==Q_S) turn(b ? 3u : 1u);
    if (gate==Q_SDG) turn(b ? 1u : 3u);
    return Q_OK;
}

int q_bit(uint64_t bank, uint64_t offset, unsigned branch) {
    const site s={bank,offset};
    if (!valid(s) || branch>1u) return Q_INVALID;
    return (int)(has(s,rank_before(s)) ^ branch);
}
int q_same(uint64_t a, uint64_t b, uint64_t c, uint64_t d) {
    int x=q_bit(a,b,0), y=q_bit(c,d,0);
    return x<0 || y<0 ? Q_INVALID : x==y;
}
int q_cz(uint64_t a, uint64_t b, uint64_t c, uint64_t d) {
    int same=q_same(a,b,c,d);
    if (same<0 || (a==c && b==d)) return Q_INVALID;
    if (same) turn(2u);
    return Q_OK;
}

/* Born numerator with denominator two. The first k sites use Y, the
 * rest X. Each unflipped Y contributes -i, each flipped Y contributes i.
 * Only the parity of the number of flipped sites in the prefix matters. */
int q_even(uint64_t hi, uint64_t lo) {
    const site k={hi,lo};
    if (!ready() || lo>=RADIX || before(state.size,k)) return Q_INVALID;
    unsigned p=((unsigned)q_phase() + 2u*rank_before(k) + 4u - (unsigned)(lo&3u))&3u;
    return p==0 ? 2 : (p==2 ? 0 : 1);
}
