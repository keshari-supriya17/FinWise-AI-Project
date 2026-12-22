import {createContext,useContext,useEffect,useState} from 'react'
const API_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000'
export const KEYS=['profile','transactions','commitments','goals','scenarios','settings']
const t0=new Date(),iso=(o=0)=>new Date(t0.getFullYear(),t0.getMonth(),t0.getDate()+o,12).toISOString().slice(0,10)
export const uid=()=>Math.random().toString(36).slice(2,10)
export const N=v=>isFinite(+v)?+v:0
export const inr=n=>'₹'+Math.round(N(n)).toLocaleString('en-IN')
const sum=(a,f)=>a.reduce((s,x)=>s+N(x[f]),0),cl=(v,a,b)=>Math.min(b,Math.max(a,v))
const tx=(category,amount,description)=>({id:uid(),type:'expense',category,amount,date:iso(),description})
export const demo=()=>({
 profile:{name:'Aarav Sharma',age:21,occupation:'Student',income:35000,other:0,target:8000,priorities:'Emergency fund, new laptop'},
 transactions:[tx('Food',4000,'Meals & groceries'),tx('Transportation',2000,'Metro & cabs'),tx('Education',3000,'Courses & books'),tx('Shopping',2500,'Clothes'),tx('Entertainment',1500,'Movies & outings'),tx('Rent',6000,'Room rent')],
 commitments:[{id:uid(),name:'Internet',kind:'Other',amount:699,frequency:'Monthly',next:iso(8)},{id:uid(),name:'Streaming subscription',kind:'Subscription',amount:499,frequency:'Monthly',next:iso(12)},{id:uid(),name:'Phone EMI',kind:'Loan EMI',amount:3500,frequency:'Monthly',next:iso(5)}],
 goals:[{id:uid(),name:'Emergency Fund',target:50000,current:12000,date:iso(365),monthly:3000},{id:uid(),name:'Laptop',target:60000,current:8000,date:iso(240),monthly:4000}],
 scenarios:[],settings:{}})
const load=()=>{const d=demo();KEYS.forEach(k=>{try{const v=localStorage.getItem('finwise_'+k);if(v)d[k]=JSON.parse(v);else localStorage.setItem('finwise_'+k,JSON.stringify(d[k]))}catch{}});return d}
const Ctx=createContext()
export const useS=()=>useContext(Ctx)
export const Provider=({children})=>{
 const[d,setD]=useState(load)
 const[backendStatus,setBackendStatus]=useState('connecting')
 useEffect(()=>{
  let active=true
  const sync=async()=>{
   try{
    const res=await fetch(`${API_URL}/api/state`)
    if(!res.ok) throw new Error('Backend request failed')
    const remote=await res.json()
    if(!active)return
    if(Object.keys(remote).length){
     const merged={...d,...remote}
     setD(merged)
     KEYS.forEach(k=>{if(merged[k]!==undefined)localStorage.setItem('finwise_'+k,JSON.stringify(merged[k]))})
    }else{
     // First run: seed the empty database with the existing demo/browser data.
     for(const k of KEYS){
      const r=await fetch(`${API_URL}/api/state/${k}`,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(d[k])})
      if(!r.ok)throw new Error('Could not initialise database')
     }
    }
    if(active)setBackendStatus('connected')
   }catch(e){if(active)setBackendStatus('offline')}
  }
  sync()
  return()=>{active=false}
 },[])
 const set=(k,v)=>{
  setD(p=>({...p,[k]:v}));
  try{localStorage.setItem('finwise_'+k,JSON.stringify(v))}catch{}
  fetch(`${API_URL}/api/state/${k}`,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(v)})
   .then(r=>{if(!r.ok)throw new Error('Save failed');setBackendStatus('connected')})
   .catch(()=>setBackendStatus('offline'))
 }
 const reset=()=>{const x=demo();KEYS.forEach(k=>{localStorage.setItem('finwise_'+k,JSON.stringify(x[k]));fetch(`${API_URL}/api/state/${k}`,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(x[k])}).catch(()=>setBackendStatus('offline'))});setD(x)}
 return <Ctx.Provider value={{d,set,reset,backendStatus}}>{children}</Ctx.Provider>
}
const FR={Monthly:1,Weekly:52/12,Quarterly:1/3,Yearly:1/12}
export const mo=c=>N(c.amount)*(FR[c.frequency]||1)
export const emi=(P,rate,n)=>{P=N(P);n=Math.round(N(n));if(P<=0||n<=0)return 0;const r=N(rate)/1200;return r===0?P/n:P*r*(1+r)**n/((1+r)**n-1)}
export const goalCalc=g=>{const rem=Math.max(N(g.target)-N(g.current),0),pct=N(g.target)>0?cl(N(g.current)/N(g.target)*100,0,100):0
 const left=Math.max(1,Math.ceil((new Date(g.date)-new Date())/2629800000)||1),req=rem/left,eta=rem===0?0:N(g.monthly)>0?Math.ceil(rem/N(g.monthly)):null
 const etaDate=eta==null?null:new Date(t0.getFullYear(),t0.getMonth()+eta,1).toLocaleDateString('en-IN',{month:'short',year:'numeric'})
 return{rem,pct,req,eta,etaDate,onTrack:rem===0||(eta!=null&&eta<=left)}}
export const calc=d=>{const m=iso().slice(0,7),p=d.profile
 const inc=N(p.income)+N(p.other)+sum(d.transactions.filter(t=>t.type==='income'&&t.date.slice(0,7)===m),'amount')
 const ex=d.transactions.filter(t=>t.type==='expense'&&t.date.slice(0,7)===m),spent=sum(ex,'amount')
 const recur=d.commitments.reduce((s,c)=>s+mo(c),0),emiTot=d.commitments.filter(c=>c.kind==='Loan EMI').reduce((s,c)=>s+mo(c),0)
 const subs=d.commitments.filter(c=>c.kind==='Subscription').reduce((s,c)=>s+mo(c),0)
 const out=spent+recur,bal=inc-out,saved=sum(d.goals,'current'),rate=inc>0?bal/inc*100:0
 const cat={};ex.forEach(t=>cat[t.category]=(cat[t.category]||0)+N(t.amount));d.commitments.forEach(c=>{cat[c.kind]=(cat[c.kind]||0)+mo(c)})
 const gp=d.goals.map(goalCalc),avg=gp.length?gp.reduce((s,g)=>s+g.pct,0)/gp.length:50
 const parts=[{n:'Savings rate',max:30,v:cl(rate/20,0,1)*30},{n:'Recurring burden',max:20,v:inc>0?cl(1-(recur/inc-.3)/.3,0,1)*20:0},{n:'Debt / EMI burden',max:20,v:inc>0?cl(1-(emiTot/inc-.15)/.2,0,1)*20:0},{n:'Goal progress',max:20,v:avg/5},{n:'Cash buffer',max:10,v:cl(saved/(out||1)/3,0,1)*10}]
 return{inc,spent,recur,emiTot,subs,out,bal,saved,rate,cat,parts,score:Math.round(sum(parts,'v')),gp}}
export const insights=(d,c)=>{const r=[],T=N(d.profile.target),a=(k,m)=>r.push({k,m})
 if(c.inc<=0)a('warn','No income recorded this month, so ratios cannot be calculated. Update your profile or add income.')
 if(c.bal<0)a('warn',`Your expenses and commitments exceed income by ${inr(-c.bal)} this month.`)
 else if(c.bal<T)a('warn',`Your remaining balance (${inr(c.bal)}) is below your monthly savings target (${inr(T)}).`)
 else a('good',`You are meeting your monthly savings target of ${inr(T)} with ${inr(c.bal)} remaining.`)
 if(c.inc>0&&c.recur/c.inc>.3)a('warn',`Recurring commitments use ${(c.recur/c.inc*100).toFixed(0)}% of income, which is a significant share.`)
 if(c.subs>0)a('tip',`Subscriptions cost ${inr(c.subs)}/month. Reducing unused ones may improve your balance.`)
 const top=Object.entries(c.cat).sort((x,y)=>y[1]-x[1])[0];if(top&&c.out>0&&top[1]/c.out>.35)a('tip',`${top[0]} is ${(top[1]/c.out*100).toFixed(0)}% of your outgoings, your largest category.`)
 d.goals.forEach((g,i)=>{const x=c.gp[i];if(x.rem===0)a('good',`Goal "${g.name}" is fully funded.`);else if(!x.onTrack)a('tip',`Saving ${inr(g.monthly)}/month may miss the target date for "${g.name}"; about ${inr(x.req)}/month would be needed.`);else a('good',`You are progressing toward "${g.name}" (${x.pct.toFixed(0)}% complete).`)})
 if(c.rate>=20)a('good','Your savings rate is 20% or higher.')
 return r}
