const test = require('node:test')
const assert = require('node:assert/strict')
const app = require('./server.cjs')
const crypto = require('node:crypto')
test('Registration, isolation, staff check-in, expiry and Berlin midnight', async t=>{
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
  await call('admin/check',id,team,404)
  now+=7200000
  const next=(await call('card',null,a)).data
  assert.notEqual(next.code,card.code)
  assert.equal(next.day,'2026-12-21')
  assert.ok((await call('admin/stamp',{alias:next.alias,code:next.code,day:next.day},team)).data.added)
  await call('logout',{},a)
  await call('card',null,a,401)
  const again=(await call('login',login)).session
  assert.equal((await call('card',null,again)).data.days.length,2)
  await call('admin/logout',{},team)
  await call('admin/today',null,team,401)
})
