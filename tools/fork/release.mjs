import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {copyFileSync,mkdirSync,readFileSync} from 'node:fs'
import {dirname,delimiter,join} from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'
import {git} from './integrate.mjs'

const node=process.execPath
const env={...process.env,PATH:dirname(node)+delimiter+process.env.PATH,
  SIGNUP:'off',PLAY_ORIGIN:'',WRANGLER_SEND_METRICS:'false',WRANGLER_HIDE_BANNER:'true'}
for(const key of Object.keys(env)){
  if(/^(?:CLOUDFLARE_|CF_|GITHUB_|GH_|SIGNUP_URL|NODE_OPTIONS|NPM_TOKEN)/i.test(key))delete env[key]
}

export function release(root,dir,config){
  assert.match(config.account,/^[a-f0-9]{32}$/)
  const tools=join(root,'out/node-local/node_modules')
  const wrangler=join(tools,'wrangler/bin/wrangler.js')
  const profile=['--profile',config.profile]
  const cloud={...env,CLOUDFLARE_ACCOUNT_ID:config.account}
  const run=(...args)=>execFileSync(node,args,{cwd:dir,env:{...env,CHROME:config.chrome,SWING_D3D11:'1'},
    stdio:'inherit',timeout:600000})
  const deploy=(...args)=>execFileSync(node,[wrangler,'deploy',...profile,'--name','swing',
    '--config','wrangler.jsonc',...args],{cwd:dir,env:cloud,stdio:'inherit',timeout:300000})

  function build(sha){
    assert(Number(process.versions.node.split('.')[0])>=24,'Use Node 24 or newer')
    assert.equal(JSON.parse(readFileSync(join(tools,'wrangler/package.json'))).version,'4.173.1')
    git(root,'clone','--quiet','--no-hardlinks','--no-checkout',root,dir)
    git(dir,'checkout','--quiet','--detach',sha)
    mkdirSync(join(dir,'out/scans/people'),{recursive:true})
    for(const file of ['Carla.glb','people/kai.glb','people/nia.glb','people/tam.glb']){
      copyFileSync(join(root,'out/scans',file),join(dir,'out/scans',file))
    }
    run(join(tools,'npm/bin/npm-cli.js'),'ci','--no-audit','--no-fund','--ignore-scripts','--prefer-offline')
    run('--test','--test-reporter=dot','test/*.test.mjs')
    run('scripts/sound/record.mjs')
    run('scripts/pack.mjs')
    run('node_modules/vite/bin/vite.js','build','--mode','edge')
    run('test/browser.mjs','--local','--production','--minimal')
    deploy('--dry-run','--outdir','out/worker-dry')
    run(join(root,'tools/fork/verify.mjs'))
    assert.equal(git(dir,'rev-parse','HEAD'),sha)
    assert.equal(git(dir,'status','--porcelain'),'','Build changed tracked files')
  }

  // Only the local CLI reads the profile. Never write auth data into the checkout.
  async function active(){
    let token
    try{
      token=JSON.parse(execFileSync(node,[wrangler,'auth','token',...profile,'--json'],
        {cwd:root,env:cloud,timeout:60000,stdio:['ignore','pipe','ignore']})).token
    }catch{throw Error('Check the local Wrangler login')}
    assert(token,'No Wrangler session')
    async function get(path){
      const res=await fetch('https://api.cloudflare.com/client/v4/accounts/'+config.account+'/workers/'+path,{
        headers:{Authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(20000)})
      assert(res.ok,'Cloudflare API '+res.status)
      return (await res.json()).result
    }
    assert.equal((await get('subdomain')).subdomain,'tools-3e5','Unexpected Cloudflare account')
    const {deployments}=await get('scripts/swing/deployments')
    const {versions}=deployments.sort((a,b)=>b.created_on.localeCompare(a.created_on))[0]
    assert(versions.length===1&&versions[0].percentage===100,'Unexpected split deployment')
    const id=versions[0].version_id
    const {annotations}=await get('scripts/swing/versions/'+id)
    return {id,message:annotations?.['workers/message']}
  }

  const message=sha=>'Swing sync '+sha
  async function preflight(sha){
    const current=await active()
    if(current.message===message(sha))return true
    assert.equal(current.id,config.version,'Cloudflare was changed outside this release')
    return false
  }

  async function publish(sha){
    if(!await preflight(sha))deploy('--message',message(sha))
    // Retry propagation, but never issue a second deployment to fix a failed check.
    for(let i=0;i<4;i++){
      if(i)await wait(i*5000)
      try{
        const current=await active()
        assert.equal(current.message,message(sha),'Unexpected version')
        run(join(root,'tools/fork/verify.mjs'),'--live')
        return current.id
      }catch(error){if(i===3)throw error}
    }
  }
  return {build,preflight,publish,verifyLive:()=>run(join(root,'tools/fork/verify.mjs'),'--live')}
}
