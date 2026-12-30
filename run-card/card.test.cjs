const test = require('node:test')
const assert = require('node:assert/strict')
const app = require('./server.cjs')
const crypto = require('node:crypto')
test('Registration, isolation, staff check-in, persistent code and Berlin midnight', async t=>{
  const origin='http://127.0.0.1:3499'
  const admin=crypto.randomBytes(20).toString('hex')
  let now=Date.parse('2026-12-20T21:00:00Z')
  const server=app({origin,file:':memory:',admin,now:()=>now})
  await new Promise(resolve=>server.listen(3499,'127.0.0.1',resolve))
  t.after(()=>server.close())
  async function call(path,body,session='',expected=200,from=origin) {
    const res=await fetch(origin+'/stempelkarte/api/'+path,{method:body?'POST':'GET',headers:{cookie:session,origin:from,'content-type':'application/json'},body:body?JSON.stringify(body):undefined})
    assert.equal(res.status,expected,path)
    return {data:await res.json(),session:res.headers.get('set-cookie')?.split(';')[0]}
  }
  const login={alias:'kira',password:'only for test runner'}
  await call('register',login,'',403,'http://example.org')
  const a=(await call('register',login)).session
  await call('register',login,'',409)
  const b=(await call('register',{...login,alias:'kim'})).session
  await call('login',{...login,password:'incorrect password'},'',401)
  const card=(await call('card',null,a)).data
  assert.ok(card.qr.startsWith('data:image/png;base64,'))
  assert.notEqual(card.code,(await call('card',null,b)).data.code)
  await call('admin/today',null,a,401)
  await call('admin/stamp',{code:card.code},a,401)
  await call('admin/login',{password:'wrong'},'',401)
  const team=(await call('admin/login',{password:admin})).session
  await call('card',null,team,401)
  await call('apple',null,'',401)
  await call('google',null,'',401)
  const id={code:'KU:'+card.code}
  const checked=(await call('admin/check',id,team)).data
  const stamp={...id,...checked}
  await call('admin/stamp',{...stamp,day:'2026-12-04'},team,409)
  const results=await Promise.all([call('admin/stamp',stamp,team),call('admin/stamp',stamp,team)])
  const other=(await call('card',null,b)).data
  assert.deepEqual(other.runs,['2026-12-20'])
  assert.deepEqual(other.days,[])
  assert.deepEqual((await call('card',null,a)).data.days,['2026-12-20'])
  assert.equal(results.filter(r=>r.data.added).length,1)
  assert.equal((await call('admin/today',null,team)).data.rows.length,1)
  assert.deepEqual((await call('card',null,b)).data.days,[])
  now+=190000
  await call('admin/check',id,team,200)
  now+=7200000
  const next=(await call('card',null,a)).data
  assert.equal(next.code,card.code)
  assert.equal(next.day,'2026-12-21')
  assert.ok((await call('admin/stamp',{alias:next.alias,code:next.code,day:next.day},team)).data.added)
  await call('logout',{},a)
  await call('card',null,a,401)
  const again=(await call('login',login)).session
  assert.equal((await call('card',null,again)).data.days.length,2)
  assert.equal((await call('card',null,again)).data.code,card.code)
  await call('admin/logout',{},team)
  await call('admin/today',null,team,401)
})

test('Legacy cards migrate once and keep stamps across restarts',async t=>{
  const fs=require('node:fs'),path=require('node:path')
  const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'ku-test-'))
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
  const file=path.join(dir,'test.sqlite')
  const open=require('./db.cjs')
  const store=open(file)
  const id=store.add('kassel-united','test')
  store.add('kassel-united','second')
  store.stamp('kassel-united',id,'2026-12-20')
  store.sql.exec('CREATE TABLE ticket(member TEXT PRIMARY KEY, code TEXT UNIQUE NOT NULL, expires INTEGER NOT NULL)')
  store.sql.prepare('INSERT INTO ticket VALUES(?,?,?)').run(id,'AB12345678',Date.now()+180000)
  store.close()
  async function restart(){
    const server=app({file,origin:'http://localhost',admin:crypto.randomUUID()})
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
    await new Promise(resolve=>server.close(resolve))
    const db=open(file)
    try{
      assert.equal(db.sql.prepare('SELECT count(*) n FROM stamp').get().n,1)
      return db.sql.prepare('SELECT code FROM ticket ORDER BY member').all().map(row=>row.code)
    }finally{db.close()}
  }
  const codes=await restart()
  assert.equal(new Set(codes).size,2)
  assert.ok(!codes.includes('AB12345678'))
  assert.deepEqual(await restart(),codes)
})

test('Google Wallet uses the web scanner format and one object per member',t=>{
  const fs=require('node:fs'),wallet=require('./wallet.cjs')
  const key=crypto.generateKeyPairSync('rsa',{modulusLength:2048}).privateKey.export({format:'pem',type:'pkcs8'})
  t.mock.method(fs,'readFileSync',()=>JSON.stringify({client_email:'test@example.invalid',private_key:key}))
  const old={...process.env}
  t.after(()=>{process.env=old})
  process.env.KU_GOOGLE_CLASS_ID='123.test'
  t.mock.method(fs,'existsSync',()=>true)
  process.env.KU_GOOGLE_CREDENTIALS=__filename
  delete process.env.KU_GOOGLE_PUBLIC
  assert.equal(wallet.available().google,true)
  assert.equal(wallet.visible().google,false)
  process.env.KU_GOOGLE_PUBLIC='true'
  assert.equal(wallet.visible().google,true)
  const pass=count=>{
    const url=wallet.issue('google',{id:'demo',alias:'test',code:'AB12345678',origin:'https://kassel-united.de',count})
    return JSON.parse(Buffer.from(url.split('/').pop().split('.')[1],'base64url')).payload.genericObjects[0]
  }
  assert.equal(pass(1).barcode.value,'KU:AB12345678')
  assert.equal(pass(1).id,pass(2).id)
})
