// From the candidate checkout, check the built Worker or its deployed copy (--live).
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync as read,readdirSync as list} from 'node:fs'
import {relative,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {parseArgs} from 'node:util'

const {values:{live}}=parseArgs({options:{live:{type:'boolean'}}})
const origin='https://swing.tools-3e5.workers.dev', out='out/edge/'
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const local=file=>import(pathToFileURL(resolve(file)))
const {default:worker}=await local('worker/index.js')
const {identity,agree,context}=await local('src/delivery.js')
const config=JSON.parse(read('wrangler.jsonc','utf8').replace(/^\s*\/\/.*$/gm,''))
assert.equal(config.main,'worker/index.js')
assert.deepEqual(config.assets,{directory:'./out/edge',binding:'ASSETS',run_worker_first:true})

const fixed=['index.html','manifest.webmanifest','favicon.ico','apple-touch-icon.png','icon-192.png','icon-512.png','share.jpg']
const assets=list(out+'assets').map(name=>'assets/'+name)
const html=read(out+'index.html','utf8')
const client=assets.filter(f=>/\.(js|css)$/.test(f)).map(f=>read(out+f,'utf8')).join('\n')
assert(html.includes(read('LICENSE','utf8').trim()),'Missing game license')
for(const notice of ['USC Institute for Creative Technologies','NYC Open Data','CC BY 4.0','SIL OPEN FONT LICENSE'])
  assert(html.includes(notice),'Missing notice '+notice)
const image=origin+'/share.jpg?v='+sha(read('share/card.jpg')).slice(0,10)
assert(read(out+'share.jpg').equals(read('share/card.jpg')),'Wrong share card')
assert(html.includes('<link rel="canonical" href="'+origin+'/">')&&client.includes(origin),'Wrong game address')
for(const [name,value] of [['og:url',origin+'/'],['og:image',image],['twitter:image',image],['twitter:card','summary_large_image']])
  assert(html.includes('"'+name+'" content="'+value+'"'),'Wrong card tag '+name)
// The reserved player-name list still protects the original author's name.
const promo=/renderboy|earthtojake|swingverse\.app|discord\.gg|discord(?:app)?\.com\/invite|made-with|dawn-made|class=["']credit["']|code on github|get updates|twitter:(site|creator|player)/i
assert(!promo.test(html)&&!promo.test(client.replace('|earthtojake)$','')),'Promotional link or credit')
const raw=/\.(glb|gltf|fbx)\b|data:model\/|pack\.bin\b|people\/\w+\.bin\b/i
assert(!raw.test(html)&&!raw.test(client),'Direct model reference')

// The four private packs may only appear as Worker-controlled blocks.
const people=['kai.bin','nia.bin','tam.bin']
assert.deepEqual(list('out/people').sort(),people)
const blocks=[], fingerprints=[]
for(const file of ['pack.bin',...people.map(f=>'people/'+f)]){
  const bytes=read('out/'+file), slug=sha(bytes).slice(0,16), step=4*1024*1024
  assert(bytes.length>64,'Incomplete '+file)
  fingerprints.push(bytes.subarray(0,64))
  for(let offset=0;offset<bytes.length;offset+=step){
    const name='scene/'+slug+'-'+offset/step
    assert(client.includes('./'+name)&&read(out+name).equals(bytes.subarray(offset,offset+step)),'Wrong block '+name)
    blocks.push(name)
  }
}
assert.equal(new Set(blocks).size,blocks.length,'Duplicate scene pack')
const map=JSON.parse(read('data/island/index.json'))
const tiles=[map.files.base,map.files.far,...map.tiles.map(t=>t[2])]
assert(map.tiles.length,'Missing map tiles')
const island=['index.json','plan.json',...tiles].map(name=>'island/'+name)
for(const file of island){
  const bytes=read(out+file)
  assert(bytes.equals(read('data/'+file)),'Wrong map data '+file)
  if(file.endsWith('.bin'))assert(bytes.readUInt16BE()===0x1f8b&&file.endsWith('-'+sha(bytes).slice(0,10)+'.bin'),file)
}
for(const file of assets)assert(/^assets\/[\w-]+\.(js|css|woff2?|mp3|webp)$/.test(file),'Unexpected asset '+file)
// Vite copies the zoning table too, but it isn't on the Worker's public list.
assert(read(out+'island/zones.json').equals(read('data/island/zones.json')))
const files=new Set([...fixed,...assets,...blocks,...island,'island/zones.json'])
for(const entry of list(out,{recursive:true,withFileTypes:true})){
  if(entry.isDirectory())continue
  const file=relative(out,resolve(entry.parentPath,entry.name)).replaceAll('\\','/')
  assert(entry.isFile()&&files.delete(file),'Unexpected public file '+file)
}
assert.equal(files.size,0,'Missing files '+[...files])

const ASSETS={fetch(input){
  const {pathname}=new URL(input.url||input)
  return new Response(read(out+(pathname==='/'?'index.html':pathname.slice(1))))
}}
async function check(file,status=200,init={}){
  const url=origin+'/'+(file==='index.html'?'':file)
  const res=live?await fetch(url,{...init,redirect:'error',signal:AbortSignal.timeout(30000)}):
    await worker.fetch(new Request(url,init),{ASSETS})
  assert.equal(res.status,status,(init.method||'GET')+' '+url)
  return res
}
const sample=island.filter((_,i)=>i<4||i%100===0||i===island.length-1)
const checks=[...fixed,...assets,...sample]
for(let i=0;i<checks.length;i+=4)
  await Promise.all(checks.slice(i,i+4).map(async file=>{
    const res=await check(file)
    const data=Buffer.from(await res.arrayBuffer())
    assert(data.equals(read(out+file)),'Release mismatch '+file)
    assert(!fingerprints.some(header=>data.includes(header)),'Private pack in '+file)
  }))

for(const file of blocks){
  const tab=await identity()
  const post=from=>({method:'POST',body:tab.bytes,headers:{'Content-Length':'65',...from&&{Origin:from}}})
  for(const init of [{},{method:'HEAD'},post(),post('https://example.org')])await check(file,404,init)
  const res=await check(file,200,post(origin))
  assert.equal(res.headers.get('Cross-Origin-Resource-Policy'),'same-origin')
  assert.match(res.headers.get('Cache-Control'),/private,\s*no-store/)
  const body=Buffer.from(await res.arrayBuffer())
  const key=await agree(tab.privateKey,body.subarray(0,65),'decrypt')
  const plain=await crypto.subtle.decrypt(context('/'+file,body.subarray(65,77)),key,body.subarray(77))
  assert(Buffer.from(plain).equals(read(out+file)),'Wrong encrypted block '+file)
}
console.log(live?origin:'Local Worker','verified',checks.length,'public files and',blocks.length,'protected scene blocks')
