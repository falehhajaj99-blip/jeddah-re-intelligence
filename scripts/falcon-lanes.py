#!/usr/bin/env python3
"""Bakes public/geo/jeddah-lanes.bin, the neighbourhood streets the falcon page paves.

Usage: falcon-lanes.py <minor.json>     (a list of OpenStreetMap ways, highway = residential, living_street, unclassified, service, pedestrian, with tags and geometry; ODbL)

The courses are the open map's. It gives no widths, so the width of a carriageway is an estimate: the room between the houses on both sides
less a pavement, held between what is usual for that kind of street.
File: number of ways, then for each: points (1 byte), kind (1), width in decimetres (1), a spare byte, first point (2 x int32, degrees x 1e6), steps (2 x int16 each).
Kind: 0 street, 1 service lane or parking aisle, 2 driveway, 3 for walking.
"""
import json,math,os,struct,sys,gc;gc.disable()
from collections import defaultdict,Counter
R=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','public','geo','')
KX=math.cos(math.radians(21.6))*111320;KY=110720;T=16384;C=24
raw=open(R+'jeddah-buildings.bin','rb').read();n=struct.unpack_from('<I',raw)[0];idx=json.loads(raw[4:4+n]);base=4+n
ll=lambda mx,my:((mx*360-180)*KX,math.degrees(math.atan(math.sinh(math.pi*(1-2*my))))*KY)
G=defaultdict(list)
def edge(a,b):
    for i in range(int(min(a[0],b[0])//C),int(max(a[0],b[0])//C)+1):
        for j in range(int(min(a[1],b[1])//C),int(max(a[1],b[1])//C)+1):G[i,j].append((a,b))
for k,(o,l) in idx.items():
    x,y=map(int,k.split('/'));b=raw[base+o:base+o+l];m=struct.unpack_from('<I',b)[0];q=4
    for i in range(m):
        px,py,w,d,h,a,f=struct.unpack_from('<5HBB',b,q);q+=12
        if w*d<2500:continue
        cx,cy=ll((x+px/65536)/T,(y+py/65536)/T);a=-a/256*math.pi/2;c,s=math.cos(a),math.sin(a);w/=10;d/=10
        p=[(cx+u*w*c-v*d*s,cy+u*w*s+v*d*c) for u,v in((-.5,-.5),(.5,-.5),(.5,.5),(-.5,.5))]
        for e in range(4):edge(p[e-1],p[e])
    m=struct.unpack_from('<I',b,q)[0];q+=4
    for i in range(m):
        c,f,h=struct.unpack_from('<BBH',b,q);q+=4;p=[ll((x+u/65536)/T,(y+v/65536)/T) for u,v in struct.iter_unpack('<HH',b[q:q+c*4])];q+=c*4
        for e in range(c):edge(p[e-1],p[e])
def free(x,y,nx,ny,far=14):
    """how far the first house stands on each side"""
    L=Rr=far;seen=set()
    for t in(-10,0,10):
        for e in G.get((int((x+nx*t)//C),int((y+ny*t)//C)),()):
            if id(e) in seen:continue
            seen.add(id(e));(ax,ay),(bx,by)=e;dx,dy=bx-ax,by-ay;D=nx*dy-ny*dx
            if abs(D)<1e-9:continue
            u=((ax-x)*ny-(ay-y)*nx)/D
            if 0<=u<=1:
                s=((ax-x)*dy-(ay-y)*dx)/D
                if s>=0:Rr=min(Rr,s)
                else:L=min(L,-s)
    return L,Rr
W=json.load(open(sys.argv[1]));out=[];km=Counter();wd=Counter()
for w in W:
    t=w['tags'];h=t['highway'];g=[(p['lon'],p['lat']) for p in w['geometry']]
    if t.get('area')=='yes' or t.get('tunnel')=='yes' or len(g)<2:continue
    k=3 if h=='pedestrian' else 2 if t.get('service') in('driveway','drive-through') else 1 if h=='service' else 0
    P=[(a*KX,b*KY) for a,b in g];F=[];S=[(a,b,math.dist(a,b)) for a,b in zip(P,P[1:])];tot=sum(s[2] for s in S);km[k]+=tot/1000
    if tot<4:continue
    step=max(15,tot/12);u=step/2;run=0
    for a,b,L in S:
        while u<run+L:
            q=(u-run)/L;l,r=free(a[0]+(b[0]-a[0])*q,a[1]+(b[1]-a[1])*q,-(b[1]-a[1])/L,(b[0]-a[0])/L);F.append((l+r)/2 if min(l,r)>.8 else min(l,r)+3);u+=step
        run+=L
    F.sort();m=F[len(F)//3] if F else 14
    try:ln=int(t['lanes'])
    except:ln=0
    lo,use,hi=[(5.5,8.5,11),(4,6,7),(3,3.4,4),(4,5,7)][k];width=max(lo,min(hi,2*m-3.4)) if m<13 else use
    if ln:width=max(width,ln*3.1+.6)
    width=min(width,25);wd[k,round(width)]+=1
    f=g[:1] # no step longer than two bytes can hold
    for a,c in zip(g,g[1:]):
        n=int(max(abs(c[0]-a[0]),abs(c[1]-a[1]))*1e6//30000)+1;f+=[(a[0]+(c[0]-a[0])*i/n,a[1]+(c[1]-a[1])*i/n) for i in range(1,n+1)]
    g=f
    for i in range(0,len(g)-1,200):out.append((g[i:i+201],k,round(width*10)))
b=[struct.pack('<I',len(out))]
for g,k,w in out:
    q=[(round(a*1e6),round(c*1e6)) for a,c in g];b.append(struct.pack('<4B2i',len(q),k,w,0,*q[0]))
    for a,c in zip(q,q[1:]):
        d=(c[0]-a[0],c[1]-a[1]);assert max(map(abs,d))<32768;b.append(struct.pack('<2h',*d))
b=b''.join(b);open(R+'jeddah-lanes.bin','wb').write(b);print(len(out),'ways',len(b),'bytes',{k:round(v) for k,v in km.items()},'km');print(sorted(wd.items()))
