"""Believable building heights, red tile roofs, and the real outlines of the rest of the city.
Writes public/src/data/skyline.js. Usage: build_skyline.py building.parquet building_part.parquet s2.npz city.js out.js
building*.parquet  Overture Maps buildings around 35.49-35.56 E, 33.875-33.915 N (OpenStreetMap contributors and Microsoft, ODbL)
s2.npz             median of cloudless Sentinel-2 scenes (Copernicus), bands red, green, blue, infrared, offset already removed
city.js            data/city.js

Only sources that allow a game that is sold. A height is, in this order: published for that one building (KNOWN), mapped in
OpenStreetMap (height or floors; that covers nearly all towers), or typical for the quarter, the size of the plot and the roof
(typical()). Most houses are of the last kind: believable, not measured. Never fit these numbers to a data set with other terms."""
import sys,json,math,re,hashlib
import numpy as np
import pyarrow.parquet as pq
from shapely import wkb,STRtree
from shapely.geometry import Polygon,Point,LineString,MultiLineString
from shapely.ops import unary_union
bld,part,s2,cj,out=sys.argv[1:6]
O=(35.520,33.8965);K=111320*math.cos(math.radians(O[1]));AREA=(-1560,-1115,1790,1155)          # metres: x, z (south) of the city that can be seen
F=lambda p:Polygon([((a-O[0])*K,-(b-O[1])*110900) for a,b in p.exterior.coords]).buffer(0)
polys=lambda g,m=25:[q for q in (g.geoms if hasattr(g,'geoms') else [g]) if q.geom_type=='Polygon' and q.area>m]
rows=lambda f,c=[]:[(q,r) for r in pq.read_table(f,columns=['geometry','names','height','num_floors']+c).to_pylist() for p in polys(wkb.loads(r['geometry']),0) for q in polys(F(p))]
inside=lambda q:AREA[0]<q.centroid.x<AREA[2] and AREA[1]<q.centroid.y<AREA[3]
t=open(cj).read();city=json.loads(t[t.index('CITY=')+5:t.rindex(';')]);C=[Polygon(b['p']).buffer(0) for b in city['buildings']];TC=STRtree(C)
ov=[(q,r) for q,r in rows(bld,['class']) if inside(q)];mapped=lambda r:r['height'] or (r['num_floors'] and r['num_floors']*3.4+1)
PT=[(q,mapped(r)) for q,r in rows(part) if mapped(r)]
KNOWN={'Aya Tower':76,'Tour Aya':76,'East Village':44,'Giorgio 1':50,'كهرباء لبنان':56,      # floors counted in published photos
  'Ashrafieh Heights':104,'Les Elites De Surock':142}                                                  # published by the Council on Tall Buildings
name=lambda r:(r.get('names') or {}).get('primary')
import rasterio.transform as rt
from pyproj import Transformer
z=np.load(s2);A=z['A'];tr=rt.Affine(*z['t']);E=Transformer.from_crs('EPSG:4326',str(z['crs']),always_xy=True)
def red(q):
    a,b,c,d=q.bounds;v=[]
    for x in np.arange(a+1,c,3):
        for y in np.arange(b+1,d,3):
            if q.contains(Point(x,y)):
                e,n=E.transform(O[0]+x/K,O[1]-y/110900);j,i=~tr*(e,n);i,j=int(i),int(j)
                if 0<=i<A.shape[1] and 0<=j<A.shape[2]: R,G=A[0,i,j],A[1,i,j];v.append((R-G)/max(R+G,1))
    return float(np.median(v)) if v else 0
CUT=.11
lines=lambda f:MultiLineString([LineString([p[:2] for p in r['p']]) for r in city['roads'] if f(r)])
HIGH=lines(lambda r:r['c']=='highway');MAIN=lines(lambda r:r['c']=='main')
def rnd(x,y,k):
    """the same number for the same place, every time"""
    return int(hashlib.md5(f'{round(x)},{round(y)},{k}'.encode()).hexdigest()[:8],16)/2**32
def mood(x,y,s=90):
    """neighbouring houses are of a similar age: smooth noise"""
    i,j=math.floor(x/s),math.floor(y/s);u,v=x/s-i,y/s-j;u,v=u*u*(3-2*u),v*v*(3-2*v);g=lambda a,b:rnd(a,b,'mood')
    return (g(i,j)*(1-u)+g(i+1,j)*u)*(1-v)+(g(i,j+1)*(1-u)+g(i+1,j+1)*u)*v
FIX={'church':12,'cathedral':18,'mosque':12,'warehouse':9,'industrial':8.5,'hangar':10,'roof':4.5,'parking':11,'house':8,'garage':4,'school':15,'hospital':25}
def typical(q,r,tile):
    p=q.centroid;x,y,a=p.x,p.y,q.area;u=rnd(x,y,'h')
    if r['class'] in FIX: return FIX[r['class']]*(.9+.2*u)
    n=name(r) or ''
    if re.search(r'\bTower|\bTour\b|Bou?rj|برج',n) and a>200: return (16+6*u)*3.4+1             # calls itself a tower, nobody mapped the floors
    if re.search('Villa|Palace|فيلا|متحف',n): return 11+3*u
    near=HIGH.interpolate(HIGH.project(p));port=y<near.y-8 if -1010<x<1420 else y<-60
    if port: return 6.5+3.5*u if a>450 else 3.4*(1+round(u*(3.4 if x>300 else 1.6)))+1        # sheds of the port, low houses of Karantina
    m=MAIN.distance(p)
    # floors: lowest and highest usual ones, and how many in a hundred are newer and taller
    lo,hi,new=(3,6,0) if m<28 and x<60 else (3,7,2) if m<28 else (4,7,1) if x<-950 else (4,8,2) if x>1500 else (3,7,3) if y<MAIN.interpolate(MAIN.project(p)).y+110 else (4,9,9) if x<620 else (4,8,3)
    if tile: lo,hi,new=2,4,0
    f=lo+(hi-lo)*(.55*u+.45*mood(x,y))
    if a>900: f=min(f,5.5)                                                                     # schools, convents, whole rows drawn as one
    elif 260<a and rnd(x,y,'new')*100<new: f=11+9*rnd(x,y,'n2')**1.5      # as many floors as the mapped ones on the hill have
    return max(1,min(round(f),math.floor(1+math.sqrt(a)*.42)))*3.4+1                           # nobody builds ten floors on forty square metres
RD=[red(q) for q,_ in ov];H=[];src=[];TP=STRtree([q for q,_ in PT])
for (q,r),rd in zip(ov,RD):
    up=[PT[j][1] for j in TP.query(q,predicate='intersects') if PT[j][0].intersection(q).area>.5*PT[j][0].area];n=name(r);h=mapped(r);tile=rd>CUT and q.area<1100
    if n in KNOWN and q.area>200: H.append(KNOWN[n]);src.append('k')
    elif h or up: H.append(h or max(up));src.append('o')
    else: H.append(typical(q,r,tile));src.append('t')
roof=lambda i:1 if RD[i]>CUT and ov[i][0].area<1100 and H[i]<22 else 0
pts=[];far=[]
arena=unary_union([Polygon(a).buffer(0) for a in city['arenas']]);holes=unary_union([Polygon(a).buffer(0) for a in city['blocks']]);road=arena.difference(holes)
for i,(q,r) in enumerate(ov):
    p=q.representative_point()
    if any(C[j].intersection(q).area>.25*min(q.area,C[j].area) for j in TC.query(q,predicate='intersects')): pts.append((p.x,p.y,H[i],roof(i),src[i],RD[i]))
    elif q.distance(road)>60:
        s=q.simplify(.8)
        if s.area>45: far.append((s,H[i],roof(i),src[i]))
L=','.join('%d,%d,%d,%d'%(x,y,round(h),r) for x,y,h,r,_,_ in pts)
FAR='|'.join('%d,%d;'%(round(h),r)+','.join('%d,%d'%(round(x),round(y)) for x,y in list(s.exterior.coords)[:-1]) for s,h,r,_ in far)
open(out,'w').write('// Generated by tools/build_skyline.py. This file is a database made from OpenStreetMap and is available under the Open Database License, https://opendatacommons.org/licenses/odbl/1-0/\n// Outlines and mapped heights (c) OpenStreetMap contributors and Microsoft (ODbL), via Overture Maps; other heights are typical values of our own; red roofs: contains modified Copernicus Sentinel data 2026.\n// TALL: x, z, metres, red tile roof (1) of every building near the streets. FAR: the rest of the city, "metres,roof;x,z,x,z..." per building.\nexport const TALL=['+L+'];\nexport const FAR="'+FAR+'";\n')
for n,l,k in (('near',pts,2),('far',far,1)): h=np.array([p[k] for p in l]);print(n,len(l),'heights',np.percentile(h,[5,25,50,75,90,97]).round(1),'red',sum(p[3] if n=='near' else p[2] for p in l),'from',{s:sum(1 for p in l if p[4 if n=='near' else 3]==s) for s in 'kot'})
