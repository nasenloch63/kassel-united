const crypto=require('node:crypto')
const mail=require('nodemailer')
const sender='info@naser-solutions.de'
function profiles(db,origin,now){
 const q=s=>db.prepare(s)
 db.exec(`CREATE TABLE IF NOT EXISTS profile(member TEXT PRIMARY KEY REFERENCES member,created TEXT,email TEXT,info TEXT DEFAULT '{}',photo TEXT DEFAULT '');
 CREATE TABLE IF NOT EXISTS recovery(member TEXT REFERENCES member,kind TEXT,email TEXT,digest TEXT UNIQUE,expires INTEGER,PRIMARY KEY(member,kind));
 CREATE TABLE IF NOT EXISTS mail_limit(address TEXT PRIMARY KEY,until INTEGER);`)
 const {SMTP_HOST='smtp.strato.de',SMTP_USER,SMTP_PASS,SMTP_PORT='465'}=process.env
 const transport=SMTP_HOST&&SMTP_PASS&&mail.createTransport({host:SMTP_HOST,port:Number(SMTP_PORT),secure:SMTP_PORT==='465',requireTLS:true,auth:{user:SMTP_USER||sender,pass:SMTP_PASS}})
 const digest=s=>crypto.createHash('sha256').update(s).digest('hex')
 const email=s=>String(s||'').trim().toLowerCase()
 function send(member,address,kind,alias){
   const t=now()
   q('DELETE FROM mail_limit WHERE until<=?').run(t)
   q('DELETE FROM recovery WHERE expires<=?').run(t)
   if(!q('INSERT OR IGNORE INTO mail_limit VALUES(?,?)').run(digest(address),t+60000).changes)return
   const token=crypto.randomBytes(32).toString('hex')
   q('INSERT OR REPLACE INTO recovery VALUES(?,?,?,?,?)').run(member,kind,address,digest(token),t+1800000)
   const subject=kind==='reset'?'Passwort zurücksetzen':'E-Mail-Adresse bestätigen'
   transport.sendMail({from:'Kassel United <'+sender+'>',to:address,subject:'Kassel United · '+subject,
    text:'Hallo @'+alias+',\n\n'+subject+' (30 Minuten gültig)\n'+origin+'/stempelkarte/#'+kind+'='+token+'\n\nFalls du das nicht angefordert hast, ignoriere diese Nachricht.'})
    .catch(()=>{q('DELETE FROM recovery WHERE digest=?').run(digest(token));console.error('SMTP delivery failed')})
 }
 return async function({name,data,id,json,fail,derive,uid}){
   const address=email(data.email)
   const pass=String(data.password||'')
   const deriveKey=salt=>derive(pass,salt,64,{N:32768,r:8,p:1,maxmem:67108864})
   if(name==='api/forgot'||name==='api/verify'){
     if(!transport)return fail('E-Mail-Versand noch nicht eingerichtet.',503)
     if(!/^[a-z0-9._+%-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(address)||address.length>254)return fail('Bitte prüfe deine E-Mail-Adresse.')
     if(name==='api/verify'){
       const m=q('SELECT m.alias,c.* FROM member m JOIN credential c ON c.member=m.id WHERE m.id=?').get(id)
       if(!crypto.timingSafeEqual(m.secret,await deriveKey(m.salt)))return fail('Passwort prüfen.')
       send(id,address,'confirm',m.alias)
     }else{
       const m=q("SELECT alias,member FROM profile JOIN member ON member.id=profile.member WHERE email=? AND alias=? AND program='kassel-united'").get(address,String(data.alias||'').trim().toLowerCase())
       if(m)send(m.member,address,'reset',m.alias)
     }
     return json({ok:true})
   }
   if(name==='api/reset'||name==='api/confirm'){
     const key=digest(String(data.token||''))
     const get=()=>q('SELECT * FROM recovery WHERE digest=? AND expires>? AND kind=?').get(key,now(),name.slice(4))
     const r=get()
     if(!r)return fail('Link ungültig oder abgelaufen.')
     if(pass.length<10||pass.length>128)return fail('Bitte 10 bis 128 Zeichen verwenden.')
     const c=q('SELECT * FROM credential WHERE member=?').get(r.member)
     const salt=name==='api/reset'?uid():c.salt
     const secret=await deriveKey(salt)
     if(name==='api/confirm'&&!crypto.timingSafeEqual(secret,c.secret))return fail('Passwort prüfen.')
     db.exec('BEGIN IMMEDIATE')
     try{
       if(!get()){db.exec('ROLLBACK');return fail('Link abgelaufen.')}
       if(name==='api/reset'){
         q('UPDATE credential SET salt=?,secret=? WHERE member=?').run(salt,secret,r.member)
         q('DELETE FROM session WHERE member=?').run(r.member)
       }else q('INSERT INTO profile(member,email) VALUES(?,?) ON CONFLICT(member) DO UPDATE SET email=excluded.email').run(r.member,r.email)
       q('DELETE FROM recovery WHERE member=?').run(r.member)
       db.exec('COMMIT')
     }catch(e){db.exec('ROLLBACK');throw e}
     return json({ok:true})
   }
   if(name==='api/me'){
     const p=q('SELECT created,email,info,photo FROM profile WHERE member=?').get(id)
     return json({...p,info:JSON.parse(p?.info||'{}'),smtp:!!transport})
   }
   const previous=JSON.parse(q('SELECT info FROM profile WHERE member=?').get(id)?.info||'{}')
   const info={}
   for(const k of ['display','city','group','strava','instagram','linktree'])info[k]=String((Object.hasOwn(data,k)?data[k]:previous[k])??'').trim()
   if(info.display.length>64||info.city.length>64||!['','Schnelle Gruppe','Spaziergruppe'].includes(info.group))return fail('Profildaten prüfen.')
   for(const [k,host] of Object.entries({strava:'strava.com',instagram:'instagram.com'})){
     if(!info[k])continue
     try{
       const u=new URL(info[k])
       if(info[k].length>300||u.protocol!=='https:'||u.hostname.replace(/^www\./,'')!==host||u.username||u.password||u.port||!/^\/[\w.-]+(?:\/[\w.-]+)*\/?$/.test(u.pathname))throw Error()
       info[k]=u.origin+u.pathname
     }catch{return fail('Bitte einen gültigen Profil-Link von '+host+' eingeben.')}
   }
   if(info.linktree){
     try{
       const raw=info.linktree
       if(raw.length>1024||/[\u0000-\u001f\\]/.test(raw)||raw.startsWith('/'))throw Error()
       const u=new URL(/^[a-z][a-z0-9+.-]*:/i.test(raw)?raw:'https://'+raw)
       if(!['http:','https:'].includes(u.protocol)||!u.hostname.includes('.')||u.username||u.password||u.href.length>1024)throw Error()
       info.linktree=u.href
     }catch{return fail('Bitte eine gültige Webadresse eingeben.')}
   }
   const photo=data.photo
   if(photo!==undefined&&photo!==''&&(typeof photo!=='string'||photo.length>150000||!/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+=*$/.test(photo)))return fail('Bitte ein kleineres Foto wählen.')
   q("INSERT INTO profile(member,info,photo) VALUES(?,?,COALESCE(?,'')) ON CONFLICT(member) DO UPDATE SET info=excluded.info,photo=COALESCE(?,profile.photo)").run(id,JSON.stringify(info),photo??null,photo??null)
   return json({ok:true})
 }
}
module.exports=profiles
