/* TOPS: fixed-step, equal-mass spinning-top simulation. */
(function(root,factory){const api=factory();if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.TopsPhysics=api;})(typeof globalThis!=='undefined'?globalThis:this,()=>{
'use strict';
const MAX=30, DT=1/120;
const ARENAS={bowl:'Classic Bowl',dome:'Dome',obstacle:'Obstacle Arena',knockout:'Knockout Arena'};
const OBSTACLES=[{x:-.37,y:.02,r:.085},{x:.32,y:-.35,r:.10},{x:.25,y:.38,r:.085}];
const PALETTE=['#ff525d','#ff9643','#ffd84e','#a8ef4d','#39db8d','#27d9dd','#46a0ff','#8076ff','#cc71ff','#ff69b9','#e8eef6','#c59e72'];
const radius=n=>n<=4?.077:n<=10?.063:n<=18?.051:.041;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function validSpawn(x,y,players,arena,ignore){
  if(!Number.isFinite(x)||!Number.isFinite(y))return 'Choose a point inside the arena.';
  const r=radius(Math.min(MAX,players.length+(ignore?0:1)));
  if(Math.hypot(x,y)>1-r-.025)return 'Choose a point farther from the edge.';
  if(players.some(p=>p.id!==ignore&&Math.hypot(p.x-x,p.y-y)<2*r+.012))return 'Choose an empty spawn point.';
  if(arena==='obstacle'&&OBSTACLES.some(o=>Math.hypot(x-o.x,y-o.y)<r+o.r+.012))return 'Choose a point away from obstacles.';
  return '';
}
const DRAWING_MAX=5500;
function validDrawing(s){return s==null||s===""||(typeof s==="string"&&s.length<=DRAWING_MAX&&/^data:image\/(png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(s));}
function validatePlayer(p,players,arena,ignore){
  if(!p||typeof p.name!=='string'||!p.name.trim()||p.name.trim().length>32)return 'Enter a name (1–32 characters).';
  if(!PALETTE.includes(p.color))return 'Choose a colour.';
  if(!validDrawing(p.drawing))return 'Invalid drawing. Please save it again.';
  if(!Number.isFinite(p.angle))return 'Choose a direction.';
  return validSpawn(p.x,p.y,players,arena,ignore);
}
class Battle {
  constructor(players,arena='bowl'){
    this.arena=ARENAS[arena]?arena:'bowl';this.r=radius(players.length);
    this.time=0;this.done=false;this.results=[];this.impacts=[];this.contact=new Map();
    this.tops=players.map(p=>({...p,vx:Math.cos(p.angle)*.84,vy:Math.sin(p.angle)*.84,
      spin:1,rotation:0,alive:true,reason:'',outAt:null,trail:[],wobble:0}));
  }
  get remaining(){return this.tops.reduce((n,p)=>n+(p.alive?1:0),0)}
  out(p,reason){if(!p.alive)return;p.alive=false;p.reason=reason;p.outAt=this.time;p.vx=p.vy=0;p.spin=0;}
  hit(p,q,impact,k){
    if((this.contact.get(k)??-1)>this.time-.13)return;
    this.contact.set(k,this.time);
    const loss=.006+Math.min(.08,impact*.031);
    p.spin=Math.max(0,p.spin-loss);p.wobble=Math.min(1,p.wobble+impact*.55);
    if(q){q.spin=Math.max(0,q.spin-loss);q.wobble=Math.min(1,q.wobble+impact*.55);}
    if(impact>.19)this.impacts.push({x:q?(p.x+q.x)/2:p.x,y:q?(p.y+q.y)/2:p.y,life:.25,strength:impact});
  }
  step(dt=DT){
    if(this.done)return;this.time+=dt;const r=this.r;
    for(const e of this.impacts)e.life-=dt;this.impacts=this.impacts.filter(e=>e.life>0);
    for(const p of this.tops){
      if(!p.alive)continue;
      const d=Math.hypot(p.x,p.y)||.0001;
      // Gravity down the concave bowl, or down the outward slope of the dome.
      const force=this.arena==='dome'?.36*d:this.arena==='knockout'?-1.12*d:-.75*d;
      p.vx+=force*p.x/d*dt;p.vy+=force*p.y/d*dt;
      const drag=Math.exp(-(.15+.4*(1-p.spin))*dt);
      p.vx*=drag;p.vy*=drag;
      if(p.spin<.23){const wob=(.23-p.spin)*1.5;p.vx+=Math.cos(p.rotation*.31)*wob*dt;p.vy+=Math.sin(p.rotation*.31)*wob*dt;}
      p.x+=p.vx*dt;p.y+=p.vy*dt;p.rotation+=(3+p.spin*34)*dt;
      p.spin-=dt*(.015+.003*Math.hypot(p.vx,p.vy)+.003*p.wobble);
      p.wobble=Math.max(0,p.wobble-dt*.48);
      const rr=Math.hypot(p.x,p.y)||.0001;
      if(this.arena==='knockout'&&rr>1-r*.25){this.out(p,'Knocked out');continue;}
      if(rr>1-r&&this.arena!=='knockout'){
        const nx=p.x/rr,ny=p.y/rr,v=p.vx*nx+p.vy*ny;
        p.x=nx*(1-r);p.y=ny*(1-r);
        if(v>0){p.vx-=1.74*v*nx;p.vy-=1.74*v*ny;this.hit(p,null,v,p.id+':wall');}
      }
      if(this.arena==='obstacle')for(let j=0;j<OBSTACLES.length;j++){
        const o=OBSTACLES[j],dx=p.x-o.x,dy=p.y-o.y,dd=Math.hypot(dx,dy);
        if(dd<r+o.r){let nx=dd>1e-8?dx/dd:1,ny=dd>1e-8?dy/dd:0;
          p.x=o.x+nx*(r+o.r);p.y=o.y+ny*(r+o.r);
          const v=p.vx*nx+p.vy*ny;
          if(v<0){p.vx-=1.78*v*nx;p.vy-=1.78*v*ny;this.hit(p,null,-v,p.id+':obs'+j);}
        }
      }
      if(p.spin<=.015)this.out(p,'Stopped');
      if(p.alive&&Math.floor(this.time*24)!==Math.floor((this.time-dt)*24)){p.trail.push({x:p.x,y:p.y});if(p.trail.length>10)p.trail.shift();}
    }
    // Identical masses. Resolve overlap and apply a normal impulse, conserving momentum
    // apart from restitution (energy transferred to wobble/heat). No player-specific boosts.
    for(let i=0;i<this.tops.length;i++)for(let j=i+1;j<this.tops.length;j++){
      const a=this.tops[i],b=this.tops[j];if(!a.alive||!b.alive)continue;
      const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);if(d>=2*r)continue;
      const nx=d>1e-9?dx/d:Math.cos(a.angle),ny=d>1e-9?dy/d:Math.sin(a.angle);
      const sep=(2*r-d)*.5+.0001;a.x-=nx*sep;a.y-=ny*sep;b.x+=nx*sep;b.y+=ny*sep;
      const v=(b.vx-a.vx)*nx+(b.vy-a.vy)*ny;
      if(v<0){const impulse=-(1+.86)*v/2;a.vx-=impulse*nx;a.vy-=impulse*ny;b.vx+=impulse*nx;b.vy+=impulse*ny;this.hit(a,b,-v,a.id+':'+b.id);}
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
return {MAX,DT,DRAWING_MAX,validDrawing,ARENAS,OBSTACLES,PALETTE,radius,validSpawn,validatePlayer,Battle,clamp};
});
