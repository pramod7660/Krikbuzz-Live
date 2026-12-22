import {getVercelOidcToken} from '@vercel/oidc'
let selected,available=[]
const cooldown=new Map()
async function choose(token){
 if(process.env.AI_MODEL)return process.env.AI_MODEL
 if(selected&&!(cooldown.get(selected)>Date.now()))return selected
 const backup=available.find(id=>!(cooldown.get(id)>Date.now()))
 if(backup)return backup
 if(available.length)throw Error('Model cooling down')
 const r=await fetch('https://api.groq.com/openai/v1/models',{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(4500)})
 if(!r.ok)throw Error('Model discovery failed')
 const ids=(await r.json()).data.filter(x=>x.active!==false).map(x=>x.id).filter(x=>!/guard|safety|safeguard|tts|speech|whisper|orpheus|embed|compound|moderation|vision/i.test(x))
 const candidates=['llama-3.1-8b-instant','llama-3.3-70b-versatile','openai/gpt-oss-20b','openai/gpt-oss-120b','qwen/qwen3-32b',...ids]
 available=[...new Set(candidates.filter(id=>ids.includes(id)))]
 selected=available[0]
 if(!selected)throw Error('No chat model')
 console.info('Selected chat model',selected)
 return selected
}
export async function model(system,input,retry=true){
 const groq=process.env.GROQ_API_KEY?.trim()
 const token=groq||process.env.AI_GATEWAY_API_KEY||await getVercelOidcToken()
 const id=groq?await choose(token):process.env.AI_MODEL||'openai/gpt-4.1-nano'
 const res=await fetch(groq?'https://api.groq.com/openai/v1/chat/completions':'https://ai-gateway.vercel.sh/v1/chat/completions',{
  method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
  signal:AbortSignal.timeout(12500),
  body:JSON.stringify({model:id,temperature:0,max_tokens:system.startsWith('For each')?700:400,...(id.includes('gpt-oss')?{reasoning_effort:'low'}:{}),
   messages:[{role:'system',content:system},{role:'user',content:JSON.stringify(input)}]})
 })
 if(!res.ok){const code=(await res.json().catch(()=>({}))).error?.code;console.warn('Model HTTP status',res.status,/^[a-z_]{1,40}$/.test(code)?code:'unspecified')
  if(groq&&res.status===429&&!process.env.AI_MODEL){
   const delay=Number(res.headers.get('retry-after'))||60
   cooldown.set(id,Date.now()+Math.max(30,delay)*1000)
   if(retry)return model(system,input,false)
  }
  throw Error('Model request failed')
 }
 return (await res.json()).choices[0].message.content.replace(/<think>[\s\S]*?<\/think>/g,'').trim()
}
