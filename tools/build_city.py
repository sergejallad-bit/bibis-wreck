"""Turns Overture/OpenStreetMap extracts into public/src/data/city.js for Gemmayzeh and Mar Mikhael.
Metres, x=east, z=south, origin 35.520 E 33.8965 N. Usage: build_city.py <folder with building.json> <out.js>"""
import json,math,sys
from shapely.geometry import Polygon,LineString,Point,box
from shapely.ops import unary_union
from shapely import affinity
src,out=sys.argv[1],sys.argv[2]
O=(35.520,33.8965);k=111320*math.cos(math.radians(O[1]))
P=lambda c:((c[0]-O[0])*k,(c[1]-O[1])*110900)          # here y = north; flipped to z on output
r2=lambda q:[round(q[0],2),round(-q[1],2)]
# Streets traced on the real plan: name, half width between the house fronts, class, line. real=0 marks an invented shortcut.
S=[('Gouraud',7,'main',1,[(-332,-164),(-180,-164),(-130,-162),(-88,-158),(-40,-145),(0,-133),(40,-114),(56,-107)]),
('Armenia',7,'main',1,[(56,-107),(100,-95),(150,-83),(215,-74),(302,-68)]),
('Pasteur',5.8,'side',1,[(-332,-84),(-310,-87),(-270,-102),(-240,-105),(-140,-100),(-90,-99),(-25,-101),(20,-104),(56,-107)]),
('Berbari',5.5,'side',1,[(-310,-87),(-270,-83),(-200,-67),(-160,-50),(-149,-35),(-149,-8)]),
('West',6,'side',1,[(-332,-164),(-332,-84),(-345,-78),(-349,-38),(-352,18)]),
('Shortcut A',5,'lane',0,[(-207,-164),(-205,-104)]),
('Medawar',5.5,'side',1,[(-86,-158),(-90,-98),(-92,-30),(-97,6)]),
('Rizk',5.5,'side',1,[(-25,-101),(-45,-1),(-52,28)]),
('Papinianos',5,'lane',1,[(-33,-54),(30,-26),(92,0)]),
('Corniche an Nahr',5.8,'side',1,[(118,-90),(92,0),(66,88),(58,104)]),
('Power Lane',5,'lane',1,[(92,8),(184,38)]),
('Turk',5.8,'side',1,[(215,-74),(184,38),(150,145),(144,160)]),
('East',6,'side',1,[(302,-68),(300,-10),(290,40),(270,112),(246,204)])]
SHOPS=[(-228,-50,-1.531),(181,112,-1.443)]   # drive-in repair shops on open lots, x, north, heading
LOTS=[Polygon([(-241,-72),(-214,-68),(-214,-38),(-241,-38)]),Polygon([(158,99),(194,99),(194,126),(152,126)])]
S+=[('Garage West',5.2,'lane',0,[(-228,-50),(-226,-8)]),('Garage East',5.2,'lane',0,[(181,112),(190,176)])]
H=[(-352,19),(-290,9),(-200,-5),(-150,-8),(-110,0),(-60,24),(0,64),(60,106),(120,146),(180,180),(246,204)]   # Charles Helou, simplified to one double carriageway
line=lambda p:LineString(p); hw=line(H)
corr=unary_union([line(p).buffer(w,join_style=1,cap_style=1) for _,w,_,_,p in S]+[hw.buffer(16,cap_style=1)]+LOTS).buffer(-3).buffer(3).simplify(.25)
assert corr.geom_type=='Polygon'
holes=[Polygon(h) for h in corr.interiors if Polygon(h).area>60]; ext=Polygon(corr.exterior); free=Polygon(corr.exterior,[h.exterior for h in holes])
# median with gaps to slip through
med=[];L=hw.length;s=34
while s<L-34:
    a=s;b=min(s+44,L-24); seg=LineString([hw.interpolate(a+(b-a)*i/6) for i in range(7)]); med.append(seg.buffer(.35,cap_style=2)); s=b+17
RELIG={'mosque','church','cathedral'}
raw=[]
for x in json.load(open(src+'/building.json')):
    g=x['geometry']
    for q in ([g['coordinates']] if g['type']=='Polygon' else g['coordinates']):
        p=Polygon([P(c) for c in q[0]]).buffer(0)
        if p.geom_type!='Polygon' or p.area<35: continue
        d=p.distance(corr)
        if d>150: continue
        name=((x.get('names') or {}).get('primary') or '');cls=x.get('class') or ''
        kind='m' if cls=='mosque' or 'مسجد' in name or 'جامع' in name else 'c' if cls in RELIG or any(w in name for w in('كنيسة','مار ')) and 'شارع' not in name else 0
        raw.append((d,p,x.get('num_floors') or (int(x['height']/3.6) if x.get('height') else None),kind))
STAIR=box(-244,-215,-231,-170.5); raw.sort(key=lambda t:t[0]); bs=[];used=Polygon()
for d,p,fl,kind in raw:
    if d<5 and not kind: p=p.buffer(3.6,join_style=2,mitre_limit=1.6)     # close the narrow gaps so that streets read as rows of houses
    p=p.difference(corr.buffer(.02)).difference(STAIR)
    if d<12: p=p.difference(used)
    for m in (p.geoms if hasattr(p,'geoms') else [p]):
        m=m.buffer(-.8,join_style=2).buffer(.8,join_style=2) if d<12 else m
        for m in (m.geoms if hasattr(m,'geoms') else [m]):
            m=m.simplify(.5)
            if m.is_empty or m.geom_type!='Polygon' or m.area<38: continue
            ring=list(m.exterior.coords)[:-1]
            if d<12: used=used.union(m.buffer(.01))
            bs.append(dict(p=[r2(c) for c in ring],f=fl,s=kind,d=round(m.distance(corr),1)))
yards=[]   # what is left of the blocks next to a street: gardens, car parks and corners behind a wall
near=unary_union([Polygon([(a,-b) for a,b in q['p']]) for q in bs if q['d']<14]).buffer(.05)
for h in holes+[ext.buffer(9).difference(ext)]:
    y=h.difference(near)
    for m in (y.geoms if hasattr(y,'geoms') else [y]):
        m=m.buffer(-.5).buffer(.5)
        for m in (m.geoms if hasattr(m,'geoms') else [m]):
            if m.geom_type=='Polygon' and m.area>25: yards.append([r2(c) for c in m.simplify(.6).exterior.coords[:-1]])
rd=[dict(n=n,w=w,c=c,p=[r2(q) for q in p]) for n,w,c,_,p in S]+[dict(n='Highway',w=16,c='highway',p=[r2(q) for q in H])]
D=dict(arena=[r2(c) for c in ext.exterior.coords[:-1]],blocks=[[r2(c) for c in h.exterior.coords[:-1]] for h in holes],median=[[r2(c) for c in m.exterior.coords[:-1]] for m in med],buildings=bs,yards=yards,roads=rd,stairs=r2((-237.5,-171)),shops=[[x,-y,h] for x,y,h in SHOPS])
open(out,'w').write('// Generated by tools/build_city.py. Map data (c) OpenStreetMap contributors (ODbL), Overture Maps Foundation.\n// buildings: p=outline, f=floors, s=m/c place of worship (scenery only), d=metres from the street\nexport const CITY='+json.dumps(D,separators=(',',':'))+';\n')
print(len(bs),'buildings',sum(b['d']<1 for b in bs),'on the street',len(holes),'blocks',len(yards),'yards',[b['p'][0] for b in bs if b['s'] and b['d']<20])
if len(sys.argv)>3:
    import matplotlib;matplotlib.use('Agg');import matplotlib.pyplot as plt
    f,a=plt.subplots(figsize=(22,13));F=lambda p,**q:a.fill([c[0] for c in p],[-c[1] for c in p],**q)
    a.fill(*ext.exterior.xy,color='#ddd');[F(h,color='#9c8') for h in D['blocks']];[F(b['p'],color='#c96' if not b['s'] else '#c3c',ec='k',lw=.4) for b in bs];[F(m,color='r') for m in D['median']];a.set_xlim(-400,350);a.set_ylim(-230,260);a.set_aspect('equal');plt.tight_layout();plt.savefig(sys.argv[3],dpi=75)
