#!/usr/bin/env python3
"""Bakes public/geo/jeddah-roads.json, the main roads the falcon page builds.

Usage: falcon-roads.py <ways.json>     (a list of OpenStreetMap ways, highway = motorway to tertiary and their links, with tags, nodes and geometry; ODbL)

Lanes: the mapped number, else the most usual on the same road, else the usual for the class. Flyovers are bridges that pass over
another road; their height is an estimate from the mapped layer. Tunnels are left out.
"""
import json,math,heapq,os,sys
from collections import defaultdict,Counter
KX=math.cos(math.radians(21.6))*111320; KY=110720
ws=json.load(open(sys.argv[1])); BASE=['tertiary','secondary','primary','trunk','motorway']
W=[]
for w in ws:
    t=w['tags']; h=t['highway']; link=h.endswith('_link'); c=BASE.index(h[:-5] if link else h)
    if t.get('area')=='yes' or len(w['geometry'])<2: continue
    one=t.get('oneway') in('yes','1','-1') or t.get('junction')=='roundabout' or (link and t.get('oneway')!='no') or (c==4)
    g=[(p['lon']*KX,p['lat']*KY) for p in w['geometry']]; n=list(w['nodes'])
    if t.get('oneway')=='-1': g.reverse(); n.reverse()
    lay=int(t['layer']) if t.get('layer','').lstrip('-').isdigit() else 0
    br=t.get('bridge') in('yes','viaduct'); tu=t.get('tunnel')=='yes'
    try: ln=int(t['lanes'])
    except: ln=None
    W.append(dict(c=c,link=link,one=one,g=g,n=n,br=br,lay=lay or (1 if br else -1 if tu else 0),tu=tu,ln=ln,nm=t.get('name','')))
# lanes: the mapped number; else what the same road has elsewhere; else the usual for its class
by=defaultdict(Counter)
for w in W:
    if w['ln'] and w['nm']: by[w['nm'],w['c'],w['link'],w['one']][w['ln']]+=1
DEF={0:1,1:2,2:3,3:3,4:3}; src=Counter()
for w in W:
    k=by.get((w['nm'],w['c'],w['link'],w['one'])) if w['nm'] else None
    if w['ln']: src['mapped']+=1
    elif k: w['ln']=k.most_common(1)[0][0]; src['same road']+=1
    else: w['ln']=(1 if w['link'] else DEF[w['c']]) if w['one'] else 2*(1 if w['link'] else max(1,DEF[w['c']]-1)); src['usual']+=1
    w['ln']=max(1,min(6 if w['one'] else 8,w['ln']))
print(src)
# flyovers: groups of joined bridge pieces of which one passes over another road (a bridge over a drain stays flat)
def cross(a,b,c,d):
    f=lambda p,q,r:(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]); return f(a,b,c)*f(a,b,d)<0 and f(c,d,a)*f(c,d,b)<0
G=defaultdict(set)
for i,w in enumerate(W):
    for a,b in zip(w['g'],w['g'][1:]):
        m=max(1,int(math.dist(a,b)//60)+1)
        for k in range(m+1): G[int((a[0]+(b[0]-a[0])*k/m)//100),int((a[1]+(b[1]-a[1])*k/m)//100)].add(i)
B=[i for i,w in enumerate(W) if w['br'] and w['lay']>0]; par={i:i for i in B}
def fd(x):
    while par[x]!=x: x=par[x]
    return x
nb=defaultdict(list)
for i in B:
    for n in W[i]['n']: nb[n].append(i)
for l in nb.values():
    for j in l[1:]: par[fd(j)]=fd(l[0])
over=set()
for i in B:
    w=W[i]; near=set()
    for p in w['g']:
        for dx in(-1,0,1):
            for dy in(-1,0,1): near|=G[int(p[0]//100)+dx,int(p[1]//100)+dy]
    for j in near:
        v=W[j]
        if j!=i and v['lay']<w['lay'] and any(cross(a,b,c,d) for a,b in zip(w['g'],w['g'][1:]) for c,d in zip(v['g'],v['g'][1:])): over.add(fd(i)); break
fly=[i for i in B if fd(i) in over]; print('bridge pieces',len(B),'flyovers',len(fly),'groups',len(over))
P={}; H={}
for w in W:
    for n,p in zip(w['n'],w['g']): P[n]=p
for i in fly:
    W[i]['fly']=True
    for n in W[i]['n']: H[n]=max(H.get(n,0),7.0*W[i]['lay'])
adj=defaultdict(list); use=defaultdict(list)
for i,w in enumerate(W):
    for k,n in enumerate(w['n']): use[n].append((i,k))
    if w.get('fly') or w['tu']: continue
    for a,b in zip(w['n'],w['n'][1:]): d=math.dist(P[a],P[b]); adj[a].append((b,d)); adj[b].append((a,d))
SL=0.052; q=[(-h,n) for n,h in H.items()]; heapq.heapify(q); FIX=set(H)
while q:
    h,n=heapq.heappop(q); h=-h
    if h<H.get(n,0): continue
    for m,d in adj[n]:
        k=h-d*SL
        if m not in FIX and k>H.get(m,0)+1e-6: H[m]=k; heapq.heappush(q,(-k,m))
# join pieces of one road into long lines
key=lambda w:(w['c'],w['link'],w['one'],w['ln'],w['tu'])
end=defaultdict(list)
for i,w in enumerate(W): end[w['n'][0]].append(i); end[w['n'][-1]].append(i)
done=set(); CH=[]
def nxt(i,n):
    l=[j for j in set(end[n]) if j!=i and j not in done and key(W[j])==key(W[i])]
    if len(l)!=1 or len([1 for j,k in use[n] if key(W[j])==key(W[i])])!=2: return None
    j=l[0]; ok=W[j]['n'][0]==n if W[i]['one'] else True; return j if ok else None
def bend(a,b,c): 
    u=(b[0]-a[0],b[1]-a[1]);v=(c[0]-b[0],c[1]-b[1]); return (u[0]*v[0]+u[1]*v[1])/((math.hypot(*u)*math.hypot(*v)) or 1)
order=sorted(range(len(W)),key=lambda i:(0 if not any(W[j]['n'][-1]==W[i]['n'][0] and key(W[j])==key(W[i]) for j in end[W[i]['n'][0]] if j!=i) else 1))
for i in order:
    if i in done: continue
    done.add(i); w=W[i]; n=list(w['n']); f=[bool(w.get('fly'))]*(len(n)-1); cur=i
    while True:
        j=nxt(cur,n[-1])
        if j is None: break
        m=W[j]['n'] if W[j]['n'][0]==n[-1] else W[j]['n'][::-1]
        if bend(P[n[-2]],P[n[-1]],P[m[1]])<0.6: break
        done.add(j); n+=m[1:]; f+=[bool(W[j].get('fly'))]*(len(m)-1); cur=j
    if w['tu']: continue
    CH.append(dict(c=w['c'],link=w['link'],one=w['one'],ln=w['ln'],n=n,f=f))
ss=lambda x:x*x*(3-2*x)
def hh(n): h=H.get(n,0); return h
for c in CH:
    p=[];h=[];fl=[]
    for k,(a,b) in enumerate(zip(c['n'],c['n'][1:])):
        A,Bb=P[a],P[b]; d=math.dist(A,Bb); ha,hb=hh(a),hh(b); mx=18 if (ha>0 or hb>0) and not c['f'][k] else 50; m=max(1,math.ceil(d/mx))
        for t in range(m): u=t/m; p.append((A[0]+(Bb[0]-A[0])*u,A[1]+(Bb[1]-A[1])*u)); x=max(ha+(hb-ha)*u,ha-d*u*SL,hb-d*(1-u)*SL,0) if not c['f'][k] else ha+(hb-ha)*u; h.append(x); fl.append(c['f'][k])
    p.append(P[c['n'][-1]]); h.append(hh(c['n'][-1])); fl.append(False)
    c['p']=p; c['h']=[7*ss(min(1,x/7)) if x<=7 else x for x in h]; c['fl']=fl
    c['w']=(c['ln']*3.6+(2.2 if c['c']>=3 and not c['link'] else 1.0)) if c['ln']>1 else 5.6
# neighbours running alongside
S=defaultdict(list)
def dirs(p,k): a=p[max(0,k-1)];b=p[min(len(p)-1,k+1)]; l=math.dist(a,b) or 1; return (b[0]-a[0])/l,(b[1]-a[1])/l
for ci,c in enumerate(CH):
    for k in range(len(c['p'])-1):
        a,b=c['p'][k],c['p'][k+1]; l=math.dist(a,b)
        if l<.01: continue
        d=((b[0]-a[0])/l,(b[1]-a[1])/l); m=max(1,round(l/12))
        for t in range(m): u=(t+.5)/m; x,y=a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u; S[int(x//50),int(y//50)].append((x,y,d[0],d[1],ci,c['h'][k]))
for ci,c in enumerate(CH):
    c['L']=[];c['R']=[]
    for k,p in enumerate(c['p']):
        d=dirs(c['p'],k); bl=br=None
        for i in(-1,0,1):
            for j in(-1,0,1):
                for x,y,ex,ey,cj,hz in S.get((int(p[0]//50)+i,int(p[1]//50)+j),()):
                    if cj==ci: continue
                    s=d[0]*ex+d[1]*ey
                    if abs(s)<.93: continue
                    rx,ry=x-p[0],y-p[1]; al=rx*d[0]+ry*d[1]; r=rx*d[1]-ry*d[0]   # r>0: to the right
                    if abs(al)>8 or abs(r)<3 or abs(r)>48: continue
                    if r>0: br=min(br or (99,),(r,cj,s,hz))
                    else: bl=min(bl or (99,),(-r,cj,s,hz))
        c['L'].append(bl); c['R'].append(br)
# no two carriageways side by side may overlap
for _ in range(3):
    T=[]
    for c in CH:
        q=sorted(1/( (n[0]-1.2)/((c['w']+CH[n[1]]['w'])/2) ) for s in('L','R') for n in c[s] if n)
        f=q[int(len(q)*.6)] if len(q)>3 else 0; T.append(max(c['ln']*2.9,c['w']/f) if f>1 else c['w'])
    for c,t in zip(CH,T): c['w']=t
out=[]
for c in CH:
    X=[round(p[0]/KX*1e6) for p in c['p']];Y=[round(p[1]/KY*1e6) for p in c['p']]
    gap=lambda s,twin:[0 if not n or ((hz>.4 or n[3]>.4) and not(twin and hz>.4 and abs(n[3]-hz)<.8 and n[2]<0 and n[0]-(c['w']+CH[n[1]]['w'])/2<5)) else max(1 if hz>.4 else 0,min(250,round((n[0]-(c['w']+CH[n[1]]['w'])/2)*10))) for n,hz in zip(c[s],c['h'])]
    dl=lambda a:[a[0]]+[b-a_ for a_,b in zip(a,a[1:])]
    h=[round(x*10) for x in c['h']]
    out.append([c['c'],(1 if c['link'] else 0)|(2 if c['one'] else 0),c['ln'],round(c['w']*10),dl(X),dl(Y),dl(h) if any(h) else 0,[k for k,f in enumerate(c['fl']) if f] or 0,gap('L',1),gap('R',0)])
# open junctions: plain asphalt where roads really cross
J=[]; cu=defaultdict(list)
for ci,c in enumerate(CH):
    nn=c['n']
    for k,n in enumerate(nn): a=P[nn[max(0,k-1)]];b=P[nn[min(len(nn)-1,k+1)]]; l=math.dist(a,b) or 1; cu[n].append((ci,(b[0]-a[0])/l,(b[1]-a[1])/l))
for n,l in cu.items():
    if len(l)<2 or H.get(n,0)>.5: continue
    if any(abs(a[1]*b[1]+a[2]*b[2])<.75 for i,a in enumerate(l) for b in l[i+1:]):
        r=sorted((CH[a[0]]['w'] for a in l),reverse=True); J+= [round(P[n][0]/KX*1e6),round(P[n][1]/KY*1e6),round(r[0]*5+4)]
s=json.dumps({'r':out,'j':J},separators=(',',':')); open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','public','geo','jeddah-roads.json'),'w').write(s)
import gzip; print(len(out),'lines',sum(len(c['p']) for c in CH),'points',len(J)//3,'junctions',len(s),'gz',len(gzip.compress(s.encode())))
