// an independent dense oracle for one through five sites.
// pairs of integers hold the real and imaginary numerators. each occupied
// basis vector has the same common factor 1/sqrt(2).
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { engine } from '../bin/engine.mjs';

const { ex:q, size, imports } = engine();
assert.equal(imports, 0);
const input = [], answers = [];
const radix = 10n ** 15n;
function call(op, ...xs) {
  const args = xs.flatMap(x => typeof x === 'bigint' ? [x / radix, x % radix] : [x]);
  const result = q['q_' + op](...args);
  input.push([op,...args].join(' '));
  answers.push(result);
  return result;
}
const gates = ['x','y','z','s','sdg'];
const inverse = [0,1,2,4,3];
const bit = j => 1 << j;
const snapshot = () => Buffer.from(new Uint8Array(q.memory.buffer,q.q_ptr(),q.q_bytes()));
const gate = (k,j) => call('gate', k, BigInt(j));
const turns = [[1,0],[0,1],[-1,0],[0,-1]];
function wave(n, u, phase) {
  const a = Array.from({length:bit(n)},()=>[0,0]);
  a[u]=[1,0]; a[a.length-1-u]=turns[phase];
  return a;
}
// Explicit matrix action on the two amplitudes in each basis pair.
function apply(a,op,j) {
  const b=bit(j);
  for (let i=0;i<a.length;i++) if (!(i&b)) {
    const [r,s]=a[i], [v,w]=a[i+b];
    switch(op) {
      case 'x': a[i]=[v,w]; a[i+b]=[r,s]; break;
      case 'y': a[i]=[w,-v]; a[i+b]=[-s,r]; break;
      case 'z': a[i+b]=[-v,-w]; break;
      case 's': a[i+b]=[-w,v]; break;
      case 'sdg': a[i+b]=[w,-v]; break;
      case 'h': a[i]=[r+v,s+w]; a[i+b]=[r-v,s-w]; break;
    }
  }
}
function parity(a,n,k) {
  const v=a.slice();
  for(let i=0;i<n;i++) {
    if(i<k) apply(v,'sdg',i);
    apply(v,'h',i);
  }
  let even=0;
  v.forEach(([r,s],i)=>{if(i.toString(2).split('1').length%2===1)even+=r*r+s*s;});
  return even/bit(n); // numerator over 2, including the initial pair
}
const vectors = process.argv.includes('--lean')
  ? readFileSync('.build/lean.jsonl','utf8').trim().split('\n').map(x=>JSON.parse(x)) : null;
let row=0;
function compare(a,n) {
  const observed=[];
  for(let k=0;k<=n;k++){
    const value=call('even',BigInt(k));
    assert.equal(value,parity(a,n,k));
    observed.push(value);
  }
  for(let j=0;j<n;j++) {
    let same=0;
    a.forEach(([r,s],i)=>{if((i&1)===((i>>j)&1))same+=r*r+s*s;});
    const value=call('same',0n,BigInt(j));
    assert.equal(value,same/2);
    observed.push(value);
  }
  if(vectors)assert.deepEqual(observed,vectors[row++]);
}
let local=0,controlled=0;
for(let n=1;n<=5;n++) for(let p=0;p<4;p++) for(let u=0;u<bit(n);u++) {
  assert.equal(call('init',BigInt(n),p),0);
  for(let j=0;j<n;j++)if(u&bit(j))assert.equal(gate(0,j),0);
  const initial=snapshot();
  for(let j=0;j<n;j++){
    for(let k=0;k<gates.length;k++){
      const a=wave(n,u,p); apply(a,gates[k],j);
      assert.equal(gate(k,j),0); compare(a,n);
      assert.equal(gate(inverse[k],j),0); assert.ok(initial.equals(snapshot()));
      local++;
    }
    for(let l=j+1;l<n;l++){
      const a=wave(n,u,p);
      for(let i=0;i<a.length;i++)if((i&bit(j))&&(i&bit(l)))a[i]=a[i].map(x=>-x);
      assert.equal(call('cz',BigInt(j),BigInt(l)),0); compare(a,n);
      assert.equal(call('cz',BigInt(j),BigInt(l)),0); assert.ok(initial.equals(snapshot()));
      controlled++;
    }
  }
}
if(vectors)assert.equal(row,vectors.length);
const full=radix*radix;
for(const n of [1n,3n,1000n,radix,radix+1n,full]) {
  assert.equal(call('init',n,0),0);
  const initial=snapshot();
  assert.equal(call('bytes'),4096);
  assert.equal(call('even',0n),2);
  assert.equal(gate(2,n-1n),0); assert.equal(call('even',0n),0);
  assert.equal(gate(2,n-1n),0);
  assert.equal(gate(0,n),-1);assert.equal(call('even',n+1n),-1);
  assert.ok(initial.equals(snapshot()));
}
assert.equal(call('init',full,0),0);
const initial=snapshot();
for(const a of [radix-1n,radix,full-1n])assert.equal(gate(0,a),0);
assert.equal(call('same',radix-1n,radix),1);
assert.equal(call('same',radix,radix+1n),0);
for(const a of [radix,full-1n,radix-1n])assert.equal(gate(0,a),0);
for(let j=0;j<254;j++)assert.equal(gate(0,j),0);
const saturated=snapshot();
assert.equal(gate(1,254),-2); assert.ok(saturated.equals(snapshot()));
for(let j=0;j<254;j++)assert.equal(gate(0,j),0);
assert.ok(initial.equals(snapshot()));
assert.equal(q.q_gate(0,0n,radix),-1);
assert.equal(q.q_cz(0n,3n,0n,3n),-1);
assert.ok(initial.equals(snapshot()));
const stream=input.join('\n')+'\n';
for(const opt of ['o0','o3']){
  const r=spawnSync('./.build/'+opt,[],{input:stream,encoding:'utf8',maxBuffer:16000000});
  assert.equal(r.status,0,r.stderr);
  const values=r.stdout.trim().split('\n').map(Number);
  assert.equal(values.length,answers.length);
  values.forEach((x,i)=>assert.equal(x,answers[i],opt+' #'+i+' '+input[i]));
}
const receipt={status:'pass',local,controlled,lean_vectors:row,abi_calls_per_target:input.length,targets:['c11-o0','c11-o3','wasm32-simd128'],imports,module_bytes:size,state_bytes:q.q_bytes(),largest_sites:String(full),rewind:'byte-exact'};
writeFileSync('.build/report.json',JSON.stringify(receipt,null,2)+'\n');
console.log(JSON.stringify(receipt));
