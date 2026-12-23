// failure modes: a layer that differs from its gates by one byte, a layer that does not undo itself, a refused layer that
// moved a byte, a register that answers for another, sites returned out of order.
import assert from 'node:assert/strict';
import { engine } from '../bin/engine.mjs';

const {ex:q}=engine();
// the module keeps one page of memory for good. eight registers and one layer stand above its own.
const page=4096, pages=8, layer=65536-2*page, base=layer-pages*page;
assert.ok(q.q_ptr()+page<=base);
const bytes=i=>new Uint8Array(q.memory.buffer,base+i*page,page).slice();
const words=new BigUint64Array(q.memory.buffer,layer,512);
const radix=10n**15n;
let seed=20261223n;
const next=()=>{seed=(seed*6364136223846793005n+1442695040888963407n)&((1n<<64n)-1n);return seed>>11n;};
const site=()=>[next()%radix,next()%radix];
const put=list=>list.forEach(([b,o],i)=>{words[2*i]=b;words[2*i+1]=o;});
const order=(a,b)=>a[0]<b[0]||(a[0]===b[0]&&a[1]<b[1])?-1:1;

assert.equal(q.q_bind(base+8),-1);
for(let i=0;i<pages;i++){assert.equal(q.q_bind(base+i*page),0);assert.equal(q.q_init(radix,0n,0),0);}
const rounds=+(process.argv[2]??20000);
const held=Array.from({length:pages},()=>[]);
let applied=0,refused=0;
for(let r=0;r<rounds;r++){
  const p=Number(next()%BigInt(pages)), was=held[p];
  const list=[], seen=new Set();
  for(let k=Number(next()%40n);k>=0;k--){
    const s=was.length&&next()%2n?was[Number(next()%BigInt(was.length))]:site(), key=`${s}`;
    if(!seen.has(key)){seen.add(key);list.push(s);}
  }
  list.sort(order);
  const others=r%50===0?held.map((_,i)=>i===p?null:bytes(i)):null;
  assert.equal(q.q_bind(base+p*page),0);
  const before=bytes(p);
  put(list);
  const code=q.q_layer(layer,list.length), after=bytes(p);
  if(code===-2){assert.deepEqual(after,before);refused++;continue;}
  assert.equal(code,0);
  assert.equal(q.q_layer(layer,list.length),0);
  assert.deepEqual(bytes(p),before);
  // gates that clear a site first: near a full register a layer fits where its gates in another order would not
  const held_=new Set(was.map(String));
  for(const [b,o] of [...list].sort((x,y)=>held_.has(`${y}`)-held_.has(`${x}`)))assert.equal(q.q_gate(0,b,o),0);
  assert.deepEqual(bytes(p),after);
  const keep=new Map(was.map(s=>[`${s}`,s]));
  for(const s of list)if(!keep.delete(`${s}`))keep.set(`${s}`,s);
  held[p]=[...keep.values()].sort(order);
  assert.equal(q.q_sites(layer),held[p].length);
  held[p].forEach(([b,o],i)=>{assert.equal(words[2*i],b);assert.equal(words[2*i+1],o);});
  if(others)others.forEach((b,i)=>{if(b)assert.deepEqual(bytes(i),b);});
  applied++;
}
// one site twice, sites out of order and a site outside are refused before a byte moves
q.q_bind(base); const clean=bytes(0), a=[1n,2n], b=[3n,4n];
for(const bad of [[a,a],[b,a],[a,[radix,0n]]]){put(bad);assert.equal(q.q_layer(layer,2),-1);assert.deepEqual(bytes(0),clean);}
q.q_bind(0);
console.log(JSON.stringify({registers:pages,layers:applied,full:refused,fault:'a site twice in a layer is refused'}));
