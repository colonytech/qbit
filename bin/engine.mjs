import { readFileSync } from 'node:fs';

export function engine(){
  const bytes = readFileSync(new URL('../wasm/qubit.wasm',import.meta.url));
  const module = new WebAssembly.Module(bytes);
  const imports = WebAssembly.Module.imports(module).length;
  if (imports) throw Error('qubit requires a freestanding module');
  const ex = new WebAssembly.Instance(module,{}).exports;
  return { ex, size:bytes.length, imports };
}
