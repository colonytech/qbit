/* Native runner for the cross-target operation stream. */
#include "../native/qubit.h"
#include <inttypes.h>
#include <stdio.h>
#include <string.h>
#define U "%" SCNu64
int main(void) {
    char op[16];
    uint64_t a,b,c,d;
    unsigned k;
    int v;
    while (scanf("%15s",op)==1) {
        if (!strcmp(op,"init") && scanf(U U "%u",&a,&b,&k)==3) v=q_init(a,b,k);
        else if (!strcmp(op,"gate") && scanf("%u" U U,&k,&a,&b)==3) v=q_gate(k,a,b);
        else if (!strcmp(op,"cz") && scanf(U U U U,&a,&b,&c,&d)==4) v=q_cz(a,b,c,d);
        else if (!strcmp(op,"even") && scanf(U U,&a,&b)==2) v=q_even(a,b);
        else if (!strcmp(op,"same") && scanf(U U U U,&a,&b,&c,&d)==4) v=q_same(a,b,c,d);
        else if (!strcmp(op,"bytes")) v=q_bytes();
        else return 2;
        printf("%d\n",v);
    }
    return ferror(stdin)||ferror(stdout);
}
