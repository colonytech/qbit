// failures under test include phase sign, site order, control direction,
// denominator drift, overflow, cross-mode writes and noncanonical reversal.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { engine } from '../bin/engine.mjs';

// independent dense complex oracle. a row is (a+b√2)+i(c+d√2) over 2^m.
// all four numerators grow freely. this oracle never reduces the denominator.
const zero=[0n,0n,0n,0n], one=[1n,0n,0n,0n];
const plus=(x,y)=>x.map((v,j)=>v+y[j]);
const neg=x=>x.map(v=>-v);
const timesI=([a,b,c,d])=>[-c,-d,a,b];
const root=([a,b,c,d])=>[2n*b,a,2n*d,c];
const inverse=[0,1,2,4,3,5,7,6,8,9,10];
let wave,m;
function apply([op,u,v=0]) {
  const s=1<<u,t=1<<v;
  if(op>=5 && op<=7)m++;
  wave=wave.map((x,j)=>{
    const y=wave[j^s], high=j&s;
    switch(op) {
      case 0: return y;
      case 1: return timesI(high?y:neg(y));
      case 2: return high?neg(x):x;
      case 3: return high?timesI(x):x;
      case 4: return high?neg(timesI(x)):x;
      case 5: return root(plus(y,high?neg(x):x));
      case 6: return high?root(plus(x,timesI(x))):plus(x,x);
      case 7: return high?root(plus(x,neg(timesI(x)))):plus(x,x);
      case 8: return high?wave[j^t]:x;
      case 9: return high&&(j&t)?neg(x):x;
      case 10: return !!high===!!(j&t)?x:wave[j^s^t];
      default: throw Error('unknown gate');
    }
  });
}

const {ex:q,imports,size}=engine();
assert.equal(imports,0);
assert.equal(q.q_bytes(),4096);
const input=[],output=[];
let vectors=0,transitions=0,amplitudes=0,rewinds=0,peak=0;
const lean=process.argv.includes('--lean')
  ? readFileSync('.build/exact.jsonl','utf8').trim().split('\n').map(s=>JSON.parse(s)) : null;
const image=()=>Buffer.from(new Uint8Array(q.memory.buffer,q.q_ptr(),q.q_bytes()));
function log(op,args,line){
  input.push([op,...args,0,0,0].slice(0,4).join(' '));
  output.push(String(line));
}
function inspect(op,args) {
  const n=q.q_exact_n(), k=q.q_exact_k();
  assert.equal(1<<n,wave.length);
  assert.ok(k>=0 && k<=50);
  peak=Math.max(peak,k);
  const line=[0,n,k],coeffs=[k];
  let sum=0n,irr=0n,primitive=false;
  const denom=1n<<BigInt(k),scale=1n<<BigInt(m);
  for(let j=0;j<wave.length;j++) {
    const digits=[0,1,2,3].map(i=>q.q_exact_coeff(j,i));
    const [a,b,c,d]=digits.map(BigInt);
    const [p,r]=[0,1].map(i=>q.q_exact_prob(j,i));
    line.push(...digits,p,r);
    coeffs.push(...digits);
    primitive ||= (a-c)%2n!==0n || (b-d)%2n!==0n;
    // convert omega to (1+i)√2/2, retaining global phase.
    const z=[2n*a,b-d,2n*c,b+d];
    const actual=k%2?root(z):z;
    const divisor=1n<<BigInt(1+Math.ceil(k/2));
    const [A,B,C,D]=wave[j];
    for(let i=0;i<4;i++)assert.equal(actual[i]*scale,wave[j][i]*divisor);
    assert.equal(p*scale*scale,(A*A+2n*B*B+C*C+2n*D*D)*denom);
    assert.equal(r*scale*scale,2n*(A*B+C*D)*denom);
    sum+=p; irr+=r; amplitudes++;
  }
  assert.equal(sum,denom);
  assert.equal(irr,0n);
  assert.ok(k===0 || primitive);
  log(op,args,line.join(' '));
  return coeffs;
}

function start(n,basis){
  assert.equal(q.q_exact_init(n,basis),0);
  wave=Array.from({length:1<<n},(_,j)=>j===basis?one:zero);
  m=0;
  inspect('i',[n,basis]);
}
function step([op,u,v=0]){
  const args=[op,u,v];
  assert.equal(q.q_exact_gate(...args),0);
  apply(args);
  transitions++;
  return inspect('g',args);
}
let saved;
function checkpoint(){ saved=image(); log('s',[],0); }
function restore(){ assert.deepEqual(image(),saved); log('r',[],1); }
function undo(path){
  for(const [op,u,v] of path.slice().reverse())step([inverse[op],u,v]);
  restore();
  rewinds++;
}

const sequence=[[5,0],[6,0],[5,0],[8,0,1],[5,2],[7,2],[8,2,0],[5,1],[6,1],[8,1,2],[5,0],[5,0]];
for(let basis=0;basis<8;basis++){
  start(3,basis);
  checkpoint();
  sequence.forEach((gate,i)=>{
    const row=[basis,i+1,...step(gate)];
    if(lean)assert.deepEqual(row,lean[vectors++]);
  });
  undo(sequence);
}
if(lean)assert.equal(vectors,lean.length);

// fill every basis position, then cross the extremes of each register.
for(let n=1;n<=7;n++){
  const path=[];
  for(let j=0;j<n;j++)path.push([5,j],[6,j]);
  for(let j=0;j<n;j++){
    for(const op of [0,1,2,3,4,5,6,7])path.push([op,j]);
    if(n>1)for(const op of [8,9,10])path.push([op,j,(j+n-1)%n]);
  }
  for(const basis of [0,(1<<n)-1]){
    start(n,basis);
    checkpoint();
    path.forEach(step);
    undo(path);
  }
}

// each rejected call must leave the entire original state available.
function expect(op,args,want){
  const call={i:q.q_exact_init,g:q.q_exact_gate,c:q.q_exact_coeff,p:q.q_exact_prob,
    a:()=>q.q_init(0n,2n,0),b:()=>q.q_soft_init(0n,2n,0n,2n,0,0),
    x:()=>q.q_gate(0,0n,0n),d:()=>q.q_drive(2,1)}[op];
  const actual=call(...args);
  assert.equal(actual,want,op+' '+args);
  log(op,args,actual);
}
for(const mode of ['a','b']){
  expect(mode,[],0);
  checkpoint();
  expect('g',[5,0,0],-1);
  restore();
}
start(2,0);
checkpoint();
for(const init of [[0,0],[8,0],[2,4]])expect('i',init,-1);
for(const g of [[11,0,0],[5,2,0],[5,0,1],[8,0,0],[8,0,2]])expect('g',g,-1);
for(const [i,j] of [[4,0],[0,4]])expect('c',[i,j],-(2**31));
for(const [i,j] of [[4,0],[0,2]])expect('p',[i,j],-(1n<<63n));
expect('x',[],-1);
expect('d',[],-1);
restore();

// force k across its ceiling. the rejected gate must preserve every byte.
// the inverse must be able to reduce k even at the ceiling.
start(1,0);
const path=[],initial=image();
// (h t)^99 reaches k=50. the next h requires k=51.
for(let i=0;i<99;i++)for(const op of [5,6]){
  const g=[op,0];
  step(g);
  path.push(g);
}
assert.equal(q.q_exact_k(),50);
checkpoint();
expect('g',[5,0,0],-2);
restore();
start(1,0);
assert.deepEqual(image(),initial);
checkpoint();
path.forEach(step);
undo(path);
assert.equal(q.memory.buffer.byteLength,65536);

for(const opt of ['o0','o3']){
  const run=spawnSync('./.build/exact-'+opt,[],{
    input:input.join('\n')+'\n',encoding:'utf8',maxBuffer:16000000});
  assert.equal(run.status,0,run.stderr);
  const lines=run.stdout.trim().split('\n');
  assert.equal(lines.length,output.length);
  lines.forEach((line,i)=>assert.equal(line,output[i],opt+' #'+i+' '+input[i]));
}
const report={status:'pass',widths:[1,2,3,4,5,6,7],transitions,amplitudes,
  peak_k:peak,lean_vectors:vectors,rewinds,targets:['c11-o0','c11-o3','wasm32-simd128'],
  imports,module_bytes:size,state_bytes:q.q_bytes(),rewind:'byte-exact'};
writeFileSync('.build/exact-report.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report));
