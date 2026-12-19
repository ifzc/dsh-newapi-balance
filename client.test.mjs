// Invoke the actual installed client factory without a DOM renderer. This
// checks module loading, registration and the first-render contract; the
// stateful refresh path is exercised separately in a real React browser page.
import fs from 'node:fs'
import vm from 'node:vm'
import assert from 'node:assert/strict'
const file=new URL('./client.js',import.meta.url)
const built=fs.readFileSync(file,'utf8')
assert.ok(built.includes('conversation.composer.dock'))
assert.ok(built.includes('/plugins/airouter-balance/balance?refresh=1'))
assert.equal(built.includes('/plugins/airouter-balance-left/'),false)
assert.equal(built.includes('conversation.input.model.label'),false,'no longer replaces the model label')
assert.equal(built.includes('createPortal'),false,'no portal or hover-only behavior remains')
assert.equal(built.includes('onClick'),false,'the reading is not a refresh control')
let def
const styles=[]
const doc={createElement:()=>({textContent:'',id:'',isConnected:false,remove(){this.removed=true}}),head:{append(x){styles.push(x);x.isConnected=true}}}
vm.runInNewContext(built,{window:{__ModuleLoader__:{load(d){def=d}}},document:doc})
assert.equal(def.id,'@local/airouter-balance-left')
const React={createElement:(type,props,...children)=>({type,props:props||{},children}),Fragment:Symbol('Fragment'),useSyncExternalStore:(sub,get)=>get(),useEffect(){},useRef:value=>({current:value}),useState:initial=>[typeof initial==='function'?initial():{status:'ready',data:{ok:true,available:12.34,currency:'USD',updatedAt:Date.now()}},()=>{}],useCallback:f=>f}
const plugin=def.factory(id=>id==='react'?React:null)
assert.deepEqual(Array.from(plugin.inject),['slots','locale'])
const registers=[]
let localeRegistered=false
let slotUnregistered=false
const cleanups=[]
const ctx=new Proxy({effect(fn){cleanups.push(fn());return()=>{}}}, {
 get(target,key) {
  if(Reflect.has(target,key)) return target[key]
  if(plugin.inject.includes(key)) return {
   slots:{inject(name,fn){assert.equal(name,'conversation.composer.dock');return fn()},register(opts,fn){registers.push({opts,fn});return()=>{slotUnregistered=true}}},
   locale:{register(ns,values){assert.equal(ns,'airouterBalance');assert.ok(values.en.balance&&values.zh.balance);localeRegistered=true;return()=>{localeRegistered=false}}},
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
assert.equal(registers.length,1)
assert.deepEqual(JSON.parse(JSON.stringify(registers[0].opts)),{name:'conversation.composer.dock',id:'airouter-balance',order:2,locale:'airouterBalance'})
const rendering=registers[0].fn({t:key=>key,useSessionStatus:select=>select(new Map([['s',{running:false}]]))})
assert.equal(rendering.type,'span')
assert.equal(rendering.props.className,'airouter-balance-dock')
assert.equal(rendering.props['data-airouter-balance'],'')
assert.equal(rendering.children.join(''),'balance $12.34')
assert.equal(Object.hasOwn(rendering.props,'onClick'),false)
while(cleanups.length)cleanups.pop()()
assert.equal(localeRegistered,false)
assert.equal(slotUnregistered,true)
assert.equal(styles[0].removed,true)
console.log('PASS: dock registration only, static reading, no click or portal, cleanup')
