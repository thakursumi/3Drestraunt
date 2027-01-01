import {readFile,writeFile,mkdir,cp,readdir,access} from 'node:fs/promises';
import {extname} from 'node:path';
import {gzipSync} from 'node:zlib';
const types={'.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.html':'text/html; charset=utf-8','.woff2':'font/woff2','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.txt':'text/plain'};
const assets={};
for (const path of (await readdir('web',{recursive:true})).sort()) {
  const type=types[extname(path)];
  if (type) assets['/'+path]=[type,(await readFile('web/'+path)).toString('base64')];
}
const code=[await readFile('web/catalog.js','utf8'), await readFile('worker/index.js','utf8'), 'const assets='+JSON.stringify(assets)+';'].join('\n');
await mkdir('dist/server',{recursive:true});
let hasOpenAIConfig=true;
try {
  await access('.openai');
} catch (error) {
  if (error.code === 'ENOENT') hasOpenAIConfig=false;
  else throw error;
}
if (hasOpenAIConfig) await cp('.openai','dist/.openai',{recursive:true});
await cp('drizzle','dist/drizzle',{recursive:true});
await writeFile('dist/server/index.js',code);
console.log('Packaged '+Object.keys(assets).length+' assets and the Worker ('+Math.ceil(gzipSync(code).length/1024)+' KiB compressed)');
