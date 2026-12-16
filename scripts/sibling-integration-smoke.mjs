#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { buildProject } from '../src/build.mjs';
import { loadConfig } from '../src/config.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ESTC = path.resolve(HERE, '..');
const SCRIPTS = path.resolve(ESTC, '..');

const required = {
  espack: path.join(SCRIPTS, 'espack', 'espack-merge.mjs'),
  esmin: path.join(SCRIPTS, 'esmin', 'bin', 'esmin.mjs'),
  esb64: path.join(SCRIPTS, 'esb64', 'dist', 'vendor-esb64-runtime.js'),
  eson: path.join(SCRIPTS, 'eson', 'dist', 'ESON.manifest.json'),
  esarr: path.join(SCRIPTS, 'esarr', 'dist', 'ESARR.manifest.json')
};
const missing = Object.entries(required).filter(([, file]) => !fs.existsSync(file));
if (missing.length) {
  console.log('ESTC sibling integration smoke: SKIP');
  for (const [name, file] of missing) console.log('  missing ' + name + ': ' + file);
  process.exit(0);
}

const live = process.argv.includes('--live');
const shared = process.argv.includes('--shared');
const execute = process.argv.includes('--execute');
const launch = process.argv.includes('--launch');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'estc-sibling-integration-'));

try {
  fs.mkdirSync(path.join(tmp, 'src'), { recursive: true });
  fs.writeFileSync(path.join(tmp, 'src', 'main.ts'), [
    'interface RNG { float(min:number,max:number):number; }',
    'var api:any={};',
    'api.float=function(min:number,max:number){return min+max;};',
    'void api;',
    ''
  ].join('\n'), 'utf8');
  fs.writeFileSync(path.join(tmp, 'tsconfig.json'), JSON.stringify({
    compilerOptions: { target: 'ES5', module: 'None', strict: false }
  }, null, 2) + '\n', 'utf8');

  const configText = 'export default ' + JSON.stringify({
    entry: 'src/main.ts',
    outfile: 'dist/integrated.min.jsx',
    globalName: 'ESTCSiblingIntegration',
    target: 'illustrator',
    tsconfig: 'tsconfig.json',
    espack: {
      root: path.join(SCRIPTS, 'espack'),
      mode: 'merge',
      manifests: [required.eson, required.esarr],
      name: 'estc-sibling-integration',
      ...(shared ? { sharedBase64: 'auto' } : {}),
      manifestOut: 'dist/integrated.espack.json'
    },
    esmin: {
      root: path.join(SCRIPTS, 'esmin'),
      profile: 'conservative',
      keepIntermediate: true
    },
    live,
    liveLaunch: launch
  }, null, 2) + ';\n';
  fs.writeFileSync(path.join(tmp, 'extendscript.config.mjs'), configText, 'utf8');

  const config = await loadConfig({ cwd: tmp });
  const result = await buildProject(config, { live, liveLaunch: launch });

  assert.ok(result.integrations.espack, 'ESPACK integration metadata');
  assert.ok(result.integrations.esmin, 'ESMIN integration metadata');
  assert.equal(result.integrations.espack.mode, 'merge');
  assert.equal(result.integrations.espack.safeRuntimeOverride, !shared,
    'normal inline ESPACK mode must use the current ESTC-compatible ESB64 runtime');
  assert.equal(result.integrations.esmin.profile, 'conservative');

  const final = fs.readFileSync(result.outfile, 'utf8');
  const intermediate = fs.readFileSync(result.integrations.esminIntermediate, 'utf8');
  assert.ok(final.startsWith('#target illustrator\n'));
  assert.ok(final.length > 0 && intermediate.length > 0);
  assert.notEqual(final, intermediate, 'ESMIN must transform the assembled artifact');

  const manifest = JSON.parse(fs.readFileSync(path.join(tmp,'dist/integrated.espack.json'),'utf8'));
  assert.equal(manifest.composer.version, JSON.parse(fs.readFileSync(path.join(SCRIPTS,'espack/package.json'),'utf8')).version);
  assert.equal(manifest.accel.version, JSON.parse(fs.readFileSync(path.join(SCRIPTS,'esb64/dist/ESB64.manifest.json'),'utf8')).accel.version);
  if (execute) {
    const { createComToolRunner } = await import(pathToFileURL(process.env.ESTC_COMTOOL_COMPAT || path.join(SCRIPTS,'extendscript-toolchain','src','comtool-compat.mjs')).href);
    const runner = createComToolRunner({leaseWaitMs:5000});
    const output = JSON.stringify(result.outfile.replace(/\\/g,'/'));
    const code = [
      'var g=$.global,names=["ESARR","ESON","ESON_JSON2","ESB64","ESPAK","ESPACK","__ESPAK_LIBRARIES__","atob","btoa","JSON","ESTCSiblingIntegration"],saved=[],i;for(i=0;i<names.length;i++)saved[i]=[Object.prototype.hasOwnProperty.call(g,names[i]),g[names[i]]];var folders=ExternalObject.searchFolders,j=g.JSON,jp=j&&j.parse,js=j&&j.stringify;',
      'try{for(i=0;i<names.length;i++)g[names[i]]=void 0;$.evalFile(new File('+output+'));var b=g.ESB64,a=g.ESARR,o=g.ESON,p=g.ESPAK;',
      'var r={host:app.version,accel:p.config.accel.version,codec:typeof b.utf8Decode==="function",parsed:o.parse("[1,2]").length===2,array:a.join([1,2],",")==="1,2"};',
      '$.evalFile(new File('+output+'));r.dedup=b===g.ESB64&&a===g.ESARR&&o===g.ESON;r.codecAfter=typeof g.ESB64.utf8Decode==="function";return r;',
      '}finally{try{if(g.ESON&&g.ESON!==saved[1][1])g.ESON.disableNativeGate();}catch(e){}ExternalObject.searchFolders=folders;for(i=names.length-1;i>=0;i--){try{if(saved[i][0])g[names[i]]=saved[i][1];else delete g[names[i]];}catch(e){}}if(j){j.parse=jp;j.stringify=js;}}'
    ].join('\n');
    try { const r=await runner.run(['eval','--code',code],{timeoutMs:60000});console.log('LIVE',JSON.stringify(r));assert.ok(r.ok&&r.result.codec&&r.result.codecAfter&&r.result.parsed&&r.result.array&&r.result.dedup); } finally { await runner.close(); }
  }
  console.log('ESTC sibling integration smoke: PASS');
  console.log('  ESPACK: v' + result.integrations.espack.version +
    ' ' + result.integrations.espack.mode +
    ', base64=' + result.integrations.espack.base64Mode +
    ', safeRuntimeOverride=' + result.integrations.espack.safeRuntimeOverride);
  console.log('  ESMIN: v' + result.integrations.esmin.version +
    ' ' + result.integrations.esmin.profile +
    ', ' + result.integrations.esmin.beforeBytes + ' -> ' +
    result.integrations.esmin.bytes + ' B (' +
    result.integrations.esmin.reductionPercent.toFixed(2) + '% reduction)');
  console.log('  final: ' + result.bytes + ' B' + (result.live ? ', live parse PASS' : ''));
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
