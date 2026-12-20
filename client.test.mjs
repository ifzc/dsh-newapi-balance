// Invoke the actual installed client factory without a DOM renderer. This
// checks module loading, registration and first-render contracts; the
// stateful paths are exercised separately with React in a real browser page.
import fs from 'node:fs'
import vm from 'node:vm'
import assert from 'node:assert/strict'
const file=new URL('./client.js',import.meta.url)
const built=fs.readFileSync(file,'utf8')
for(const text of ['dsh-newapi-balance','conversation.composer.dock','plugins.row.config','newapi-balance-icon','newapi-balance-style','newapi-popover','data-newapi-refresh','data-newapi-masked-token','newapi-token-mask'])assert.ok(built.includes(text),text)
for(const text of ['@local/airouter','airouter-balance','conversation.input.model.label'])assert.equal(built.includes(text),false,text)
// Only the initial read and session-end drops trigger automatic reads. The
// manual icon is the only recurring-style control; no timer or visibility hook remains.
for(const text of ['setInterval','visibilitychange','300_000','lastAttempt'])assert.equal(built.includes(text),false,text)
assert.equal(/\btitle\s*:/.test(built),false,'no native floating tooltip title')
assert.ok(built.includes('newapi-balance:config-changed'))
let def
const styles=[]
const doc={createElement:()=>({textContent:'',id:'',isConnected:false,remove(){this.removed=true}}),head:{append(x){styles.push(x);x.isConnected=true}}}
vm.runInNewContext(built,{window:{__ModuleLoader__:{load(d){def=d}}},document:doc})
assert.equal(def.id,'dsh-newapi-balance')
let stateInitializer=(initial)=>[typeof initial==='function'?initial():initial,()=>{}]
const React={
  Fragment:Symbol('Fragment'),
  createElement:(type,props,...children)=>({type,props:props||{},children}),
  useSyncExternalStore:(sub,get)=>get(),
  useEffect(){},
  useRef:value=>({current:value}),
  useState:initial=>stateInitializer(initial),
  useCallback:f=>f,
  useId:()=> 'test-id',
}
const ReactDOM={createPortal:(node,container)=>({...node,portalContainer:container})}
const plugin=def.factory(id=>id==='react'?React:id==='react-dom'?ReactDOM:null)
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
   locale:{register(ns,values){assert.equal(ns,'newapiBalance');assert.ok(values.en.balance&&values.zh.balance&&values.zh.userIdHint&&values.zh.accessTokenHint&&values.zh.refreshBalance&&values.en.savedTokenLabel);localeRegistered=true;return()=>{localeRegistered=false}}},
  }[key]
  throw Error(`cannot get property "${String(key)}" without inject`)
 }
})
plugin.apply(ctx,{})
assert.equal(localeRegistered,true)
assert.equal(styles.length,1)
assert.ok(styles[0].textContent.includes('order: 2'))
assert.ok(styles[0].textContent.includes('.newapi-balance-dock:focus-visible'))
assert.ok(styles[0].textContent.includes('@keyframes newapi-balance-spin'))
const original=Array.from(plugin.inject)
plugin.inject=[...original].filter(x=>x!=='locale')
assert.throws(()=>plugin.apply(ctx,{}),/without inject/)
plugin.inject=original
assert.equal(registers.length,2)
const dock=registers.find(x=>x.opts.name==='conversation.composer.dock')
const config=registers.find(x=>x.opts.name==='plugins.row.config')
assert.deepEqual(JSON.parse(JSON.stringify(dock.opts)),{name:'conversation.composer.dock',id:'newapi-balance',order:2,locale:'newapiBalance'})
assert.deepEqual(JSON.parse(JSON.stringify(config.opts)),{name:'plugins.row.config',key:'dsh-newapi-balance#newapi-balance',locale:'newapiBalance'})

function renderBalance(open) {
  let hook=0
  stateInitializer=(initial)=>{
    const index=hook++
    if(index===0)return [{status:'ready',data:{ok:true,available:12.34,currency:'USD',updatedAt:Date.now()},error:null},()=>{}]
    if(index===1)return [false,()=>{}]
    if(index===2)return [open,()=>{}]
    if(index===3)return [open?{left:8,bottom:100,width:380,maxHeight:400}:null,()=>{}]
    return [typeof initial==='function'?initial():initial,()=>{}]
  }
  return dock.fn({t:key=>`label:${key}`,useSessionStatus:select=>select(new Map([['s',{running:false}]]))})
}

// Closed dock: a real button with icon + amount, no role override, no title tooltip.
let rendered=renderBalance(false)
assert.equal(rendered.type,React.Fragment)
const trigger=rendered.children[0]
assert.equal(trigger.type,'button')
assert.equal(trigger.props.type,'button')
assert.equal(trigger.props.className,'newapi-balance-dock')
assert.equal(trigger.props['aria-label'],'label:balance $12.34')
assert.equal(trigger.props['aria-haspopup'],'dialog')
assert.equal(trigger.props['aria-expanded'],'false')
assert.equal(typeof trigger.props.onClick,'function')
assert.equal(Object.hasOwn(trigger.props,'title'),false)
assert.equal(Object.hasOwn(trigger.props,'role'),false)
assert.equal(rendered.children[1],null)
const icon=trigger.children[0]
const amount=trigger.children[1]
assert.equal(icon.type.name,'BalanceIcon')
const iconElement=icon.type(icon.props)
assert.equal(iconElement.type,'svg')
assert.equal(iconElement.props.className,'newapi-balance-icon')
assert.equal(amount.props.className,'newapi-balance-value')
assert.equal(amount.children.join(''),'$12.34')
assert.equal(JSON.stringify(trigger.children.filter(x=>typeof x==='string')).includes('余额'),false)

// Open state portals a settings dialog with a refresh icon and a close icon.
rendered=renderBalance(true)
const popover=rendered.children[1]
assert.equal(popover.type,'div')
assert.equal(popover.props.className,'newapi-popover')
assert.equal(popover.props.role,'dialog')
assert.equal(popover.props['aria-label'],'label:configTitle')
assert.ok(Object.hasOwn(popover.props,'data-newapi-config'))
assert.equal(popover.props.style.width,380)
const header=popover.children[0]
const actions=header.children[1]
const refreshButton=actions.children[0]
const closeButton=actions.children[1]
assert.equal(refreshButton.type,'button')
assert.ok(Object.hasOwn(refreshButton.props,'data-newapi-refresh'))
assert.equal(refreshButton.props['aria-label'],'label:refreshBalance')
assert.equal(refreshButton.props.disabled,false)
assert.equal(refreshButton.props['data-spinning'],undefined)
assert.equal(Object.hasOwn(refreshButton.props,'title'),false)
assert.equal(refreshButton.children[0].type.name,'RefreshIcon')
assert.equal(refreshButton.children[0].type(refreshButton.children[0].props).type,'svg')
assert.equal(closeButton.props['aria-label'],'label:closeConfig')
assert.equal(closeButton.children[0].type.name,'CloseIcon')
assert.equal(popover.children[1].type.name,'SettingsForm')

// Summary uses the translated line; the page form is covered by the real-React check.
assert.equal(config.fn({view:'summary',t:k=>`label:${k}`}),'label:settingsSummary')
while(cleanups.length)cleanups.pop()()
assert.equal(localeRegistered,false)
assert.equal(disposed.has('newapi-balance'),true)
assert.equal(disposed.has('dsh-newapi-balance#newapi-balance'),true)
assert.equal(styles[0].removed,true)
console.log('PASS: New API dock button, click settings portal, refresh/close icons, masked-token UI hooks, initial-only read policy, cleanup')
