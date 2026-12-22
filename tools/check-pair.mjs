// failure modes: a masked endpoint changes the wrong phase, a local gate
// changes the other side, correlated outputs mimic entanglement, a long
// address aliases another, a mesh drops local phases for even prefixes,
// a rejected write leaks state, a drive advances the wrong clock, a
// particle leaves its normal shell, or rewind drifts.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { engine } from '../bin/engine.mjs';

const {ex:q, imports, size}=engine();
const soft=process.argv.includes('--soft');
const initialize=soft?'soft_init':'pair_init';
const input=[], answers=[];
const radix=10n**15n, limit=radix*radix;
const digits=n=>[BigInt(n)/radix,BigInt(n)%radix];
function call(op,...args){
  const value=q['q_'+op](...args);
  input.push([op,...args].join(' '));
  answers.push(value);
  return value;
}
function ok(op,...args){ assert.equal(call(op,...args),0,op); }
function init(a,b,p=0,r=0){ ok(initialize,...digits(a),...digits(b),p,r); }
function gate(side,g,i){ ok('pair_gate',side,g,...digits(i)); }
function link(i,j){ ok('link',...digits(i),...digits(j)); }
function mesh(i,j){ ok('mesh',...digits(i),...digits(j)); }
const bit=(s,i,b)=>call('pair_bit',s,...digits(i),b);
const joint=(a,b)=>[0,1,2,3].map(o=>call('joint',...digits(a),...digits(b),o));
const state=()=>Buffer.from(new Uint8Array(q.memory.buffer,q.q_ptr(),q.q_bytes()));
let saved;
function save(){
  saved=state();
  input.push('save'); answers.push(0);
}
function restored(){
  assert.ok(saved.equals(state()),'state differs from checkpoint');
  input.push('restored'); answers.push(1);
}

// construct each expected jolt particle from the independent inputs.
// check every lane, including the normal exponent, padding and idle slots.
let frames=0;
function shell(n,m,positions,p,r,edge,ticks=[0,0,0]){
  if(!soft)return;
  const bytes=state(), clock=i=>BigInt.asUintN(28,BigInt(ticks[i]));
  function particle(i,trit,payload){
    const a=Number(payload&0x7ffffn);
    const b=Number((payload>>19n)&0x7ffffn);
    const c=Number(payload>>38n);
    const check=(a^b^(c<<1)^0x15a5a)&0x1ffff;
    const lanes=[a<<4,b<<4,c<<5,(trit<<21)|((i%12)<<17)|check];
    for(let k=0;k<4;k++)
      assert.equal(bytes.readUInt32LE(16*i+4*k),0x3f800000|lanes[k],'particle '+i+' lane '+k);
  }
  const left=positions[0].length, total=left+positions[1].length;
  const header=p+4*r+16*edge+32*total+4096*left;
  particle(0,2,BigInt(header)|(clock(2)<<28n));
  [...digits(n),...digits(m)].forEach((x,i)=>particle(1+i,2,x));
  particle(5,2,clock(0)|(clock(1)<<28n));
  let i=6;
  positions.forEach((sites,side)=>{
    for(const site of sites)for(const x of digits(site))particle(i++,side,x);
  });
  while(i<256)particle(i++,0,0n);
  assert.equal(i,256);
  frames++;
}

// dense amplitudes use integer pairs with a common denominator of two.
// a occupies the low bits of the tensor product. b occupies the high bits.
const roots=[[1,0],[0,1],[-1,0],[0,-1]];
function wave(n,m,p,r,u=0,v=0){
  const z=Array.from({length:1<<(n+m)},()=>[0,0]);
  for(let a=0;a<2;a++)for(let b=0;b<2;b++){
    const i=u^(a?(1<<n)-1:0), j=v^(b?(1<<m)-1:0);
    z[i+(j<<n)]=roots[(a*p+b*r)%4];
  }
  return z;
}
function local(z,g,i){
  const mask=1<<i;
  for(let j=0;j<z.length;j++)if(!(j&mask)){
    const [a,b]=z[j], [c,d]=z[j+mask];
    switch(g){
      case 0: z[j]=[c,d]; z[j+mask]=[a,b]; break;
      case 1: z[j]=[d,-c]; z[j+mask]=[-b,a]; break;
      case 2: z[j+mask]=[-c,-d]; break;
      case 3: z[j+mask]=[-d,c]; break;
      case 4: z[j+mask]=[d,-c]; break;
      case 'h': z[j]=[a+c,b+d]; z[j+mask]=[a-c,b-d]; break;
      default: throw Error('unknown dense gate');
    }
  }
}
function cz(z,i,j){
  for(let k=0;k<z.length;k++)if((k&(1<<i))&&(k&(1<<j)))z[k]=z[k].map(t=>-t);
}

// take the partial trace over b. in this family the two possible spectra
// are (1,0) and (1/2,1/2). inverse purity distinguishes the schmidt ranks.
function rank(z,n){
  const width=1<<n;
  let sum=0;
  for(let i=0;i<width;i++)for(let j=0;j<width;j++){
    let r=0,s=0;
    for(let k=0;k<z.length;k+=width){
      const [a,b]=z[i+k], [c,d]=z[j+k];
      r+=a*c+b*d; s+=b*c-a*d;
    }
    sum+=r*r+s*s;
  }
  assert.ok(sum===16 || sum===8);
  return 16/sum;
}
function odd(i){
  let parity=0;
  for(;i;i&=i-1)parity^=1;
  return parity;
}
function measure(z,n,m,ka,kb){
  const x=z.slice(), totals=[0,0,0,0];
  for(let i=0;i<n+m;i++){
    if(i<n?i<ka:i-n<kb)local(x,4,i);
    local(x,'h',i);
  }
  x.forEach(([r,s],i)=>{
    totals[2*odd(i&((1<<n)-1))+odd(i>>n)]+=r*r+s*s;
  });
  // remove the missing hadamard normalisation. each numerator is over four.
  return totals.map(t=>t/x.length);
}
const vectors=process.argv.includes('--lean')
  ? readFileSync('.build/pair.jsonl','utf8').trim().split('\n').map(x=>JSON.parse(x)) : null;
let row=0, states=0, settings=0;
function compare(z,n,m,lean=false){
  const result=[call('rank'),call('pair_phase',0),call('pair_phase',1)];
  assert.equal(result[0],rank(z,n));
  for(let a=0;a<=n;a++)for(let b=0;b<=m;b++){
    const actual=joint(a,b);
    assert.deepEqual(actual,measure(z,n,m,a,b));
    result.push(...actual);
    settings++;
  }
  if(lean && vectors)assert.deepEqual(result,vectors[row++]);
  states++;
}

assert.equal(imports,0);
assert.equal(q.memory.buffer.byteLength,65536);
assert.throws(()=>q.memory.grow(1),RangeError);
assert.equal(call('bytes'),4096);
ok('init',0n,3n,1);
save();
assert.equal(call('link',0n,0n,0n,0n),-1);
assert.equal(call('pair_gate',1,0,0n,0n),-1);
assert.equal(call('joint',0n,0n,0n,0n,0),-1);
assert.equal(call('drive',0,1),-1);
assert.equal(call('clock',0),-2147483648);
restored();

// all two-by-two masks, phases, endpoints and prefix pairs.
for(let p=0;p<4;p++)for(let r=0;r<4;r++)
for(let u=0;u<4;u++)for(let v=0;v<4;v++){
  init(2,2,p,r);
  for(let k=0;k<2;k++){
    if(u&(1<<k))gate(0,0,k);
    if(v&(1<<k))gate(1,0,k);
  }
  const src=wave(2,2,p,r,u,v);
  compare(src,2,2);
  save();
  for(let i=0;i<2;i++)for(let j=0;j<2;j++){
    const z=src.slice();
    cz(z,i,2+j); link(i,j);
    compare(z,2,2,true);
    link(i,j); restored();
  }
}
if(vectors)assert.equal(row,vectors.length);

// compare each rectangular prefix with its entire physical cz product.
// exercise empty, odd and even lengths on both product and coupled inputs.
let meshes=0;
for(const u of [0,3,5])for(const v of [0,7,10])for(const coupled of [false,true]){
  init(3,4,1,2);
  const src=wave(3,4,1,2,u,v);
  for(let i=0;i<3;i++)if(u&(1<<i))gate(0,0,i);
  for(let j=0;j<4;j++)if(v&(1<<j))gate(1,0,j);
  if(coupled){ link(2,3); cz(src,2,6); }
  save();
  for(let a=0;a<=3;a++)for(let b=0;b<=4;b++){
    const z=src.slice();
    for(let i=0;i<a;i++)for(let j=0;j<b;j++)cz(z,i,3+j);
    mesh(a,b); compare(z,3,4);
    mesh(a,b); restored(); meshes++;
  }
}

// evolve each side before and after coupling. a link at different sites
// can separate the registers with residual phases. reverse the whole path.
for(const [n,m] of [[1,1],[2,3],[3,2],[3,4]]){
  init(n,m,3,1); save();
  const z=wave(n,m,3,1);
  const steps=[['a',0,n-1],['b',3,0],['link',n-1,m-1]];
  for(let g=0;g<5;g++)steps.push(['b',g,g%m],['a',4-g,g%n]);
  if(n>1)steps.push(['ca',0,n-1]);
  if(m>1)steps.push(['cb',0,m-1]);
  steps.push(['link',0,0],['b',1,m-1]);
  function step([op,i,j],undo=false){
    if(op==='link'){ link(i,j); cz(z,i,n+j); }
    else {
      const s=Number(op.endsWith('b')), start=s*n;
      if(op.startsWith('c')){
        ok('pair_cz',s,...digits(i),...digits(j));
        cz(z,start+i,start+j);
      }else{
        const g=undo?[0,1,2,4,3][i]:i;
        gate(s,g,j); local(z,g,start+j);
      }
    }
    compare(z,n,m);
  }
  for(const op of steps)step(op);
  for(const op of steps.reverse())step(op,true);
  restored();
}

// the drive is exclusive to the particle layout. compare each signed
// advance with explicit local gates and a physical cz on the dense state.
let drives=0;
if(soft)for(const u of [0,1])for(const v of [0,4]){
  init(2,3,3,2);
  if(u)gate(0,0,0);
  if(v)gate(1,0,2);
  save();
  const z=wave(2,3,3,2,u,v), ticks=[0,0,0];
  const sites=[u?[0]:[],v?[2]:[]];
  const origin=u+(v<<2);
  function arg([x,y]){
    assert.equal(x*x+y*y,1);
    return x===1?0:y===1?1:x===-1?2:3;
  }
  function checkDrive(){
    const phase=mask=>(arg(z[origin^mask])-arg(z[origin])+4)%4;
    assert.deepEqual([0,1,2].map(i=>call('clock',i)),ticks);
    shell(2,3,sites,phase(3),phase(28),rank(z,2)-1,ticks);
    compare(z,2,3);
  }
  function drive(which,t){
    ok('drive',which,t); drives++;
    for(let i=0;i<3;i++)if(which===2 || which===i)
      ticks[i]=Number(BigInt.asIntN(28,BigInt(ticks[i]+t)));
    // s has order four, cz has order two. these diagonal gates commute.
    for(let k=0;k<Math.abs(t)%4;k++){
      if(which!==1)local(z,t<0?4:3,0);
      if(which!==0)local(z,t<0?3:4,4);
      if(which===2)cz(z,0,4);
    }
    checkDrive();
  }
  checkDrive();
  const path=[[0,3],[1,-2],[2,1],[0,-1],[1,2],[2,0],[2,-3],
              [2,2**27-1],[2,3],[0,-(2**31)],[1,2**31-1]];
  for(const [side,t] of path)drive(side,t);
  for(const [side,t] of path.reverse()){
    if(t===-(2**31)){ drive(side,2**31-1); drive(side,1); }
    else drive(side,-t);
  }
  restored();
}

// extreme and unequal sizes exercise digit carries and side isolation.
const last=limit-1n;
init(limit,radix+1n);
shell(limit,radix+1n,[[],[]],0,0,0);
save();
assert.equal(call('clock',soft?3:0),-2147483648);
assert.equal(call('drive',soft?3:0,1),-1);
restored();
for(const args of [
  ['gate',0,0n,0n],['even',0n,0n],['cz',0n,0n,0n,1n],
  [initialize,0n,0n,0n,1n,0,0],[initialize,radix,1n,0n,1n,0,0],
  [initialize,0n,1n,0n,1n,0,4],['pair_gate',2,0,0n,0n],
  ['pair_gate',0,5,0n,0n],['pair_gate',0,0,0n,radix],
  ['pair_cz',0,0n,1n,0n,1n],['pair_bit',1,0n,0n,2],
  ['link',radix,0n,0n,0n],['link',0n,0n,1n,1n],
  ['mesh',0n,0n,1n,2n],['mesh',radix,1n,0n,1n],
  ['joint',0n,0n,1n,2n,0],['joint',0n,0n,0n,0n,4]
]){
  assert.equal(call(...args),-1,args[0]); restored();
}
const edits=[[0,last],[1,radix],[0,radix-1n],[1,radix-1n],[0,radix]];
for(const [s,i] of edits)gate(s,0,i);
shell(limit,radix+1n,[[radix-1n,radix,last],[radix-1n,radix]],0,0,0);
assert.equal(call('used'),edits.length);
for(const [s,i] of edits){ assert.equal(bit(s,i,0),1); assert.equal(bit(s,i,1),0); }
assert.deepEqual(joint(limit,radix+1n),[0,0,2,2]);
for(const [s,i] of edits.reverse())gate(s,0,i);
restored();

init(limit,limit);
const cap=call('capacity');
assert.equal(cap,soft?125:320);
const start=state();
const positions=[[],[]];
for(let i=0;i<cap;i++)gate(i%2,0,last-BigInt(i>>1));
for(let i=cap-1;i>=0;i--)positions[i%2].push(last-BigInt(i>>1));
shell(limit,limit,positions,0,0,0);
assert.equal(call('used'),cap);
save();
for(const side of [0,1]){
  assert.equal(call('pair_gate',side,1,0n,0n),-2); restored();
}
link(last,last);
shell(limit,limit,positions,2,2,1);
assert.equal(call('rank'),2);
assert.deepEqual(joint(0,0),[1,1,1,1]);
link(last,last); restored();
for(let i=cap-1;i>=0;i--)gate(i%2,0,last-BigInt(i>>1));
assert.ok(start.equals(state()));
assert.equal(call('used'),0);
assert.equal(q.memory.buffer.byteLength,65536);

const stream=input.join('\n')+'\n';
for(const opt of ['o0','o3']){
  const res=spawnSync('./.build/'+opt,[],{input:stream,encoding:'utf8',maxBuffer:16000000});
  assert.equal(res.status,0,res.stderr);
  const values=res.stdout.trim().split('\n').map(Number);
  assert.equal(values.length,answers.length);
  values.forEach((v,i)=>assert.equal(v,answers[i],opt+' #'+i+' '+input[i]));
}
const receipt={status:'pass',mode:soft?'soft':'packed',dense_states:states,dense_settings:settings,meshes,lean_vectors:row,
  trace_steps_per_target:input.length,targets:['c11-o0','c11-o3','wasm32-simd128'],
  imports,module_bytes:size,state_bytes:q.q_bytes(),sites_per_side:String(limit),
  shared_flips:cap,drives,particle_frames:frames,rewind:'byte-exact'};
writeFileSync(soft?'.build/pair-report-soft.json':'.build/pair-report.json',JSON.stringify(receipt,null,2)+'\n');
console.log(JSON.stringify(receipt));
