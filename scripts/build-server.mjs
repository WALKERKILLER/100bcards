import { build } from 'esbuild';
import { cp, mkdir } from 'node:fs/promises';

await build({entryPoints:['server/main.ts','server/manage.ts'],outdir:'dist-server',outExtension:{'.js':'.mjs'},
  bundle:true,platform:'node',format:'esm',target:'node22',packages:'external'});
await mkdir('dist-server/migrations',{recursive:true});
await cp('server/migrations','dist-server/migrations',{recursive:true});
console.log('Server build completed');
