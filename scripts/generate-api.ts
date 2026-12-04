import openapiTS, { astToString } from 'openapi-typescript';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createApplication } from '../server/app';
import { openDatabase, migrate } from '../server/db';

const db=openDatabase(':memory:');migrate(db);
const application=createApplication({db,origin:'http://localhost:8787',secret:'schema-generator-fixture-only-not-a-deployment-secret'});
try{
  const schema=application.openapi();
  const types=astToString(await openapiTS(schema as any,{alphabetize:true}));
  const artifacts=[['docs/api/openapi.json',JSON.stringify(schema,null,2)+'\n'],['src/sync/api-types.ts',types]] as const;
  for(const [filename,content] of artifacts){
    if(process.argv.includes('--check')){
      if(await readFile(filename,'utf8').catch(()=>'')!==content)throw new Error(`Generated API artifact is stale: ${filename}; run pnpm api:generate`);
    }else{
      await mkdir(filename.slice(0,filename.lastIndexOf('/')),{recursive:true});
      await writeFile(filename,content);
    }
  }
  console.log(`OpenAPI document and TypeScript operations ${process.argv.includes('--check')?'match':'generated'}`);
}finally{application.dispose();db.close();}
