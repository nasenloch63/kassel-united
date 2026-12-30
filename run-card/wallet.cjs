const fs = require('node:fs')
const path = require('node:path')
const {sign,createHash}=require('node:crypto')
const env=process.env
function available(){
  const file=p=>!!p && fs.existsSync(p)
  return {
    apple:!!(env.KU_PASS_TYPE_ID && env.KU_TEAM_ID && [env.KU_WWDR,env.KU_PASS_CERT,env.KU_PASS_KEY].every(file)),
    google:!!(env.KU_GOOGLE_CLASS_ID && file(env.KU_GOOGLE_CREDENTIALS))
  }
}
function issue(provider,{id,alias,count,origin,code}){
  const serial=createHash('sha256').update('ku-wallet:'+id).digest('hex').slice(0,32)
  const link=origin+'/stempelkarte/?login'
  if(provider==='apple'){
    const {PKPass}=require('passkit-generator')
    const icon=fs.readFileSync(path.join(__dirname,'web/icon-180.png'))
    const pass=new PKPass({'icon.png':icon,'icon@2x.png':icon,'icon@3x.png':icon},{
      wwdr:fs.readFileSync(env.KU_WWDR),signerCert:fs.readFileSync(env.KU_PASS_CERT),
      signerKey:fs.readFileSync(env.KU_PASS_KEY),signerKeyPassphrase:env.KU_PASS_KEY_PASSWORD
    },{passTypeIdentifier:env.KU_PASS_TYPE_ID,teamIdentifier:env.KU_TEAM_ID,serialNumber:serial,
      organizationName:'Kassel United',description:'Kassel United – Stempelkarte',logoText:'Kassel United',
      backgroundColor:'rgb(17,17,17)',foregroundColor:'rgb(255,255,255)',labelColor:'rgb(211,211,211)'})
    pass.type='generic'
    pass.primaryFields.push({key:'name',label:'Laufname',value:'@'+alias})
    pass.secondaryFields.push({key:'runs',label:'Stempel beim Speichern',value:String(count)})
    pass.backFields.push({key:'live',label:'Aktuelle Stempel und QR-Code',value:link,attributedValue:'<a href="'+link+'">Stempelkarte öffnen</a>'})
    return pass.getAsBuffer()
  }
  const credentials=JSON.parse(fs.readFileSync(env.KU_GOOGLE_CREDENTIALS,'utf8'))
  const classId=env.KU_GOOGLE_CLASS_ID
  const label=value=>({defaultValue:{language:'de-DE',value}})
  const object={id:classId.split('.')[0]+'.ku_'+serial,classId,state:'ACTIVE',
    hexBackgroundColor:'#111111',cardTitle:label('Kassel United'),header:label('@'+alias),
    barcode:{type:'QR_CODE',value:'KU:'+code,alternateText:code},
    logo:{sourceUri:{uri:origin+'/stempelkarte/icon-512.png'}},
    linksModuleData:{uris:[{id:'card',uri:link,description:'Aktuellen Stempelstand ansehen'}]}}
  const encode=data=>Buffer.from(JSON.stringify(data)).toString('base64url')
  const token=encode({alg:'RS256',typ:'JWT'})+'.'+encode({iss:credentials.client_email,aud:'google',
    typ:'savetowallet',iat:Math.floor(Date.now()/1000),origins:[new URL(origin).hostname],payload:{genericClasses:[{id:classId}],genericObjects:[object]}})
  return 'https://pay.google.com/gp/v/save/'+token+'.'+sign('RSA-SHA256',Buffer.from(token),credentials.private_key).toString('base64url')
}
// Demo accounts can test the authenticated save URL before Google grants publishing access.
function visible(){
  const flags=available()
  if(flags.google && env.KU_GOOGLE_PUBLIC!=='true') flags.google=false
  return flags
}
module.exports={available,visible,issue}
