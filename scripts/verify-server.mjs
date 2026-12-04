import { fork, spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import Database from 'better-sqlite3';

await mkdir('tmp',{recursive:true});
const dir=await mkdtemp('tmp/server-release-');
const env={...process.env,DATABASE_PATH:path.resolve(dir,'game.sqlite'),
  APP_ORIGIN:'http://127.0.0.1:8080',AUTH_SECRET:'synthetic-test-fixture-only-not-a-deployment-secret',
  PORT:'0'};
let child;
try{
  const migrated=spawnSync(process.execPath,['dist-server/manage.mjs','migrate'],{env,encoding:'utf8'});
  if(migrated.status!==0)throw new Error('Built migration entry failed');
  const db=new Database(env.DATABASE_PATH);
  try{
    db.prepare('INSERT INTO user VALUES (?,?,?,?,?,?,?)').run('fixture','fixture','fixture@example.test',1,null,1,1);
    db.prepare('INSERT INTO user_accounts VALUES (?,?)').run('fixture','fixture');
    const assigned=spawnSync(process.execPath,['dist-server/manage.mjs','admin','fixture'],{env,encoding:'utf8'});
    if(assigned.status!==0||!db.prepare("SELECT 1 FROM user_roles WHERE user_id='fixture'").get()||
      !db.prepare("SELECT 1 FROM admin_actions WHERE action='grant-admin' AND target_id='fixture'").get())throw new Error('Built operator role/audit entry failed');
    const invited=spawnSync(process.execPath,['dist-server/manage.mjs','invite','2'],{env,encoding:'utf8'});
    if(invited.status!==0||(db.prepare('SELECT count(*) AS n FROM invitations').get()).n!==2)throw new Error('Built operator invitation entry failed');
  }finally{db.close();}
  child=fork('dist-server/main.mjs',[],{env,stdio:['ignore','ignore','ignore','ipc']});
  const port=await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(new Error('Built server did not become ready')),10_000);
    child.once('message',m=>{clearTimeout(timer);resolve(m.port);});
    child.once('exit',()=>{clearTimeout(timer);reject(new Error('Built server exited during startup'));});
  });
  const boot=await fetch(`http://127.0.0.1:${port}/api/bootstrap`).then(r=>r.json());
  const page=await fetch(`http://127.0.0.1:${port}/`).then(r=>r.text());
  if(boot.user!==null||!boot.timeline||!page.includes('./assets/'))throw new Error('Built server/static composition failed');
  console.log('verify-server: built migration, SQLite, API, and static entry passed');
}finally{
  if(child&&child.exitCode===null){const exited=new Promise(r=>child.once('exit',r));child.kill('SIGTERM');await exited;}
  await rm(dir,{recursive:true,force:true});
}
