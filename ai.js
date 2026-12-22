import {getVercelOidcToken} from "@vercel/oidc"
export async function model(system,input){
 const groq=process.env.GROQ_API_KEY
 const token=groq||process.env.AI_GATEWAY_API_KEY||await getVercelOidcToken()
 if(!token) throw Error('missing gateway token')
 const res=await fetch(groq?'https://api.groq.com/openai/v1/chat/completions':'https://ai-gateway.vercel.sh/v1/chat/completions',{
  method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
  signal:AbortSignal.timeout(8500),
  body:JSON.stringify({model:process.env.AI_MODEL||(groq?'llama-3.1-8b-instant':'openai/gpt-4.1-nano'),temperature:0,max_tokens:500,
   messages:[{role:'system',content:system},{role:'user',content:JSON.stringify(input)}]})
 })
 if(!res.ok)throw Error('gateway '+res.status+' '+(await res.json()).error?.message?.replace(/[A-Za-z0-9_-]{18,}/g,'...'))
 return (await res.json()).choices[0].message.content.trim()
}
