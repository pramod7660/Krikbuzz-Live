import random

BUCKETS = ['0-5','6-10','11+']
TEAMS = ['Hyderabad Hawks','Mumbai Tide']
PLAYERS = ['A. Rao','V. Sen','R. Das','K. Dev','S. Gill','N. Shah','R. Roy','P. Raj','M. Khan','A. Jain','H. Patel']

def points(runs, bucket):
    actual = int(runs >= 6) + int(runs >= 11)
    return [10,3,0][abs(actual - BUCKETS.index(bucket))]

def delivery(prev, outcome=None):
    seq = prev.get('seq',0)+1
    inn = prev.get('innings',1)+int(prev.get('ended',False))
    if prev.get('ended'):
        prev = {}
    legal = prev.get('legalBalls',0)
    over = legal//6+1
    a,b = prev.get('pair',[0,1])
    bat = PLAYERS[a]
    stats = prev.get('batting',{}).copy()
    result = outcome if outcome is not None else random.choice([0,0,0,1,1,1,1,2,2,3,4,4,6,'W','Wd','Nb'])
    extra = result in ('Wd','Nb')
    wicket = result == 'W'
    runs = 1 if extra else 0 if wicket else result
    stats[bat] = stats.get(bat,0)+(0 if extra else runs)
    wickets = prev.get('wickets',0)+wicket
    total = prev.get('total',0)+runs
    subtotal = runs+(prev['overRuns'] if prev.get('over')==over else 0)
    if wicket:
        a = wickets+1
    elif not extra and runs%2:
        a,b = b,a
    label = f'{legal//6}.{legal%6+1}'
    legal += int(not extra)
    complete = not extra and legal%6==0
    if complete:
        a,b = b,a
    ended = legal==30 or wickets==10
    desc = {'W':'Out! The wicket falls.', 'Wd':'Wide, one extra.', 'Nb':'No-ball, one extra.',0:'A dot ball.',1:'A single.',2:'Two runs.',3:'Three runs.',4:'Four! To the boundary.',6:'Six! Over the ropes.'}
    return dict(type='ball',matchId='demo',seq=seq,innings=inn,team=TEAMS[(inn-1)%2],
        over=over,ball=label,legal=not extra,legalBalls=legal,overs=f'{legal//6}.{legal%6}',
        runs=runs,result=str(result),wicket=wicket,wickets=wickets,total=total,
        runRate=round(total*6/legal,2) if legal else 0,overRuns=subtotal,
        batter=bat,batting=stats,pair=[a,b],ended=ended,complete=complete,
        nextPick=[inn+1,1] if ended or over==5 and not complete else [inn,over+int(not complete)],
        commentary=bat+' · '+desc[result])

def facts(b):
    best=max(b['batting'].values())
    names=', '.join(k for k,v in b['batting'].items() if v==best)
    return {'top scorer':f'{names} lead with {best} runs.',
            'score':f"{b['team']} are {b['total']}/{b['wickets']} after {b['overs']} overs.",
            'run rate':f"Current run rate is {b['runRate']}.",
            'wickets':f"{b['wickets']} wickets down.",
            'this over':f"{b['overRuns']} runs in over {b['over']}.",
            'last ball':b['commentary']}
