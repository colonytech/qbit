// failure modes: address truncation, loss of a masked endpoint or adjacent
// packed key, extra state on repeated gate applications, incorrect reduction
// of even rectangles, incomplete rewind, or reporting a gate product as work.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { engine } from '../bin/engine.mjs';

const soft=process.argv.includes('--soft');
const {ex:q,size,imports}=engine();
const radix=10n**15n, n=radix**2n, last=n-1n;
const digits=i=>[i/radix,i%radix];
const state=new Uint8Array(q.memory.buffer,q.q_ptr(),q.q_bytes());
const ok=v=>assert.equal(v,0);
const mesh=(a,b)=>ok(q.q_mesh(...digits(a),...digits(b)));
const gate=(side,g,i)=>ok(q.q_pair_gate(side,g,...digits(i)));
const joint=(a,b)=>[0,1,2,3].map(k=>q.q_joint(...digits(a),...digits(b),k));
const bytes=state.length;
assert.equal(bytes,4096);
const init=soft ? q.q_soft_init : q.q_pair_init;
ok(init(radix,0n,radix,0n,0,0));
const clean=state.slice();
mesh(n,n);
assert.deepEqual(state,clean);
mesh(last,last);
assert.equal(q.q_rank(),2);
assert.deepEqual(joint(1n,1n),[2,0,0,2]);
mesh(last,last);
assert.deepEqual(state,clean);

// the two masks share one array. use both digits, mixed sides, unsorted
// insertion, removal and re-insertion across every bit alignment.
const cap=q.q_capacity();
assert.equal(cap,soft ? 125 : 320);
const site=i=>(BigInt(i+1)*618033988749894848204586834365n)%n;
function audit(){
  for(let i=0;i<cap;i++){
    const x=digits(site(i));
    assert.equal(q.q_pair_bit(i%2,...x,0),1);
    assert.equal(q.q_pair_bit(1-i%2,...x,0),0);
  }
}
for(let i=0;i<cap;i++)gate(i%2,0,site(i));
audit();
const full=state.slice();
assert.equal(q.q_pair_gate(0,1,0n,0n),-2);
assert.deepEqual(state,full);
for(let i=0;i<cap;i+=3)gate(i%2,0,site(i));
for(let i=0;i<cap;i+=3)gate(i%2,0,site(i));
assert.deepEqual(state,full);

// the host regenerates each command from its ordinal. no gate list or
// per-step history. the checkpoint is a test fixture outside the register.
const rounds=250001;
function step(i,undo){
  const a=site((17*i+5)%cap), b=site((19*i+8)%cap);
  function left(){if(soft)ok(q.q_drive(0,undo?-1:1));else gate(0,undo?4:3,a);}
  function right(){if(soft)ok(q.q_drive(1,undo?3:-3));else gate(1,undo?3:4,b);}
  function link(){ok(q.q_link(...digits(a),...digits(b)));}
  function grid(){mesh(n-BigInt(i%29),n-BigInt(i%23));}
  if(undo){grid();link();right();left();}
  else {left();right();link();grid();}
}
for(let i=0;i<rounds;i++)step(i,false);
assert.equal(q.q_used(),cap);
assert.equal(joint(last,n).reduce((a,b)=>a+b),4);
assert.notDeepEqual(state,full);
const finalRank=q.q_rank();
if(soft)assert.deepEqual([0,1,2].map(i=>q.q_clock(i)),[rounds,-3*rounds,0]);
for(let i=rounds-1;i>=0;i--)step(i,true);
assert.deepEqual(state,full);
audit();
for(let i=cap-1;i>=0;i--)gate(i%2,0,site(i));
assert.deepEqual(state,clean);
assert.equal(q.memory.buffer.byteLength,65536);

// even the optimal encoding of all weight-k masks must distinguish
// choose(2n,k) states. compute the first impossible weight with integers.
let count=1n, k=0n;
while(count<=(1n<<BigInt(8*bytes))){
  k++;
  count=count*(2n*n-k+1n)/k;
}
assert.equal(k,350n);
const result={status:'pass',mode:soft?'soft':'packed',sites_per_side:String(n),full_mesh_cz_factors:String(n*n),
  full_mesh_rank:1,odd_mesh_cz_factors:String(last*last),odd_mesh_rank:2,
  state_bytes:bytes,linear_memory:q.memory.buffer.byteLength,imports,module_bytes:size,
  shared_flips:cap,first_rejected:cap+1,first_weight_beyond_budget:Number(k),
  bits_needed_at_that_weight:count.toString(2).length,forward_calls:4*rounds,
  final_rank:finalRank,inverse_calls:4*rounds,rewind:'byte-exact'};
writeFileSync(soft?'.build/limits-soft.json':'.build/limits.json',JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify(result));
