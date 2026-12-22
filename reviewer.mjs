// Generates one disposable, fan-only login. Do not paste the output in public logs.
import {randomUUID} from 'node:crypto'
const origin=process.env.TEST_URL||'https://krikbuzz-live-roan.vercel.app'
const account={name:'Match reviewer',email:randomUUID()+'@example.invalid',password:randomUUID()}
for(const action of ['signup','login']){
 const {email,password}=account
 const response=await fetch(new URL('/api/auth/'+action,origin),{
  method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify(action==='signup'?account:{email,password})
 })
 if(!response.ok)throw Error(action+' failed with HTTP '+response.status)
 const result=await response.json()
 if(!result.token||result.user?.role!=='fan')throw Error('Expected a fan session')
}
console.log('Sign in at',origin)
console.log('Email',account.email)
console.log('Password',account.password)
