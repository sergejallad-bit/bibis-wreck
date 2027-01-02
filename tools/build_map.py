"""The real streets from George Haddad avenue to the river, Charles Helou to Gouraud and Armenia Street, at real size.
Turns Overture/OpenStreetMap extracts and a height model into public/src/data/city.js.
Metres, x=east, z=south, origin 35.520 E 33.8965 N. Usage: build_map.py <folder with building.json, segment.json> <elev folder> <out.js> [plot.png]"""
import json,math,sys,re
import numpy as np
from shapely.geometry import Polygon,LineString,Point,box,MultiPolygon
from shapely.ops import unary_union,linemerge,substring
from shapely import STRtree
src,elev,out=sys.argv[1:4]
O=(35.520,33.8965);k=111320*math.cos(math.radians(O[1]))
P=lambda c:((c[0]-O[0])*k,(c[1]-O[1])*110900)          # y = north here; z = -y in the game
geoms=lambda g:list(g.geoms) if hasattr(g,'geoms') else ([] if g.is_empty else [g])
# The green line on Serge's map, read off the screenshot (pixels -> metres).
px=[(240,255),(80,247),(50,290),(8,560),(12,592),(60,600),(170,600),(310,590),(490,590),(690,602),(800,558),(890,520),(990,470),(1080,440),(1160,440),(1190,426),(1250,432),(1330,465),(1360,495),(1480,525),(1570,555),(1700,560),(1700,420),(1690,392),(1625,380),(1540,352),(1400,315),(1200,262),(1060,225),(930,222),(800,300),(700,335),(590,402),(520,420),(340,388),(280,350),(212,255)]
ZONE=Polygon([(-667+(a-240)*1.521,70-(b-430)*1.521) for a,b in px]).buffer(4)
# --- heights: lowest ground around each place (the model sees roofs), smoothed, brought down to street level.
M=np.load(elev+'/elev.npy');X0,Y0,Zm=map(int,open(elev+'/elev.txt').read().split())
def tile(lon,lat): n=2**Zm; return (lon+180)/360*n,(1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*n
def raw(x,y): a,b=tile(O[0]+x/k,O[1]+y/110900); return M[min(M.shape[0]-1,int((b-Y0)*256)),min(M.shape[1]-1,int((a-X0)*256))]
GS=20;gx=np.arange(-1160,1761,GS);gy=np.arange(-460,621,GS);G=np.array([[max(0,raw(x,y)) for x in gx] for y in gy])
def filt(A,r,f): B=np.zeros_like(A); P2=np.pad(A,r,mode='edge'); 
def win(A,r,fn): Q=np.pad(A,r,mode='edge'); return np.array([[fn(Q[i:i+2*r+1,j:j+2*r+1]) for j in range(A.shape[1])] for i in range(A.shape[0])])
ker=np.exp(-(np.add.outer(np.arange(-3,4)**2,np.arange(-3,4)**2))/(2*1.7**2));ker/=ker.sum()
G=win(G,2,lambda w:np.sort(w.ravel())[3]);G=win(G,3,lambda w:float((w*ker).sum()));G=np.clip((G-3.5)*.95,0,70)
# the port is flat and at sea level
PORT=LineString([(-1400,420),(-960,300),(-760,232),(-715,250),(-690,330),(-640,330),(-655,95),(-150,24),(-90,40),(250,222),(430,330),(470,620)]);PP=Polygon(list(PORT.coords)+[(470,2000),(-1400,2000)])
for j,y in enumerate(gy):
    for i,x in enumerate(gx):
        q=Point(x,y)
        if PP.contains(q): G[j,i]*=max(0,1-PORT.distance(q)/26)
def E(x,y):
    a=min(max((x-gx[0])/GS,0),len(gx)-1.001);b=min(max((y-gy[0])/GS,0),len(gy)-1.001);i,j=int(a),int(b);u,v=a-i,b-j
    return float((G[j,i]*(1-u)+G[j,i+1]*u)*(1-v)+(G[j+1,i]*(1-u)+G[j+1,i+1]*u)*v)
SEG=[s for s in json.load(open(src+'/segment.json')) if s.get('subtype')=='road']
def nm(s):
    n=s.get('names') or {};c=dict(n.get('common') or []) if n.get('common') else {};p=n.get('primary') or ''
    ar=p if re.search('[\u0600-\u06ff]',p) else c.get('ar','');en=c.get('en') or c.get('fr') or ('' if ar==p else p);return en,ar
WAY={'trunk','motorway','primary','secondary','tertiary','residential','living_street','unclassified'}
L=[LineString([P(c) for c in s['geometry']['coordinates']]) for s in SEG]
ends={}
for s,l in zip(SEG,L):
    if s['class'] in WAY:
        for c in (l.coords[0],l.coords[-1]): ends[(round(c[0]),round(c[1]))]=ends.get((round(c[0]),round(c[1])),0)+1
find=lambda a,b,tol=7:min((i for i in range(len(L)) if SEG[i]['class'] in WAY),key=lambda i:min(math.dist(L[i].coords[0],a)+math.dist(L[i].coords[-1],b),math.dist(L[i].coords[0],b)+math.dist(L[i].coords[-1],a)))
def chain(*pts):
    """joins whole segments given by their end points"""
    o=[]
    for a,b in zip(pts,pts[1:]):
        i=find(a,b);c=list(L[i].coords)
        if math.dist(c[0],a)>math.dist(c[-1],a): c=c[::-1]
        assert math.dist(c[0],a)+math.dist(c[-1],b)<14,(a,b,c[0],c[-1]); used.add(i); o+=c if not o else c[1:]
    return LineString(o)
used=set()
vN=chain((249,217),(123,141),) if 0 else None
# --- second level. Each bridge: name, line, half width, heights as (share of the length, metres or None = the street), what each end does
def sub(l,a,b): return substring(l,a*l.length,b*l.length)
i470=find((123,141),(-821,101));n470=L[i470];used.add(i470)
i403=find((-684,41),(-351,-5));i595=find((-351,-5),(23,55));i404=find((-666,67),(-351,-5));i609=find((-19,87),(-149,-36));used|={i403,i595,i404,i609}
S_=LineString(list(L[i403].coords)+list(L[i595].coords)[1:])
ne=lambda x,y:round(E(x,y),2)
DECKS=[]
def deck(n,l,w,prof,a='g',b='g',**q): DECKS.append(dict(n=n,l=l,w=w,prof=prof,a=a,b=b,**q))
VH=14.2
deck('Charles Helou Viaduct',n470,6.3,[(0,None),(.13,VH+.6),(.35,VH+.4),(.6,VH+2),(.76,VH+4.5),(1,None)])
deck('Charles Helou Viaduct',S_,6.3,[(0,None),(.05,8.3),(.16,VH+1.5),(.45,VH+.6),(.85,VH-.5),(1,None)])   # high enough at 40 m for the port ramp to pass below
RAMP0=100;c404=L[i404] if math.dist(L[i404].coords[0],(-666,67))<9 else LineString(list(L[i404].coords)[::-1])
deck('Port Ramp',substring(c404,RAMP0,c404.length),4.4,[(0,None),(.45,VH+.9),(1,VH+.9)],b='j')
c609=L[i609] if math.dist(L[i609].coords[0],(-19,87))<9 else LineString(list(L[i609].coords)[::-1])
deck('Port Bridge',substring(c609,0,c609.length-5),4.4,[(0,None),(.5,VH-3.2),(.72,VH-3.4),(1,None)])
# by the river: the highway crosses the corniche on a bridge, with a ramp in every corner
iN=[i for i in range(len(L)) if SEG[i]['class']=='motorway' and min(math.dist(L[i].coords[0],(1408,125)),math.dist(L[i].coords[-1],(1408,125)))<4 and max(L[i].coords[0][0],L[i].coords[-1][0])>1500]
iS=[i for i in range(len(L)) if SEG[i]['class']=='motorway' and min(math.dist(L[i].coords[0],(1422,102)),math.dist(L[i].coords[-1],(1422,102)))<4 and max(L[i].coords[0][0],L[i].coords[-1][0])>1500]
EAST=1546;HB=15.2
def cutx(l): 
    c=list(l.coords); c=c if c[0][0]<c[-1][0] else c[::-1]; l=LineString(c); q=l.intersection(box(-3000,-3000,EAST,3000)); return max(geoms(q),key=lambda g:g.length)
used|=set(iN+iS);e0=ne(1408,125)
deck('River Bridge',cutx(L[iN[0]]),8,[(0,None),(.45,HB),(1,HB)],b='c');deck('River Bridge',cutx(L[iS[0]]),8,[(0,None),(.45,HB),(1,HB)],b='c')
i34=find((1618,72),(1482,111));i18=find((1482,111),(1408,125));i19=find((1422,102),(1469,84));i38=find((1469,84),(1536,66));i17=find((1469,84),(1464,-33));i40=find((1476,-35),(1536,66));i41=find((1539,65),(1480,-213));used|={i34,i18,i19,i38,i17,i40,i41}
f=lambda i,a:list(L[i].coords) if math.dist(L[i].coords[0],a)<8 else list(L[i].coords)[::-1]
deck('River Bridge',LineString(f(i18,(1408,125))+list(cutx(L[i34]).coords)[1:]),4.4,[(0,None),(.45,HB),(1,HB)],a='j',b='c')
deck('River Bridge',LineString(f(i19,(1422,102))+f(i38,(1469,84))[1:]+[(EAST,63.4)]),4.4,[(0,None),(.45,HB),(1,HB)],a='j',b='c')
LOW=4.2
deck('Corniche Ramp',LineString(f(i17,(1469,84))),4.2,[(0,HB),(.12,HB),(.86,LOW+.6),(1,None)],a='j')
deck('Corniche Ramp',LineString(f(i40,(1476,-35))),4.2,[(0,None),(.12,LOW+.6),(.86,HB),(1,HB)],b='j')
l41=LineString(f(i41,(1539,65)));dn=substring(l41,0,118);deck('River Ramp',dn,4.2,[(0,HB),(.1,HB),(.95,LOW),(1,None)],a='j')
iA=find((1629,-133),(1460,-91));iB=find((1486,-106),(1628,-141));used|={iA,iB}
AH=ne(1446,-90)
for i,a in ((iA,(1460,-91)),(iB,(1486,-106))): deck('Armenia Bridge',cutx(LineString(f(i,a))),4.6,[(0,None),(.4,max(AH,LOW+6.3)),(1,max(AH,LOW+6.3))],b='c')
# nobody gets stuck at the far end: a plate across the lanes, to turn round and come back on the other side
deck('River Bridge',LineString([(1538.5,99.5),(1538.5,57)]),6.5,[(0,HB-.04),(1,HB-.04)],a='p',b='p')
deck('Armenia Bridge',LineString([(1538.5,-106.5),(1538.5,-125)]),6.5,[(0,max(AH,LOW+6.3)-.04),(1,max(AH,LOW+6.3)-.04)],a='p',b='p')
# the underpass of George Haddad avenue: two carriageways that dive below the crossing
def near(a,b): return find(a,b)
u1=near((-928,272),(-1010,-108));u2=near((-994,-124),(-927,233));used|={u1,u2}
for i,a in ((u1,(-1010,-108)),(u2,(-994,-124))):
    c=LineString(f(i,a));n=c.length;deck('George Haddad Underpass',c,3.9,[(0,None),(.06,None)]+[(t,('d',-6.2)) for t in (.48,.58,.66,.74)]+[(.95,None),(1,None)],cover=1)
# --- streets on the ground
W={'trunk':5.6,'motorway':5.6,'primary':5.2,'secondary':4.6,'tertiary':5.4,'residential':4.7,'living_street':4.5,'unclassified':4.9}
PIN=[(1464,-33,LOW+.2),(1476,-35,LOW+.2),(1446,-87,None)]
ROADS=[]
def add(line,c,w,en,ar,one=0): ROADS.append(dict(l=line,c=c,w=w,en=en,ar=ar,one=one))
def width(s,l):
    c=s['class'];en,ar=nm(s);m=l.interpolate(.5,normalized=True)
    if 'Armenia' in en or 'Arménie' in en or 'Gouraud' in en or 'أرمينيا' in ar: return 'main',6.2
    if c in('motorway','trunk') and m.x>240 and l.length>40 and not(1430<m.x and m.y<90): return 'highway',8.3
    if c in('motorway','trunk'): return 'highway' if m.x<1400 else 'ramp',W[c]
    return 'side' if c in('tertiary','primary','secondary') else 'lane',W[c]
skip=set(used)
for i,(s,l) in enumerate(zip(SEG,L)):
    if i in skip: continue
    svc=s['class']=='service' and all(ends.get((round(c[0]),round(c[1])),0)>=1 for c in(l.coords[0],l.coords[-1])) and l.length>25
    if s['class'] not in WAY and not svc: continue
    if s['class'] in('motorway','trunk') and l.centroid.x>1490 and l.centroid.y<1000 and not l.intersects(Point(1480,90).buffer(30)): continue
    for g in geoms(l.intersection(ZONE)):
        if g.geom_type!='LineString' or g.length<13: continue
        if l.length-g.length>5 and g.length<30: continue      # only brushes the zone
        c,w=width(s,l) if not svc else('lane',4.2);en,ar=nm(s);add(g,c,w,en,ar,1 if s['class'] in('motorway','trunk') else 0)
g=substring(l41,112,l41.length).intersection(ZONE);[add(q,'ramp',4.6,'Corniche Pierre Gemayel','كورنيش بيار الجميل',1) for q in geoms(g)]
add(LineString([(425.62,239.33),(424.23,221.47)]),'lane',4.7,'Madrid','مدريد')      # one street in two pieces: 18 m are missing in the data
add(substring(c404,0,RAMP0+1),'ramp',4.6,'Port Ramp','',1);RAMPROAD=ROADS[-1]
# Where a street runs along the foot of a ramp, both need their own width: the street moves over and joins behind the ramp.
def road(a,b): return min(ROADS,key=lambda r:min(math.dist(r['l'].coords[0],a)+math.dist(r['l'].coords[-1],b),math.dist(r['l'].coords[0],b)+math.dist(r['l'].coords[-1],a)))
def beside(r,d,foot,on,far=36):
    """r: street that meets the ramp d at foot; on: the street behind it"""
    c=list(r['l'].coords);c=c[::-1] if math.dist(c[0],foot)<math.dist(c[-1],foot) else c;l=LineString(c);S=d['w']+r['w']+.7;o=[];side=0;q=l.interpolate(l.length*.35);D=d['l']
    u=D.project(q);a=D.interpolate(max(0,u-1));b=D.interpolate(min(D.length,u+1));side=1 if (b.x-a.x)*(q.y-a.y)-(b.y-a.y)*(q.x-a.x)>0 else -1
    for s in list(np.arange(0,l.length,4))+[l.length]:
        p=l.interpolate(s);u=D.project(p);a=D.interpolate(max(0,u-2));b=D.interpolate(min(D.length,u+2));t=math.dist((a.x,a.y),(b.x,b.y));n=(-(b.y-a.y)/t*side,(b.x-a.x)/t*side);g=D.interpolate(u);w=(p.x-g.x)*n[0]+(p.y-g.y)*n[1]
        w=max(w,S*min(1,(s+4)/24) if s<20 else S) if w<S and s>0 else w;o.append((g.x+n[0]*w,g.y+n[1]*w))
    m=list(on['l'].coords);m=LineString(m[::-1] if math.dist(m[0],foot)>math.dist(m[-1],foot) else m);e=m.interpolate(far);o.append((e.x,e.y));r['l']=LineString(o);JOIN.append((r,on,(e.x,e.y)))
JOIN=[]
beside(road((-44.81,-1.45),(22.55,55.39)),DECKS[1],(22.55,55.39),road((22.55,55.39),(66.05,86.52)))
beside(road((-19.04,86.51),(-601.39,73.84)),DECKS[3],(-19.04,86.51),road((-19.04,86.51),(131.52,186.66)))
# the corniche below the highway: its slip road turns back under the bridges
add(LineString([(1482.09,111.39),(1478,98),(1484,84),(1498,72)]),'ramp',4.6,'Corniche Pierre Gemayel','كورنيش بيار الجميل',1)
add(LineString([(1501,-128),(1484,-126),(1464,-113)]),'ramp',4.6,'Corniche Pierre Gemayel','كورنيش بيار الجميل',1)
# keep only what hangs together (bridges count)
def parts():
    U=[r['l'].buffer(r['w']) for r in ROADS]+[d['l'].buffer(1) for d in DECKS];n=len(U);p=list(range(n))
    def r(a):
        while p[a]!=a:a=p[a]
        return a
    t=STRtree(U)
    for a in range(n):
        for b in t.query(U[a],predicate='intersects'):
            if a>=len(ROADS) or b>=len(ROADS):
                if not any(Point(q).distance(U[a if b>=len(ROADS) else b])<3 for q in (DECKS[max(a,b)-len(ROADS)]['l'].coords[0],DECKS[max(a,b)-len(ROADS)]['l'].coords[-1])): continue
            p[r(a)]=r(b)
    c={}
    for a in range(len(ROADS)): c.setdefault(r(a),[]).append(a)
    return max(c.values(),key=len)
ROADS=[ROADS[i] for i in sorted(parts())]
# --- no dead ends: a street that the edge of the map cuts off goes on along the real streets behind it until it meets the map again
CN={}
for i,s in enumerate(SEG):
    if s['class'] not in WAY or i in used or (s['class'] in('motorway','trunk') and L[i].centroid.x>1490): continue
    c=sorted(s.get('connectors') or [],key=lambda c:c['at'])
    for a,b in zip(c,c[1:]):
        if b['at']-a['at']<1e-6: continue
        g=substring(L[i],a['at'],b['at'],normalized=True);CN.setdefault(a['connector_id'],[]).append((b['connector_id'],i,g));CN.setdefault(b['connector_id'],[]).append((a['connector_id'],i,LineString(list(g.coords)[::-1])))
CP={k:v[0][2].coords[0] for k,v in CN.items()}
def dead():
    o=[]
    for r in ROADS:
        for e,w in ((0,1),(-1,-2)):
            p=Point(r['l'].coords[e])
            if any(q is not r and q['l'].distance(p)<9 for q in ROADS) or any(min(p.distance(Point(d['l'].coords[0])),p.distance(Point(d['l'].coords[-1])))<9 for d in DECKS): continue
            o.append((r,p,r['l'].interpolate(6 if e==0 else r['l'].length-6)))
    return o
import heapq
def onward(r,p,back,cap=420):
    inner=lambda c:any(q is not r and q['l'].distance(Point(c))<2 for q in ROADS);h=[];n=0
    for k,v in CN.items():
        for to,i,g in v:
            if g.distance(p)<1.5 and g.project(p)<g.length-2:
                rest=substring(g,g.project(p),g.length);t=rest.interpolate(min(6,rest.length))
                if (t.x-p.x)*(p.x-back.x)+(t.y-p.y)*(p.y-back.y)>0: n+=1;heapq.heappush(h,(rest.length,n,to,[(i,rest)]))
    seen=set()
    while h:
        d,_,k,path=heapq.heappop(h)
        if k in seen or d>cap: continue
        seen.add(k)
        if inner(CP[k]): return d,path
        for to,i,g in CN.get(k,[]): n+=1;heapq.heappush(h,(d+g.length,n,to,path+[(i,g)]))
    return None
DONE=[]
while True:
    C=[(q[0],p,q[1]) for r,p,b in dead() for q in [onward(r,p,b)] if q]
    if not C: break
    d,p,path=min(C,key=lambda t:t[0]);print('street goes on at',round(p.x),round(-p.y),round(d),'m')
    for i,g in path:
        if g.length>3: c,w=width(SEG[i],g);en,ar=nm(SEG[i]);add(g,c,w,en,ar,1 if SEG[i]['class'] in('motorway','trunk') else 0)
TURN=[]
for r,p,b in dead():
    if any(q is not None and p.distance(q)<30 for q in TURN): continue
    near_=[(q['l'].distance(p),q) for q in ROADS if q is not r];near_=min(near_,key=lambda t:t[0]);e=near_[1]['l'].interpolate(near_[1]['l'].project(p))
    if near_[0]<30 and (e.x-p.x)*(p.x-b.x)+(e.y-p.y)*(p.y-b.y)>-3*near_[0] and abs(E(p.x,p.y)-E(e.x,e.y))<near_[0]*.2: add(LineString([p,e]),r['c'],r['w'],r['en'],r['ar'],r['one']);print('linked',round(p.x),round(-p.y),round(near_[0]))
    else: TURN.append(p);print('turning circle',r['en'],round(p.x),round(-p.y))
# --- heights along the streets: flat at crossings, straight slopes in between
node={}
for r in ROADS:
    for c in (r['l'].coords[0],r['l'].coords[-1]): node.setdefault((round(c[0]),round(c[1])),0);node[(round(c[0]),round(c[1]))]+=1
low=lambda x,y:LOW if x>1470 and y<128 else None     # the corniche runs under the highway, below everything else
def Hn(x,y):
    for a,b,h in PIN:
        if h is not None and math.dist((a,b),(x,y))<5: return h
    return E(x,y)
def profile(r):
    if r is RAMPROAD: n=r['l'].length;e=E(*r['l'].coords[-1]);return [(0,Hn(*r['l'].coords[0])),(30,2.7),(50,2.7),(n,max(2.7,e))]
    l=r['l'];n=l.length;K=[(0,Hn(*l.coords[0]))]
    m=max(1,round(n/75))
    for i in range(1,m): q=l.interpolate(i/m,normalized=True);K.append((n*i/m,E(q.x,q.y)))
    K.append((n,Hn(*l.coords[-1])))
    if r['c']=='ramp' or (l.centroid.x>1440 and l.centroid.y>-75): K=[(a,min(h,LOW+.3) if l.interpolate(a).y>-70 else h) for a,h in K]
    flat=min(6.5,n*.22);F=[]
    for i,(a,h) in enumerate(K): F+=[(max(0,a-(flat if 0<i<len(K) else 0)),h),(min(n,a+flat),h)] if i in(0,len(K)-1) else [(a,h)]
    F.sort();return F
def at(F,s):
    for (a,p),(b,q) in zip(F,F[1:]):
        if s<=b: return p+(q-p)*max(0,(s-a)/max(b-a,.01))
    return F[-1][1]
for r,on,e in JOIN: PIN.append((*e,at(profile(on),on['l'].project(Point(e)))))
def sample(l,F,st):
    n=l.length;S=sorted(set([0,n]+[a for a,_ in F]+[l.project(Point(c)) for c in l.coords]+list(np.arange(0,n,st))));o=[]
    for s in S:
        if o and s-o[-1][3]<.6 and s<n: continue
        h=F[0][1]
        for (a,p),(b,q) in zip(F,F[1:]):
            if s>=a: h=p+(q-p)*min(1,(s-a)/max(b-a,.01))
        c=l.interpolate(s);o.append((round(c.x,2),round(-c.y,2),round(h,2),s))
    return [p[:3] for p in o]
RD=[dict(n=r['en'].replace('Sea Highway - ',''),a=r['ar'],w=r['w'],c=r['c'],o=r['one'],p=sample(r['l'],profile(r),25)) for r in ROADS]
DK=[]
for d in DECKS:
    l=d['l'];n=l.length;F=[]
    if d['n']=='Port Ramp': d['prof'][0]=(0,profile(RAMPROAD)[-1][1])
    for t,h in d['prof']:
        q=l.interpolate(t,normalized=True);g=E(q.x,q.y)
        if d['n'].startswith(('River','Corniche')) and t in(0,1) and h is None: g=Hn(q.x,q.y) if q.x<1440 or q.y<0 else HB
        F.append((t*n,g if h is None else g+h[1] if isinstance(h,tuple) else h))
    lo=[]
    for e in (0,1):
        s=0
        while d[('a','b')[e]]=='g' and s<min(n/2,90) and min(abs(at(F,n-s if e else s)-g) for g in (at(F,n if e else 0),E(*l.interpolate(n-s if e else s).coords[0])))<1.7: s+=2
        lo.append(s)
    d['lo']=lo;cv=[]
    if d.get('cover'):
        X=[l.project(g) for r in ROADS for g in geoms(r['l'].intersection(l)) if g.geom_type=='Point' and .2<l.project(g)/n<.9]; cv=[round(min(X)-11,1),round(max(X)+11,1)]; print('cover',cv,round(n))
    DK.append(dict(n=d['n'],w=d['w'],a=d['a'],b=d['b'],t=1 if d.get('cover') else 0,k=cv,p=sample(l,F,8)))
# --- the open ground between the houses
CLOSE=2.3
corr=unary_union([r['l'].buffer(r['w'],join_style=1,cap_style=1) for r in ROADS]+[p.buffer(8.5) for p in TURN])
# the foot of every bridge is open ground, and the street behind it takes over its width little by little
for d in DECKS:
    l=d['l']
    for e in (0,1):
        if d[('a','b')[e]]!='g': continue
        c=list(l.coords);l2=LineString(c[::-1] if e else c);p=l2.interpolate(0);q=l2.interpolate(6);u=((p.x-q.x)/6,(p.y-q.y)/6);ft=[substring(l2,0,max(3,d['lo'][e])).buffer(d['w']+.4,cap_style=2)];w=d['w']+.4;best=None
        for r in ROADS:
            if r['l'].distance(p)>4: continue
            s=r['l'].project(p)
            for sg in (1,-1):
                v=s+sg*28
                if 0<=v<=r['l'].length:
                    t=r['l'].interpolate(v);b=r['l'].interpolate(v-sg*2);co=((t.x-p.x)*u[0]+(t.y-p.y)*u[1])/max(1,p.distance(t))
                    if co>.85 and (best is None or co>best[0]): best=(co,t,((t.x-b.x)/2,(t.y-b.y)/2),r['w'])
        if best: _,t,v,w2=best;ft.append(Polygon([(p.x-u[1]*w,p.y+u[0]*w),(p.x+u[1]*w,p.y-u[0]*w),(t.x+v[1]*w2,t.y-v[0]*w2),(t.x-v[1]*w2,t.y+v[0]*w2)]).convex_hull)
        else: ft.append(p.buffer(w+4))
        corr=unary_union([corr]+ft)
SHOPS=[(-640,-50),( -122,-62),(338,20),(760,200),(1230,60),(-860,60),(520,140),(1000,10)]
lot=[];sh=[]
B0=[]
for x in json.load(open(src+'/building.json')):
    g=x['geometry']
    for q in ([g['coordinates']] if g['type']=='Polygon' else g['coordinates']):
        p=Polygon([P(c) for c in q[0]]).buffer(0)
        if p.geom_type=='Polygon' and p.area>=35: B0.append((p,x))
# drive-in repair shops: an open lot beside a street, near the wished place
T0=STRtree([b[0] for b in B0]);mouth=[]
for sx,sy in SHOPS:
    best=None
    for r in ROADS:
        if r['c'] in('highway','ramp') or r['l'].distance(Point(sx,sy))>230 or r['l'].length<30: continue
        for s in np.arange(16,r['l'].length-16,5):
            a=r['l'].interpolate(s-1);b=r['l'].interpolate(s+1);ux,uy=(b.x-a.x)/2,(b.y-a.y)/2
            for e in(1,-1):
                nx,ny=-uy*e,ux*e;c=r['l'].interpolate(s);cx,cy=c.x+nx*(r['w']+12.5),c.y+ny*(r['w']+12.5)
                R=Polygon([(cx+ux*i*11.5+nx*j*12,cy+uy*i*11.5+ny*j*12) for i,j in((-1,-1),(1,-1),(1,1),(-1,1))])
                if R.buffer(-1.5).intersects(corr) or any(R.distance(m)<210 for m in lot): continue
                hit=sum(R.intersection(B0[i][0]).area for i in T0.query(R));big=sum(1 for i in T0.query(R,predicate='intersects') if B0[i][0].area>700)
                if not ZONE.buffer(25).contains(R): continue
                if any(R.distance(d['l'])<d['w']+3 for d in DECKS): continue
                q=hit+Point(cx,cy).distance(Point(sx,sy))*.7+big*200+abs(E(cx,cy)-E(c.x,c.y))*30
                if best is None or q<best[0]: best=(q,R,(cx,cy),(nx,ny),(c.x,c.y))
    q,R,c,nrm,foot=best;lot.append(R);mouth.append(LineString([foot,c]).buffer(5.4,cap_style=2));sh.append([round(c[0],2),round(-c[1],2),round(math.atan2(-nrm[1],nrm[0]),3),round(E(*foot),2)]);print('shop',c,round(q))
corr=unary_union([corr]+lot+mouth).buffer(CLOSE,join_style=1).buffer(-CLOSE-2,join_style=1).buffer(2,join_style=1)
corr=unary_union([g for g in geoms(corr) if g.area>900]).simplify(.25)
# barriers between the two sides of the highway, with a gap to slip through now and then
hw=[r for r in ROADS if r['c']=='highway'];strip=unary_union([r['l'].buffer(r['w']-.05,cap_style=2) for r in hw]);gap=unary_union([strip]).buffer(CLOSE).buffer(-CLOSE).difference(strip)
holes=[Polygon(h) for g in geoms(corr) for h in g.interiors if Polygon(h).area>40]
med=[]
T1=STRtree([r['l'] for r in hw])
for r in hw:
    l=r['l'];
    if l.length<60: continue
    for s in np.arange(4,l.length-3,4):
        p=l.interpolate(s);a=l.interpolate(s-1);b=l.interpolate(s+1);u=((b.x-a.x)/2,(b.y-a.y)/2);n=(-u[1],u[0])   # left of the driving direction
        ray=LineString([(p.x+n[0]*4,p.y+n[1]*4),(p.x+n[0]*24,p.y+n[1]*24)]);h=[(ray.intersection(q['l']),q) for q in hw if q is not r and ray.intersects(q['l'])]
        if not h: continue
        c,q=min(h,key=lambda t:t[0].distance(p));
        if c.geom_type!='Point': continue
        m=Point((p.x+c.x)/2+(n[0]*(r['w']-q['w'])/2),(p.y+c.y)/2+(n[1]*(r['w']-q['w'])/2))
        if corr.contains(m.buffer(1.2)): med.append((m,u))
runs=[];seen=[]
for m,u in med:
    if seen and min(m.distance(q) for q in seen)<3.2: continue
    seen.append(m);
    if runs and runs[-1][-1].distance(m)<6: runs[-1].append(m)
    else: runs.append([m])
MED=[]
for r in runs:
    if len(r)<6: continue
    l=LineString(r).simplify(.3);s=7
    while s<l.length-16: e=min(s+60,l.length-7);MED.append(substring(l,s,e).buffer(.35,cap_style=2));s=e+19
exts=[Polygon(g.exterior) for g in geoms(corr)]
# --- houses
RELIG={'mosque','church','cathedral'};raw_=[]
sea=LineString([(-2000,600),(2000,600)]);deckU=unary_union([d['l'].buffer(d['w']+.8) for d in DECKS if not d.get('cover')]);tun=unary_union([d['l'].buffer(d['w']+1) for d in DECKS if d.get('cover')])
for p,x in B0:
    d=p.distance(corr)
    if d>120: continue
    name=((x.get('names') or {}).get('primary') or '');cls=x.get('class') or ''
    kind='m' if cls=='mosque' or 'مسجد' in name or 'جامع' in name else 'c' if cls in RELIG or any(w in name for w in('كنيسة','مار ')) and 'شارع' not in name else 0
    raw_.append((d,p,x.get('num_floors') or (int(x['height']/3.6) if x.get('height') else None),kind))
raw_.sort(key=lambda t:t[0]);ST=[(-482,-171)];STAIR=[box(-489,-218,-475,-171.5)];bs=[];U=[];lots=unary_union(lot+mouth).buffer(.3)
block=unary_union([deckU,tun]+STAIR)
for d,p,fl,kind in raw_:
    if d<5 and not kind: p=p.buffer(3.2,join_style=2,mitre_limit=1.6)     # close the narrow gaps so that streets read as rows of houses
    p=p.difference(corr.buffer(.02)).difference(block)
    if d<12 and U:
        t=[q for q in U if q.intersects(p)]
        if t: p=p.difference(unary_union(t))
    for m in geoms(p):
        for m in geoms(m.buffer(-.8,join_style=2).buffer(.8,join_style=2) if d<12 else m):
            m=m.simplify(.5)
            if m.is_empty or m.geom_type!='Polygon' or m.area<38: continue
            if d<12: U.append(m.buffer(.01))
            bs.append(dict(p=[[round(a,1),round(-b,1)] for a,b in list(m.exterior.coords)[:-1]],f=fl,s=kind,d=round(m.distance(corr),1)))
r2=lambda q:[round(q[0],2),round(-q[1],2)]
ring=lambda h:[r2(c) for c in list(h.coords)[:-1]]
D=dict(arenas=[ring(e.exterior) for e in exts],blocks=[ring(h.exterior) for h in holes],median=[ring(m.exterior) for m in MED],buildings=bs,roads=RD,decks=DK,stairs=r2(ST[0]),shops=sh,
  base=dict(x=int(gx[0]),z=int(-gy[-1]),s=GS,w=len(gx),h=[round(float(v)*10) for v in G[::-1].ravel()]))
open(out,'w').write('// Generated by tools/build_map.py. This file is a database made from OpenStreetMap and is available under the Open Database License, https://opendatacommons.org/licenses/odbl/1-0/ . Map data (c) OpenStreetMap contributors and Microsoft (ODbL), via Overture Maps Foundation. Ground heights: Mapzen terrain tiles (SRTM, NASA and USGS).\n// roads: n/a=name, w=half width, p=[x,z,height]; decks: second level, a/b=ends (g street, j joins a bridge, c closed), t=underpass\n// buildings: p=outline, f=floors, s=m/c place of worship (scenery only), d=metres from the street\nexport const CITY='+json.dumps(D,separators=(',',':'),ensure_ascii=False)+';\n')
print(len(bs),'buildings',sum(b['d']<1 for b in bs),'on the street',len(holes),'blocks',len(ROADS),'roads',round(sum(r['l'].length for r in ROADS)),'m',len(MED),'medians',len(DK),'decks',round(corr.area),'m2; names',sorted({r['n'] for r in RD}))
if len(sys.argv)>4:
    import matplotlib;matplotlib.use('Agg');import matplotlib.pyplot as plt
    fg,a=plt.subplots(2,1,figsize=(26,24));
    for q,(u,v) in zip(a,((-1060,280),(240,1600))):
        F=lambda p,**o:q.fill([c[0] for c in p],[-c[1] for c in p],**o)
        [q.fill(*e.exterior.xy,color='#ddd') for e in exts];[F(h,color='#9c8') for h in D['blocks']];[F(b['p'],color='#c96' if not b['s'] else '#c3c',ec='k',lw=.3) for b in bs if b['d']<60];[F(m,color='r') for m in D['median']]
        for d in DK: q.plot([c[0] for c in d['p']],[-c[1] for c in d['p']],color='b' if d['t'] else 'm',lw=7,alpha=.4);[q.text(c[0],-c[1],f"{c[2]:.0f}",fontsize=7,color='purple') for c in d['p'][::4]]
        for r in RD: q.plot([c[0] for c in r['p']],[-c[1] for c in r['p']],'k-',lw=.4);m=r['p'][len(r['p'])//2];q.text(m[0],-m[1],f"{m[2]:.0f}",fontsize=8)
        for s in sh: q.plot(s[0],-s[1],'c*',ms=14)
        q.plot(*ZONE.exterior.xy,'g',lw=1);q.set_xlim(u,v);q.set_ylim(-200,370);q.set_aspect('equal')
    plt.tight_layout();plt.savefig(sys.argv[4],dpi=68)
