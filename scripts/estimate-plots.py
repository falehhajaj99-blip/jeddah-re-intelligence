"""Estimate plots from OPEN data only (street lines + building outlines). No imagery is read.
block = land between streets; plots = straight cuts through the gaps between neighbouring buildings.
These are ESTIMATES, not official boundaries. Checked 2026-12-27 against 95 built plots in a sample of
plot records across Jeddah: typical overlap with the real plot is about half; about a third have an area within 10%.
Run: pip install pyarrow shapely pyproj numpy && python3 scripts/estimate-plots.py   (writes public/geo/plots-sample.json)
Input: Overture Maps 2026-12-16 (OpenStreetMap + Microsoft outlines, ODbL)."""
import os, pyarrow.dataset as ds, pyarrow.fs as fs, pyarrow.compute as pc
import pyarrow.parquet as pq, shapely, numpy as np, json, sys
from shapely import wkb, STRtree
from shapely.geometry import box, Polygon, LineString
from shapely.ops import unary_union, transform
from shapely.affinity import rotate, translate
from pyproj import Transformer
F=Transformer.from_crs(4326,32637,always_xy=True).transform; B=Transformer.from_crs(32637,4326,always_xy=True).transform
HALF=dict(motorway=20,trunk=18,primary=13,secondary=10,tertiary=7,residential=5,unclassified=5,living_street=4,service=2.5,unknown=4)
SET=3.5  # yard between a building and its plot line, metres
def load(bfile='building.parquet',sfile='segment.parquet'):
    g=lambda t:[transform(F,wkb.loads(x)) for x in t['geometry'].to_pylist()]
    b=[x.buffer(0) for x in g(pq.read_table(bfile,columns=['geometry']))]; b=[x for x in b if x.area>40]
    t=pq.read_table(sfile,columns=['geometry','class','subtype']); s=[(x,c) for x,c,st in zip(g(t),t['class'].to_pylist(),t['subtype'].to_pylist()) if st=='road' and c in HALF]
    return b,s
def fetch(w):
    s3=fs.S3FileSystem(anonymous=True,region='us-west-2',proxy_options=os.environ.get('HTTPS_PROXY')); f=lambda k:pc.field('bbox',k)
    W=(f('xmin')>w[0])&(f('ymin')>w[1])&(f('xmax')<w[2])&(f('ymax')<w[3])
    for th,ty in (('buildings','building'),('transportation','segment')):
        pq.write_table(ds.dataset(f'overturemaps-us-west-2/release/2026-12-16.0/theme={th}/type={ty}/',filesystem=s3,format='parquet').to_table(filter=W),ty+'.parquet')
def angle(p):
    r=p.minimum_rotated_rectangle.exterior.coords; e=max(zip(r[:-1],r[1:]),key=lambda q:np.hypot(q[1][0]-q[0][0],q[1][1]-q[0][1]))
    return np.degrees(np.arctan2(e[1][1]-e[0][1],e[1][0]-e[0][0]))
def cuts(poly,bl,ax):
    """gaps between building intervals along axis ax, inside poly: (width,lo,hi)"""
    iv=sorted((b.bounds[ax],b.bounds[ax+2]) for b in bl); out=[]; end=iv[0][1]
    for lo,hi in iv[1:]:
        if lo>end-1.5: out.append((lo-end,min(lo,end),max(lo,end)))   # up to 1.5 m of overlap: outlines are not exact
        end=max(end,hi)
    return out
def split(poly,bl,out,depth=0):
    if poly.area<60: return
    if len(bl)<=1 or depth>40:
        if bl:
            x=unary_union(bl).bounds; q=poly.intersection(box(x[0]-SET,x[1]-SET,x[2]+SET,x[3]+SET))
            if q.geom_type=='Polygon' and q.area>60: out.append((q,len(bl)))
        return
    x0,y0,x1,y1=poly.bounds; best=None
    for ax in (0,1):
        for w,lo,hi in cuts(poly,bl,ax):
            m=(lo+hi)/2; rel=(m-(x0,y0)[ax])/((x1-x0,y1-y0)[ax] or 1)
            short=(y1-y0) if ax==0 else (x1-x0)              # prefer the cut across the shorter side, wide gap, near the middle
            sc=min(w,6)-abs(rel-.5)*2-short/40
            if best is None or sc>best[0]: best=(sc,ax,m)
    if best is None: out.append((poly,len(bl))); return
    _,ax,m=best
    A,Bx=(box(x0-1,y0-1,m,y1+1),box(m,y0-1,x1+1,y1+1)) if ax==0 else (box(x0-1,y0-1,x1+1,m),box(x0-1,m,x1+1,y1+1))
    for h in (A,Bx):
        q=poly.intersection(h)
        for part in getattr(q,'geoms',[q]):
            if part.geom_type=='Polygon': split(part,[b for b in bl if part.contains(b.representative_point())],out,depth+1)
def build(b,s,area):
    road=unary_union([x.buffer(HALF[c],cap_style=2) for x,c in s if x.intersects(area)])
    land=area.difference(road); T=STRtree(b); res=[]
    for blk in getattr(land,'geoms',[land]):
        if blk.area<300 or blk.area>120000: continue
        blk=blk.buffer(-1).buffer(1).simplify(.6)
        if blk.geom_type!='Polygon': continue
        ids=[i for i in T.query(blk) if blk.contains(b[i].representative_point())]
        if not ids: continue
        a=angle(blk); o=blk.centroid; R=lambda g,k:rotate(g,k*a,origin=o)
        out=[]; split(R(blk,-1),[R(b[i],-1) for i in ids],out)
        res+=[(R(p,1),n) for p,n in out]
    return res
if __name__=='__main__':
    if not os.path.exists('building.parquet'): fetch((39.09,21.56,39.18,21.64))
    b,s=load(); r=build(b,s,transform(F,box(39.125,21.598,39.141,21.612))); print(len(r),'plots')
    fe=[]
    for i,(p,n) in enumerate(r):
        q=transform(B,p); fe.append({'type':'Feature','id':i,'properties':{'a':round(p.area),'n':n},'geometry':{'type':'Polygon','coordinates':[[[round(x,6),round(y,6)] for x,y in ring.coords] for ring in (q.exterior,*q.interiors)]}})
    json.dump({'type':'FeatureCollection','features':fe},open('public/geo/plots-sample.json','w'),separators=(',',':'))
