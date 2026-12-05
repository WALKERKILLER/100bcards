import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { openDatabase, migrate } from './db';
import { Identity } from './identity';
import { Service } from './service';

const filename = resolve(process.env.DATABASE_PATH ?? 'var/game.sqlite');
mkdirSync(dirname(filename), { recursive: true, mode: 0o700 });
const db = openDatabase(filename);
try {
  const [command, argument] = process.argv.slice(2);
  if (command === 'migrate') {
    migrate(db);
    const zodiacRes = new Service(db).migrateBirthdaysToZodiac();
    if (zodiacRes.updatedMembers || zodiacRes.poolRebuilt) {
      console.log(
        `Converted ${zodiacRes.updatedMembers} group member record(s) to zodiac signs (poolRebuilt=${zodiacRes.poolRebuilt}, poolRevision=${zodiacRes.poolRevision})`,
      );
    }
  }
  else if (command === 'backup' && argument) {
    const target=resolve(argument);mkdirSync(dirname(target),{recursive:true,mode:0o700});await db.backup(target);
  }
  else if (command === 'restore-fence') db.prepare('UPDATE server_state SET timeline=? WHERE id=1').run(randomUUID());
  else if (command === 'invite') {
    const result=new Identity(db,'operator-cli-no-captcha').issueInvites(null,Number(argument??1),7);
    console.log(result.codes.join('\n'));
  }
  else if (command === 'admin' && argument) {
    const user = db.prepare('SELECT user_id AS id FROM user_accounts WHERE username=? COLLATE NOCASE').get(argument) as any;
    if (!user) throw new Error('Account must exist before assigning administration');
    db.transaction(()=>{
      const result=db.prepare("INSERT OR IGNORE INTO user_roles VALUES (?,'admin')").run(user.id);
      if(result.changes)db.prepare('INSERT INTO admin_actions(actor_id,action,target_id,created_at) VALUES (?,?,?,?)')
        .run('operator','grant-admin',user.id,Date.now());
    }).immediate();
  } else if (command === 'recompute-pool') {
    const result = new Service(db).recomputePublishedPool();
    const labels = ['N', 'R', 'SR', 'SSR', 'UR'];
    console.log(`Recomputed ${result.count} published group cards (poolRevision=${result.poolRevision}):`);
    for (const card of result.cards) {
      console.log(`  uid=${card.uid} ${card.name} -> ${labels[card.tier] ?? card.tier} (${card.score})`);
    }
  } else throw new Error('Usage: manage.mjs migrate | backup <file> | restore-fence | invite [count] | admin <account> | recompute-pool');
  console.log('Database operation completed');
} finally { db.close(); }
