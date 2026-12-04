/* TOPS: fixed-step, geometry-dependent spinning-top simulation. */
(function(root,factory){const api=factory();if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.TopsPhysics=api;})(typeof globalThis!=='undefined'?globalThis:this,()=>{
'use strict';
const MAX=30, DT=1/120, TAU=Math.PI*2, SAMPLES=48;
const ARENAS={bowl:'Classic Bowl',dome:'Dome',obstacle:'Obstacle Arena',knockout:'Knockout Arena'};
const OBSTACLES=[{x:-.37,y:.02,r:.085},{x:.32,y:-.35,r:.10},{x:.25,y:.38,r:.085}];
// Powered floor tiles. Arrows are in world coordinates (positive y is down).
const ZOOM_CARDS=[
  {x:-.55,y:-.45,angle:.55,w:.22,h:.14},
  {x:.55,y:-.45,angle:2.10,w:.22,h:.14},
  {x:.55,y:.45,angle:-2.60,w:.22,h:.14},
  {x:-.55,y:.45,angle:-1.04,w:.22,h:.14}
];
const PALETTE=['#ff525d','#ff9643','#ffd84e','#a8ef4d','#39db8d','#27d9dd','#46a0ff','#8076ff','#cc71ff','#ff69b9','#e8eef6','#c59e72'];
const radius=n=>n<=4?.077:n<=10?.063:n<=18?.051:.041;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const sizeOf=p=>[.8,1,1.2].includes(p?.size)?p.size:1;
const DEFAULT_SHAPE=Object.freeze({profile:Object.freeze(Array(SAMPLES).fill(1)),area:1,moment:.5,balance:0});
const quant=v=>Math.round(v*1000)/1000;
function validShape(s){
  return s==null||(typeof s==='object'&&Array.isArray(s.profile)&&s.profile.length===SAMPLES
    &&s.profile.every(v=>Number.isFinite(v)&&v>=.12&&v<=1)&&Math.max(...s.profile)>=.97
    &&Number.isFinite(s.area)&&s.area>=.08&&s.area<=1
    &&Number.isFinite(s.moment)&&s.moment>=.08&&s.moment<=.95
    &&Number.isFinite(s.balance)&&s.balance>=0&&s.balance<=.85);
}
// Extract radial silhouette + mass distribution from alpha. Flood-fill the exterior
// so closed pencil outlines count as solid bodies, not just thin pen strokes.
function shapeFromPixels(data,w,h){
  if(!data||w<2||h<2||data.length!==w*h*4)return null;
  const n=w*h,mask=new Uint8Array(n),queue=new Int32Array(n);let head=0,tail=0,ink=0,far=0;
  const cx=w/2,cy=h/2;
  for(let i=0;i<n;i++)if(data[i*4+3]>50){mask[i]=1;ink++;far=Math.max(far,Math.hypot(i%w+.5-cx,Math.floor(i/w)+.5-cy));}
  if(ink<8||far<2)return null;
  const enqueue=i=>{if(mask[i]===0){mask[i]=2;queue[tail++]=i;}};
  for(let x=0;x<w;x++){enqueue(x);enqueue((h-1)*w+x);}
  for(let y=0;y<h;y++){enqueue(y*w);enqueue(y*w+w-1);}
  while(head<tail){const i=queue[head++],x=i%w,y=Math.floor(i/w);if(x>0)enqueue(i-1);if(x<w-1)enqueue(i+1);if(y>0)enqueue(i-w);if(y<h-1)enqueue(i+w);}
  const raw=Array(SAMPLES).fill(0);let area=0,sx=0,sy=0,moment=0;
  for(let i=0;i<n;i++)if(mask[i]!==2){
    const x=(i%w+.5-cx)/far,y=(Math.floor(i/w)+.5-cy)/far,r=Math.hypot(x,y);
    area++;sx+=x;sy+=y;moment+=r*r;
    const k=Math.round((Math.atan2(y,x)+TAU)*SAMPLES/TAU)%SAMPLES;raw[k]=Math.max(raw[k],r);
  }
  // Interpolate missing angular samples in thin/open drawings; smooth pixel noise.
  for(let i=0;i<SAMPLES;i++)if(!raw[i]){
    let a=1,b=1;while(a<SAMPLES&&!raw[(i-a+SAMPLES)%SAMPLES])a++;while(b<SAMPLES&&!raw[(i+b)%SAMPLES])b++;
    raw[i]=(raw[(i-a+SAMPLES)%SAMPLES]*b+raw[(i+b)%SAMPLES]*a)/(a+b);
  }
  const smooth=raw.map((v,i)=>.64*v+.18*(raw[(i+SAMPLES-1)%SAMPLES]+raw[(i+1)%SAMPLES]));
  const max=Math.max(...smooth,.01);
  return {profile:smooth.map(v=>quant(clamp(v/max,.12,1))),
    area:quant(clamp(area/(Math.PI*far*far),.08,1)),
    moment:quant(clamp(moment/area,.08,.95)),balance:quant(clamp(Math.hypot(sx,sy)/area,0,.85))};
}
function shapeStats(shape,size,r){
  const s=shape&&validShape(shape)?shape:DEFAULT_SHAPE;
  const mean=s.profile.reduce((a,b)=>a+b,0)/SAMPLES;
  const variation=s.profile.reduce((a,b,i)=>a+Math.abs(b-s.profile[(i+1)%SAMPLES]),0)/SAMPLES;
  const edge=clamp((1-mean)*2.8+variation*3-.10,0,1);
  // Same material density; area and diameter determine mass and rotational inertia.
  const mass=Math.max(.18,s.area*size*size);
  const inertia=Math.max(.00003,mass*r*r*s.moment);
  return {profile:s.profile,mass,inertia,edge,balance:s.balance,omega0:clamp(2.4/Math.sqrt(inertia),22,125)};
}
function radialAt(p,angle){
  const u=((angle-p.rotation)/TAU%1+1)%1*SAMPLES,i=Math.floor(u),f=u-i;
  return p.r*(p.profile[i%SAMPLES]*(1-f)+p.profile[(i+1)%SAMPLES]*f);
}
function validSpawn(x,y,players,arena,ignore,size=1){
  if(!Number.isFinite(x)||!Number.isFinite(y))return 'Choose a point inside the arena.';
  const base=radius(Math.min(MAX,players.length+(ignore?0:1))),r=base*sizeOf({size});
  if(Math.hypot(x,y)>1-r-.025)return 'Choose a point farther from the edge.';
  if(players.some(p=>p.id!==ignore&&Math.hypot(p.x-x,p.y-y)<r+base*sizeOf(p)+.012))return 'Choose an empty spawn point.';
  if(arena==='obstacle'&&OBSTACLES.some(o=>Math.hypot(x-o.x,y-o.y)<r+o.r+.012))return 'Choose a point away from obstacles.';
  return '';
}
const DRAWING_MAX=5500;
function validDrawing(s){return s==null||s===""||(typeof s==="string"&&s.length<=DRAWING_MAX&&/^data:image\/(png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(s));}
function validatePlayer(p,players,arena,ignore){
  if(!p||typeof p.name!=='string'||!p.name.trim()||p.name.trim().length>32)return 'Enter a name (1–32 characters).';
  if(!PALETTE.includes(p.color))return 'Choose a colour.';
  if(!validDrawing(p.drawing)||!validShape(p.shape))return 'Invalid drawing. Please save it again.';
  if(p.size!=null&&![.8,1,1.2].includes(p.size))return 'Choose a top size.';
  if(!Number.isFinite(p.angle))return 'Choose a direction.';
  return validSpawn(p.x,p.y,players,arena,ignore,p.size);
}
const energy=p=>.5*p.inertia*(p.spin*p.omega0)**2;
function spend(p,e){const before=energy(p);if(before>0)p.spin*=Math.sqrt(Math.max(0,1-e/before));}
function cardContains(c,x,y){
  const dx=x-c.x,dy=y-c.y,co=Math.cos(c.angle),si=Math.sin(c.angle);
  return Math.abs(dx*co+dy*si)<=c.w/2&&Math.abs(-dx*si+dy*co)<=c.h/2;
}
class Battle {
  constructor(players,arena='bowl'){
    this.arena=ARENAS[arena]?arena:'bowl';this.r=radius(players.length);
    this.time=0;this.done=false;this.results=[];this.impacts=[];this.contact=new Map();
    this.tops=players.map(p=>{
      const size=sizeOf(p),r=this.r*size,stats=shapeStats(p.drawing?p.shape:null,size,r);
      const launch=clamp(.96/Math.sqrt(stats.mass),.65,1.35);
      return {...p,...stats,size,r,vx:Math.cos(p.angle)*launch,vy:Math.sin(p.angle)*launch,
        spin:1,rotation:0,alive:true,reason:'',outAt:null,trail:[],wobble:stats.balance*.75,boost:0,cardInside:-1,lastBoosts:ZOOM_CARDS.map(()=>-10),flash:0};
    });
  }
  get remaining(){return this.tops.reduce((n,p)=>n+(p.alive?1:0),0)}
  out(p,reason){if(!p.alive)return;p.alive=false;p.reason=reason;p.outAt=this.time;p.vx=p.vy=0;p.spin=0;}
  effect(x,y,strength,kind='hit',angle=0){
    this.impacts.push({x,y,life:kind==='boost'?.48:.36,maxLife:kind==='boost'?.48:.36,strength,kind,angle});
    if(this.impacts.length>150)this.impacts.shift();
  }
  fresh(k){if((this.contact.get(k)??-10)>this.time-.14)return false;this.contact.set(k,this.time);return true;}
  wallHit(p,v,k){
    if(!this.fresh(k))return;
    p.spin*=Math.sqrt(Math.max(0,1-clamp(.018+v*.045+p.edge*.045,0,.3)));
    p.wobble=clamp(p.wobble+v*.20,0,1);p.flash=.18;
    if(v>.22)this.effect(p.x,p.y,v);
  }
  zoom(p){
    const idx=ZOOM_CARDS.findIndex(c=>cardContains(c,p.x,p.y));
    if(idx!==-1&&p.cardInside!==idx&&this.time-p.lastBoosts[idx]>.7){
      const c=ZOOM_CARDS[idx],speed=clamp(Math.hypot(p.vx,p.vy)*1.42+.36,1.3,3.6);
      p.vx=Math.cos(c.angle)*speed;p.vy=Math.sin(c.angle)*speed;
      p.spin=Math.min(1.42,p.spin*1.22+.10);p.boost=.65;p.lastBoosts[idx]=this.time;
      this.effect(c.x,c.y,1.4,'boost',c.angle);
    }
    p.cardInside=idx;
  }
  collide(a,b,dt){
    const dx=b.x-a.x,dy=b.y-a.y,d2=dx*dx+dy*dy;
    if(d2>=(a.r+b.r)**2)return;
    const d=Math.sqrt(d2),theta=d>1e-9?Math.atan2(dy,dx):a.angle,nx=Math.cos(theta),ny=Math.sin(theta);
    const ra=radialAt(a,theta),rb=radialAt(b,theta+Math.PI),overlap=ra+rb-d;
    if(overlap<=0)return;
    const ia=1/a.mass,ib=1/b.mass,inv=ia+ib;
    const sep=(overlap+.00006)/inv;
    a.x-=nx*sep*ia;a.y-=ny*sep*ia;b.x+=nx*sep*ib;b.y+=ny*sep*ib;
    const v=(b.vx-a.vx)*nx+(b.vy-a.vy)*ny;
    const impulse=j=>{a.vx-=nx*j*ia;a.vy-=ny*j*ia;b.vx+=nx*j*ib;b.vy+=ny*j*ib;};
    // Low restitution gives rounded tops a grazing/contact advantage; sharp tips
    // transfer more of the impact back into translation.
    const restitution=.13+.59*Math.max(a.edge,b.edge);
    if(v<0)impulse(-(1+restitution)*v/inv);
    const key=a.id+':'+b.id;
    if((v<-.025||Math.max(a.edge,b.edge)>.2)&&this.fresh(key)){
      // Sharp edges can convert rotational energy into a balanced separation impulse.
      // Every joule of added relative translation is deducted from the donor's spin.
      const ea=energy(a)*Math.max(0,a.edge-.10)*.17*(ra/a.r)**2;
      const eb=energy(b)*Math.max(0,b.edge-.10)*.17*(rb/b.r)**2;
      const budget=ea+eb,after=Math.max(0,(b.vx-a.vx)*nx+(b.vy-a.vy)*ny);
      let kick=0;
      if(budget>1e-9){
        const extra=Math.min(1.65,Math.sqrt(after*after+2*inv*budget)-after);
        kick=extra/inv;const work=kick*after+.5*kick*kick*inv;
        impulse(kick);spend(a,work*ea/budget);spend(b,work*eb/budget);
      }
      const severity=clamp(Math.max(0,-v)+kick*inv,0,4);
      // Impact wear from the opposing edge and small recoil wear on the striker.
      const wear=(p,q)=>clamp(.009+severity*.021+q.edge*.085*q.spin+p.edge*.026,0,.30);
      a.spin*=Math.sqrt(1-wear(a,b));b.spin*=Math.sqrt(1-wear(b,a));
      a.wobble=clamp(a.wobble+severity*.17+b.edge*.16,0,1);
      b.wobble=clamp(b.wobble+severity*.17+a.edge*.16,0,1);
      a.flash=b.flash=.19;
      if(severity>.16)this.effect(a.x+nx*ra,a.y+ny*ra,severity,'hit',theta);
    }
    // Friction/abrasion continues during close contact. Smooth shapes maintain
    // contact more easily and trade sustained spin wear for weaker knockback.
    const abrasion=dt*(.10+.16*Math.min(a.spin,b.spin));
    a.spin=Math.max(0,a.spin-abrasion*(1-.45*b.edge));
    b.spin=Math.max(0,b.spin-abrasion*(1-.45*a.edge));
  }
  step(dt=DT){
    if(this.done)return;this.time+=dt;
    for(const e of this.impacts)e.life-=dt;this.impacts=this.impacts.filter(e=>e.life>0);
    for(const p of this.tops){
      if(!p.alive)continue;
      p.flash=Math.max(0,p.flash-dt);p.boost=Math.max(0,p.boost-dt);
      const d=Math.hypot(p.x,p.y)||.0001;
      const force=this.arena==='dome'?.54*d:this.arena==='knockout'?-1.38*d:-1.13*d;
      p.vx+=force*p.x/d*dt;p.vy+=force*p.y/d*dt;
      const stability=clamp(p.spin,0,1),baseWob=p.balance*(.55+.65*(1-stability));
      p.wobble=Math.max(baseWob,p.wobble-dt*.60);
      const tilt=clamp(p.wobble+(1-stability)**4*.55,0,1);
      const drag=Math.exp(-(.12+.46*(1-stability)+.32*p.balance+.14*tilt)*dt);
      p.vx*=drag;p.vy*=drag;
      // Off-centre mass causes precession and nonstraight motion; a balanced top
      // starts to wobble only after impacts or as its angular momentum runs out.
      const precession=p.rotation*.24+this.time*2+p.angle, wob=tilt*(.48+.42*p.balance);
      p.vx+=Math.cos(precession)*wob*dt;p.vy+=Math.sin(precession)*wob*dt;
      const speed=Math.hypot(p.vx,p.vy);
      if(speed>3.6){p.vx*=3.6/speed;p.vy*=3.6/speed;}
      p.x+=p.vx*dt;p.y+=p.vy*dt;p.rotation=(p.rotation+p.spin*p.omega0*dt)% (TAU*100);
      p.spin-=dt*(.013+.008*p.edge+.028*p.balance+.004*speed+.007*tilt)/Math.sqrt(clamp(p.mass,.45,1.65));
      if(p.spin<=.015){this.out(p,'Stopped');continue;}
      this.zoom(p);
      const rr=Math.hypot(p.x,p.y)||.0001,theta=Math.atan2(p.y,p.x),bound=radialAt(p,theta);
      if(this.arena==='knockout'&&rr>1-p.r*.25){this.out(p,'Knocked out');continue;}
      if(rr>1-bound&&this.arena!=='knockout'){
        const nx=p.x/rr,ny=p.y/rr,v=p.vx*nx+p.vy*ny;
        p.x=nx*(1-bound);p.y=ny*(1-bound);
        if(v>0){p.vx-=(1.68+.12*p.edge)*v*nx;p.vy-=(1.68+.12*p.edge)*v*ny;this.wallHit(p,v,p.id+':wall');}
      }
      if(this.arena==='obstacle')for(let j=0;j<OBSTACLES.length;j++){
        const o=OBSTACLES[j],dx=p.x-o.x,dy=p.y-o.y,dd=Math.hypot(dx,dy),a=Math.atan2(dy,dx),reach=radialAt(p,a+Math.PI)+o.r;
        if(dd<reach){const nx=dd>1e-8?dx/dd:1,ny=dd>1e-8?dy/dd:0;
          p.x=o.x+nx*reach;p.y=o.y+ny*reach;
          const v=p.vx*nx+p.vy*ny;
          if(v<0){p.vx-=1.68*v*nx;p.vy-=1.68*v*ny;this.wallHit(p,-v,p.id+':obs'+j);}
        }
      }
      if(Math.floor(this.time*30)!==Math.floor((this.time-dt)*30)){p.trail.push({x:p.x,y:p.y,boost:p.boost});if(p.trail.length>13)p.trail.shift();}
    }
    for(let i=0;i<this.tops.length;i++)for(let j=i+1;j<this.tops.length;j++){
      const a=this.tops[i],b=this.tops[j];if(a.alive&&b.alive)this.collide(a,b,dt);
    }
    for(const p of this.tops)if(p.alive&&p.spin<=.015)this.out(p,'Stopped');
    if(this.remaining<=1||this.time>=80)this.finish();
  }
  finish(){
    if(this.done)return;this.done=true;
    const alive=this.tops.filter(p=>p.alive);
    if(alive.length===1){alive[0].reason='Winner';alive[0].outAt=this.time+DT;}
    else if(alive.length>1){const best=Math.max(...alive.map(p=>p.spin));for(const p of alive){p.reason=Math.abs(p.spin-best)<1e-6?'Winner':'Time limit';p.outAt=this.time+p.spin*.1;}}
    this.results=[...this.tops].sort((a,b)=>b.outAt-a.outAt).map((p,i,arr)=>{
      const rank=i&&Math.abs(p.outAt-arr[i-1].outAt)<1e-7?arr[i-1]._rank:i+1;p._rank=rank;
      return {id:p.id,name:p.name,color:p.color,rank,time:p.reason==='Winner'?this.time:Math.min(this.time,p.outAt),reason:p.reason};
    });
  }
}
return {MAX,DT,DRAWING_MAX,validDrawing,validShape,shapeFromPixels,shapeStats,DEFAULT_SHAPE,ARENAS,OBSTACLES,ZOOM_CARDS,PALETTE,radius,sizeOf,validSpawn,validatePlayer,Battle,clamp,radialAt,cardContains};
});
