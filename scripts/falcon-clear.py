"""Takes out of jeddah-buildings.bin the outlines that stand on a main road.

The automatic building outlines (Microsoft) take sign gantries, tunnel mouths, road markings and lorries for roofs here and there.
An outline with half or more of its area on a carriageway of jeddah-roads.json is dropped; nothing is added or moved.
Run it again after falcon-buildings.py, falcon-fill.py or falcon-roads.py: a second run finds nothing left to drop.
"""
import json,math,os,struct,gc;gc.disable()
from collections import defaultdict
R=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','public','geo','')
raw=open(R+'jeddah-buildings.bin','rb').read();n=struct.unpack_from('<I',raw)[0];idx=json.loads(raw[4:4+n]);base=4+n
KX=math.cos(math.radians(21.6))*111320;KY=110720;T=16384
ll=lambda mx,my:((mx*360-180)*KX,math.degrees(math.atan(math.sinh(math.pi*(1-2*my))))*KY)
B=[]
for k,(o,l) in idx.items():
    x,y=map(int,k.split('/'));b=raw[base+o:base+o+l];m=struct.unpack_from('<I',b)[0];q=4
    for i in range(m):
        px,py,w,d,h,a,f=struct.unpack_from('<5HBB',b,q);q+=12;cx,cy=ll((x+px/65536)/T,(y+py/65536)/T);a=-a/256*math.pi/2;c,s=math.cos(a),math.sin(a);w/=10;d/=10
        B.append(([(cx+u*w*c-v*d*s,cy+u*w*s+v*d*c) for u,v in((-.5,-.5),(.5,-.5),(.5,.5),(-.5,.5))],h/10,f,w*d,k,'b',i))
    m=struct.unpack_from('<I',b,q)[0];q+=4
    for i in range(m):
        c,f,h=struct.unpack_from('<BBH',b,q);q+=4;p=[ll((x+u/65536)/T,(y+v/65536)/T) for u,v in struct.iter_unpack('<HH',b[q:q+c*4])];q+=c*4
        A=abs(sum(p[j][0]*p[(j+1)%c][1]-p[(j+1)%c][0]*p[j][1] for j in range(c)))/2;B.append((p,h/10,f,A,k,'p',i))
rd=json.load(open(R+'jeddah-roads.json'));S=[];g=defaultdict(list)
for c,fl,ln,w,X,Y,H,F,L,Rr in rd['r']:
    x=y=0;P=[]
    for a,b in zip(X,Y):x+=a;y+=b;P.append((x/1e6*KX,y/1e6*KY))
    hs=[];z=0
    for v in (H or [0]*len(P)):z+=v;hs.append(z/10)
    for j,(a,b) in enumerate(zip(P,P[1:])):
        L_=math.dist(a,b)
        if L_<.05:continue
        i=len(S);S.append((a,b,L_,w/20,c,max(hs[j],hs[j+1])))
        for t in {(int((a[0]+(b[0]-a[0])*u/(int(L_//15)+1))//30),int((a[1]+(b[1]-a[1])*u/(int(L_//15)+1))//30)) for u in range(int(L_//15)+2)}:g[t].append(i)
def road(x,y):
    r=None
    for i in(-1,0,1):
        for j in(-1,0,1):
            for s in g.get((int(x//30)+i,int(y//30)+j),()):
                a,b,L,hw,c,h=S[s];t=((x-a[0])*(b[0]-a[0])+(y-a[1])*(b[1]-a[1]))/L/L;t=max(0,min(1,t));d=math.hypot(a[0]+(b[0]-a[0])*t-x,a[1]+(b[1]-a[1])*t-y)-hw
                if d<-.3 and (r is None or d<r[0]):r=(d,c,h)
    return r
def ins(x,y,p):
    c=False
    for i in range(len(p)):
        a,b=p[i],p[i-1]
        if (a[1]>y)!=(b[1]>y) and x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0]:c=not c
    return c
drop=set();N=6
for p,h,f,A,k,t,i in B:
    X=[q[0] for q in p];Y=[q[1] for q in p];x0,x1,y0,y1=min(X),max(X),min(Y),max(Y)
    if not any(road(x0+(x1-x0)*u,y0+(y1-y0)*v) for u,v in((.5,.5),(.3,.3),(.7,.7),(.3,.7),(.7,.3))):continue
    n=on=0
    for u in range(N):
        for v in range(N):
            x=x0+(x1-x0)*(u+.5)/N;y=y0+(y1-y0)*(v+.5)/N
            if ins(x,y,p):n+=1;on+=bool(road(x,y))
    if n and on/n>=.5:drop.add((k,t,i))
print(len(B),'outlines,',len(drop),'on a road')
if drop:
    new={};body=b''
    for k,(o,l) in idx.items():
        b=raw[base+o:base+o+l];m=struct.unpack_from('<I',b)[0];bx=[b[4+i*12:16+i*12] for i in range(m) if (k,'b',i) not in drop];q=4+m*12;m=struct.unpack_from('<I',b,q)[0];q+=4;ps=[]
        for i in range(m):
            e=q+4+b[q]*4
            if (k,'p',i) not in drop:ps.append(b[q:e])
            q=e
        t=struct.pack('<I',len(bx))+b''.join(bx)+struct.pack('<I',len(ps))+b''.join(ps);new[k]=[len(body),len(t)];body+=t
    j=json.dumps(new,separators=(',',':')).encode();j+=b' '*(-len(j)%4);assert len(j)+4<=32768,len(j) # the page asks for the first 32 KB to read the index
    open(R+'jeddah-buildings.bin','wb').write(struct.pack('<I',len(j))+j+body)
