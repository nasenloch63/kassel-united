const {DatabaseSync}=require('node:sqlite')
const {randomUUID}=require('node:crypto')
function open(file){
 const db=new DatabaseSync(file)
 db.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE IF NOT EXISTS member(id TEXT PRIMARY KEY, program TEXT NOT NULL, alias TEXT NOT NULL, UNIQUE(program,alias));
 CREATE TABLE IF NOT EXISTS run(id TEXT PRIMARY KEY, program TEXT NOT NULL, day TEXT NOT NULL, UNIQUE(program,day));
 CREATE TABLE IF NOT EXISTS stamp(member TEXT REFERENCES member(id), run TEXT REFERENCES run(id), created TEXT DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(member,run));`)
 return {
 sql: db,
 add(program,alias){
   alias=alias.trim().toLowerCase()
   if(!/^[a-z0-9_-]{2,24}$/.test(alias))throw Error('Bitte 2–24 Zeichen verwenden (a–z, 0–9, _ oder -).')
   db.prepare('INSERT OR IGNORE INTO member VALUES(?,?,?)').run(randomUUID(),program,alias)
   return db.prepare('SELECT id FROM member WHERE program=? AND alias=?').get(program,alias).id
 },
 stamp(program,id,day){
   if(!/^\d{4}-\d\d-\d\d$/.test(day)||!Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day)throw Error('Ungültiger Run')
   if(!db.prepare('SELECT id FROM member WHERE program=? AND id=?').get(program,id))throw Error('Unbekannte Karte')
   db.prepare('INSERT OR IGNORE INTO run VALUES(?,?,?)').run(randomUUID(),program,day)
   return db.prepare('INSERT OR IGNORE INTO stamp(member,run) SELECT ?,id FROM run WHERE program=? AND day=?').run(id,program,day).changes
 },
 list(program){
   return db.prepare('SELECT * FROM member WHERE program=? ORDER BY rowid DESC').all(program).map(m=>({...m,days:db.prepare('SELECT day FROM stamp JOIN run ON run.id=stamp.run WHERE member=? ORDER BY day DESC').all(m.id).map(r=>r.day)}))
 },close:()=>db.close()
 }
}
module.exports=open
