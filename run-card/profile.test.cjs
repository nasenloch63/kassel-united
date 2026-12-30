const test=require('node:test')
const assert=require('node:assert/strict')
const mail=require('nodemailer')
const app=require('./server.cjs')
test('Profile, email confirmation, reset lifetime and session invalidation',async t=>{
  let time=Date.now(),out=[]
  process.env.SMTP_HOST='localhost'
  process.env.SMTP_PASS='local'
  t.mock.method(mail,'createTransport',()=>({sendMail:async m=>out.push(m)}))
  const origin='http://127.0.0.1:3498'
  const server=app({origin,file:':memory:',admin:'local-testing-only',now:()=>time})
  await new Promise(resolve=>server.listen(3498,'127.0.0.1',resolve))
  t.after(()=>server.close())
  let cookie=''
  async function call(path,body,status=200){
    const res=await fetch(origin+'/stempelkarte/api/'+path,{method:body?'POST':'GET',headers:{origin,cookie,'content-type':'application/json'},body:JSON.stringify(body)})
    const data=await res.json()
    assert.equal(res.status,status,path+': '+data.error)
    cookie=res.headers.get('set-cookie')?.split(';')[0]||cookie
    return data
  }
  const login={alias:'example',password:'ExamplePass123'},email='example@example.org'
  await call('register',login)
  const initial=(await call('card')).code
  await call('profile',{group:'Schnelle Gruppe',city:'Kassel',instagram:'https://instagram.com/example'})
  assert.equal((await call('me')).info.city,'Kassel')
  const before=(await call('me')).info
  await call('profile',{linktree:'example.org',photo:'data:image/jpeg;base64,/9j/AAAA'})
  const saved=await call('me')
  assert.deepEqual(saved.info,{...before,linktree:'https://example.org/'})
  await call('profile',{instagram:'https://example.org/a'},400)
  await call('profile',{city:''})
  const updated=await call('me')
  assert.deepEqual(updated.info,{...saved.info,city:''})
  assert.equal(updated.photo,saved.photo)
  await call('verify',{email,password:login.password})
  const token=()=>out.at(-1).text.match(/=([a-f0-9]{64})/)[1]
  assert.equal((await call('me')).email,null)
  await call('confirm',{token:token(),password:login.password})
  time+=61000
  await call('forgot',{alias:login.alias,email})
  const reset={token:token(),password:'NewExample123'}
  time+=1801000
  await call('reset',reset,400)
  await call('forgot',{alias:login.alias,email})
  reset.token=token()
  await call('reset',reset)
  await call('reset',reset,400)
  await call('me',undefined,401)
  await call('login',login,401)
  await call('login',{...login,password:reset.password})
  assert.equal((await call('card')).code,initial)
})
