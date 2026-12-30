import {randomUUID,randomBytes} from 'node:crypto';

// Only the reviewed December roster. Do not infer identity from public aliases.
export function provision(db){
 db.exec('BEGIN IMMEDIATE')
 try {
  const state=JSON.parse(db.prepare('SELECT value FROM state WHERE id=1').get().value)
  const rows=state.registrations.filter(r=>r.kind==='run'&&r.event==='2026-12-27')
  const pending=rows.filter(r=>!r.cardId)
  if(rows.length!==3||pending.length!==2){db.exec('ROLLBACK');return 0}
  const dates=pending.map(r=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin'}).format(new Date(r.createdAt))).sort()
  if(dates.join()!=='2026-12-26,2026-12-27'||pending.some(r=>r.attended||r.checkedIn||!r.email||!r.name)
    || !pending.some(r=>/^A\S* K/i.test(r.name)) || !pending.some(r=>/^L\S* B/i.test(r.name))
    || db.prepare("SELECT count(*) n FROM cards.member WHERE program='kassel-united'").get().n!==1){
    db.exec('ROLLBACK');return 0
  }
  for(const row of pending){
   const id=randomUUID(),alias='run_'+randomBytes(5).toString('hex')
   db.prepare("INSERT INTO cards.member VALUES(?,'kassel-united',?)").run(id,alias)
   db.prepare("INSERT INTO cards.credential VALUES(?,'pending',?)").run(id,randomBytes(64))
   db.prepare('INSERT INTO cards.profile(member,created,info) VALUES(?,?,?)').run(id,new Date().toISOString(),JSON.stringify({display:row.name}))
   row.cardId=id;row.cardAlias=alias
  }
  db.prepare('UPDATE state SET value=? WHERE id=1').run(JSON.stringify(state))
  db.exec('COMMIT');return 2
 }catch(e){db.exec('ROLLBACK');throw e}
}
