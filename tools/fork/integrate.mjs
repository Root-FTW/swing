import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'

export const origin='https://github.com/Root-FTW/swing.git'
export const upstream='https://github.com/earthtojake/swingverse.git'

// No checkout, stash, or branch update is needed to calculate a merge.
export function git(cwd,...args){
  try{
    return execFileSync('git',args,{cwd,encoding:'utf8',timeout:120000,
      env:{...process.env,GIT_TERMINAL_PROMPT:'0'},stdio:['ignore','pipe','pipe']}).trim()
  }catch(error){
    throw Error([error.message,error.stdout,error.stderr].filter(Boolean).join('\n'))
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

export function plan(root,deployed,fork,source){
  const run=(...args)=>git(root,...args)
  for(const sha of [deployed,fork,source])assert.match(sha,/^[0-9a-f]{40}$/)
  assert.equal(run('merge-base',deployed,fork),deployed,'Fork history was rewritten')
  const base=run('merge-base',fork,source)
  // A failed deployment must be retried even if the Git push already succeeded.
  if(source===base && run('merge-base',deployed,source)===source)return null
  const tree=source===base ? run('rev-parse',fork+'^{tree}') :
    run('merge-tree','--write-tree',fork,source)
  assert.match(tree,/^[0-9a-f]{40}$/)
  const changes=run('diff','--name-only','--no-renames','-z',deployed,tree).split('\0').filter(Boolean)
  const protectedFiles=changes.filter(path=>
    /(^|\/)(?:\.git(?:hub|ignore|modules|attributes)|\.npmrc|\.env[^/]*|\.dev\.vars[^/]*|\.wrangler|node_modules|npm-shrinkwrap\.json|package(?:-lock)?\.json|wrangler\.[^/]+)(?:\/|$)/i.test(path)||
    /^(?:out|tools\/fork|LICENSE|scripts\/(?:rig\.py|person\.py|people))(?:\/|$)/i.test(path))
  assert(!protectedFiles.length,'Manual review needed for '+protectedFiles.join(', '))
  assert(!/^(?:120000|160000) /m.test(run('ls-tree','-r',tree)),'Unexpected symlink or submodule')
  return {base,tree,changes,merge:base!==source}
}

export function candidate(root,fork,source,plan){
  if(!plan.merge)return fork
  // The commit remains unreferenced until the exact tree has passed its checks.
  return git(root,'commit-tree',plan.tree,'-p',fork,'-p',source,
    '-m','Merge swingverse '+source.slice(0,12)+' into the Swing fork')
}
