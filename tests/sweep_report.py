import json,glob,collections,statistics as st,sys
R=[json.loads(l) for f in sorted(glob.glob('sweep-out/w*.jsonl')) for l in open(f)]
R.sort(key=lambda o:o['i'])
S=[o for o in R if not o.get('unplaced')]
OP={(d:=json.loads(l))['i']:d for l in open('sweep-out/open.txt')}
pc=lambda v:f"{abs(v)*100:.1f}%"
# id: (area, improvement)
FIX={
'track-short':('Movement tracking','Correct walking distance that comes out too short: use footsteps from the motion sensor to set step length, and stop filling tracking gaps with "did not move"'),
'track-long':('Movement tracking','Reject jumps in the measured walking path: cap each move at a real walking speed and check it against the motion sensor'),
'track-drift':('Movement tracking','Close the loop at the end of the scan: when the first view is seen again, spread the leftover drift over the whole path'),
'scale-typed':('Scale','Refine the phone height during the scan (door tops, counters, ceiling) instead of leaning on typed height alone'),
'scale-untyped':('Scale','Require the height question, or offer a one-tap reference (a door or a sheet of paper), when no height was entered'),
'wall-unseen':('Scan coaching','Track which walls have had their floor line seen, and do not let the scan finish quietly until each has; name the direction to turn'),
'wall-fit':('Room shape','Improve the wall fit itself: tracking was not the limit here, so weight far floor points less and use the ceiling line more'),
'cut-missed':('Room shape','Detect corners and notches better: test for a cut-out wherever wall points sit well inside the fitted rectangle'),
'cut-ghost':('Room shape','Do not invent cut-outs: require wall evidence from two or more positions before cutting a corner out of a room'),
'floor-low':('Scan coaching','Show the tilt-down hint sooner and add a level line on screen, so more views include the floor'),
'floor-lost':('Room shape','Use views where floor is visible but was thrown away: accept narrow strips of floor at the bottom of the picture'),
'noisy':('Low light','Detect bad views from darkness or people walking through, retake them, and tell the user'),
'silent':('Result warnings','Warn when the size is probably wrong: base the warning on how well the walls agree, not only on guessed walls'),
'false-alarm':('Result warnings','Stop warning on good scans: require real disagreement before saying the size may be off'),
'noroom':('Scan coaching','Never end with "no room found": stop early, say the floor was not seen, and fall back to a rough size from the ceiling line'),
'furn-misplaced':('Furniture finding','Put lamps, chairs and side tables where their base meets the floor, not where the shade or seat would be; they land feet too close to you now'),
'furn-tiny':('Furniture finding','Run a second, zoomed-in look at small or far things: they covered too few pixels to be recognised'),
'furn-visible':('Furniture finding','Find pieces that were clearly in view but dropped: relax the evidence needed for a piece seen in several views'),
'furn-close':('Furniture finding','Handle pieces filmed from very close: use the top edge and side edges when the piece fills the picture'),
'furn-unseen':('Scan coaching','Show on the mini-map which parts of the room have not been looked at yet'),
'furn-type':('Furniture recognition','Fix the furniture type using height, size and position together, and offer the two most likely types when unsure'),
'furn-size':('Furniture recognition','Correct furniture size: use the size seen from the closest straight-on view, and snap to standard sizes'),
'furn-ghost':('Furniture finding','Drop pieces that are not really there: require two different viewing angles that agree on position'),
'furn-dup':('Furniture finding','Merge one piece that was found as two or more'),
'furn-as-clutter':('Clutter','Keep small furniture out of the clutter list: check its height and straight edges first'),
'clut-low':('Clutter','Spot flat piles (6 in or lower) by colour and texture against the floor, not by height'),
'clut-missed':('Clutter','Find taller piles that were missed: keep clutter seen in only a few views and mark it as "possible"'),
'clut-as-furn':('Clutter','Keep piles out of the furniture list: treat low, uneven, unlabelled shapes as clutter'),
'clut-ghost':('Clutter','Drop clutter patches with nothing under them: they come from label specks and position error'),
'door-missed':('Doors and windows','Find doors more reliably: accept a door when only its top or one side is visible'),
'door-ghost':('Doors and windows','Do not report doors that are not there: require a door-sized opening that touches the floor'),
'win-missed':('Doors and windows','Find more windows: merge partial sightings along a wall and lower the views needed'),
'win-ghost':('Doors and windows','Do not report windows that are not there: require agreement from two views'),
'kind':('Room type','Improve the room type guess: use size and door count as well as furniture, and ask when unsure'),
'layout-none':('Layouts','Never return an empty list: say the room is already well arranged, or that more furniture is needed, and offer an idea'),
'layout-one':('Layouts','Offer at least two different layouts up front, not one'),
'layout-slow':('Layouts','Show the first layout within a second and keep improving in the background'),
'finish-slow':('Speed','Speed up the wait after the scan stops, and show progress'),
}
def improve(o):
    c=[]; add=lambda k,score,ev:c.append((k,score,ev))
    if o.get('crash'): return [('crash',999,o['crash'])]
    v=max(1,o['views']); fl=o['floorViews']/v
    names=['top','right','bottom','left']
    weak=[(names[k],f[0]) for k,f in enumerate(o['foot']) if f[0]<15]
    if o.get('noroom'):
        add('noroom',100,f"No room found: {o['floorViews']} of {v} views had usable floor (the camera truly saw floor in {o['trueFloorViews']})")
    if fl<.6: add('floor-low',(1-fl)*22 if not o.get('noroom') else 90,f"Only {o['floorViews']} of {v} views had usable floor; the tilt hint was needed for {o['hintSecs']} s")
    lost=o['trueFloorViews']-o['floorViews']
    if lost>=4: add('floor-lost',lost/v*30,f"Floor was in view {o['trueFloorViews']} times but used only {o['floorViews']} times")
    if o['noisy']>=3: add('noisy',o['noisy']/v*30,f"{o['noisy']} of {v} views were thrown away as too noisy"+(' (dark room)' if o['dark'] else '')+(' (people walking through)' if o['people'] else ''))
    if weak: add('wall-unseen',6*len(weak)+(10 if o.get('guessed') else 0),"Floor line hardly seen on "+', '.join(f"the {n} wall ({k} points)" for n,k in weak)+(f"; the app guessed {o['guessed']}" if o.get('guessed') else ''))
    if o.get('noroom'): return c
    sh,trk,ce=o['shape'],o.get('shapeTracked'),o['camErr']
    if sh>.02:
        if trk is not None and trk<sh*.65:
            r=o['pathRatio']; k='track-short' if r<.85 else 'track-long' if r>1.15 else 'track-drift'
            d={'track-short':f"walked path measured {round((1-r)*100)}% too short",'track-long':f"walked path measured {round((r-1)*100)}% too long",'track-drift':f"position off by {o['pathRms']} in on average"}[k]
            add(k,sh*100*1.6,f"Proportions off {pc(sh)}; with perfect tracking it would be {pc(trk)} ({d})")
        else: add('wall-fit',sh*100*1.4,f"Proportions off {pc(sh)}, and still {pc(trk) if trk is not None else 'unknown'} with perfect tracking")
    if abs(ce)>.02: add('scale-typed' if o['typed'] else 'scale-untyped',abs(ce)*100*1.5,f"Everything measured {pc(ce)} too {'big' if ce>0 else 'small'} because phone height was misjudged"+(f" (typed height was off {pc(o['herr'])})" if o['typed'] else ' (no height entered)'))
    if o['err']>.08 and not o['warned']: add('silent',10+o['err']*60,f"Size was off {pc(o['err'])} and the app gave no warning")
    if o['err']<.04 and o['warned']: add('false-alarm',5,f"Size was only {pc(o['err'])} off, but the app warned it might be wrong")
    ex,mi=o.get('extra',0),o.get('missing',0)
    if o['cuts'] and not o['fCuts']: add('cut-missed',8+ex*60,f"Room is not a rectangle, but came out as one ({pc(ex)} extra floor area)")
    if not o['cuts'] and o['fCuts']: add('cut-ghost',8+mi*60,f"Plain rectangle, but the app cut a corner out ({pc(mi)} of the floor missing)")
    T=o.get('things',[]); F=[t for t in T if t['c']=='f']; C=[t for t in T if t['c']=='c']; n=max(1,len(F))
    miss=[t for t in F if not t.get('f') and not t.get('asClutter')]
    def lst(a): return ', '.join(t['nm'].lower() for t in a[:3])+(f" and {len(a)-3} more" if len(a)>3 else '')
    # a piece reported on empty floor while the same kind went missing in that room is one piece in the wrong place
    g=[x for x in o.get('ghosts',[]) if x['c']=='f']; mv=[]
    for x in list(g):
        t=next((t for t in miss if t['t']==x['t'] and t['max']>=60),None)
        if t: miss.remove(t); g.remove(x); mv.append(t)
    if mv: add('furn-misplaced',20*len(mv)/n+3,f"Found but drawn in the wrong place: {lst(mv)}")
    un=[t for t in miss if not t['max']]; ti=[t for t in miss if t['max'] and (t['max']<60 or t['views']<2)]; cl=[t for t in miss if t['max'] and t['max']>=1500 and t['views']>=2]; vi=[t for t in miss if t not in un and t not in ti and t not in cl]
    if un: add('furn-unseen',12*len(un)/n+2,f"Never in view: {lst(un)}")
    if ti: add('furn-tiny',14*len(ti)/n+2,f"Missed {lst(ti)}: at most {max(t['max'] for t in ti)} of 3,072 pixels")
    if cl: add('furn-close',16*len(cl)/n+2,f"Missed {lst(cl)}: filled up to {round(max(t['max'] for t in cl)/30.72)}% of the picture, {min(t['near'] for t in cl)} in away")
    if vi: add('furn-visible',20*len(vi)/n+3,f"Missed {lst(vi)}, though seen in up to {max(t['views'] for t in vi)} views")
    ty=[t for t in F if t.get('f') and t['as']!=t['t']]
    if ty: add('furn-type',12*len(ty)/n+2,"Wrong type: "+', '.join(f"{t['nm'].lower()} called {t['as']}" for t in ty[:3])+(f" and {len(ty)-3} more" if len(ty)>3 else ''))
    sz=[t for t in F if t.get('f') and abs(t['szErr'])>.35]
    if sz: add('furn-size',9*len(sz)/n+1.5,"Wrong size: "+', '.join(f"{t['nm'].lower()} {round(abs(t['szErr'])*100)}% too {'long' if t['szErr']>0 else 'short'}" for t in sz[:3]))
    dup=[t for t in F if t.get('dup',0)>1]
    if dup: add('furn-dup',5,f"Found more than once: {lst(dup)}")
    gc=[x for x in o.get('ghosts',[]) if x['c']=='c']
    if g: add('furn-ghost',4+2.5*len(g),f"{len(g)} piece{'s' if len(g)>1 else ''} reported where nothing stands: {', '.join(x['t'] for x in g[:4])}")
    if gc: add('clut-ghost',2+1.5*len(gc),f"{len(gc)} clutter patch{'es' if len(gc)>1 else ''} reported on empty floor")
    ac=[t for t in F if t.get('asClutter')]
    if ac: add('furn-as-clutter',7,f"Listed as clutter: {lst(ac)}")
    af=[t for t in C if t.get('asFurn')]; m=max(1,len(C))
    if af: add('clut-as-furn',7,f"{len(af)} pile{'s' if len(af)>1 else ''} listed as furniture ({', '.join(sorted(set(t['as'] for t in af)))})")
    cm=[t for t in C if not t.get('f') and not t.get('asFurn')]; lo=[t for t in cm if t['h']<=6]; hi=[t for t in cm if t['h']>6]
    if lo: add('clut-low',8*len(lo)/m+1.5,f"Missed {len(lo)} of {len(C)} piles that were 6 in high or lower")
    if hi: add('clut-missed',8*len(hi)/m+1.5,f"Missed {len(hi)} of {len(C)} piles taller than 6 in (up to {max(t['h'] for t in hi)} in)")
    q=o.get('open',{})
    # only doors and windows that really could be seen count against the app
    op=OP.get(o['i'],{}); ds=min(q.get('doorsTrue',0),op.get('doorsSeen',0)); ws=min(q.get('windowsTrue',0),op.get('windowsSeen',0)); dm=ds-q.get('doors',0); wm=ws-q.get('windows',0)
    if dm>0: add('door-missed',6+2*dm,f"Missed {dm} of {ds} door{'s' if ds>1 else ''} that {'were' if ds>1 else 'was'} in view")
    if q.get('doorsGhost'): add('door-ghost',5,f"{q['doorsGhost']} door{'s' if q['doorsGhost']>1 else ''} reported that {'do' if q['doorsGhost']>1 else 'does'} not exist")
    if wm>0: add('win-missed',2.5+wm,f"Missed {wm} of {ws} window{'s' if ws>1 else ''} that {'were' if ws>1 else 'was'} in view")
    if q.get('windowsGhost'): add('win-ghost',3,f"{q['windowsGhost']} window{'s' if q['windowsGhost']>1 else ''} reported that {'do' if q['windowsGhost']>1 else 'does'} not exist")
    if o['nItems']>=2 and not o['kindGroupOk']: add('kind',3,f"{o['type']} was "+(f"guessed as {o['kindAs'].lower()}" if o['kindAs'] else 'not identified'))
    found=sum(1 for t in F if t.get('f'))
    if o['options']==0: add('layout-none',6 if found else 3,f"Asked for \"{o['goal']}\" and got no layouts ({found} pieces found)")
    elif o['options']==1: add('layout-one',2.2,f"Asked for \"{o['goal']}\" and got one layout")
    if o['layoutMs']>2500: add('layout-slow',3+o['layoutMs']/2000,f"First layouts took {o['layoutMs']/1000:.1f} s of computing")
    if o['finishMs']>2500: add('finish-slow',3+o['finishMs']/2000,f"Working out the room took {o['finishMs']/1000:.1f} s after stopping")
    if len(c)<2: # a good scan: list its biggest remaining measured gaps, marked as small
        hv={k for k,_,_ in c}; m=[]
        if 'scale' not in ' '.join(hv): m.append((abs(ce),'scale-typed' if o['typed'] else 'scale-untyped',f"Small gap: everything {pc(ce)} too {'big' if ce>0 else 'small'} from phone height"))
        if not hv&{'track-short','track-long','track-drift','wall-fit'}: m.append((sh,'track-drift' if (trk or 0)<sh else 'wall-fit',f"Small gap: proportions {pc(sh)} off ({pc(trk or 0)} with perfect tracking)"))
        if 'finish-slow' not in hv: m.append((o['finishMs']/1e5,'finish-slow',f"Small gap: {o['finishMs']/1000:.1f} s wait after stopping (longer on a phone)"))
        for g0,k,e in sorted(m,reverse=True)[:2-len(c)]: add(k,min(1.5,g0*50),e)
    return sorted(c,key=lambda x:-x[1])
if __name__=='__main__':
    ok=[o for o in S if 'err' in o]; q=lambda a,f:sorted(a)[min(len(a)-1,int(len(a)*f))] if a else None
    print('lines',len(R),'valid',len(S),'measured',len(ok),'noroom',sum(1 for o in S if o.get('noroom')),'crash',[(o['i'],o['crash']) for o in S if o.get('crash')][:3],'types',len({o['type'] for o in S}),'unmatched',sum(1 for o in S if o.get('unmatched')),'oracleFail',[o['oracleFail'] for o in S if o.get('oracleFail')][:2])
    def line(n,a): 
        if a: print(f"{n:10} n{len(a):4} err med {q([o['err'] for o in a],.5)*100:.1f} p90 {q([o['err'] for o in a],.9)*100:.1f} max {max(o['err'] for o in a)*100:.0f} | shape med {q([o['shape'] for o in a],.5)*100:.1f} p90 {q([o['shape'] for o in a],.9)*100:.1f} -> tracked {q([o['shapeTracked'] for o in a if o.get('shapeTracked') is not None],.5)*100:.1f} {q([o['shapeTracked'] for o in a if o.get('shapeTracked') is not None],.9)*100:.1f} | finish {q([o['finishMs'] for o in a],.5)} layout {q([o['layoutMs'] for o in a],.5)}")
    line('all',ok)
    for b in ['small','normal','big']:
        line(b,[o for o in ok if (max(o['W'],o['L'])<110 and 'small' or max(o['W'],o['L'])<=300 and 'normal' or 'big')==b])
    for m in ['still','drift','walk']: line(m,[o for o in ok if o['mode']==m])
    line('rect',[o for o in ok if not o['cuts']]);line('cuts',[o for o in ok if o['cuts']]);line('typed',[o for o in ok if o['typed']]);line('untyped',[o for o in ok if not o['typed']])
    cnt=collections.Counter();sc=collections.Counter();few=0;tot=0
    for o in S:
        I=improve(o);tot+=len(I);few+=len(I)<2
        if len(I)<2: print('few',o['i'],o['type'],I)
        for k,s,e in I: cnt[k]+=1;sc[k]+=s
    print('improvements',tot,'sims with <2',few)
    for k,v in sc.most_common(): print(f"{k:16} sims {cnt[k]:4} score {v:.0f}")
