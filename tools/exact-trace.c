/* read one instruction per line. emit every coefficient and both probability
 * terms for each accepted state. the saved image belongs to the test runner. */
#include "../native/qbit.h"
#include <inttypes.h>
#include <stdio.h>
#include <string.h>

int main(void) {
    unsigned char saved[4096];
    unsigned a,b,c;
    char op;
    int rc;
    if (q_bytes() != (int)sizeof saved) return 2;
    while (scanf(" %c%u%u%u", &op,&a,&b,&c)==4) {
        switch (op) {
        case 'i': rc=q_exact_init(a,b); break;
        case 'g': rc=q_exact_gate(a,b,c); break;
        case 's': memcpy(saved,q_ptr(),sizeof saved); rc=0; break;
        case 'r': rc=!memcmp(saved,q_ptr(),sizeof saved); break;
        case 'a': rc=q_init(0,2,0); break;
        case 'b': rc=q_soft_init(0,2,0,2,0,0); break;
        case 'x': rc=q_gate(Q_X,0,0); break;
        case 'd': rc=q_drive(2,1); break;
        case 'p': printf("%" PRId64 "\n",q_exact_prob(a,b)); continue;
        case 'c': rc=q_exact_coeff(a,b); break;
        default: return 2;
        }
        printf("%d",rc);
        if ((op=='i'||op=='g') && rc==0) {
            int n=q_exact_n();
            if (n<1||n>7) return 2;
            printf(" %d %d",n,q_exact_k());
            for (unsigned j=0;j<(1u<<n);++j) {
                for (unsigned k=0;k<4;++k) printf(" %" PRId32,q_exact_coeff(j,k));
                for (unsigned k=0;k<2;++k) printf(" %" PRId64,q_exact_prob(j,k));
            }
        }
        putchar('\n');
    }
    return ferror(stdin)||ferror(stdout);
}
