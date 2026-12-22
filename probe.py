import asyncio,sys,time
from aiohttp import ClientSession

async def main(url):
    async with ClientSession() as c:
        async def latest():
            return (await (await c.get(url+'/api/matches')).json())['matches'][0]['latest']['seq']
        async def watch(start,count):
            async with c.ws_connect(url+'/ws?matchId=demo&since='+str(start)) as ws:
                delays=[]
                while len(delays)<count:
                    msg=await ws.receive_json(timeout=8)
                    if msg['type']=='ball':
                        assert msg['seq']==start+len(delays)+1
                        delays.append(time.time()*1000-msg['ts'])
                return delays
        seq=await latest()
        results=await asyncio.gather(*(watch(seq,5) for _ in range(50)))
        peak=max(map(max,results))
        print('250 deliveries, peak milliseconds',peak)
        await watch(seq+2,3)
        print('Replay passed')
        assert min(map(min,results))>=0 and peak<1000,'Check latency and clock synchronization'

asyncio.run(main(sys.argv[1].rstrip('/')))
