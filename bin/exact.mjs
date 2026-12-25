import { randomBytes } from 'node:crypto';
import { engine } from './engine.mjs';

export const exactHelp = `  qbit interfere
  qbit circuit [--sites 1..7] [--basis bits] [gates...] [--shot] [--rewind]

circuit   x y z s sdg h t tdg cx cz swap ccx
          --shot samples one outcome. --rewind checks all 4,096 bytes.
nested    for wider registers and larger coefficients, see qbit nested --help.
sites     site 0 is the rightmost bit. controls precede targets.
example   qbit circuit --sites 2 h@0 t@0 h@0 cx@0,1 --rewind
output    each occupied basis state gives amplitude [a,b,c,d] in powers
          of exp(iπ/4) over √2^k and probability [s,t] = (s + t√2)/2^k`;

const names = ['x','y','z','s','sdg','h','t','tdg','cx','cz','swap','ccx'];
const inverse = [0,1,2,4,3,5,7,6,8,9,10];

function nestedHint(start) {
  return 'use qbit nested '+start+' followed by the same gates. nested rewinds automatically. '+
    'use --probe zero before the register to read its all-zero amplitude. --shot samples in circuit only.';
}

function compile(token,n) {
  const wide=/^([a-z]+)@(\d+(?:,\d+){0,2})$/.exec(token);
  if (wide && names.includes(wide[1]) && wide[2].split(',').some(i=>Number(i)>=7))
    throw Error('circuit uses sites 0..6. '+nestedHint('--sites n'));
  const m = /^([a-z]+)@([0-6](?:,[0-6]){0,2})$/.exec(token);
  if (!m) throw Error('expected a gate such as h@0 or cx@0,1');
  const id = names.indexOf(m[1]), sites = m[2].split(',').map(Number);
  const arity = id < 8 ? 1 : id < 11 ? 2 : 3;
  if (id < 0 || sites.length !== arity || new Set(sites).size !== arity || sites.some(i=>i>=n))
    throw Error('check gate name, site range and distinct operands in '+token);
  const [a,b=0,c] = sites;
  if (id !== 11) return [[id,a,b]];
  // expand the toffoli instruction into two h, six cx and seven t or tdg.
  const h=5, t=6, tdg=7, cx=8;
  return [[h,c],[cx,b,c],[tdg,c],[cx,a,c],[t,c],[cx,b,c],[tdg,c],[cx,a,c],
          [t,b],[t,c],[h,c],[cx,a,b],[t,a],[tdg,b],[cx,a,b]];
}

// compare a + b√2 with zero using integer arithmetic.
function sign(a,b) {
  if (a<0n) return -sign(-a,-b);
  if (b>=0n) return a+b===0n ? 0 : 1;
  const d = a*a-2n*b*b;
  return d>0n ? 1 : d<0n ? -1 : 0;
}

// the draw lies in [u/d, (u+1)/d). add bits only when a cumulative
// probability cuts this interval. the decimal display plays no part.
function sample(outcomes,den) {
  let u=0n, d=1n;
  for (;;) {
    let a=0n, b=0n;
    for (const row of outcomes) {
      a+=BigInt(row.probability[0]);
      b+=BigInt(row.probability[1]);
      const delta = a*d-u*den;
      if (sign(delta,b*d)<=0) continue;
      if (sign(delta-den,b*d)>=0) return row.basis;
      break;
    }
    u=(u<<32n)+BigInt(randomBytes(4).readUInt32BE());
    d<<=32n;
  }
}

function run(args) {
  let sites, basis, rewind=false, shot=false;
  const gates=[];
  for (let i=0;i<args.length;i++) {
    switch (args[i]) {
      case '--sites':
        if (/^[0-9]+$/.test(args[i+1]) && Number(args[i+1])>7)
          throw Error('circuit accepts 1..7 sites. '+nestedHint('--sites '+args[i+1]));
        if (sites!==undefined || !/^[1-7]$/.test(args[++i])) throw Error('use --sites once with 1..7');
        sites=Number(args[i]);
        break;
      case '--basis':
        if (/^[01]{8,}$/.test(args[i+1]))
          throw Error('circuit accepts 1..7 bits. '+nestedHint(args[i+1]));
        if (basis!==undefined || !/^[01]{1,7}$/.test(args[++i])) throw Error('use --basis once with 1..7 bits');
        basis=args[i];
        break;
      case '--rewind': rewind=true; break;
      case '--shot': shot=true; break;
      default: gates.push(args[i]);
    }
  }
  sites ??= basis?.length ?? 1;
  basis ??= '0'.repeat(sites);
  if (basis.length!==sites) throw Error('provide one basis bit per site');
  const program = gates.flatMap(token=>compile(token,sites));
  const {ex:q,size,imports}=engine();
  if (q.q_exact_init(sites,parseInt(basis,2))!==0 || q.q_exact_n()!==sites)
    throw Error('circuit initialization failed');
  const state=new Uint8Array(q.memory.buffer,q.q_ptr(),q.q_bytes());
  const initial=rewind ? state.slice() : null;
  function step(i,back) {
    const [id,a,b=0]=program[i];
    const rc=q.q_exact_gate(back ? inverse[id] : id,a,b);
    if (rc===-2) throw Error('step '+(i+1)+' exceeds the exact coefficient budget. '+nestedHint(basis));
    if (rc!==0) throw Error('gate rejected at step '+(i+1));
  }
  for (let i=0;i<program.length;i++) step(i,false);
  const k=q.q_exact_k(), den=1n<<BigInt(k), outcomes=[];
  let total=0n, radical=0n;
  for (let i=0;i<1<<sites;i++) {
    const s=q.q_exact_prob(i,0), t=q.q_exact_prob(i,1);
    if (!s && !t) continue;
    if (sign(s,t)<0) throw Error('negative probability at basis index '+i);
    total+=s;
    radical+=t;
    // use the conjugate to avoid cancellation near zero.
    const positive=Number(s)+Math.abs(Number(t))*Math.SQRT2;
    const value=t<0n ? Number(s*s-2n*t*t)/positive : positive;
    outcomes.push({
      basis:i.toString(2).padStart(sites,'0'),
      amplitude:[0,1,2,3].map(j=>q.q_exact_coeff(i,j)),
      probability:[Number(s),Number(t)],
      decimal:value/Number(den)
    });
  }
  if (total!==den || radical!==0n) throw Error('probability sum differs from one');
  const result={sites,basis,gates:gates.length,steps:program.length,k,outcomes,
                state_bytes:state.length,wasm_bytes:size,imports};
  if (shot) result.shot=sample(outcomes,den);
  if (rewind) {
    for (let i=program.length-1;i>=0;i--) step(i,true);
    if (!initial.every((byte,i)=>byte===state[i])) throw Error('inverse circuit changed the initial state');
    result.rewound_bytes=state.length;
  }
  return result;
}

export function verifyExact() {
  const hth=run(['h@0','t@0','h@0','--rewind']);
  const bell=run(['--sites','2','h@0','cx@0,1','--rewind']);
  const check=(r,k,expected)=>{
    if (r.rewound_bytes!==4096 || r.k!==k || r.outcomes.length!==expected.length ||
        r.outcomes.some((o,i)=>[o.basis,...o.amplitude,...o.probability].join(',')!==expected[i]))
      throw Error('unexpected circuit result for |'+r.basis+'⟩');
  };
  check(hth,2,['0,1,1,0,0,2,1','1,1,-1,0,0,2,-1']);
  check(bell,1,['00,1,0,0,0,1,0','11,1,0,0,0,1,0']);
  for (let i=0;i<8;i++) {
    const bits=j=>j.toString(2).padStart(3,'0');
    const result=run(['--basis',bits(i),'ccx@0,1,2','--rewind']);
    check(result,0,[bits((i&3)===3 ? i^4 : i)+',1,0,0,0,1,0']);
  }
  return {hth:hth.outcomes,bell:bell.outcomes,toffoli_inputs:8,rewound_bytes:hth.rewound_bytes};
}

export function exactCommand(cmd,args) {
  if (args.length===1 && ['help','-h','--help'].includes(args[0])) return console.log(exactHelp);
  if (cmd==='circuit') return console.log(JSON.stringify(run(args),null,2));
  if (cmd!=='interfere' || args.length) throw Error('use qbit interfere or qbit circuit --help');
  const v=verifyExact();
  console.log('qbit  /  interference\n');
  console.log('h  t  h         probability      exact');
  for (const row of v.hth)
    console.log('  |'+row.basis+'⟩           '+row.decimal.toFixed(10)+'     (2 '+(row.probability[1]>0?'+':'−')+' √2) / 4');
  console.log('\nh  cx           '+v.bell.map(o=>'|'+o.basis+'⟩  '+o.decimal.toFixed(2)).join('    '));
  console.log('toffoli         '+v.toffoli_inputs+'/8 basis inputs');
  console.log('inverse         '+v.rewound_bytes+' bytes restored');
}
