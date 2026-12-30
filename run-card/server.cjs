const fs = require('node:fs')
const path = require('node:path')
const http = require('node:http')
const { randomBytes, randomUUID, scrypt, timingSafeEqual, createHash } = require('node:crypto')
const derive = require('node:util').promisify(scrypt)
const wallet=require('./wallet.cjs')
const qr = require('qrcode')
const open = require('./db.cjs')
const program = 'kassel-united'
const base = '/stempelkarte/'
const uid = () => randomBytes(32).toString('hex')
const hash = text => createHash('sha256').update(text).digest('hex')
const berlin = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' })
const types = {
 '.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript',
 '.ttf':'font/ttf','.webmanifest':'application/manifest+json','.png':'image/png',
 '.jpg':'image/jpeg','.webp':'image/webp','.mp4':'video/mp4','.svg':'image/svg+xml',
}
function app({file, admin, origin, website, api, now = Date.now}) {
 const url = new URL(origin)
 const local = ['127.0.0.1','localhost'].includes(url.hostname)
 if (!local && url.protocol !== 'https:') throw Error('HTTPS erforderlich')
 if (!admin || admin.length < 16) throw Error('Admin-Zugang fehlt')
 const store = open(file)
 const db = store.sql
 const query = sql => db.prepare(sql)
 db.exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; ' +
   'CREATE TABLE IF NOT EXISTS credential(member TEXT PRIMARY KEY REFERENCES member, salt TEXT NOT NULL, secret BLOB NOT NULL);' +
   'CREATE TABLE IF NOT EXISTS session(token TEXT PRIMARY KEY, member TEXT NOT NULL, expires INTEGER NOT NULL);' +
   'CREATE TABLE IF NOT EXISTS ticket(member TEXT PRIMARY KEY REFERENCES member, code TEXT UNIQUE NOT NULL, expires INTEGER NOT NULL);')
 // Keep both scanners compatible without reviving old temporary codes.
 const permanent=Number.MAX_SAFE_INTEGER
 function assignCard(id){
   for(let i=0;i<8;i++){
     const code=randomBytes(5).toString('hex').toUpperCase()
     if(query('UPDATE OR IGNORE ticket SET code=?,expires=? WHERE member=? AND expires<>? AND code<>?').run(code,permanent,id,permanent,code).changes ||
        query('INSERT OR IGNORE INTO ticket VALUES(?,?,?)').run(id,code,permanent).changes) return
   }
   throw Error('Kartencode konnte nicht vergeben werden')
 }
 db.exec('BEGIN IMMEDIATE')
 try {
   for(const {id} of query('SELECT m.id FROM member m LEFT JOIN ticket k ON k.member=m.id WHERE m.program=? AND (k.expires IS NULL OR k.expires<>?)').all(program,permanent)) assignCard(id)
   db.exec('COMMIT')
 } catch(e){db.exec('ROLLBACK');throw e}
 const profile=require('./profile.cjs')(db,origin,now)
 const attempts = new Map()
 const server = http.createServer(async(req,res) => {
   const send = (status,type,body) => {
     res.writeHead(status,{'Content-Type':type, 'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
       'X-Frame-Options':'DENY','Referrer-Policy':'no-referrer'})
     res.end(body)
   }
   const json = (body,status=200)=>send(status,'application/json',JSON.stringify(body))
   const fail = (message,status=400)=>json({error:message},status)
   if (api && req.url.startsWith('/api/')) return api(req,res)
   if (req.headers.host !== url.host) return fail('Unbekannter Host',403)
   const route = new URL(req.url,origin).pathname
   if (api && route === base+'api/run-register') return api(req,res)
   if (api && [base+'admin',base+'admin/'].includes(route)) {
     res.writeHead(302,{Location:'/admin#runs'}); return res.end()
   }
   if (api && route.startsWith(base+'api/admin/')) return fail('Bitte das gemeinsame Dashboard öffnen.',403)
   const post = req.method === 'POST'
   if (route === '/stempelkarte' || route === base+'admin') {
     res.writeHead(308,{Location:route+'/'}); return res.end()
   }
   if (!route.startsWith(base)) {
     // Serve the public Kassel United checkout only for the loopback preview.
     if (local && website && req.method==='GET') {
       const name = route === '/' ? 'index.html' : route.slice(1)
       const target = path.resolve(website, path.extname(name) ? name : name+'.html')
       const type = types[path.extname(target)]
       if (type && target.startsWith(path.resolve(website)+path.sep) && fs.existsSync(target)) {
         res.writeHead(200,{'Content-Type':type})
         return fs.createReadStream(target).on('error',()=>res.destroy()).pipe(res)
       }
     }
     return fail('Nicht gefunden',404)
   }
   res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data:; media-src 'self' blob:; frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'")
   res.setHeader('Permissions-Policy','camera=(self), microphone=(), geolocation=()')
   const name = route.slice(base.length)
   try {
     if (!post && !['GET','HEAD'].includes(req.method)) return fail('Methode nicht erlaubt',405)
     if (!post && !name.startsWith('api/')) {
       const asset = name === '' || name === 'admin/' ? 'index.html' : name
       const type = types[path.extname(asset)]
       if (!type || !/^[\w.-]+$/.test(asset)) return fail('Nicht gefunden',404)
       const target = asset==='jsQR.js' ? require.resolve('jsqr') : path.join(__dirname,'web',asset)
       if (!fs.existsSync(target)) return fail('Nicht gefunden',404)
       return send(200,type,fs.readFileSync(target))
     }
     let data = {}
     if (post) {
       if (req.headers.origin!==origin || req.headers['content-type']!=='application/json') return fail('Anfrage abgelehnt',403)
       let raw=''
       req.setEncoding('utf8')
       for await(const part of req){ raw+=part; if(raw.length>(name==='api/profile'?155000:2048)) return fail('Anfrage zu groß',413) }
       try { data=JSON.parse(raw) } catch {return fail('Ungültige Eingabe')}
       if (!data || typeof data!=='object') return fail('Ungültige Eingabe')
     }
     const staff = name.startsWith('api/admin/')
     const key = staff ? 'ku_staff' : 'ku_card'
     const token = (req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(key+'='))?.split('=')[1]||''
     const t = now()
     const day = berlin.format(t)
     const cookie = (val,seconds)=>res.setHeader('Set-Cookie',key+'='+val+'; Path='+base+'; HttpOnly; SameSite=Lax; Max-Age='+seconds+(local?'':'; Secure'))
     function authorize(id) {
       const value = uid(), seconds = staff ? 8*3600 : 30*86400
       query('DELETE FROM session WHERE expires<=? OR token=?').run(t,hash(token))
       query('INSERT INTO session VALUES(?,?,?)').run(hash(value),id,t+seconds*1000)
       cookie(value,seconds)
       return json({ok:true})
     }
     const login = ['api/forgot','api/confirm','api/reset','api/verify','api/login','api/register','api/admin/login'].includes(name)
     if (post && login) {
       if(attempts.size>500) for(const [k,v] of attempts) if(v.end<=t)attempts.delete(k)
       const ip = req.headers['x-real-ip'] || req.socket.remoteAddress
       const count = attempts.get(ip)
       if (count?.end>t && count.n>=15) return fail('Zu viele Versuche. Bitte später erneut versuchen.',429)
       attempts.set(ip, count?.end>t ? {n:count.n+1,end:count.end} : {n:1,end:t+60000})
       if(['api/forgot','api/confirm','api/reset'].includes(name))return await profile({name,data,json,fail,derive,uid})
       if(name!=='api/verify'){
       const pass = typeof data.password==='string' ? data.password : ''
       const denied = ()=>fail('Zugangsdaten stimmen nicht.',401)
       if (staff) {
         if (!timingSafeEqual(Buffer.from(hash(pass)),Buffer.from(hash(admin)))) return denied()
         return authorize('admin')
       }
       const alias = String(data.alias||'').trim().toLowerCase()
       if (!/^[a-z0-9_-]{2,24}$/.test(alias)) return fail('Laufname mit 2 bis 24 Zeichen wählen. Erlaubt sind a–z, Zahlen, _ und -.')
       if (pass.length<10 || pass.length>128) return fail('Bitte 10 bis 128 Zeichen als Passwort verwenden.')
       const member = query('SELECT m.id,c.salt,c.secret FROM member m JOIN credential c ON m.id=c.member WHERE program=? AND alias=?').get(program,alias)
       const salt = member?.salt || uid()
       const secret = await derive(pass,salt,64,{N:32768,r:8,p:1,maxmem:64*1024*1024})
       if(name==='api/login') {
         if(!member || !timingSafeEqual(secret,member.secret) || !query('SELECT 1 FROM credential WHERE member=? AND salt=?').get(member.id,salt)) return denied()
         return authorize(member.id)
       }
       const id=randomUUID()
       db.exec('BEGIN IMMEDIATE')
       try {
         if (!query('INSERT OR IGNORE INTO member VALUES(?,?,?)').run(id,program,alias).changes) {
           db.exec('ROLLBACK')
           return fail('Dieser Laufname ist vergeben. Bitte anmelden oder einen anderen wählen.',409)
         }
         assignCard(id)
         query('INSERT INTO credential VALUES(?,?,?)').run(id,salt,secret)
         query('INSERT INTO profile(member,created) VALUES(?,?)').run(id,new Date(t).toISOString())
         db.exec('COMMIT')
       } catch(e) { db.exec('ROLLBACK'); throw e }
       return authorize(id)
       }
     }
     const id = query('SELECT member FROM session WHERE token=? AND expires>?').get(hash(token),t)?.member
     if (!id || staff !== (id==='admin')) return fail('Bitte neu anmelden.',401)
     if(!staff && (post?['api/verify','api/profile'].includes(name):name==='api/me'))return await profile({name,data,id,json,fail,derive,uid})
     if (post && name===(staff?'api/admin/logout':'api/logout')) {
       query('DELETE FROM session WHERE token=?').run(hash(token)); cookie('',0); return json({ok:true})
     }
     if (!post && ['api/card','api/apple','api/google'].includes(name)) {
       const {alias}=query('SELECT alias FROM member WHERE id=? AND program=?').get(id,program)
       const days=query('SELECT day FROM stamp s JOIN run r ON s.run=r.id WHERE member=? ORDER BY day DESC').all(id).map(row=>row.day)
       const lookup=query('SELECT code FROM ticket WHERE member=?')
       let ticket=lookup.get(id)
       if(!ticket){assignCard(id);ticket=lookup.get(id)}
       // Old web clients use expires as a refresh timer. It does not expire the code.
       if(name!=='api/card'){
         const provider=name.slice(4)
         if(!wallet.available()[provider]) return fail('Wallet noch nicht eingerichtet.',503)
         try {
           const result=wallet.issue(provider,{id,alias,code:ticket.code,count:days.length,origin})
           if(provider==='google'){
             res.writeHead(303,{'Location':result,'Cache-Control':'no-store','Referrer-Policy':'no-referrer'})
             return res.end()
           }
           res.setHeader('Content-Disposition','attachment; filename="Kassel-United.pkpass"')
           return send(200,'application/vnd.apple.pkpass',result)
         } catch {return fail('Wallet konnte nicht erstellt werden.',503)}
       }
       const runs=query('SELECT day FROM run WHERE program=? AND day<=? ORDER BY day DESC').all(program,day).map(r=>r.day)
       return json({alias,days,runs,wallet:wallet.available(),day,...ticket,expires:t+86400000,qr:await qr.toDataURL('KU:'+ticket.code,{width:384,margin:4,errorCorrectionLevel:'M'})})
     }
     if (!post && name==='api/admin/today') {
       const rows=query('SELECT alias,created FROM stamp s JOIN member m ON s.member=m.id JOIN run r ON s.run=r.id WHERE r.program=? AND day=? ORDER BY s.rowid DESC').all(program,day)
       return json({day,rows})
     }
     if (post && ['api/admin/check','api/admin/stamp'].includes(name)) {
       const code = String(data.code||'').toUpperCase().replace(/^KU:/,'').replace(/[\s-]/g,'')
       const runner = query('SELECT m.id,m.alias FROM member m JOIN ticket k ON k.member=m.id WHERE code=? AND expires>? AND program=?').get(code,t,program)
       if(!runner) return fail('Code ungültig oder abgelaufen. Karte aktualisieren und neu scannen.',404)
       const stamped=!!query('SELECT 1 FROM stamp s JOIN run r ON s.run=r.id WHERE member=? AND day=?').get(runner.id,day)
       if (name==='api/admin/check') return json({alias:runner.alias,stamped,day})
       if(data.day!==day || data.alias!==runner.alias) return fail('Karte erneut prüfen.',409)
       const added=store.stamp(program,runner.id,day)
       return json({alias:runner.alias,added:!!added,day})
     }
     return fail('Nicht gefunden',404)
   } catch { return fail('Anfrage fehlgeschlagen. Bitte erneut versuchen.',500) }
 })
 server.on('close',()=>store.close())
 return server
}
module.exports = app
if (require.main===module) {
 const port = Number(process.env.PORT||3422)
 const origin = process.env.KU_ORIGIN || 'http://127.0.0.1:'+port
 const local = origin==='http://127.0.0.1:'+port
 const folder=process.env.KU_DATA || path.join(process.env.LOCALAPPDATA||require('node:os').homedir(),'NaserWalletDemo')
 fs.mkdirSync(folder,{recursive:true})
 let admin = process.env.KU_ADMIN_PASSWORD
 if(!admin && (local || folder==="/data")) {
   const file=path.join(folder,local?'admin-local.txt':'admin.txt')
   if(!fs.existsSync(file)) fs.writeFileSync(file,randomBytes(18).toString('base64url'),{flag:'wx',mode:0o600})
   admin=fs.readFileSync(file,'utf8').trim()
 }
 const website=path.join(__dirname,'..','kassel united','website')
 app({file:path.join(folder,'run-card.sqlite'),admin,origin,website}).listen(port,'127.0.0.1',
   ()=>console.log('Kassel United '+origin+base))
}

