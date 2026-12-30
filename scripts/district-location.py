"""NOTE: the sea figures of 26 districts made by this file were too low; see scripts/sea-distance.py.
Distances from each Jeddah district to the sea, main roads, hospitals and malls (Overture Maps, open data on S3).
Needs: pip install pyarrow shapely, and districts.geojson from github.com/homaily/Saudi-Arabia-Regions-Cities-and-Districts saved as d.geojson.
First run fetch() for the four layers, then this file. Points every 200 m (400 m in very large districts) that stand within 150 m of a street;
the figure is the median straight-line distance. Result: public/geo/district-location.json, loaded into public.district_location."""
# --- step 1, get.py: python get.py THEME TYPE COLUMNS OUT
# import sys,time,concurrent.futures as cf,pyarrow as pa,pyarrow.parquet as pq,pyarrow.fs as fs,pyarrow.compute as pc
# theme,typ,cols,out=sys.argv[1],sys.argv[2],sys.argv[3].split(','),sys.argv[4]
# X0,Y0,X1,Y1=39.0,21.15,39.45,22.1
# s3=fs.S3FileSystem(anonymous=True,region='us-west-2')
# files=[f.path for f in s3.get_file_info(fs.FileSelector(f'overturemaps-us-west-2/release/2026-12-16.0/theme={theme}/type={typ}',recursive=True)) if f.path.endswith('.parquet')]
# def one(p):
#     f=pq.ParquetFile(s3.open_input_file(p)); md=f.metadata; names=[md.schema.column(i).path for i in range(md.num_columns)]
#     ix={k:names.index('bbox.'+k) for k in('xmin','xmax','ymin','ymax')}; g=[]
#     for i in range(md.num_row_groups):
#         r=md.row_group(i); st={k:r.column(v).statistics for k,v in ix.items()}
#         if st['xmin'].min<=X1 and st['xmax'].max>=X0 and st['ymin'].min<=Y1 and st['ymax'].max>=Y0: g.append(i)
#     if not g: return None
#     t=f.read_row_groups(g,columns=cols+['bbox']); b=t['bbox'].combine_chunks()
#     m=pc.and_(pc.and_(pc.less_equal(b.field('xmin'),X1),pc.greater_equal(b.field('xmax'),X0)),pc.and_(pc.less_equal(b.field('ymin'),Y1),pc.greater_equal(b.field('ymax'),Y0)))
#     return t.filter(m)
# t0=time.time()
# with cf.ThreadPoolExecutor(12) as ex: ts=[t for t in ex.map(one,files) if t is not None and t.num_rows]
# t=pa.concat_tables(ts); pq.write_table(t,out); print(theme,typ,len(files),'files',t.num_rows,'rows',round(time.time()-t0),'s')
# places place id,geometry,names,basic_category,taxonomy,confidence,operating_status places.parquet
# transportation segment id,geometry,class,subtype,names roads.parquet ; base water id,geometry,class,subtype water.parquet
# --- step 2
import json,re,math,numpy as np,pyarrow.parquet as pq,shapely
from shapely import STRtree,wkb
from shapely.ops import transform
from shapely.geometry import shape,Point
K=111320.; C=math.cos(math.radians(21.55)); XY=lambda g:shapely.transform(g,lambda a:np.c_[a[:,0]*K*C,a[:,1]*110740.])
F=[f for f in json.load(open('d.geojson'))['features'] if str(f['properties'].get('district_id') or f['properties'].get('id')).startswith('10200018')]
print(len(F),F[0]['properties'])
P={str(f['properties'].get('district_id') or f['properties'].get('id')):XY(shapely.make_valid(shape(f['geometry']))) for f in F}
R=pq.read_table('roads.parquet',columns=['geometry','class']).to_pylist()
seg=lambda cs:[XY(wkb.loads(r['geometry'])) for r in R if r['class'] in cs]
main=seg({'motorway','trunk'}); res=seg({'residential','living_street','tertiary'})
W=[XY(wkb.loads(r['geometry'])) for r in pq.read_table('water.parquet').to_pylist() if r['subtype']=='ocean']; W=[w for w in W if w.geom_type in('Polygon','MultiPolygon')]; print('ocean',[(w.geom_type,round(w.area/1e6)) for w in W])
T=pq.read_table('places.parquet').to_pylist(); nm=lambda r:' '.join([(r['names'] or {}).get('primary') or '']+[v for _,v in ((r['names'] or {}).get('common') or [])])
pick=lambda cat,rx,no:[(nm(r),XY(wkb.loads(r['geometry']))) for r in T if r['basic_category']==cat and r['confidence']>=.75 and re.search(rx,nm(r),re.I) and not re.search(no,nm(r),re.I) and r['operating_status'] not in('permanently_closed','temporarily_closed')]
H=pick('hospital',r'hospital|مستشف',r'clinic|عياد|polyclinic|مجمع|pharmac|صيدل|pet|بيطر|veterin'); M=pick('shopping_mall',r'\bmall\b|مول',r'auto|kudu|muvi|cinema|سينما|snowy|billy|boutique|hotel|فندق|kiosk|restaurant|coffee')
print(len(H),[h[0][:28] for h in H]);print(len(M),[h[0][:28] for h in M])
def dist(tree,pts): i,d=tree.query_nearest(pts,return_distance=True,all_matches=False); o=np.full(len(pts),np.nan); o[i[0]]=d; return o
trees={'sea':STRtree(W),'road':STRtree(main),'hospital':STRtree([h[1] for h in H]),'mall':STRtree([m[1] for m in M])}; rt=STRtree(res)
out={}
for k,g in P.items():
    x0,y0,x1,y1=g.bounds; s=200 if g.area<3e7 else 400
    pts=shapely.points(*[a.ravel() for a in np.meshgrid(np.arange(x0,x1,s),np.arange(y0,y1,s))]); pts=pts[shapely.contains(g,pts)]
    if len(pts)==0: pts=np.array([g.representative_point()])
    b=pts[dist(rt,pts)<=150]; built=len(b)/len(pts)
    if len(b)<3: b=pts
    out[k]={'n':len(b),'built':round(built,2),**{q:round(float(np.median(dist(t,b)))/1000,2) for q,t in trees.items()}}
json.dump(out,open('loc.json','w')); print(json.dumps(out)[:600])
