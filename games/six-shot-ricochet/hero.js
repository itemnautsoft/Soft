// The hero, built from the front / side / back model sheet.
// Everything is measured in sheet pixels: x from the body's centre line, y down the page, z forward.
import * as THREE from 'three';
const K=1.9/980, FOOT=1245, Y=y=>(FOOT-y)*K-0.95, V=(x,y,z)=>new THREE.Vector3(x*K,Y(y),z*K);
const C={hair:0xfd006f,mask:0xffffff,skin:0xf8cb9c,strap:0x262626,jacket:0xfeea00,lining:0x2cc4ea,shirt:0xfaa100,tie:0xfc4900,pants:0x4c2656,boot:0xfe4d00,sole:0x33c5f0,gun:0xcf0619,silver:0xa9aeb6,slot:0x6b7078,gold:0xc58a14,ink:0x120a12,bore:0x070407};
const sheet=(()=>{ // drawn marks: left half = front view, right half = back view
  const c=document.createElement('canvas'); c.width=3072; c.height=2048; const g=c.getContext('2d'); g.scale(2,2); g.lineJoin=g.lineCap='round';
  g.save(); g.translate(256-531,-250);
  const line=(w,col,...p)=>{g.lineWidth=w;g.strokeStyle=col;g.beginPath();p.forEach((q,i)=>i?g.lineTo(...q):g.moveTo(...q));g.stroke();}, oval=(x,y,a,b,col)=>{g.fillStyle=col;g.beginPath();g.ellipse(x,y,a,b,0,0,7);g.fill();};
  const ink='#0b070b', soft='rgba(40,25,0,.62)';
  g.save(); g.translate(1024,0);
  // eyes
  g.fillStyle=ink; g.beginPath(); g.moveTo(531,413); g.bezierCurveTo(505,390,490,382,464,382); g.bezierCurveTo(388,382,388,501,460,501); g.bezierCurveTo(495,501,508,470,531,470); g.bezierCurveTo(554,470,567,501,602,501); g.bezierCurveTo(674,501,674,382,598,382); g.bezierCurveTo(572,382,557,390,531,413); g.fill();
  oval(484,445,31,29,'#fff'); oval(578,445,30,29,'#fff'); oval(497,445,12,13,ink); oval(563,445,12,13,ink);
  // grin
  line(8,ink,[340,523],[722,523]); for(const [a,b] of [[401,414],[458,468],[531,531],[604,594],[661,648]]) line(6,ink,[a,523],[b,640]);
  g.restore();
  // shirt collar
  line(5,ink,[436,612],[462,686],[503,640]); line(5,ink,[626,612],[600,686],[559,640]);
  // jacket: hem, pockets, badge
  line(5,soft,[256,886],[806,886]); line(4,soft,[320,846],[359,794],[367,806],[326,858],[320,846]); line(4,soft,[742,846],[703,794],[695,806],[736,858],[742,846]);
  g.restore(); g.save(); g.translate(768-531,-250);
  line(5,soft,[256,886],[806,886]); line(4,soft,[395,606],[531,588],[667,606]); g.restore();
  const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; t.anisotropy=8; return t;
})();

const METAL=new Set([C.gun,C.silver,C.gold]);
class Part{ constructor(px,py,pz){ this.o=V(px,py,pz); this.p=[];this.n=[];this.s=[];this.c=[];this.h=[];this.g=[];this.uv=[]; }
  // add one closed solid; colour may be a function of the triangle's sheet position
  add(tris,col,marks=false){
    let vol=0; for(const [a,b,c] of tris) vol+=a.dot(new THREE.Vector3().crossVectors(b,c)); const quads=tris.q||0; if(vol<0) tris=tris.map(([a,b,c])=>[a,c,b]);
    const key=v=>v.toArray().map(q=>Math.round(q*2e3)).join(), sm=new Map(), ns=[];
    for(const t of tris){ const n=new THREE.Vector3().subVectors(t[1],t[0]).cross(new THREE.Vector3().subVectors(t[2],t[0])); const u=n.clone().normalize(); ns.push(u); for(const v of t){ const k=key(v); if(!sm.has(k)) sm.set(k,new THREE.Vector3()); sm.get(k).add(u); } }
    for(let i=0;i<quads;i+=2){ const m=ns[i].clone().add(ns[i+1]).normalize(); ns[i].copy(m); ns[i+1].copy(m); }
    tris.forEach((t,i)=>{ const n=ns[i]; if(n.lengthSq()<.5) return; const hex=typeof col==='function'?col(n,t):col, a=new THREE.Color(hex), c=new THREE.Color(hex); c.convertLinearToSRGB().multiplyScalar(.66).convertSRGBToLinear();
      for(const v of t){ this.p.push(...v.clone().sub(this.o).toArray()); this.n.push(...n.toArray()); this.s.push(...sm.get(key(v)).clone().normalize().toArray()); this.c.push(a.r,a.g,a.b); this.h.push(c.r,c.g,c.b); this.g.push(METAL.has(hex)?1:0);
        const sy=FOOT-(v.y+0.95)/K, sx=v.x/K; if(marks){ const back=n.z<0; this.uv.push((marks==='head'?1280+sx:back?768-sx:256+sx)/1536,1-(sy-250)/1024); } else this.uv.push(.001,.001); } }); return this; }
  mesh(){ const g=new THREE.BufferGeometry(), f=(k,a,n)=>g.setAttribute(k,new THREE.Float32BufferAttribute(a,n)); f('position',this.p,3);f('normal',this.n,3);f('sn',this.s,3);f('color',this.c,3);f('shade',this.h,3);f('gloss',this.g,1);f('uv',this.uv,2);
    const G=new THREE.Group(), m=new THREE.Mesh(g,FILL), o=new THREE.Mesh(g,INK); m.castShadow=true; m.frustumCulled=o.frustumCulled=false; G.add(m,o); G.position.copy(this.o); return G; } }
// solids
const loft=(rings)=>{ const T=[],n=rings[0].length; for(let r=0;r<rings.length-1;r++) for(let i=0;i<n;i++){ const j=(i+1)%n,a=rings[r],b=rings[r+1]; T.push([a[i],a[j],b[j]],[a[i],b[j],b[i]]); } T.q=T.length;
  for(const R of [rings[0],rings.at(-1)]){ const pts=R, flip=R===rings[0], c=pts.reduce((s,v)=>s.add(v),new THREE.Vector3()).divideScalar(n); for(let i=0;i<n;i++){ const j=(i+1)%n; T.push(flip?[c,pts[j],pts[i]]:[c,pts[i],pts[j]]); } } return T; };
const ring=(y,hw,zb,zf,n=12,cx=0,pw=.86,ph=.5)=>Array.from({length:n},(_,i)=>{ const a=(i+ph)/n*Math.PI*2, s=Math.sin(a), c=Math.cos(a), q=v=>Math.sign(v)*Math.abs(v)**pw; return V(cx+hw*q(s),y,(zb+zf)/2+(zf-zb)/2*q(c)); });
const slab=(pts,zf,zb)=>{ const f=pts.map(([x,y])=>V(x,y,zf(x,y))), b=pts.map(([x,y])=>V(x,y,zb(x,y))), T=[], tri=THREE.ShapeUtils.triangulateShape(pts.map(p=>new THREE.Vector2(p[0],-p[1])),[]), n=pts.length, cw=THREE.ShapeUtils.area(pts.map(p=>new THREE.Vector2(p[0],-p[1])))<0;
  for(const [i,j,k] of tri){ T.push([f[i],f[j],f[k]],[b[i],b[k],b[j]]); } for(let i=0;i<n;i++){ const j=(i+1)%n; T.push(cw?[f[i],f[j],b[j]]:[f[i],b[j],f[j]],cw?[f[i],b[j],b[i]]:[f[i],b[i],b[j]]); } return T; };
const ball=(x,y,z,rx,ry,rz,n=8,m=5)=>loft(Array.from({length:m},(_,i)=>{ const a=(i+.35)/(m-.3)*Math.PI; return ring(y-ry*Math.cos(a),rx*Math.sin(a),z-rz*Math.sin(a),z+rz*Math.sin(a),n,x,1); }));
const tube=(rows,n)=>loft(rows.map(([x,y,z,rx,rz,nx=0,ny=1])=>Array.from({length:n},(_,i)=>{ const a=(i+.5)/n*Math.PI*2, s=Math.sin(a)*rx; return V(x+s*ny,y+s*nx,z+Math.cos(a)*rz); })));

const HEAD=[[272,48,-45,75],[318,118,-100,132],[382,158,-122,168],[455,168,-126,182],[522,166,-124,184],[566,150,-104,167],[604,108,-62,140],[628,52,0,108]];
const headAt=(y)=>{ let i=0; while(i<HEAD.length-2&&HEAD[i+1][0]<y) i++; const a=HEAD[i],b=HEAD[i+1],t=Math.max(0,Math.min(1,(y-a[0])/(b[0]-a[0]))); return a.map((v,k)=>v+(b[k]-v)*t); };
const faceZ=(x,y)=>{ const h=headAt(y), c=(h[2]+h[3])/2, r=(h[3]-h[2])/2, s=Math.min(.98,Math.abs(x)/h[1])**(1/.86); return c+r*Math.sqrt(1-s*s)**.86; };

const HV=`attribute vec3 shade,sn; attribute float gloss; varying float vG; varying vec3 vC,vS,vN,vM; varying vec2 vU; void main(){ vC=color; vG=gloss; vM=normalMatrix*sn; vS=shade; vU=uv; vN=normalMatrix*normal; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
export const FILL=new THREE.ShaderMaterial({vertexColors:true,uniforms:{map:{value:sheet},sun:{value:new THREE.Vector3(.42,.38,.82).normalize()}},vertexShader:HV,fragmentShader:`uniform sampler2D map; uniform vec3 sun; varying vec3 vC,vS,vN,vM; varying float vG; varying vec2 vU;
  void main(){ float l=dot(normalize(vN),sun); vec3 c=mix(vS,vC,smoothstep(.29,.31,l)); float h=dot(normalize(vM),normalize(vec3(.3,.45,.84))); c=mix(c,min(vC*1.35+.012,1.),vG*step(.86,l)); c=mix(c,mix(vC,vec3(1.),.42),vG*step(.982,h)); vec4 t=texture2D(map,vU); c=mix(c,t.rgb*mix(.4,1.,step(.3,l)),t.a); gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  }`});
// ink line: the same shape pushed out by a fixed number of screen pixels
export const INK=new THREE.ShaderMaterial({side:THREE.BackSide,uniforms:{px:{value:1.8},res:{value:new THREE.Vector2(innerWidth,innerHeight)}},vertexShader:`attribute vec3 sn; uniform float px; uniform vec2 res; void main(){ vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.); vec4 q=projectionMatrix*modelViewMatrix*vec4(position+sn*.02,1.); vec2 d=(q.xy/q.w-p.xy/p.w)*res; p.xy+=normalize(d+1e-6)*px*2./res*p.w; gl_Position=p; }`,
  fragmentShader:`void main(){ gl_FragColor=vec4(.006,.003,.006,1.); }`});

export const GUN_PIVOT=V(-246,640,0), LEG_Y=Y(985), MUZZLE=(1098-640)*K;
export function buildHero(){
  const body=new Part(0,FOOT-0.95/K,0);
  // ---- head
  body.add(loft(HEAD.map(([y,w,b,f])=>ring(y,w-5,b,f-8,14))),C.skin);
  body.add(loft(HEAD.map(([y,w,b,f])=>{ const R=ring(y,w+7,b,f+2,16,0,.86); const z0=14*K; return R.map(v=>{ if(v.z<z0) v.z=z0; return v; }); })),C.mask,'head');
  body.add(loft(HEAD.map(([y,w,b,f])=>ring(y,w+1,b,f,16,0,.86).map(v=>{ v.z=Math.min(14.2*K,Math.max(8*K,v.z)); return v; }))),C.ink);
  body.add(loft([[430,167],[478,168]].map(([y,w])=>ring(y,w-1,-130,60,14))),C.strap);
  for(const s of [-1,1]) body.add(ball(s*178,486,-38,24,39,30,8,5),C.skin);
  // ---- hair: strip over the top, points at the back, forelock on the mask
  const strip=[[118,300,40],[78,266,56],[15,252,62],[-75,268,78],[-146,342,100],[-168,430,97],[-166,490,90],[-178,540,108]];
  const mane=(grow,drop)=>loft(strip.map(([z,y,w],i)=>{ w+=grow; const a=strip[Math.max(0,i-1)],b=strip[Math.min(strip.length-1,i+1)]; let tz=b[0]-a[0],ty=b[1]-a[1]; const l=Math.hypot(tz,ty); tz/=l;ty/=l; const nz=ty,ny=-tz, d=34, z1=z+nz*d*1,y1=y+ny*d*1; // inward normal
    const inn=(Math.hypot(z1-28,y1-450)<Math.hypot(z-28,y-450))?1:-1; y+=ny*drop*inn; z+=nz*drop*inn; return [V(-w,y+ny*d*.55*inn,z+nz*d*.55*inn),V(-w*.55,y,z),V(w*.55,y,z),V(w,y+ny*d*.55*inn,z+nz*d*.55*inn),V(w*.8,y+ny*d*1.5*inn,z+nz*d*1.5*inn),V(-w*.8,y+ny*d*1.5*inn,z+nz*d*1.5*inn)]; }));
  body.add(mane(0,0),C.hair);
  for(let i=0;i<5;i++){ const x=(i-2)*43, L=[26,36,42,34,24][i]; body.add(loft([[V(x-23,534,-134),V(x-23,534,-176),V(x+23,534,-176),V(x+23,534,-134)],[V(x+(i-2)*3-1,540+L,-182),V(x+(i-2)*3-1,540+L,-185),V(x+(i-2)*3+1,540+L,-185),V(x+(i-2)*3+1,540+L,-182)]]),C.hair); }
  { const q=[[-66,308],[-48,284],[0,262],[48,280],[70,319],[50,316],[68,360],[24,342],[19,386],[-34,344]], f=q.map(([x,y])=>V(x,y,faceZ(x,y)+16)), b=q.map(([x,y])=>V(x,y,faceZ(x,y)-14)), top=V(8,312,faceZ(8,312)+34), bk=V(8,312,60), T=[];
    q.forEach((_,i)=>{ const j=(i+1)%q.length; T.push([top,f[i],f[j]],[bk,b[j],b[i]],[f[i],b[i],f[j]],[f[j],b[i],b[j]]); }); body.add(T,C.hair);
    const o=q.map(([x,y])=>{ const l=Math.hypot(x-8,y-312), X=x+(x-8)/l*6.5, YY=Math.max(288,y+(y-312)/l*6.5); return [V(X,YY,faceZ(X,YY)+12),V(X,YY,faceZ(X,YY)-14)]; }), R=[], ot=top.clone(); ot.z-=8*K; o.forEach((_,i)=>{ const j=(i+1)%o.length; R.push([ot,o[i][0],o[j][0]],[bk,o[j][1],o[i][1]],[o[i][0],o[i][1],o[j][0]],[o[j][0],o[i][1],o[j][1]]); }); body.add(R,C.ink); }
  // ---- shirt, trousers
  body.add(loft([[596,120,-95,92],[650,176,-125,122],[720,196,-138,148],[790,206,-146,166]].map(r=>ring(...r,14))),C.shirt,true);
  body.add(loft([[788,206,-146,167],[860,208,-150,180],[915,199,-140,182],[952,186,-126,172],[990,160,-92,124],[1018,120,-62,86]].map(r=>ring(...r,14))),C.pants,true);
  body.add(loft([ring(786,208,-148,169,14),ring(794,209,-149,170,14)]),C.ink);
  // ---- jacket: open at the front
  const J=[[596,150,-104,100,94],[614,184,-122,116,94],[640,202,-132,126,94],[700,212,-143,144,94],[790,222,-154,170,98],[880,229,-162,186,108],[913,227,-160,184,113]];
  const cee=([y,w,b,f,gap],d)=>{ const n=15,cz=(b+f)/2,hz=(f-b)/2-d,W=w-d,q=.8, a0=Math.asin((gap/W)**(1/q)), P=[]; for(let i=0;i<=n;i++){ const a=a0+(Math.PI*2-2*a0)*i/n,s=Math.sin(a),c=Math.cos(a); P.push(V(W*Math.sign(s)*Math.abs(s)**q,y,cz+hz*Math.sign(c)*Math.abs(c)**q)); } return P; };
  const shell=(outer,inner)=>{ const T=[],n=outer[0].length; for(let r=0;r<outer.length-1;r++) for(let i=0;i<n-1;i++){ const [a,b,c,d]=[outer[r][i],outer[r][i+1],outer[r+1][i+1],outer[r+1][i]]; T.push([a,c,b],[a,d,c]); const [e,f,g,h]=[inner[r][i],inner[r][i+1],inner[r+1][i+1],inner[r+1][i]]; T.push([e,f,g],[e,g,h]); } T.q=T.length;
    for(let r=0;r<outer.length-1;r++){ T.push([outer[r][0],inner[r][0],inner[r+1][0]],[outer[r][0],inner[r+1][0],outer[r+1][0]]); const k=n-1; T.push([outer[r][k],inner[r+1][k],inner[r][k]],[outer[r][k],outer[r+1][k],inner[r+1][k]]); }
    const L=outer.length-1; for(let i=0;i<n-1;i++){ T.push([outer[0][i],outer[0][i+1],inner[0][i+1]],[outer[0][i],inner[0][i+1],inner[0][i]]); T.push([outer[L][i],inner[L][i+1],outer[L][i+1]],[outer[L][i],inner[L][i],inner[L][i+1]]); } return T; };
  body.add(shell(J.map(r=>cee(r,0)),J.map(r=>cee(r,9))),C.jacket,true);
  // ---- popped collar, green inside
  const top=[[192,573,96],[176,560,14],[172,551,-62],[116,543,-122],[0,541,-136]], bot=[[95,670,152],[126,630,84],[152,612,-20],[114,606,-106],[0,606,-118]];
  const all=L=>[...L,...L.slice(0,-1).reverse().map(([x,y,z])=>[-x,y,z])], O=[all(top),all(bot)].map(r=>r.map(p=>V(...p))), I=[all(top),all(bot)].map((r,k)=>r.map(([x,y,z])=>V(x*(k?.95:.955),y+2,z>0?z-3:z*.93)));
  const col=shell(O,I), inner=new Set(I.flat()); body.add(col,(n,t)=>t.every(v=>inner.has(v))?C.lining:C.jacket);
  // ---- tie
  const tz=y=>110+(y-636)*.36, tf=(x,y)=>tz(y)+24-Math.abs(x)*.25, tb=(x,y)=>tz(y)+2;
  body.add(slab([[-34,640],[34,640],[37,650],[22,687],[-22,687],[-37,650]],(x,y)=>tf(x,y)+14,tb),C.tie);
  body.add(slab([[-22,686],[0,686],[22,686],[46,872],[0,875],[-47,872]],tf,tb),C.tie);
  // ---- raised gold emblem on the back
  { const back=(x,y)=>{ let r=0; while(r<J.length-2&&J[r+1][0]<y) r++; const a=J[r],b=J[r+1],t=(y-a[0])/(b[0]-a[0]),m=k=>a[k]+(b[k]-a[k])*t; return (m(2)+m(3))/2-(m(3)-m(2))/2*Math.max(0,1-(Math.abs(x)/m(1))**2.5)**.4; };
    const rod=(x0,y0,x1,y1,ink)=>{ const l=Math.hypot(x1-x0,y1-y0), dx=(x1-x0)/l, dy=(y1-y0)/l, R=[]; for(const [q,r] of [[-15,4],[-11,11],[0,16],[l*.33,16],[l*.66,16],[l,16],[l+11,11],[l+15,4]]){ const x=x0+dx*q,y=y0+dy*q,z=back(x,y)+5; R.push(Array.from({length:8},(_,i)=>{ const a=(i+.5)/8*Math.PI*2; const w=ink?r*1.38:r; return V(x-dy*Math.sin(a)*w,y+dx*Math.sin(a)*w,z+Math.cos(a)*r*(ink?.6:.95)); })); } return loft(R); };
    for(const q of [[88,664,0,810],[-88,664,0,810],[30,668,82,736],[-30,668,-82,736]]){ body.add(rod(...q,true),C.ink); body.add(rod(...q),C.gold); } }

  // ---- legs and boots
  const leg=s=>{ const x=s*101, p=new Part(x,985,8);
    p.add(tube([[x-s*4,962,6,76,86],[x,1030,8,66,76],[x,1092,6,61,70]],8),C.pants);
    p.add(loft([[1080,67,-72,80],[1094,66,-72,80],[1150,58,-66,76],[1194,71,-72,140],[1218,74,-75,152]].map(([y,w,b,f])=>ring(y,w,b,f,8,x+(y>1180?s*4:0),.8))),C.boot); p.add(loft([1217,1222,1245].map((y,i)=>ring(y,i?77:75,i?-78:-76,i?156:153,8,x+s*4,.8))),C.sole);
    p.add(loft([ring(1077,68.5,-74,82,8,x,.8),ring(1083,68.5,-74,82,8,x,.8)]),C.ink); return p.mesh(); };
  // ---- free arm: sleeve, cuff line, mitt with curled fingers
  const ax=(t)=>[200+t*100,650+t*188], arm=new Part(208,640,0), N=[.4,.92];
  const sl=(t,r,rz)=>{ const [x,y]=ax(t); return [x,y,0+t*6,r,rz,-N[0],N[1]]; };
  arm.add(tube([sl(-.14,34,46),sl(.05,46,56),sl(.4,51,58),sl(.75,52,58),sl(.86,51,56),sl(1.02,48,53)],8),C.jacket);
  arm.add(tube([sl(.81,53,59),sl(.835,53,59)],8),0x8d8000); arm.add(tube([sl(.13,48.2,57.5),sl(.15,48.6,57.7)],8),0x8d8000);
  arm.add(tube([sl(1.005,49,54),sl(1.03,49,54)],8),C.ink);
  arm.add(tube([sl(1,38,40),sl(1.14,43,43),sl(1.32,42,40),sl(1.42,32,32)],8),C.boot);
  for(const [z,l] of [[27,0],[9,3],[-9,1],[-26,-5]]) arm.add(tube([[333,904,z,20,11,-.3,.95],[345,928+l,z+2,17,10.5,.1,.99],[334,950+l,z+4,14,10,.7,.71],[312,958+l,z+5,9,8,.95,.3]],6),C.boot);
  arm.add(tube([[288,884,30,17,16],[283,912,44,15,14],[296,934,46,10,10]],6),C.boot);

  // ---- the gun arm: a long eight-sided barrel, hanging straight down at rest
  const gx=-246, gun=new Part(gx,640,0), oct=(y,r,rz=r)=>Array.from({length:8},(_,i)=>{ const a=(i+.5)/8*Math.PI*2; return V(gx+Math.sin(a)*r,y,Math.cos(a)*rz); });
  gun.add(loft([oct(560,22),oct(568,44),oct(582,58),oct(604,66),oct(735,69)]),C.gun);
  gun.add(loft([oct(728,73),oct(738,75),oct(872,79),oct(884,78)]),C.silver);
  gun.add(loft([oct(878,72),oct(1086,79),oct(1098,75)]),C.gun);
  gun.add(loft([oct(1094,60),oct(1100,60)]),C.bore);
  for(const y of [727,884]) gun.add(loft([oct(y-3,y<800?73.5:79),oct(y+3,y<800?74:79)]),C.ink);
  // three-sided bracket that hooks over the top of the barrel
  const hook=[[-52,574],[-6,528],[44,540],[70,574],[72,640],[52,648],[46,602],[18,574],[-34,602]];
  const plate=(pts,w)=>{ const f=pts.map(([z,y])=>V(gx-w,y,z)), b=pts.map(([z,y])=>V(gx+w,y,z)), T=[], sh=pts.map(p=>new THREE.Vector2(p[0],-p[1])); for(const [i,j,k] of THREE.ShapeUtils.triangulateShape(sh,[])) T.push([f[i],f[j],f[k]],[b[i],b[k],b[j]]); const cw=THREE.ShapeUtils.area(sh)<0; for(let i=0;i<pts.length;i++){ const j=(i+1)%pts.length; T.push(cw?[f[i],f[j],b[j]]:[f[i],b[j],f[j]],cw?[f[i],b[j],b[i]]:[f[i],b[i],b[j]]); } return T; };
  gun.add(plate([[20,570],[66,570],[66.5,653],[20,653]],27.5),C.ink); gun.add(plate([[40,942],[74,942],[74,1050],[40,1050]],20.5),C.ink);
  gun.add(plate(hook,23),C.gun);
  gun.add(plate([[66,948],[106,980],[110,1012],[68,1044]],16),C.gun);
  const gm=gun.mesh();
  // slots: an ink loop on every face of the middle section
  { const P=[],F=[]; for(let i=0;i<8;i++){ const a=i/8*Math.PI*2, at=(u,y)=>{ const r=(75+(y-738)/134*4)*Math.cos(Math.PI/8)+1.2; return V(gx+Math.sin(a)*r+Math.cos(a)*u,y,Math.cos(a)*r-Math.sin(a)*u).sub(gun.o); }; const loop=(w,h)=>Array.from({length:16},(_,k)=>{ const q=(k+.5)/16*Math.PI*2, s=Math.sin(q), c=Math.cos(q); return at(s*w,805+(c>0?1:-1)*(h-w)+c*w); }); const A=loop(18,52), B=loop(12.5,46.5), m=at(0,805); for(let k=0;k<16;k++) F.push(m,B[k],B[(k+1)%16]); for(let k=0;k<16;k++){ const j=(k+1)%16; P.push(A[k],A[j],B[j],A[k],B[j],B[k]); } }
    const g=new THREE.BufferGeometry().setFromPoints(P); gm.add(new THREE.Mesh(g,new THREE.MeshBasicMaterial({color:C.ink,side:THREE.DoubleSide})));
    gm.add(new THREE.Mesh(new THREE.BufferGeometry().setFromPoints(F),new THREE.MeshBasicMaterial({color:C.slot,side:THREE.DoubleSide}))); }
  const bm=body.mesh(); { const P=[]; for(const s of [-1,1]) for(const [r,w] of [[21,4],[9,3.5]]) for(let k=0;k<9;k++){ const at=(q,rr)=>V(s*(202+(rr>14?-7:1)),484-Math.cos(q)*rr*1.25,-38+Math.sin(q)*rr).sub(body.o), a=-2.5+k*.42,b=a+.42; P.push(at(a,r),at(b,r),at(b,r-w),at(a,r),at(b,r-w),at(a,r-w)); }
    bm.add(new THREE.Mesh(new THREE.BufferGeometry().setFromPoints(P),new THREE.MeshBasicMaterial({color:0x6b3a22,side:THREE.DoubleSide}))); }
  return {body:bm,legL:leg(1),legR:leg(-1),armL:arm.mesh(),gun:gm};
}
