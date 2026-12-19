// Invoke the actual installed client factory without a DOM renderer. This
// checks module loading, registration and first-render contracts; the
// stateful paths are exercised separately with React in a real browser page.
import fs from 'node:fs'
import vm from 'node:vm'
import assert from 'node:assert/strict'
const file=new URL('./client.js',import.meta.url)
const built=fs.readFileSync(file,'utf8')
for(const text of ['dsh-newapi-balance','conversation.composer.dock','plugins.row.config','newapi-balance-icon','newapi-balance-style'])assert.ok(built.includes(text),text)
for(const text of ['@local/airouter','airouter-balance','createPortal','conversation.input.model.label'])assert.equal(built.includes(text),false,text)
assert.ok(built.includes('newapi-balance:config-changed'))
let def
const styles=[]
const doc={createElement:()=>({textContent:'',id:'',isConnected:false,remove(){this.removed=true}}),head:{append(x){styles.push(x);x.isConnected=true}}}
vm.runInNewContext(built,{window:{__ModuleLoader__:{load(d){def=d}}},document:doc})
assert.equal(def.id,'dsh-newapi-balance')
const React={createElement:(type,props,...children)=>({type,props:props||{},children}),Fragment:Symbol('Fragment'),useSyncExternalStore:(sub,get)=>get(),useEffect(){},useRef:value=>({current:value}),useState:initial=>[typeof initial==='function'?initial():{status:'ready',data:{ok:true,available:12.34,currency:'USD',updatedAt:Date.now()}},()=>{}],useCallback:f=>f,useId:()=> 'test-id'}
const plugin=def.factory(id=>id==='react'?React:null)
assert.deepEqual(Array.from(plugin.inject),['slots','locale'])
const registers=[]
const cleanups=[]
let localeRegistered=false
const disposed=new Set()
const ctx=new Proxy({effect(fn){cleanups.push(fn());return()=>{}}}, {
 get(target,key) {
  if(Reflect.has(target,key)) return target[key]
  if(plugin.inject.includes(key)) return {
   slots:{inject(name,fn){return fn()},register(opts,fn){registers.push({opts,fn});return()=>{disposed.add(opts.id??opts.key)}}},
   locale:{register(ns,values){assert.equal(ns,'newapiBalance');assert.ok(values.en.balance&&values.zh.balance&&values.zh.userIdHint&&values.zh.accessTokenHint);localeRegistered=true;return()=>{localeRegistered=false}}},
  }[key]
  throw Error(`cannot get property "${String(key)}" without inject`)
 }
})
plugin.apply(ctx,{})
assert.equal(localeRegistered,true)
assert.equal(styles.length,1)
assert.ok(styles[0].textContent.includes('order: 2'))
const original=Array.from(plugin.inject)
plugin.inject=[...original].filter(x=>x!=='locale')
assert.throws(()=>plugin.apply(ctx,{}),/without inject/)
plugin.inject=original
assert.equal(registers.length,2)
const dock=registers.find(x=>x.opts.name==='conversation.composer.dock')
const config=registers.find(x=>x.opts.name==='plugins.row.config')
assert.deepEqual(JSON.parse(JSON.stringify(dock.opts)),{name:'conversation.composer.dock',id:'newapi-balance',order:2,locale:'newapiBalance'})
assert.deepEqual(JSON.parse(JSON.stringify(config.opts)),{name:'plugins.row.config',key:'dsh-newapi-balance#newapi-balance',locale:'newapiBalance'})
// The dock reading is icon + amount only: the word "balance" stays in aria-label/title.
const rendered=dock.fn({t:key=>`label:${key}`,useSessionStatus:select=>select(new Map([['s',{running:false}]]))})
assert.equal(rendered.type,'span')
assert.equal(rendered.props.className,'newapi-balance-dock')
assert.equal(rendered.props['aria-label'],'label:balance $12.34')
assert.equal(rendered.props.title,'label:balance $12.34')
const icon=rendered.children[0]
const amount=rendered.children[1]
assert.equal(icon.type.name,'BalanceIcon')
const iconElement=icon.type(icon.props)
assert.equal(iconElement.type,'svg')
assert.equal(iconElement.props.className,'newapi-balance-icon')
assert.equal(amount.props.className,'newapi-balance-value')
assert.equal(amount.children.join(''),'$12.34')
assert.equal(JSON.stringify(rendered.children.filter(x=>typeof x==='string')).includes('余额'),false)
assert.equal(Object.hasOwn(rendered.props,'onClick'),false)
// Summary uses the translated line; the page form is covered by the real-React check.
assert.equal(config.fn({view:'summary',t:k=>`label:${k}`}),'label:settingsSummary')
while(cleanups.length)cleanups.pop()()
assert.equal(localeRegistered,false)
assert.equal(disposed.has('newapi-balance'),true)
assert.equal(disposed.has('dsh-newapi-balance#newapi-balance'),true)
assert.equal(styles[0].removed,true)
console.log('PASS: New API dock icon and keyed settings registration, no legacy model-label hooks, cleanup')
