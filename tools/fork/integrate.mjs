import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {isDeepStrictEqual} from 'node:util'

export const origin='https://github.com/Root-FTW/swing.git'
export const upstream='https://github.com/earthtojake/swingverse.git'

// No checkout, stash, or branch update is needed to calculate a merge.
export function git(cwd,...args){
  try{
    return execFileSync('git',args,{cwd,encoding:'utf8',timeout:120000,
      env:{...process.env,GIT_TERMINAL_PROMPT:'0'},stdio:['ignore','pipe','pipe']}).trim()
  }catch(error){
    throw Error([error.message,error.stdout,error.stderr].filter(Boolean).join('\n'),{cause:error})
  }
}

export function heads(root){
  for(const [name,url] of [['origin',origin],['upstream',upstream]]){
    assert.equal(git(root,'remote','get-url',name),url,'Unexpected remote '+name)
    git(root,'fetch','--no-tags','--quiet','--no-write-fetch-head',name,'refs/heads/main:refs/remotes/'+name+'/main')
  }
  assert.equal(git(root,'remote','get-url','--push','--all','origin'),origin)
  return ['origin','upstream'].map(name=>git(root,'rev-parse','--verify','refs/remotes/'+name+'/main'))
}

export function clean(root,expected){
  assert.equal(git(root,'branch','--show-current'),'main','Switch to main before releasing')
  assert.equal(git(root,'rev-parse','HEAD'),expected,'The checkout has moved')
  assert.equal(git(root,'status','--porcelain'),'','Local edits left untouched')
}

// These test commands are never used by the release. Keep hooks, dependencies
// and all active Worker settings pinned, even for a reviewed resolution.
function unchangedSettings(run,deployed,tree,path){
  if(path!=='wrangler.jsonc'&&path!=='package.json')return false
  function read(ref){
    const data=run('show',ref+':'+path)
    if(path==='wrangler.jsonc')return JSON.parse(data.replace(/^\s*\/\/.*$/gm,''))
    const pkg=JSON.parse(data)
    for(const key of Object.keys(pkg.scripts||{}))if(key.startsWith('test:'))delete pkg.scripts[key]
    return pkg
  }
  try{return isDeepStrictEqual(read(deployed),read(tree))}catch{return false}
}

export function plan(root,deployed,fork,source,resolved){
  const run=(...args)=>git(root,...args)
  for(const sha of [deployed,fork,source])assert.match(sha,/^[0-9a-f]{40}$/)
  assert.equal(run('merge-base',deployed,fork),deployed,'Fork history was rewritten')
  const base=run('merge-base',fork,source)
  // A failed deployment must be retried even if the Git push already succeeded.
  if(source===base && run('merge-base',deployed,source)===source)return null
  let tree,conflicts=[]
  if(resolved!==undefined){
    assert.match(resolved,/^[0-9a-f]{40}$/)
    assert.notEqual(source,base,'Retry the existing merge')
    assert.equal(run('show','-s','--format=%P',resolved),fork+' '+source,'Wrong merge parents')
    tree=run('rev-parse',resolved+'^{tree}')
  }else if(source===base){
    tree=run('rev-parse',fork+'^{tree}')
  }else{
    try{
      tree=run('merge-tree','--write-tree','--name-only','--no-messages','-z',fork,source).split('\0')[0]
    }catch(error){
      if(error.cause?.status!==1)throw error
      const [id,...paths]=error.cause.stdout.split('\0').filter(Boolean)
      if(!paths.length)throw error
      tree=id
      conflicts=paths
    }
  }
  assert.match(tree,/^[0-9a-f]{40}$/)
  const changes=run('diff','--name-only','--no-renames','-z',deployed,tree).split('\0').filter(Boolean)
  // Locally reviewed tooling can advance independently of the live game.
  assert.equal(run('diff','--name-only','HEAD',tree,'--',':(icase)tools/fork'),'','Manual review needed for tools/fork')
  const protectedFiles=changes.filter(path=>(
    /(^|\/)(?:\.git(?:hub|ignore|modules|attributes)|\.npmrc|\.env[^/]*|\.dev\.vars[^/]*|\.wrangler|node_modules|npm-shrinkwrap\.json|package(?:-lock)?\.json|wrangler\.[^/]+)(?:\/|$)/i.test(path)||
    /^(?:out|LICENSE|scripts\/(?:rig\.py|person\.py|people))(?:\/|$)/i.test(path)||
    /\.(?:glb|gltf|fbx|blend|pem|key)$/i.test(path))&&!unchangedSettings(run,deployed,tree,path))
  assert(!protectedFiles.length,'Manual review needed for '+protectedFiles.join(', '))
  assert(!/^(?:120000|160000) /m.test(run('ls-tree','-r',tree)),'Unexpected symlink or submodule')
  if(!conflicts.length)run('diff','--check',fork,tree)
  return {base,tree,changes,merge:base!==source,conflicts,resolved}
}

export function candidate(root,fork,source,plan){
  assert(!plan.conflicts.length,'Resolve and review conflicts before publishing')
  if(plan.resolved)return plan.resolved
  if(!plan.merge)return fork
  // The commit remains unreferenced until the exact tree has passed its checks.
  return git(root,'commit-tree',plan.tree,'-p',fork,'-p',source,
    '-m','Merge swingverse '+source.slice(0,12)+' into the Swing fork')
}
