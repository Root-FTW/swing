import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {dirname,join} from 'node:path'
import test from 'node:test'
import {git,clean,plan,candidate} from './integrate.mjs'

function fixture(t){
  const root=mkdtempSync(join(tmpdir(),'swing-test-'))
  t.after(()=>rmSync(root,{recursive:true,force:true,maxRetries:3}))
  const run=(...args)=>git(root,...args)
  run('init','-q','-b','main')
  run('config','user.name','Test')
  run('config','user.email','test@example.com')
  run('config','commit.gpgsign','false')
  function commit(path,value){
    mkdirSync(dirname(join(root,path)),{recursive:true})
    writeFileSync(join(root,path),value)
    run('add',path)
    run('commit','-qm','change '+path)
    return run('rev-parse','HEAD')
  }
  const base=commit('menu','original')
  const fork=commit('menu','custom')
  run('switch','-qc','codex/source',base)
  function update(path,value){
    const source=commit(path,value)
    run('switch','-q','main')
    return source
  }
  return {root,run,base,fork,update,commit}
}

test('preserve both parents, retry after push, and skip after verification',t=>{
  const {root,run,base,fork,update,commit}=fixture(t)
  const source=update('city','new')
  assert.equal(plan(root,fork,fork,base),null)
  const own=commit('theme','blue')
  assert.equal(plan(root,fork,own,base),null,'a fork-only edit must not trigger a release')
  const p=plan(root,fork,own,source)
  const merged=candidate(root,own,source,p)
  assert.deepEqual(run('rev-parse',merged+'^1',merged+'^2').split(/\s+/),[own,source])
  assert.equal(run('show',merged+':menu'),'custom')
  assert.equal(run('show',merged+':theme'),'blue')
  assert.equal(run('show',merged+':city'),'new')
  assert.equal(candidate(root,merged,source,plan(root,fork,merged,source)),merged)
  assert.equal(plan(root,merged,merged,source),null)
  clean(root,own)
})

test('require a reviewed conflict resolution and retry its exact commit after a push',t=>{
  const {root,run,fork,update}=fixture(t)
  const source=update('menu','changed upstream')
  const pending=plan(root,fork,fork,source)
  assert.deepEqual(pending.conflicts,['menu'])
  assert.throws(()=>candidate(root,fork,source,pending),/conflict/i)
  clean(root,fork)

  const dir=mkdtempSync(join(tmpdir(),'swing-review-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true,maxRetries:3}))
  const review=(...args)=>git(dir,...args)
  run('clone','-q','--no-hardlinks','--no-checkout',root,dir)
  review('switch','-q','--detach',fork)
  review('config','user.name','Test')
  review('config','user.email','test@example.com')
  assert.throws(()=>review('merge','--no-commit','--no-ff',source),/CONFLICT/)
  writeFileSync(join(dir,'menu'),'custom and changed upstream')
  review('add','menu')
  review('commit','-qm','resolution','--no-gpg-sign')
  const resolved=review('rev-parse','HEAD')
  run('fetch','--no-tags','--no-write-fetch-head',dir,'HEAD')
  const reviewed=plan(root,fork,fork,source,resolved)
  assert.equal(reviewed.tree,run('rev-parse',resolved+'^{tree}'))
  assert.equal(candidate(root,fork,source,reviewed),resolved)
  assert.equal(candidate(root,resolved,source,plan(root,fork,resolved,source)),resolved)
  assert.equal(plan(root,resolved,resolved,source),null)
  clean(root,fork)
})

test('reject resolutions with conflict markers, reversed parents or protected edits',t=>{
  const {root,run,fork,update,commit}=fixture(t)
  const source=update('menu','changed upstream')
  const merge=(tree,a=fork,b=source)=>run('commit-tree',tree,'-p',a,'-p',b,'-m','resolution')
  const marked=merge(plan(root,fork,fork,source).tree)
  run('switch','-q','--detach',fork)
  const fixed=commit('menu','custom and changed upstream')
  const reversed=merge(fixed+'^{tree}',source,fork)
  const unsafe=merge(commit('wrangler.jsonc','different account')+'^{tree}')
  run('switch','-q','main')
  assert.throws(()=>plan(root,fork,fork,source,marked))
  assert.throws(()=>plan(root,fork,fork,source,reversed))
  assert.throws(()=>plan(root,fork,fork,source,unsafe),/Manual review/)
  clean(root,fork)
})

test('block changes to deployment settings, history rewrites and dirty checkouts',t=>{
  const {root,base,fork,update}=fixture(t)
  const source=update('wrangler.jsonc','different account')
  assert.throws(()=>plan(root,fork,fork,source),/Manual review/)
  assert.throws(()=>plan(root,fork,base,source),/rewritten/)
  writeFileSync(join(root,'menu'),'unsaved')
  assert.throws(()=>clean(root,fork),/Local edits/)
})

test('allow new test commands and comments while retaining deploy safeguards',t=>{
  const {root,run,commit}=fixture(t)
  run('switch','-q','main')
  const pkg=JSON.stringify({scripts:{build:'vite build'}})
  commit('package.json',pkg)
  const deployed=commit('wrangler.jsonc','{"name":"swing"}')
  const local=commit('tools/fork/sync.mjs','reviewed tooling')
  run('switch','-qc','codex/settings',deployed)
  commit('wrangler.jsonc','// Optional feature\n{"name":"swing"}')
  const source=commit('package.json',JSON.stringify({scripts:{build:'vite build','test:local':'node test.mjs'}}))
  const unsafe=commit('package.json',JSON.stringify({scripts:{build:'other command'}}))
  commit('package.json',pkg)
  const other=commit('wrangler.jsonc','{"name":"other"}')
  commit('wrangler.jsonc','{"name":"swing"}')
  const tools=commit('tools/fork/publish.mjs','unknown code')
  run('switch','-q','main')
  assert.deepEqual(plan(root,deployed,local,source).conflicts,[])
  for(const tip of [unsafe,other,tools])assert.throws(()=>plan(root,deployed,local,tip),/Manual review/)
  clean(root,local)
})

test('a push racing the build cannot overwrite another fork commit',t=>{
  const {root,fork,update,commit,run}=fixture(t)
  const source=update('city','new')
  const merged=candidate(root,fork,source,plan(root,fork,fork,source))
  const remote=join(root,'.git','local-remote')
  run('init','--bare','-q','-b','main',remote)
  run('push',remote,fork+':refs/heads/main')
  const other=commit('notes','keep me')
  run('push',remote,other+':refs/heads/main')
  assert.throws(()=>run('push',remote,merged+':refs/heads/main'),/rejected/)
  assert.equal(git(remote,'rev-parse','main'),other)
  clean(root,other)
})
