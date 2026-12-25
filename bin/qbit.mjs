#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { randomInt } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { engine } from './engine.mjs';
import { exactCommand, exactHelp, verifyExact } from './exact.mjs';

const base = 10n ** 15n, maximum = base * base;
const ops = ['x','y','z','s','sdg','cz'];
const inverse = [0,1,2,4,3,5];
const nestedHelp = `qbit nested [--all | --probe list] (--sites n | bits) [gates...]
  qbit nested --all 00 h@0 t@0 h@0 cx@0,1
  qbit nested --probe 0,999999999999 --sites 1000000000000 h@0 cx@0,999999999999

native    install gmp and run make nested once. every run checks the inverse.
gates     x y z s sdg h t tdg cx cz swap ccx. controls precede targets.
sites     site 0 is the rightmost bit. --sites n starts n sites at zero.
storage   a 4,096-byte boundary links a graph whose size depends on the circuit.
output    counts by default. --all lists occupied addresses. --probe reads one
          address by the sites set to one, or zero for the all-zero address.
          both return [a,b,c,d,s,t] with w = exp(iπ/4) and k = power.
          amplitude (a+bw+cw²+dw³)/√2^k. probability (s+t√2)/2^k.
          use circuit --shot to sample one outcome.`;

function nested(args) {
  const runner=fileURLToPath(new URL('../nested/qrun',import.meta.url));
  if (!args.length || (args.length===1 && ['help','-h','--help'].includes(args[0])))
    return console.log(nestedHelp);
  const child=spawnSync(runner,args,{shell:false,stdio:'inherit'});
  if (child.error?.code==='ENOENT')
    throw Error('build the native runner with make nested in the qbit directory. install gmp first.');
  if (child.error) throw child.error;
  if (child.signal) throw Error('nested stopped with '+child.signal);
  process.exitCode=child.status;
}

const help = `${nestedHelp}

${exactHelp}
  qbit demo
  qbit entangle
  qbit verify
  qbit run [--sites n] [--phase 0..3] [gates...] [--y-prefix k]
            [--pair a,b] [--shot] [--rewind]
  qbit pair [--sites n,m] [--phase p,q] [gates...] [--y-prefix k,l]
             [--shot] [--rewind] [--packed]

gates     x@site  y@site  z@site  s@site  sdg@site  cz@site,site
local     in pair mode, prefix gates with a. or b. to select a register
link@i,j  apply cz across site i of a and site j of b
mesh@k,l  apply cz to every pair in the first k sites of a and l sites of b
ticks     a.tick@t turns a at site 0, b.tick@t turns b back at its last site
tick@t    repeat both turns and a link between those sites, t signed steps
clocks    a, b, outer in signed 28-bit ticks. t accepts signed decimal digits
storage   256 pass h particles share 125 flips. --packed uses 320 flips without clocks
site      zero-based decimal index or bank:offset, both digits below 10^15
phase     initial relative phase in quarter turns
y-prefix  measure y on sites [0,k) and x on all other sites
pair      compare two z outcomes in a separate measurement setting
shot      draw a parity or joint parity and any requested z pair
rewind    replay the inverse circuit and check restoration
example   qbit run --sites 3 x@0 s@0 --y-prefix 1 --pair 0,1 --rewind
          qbit pair --sites 3,4 a.x@2 b.s@0 link@2,0 --y-prefix 1,0 --rewind
          qbit pair a.tick@-5 b.tick@7 tick@1 --rewind`;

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
function duo(s) {
  const values=s?.split(',');
  if(values?.length!==2) throw Error('expected two values separated by a comma');
  return values;
}
function pair(s,n) {
  return duo(s).flatMap(x=>addr(x,n));
}
function check(rc,capacity=254) {
  if(rc===-2) throw Error('all '+capacity+' sparse flips are occupied');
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

// bring the signed decimal input into the 32-bit gate abi. the clock
// period divides 2^32. the native core handles both clock and phase.
function ticks(s) {
  if(!/^[+-]?[0-9]+$/.test(s))throw Error('expected a signed decimal tick count');
  let word=0;
  for(let i=(s[0]==='+' || s[0]==='-') ? 1 : 0;i<s.length;i++)
    word=(10*word+s.charCodeAt(i)-48)|0;
  return s[0]==='-' ? -word : word;
}

function pairEdit(q,s,n,reverse,packed) {
  const parts=s.split('@');
  if(parts.length!==2)throw Error('invalid pair gate: '+s);
  const [op,at]=parts;
  const drive=['a.tick','b.tick','tick'].indexOf(op);
  if(drive!==-1){
    if(packed)throw Error('ticks require particle storage. omit --packed');
    const dt=ticks(at);
    return check(q.q_drive(drive,reverse ? -dt : dt));
  }
  if(op==='link')return check(q.q_link(...duo(at).flatMap((x,i)=>addr(x,n[i]))));
  if(op==='mesh')return check(q.q_mesh(...duo(at).flatMap((x,i)=>digits(natural(x,n[i])))));
  const side=['a.','b.'].indexOf(op.slice(0,2)), id=ops.indexOf(op.slice(2));
  if(side<0 || id<0)throw Error('invalid pair gate: '+s);
  const k=reverse ? inverse[id] : id;
  check(k===5 ? q.q_pair_cz(side,...pair(at,n[side])) :
    q.q_pair_gate(side,k,...addr(at,n[side])),q.q_capacity());
}

function simulatePair(args,observe) {
  const {ex:q,size,imports}=engine();
  let n=[maximum,maximum], phase=[0,0], prefix=[0n,0n], rewind=false, shot=false, packed=false;
  const gates=[];
  for(let i=0;i<args.length;i++){
    switch(args[i]){
      case '--sites': n=duo(args[++i]).map(s=>natural(s,maximum)); break;
      case '--phase': phase=duo(args[++i]).map(s=>Number(natural(s,3n))); break;
      case '--y-prefix': prefix=duo(args[++i]).map(s=>natural(s,maximum)); break;
      case '--packed': packed=true; break;
      case '--shot': shot=true; break;
      case '--rewind': rewind=true; break;
      default: gates.push(args[i]);
    }
  }
  if(n.some((x,i)=>!x || prefix[i]>x))throw Error('require 1..10^30 sites per side and prefixes within bounds');
  const init=packed ? q.q_pair_init : q.q_soft_init;
  check(init(...n.flatMap(digits),...phase));
  const state=new Uint8Array(q.memory.buffer,q.q_ptr(),q.q_bytes());
  const initial=rewind ? state.slice() : null;
  const k=prefix.flatMap(digits);
  function read(){
    const [ee,eo,oe,oo]=[0,1,2,3].map(i=>check(q.q_joint(...k,i))/4);
    const clocks=packed ? undefined : [0,1,2].map(i=>q.q_clock(i));
    const phase_quarters=[q.q_pair_phase(0),q.q_pair_phase(1)];
    return {clocks,phase_quarters,schmidt_rank:check(q.q_rank()),joint:{ee,eo,oe,oo},p_even:[ee+eo,ee+oe]};
  }
  for(const [i,g] of gates.entries()){
    pairEdit(q,g,n,false,packed);
    if(observe)observe(i+1,read());
  }
  const result={storage:packed ? 'packed' : 'pass h',sites:n.map(String),
    flips:q.q_used(),capacity:q.q_capacity(),y_prefix:prefix.map(String),...read(),
    state_bytes:state.length,wasm_bytes:size,imports};
  if(shot){
    let draw=randomInt(4);
    for(const [outcome,p] of Object.entries(result.joint)){
      draw-=4*p;
      if(draw<0){ result.parity_shot=outcome; break; }
    }
  }
  if(rewind){
    for(let i=gates.length;i>0;i--)pairEdit(q,gates[i-1],n,true,packed);
    if(!initial.every((x,i)=>state[i]===x))throw Error('inverse circuit did not restore the pair');
    result.rewound_bytes=state.length;
  }
  return result;
}

function entangle(){
  const last='999999999999999:999999999999999', link='link@'+last+',0';
  const path=['a.x@'+last,'b.x@1','a.tick@1','b.tick@1',link,'b.z@0','a.tick@1','b.tick@1',link];
  // all sites use x. the four entries are ee, eo, oe and oo, in quarters.
  const checkpoints={
    4:['independent',1,[1,1,1,1]],
    5:['link',2,[2,0,0,2]],
    6:['z on b',2,[0,2,2,0]],
    8:['s on a, sdg on b',2,[1,1,1,1]],
    9:['separate',1,[0,0,4,0]]
  };
  const steps=[];
  const out=simulatePair([...path,'--rewind'],(i,r)=>{
    if(!checkpoints[i])return;
    const [step,rank,expected]=checkpoints[i];
    if(r.schmidt_rank!==rank || Object.values(r.joint).some((v,j)=>4*v!==expected[j]))
      throw Error('unexpected joint state at '+step);
    steps.push({step,...r});
  });
  if(out.rewound_bytes!==4096 || out.flips!==2)throw Error('unexpected pair storage');
  return {sites:out.sites,steps,state_bytes:out.state_bytes,rewound_bytes:out.rewound_bytes};
}

function verifyTicks(){
  // catch a drifting passive side, reversed turn signs and a missing outer link.
  const expected=[[-5,0,0],[-5,7,0],[-4,8,1]];
  const phases=[[3,0],[3,1],[0,0]];
  const out=simulatePair(['a.tick@-5','b.tick@7','tick@1','--rewind'],(i,r)=>{
    if(r.clocks.some((v,j)=>v!==expected[i-1][j]) || r.phase_quarters.some((v,j)=>v!==phases[i-1][j])
        || r.schmidt_rank!==(i===3 ? 2 : 1))throw Error('unexpected tick result at step '+i);
  });
  if(out.capacity!==125 || out.rewound_bytes!==4096)
    throw Error('unexpected particle state after signed ticks');
  // a 101-digit odd time has the same clock and phase residue as one.
  const huge='1'+'0'.repeat(99)+'1';
  const jump=simulatePair(['tick@'+huge,'--rewind']);
  if(jump.clocks.some(v=>v!==1) || jump.schmidt_rank!==2 ||
     jump.phase_quarters.join(',')!=='1,3' || jump.rewound_bytes!==4096)
    throw Error('decimal step projection failed');
  return {clocks:out.clocks,schmidt_rank:out.schmidt_rank,rewound_bytes:out.rewound_bytes,
          decimal_digits:huge.length};
}
try {
  const [cmd='nested',...args]=process.argv.slice(2);
  if (cmd==='nested') nested(args);
  else if (['--sites','--probe','--all'].includes(cmd)||/^[01]+$/.test(cmd)) nested([cmd,...args]);
  else if (cmd==='interfere'||cmd==='circuit') exactCommand(cmd,args);
  else if (cmd==='run') console.log(JSON.stringify(simulate(args),null,2));
  else if(cmd==='pair') console.log(JSON.stringify(simulatePair(args),null,2));
  else if(cmd==='entangle' && !args.length){
    const v=entangle();
    console.log('qbit  /  2 × 10^30 sites  ·  '+v.state_bytes+' shared state bytes');
    console.log('x parity on a and b  ·  e = even, o = odd\n');
    console.log('step                rank     ee     eo     oe     oo');
    for(const r of v.steps)
      console.log(r.step.padEnd(23)+r.schmidt_rank+Object.values(r.joint).map(x=>x.toFixed(2).padStart(7)).join(''));
    console.log('\ninverse circuit  ·  '+v.rewound_bytes+' bytes restored');
  }
  else if (['demo','verify'].includes(cmd) && !args.length) {
    const v=demo();
    if(cmd==='verify') console.log(JSON.stringify({status:'pass',...v,pair:entangle(),ticks:verifyTicks(),exact:verifyExact()}));
    else {
      console.log('qbit  /  10^30 sites  ·  '+v.state_bytes+' state bytes');
      console.log('s @ '+v.site+'\n');
      console.log('turn    p(even)    p(odd)');
      for(const x of v.s_gate_sweep)
        console.log('  '+x.turn+'       '+x.even.toFixed(2)+'      '+x.odd.toFixed(2));
      console.log('\nz pair · first and last    same → opposite after x');
      console.log('inverse circuit           '+v.rewound_bytes+' bytes restored');
    }
  } else if(['help','--help','-h'].includes(cmd))console.log(help);
  else throw Error('use qbit help for commands');
} catch(err) {
  console.error('qbit: '+err.message); process.exitCode=1;
}
