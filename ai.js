import {getVercelOidcToken} from '@vercel/oidc'
let selected
async function choose(token){
 if(process.env.AI_MODEL)return process.env.AI_MODEL
 if(selected)return selected
 const r=await fetch('https://api.groq.com/openai/v1/models',{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(4500)})
 if(!r.ok)throw Error('Model discovery failed')
 const ids=(await r.json()).data.filter(x=>x.active!==false).map(x=>x.id).filter(x=>!/guard|safety|safeguard|tts|speech|whisper|orpheus|embed|compound|moderation|vision/i.test(x))
 const candidates=['llama-3.1-8b-instant','llama-3.3-70b-versatile','openai/gpt-oss-20b','openai/gpt-oss-120b','qwen/qwen3-32b',...ids]
 selected=candidates.find(id=>ids.includes(id))
 if(!selected)throw Error('No chat model')
 console.info('Selected chat model',selected)
 return selected
}
export async function model(system,input){
 const groq=process.env.GROQ_API_KEY?.trim()
 const token=groq||process.env.AI_GATEWAY_API_KEY||await getVercelOidcToken()
 const id=groq?await choose(token):process.env.AI_MODEL||'openai/gpt-4.1-nano'
 const res=await fetch(groq?'https://api.groq.com/openai/v1/chat/completions':'https://ai-gateway.vercel.sh/v1/chat/completions',{
  method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
  signal:AbortSignal.timeout(12500),
  body:JSON.stringify({model:id,temperature:0,max_tokens:1800,...(id.includes('gpt-oss')?{reasoning_effort:'low'}:{}),
   messages:[{role:'system',content:system},{role:'user',content:JSON.stringify(input)}]})
 })
 if(!res.ok){selected=undefined;const code=(await res.json().catch(()=>({}))).error?.code;console.warn('Model HTTP status',res.status,/^[a-z_]{1,40}$/.test(code)?code:'unspecified');throw Error('Model request failed')}
 return (await res.json()).choices[0].message.content.replace(/<think>[\s\S]*?<\/think>/g,'').trim()
}
