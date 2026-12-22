import test from 'node:test'
import assert from 'node:assert/strict'
import {format,score,points,buckets,call} from './cricket.js'
import {createHash} from 'node:crypto'
const {first,index,inning}=format(281)
test('old/new format boundary, hour rollover and inverse cursor',()=>{
 for(let s=1;s<50000;s++){
  const i=inning(s)
  assert.equal(first(i)+index(s),s)
  assert.ok(index(s)>=0&&index(s)<(i<=281?30:32))
 }
 assert.equal(first(282),8431)
 assert.equal(first(283),8463)
})
test('1000 innings conserve runs, legal deliveries, wickets and over totals',()=>{
 for(let i=1;i<=1000;i++){
  const start=first(i)
  const codes=Array.from({length:first(i+1)-start},(_,j)=>createHash('sha256').update('100-'+(start+j)).digest('hex')[7]).join('')
  const balls=score(i,start,100,codes)
  let runs=0,legal=0,w=0,over=0
  for(const b of balls){
   runs+=b.runs
   legal+=Number(b.legal)
   w+=Number(b.wicket)
   over+=b.runs
   assert.equal(b.total,runs)
   assert.equal(b.legalBalls,legal)
   assert.equal(b.wickets,w)
   assert.equal(b.overRuns,over)
   assert.equal(b.runRate,+(runs*6/legal).toFixed(2))
   assert.equal(b.total,Object.values(b.batting).reduce((a,c)=>a+c,0)+b.extras)
   if(b.complete)over=0
   assert.ok(!b.freeHit||!b.wicket)
   assert.ok(call(b,2).includes(b.batter))
  }
  assert.equal(balls.filter(x=>x.complete).length,5)
  assert.equal(balls.filter(x=>x.firstInOver).length,5)
  assert.equal(balls.at(-1).overs,'5.0')
  assert.equal(balls.at(-1).extras,i<=281?0:2)
  assert.deepEqual(balls.at(-1).nextPick,[i+1,1])
 }
})
test('extra first in an over stays in that over, no-ball protects free hit',()=>{
 const codes='5'+'0'.repeat(16)+'f'+'0'.repeat(14)
 const a=score(1,1,0,codes)
 assert.equal(a[6].result,'Wd')
 assert.equal(a[6].overs,'1.0')
 assert.equal(a[7].overRuns,1)
 assert.equal(a[16].result,'Nb')
 assert.equal(a[17].freeHit,true)
 assert.equal(a[17].wicket,false)
})
test('all scoring boundaries',()=>{
 for(const [n,expected] of [[0,[10,3,0]],[5,[10,3,0]],[6,[3,10,3]],[10,[3,10,3]],[11,[0,3,10]]])
  assert.deepEqual(buckets.map(x=>points(x,n)),expected)
})
