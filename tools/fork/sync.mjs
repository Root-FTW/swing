// The scheduler reviews the proposed tree, then passes back both full commit IDs.
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,renameSync,rmSync,writeFileSync} from 'node:fs'
import {once} from 'node:events'
import {createServer} from 'node:net'
import {dirname,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {candidate,clean,git,heads,plan} from './integrate.mjs'
import {release} from './release.mjs'

const root=fileURLToPath(new URL('../../',import.meta.url))
const out=join(root,'out'), file=join(out,'fork-release.json')
const [mode='check',...expected]=process.argv.slice(2)
assert((mode==='check'&&expected.length<=1)||(mode==='rehearse'&&!expected.length)||
  (mode==='publish'&&[2,3].includes(expected.length)),
  'Usage: node tools/fork/sync.mjs [check [MERGE_SHA] | rehearse | publish FORK_SHA SOURCE_SHA [MERGE_SHA]]')

async function sync(){
  const config=JSON.parse(readFileSync(file,'utf8'))
  const [fork,source]=heads(root)
  const local=git(root,'rev-parse','HEAD')
  if(mode==='publish')assert.deepEqual([fork,source],expected.slice(0,2),'Recheck the new revisions')
  let sha=local
  if(mode!=='rehearse'){
    const next=plan(root,config.deployed,fork,source,mode==='check'?expected[0]:expected[2])
    if(!next){
      console.log('Current',JSON.stringify({fork,source,version:config.version}))
      return
    }
    clean(root,local)
    assert.equal(git(root,'merge-base',local,fork),local,'Local commits have not been pushed')
    assert.equal(git(root,'diff','--name-only',local,fork,'--','tools/fork'),'','Review updated release tools')
    if(mode==='check'){
      console.log('Review',JSON.stringify({fork,source,deployed:config.deployed,...next},null,2))
      return
    }
    sha=candidate(root,fork,source,next)
  }
  clean(root,local)
  const dir=mkdtempSync(join(out,'sync-'))
  try{
    const worker=release(root,dir,config)
    await worker.preflight(sha)
    worker.build(sha)
    if(mode==='rehearse'){
      worker.verifyLive()
      console.log('Rehearsal matched the live game',sha)
      return
    }
    clean(root,local)
    assert.deepEqual(heads(root),[fork,source],'Remote changed during testing')
    await worker.preflight(sha)
    if(sha!==fork)git(root,'push','origin',sha+':refs/heads/main')
    assert.equal(heads(root)[0],sha,'Another push arrived before deployment')
    clean(root,local)
    git(root,'merge','--ff-only','--no-overwrite-ignore',sha)
    const version=await worker.publish(sha)
    writeFileSync(file+'.next',JSON.stringify({...config,deployed:sha,version},null,2)+'\n')
    renameSync(file+'.next',file)
    console.log('Published and verified',JSON.stringify({sha,source,version}))
  }finally{
    assert.equal(dirname(dir),out)
    rmSync(dir,{recursive:true,force:true,maxRetries:4})
  }
}

// A Windows named pipe is exclusive and disappears even if the job is killed.
const lock=createServer(socket=>socket.destroy())
const path=process.platform==='win32'?String.raw`\\.\pipe\Root-FTW-swing-sync`:file+'.sock'
await once(lock.listen(path),'listening')
try{await sync()}finally{lock.close()}
