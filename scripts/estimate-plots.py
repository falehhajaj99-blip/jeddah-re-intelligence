"""Estimate plots for all of Jeddah from OPEN data only (street lines + building outlines). No imagery is read.
block = land between streets; plots = straight cuts through the gaps between neighbouring buildings, then sides that nearly
line up along a street, a back line or a party wall are drawn as one shared straight line.
k=1: one plot around a mapped building; k=2: a plot inferred from the size of its neighbours in the row (empty, or its building
is missing from the open data); k=0: undivided area (open land, or buildings missing from the open data).
These are ESTIMATES, not official boundaries. See the pull request for how close they are to real plot records.
Run in an empty folder: pip install pyarrow shapely pyproj numpy tippecanoe && python3 estimate-plots.py
Then copy jeddah-plots.pmtiles to public/geo/. Input: Overture Maps 2026-12-16 (OpenStreetMap + Microsoft outlines, ODbL)."""
import warnings; warnings.filterwarnings('ignore')
import os, pyarrow.dataset as ds, pyarrow.fs as fs, pyarrow.compute as pc
import pyarrow.parquet as pq, shapely, numpy as np, json, sys
from shapely import wkb, STRtree
from shapely.geometry import box, Polygon, LineString
from shapely.ops import unary_union, transform
from shapely.affinity import rotate, translate
from pyproj import Transformer
F=Transformer.from_crs(4326,32637,always_xy=True).transform; B=Transformer.from_crs(32637,4326,always_xy=True).transform
HALF=dict(motorway=20,trunk=18,primary=13,secondary=10,tertiary=7,residential=4,unclassified=4,living_street=4,service=2.5,unknown=3)
def load(bfile='building.parquet',sfile='segment.parquet'):
    g=lambda t:[transform(F,wkb.loads(x)) for x in t['geometry'].to_pylist()]
    b=[x.buffer(0) for x in g(pq.read_table(bfile,columns=['geometry']))]; b=[x for x in b if x.area>40]
    t=pq.read_table(sfile,columns=['geometry','class','subtype']); s=[(x,c) for x,c,st in zip(g(t),t['class'].to_pylist(),t['subtype'].to_pylist()) if st=='road' and c in HALF]
    return b,s
def fetch():
    s3=fs.S3FileSystem(anonymous=True,region='us-west-2',proxy_options=os.environ.get('HTTPS_PROXY')); f=lambda k:pc.field('bbox',k)
    W=(f('xmin')>39.0)&(f('xmax')<39.45)&(f('ymin')>21.2)&(f('ymax')<22.0)
    for th,ty,c in (('buildings','building',['geometry']),('transportation','segment',['geometry','class','subtype']),('base','land_use',['geometry','class','subtype']),('base','water',['geometry','class','subtype'])):
        if not os.path.exists(f'city_{ty}.parquet'):
            pq.write_table(ds.dataset(f'overturemaps-us-west-2/release/2026-12-16.0/theme={th}/type={ty}/',filesystem=s3,format='parquet').to_table(filter=W,columns=c),f'city_{ty}.parquet')
fetch()
def angle(p):
    r=p.minimum_rotated_rectangle.exterior.coords; e=max(zip(r[:-1],r[1:]),key=lambda q:np.hypot(q[1][0]-q[0][0],q[1][1]-q[0][1]))
    return np.degrees(np.arctan2(e[1][1]-e[0][1],e[1][0]-e[0][0]))
C=dict(small=90,yard=3.5,pen=40.,ov=1.5,tol=2.5,near=4.0,vt=.25)
def split2(poly,bl,out,depth=0):
    if poly.area<60: return
    if len(bl)<=1 or depth>60: out.append((poly,bl)); return
    x0,y0,x1,y1=poly.bounds; best=None
    for ax in (0,1):
        iv=sorted((b.bounds[ax],b.bounds[ax+2]) for b in bl); end=iv[0][1]
        L=(x1-x0,y1-y0)[ax] or 1; short=(y1-y0) if ax==0 else (x1-x0)
        for lo,hi in iv[1:]:
            if lo>end-C['ov']:
                m=(lo+end)/2; w=lo-end; rel=(m-(x0,y0)[ax])/L
                sc=min(w,6)-abs(rel-.5)*2-short/C['pen']
                if best is None or sc>best[0]: best=(sc,ax,m)
            end=max(end,hi)
    if best is None: out.append((poly,bl)); return
    _,ax,m=best
    A,B_=(box(x0-1,y0-1,m,y1+1),box(m,y0-1,x1+1,y1+1)) if ax==0 else (box(x0-1,y0-1,x1+1,m),box(x0-1,m,x1+1,y1+1))
    for h in (A,B_):
        q=poly.intersection(h)
        for part in getattr(q,'geoms',[q]):
            if part.geom_type=='Polygon': split2(part,[b for b in bl if part.contains(b.representative_point())],out,depth+1)
class DS: # groups of sides that share a line
    def __init__(s,n): s.p=list(range(n))
    def f(s,i):
        while s.p[i]!=i: s.p[i]=s.p[s.p[i]]; i=s.p[i]
        return i
def snap(R):
    """R: plot boxes. Sides that nearly line up along a street, a back line or a party wall become one straight line."""
    for ax in (0,1):
        S=[(R[i][ax+2*h],R[i][1-ax],R[i][3-ax],i,h) for i in range(len(R)) for h in (0,1)]; S.sort(); n=len(S); d=DS(n); lo=[s[0] for s in S]; hi=lo[:]
        E=[]
        for i in range(n):
            for j in range(i+1,n):
                g=S[j][0]-S[i][0]
                if g>C['tol']: break
                if S[i][3]==S[j][3]: continue
                if S[j][1]<S[i][2]+C['near'] and S[i][1]<S[j][2]+C['near']: E.append((g,i,j))
        mem=[[i] for i in range(n)]
        for g,i,j in sorted(E):
            a,b=d.f(i),d.f(j)
            if a==b: continue
            l,h=min(lo[a],lo[b]),max(hi[a],hi[b])
            if h-l>C['tol']: continue
            if {S[k][3] for k in mem[a]}&{S[k][3] for k in mem[b]} and any(S[k][3]==S[m][3] and S[k][4]!=S[m][4] for k in mem[a] for m in mem[b]): continue
            d.p[b]=a; lo[a],hi[a]=l,h; mem[a]+=mem[b]
        for r in range(n):
            if d.f(r)==r and len(mem[r])>1:
                v=float(np.median([S[k][0] for k in mem[r]]))
                for k in mem[r]: R[S[k][3]][ax+2*S[k][4]]=v
    return R
def polys(g): return [x for x in getattr(g,'geoms',[g]) if x.geom_type=='Polygon' and not x.is_empty]
def clean(g): return polys(g.buffer(-1.5,join_style=2).buffer(1.5,join_style=2)) if not g.is_empty else []
def block(blk,bs):
    big=[b for b in bs if b.area>=C['small']]
    if not big: return [(blk,0)]
    a=np.radians([angle(b)*4 for b in big]); w=np.array([b.area for b in big]); a=np.degrees(np.arctan2((w*np.sin(a)).sum(),(w*np.cos(a)).sum()))/4
    o=blk.centroid; Rt=lambda g,k:rotate(g,k*a,origin=o); K=Rt(blk,-1); out=[]; split2(K,[Rt(b,-1) for b in big],out); Y=C['yard']; bx=[]
    for p,bl in out:
        if not bl: continue
        x=unary_union(bl).bounds; b0=p.bounds
        bx.append([max(b0[0],x[0]-Y),max(b0[1],x[1]-Y),min(b0[2],x[2]+Y),min(b0[3],x[3]+Y)])
    bx=snap(bx); res=[]; used=[]
    for r in bx:
        q=K.intersection(box(*r))
        for u in used:
            if u.intersects(q) and u.intersection(q).area>.5: q=q.difference(u)
        q=max(polys(q),key=lambda g:g.area,default=None)
        if q is None or q.area<60: continue
        used.append(q); res.append((q,1))
    U=unary_union([u.buffer(.05,join_style=2) for u in used]) if used else Polygon()
    free=[g for g in clean(K.difference(U)) if g.area>=60]; built=len(res); inf=[x for g in free for x in vacant(g,bx,K)]
    # a few buildings say little about a large empty block: then its open land stays undivided
    res+=inf if sum(k==2 for _,k in inf)<=2*built+2 else [(g,0) for g in free]
    # undivided land in one block is one outline, not several made-up pieces
    op=[g for g,k in res if not k]
    if len(op)>1:
        u=unary_union([g.buffer(.6) for g in op]).buffer(-.6).simplify(.4); res=[r for r in res if r[1]]+[(Polygon(g.exterior,[i for i in g.interiors if Polygon(i).area>150]),0) for g in polys(u)]
    return [(Rt(q,1),k) for q,k in res if not q.is_empty]
def vacant(g,bx,K):
    """Open land in a row of plots: cut at the row's back line and at the neighbours' usual width, when that fits."""
    k=K.bounds; ax=0 if k[2]-k[0]>=k[3]-k[1] else 1; gb=g.bounds; best=None
    nb=[r for r in bx if box(*r).distance(g)<30]
    if len(nb)<2: return [(g,0)]
    for A in (ax,1-ax):  # A: direction along the street row
        O=1-A; wd=[r[A+2]-r[A] for r in nb]; dp=[r[O+2]-r[O] for r in nb]
        lines=sorted({round(v,1) for r in nb if box(*r).distance(g)<6 for v in (r[O],r[O+2]) if gb[O]+8<v<gb[O+2]-8})
        cut=[gb[O]]
        for v in lines:
            if v-cut[-1]>8: cut.append(v)
        cut.append(gb[O+2]); ok=[]; bad=[]
        for lo,hi in zip(cut,cut[1:]):
            b=[gb[0]-1,gb[1]-1,gb[2]+1,gb[3]+1]; b[O],b[O+2]=lo,hi
            for s in clean(g.intersection(box(*b))):
                sb=s.bounds; L,H=sb[A+2]-sb[A],sb[O+2]-sb[O]; md=np.median(dp); mw=np.median([x for x,y in zip(wd,dp) if abs(y/md-1)<.3] or wd)
                n=max(1,round(L/mw)); m=max(1,round(H/md))
                if s.area/(L*H)<.75 or abs(L/n/mw-1)>C['vt'] or abs(H/m/md-1)>C['vt'] or n*m>40: bad.append(s); continue
                for i in range(n):
                    for j in range(m):
                        c=[0]*4; c[A]=sb[A]+L*i/n; c[A+2]=sb[A]+L*(i+1)/n; c[O]=sb[O]+H*j/m; c[O+2]=sb[O]+H*(j+1)/m
                        ok+=[(z,2) for z in polys(s.intersection(box(*c))) if z.area>60]
        cov=sum(z.area for z,_ in ok)
        if best is None or cov>best[0]*1.1: best=(cov,ok,bad)
    if not best[1]: return [(g,0)]
    return best[1]+[(p,0) for z in [unary_union([x.buffer(.1) for x in best[2]])] for p in polys(z)]
import time,subprocess
from multiprocessing import Pool
b,s=load('city_building.parquet','city_segment.parquet'); LB=[x for x,_ in s]; TB=STRtree(b); TS=STRtree(LB)
# land that is known not to be a building plot: parks, pitches, cemeteries, water
NO=[]
for fn,ok in (('city_land_use.parquet',lambda st,c: st in('park','recreation','cemetery','protected') or c in('grass','cemetery','park')),('city_water.parquet',lambda st,c:True)):
    q=pq.read_table(fn); NO+=[g for g,st,c in zip((transform(F,wkb.loads(x)) for x in q['geometry'].to_pylist()),q['subtype'].to_pylist(),q['class'].to_pylist()) if ok(st,c) and g.geom_type in('Polygon','MultiPolygon')]
NO=[g.buffer(0) for g in NO]; TN=STRtree(NO)
def openok(q):
    if q.area<350 or q.buffer(-6).is_empty: return False   # thinner than 12 m: a median or a verge
    return notpark(q)
def notpark(q): return sum(NO[i].intersection(q).area for i in TN.query(q))<.3*q.area
# 1.5 km squares; each block belongs to the square that holds its inner point, blocks are cut from a wider window so they stay whole
S=1500; pts=np.array([[q.x,q.y] for q in (x.centroid for x in b)]); keys=sorted({(int(x//S),int(y//S)) for x,y in pts})
def cell(k):
    core=box(k[0]*S,k[1]*S,k[0]*S+S,k[1]*S+S); w=core.buffer(500,cap_style=3); out=[]
    sg=[s[i] for i in TS.query(w)]
    if not sg: return out
    road=unary_union([x.buffer(HALF[c],cap_style=2) for x,c in sg]); land=w.difference(road); edge=w.exterior
    for blk in getattr(land,'geoms',[land]):
        if blk.area<150 or blk.area>250000 or blk.distance(edge)<1: continue
        blk=blk.buffer(-1).buffer(1).simplify(.6)
        if blk.geom_type!='Polygon' or not core.contains(blk.representative_point()): continue
        bs=[b[i] for i in TB.query(blk) if blk.contains(b[i].representative_point())]
        for q,kind in block(blk,bs):
            q=q.simplify(.3); g=transform(B,q)
            if g.is_empty or g.geom_type!='Polygon': continue
            if kind==1 or (kind==2 and notpark(q)) or (not kind and openok(q)): out.append((kind,round(q.area),json.dumps({'type':'Polygon','coordinates':[[[round(x,6),round(y,6)] for x,y in r.coords] for r in (g.exterior,*g.interiors)]},separators=(',',':'))))
    return out
if __name__=='__main__':
    t=time.time(); n=[0,0,0]
    with Pool(4) as pool, open('city.ndjson','w') as f:
        for r in pool.imap_unordered(cell,keys,chunksize=4):
            for k,a,g in r: n[k]+=1; f.write('{"type":"Feature","id":%d,"properties":{"a":%d,"k":%d},"geometry":%s}\n'%(sum(n),a,k,g))
    print(len(keys),'cells; open',n[0],'built',n[1],'inferred',n[2],round(time.time()-t),'s')
    subprocess.run(['tippecanoe','-q','-f','-o','jeddah-plots.pmtiles','-l','plots','-Z14','-z15','--no-feature-limit','--no-tile-size-limit','-n','Estimated plots, Jeddah','-A','OpenStreetMap, Overture, Microsoft (ODbL)','city.ndjson'],check=True)
