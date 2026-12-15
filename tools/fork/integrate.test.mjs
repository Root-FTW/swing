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

test('a conflicting edit stops without touching the checkout',t=>{
  const {root,fork,update}=fixture(t)
  const source=update('menu','changed upstream')
  assert.throws(()=>plan(root,fork,fork,source),/CONFLICT/)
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
