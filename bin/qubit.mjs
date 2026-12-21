#!/usr/bin/env node
import { randomInt } from 'node:crypto';
import { engine } from './engine.mjs';

const base = 10n ** 15n, maximum = base * base;
const ops = ['x','y','z','s','sdg','cz'];
const inverse = [0,1,2,4,3,5];
const help = `qubit · exact ghz simulator
  qubit demo
  qubit verify
  qubit run [--sites n] [--phase 0..3] [gates...] [--y-prefix k]
            [--pair a,b] [--shot] [--rewind]

gates     x@site  y@site  z@site  s@site  sdg@site  cz@site,site
site      zero-based decimal index or bank:offset, both digits below 10^15
phase     initial relative phase in quarter turns
y-prefix  measure y on sites [0,k) and x on all other sites
pair      compare two z outcomes in a separate measurement setting
shot      draw one parity and, if requested, one independent z pair
rewind    replay the inverse circuit and check restoration
example   qubit run --sites 3 x@0 s@0 --y-prefix 1 --pair 0,1 --rewind`;

function digits(n) { return [n/base, n%base]; }
function natural(s, max) {
  if (typeof s!=='string' || !/^[0-9]{1,31}$/.test(s) || BigInt(s)>max)
    throw Error('expected an integer in 0..'+max);
  return BigInt(s);
}
function addr(s,n) {
  if (typeof s!=='string') throw Error('expected a site');
  if (!s.includes(':')) return digits(natural(s,n-1n));
  const d=s.split(':');
  if (d.length!==2) throw Error('expected bank:offset');
  const [a,b]=d.map(x=>natural(x,base-1n));
  if (a*base+b>=n) throw Error('site outside this register');
  return [a,b];
}
function pair(s,n) {
  const sites=s?.split(',');
  if(sites?.length!==2) throw Error('expected two sites separated by a comma');
  return sites.flatMap(x=>addr(x,n));
}
function check(rc) {
  if(rc===-2) throw Error('all 254 sparse flips are occupied');
  if(rc<0) throw Error('invalid register, site or gate');
  return rc;
}
function edit(q,s,n,reverse=false) {
  const parts=s.split('@');
  const id=ops.indexOf(parts[0]);
  if(id<0 || parts.length!==2)throw Error('invalid gate: '+s);
  const k=reverse ? inverse[id] : id;
  check(k===5 ? q.q_cz(...pair(parts[1],n)) : q.q_gate(k,...addr(parts[1],n)));
}
function simulate(args) {
  const {ex:q,size,imports}=engine();
  let n=maximum, phase=0, prefix=0n, compare, shot=false, rewind=false;
  const gates=[];
  for(let i=0;i<args.length;i++) {
    switch(args[i]){
      case '--sites': n=natural(args[++i],maximum); break;
      case '--phase': phase=Number(natural(args[++i],3n)); break;
      case '--y-prefix': prefix=natural(args[++i],maximum); break;
      case '--pair': compare=args[++i]; if(!compare)throw Error('missing pair'); break;
      case '--shot': shot=true; break;
      case '--rewind': rewind=true; break;
      default: gates.push(args[i]);
    }
  }
  if(n===0n || prefix>n) throw Error('require 1 <= sites <= 10^30 and 0 <= y-prefix <= sites');
  check(q.q_init(...digits(n),phase));
  const state=new Uint8Array(q.memory.buffer,q.q_ptr(),q.q_bytes());
  const initial=rewind ? state.slice() : null;
  for(const s of gates)edit(q,s,n);
  const even=check(q.q_even(...digits(prefix)));
  const result={sites:String(n),phase_quarters:q.q_phase(),flips:q.q_used(),
    y_prefix:String(prefix),p_even:even/2,p_odd:1-even/2,
    state_bytes:state.length,wasm_bytes:size,imports};
  if(shot) result.parity_shot=randomInt(2)<even ? 'even':'odd';
  if(compare){
    const [a,b,c,d]=pair(compare,n);
    result.z_pair={sites:compare,p_first_zero:0.5,p_same:check(q.q_same(a,b,c,d))};
    if(shot){
      const branch=randomInt(2);
      result.z_pair.shot=[check(q.q_bit(a,b,branch)),check(q.q_bit(c,d,branch))];
    }
  }
  if(rewind){
    for(let i=gates.length;i>0;i--)edit(q,gates[i-1],n,true);
    if(!initial.every((x,i)=>state[i]===x))throw Error('inverse circuit did not restore the initial register');
    result.rewound_bytes=state.length;
  }
  return result;
}

function demo(){
  const far='999999999999999:999999999999999';
  const out=[0,1,2,3,4].map(t=>{
    const x=simulate([...Array(t).fill('s@'+far),'--pair','0,'+far,'--rewind']);
    if(x.p_even!==[1,0.5,0,0.5,1][t] || x.z_pair.p_same!==1)throw Error('unexpected quarter turn');
    return {turn:t,even:x.p_even,odd:x.p_odd};
  });
  const y=simulate(['x@'+far,'--pair','0,'+far,'--rewind']);
  if(y.z_pair.p_same!==0)throw Error('unexpected z pair');
  return {sites:y.sites,site:far,s_gate_sweep:out,z_pair_same:{before_x:1,after_x:y.z_pair.p_same},
          state_bytes:y.state_bytes,wasm_bytes:y.wasm_bytes,imports:y.imports,rewound_bytes:y.rewound_bytes};
}
try {
  const [cmd='demo',...args]=process.argv.slice(2);
  if (cmd==='run') console.log(JSON.stringify(simulate(args),null,2));
  else if (['demo','verify'].includes(cmd) && !args.length) {
    const v=demo();
    if(cmd==='verify') console.log(JSON.stringify({status:'pass',...v}));
    else {
      console.log('qubit  /  10^30 sites  ·  '+v.state_bytes+' state bytes');
      console.log('s @ '+v.site+'\n');
      console.log('turn    p(even)    p(odd)');
      for(const x of v.s_gate_sweep)
        console.log('  '+x.turn+'       '+x.even.toFixed(2)+'      '+x.odd.toFixed(2));
      console.log('\nz pair · first and last    same → opposite after x');
      console.log('inverse circuit           '+v.rewound_bytes+' bytes restored');
    }
  } else if(['help','--help','-h'].includes(cmd))console.log(help);
  else throw Error('use qubit help for commands');
} catch(err) {
  console.error('qubit: '+err.message); process.exitCode=1;
}
