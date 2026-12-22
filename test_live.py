import os, asyncio, time
os.environ['DB']=':memory:'
os.environ.pop('LLM_KEY',None)
from aiohttp.test_utils import TestClient,TestServer
from server import app,db,tick
from cricket import delivery,points

async def test():
    b=delivery({},'Wd')
    assert b['total']==1 and b['overs']=='0.0'
    for i in range(6):
        b=delivery(b,1)
    assert b['complete'] and b['overRuns']==7 and b['overs']=='1.0'
    assert [points(i,'0-5') for i in (5,6,10,11)]==[10,3,3,0]
    async with TestClient(TestServer(app)) as c:
        base='/api/matches/demo/'
        assert await (await c.get('/api/health')).json()=={'status':'ok'}
        d=dict(email='test@example.org',password='testlong123',name='Fan',role='admin')
        for route in ['signup','login']:
            result=await (await c.post('/api/auth/'+route,json=d)).json()
            assert result['user']['role']=='fan'
        headers={'Authorization':'Bearer '+result['token']}
        async def post(route,**data):
            return await c.post(base+route,json=data,headers=headers)
        assert (await post('simulate')).status==403
        assert (await c.post(base+'simulate')).status==401
        pick=dict(innings=1,over=2,bucket='6-10')
        assert sorted(r.status for r in await asyncio.gather(post('predictions',**pick),post('predictions',**pick)))==[200,409]
        assert (await post('predictions',innings=1,over=1,bucket='11+')).status==409
        assert (await post('chat',text='you idiot')).status==422
        for _ in range(4):
            assert (await post('chat',text='Go team')).status==200
        assert (await post('chat',text='Go team')).status==429
        assert 'only answer' in (await (await post('ask',question='Tomorrow?')).json())['answer']
        db.execute("UPDATE users SET role='admin'")
        assert (await post('simulate')).status==200
        async def connect(seq):
            return await c.ws_connect('/ws?matchId=demo&since='+str(seq))
        sockets=await asyncio.gather(*(connect(2) for _ in range(50)))
        async def watch(s):
            lag=[]
            for seq in range(3,6):
                event=await asyncio.wait_for(s.receive_json(),4)
                while event['type']!='ball':
                    event=await s.receive_json()
                assert event['seq']==seq
                lag.append(time.time()*1000-event['ts'])
            return max(lag)
        worst=max(await asyncio.gather(*(watch(s) for s in sockets)))
        print('50 clients, 150 deliveries, worst local ms',round(worst,2))
        assert worst<1000
        await asyncio.gather(*(s.close() for s in sockets))
        for _ in range(15):
            tick()
        s=await connect(5)
        for seq in range(6,21):
            assert (await s.receive_json())['seq']==seq
        await s.close()
        assert len((await (await c.get(base+'balls?since=5')).json())['balls'])>=15
        print('Replay and API checks passed')
asyncio.run(test())
