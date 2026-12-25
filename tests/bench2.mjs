// Renders a person filming a textured room: grayscale video, segmentation+depth grids, detector boxes, noisy motion sensors.
import {rect} from '../js/engine.js';import {make,DETECT} from '../js/catalog.js';
export function random(seed){let s=seed>>>0;return()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const lab={};for(const [l,t] of Object.entries(DETECT))lab[t]??=l;const m=(t,x,y,r,o={})=>make(t,{x,y,r,...o});
export const rooms={bedroom:{W:144,L:132,H:96,doors:[{wall:2,pos:118,width:32}],windows:[{wall:0,pos:90,width:48}],items:[m('bed',30,37.5,0),m('nightstand',70,8,0),m('desk',132,60,1),m('chair',112,60,3),m('shelf',60,126,2)],s:{x:85,y:85}},
living:{W:204,L:168,H:97,doors:[{wall:0,pos:30,width:34}],windows:[{wall:2,pos:100,width:70}],items:[m('couch',18,84,3),m('coffee',56,84,3),m('tv',196,84,1),m('shelf',130,6,0),m('plant',190,155,2)],s:{x:120,y:95}},
kitchen:{W:132,L:150,H:96,doors:[{wall:2,pos:100,width:32}],windows:[{wall:0,pos:80,width:36}],items:[m('fridge',16.5,15.5,0),m('sink',80,12.5,0),m('stove',119,50,1),m('dining',26,112,3)],s:{x:80,y:85}},
Lroom:{W:216,L:180,H:96,cuts:[{x0:132,y0:0,x1:216,y1:72}],doors:[{wall:2,pos:40,width:32}],windows:[{wall:3,pos:90,width:48}],items:[m('couch',66,162,2),m('tv',66,6,0),m('chair',190,140,1),m('shelf',112,6,0)],s:{x:100,y:110}},
notch:{W:168,L:156,H:96,cuts:[{x0:0,y0:110,x1:40,y1:156}],doors:[{wall:0,pos:130,width:32}],windows:[{wall:1,pos:80,width:48}],items:[m('bed',90,37.5,0,{x:70}),m('desk',6+6,60,3,{y:60}),m('dresser',150,120,1)],s:{x:100,y:100}},
wide:{W:240,L:144,H:108,doors:[{wall:3,pos:30,width:32}],windows:[{wall:1,pos:70,width:60}],items:[m('couch',120,126,2),m('tv',120,8,0),m('chair',40,90,3)],s:{x:120,y:65}}};
export const poseOf=(h,p,r)=>{// heading cw from room north(-y => world Y), pitch up, roll
 const fwd=[Math.sin(h)*Math.cos(p),Math.cos(h)*Math.cos(p),Math.sin(p)],r0=[Math.cos(h),-Math.sin(h),0],u0=[-Math.sin(h)*Math.sin(p),-Math.cos(h)*Math.sin(p),Math.cos(p)],c=Math.cos(r),s=Math.sin(r);return{fwd,right:r0.map((v,i)=>v*c+u0[i]*s),up:u0.map((v,i)=>v*c-r0[i]*s)}};
const L={wall:1,floor:2,ceiling:3,window:4,door:5};
const OPEN={dining:1,desk:1,coffee:1,side:1,chair:2,stool:2,bench:1};
function scene(R){const S=[];R.items.forEach((it,n)=>{const r=rect(it),o=OPEN[it.type],top=o===2?Math.min(18,it.h):it.h;if(!o){S.push([r.x0,r.y0,0,r.x1,r.y1,it.h,0,n]);return}
 S.push([r.x0,r.y0,top-3,r.x1,r.y1,top,0,n]);for(const[x,y]of[[r.x0,r.y0],[r.x1-2,r.y0],[r.x0,r.y1-2],[r.x1-2,r.y1-2]])S.push([x,y,0,x+2,y+2,top-3,0,n]);
 if(o===2){const b=[[r.x0,r.y0,r.x1,r.y0+2],[r.x1-2,r.y0,r.x1,r.y1],[r.x0,r.y1-2,r.x1,r.y1],[r.x0,r.y0,r.x0+2,r.y1]][it.r];S.push([b[0],b[1],top,b[2],b[3],it.h,0,n])}});
 (R.clutter||[]).forEach((c,i)=>{S.push([c[0],c[1],0,c[2],c[3],c[4],0,1000+i]);for(const e of c[5]||[])S.push([e[0],e[1],0,e[2],e[3],e[4],0,1000+i])});return S.concat((R.cuts||[]).map(c=>[c.x0,c.y0,0,c.x1,c.y1,R.H,1,-1]))}
function cast(R,S,o,dx,dy,dz){if(R.cast)return R.cast(R,S,o,dx,dy,dz);let t=1e9,l=0,id=0;for(let n=0;n<S.length;n++){const b=S[n];let a=0,e=1e9;for(let k=0;k<3;k++){const d=k===0?dx:k===1?dy:dz,i=1/(d||1e-9);let p=(b[k]-o[k])*i,q=(b[k+3]-o[k])*i;if(p>q){const z=p;p=q;q=z}if(p>a)a=p;if(q<e)e=q}if(a<e&&a>1&&a<t){t=a;l=b[6]?1:0;id=b[6]?3:10+b[7]}}
 if(dz<0){const a=-o[2]/dz;if(a<t){t=a;l=2;id=1}}else{const a=(R.H-o[2])/dz;if(a<t){t=a;l=3;id=2}}
 const w=[dy<0?-o[1]/dy:1e9,dx>0?(R.W-o[0])/dx:1e9,dy>0?(R.L-o[1])/dy:1e9,dx<0?-o[0]/dx:1e9];let k=0;for(let i=1;i<4;i++)if(w[i]<w[k])k=i;if(w[k]<t){t=w[k];l=1;id=3+k;const z=o[2]+t*dz,u=k%2?o[1]+t*dy:o[0]+t*dx;for(const D of R.doors)if(D.wall===k&&Math.abs(u-D.pos)<D.width/2&&z<80){l=5;id=50}for(const D of R.windows)if(D.wall===k&&Math.abs(u-D.pos)<D.width/2&&z>36&&z<78){l=4;id=51}}
 return[l,t,id]}
const h3=(x,y,z)=>{let h=Math.imul(x|0,374761393)+Math.imul(y|0,668265263)+Math.imul(z|0,1274126177)|0;h=Math.imul(h^h>>>13,1274126177);return((h^h>>>16)>>>0)/4294967296};
const sm=(a,b,c,s)=>{a/=s;b/=s;c/=s;const x=Math.floor(a),y=Math.floor(b),z=Math.floor(c),u=a-x,v=b-y,w=c-z;let r=0;for(let i=0;i<8;i++)r+=h3(x+(i&1),y+(i>>1&1),z+(i>>2))*((i&1)?u:1-u)*((i>>1&1)?v:1-v)*((i>>2)?w:1-w);return r};
const BASE={1:120,2:225,3:196,4:188,5:200,6:192,50:150,51:240};
function shade(R,id,x,y,z,fp=0){if(R.shade){const q=R.shade(id,x,y,z,fp);if(q!==undefined)return q}let v=BASE[id]??60+h3(id,3,7)*130;const dm=q=>1/(1+(2.2*fp/q)**4);if(id===1){v+=((h3(Math.floor(x/5),Math.floor((y+h3(Math.floor(x/5),1,1)*40)/40),9)-.5)*46+(Math.abs(x/5-Math.round(x/5))<.06?-26:0))*dm(5)+(sm(x,y/4,0,2.5)-.5)*22*dm(2.5)}// planks
 else if(id>=3&&id<=6){v+=(sm(x,y,z,14)-.5)*7;const u=id%2?x:y;const c=Math.floor(u/34),q=h3(c,id,5);const a=u-c*34;if(q>.55&&a>6&&a<28&&z>50&&z<74)v=70+sm(x,y,z,4)*130;if(z<4)v=245}
 else if(id>=10&&id<50)v+=(sm(x,y,z,5)-.5)*26*dm(5);else if(id===51)v-=(Math.floor((x+y)/12)%2)*30;else if(id===50)v+=((Math.floor(z/26)%2)*14);return v}
let TILT=null;export const setTilt=f=>{TILT=f};
export function person(R,mode,seed){const rnd=random(seed*131+7),T=mode==='still'?24:30,camH=49+rnd()*11,arm=10+rnd()*8,f=.71+rnd()*.09,h0=(rnd()-.5)*1.4,dir=rnd()<.5?1:-1,S=scene(R),walk=mode==='walk'?1:mode==='drift'?.45:.06;const ph=rnd()*6.3,rx=Math.min(38,R.W*.2)*walk,ry=Math.min(34,R.L*.18)*walk;let dA=0,dP=0;const yawDrift=(rnd()-.5)*.03;
 // standing spots must be free of furniture
 const free=(x,y)=>x>14&&y>14&&x<R.W-14&&y<R.L-14&&!S.some(b=>x>b[0]-(b[6]?16:9)&&x<b[3]+(b[6]?16:9)&&y>b[1]-(b[6]?16:9)&&y<b[4]+(b[6]?16:9));
 const cf=(x,y,t)=>{const h=h0+dir*(2*Math.PI*1.06*Math.min(t,T-4)/(T-4))+.06*Math.sin(t*1.1);x+=arm*Math.sin(h);y-=arm*Math.cos(h);return x>8&&y>8&&x<R.W-8&&y<R.L-8&&!S.some(b=>x>b[0]-4&&x<b[3]+4&&y>b[1]-4&&y<b[4]+4&&b[5]>35)};
 const body=t=>{const a=ph+2*Math.PI*t/T*1.15;let x=R.s.x+rx*Math.cos(a),y=R.s.y+ry*Math.sin(a);for(let k=0;k<40&&!(free(x,y)&&cf(x,y,t));k++){x+=(R.s.x-x)*.12;y+=(R.s.y-y)*.12}return[x,y]};
 const base=t=>{const up=t>T-4?Math.min(1,(t-T+4)/1.5):0,h=h0+dir*(2*Math.PI*1.06*Math.min(t,T-4)/(T-4))+.06*Math.sin(t*1.1),p=-.27+.08*Math.sin(t*.7)+up*.62+(TILT?TILT(t):0),r=.03*Math.sin(t*.9),[bx,by]=body(t);const step=walk>.3?1:0;return{o:[bx+arm*Math.sin(h),by-arm*Math.cos(h),camH+step*.9*Math.sin(t*11)+.5*Math.sin(t*.8)],h,p,r}};
 // obeying a request: go() replaces what the person does from now on (guided.mjs); without it nothing changes
 let plan=null,len=T;const at=t=>plan?plan(t):base(t);
 const toRoom=(P,d)=>[d[0],-d[1],d[2]];
 return{T,camH,f,h0,R,at,free,
 go(fn,T2){plan=fn;len=T2;this.T=T2},
 sensed(t){const a=at(t);dA=.9*dA+(rnd()-.5)*.0016;dP=.97*dP+(rnd()-.5)*.0014;return poseOf(a.h+yawDrift*(plan?1:t/len)+dA,a.p+dP,a.r+dP*.5)},
 gray(t,w,h){const a=at(t),P=poseOf(a.h,a.p,a.r),g=new Uint8ClampedArray(w*h),F=f*Math.max(w,h);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const u=(x+.5-w/2)/F,v=(h/2-y-.5)/F,d0=P.fwd[0]+u*P.right[0]+v*P.up[0],d1=P.fwd[1]+u*P.right[1]+v*P.up[1],d2=P.fwd[2]+u*P.right[2]+v*P.up[2],[,k,id]=cast(R,S,a.o,d0,-d1,d2);g[y*w+x]=shade(R,id,a.o[0]+k*d0,a.o[1]-k*d1,a.o[2]+k*d2,k/F)+(rnd()+rnd()-1)*5}return g},
 grid(t){const a=at(t),P=poseOf(a.h,a.p,a.r),gw=36,gh=48,W=960,H=1280,F=f*H,lb=new Uint8Array(gw*gh),dis=new Float32Array(gw*gh),bad=rnd()<.15,e=(rnd()+rnd()+rnd()-1.5)*.16+(bad?(rnd()<.5?-.35:.35):0),A=20+rnd()*20,B=rnd()*3,q=rnd()*6;
  for(let y=0;y<gh;y++)for(let x=0;x<gw;x++){const u=((x+.5)/gw*W-W/2)/F,v=(H/2-(y+.5)/gh*H)/F,d=[0,1,2].map(i=>P.fwd[i]+u*P.right[i]+v*P.up[i]);let[l,k]=cast(R,S,a.o,d[0],-d[1],d[2]);let inv=camH/k;if(l!==2)inv*=1-e;inv*=1+.03*Math.sin(x/5+q)+.02*(rnd()-.5);dis[y*gw+x]=A*inv+B;if(rnd()<.04)l=rnd()<.5?1:0;lb[y*gw+x]=l}return{gw,gh,lab:lb,dis}},
 boxes(t){const a=at(t),P=poseOf(a.h,a.p,a.r),W=960,H=1280,F=f*H,out=[];R.items.forEach((it,n)=>{const b=S.find(q=>q[7]===n&&!q[6]);let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9,k=0,tot=0,vis=0;for(let i=0;i<=8;i++)for(let j=0;j<=8;j++)for(const z of[0,it.h/3,it.h/1.5,it.h]){tot++;const X=[b[0]+(b[3]-b[0])*i/8-a.o[0],-(b[1]+(b[4]-b[1])*j/8-a.o[1]),z-a.o[2]],c=X[0]*P.fwd[0]+X[1]*P.fwd[1]+X[2]*P.fwd[2];if(c<8)continue;const u=W/2+F*(X[0]*P.right[0]+X[1]*P.right[1]+X[2]*P.right[2])/c,v=H/2-F*(X[0]*P.up[0]+X[1]*P.up[1]+X[2]*P.up[2])/c;if(u>0&&u<W&&v>0&&v<H)k++;x0=Math.min(x0,u);x1=Math.max(x1,u);y0=Math.min(y0,v);y1=Math.max(y1,v)}
  if(k<tot*.25||rnd()<.2)return;x0=Math.max(0,x0);y0=Math.max(0,y0);x1=Math.min(W,x1);y1=Math.min(H,y1);const j=()=>(rnd()-.5)*.05,w=(x1-x0)/W,h=(y1-y0)/H;out.push({label:lab[it.type],score:.45+rnd()*.45,box:{xmin:Math.max(0,x0/W+j()*w),xmax:Math.min(1,x1/W+j()*w),ymin:Math.max(0,y0/H+j()*h),ymax:Math.min(1,y1/H+j()*h)}})});return out}}}

// What a segmentation model would say, with its typical mistakes: soft, wandering edges, mixed-up kinds, specks.
const ADE={bed:7,nightstand:[44,10,15],dresser:[44,10],wardrobe:[35,10],shelf:[62,24,10],desk:[33,15],chair:[19,75,31],armchair:[30,23],couch:[23,30],coffee:[64,15],side:[15,64],dining:[15,33],stool:[110,19],bench:[69,31],tv:89,fridge:[50,10],stove:[71,118],sink:47,dishwasher:[129,10],counter:[70,45,10],cart:[73,15],washer:107,toilet:65,tub:37,radiator:146,plant:[17,125],lamp:36,bin:[138,41],box:41,other:[132,40,105,117]};
const pick=(v,r)=>Array.isArray(v)?(r()<.7?v[0]:v[1+Math.floor(r()*(v.length-1))]):v;
export function segOf(P,R,rnd){const S=scene(R),conf=R.items.map(it=>pick(ADE[it.type]??0,rnd)),clo=(R.clutter||[]).map(()=>rnd()<.75?92:rnd()<.5?131:115),MESSY=process.env.MESSY,CL=[92,92,92,131,115,41,41,112,81,67,119,108,39,57,88,96,101,105],OB=[92,131,115,41,112,81,67,39,96,105];
 if(MESSY){const r2=random(R.W*3+R.L);for(let i=0;i<clo.length;i++)clo[i]=CL[Math.floor(r2()*CL.length)]}
 return(t,gw,gh)=>{const a=P.at(t),Q=poseOf(a.h,a.p,a.r),W=960,H=1280,F=P.f*H,n=gw*gh,cls=new Uint8Array(n),fm=new Float32Array(n),cm=new Float32Array(n),dy0=(rnd()-.5)*.5,swap=R.items.map(()=>rnd()<.2),shadow=rnd()<.25?[Math.floor(rnd()*gw),Math.floor(rnd()*gw*.4)+3,1+Math.floor(rnd()*2)]:null;
  const ray=(x,y)=>{const u=(x/gw*W-W/2)/F,v=(H/2-y/gh*H)/F,d=[0,1,2].map(i=>Q.fwd[i]+u*Q.right[i]+v*Q.up[i]);const[l,k,id]=cast(R,S,a.o,d[0],-d[1],d[2]);return[l,id,a.o[2]+k*d[2]]};
  const lab=(l,id,z)=>{if(R.ade){const q=R.ade(l,id,z,rnd);if(q!==undefined)return q}if(l===2)return 3;if(l===3)return 5;if(l===4)return 8;if(l===5)return 14;if(l===1)return 0;const n=id-10;if(n>=1000){if(MESSY&&rnd()<.2)return OB[Math.floor(rnd()*OB.length)];return clo[n-1000]}const it=R.items[n];if(!it)return 0;if(it.type==='tv'&&z<it.h*.5)return 10;if(it.type==='sink'&&z<it.h-5)return 10;let c=conf[n];if(MESSY&&(it.type==='bed'||it.type==='couch'||it.type==='armchair')&&rnd()<.2)return rnd()<.5?131:39;if(swap[n]&&Array.isArray(ADE[it.type]))c=ADE[it.type][1];return c};
  for(let y=0;y<gh;y++)for(let x=0;x<gw;x++){const i=y*gw+x,jx=x+.5+(rnd()-.5)*.5,jy=y+.5+dy0+(rnd()-.5)*.5;const[l,id,z]=ray(jx,jy);let c=lab(l,id,z);
   let pf=0,pc=0;for(const o of[-.35,0,.35]){const[l2]=ray(x+.5,y+.5+o+dy0);pf+=l2===2;pc+=l2===3}pf/=3;pc/=3;
   if(shadow&&c===3&&x>=shadow[0]&&x<shadow[0]+shadow[1]){const[l3]=ray(x+.5,y+.5-shadow[2]);if(l3===1)c=0}
   if(rnd()<.02)c=[0,3,10,15,19,41,92,23][Math.floor(rnd()*8)];
   cls[i]=c;fm[i]=(pf-.5)*8+(rnd()-.5)*2;cm[i]=(pc-.5)*8+(rnd()-.5)*2;if(c===3||c===28)fm[i]=Math.max(fm[i],.3);else fm[i]=Math.min(fm[i],-.3);if(c===5)cm[i]=Math.max(cm[i],.3);else cm[i]=Math.min(cm[i],-.3)}
  return{gw,gh,cls,fm,cm}}}
export const messy={
 dorm:{W:138,L:170,H:96,doors:[{wall:2,pos:110,width:32}],windows:[{wall:0,pos:70,width:40}],items:[m('bed',37.5,45,3),m('desk',122,40,1),m('chair',100,40,1),m('dresser',100,160,2),m('other',125,110,1,{w:20,d:16,h:40})],clutter:[[15,118,45,145,6],[98,122,116,136,8]],s:{x:75,y:92}},
 studio:{W:220,L:190,H:100,cuts:[{x0:0,y0:0,x1:60,y1:50}],doors:[{wall:2,pos:180,width:34}],windows:[{wall:1,pos:90,width:60}],items:[m('couch',110,172,2),m('coffee',110,130,2),m('tv',110,58,0),m('bed',180,40,1,{x:178}),m('shelf',6,110,3),m('plant',205,175,0),m('dining',40,150,0)],clutter:[[150,118,185,140,6],[30,80,52,100,12]],s:{x:110,y:100}},
 angled:{W:180,L:160,H:96,cuts:[{x0:130,y0:0,x1:134,y1:2},{x0:134,y0:0,x1:138,y1:6},{x0:138,y0:0,x1:142,y1:10},{x0:142,y0:0,x1:146,y1:14},{x0:146,y0:0,x1:150,y1:18},{x0:150,y0:0,x1:154,y1:22},{x0:154,y0:0,x1:158,y1:26},{x0:158,y0:0,x1:162,y1:30},{x0:162,y0:0,x1:166,y1:34},{x0:166,y0:0,x1:170,y1:38},{x0:170,y0:0,x1:174,y1:42},{x0:174,y0:0,x1:178,y1:46},{x0:178,y0:0,x1:182,y1:50}],doors:[{wall:2,pos:40,width:32}],windows:[{wall:3,pos:80,width:40}],items:[m('bed',37.5,100,3),m('dresser',60,150,2),m('desk',110,12,0),m('chair',110,34,0)],clutter:[[120,110,145,128,6]],s:{x:110,y:85}},
 ushape:{W:200,L:170,H:96,cuts:[{x0:70,y0:0,x1:130,y1:55}],doors:[{wall:2,pos:100,width:34}],windows:[{wall:0,pos:30,width:36}],items:[m('couch',100,152,2),m('coffee',100,115,2),m('shelf',6,90,3),m('plant',190,160,0),m('dining',165,40,1)],clutter:[],s:{x:100,y:85}},
 tshape:{W:200,L:170,H:96,cuts:[{x0:0,y0:110,x1:50,y1:170},{x0:150,y0:110,x1:200,y1:170}],doors:[{wall:2,pos:100,width:32}],windows:[{wall:0,pos:100,width:48}],items:[m('bed',100,37.5,0),m('nightstand',62,10,0),m('dresser',175,60,1),m('desk',75,150,3)],clutter:[[110,120,135,140,6]],s:{x:100,y:90}},
 kitchen2:{W:150,L:132,H:96,doors:[{wall:3,pos:100,width:32}],windows:[{wall:0,pos:110,width:36}],items:[m('fridge',16.5,15.5,0),m('counter',60,12.5,0,{w:52}),m('sink',104,12.5,0),m('stove',137,50,1),m('dining',75,95,0),m('chair',75,118,0),m('bin',140,120,1)],clutter:[[18,104,40,120,10]],s:{x:70,y:70}}};
export const _int={scene,cast,poseOf};
// What a person does when the app asks for something. req: { kind: 'walk' | 'loop' | 'light' | 'tilt', az (heading to face) }.
// Starts where the last part ended. They stay in the room itself (R.main), walk at an easy pace and keep the floor in view.
export function obey(P,req,from){const R=P.R,M=R.main||R,a0=from||P.at(P.T),x0=a0.o[0],y0=a0.o[1],h0=a0.h,az=req.kind==='walk'?req.az:req.kind==='loop'?P.h0:h0,T=req.kind==='walk'?14:10;
 const turnTo=(a,b,u)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*u,ok=(x,y)=>x<M.W-12&&y<M.L-12&&P.free(x,y);
 let tx=x0,ty=y0;if(req.kind==='walk'){const dx=Math.sin(az),dy=-Math.cos(az),ext=Math.abs(dx)>Math.abs(dy)?M.W:M.L,keep=Math.max(55,Math.min(110,ext*.3));
  for(let d=4;d<600;d+=4){const x=x0+dx*d,y=y0+dy*d;if(x<keep&&dx<-.5||x>M.W-keep&&dx>.5||y<keep&&dy<-.5||y>M.L-keep&&dy>.5||x<14||y<14||x>M.W-14||y>M.L-14)break;if(ok(x,y)){tx=x;ty=y}}}
 else if(req.kind==='loop'){tx=R.s.x;ty=R.s.y}
 const walkT=Math.min(T*.4,Math.hypot(tx-x0,ty-y0)/28+1),sx=Math.cos(az),sy=Math.sin(az),span=req.kind==='walk'?Math.min(48,(Math.abs(sx)>Math.abs(sy)?M.W:M.L)*.2):0;
 const fn=t=>{const u=Math.min(1,t/walkT),s=t>walkT?(t-walkT)/(T-walkT):0,side=span*Math.sin(2*Math.PI*s);let x=x0+(tx-x0)*u+sx*side,y=y0+(ty-y0)*u+sy*side;if(side&&!ok(x,y)){x=tx;y=ty}
  const h=turnTo(h0,az,Math.min(1,t/1.5))+(s?(req.kind==='walk'?.95:.5)*Math.sin(2*Math.PI*s*1.0+0):0);return{o:[x,y,P.camH+.9*Math.sin(t*11)*(u<1||span?1:0)],h,p:-.34+.05*Math.sin(t*.9),r:.025*Math.sin(t)}};
 P.go(fn,T);return T}
