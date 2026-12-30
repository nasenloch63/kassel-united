const $ = id => document.getElementById(id)
const admin = location.pathname === '/stempelkarte/admin/'
const endpoint = '/stempelkarte/api/' + (admin ? 'admin/' : '')
const date = new Intl.DateTimeFormat('de-DE',{dateStyle:'long', timeZone:'Europe/Berlin'})
const clock = new Intl.DateTimeFormat('de-DE',{timeStyle:'short', timeZone:'Europe/Berlin'})
const startRegistration = !admin && !new URLSearchParams(location.search).has("login")
let register = startRegistration, current, stream, timer, ticket, generation = 0
const statusText = message => { $('status').textContent = message }
function screen(name) {
  for (const id of ['access','account','admin']) $(id).hidden = id !== name
  $('logout').hidden = name==='access'
}
async function request(action, data) {
  const response = await fetch(endpoint+action,data ? {
    method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(data)
  } : {cache:'no-store'})
  const result = await response.json()
  if (!response.ok) {
    if (response.status===401 && action!=='login') signout()
    throw Error(result.error||'Bitte später erneut versuchen.')
  }
  return result
}
function showAuth() {
  $('authTitle').textContent=admin?'Team-Login':register?'Deine Laufkarte':'Willkommen zurück'
  $('guide').textContent=admin?'Melde dich für den Check-in an.':register?
    'Wähle einen Laufnamen und ein Passwort. Zeig uns nach dem Lauf deinen QR-Code und wir stempeln deine Karte vor Ort.':
    'Melde dich mit deinem Laufnamen und Passwort an, um deine Läufe und Stempel zu sehen.'
  $('runner').hidden=admin
  $('auth').elements.alias.disabled=admin
  $('auth').elements.password.autocomplete=register?'new-password':'current-password'
  $('passwordLabel').textContent=admin?'Team-Passwort':'Passwort'
  $('submit').textContent=register?'Karte erstellen':'Anmelden'
  $('switch').hidden=admin
  $('switch').textContent=register?'Ich habe eine Karte · Anmelden':'Neu dabei? Karte erstellen'
  screen('access')
}
if (admin) {
  $('other').href='/stempelkarte/'
  $('other').textContent='Zur Laufkarte'
  document.title='Team · Kassel United'
}
$('switch').onclick=()=>{register=!register;statusText('');showAuth()}
function signout() {
  $('profile').reset(); $('verify').reset(); $('avatar').hidden=true; $('avatar').removeAttribute('src')
  $('myName').textContent=''; $('emailState').textContent=''; profileLoaded=false; photo=undefined; baseline=null; processing=false; profileNote().textContent=''; $('profile').inert=false
  $('profileBox').open=false; $('emailBox').open=false
  const initial = generation===0 && $('account').hidden && $('admin').hidden
  generation++
  clearInterval(timer); timer=null; stopScan()
  current=null; ticket=null
  $('qr').removeAttribute('src')
  $('confirm').hidden=true
  $('check').reset()
  $('recent').replaceChildren()
  $('days').replaceChildren()
  register=initial && startRegistration; showAuth()
}
$('logout').onclick=async()=>{
  try { await request('logout',{}); signout(); statusText('Abgemeldet.') }
  catch { statusText('Abmeldung fehlgeschlagen. Verbindung prüfen.') }
}
$('auth').onsubmit=async e=>{
  e.preventDefault()
  $('submit').disabled=true
  try {
    await request(register?'register':'login',Object.fromEntries(new FormData(e.target)))
    e.target.reset(); statusText(''); await refresh()
  } catch(error) { statusText(error.message) }
  finally { $('submit').disabled=false }
}
function item(text,info) {
  const li=document.createElement('li'), detail=document.createElement('span')
  li.textContent=text;detail.textContent=info;li.append(detail);return li
}
function renderCard(card) {
  screen('account')
  if(!profileLoaded)loadProfile()
  const count=card.days.length, start=count?Math.floor((count-1)/10)*10:0
  $('alias').textContent='@'+card.alias
  $('count').textContent=count
  $('unit').textContent=count===1?'Run':'Runs'
  $('dots').replaceChildren(...Array.from({length:10},(_,i)=>{
    const dot=document.createElement('span')
    const done=start+i<count
    dot.className=done?'done':''
    dot.textContent=done?'✓':start+i+1
    return dot
  }))
  $('state').textContent=card.days.includes(card.day)?'Heute gestempelt ✓':'Bereit zum Scannen'
  const runs=card.runs||card.days
  const attended=new Set(card.days)
  $('days').replaceChildren(...runs.map(d=>{
    const checked=attended.has(d)
    const row=item(date.format(new Date(d)),checked?'✓ Dabei':d===card.day?'Check-in offen':'Kein Check-in')
    row.classList.toggle('checked',checked)
    return row
  }))
  if(!runs.length) $('days').append(item('Noch keine Läufe erfasst.',''))
  for(const key of ['apple','google']) $(key).hidden=!card.wallet?.[key]
  $('wallet').hidden=!card.wallet?.apple && !card.wallet?.google
  if(ticket!==card.code) {
    ticket=card.code
    $('qr').src=card.qr
  }
  $('qr').hidden=false
  $('code').textContent=card.code.slice(0,5)+' '+card.code.slice(5)
  $('expires').textContent='Dein persönlicher Kartencode'
}
function renderTeam(data) {
  screen('admin')
  $('today').textContent='Kassel United · '+date.format(new Date(data.day))
  $('total').textContent=data.rows.length
  $('recent').replaceChildren(...data.rows.map(r=>item('@'+r.alias,clock.format(new Date(r.created.replace(' ','T')+'Z')))))
}
async function refresh() {
  if(!$('finish').hidden)return
  const version=generation
  try {
    const data=await request(admin?'today':'card')
    if(version!==generation) return
    if(admin) renderTeam(data)
    else renderCard(data)
    if (!timer) timer=setInterval(()=>{if(!document.hidden)refresh()},8000)
    if ($('status').textContent.startsWith('Keine Verbindung')) statusText('')
  } catch {
    if(version===generation) {
      statusText('Keine Verbindung. Bitte erneut versuchen.')
      if($('account').hidden && $('admin').hidden) showAuth()
    }
  }
}
$('refresh').onclick=refresh
document.addEventListener('visibilitychange',()=>{
  if(document.hidden) stopScan()
  else if($('access').hidden) refresh()
})
addEventListener('pagehide',stopScan)
addEventListener('pageshow',e=>{ if(e.persisted) refresh() })
async function check(code) {
  stopScan()
  current=null; $('confirm').hidden=true
  try {
    const found=await request('check',{code})
    current={...found,code}
    $('who').textContent='@'+found.alias
    $('give').disabled=found.stamped
    $('give').textContent=found.stamped?'Heute schon gestempelt':'Stempel vergeben'
    $('confirm').hidden=false
    statusText('')
    $('confirm').scrollIntoView({block:'nearest'})
  }catch(error){statusText(error.message)}
}
$('check').onsubmit=e=>{e.preventDefault();check(e.target.elements.code.value)}
$('check').oninput=()=>{current=null;$('confirm').hidden=true}
$('give').onclick=async()=>{
  if(!current)return
  $('give').disabled=true
  try {
    const data=await request('stamp',current)
    statusText('@'+data.alias+(data.added?' · Stempel vergeben ✓':' · Heute schon gestempelt'))
    $('confirm').hidden=true; $('check').reset();current=null
    await refresh()
  } catch(error){statusText(error.message);$('give').disabled=false}
}
function stopScan() {
  stream?.getTracks().forEach(track=>track.stop())
  stream=null
  $('scanner').srcObject=null; $('scanner').hidden=true
  $('scan').textContent='QR-Code scannen'
}
async function loadScanner() {
  if(window.jsQR)return
  await new Promise((resolve,reject)=>{
    const script=document.createElement('script')
    script.src='jsQR.js'; script.onload=resolve;script.onerror=reject;document.head.append(script)
  })
}
$('scan').onclick=async()=>{
  if(stream) return stopScan()
  const video=$('scanner')
  $('confirm').hidden=true;current=null;statusText('')
  $('scan').disabled=true
  try {
    await loadScanner()
    stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false})
    if(document.hidden || $('admin').hidden) return stopScan()
    video.hidden=false; video.srcObject=stream
    await video.play()
    $('scan').textContent='Kamera schließen'
    const canvas=document.createElement('canvas'), ctx=canvas.getContext('2d',{willReadFrequently:true})
    const capture=stream
    function scan() {
      if(!stream || stream!==capture) return
      if(video.readyState>=2 && video.videoWidth){
        const scale=Math.min(1,720/Math.max(video.videoWidth,video.videoHeight))
        canvas.width=video.videoWidth*scale; canvas.height=video.videoHeight*scale
        ctx.drawImage(video,0,0,canvas.width,canvas.height)
        const result=window.jsQR(ctx.getImageData(0,0,canvas.width,canvas.height).data,canvas.width,canvas.height)
        if(result && /^KU:[0-9A-F]{10}$/.test(result.data))return check(result.data)
      }
      setTimeout(scan,150)
    }
    scan()
  } catch {stopScan();statusText('Kamera nicht verfügbar. Gib den Code unter dem QR-Code ein.')}
  finally {$('scan').disabled=false}
}
addEventListener('beforeinstallprompt',event=>{
  event.preventDefault()
  $('install').hidden=false
  $('install').onclick=async()=>{await event.prompt();$('install').hidden=true}
})
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/stempelkarte/sw.js').catch(()=>{})
let profileLoaded=false,photo,baseline=null,processing=false
const profileNote=()=>$('profile').querySelector('[role=status]')
$('profile').addEventListener('input',()=>{profileNote().textContent=''})
function preview(src){
  $('avatar').hidden=!src
  if(src)$('avatar').src=src
  else $('avatar').removeAttribute('src')
}
async function loadProfile(){
  const version=generation
  profileLoaded=true
  $('profile').inert=true
  try{
    const p=await request('me')
    if(version!==generation)return
    for(const k of Object.keys(Object.fromEntries(new FormData($('profile'))))) $('profile').elements[k].value=p.info[k]??''
    baseline=Object.fromEntries(new FormData($('profile')))
    profileNote().textContent=''
    $('picture').value=''
    $('myName').textContent=[p.info.display,p.info.group].filter(Boolean).join(' · ')
    preview(p.photo)
    $('emailState').textContent=(p.email?'Bestätigt · '+p.email:'Noch keine bestätigte Adresse.')+(p.smtp?'':' Mailversand noch nicht eingerichtet.')
    $('verify').hidden=!p.smtp
    if(!p.email && p.smtp)$('emailBox').open=true
    return true
  }catch{
    if(version===generation){
      profileLoaded=false
      baseline=null
      profileNote().textContent='Profil konnte nicht geladen werden. Wir versuchen es erneut.'
    }
    return false
  }finally{if(version===generation)$('profile').inert=!baseline}
}
$('removePhoto').onclick=()=>{profileNote().textContent='';processing=false;photo='';$('picture').value='';preview('')}
$('picture').onchange=async()=>{
  const file=$('picture').files[0]
  processing=!!file
  if(!file)return
  const version=generation
  try{
    if(file.size>12000000)throw Error()
    const img=await createImageBitmap(file)
    if(version!==generation||file!==$('picture').files[0]){img.close();return}
    const c=document.createElement('canvas'),n=Math.min(img.width,img.height)
    c.width=c.height=256
    c.getContext('2d').drawImage(img,(img.width-n)/2,(img.height-n)/2,n,n,0,0,256,256)
    img.close();photo=c.toDataURL('image/jpeg',.8);preview(photo)
  }catch{if(version===generation)profileNote().textContent='Bitte ein JPG, PNG oder WebP bis 12 MB wählen.'}
  finally{if(version===generation&&file===$('picture').files[0])processing=false}
}
const [kind,token]=location.hash.slice(1).split('=')
for(const key of ['verify','forgot','finish','profile']){
  const form=$(key),note=document.createElement('p')
  note.setAttribute('role','status');form.append(note)
  form.onsubmit=async e=>{
    e.preventDefault()
    const version=generation
    const body=Object.fromEntries(new FormData(form))
    if(key==='profile'){
      if(!baseline||processing){note.textContent='Bitte warte, bis Profil und Foto geladen sind.';return}
      for(const field of Object.keys(body))if(body[field]===baseline[field])delete body[field]
      form.inert=true
    }
    const button=form.querySelector('button:not([type=button])')
    button.disabled=true;note.textContent=''
    try{
      if(key==='profile')body.photo=photo
      if(key==='finish')body.token=token
      await request(key==='finish'?kind:key,body)
      if(key==='finish'){
        $('finish').hidden=true;register=false;showAuth()
        statusText(kind==='reset'?'Passwort geändert. Bitte neu anmelden.':'E-Mail bestätigt. Bitte anmelden.')
        return
      }
      if(key==='profile'){if(version!==generation)return;photo=undefined;if(await loadProfile())note.textContent='Profil gespeichert.'}
      else {form.reset();note.textContent=key==='forgot'?'Wenn Laufname und bestätigte E-Mail zusammenpassen, erhältst du einen Link.':'Prüfe dein Postfach und bestätige deine Adresse.'}
    }catch(error){if(version===generation)note.textContent=error.message}
    finally{button.disabled=false;if(key==='profile'&&version===generation)form.inert=!baseline}
  }
}
if(['reset','confirm'].includes(kind)&&/^[a-f0-9]{64}$/.test(token)){
  history.replaceState(null,'',location.pathname)
  screen('access');$('access').hidden=true;$('finish').hidden=false
  $('finishTitle').textContent=kind==='reset'?'Passwort zurücksetzen':'E-Mail bestätigen'
  $('finishLabel').textContent=kind==='reset'?'Neues Passwort · mindestens 10 Zeichen':'Aktuelles Passwort'
  $('finish').elements.password.autocomplete=kind==='reset'?'new-password':'current-password'
}else refresh()
