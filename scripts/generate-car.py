"""Generate the original Jev sedan GLB. No external assets or dependencies."""
import struct,json,pathlib
vertices=[]; indices=[]; views=[]; accessors=[]; meshes=[]; nodes=[]; blob=bytearray()
materials=[{'name':n,'pbrMetallicRoughness':{'baseColorFactor':c,'metallicFactor':m,'roughnessFactor':r}} for n,c,m,r in [
 ('seafoam paint',[.34,.72,.61,1],.5,.28),('smoked glass',[.07,.15,.17,1],.45,.2),('satin trim',[.12,.18,.18,1],.7,.3),('headlights',[.95,1,.87,1],.1,.2),('alloy',[.5,.6,.57,1],.8,.3)]]
def add(points,faces,mat,name):
 global blob
 normals=[0.0]*len(points)*3
 # Flat shading, separate vertices per triangle for clean panel normals.
 import math
 ps=[];ns=[]
 for a,b,c in faces:
  pa,pb,pc=points[a],points[b],points[c];u=[pb[i]-pa[i] for i in range(3)];v=[pc[i]-pa[i] for i in range(3)]
  n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];length=math.sqrt(sum(t*t for t in n)) or 1;n=[t/length for t in n]
  for p in [pa,pb,pc]:ps.extend(p);ns.extend(n)
 attrs={}
 for label,data in [('POSITION',ps),('NORMAL',ns)]:
  off=len(blob);blob.extend(struct.pack('<'+'f'*len(data),*data));view=len(views);views.append({'buffer':0,'byteOffset':off,'byteLength':len(data)*4,'target':34962})
  acc={'bufferView':view,'componentType':5126,'count':len(data)//3,'type':'VEC3'}
  if label=='POSITION':acc['min']=[min(data[i::3]) for i in range(3)];acc['max']=[max(data[i::3]) for i in range(3)]
  attrs[label]=len(accessors);accessors.append(acc)
 meshes.append({'name':name,'primitives':[{'attributes':attrs,'material':mat}]});nodes.append({'name':name,'mesh':len(meshes)-1})
def box(x,y,z,w,h,d,mat,name):
 p=[(x+sx*w/2,y+sy*h/2,z+sz*d/2) for sx,sy,sz in [(-1,-1,-1),(1,-1,-1),(1,1,-1),(-1,1,-1),(-1,-1,1),(1,-1,1),(1,1,1),(-1,1,1)]]
 add(p,[(0,2,1),(0,3,2),(4,5,6),(4,6,7),(0,4,7),(0,7,3),(1,2,6),(1,6,5),(3,7,6),(3,6,2),(0,1,5),(0,5,4)],mat,name)
def profile(profile,width,mat,name):
 p=[(side*width/2,y,z) for side in [-1,1] for z,y in profile];n=len(profile);faces=[]
 for i in range(1,n-1):faces.extend([(0,i+1,i),(n,n+i,n+i+1)])
 for i in range(n):j=(i+1)%n;faces.extend([(i,j,n+j),(i,n+j,n+i)])
 add(p,faces,mat,name)
profile([(-2.25,.28),(-2.21,.54),(-1.85,.72),(1.85,.72),(2.25,.56),(2.25,.28)],1.82,0,'sculpted lower body')
profile([(-1.35,.72),(-.64,1.33),(.85,1.33),(1.5,.72)],1.53,1,'continuous glass cabin')
box(0,1.34,.12,1.54,.07,1.53,0,'painted roof')
box(0,.22,0,1.68,.16,4.2,2,'lower rocker trim')
box(0,.43,-2.255,1.2,.12,.04,2,'front grille')
box(0,.68,-1.55,1.68,.065,1,0,'hood')
box(0,.7,1.83,1.76,.07,.75,0,'rear deck')
for side in [-1,1]:
 box(side*.71,.62,-2.19,.37,.085,.06,3,'headlight')
 box(side*.915,.58,.2,.025,.02,2.6,2,'door seam')
 box(side*.917,.64,.68,.03,.03,.22,4,'door handle')
 box(side*1.0,.86,-.7,.27,.13,.21,0,'mirror')
 box(side*.77,1.04,.22,.035,.58,.055,2,'B pillar')
box(0,.47,2.268,.54,.13,.025,4,'rear registration plate')
gltf={'asset':{'version':'2.0','generator':'Jev Drive original procedural asset'},'scene':0,'scenes':[{'nodes':list(range(len(nodes)))}],'nodes':nodes,'meshes':meshes,'materials':materials,'accessors':accessors,'bufferViews':views,'buffers':[{'byteLength':len(blob)}]}
js=json.dumps(gltf,separators=(',',':')).encode();js+=b' '*((-len(js))%4);blob+=b'\0'*((-len(blob))%4)
out=struct.pack('<III',0x46546c67,2,12+8+len(js)+8+len(blob))+struct.pack('<II',len(js),0x4e4f534a)+js+struct.pack('<II',len(blob),0x004e4942)+blob
path=pathlib.Path(__file__).resolve().parents[1]/'public/models/jev-sedan.glb';path.write_bytes(out);print(f'Generated {path.name}: {len(out)} bytes')
