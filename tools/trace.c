/* Native runner for the cross-target operation stream. */
#include "../native/qubit.h"
#include <inttypes.h>
#include <stdio.h>
#include <string.h>
#define U "%" SCNu64
int main(void) {
    char op[16];
    uint64_t a,b,c,d;
    unsigned k,s;
    unsigned char checkpoint[4096]={0};
    int v;
    int32_t dt;
    while (scanf("%15s",op)==1) {
        if (!strcmp(op,"init") && scanf(U U "%u",&a,&b,&k)==3) v=q_init(a,b,k);
        else if (!strcmp(op,"gate") && scanf("%u" U U,&k,&a,&b)==3) v=q_gate(k,a,b);
        else if (!strcmp(op,"cz") && scanf(U U U U,&a,&b,&c,&d)==4) v=q_cz(a,b,c,d);
        else if (!strcmp(op,"even") && scanf(U U,&a,&b)==2) v=q_even(a,b);
        else if (!strcmp(op,"same") && scanf(U U U U,&a,&b,&c,&d)==4) v=q_same(a,b,c,d);
        else if (!strcmp(op,"bytes")) v=q_bytes();
        else if (!strcmp(op,"soft_init") && scanf(U U U U "%u%u",&a,&b,&c,&d,&k,&s)==6) v=q_soft_init(a,b,c,d,k,s);
        else if (!strcmp(op,"drive") && scanf("%u%" SCNd32,&s,&dt)==2) v=q_drive(s,dt);
        else if (!strcmp(op,"clock") && scanf("%u",&s)==1) v=q_clock(s);
        else if (!strcmp(op,"pair_init") && scanf(U U U U "%u%u",&a,&b,&c,&d,&k,&s)==6) v=q_pair_init(a,b,c,d,k,s);
        else if (!strcmp(op,"pair_gate") && scanf("%u%u" U U,&s,&k,&a,&b)==4) v=q_pair_gate(s,k,a,b);
        else if (!strcmp(op,"pair_bit") && scanf("%u" U U "%u",&s,&a,&b,&k)==4) v=q_pair_bit(s,a,b,k);
        else if (!strcmp(op,"pair_cz") && scanf("%u" U U U U,&s,&a,&b,&c,&d)==5) v=q_pair_cz(s,a,b,c,d);
        else if (!strcmp(op,"pair_phase") && scanf("%u",&s)==1) v=q_pair_phase(s);
        else if (!strcmp(op,"link") && scanf(U U U U,&a,&b,&c,&d)==4) v=q_link(a,b,c,d);
        else if (!strcmp(op,"mesh") && scanf(U U U U,&a,&b,&c,&d)==4) v=q_mesh(a,b,c,d);
        else if (!strcmp(op,"joint") && scanf(U U U U "%u",&a,&b,&c,&d,&k)==5) v=q_joint(a,b,c,d,k);
        else if (!strcmp(op,"rank")) v=q_rank();
        else if (!strcmp(op,"used")) v=q_used();
        else if (!strcmp(op,"capacity")) v=q_capacity();
        else if (!strcmp(op,"save")) { memcpy(checkpoint,q_ptr(),sizeof checkpoint); v=0; }
        else if (!strcmp(op,"restored")) v=!memcmp(checkpoint,q_ptr(),sizeof checkpoint);
        else return 2;
        printf("%d\n",v);
    }
    return ferror(stdin)||ferror(stdout);
}
