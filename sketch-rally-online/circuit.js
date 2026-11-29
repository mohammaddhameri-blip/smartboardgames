/* Sketch Rally Online: original Sketch Rally downhill solver, scoped to the Circuit races.
   Original two routes and body geometry, braking, steering, edge impacts and drift.
   Online ghost cars never enter the physical solver. */
const Circuit=(()=>{
 const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),lerp=(a,b,t)=>a+(b-a)*t;
 const ROUTE_W=1200,ROUTE_H=680;
 let downhillRoute=[],downhillGeometry=null,downhillRoadWidth=105,trackDistanceKm=1;
 let players=[],elapsed=0,simulation='idle';
 const downhillCollisionsEnabled=false,maxRaceSeconds=()=>trackDistanceKm*90+30;
function baseRoutePreset(kind){
 const presets={
  flat:[[.09,.52],[.91,.52]],
  hills:[[.08,.35],[.33,.35],[.35,.72],[.12,.73],[.12,.89],[.71,.88],[.70,.49],[.91,.49]],
  rough:[[.08,.20],[.45,.20],[.50,.44],[.25,.44],[.25,.67],[.74,.68],[.76,.32],[.91,.32]],
  gauntlet:[[.10,.17],[.86,.18],[.86,.38],[.15,.38],[.15,.57],[.82,.57],[.82,.80],[.09,.81]]
 };
 return (presets[kind]||presets.hills).map(q=>({x:q[0],y:q[1]}));
}
function buildDownhillGeometry(){
 const pts=downhillRoute.map(p=>({x:p.x*ROUTE_W,y:p.y*ROUTE_H}));
 const segments=[];let length=0;
 for(let i=1;i<pts.length;i++){
  const a=pts[i-1],b=pts[i],d=Math.hypot(b.x-a.x,b.y-a.y);
  if(d<.6)continue;
  segments.push({ax:a.x,ay:a.y,tx:(b.x-a.x)/d,ty:(b.y-a.y)/d,start:length,length:d});
  length+=d;
 }
 if(!segments.length){downhillRoute=routePreset('flat');return buildDownhillGeometry()}
 downhillGeometry={segments,length};
 return downhillGeometry;
}
function onRoute(s){
 const geo=downhillGeometry||buildDownhillGeometry(),segs=geo.segments;
 if(s<=0){const q=segs[0];return {x:q.ax+q.tx*s,y:q.ay+q.ty*s,a:Math.atan2(q.ty,q.tx),tx:q.tx,ty:q.ty}}
 if(s>=geo.length){const q=segs[segs.length-1],d=s-q.start;return {x:q.ax+q.tx*d,y:q.ay+q.ty*d,a:Math.atan2(q.ty,q.tx),tx:q.tx,ty:q.ty}}
 let lo=0,hi=segs.length-1;
 while(lo<hi){const mid=(lo+hi+1)>>1;if(segs[mid].start<=s)lo=mid;else hi=mid-1}
 const q=segs[lo],d=s-q.start;
 return {x:q.ax+q.tx*d,y:q.ay+q.ty*d,a:Math.atan2(q.ty,q.tx),tx:q.tx,ty:q.ty};
}
function wrapAngle(a){return Math.atan2(Math.sin(a),Math.cos(a))}
function bendAt(s){const a=onRoute(s-21),b=onRoute(s+21);return Math.abs(wrapAngle(b.a-a.a))/42}
function routePreset(kind){
 if(kind==='circuit'){
  // Rounded clockwise bowl from the upper sketch; a broad ring with a centre island.
  const route=[];
  for(let i=0;i<=112;i++){
   const t=-Math.PI/2+i/112*Math.PI*2;
   const cx=Math.cos(t),sy=Math.sin(t);
   route.push({x:.5+.36*Math.sign(cx)*Math.pow(Math.abs(cx),.58),
    y:.5+.32*Math.sign(sy)*Math.pow(Math.abs(sy),.66)});
  }
  return route;
 }
 if(kind==='winding'){
  // Sweeping bends and sharp switchbacks adapted from the lower sketch.
  const knots=[[.095,.76],[.12,.55],[.25,.33],[.38,.22],[.60,.23],
   [.78,.33],[.88,.44],[.83,.56],[.73,.62],[.75,.78],
   [.63,.84],[.51,.77],[.49,.63],[.36,.56],[.22,.70],[.145,.71]];
  const route=[];
  for(let i=0;i<knots.length-1;i++){
   const a=knots[Math.max(0,i-1)],b=knots[i],c=knots[i+1],d=knots[Math.min(knots.length-1,i+2)];
   for(let j=0;j<10;j++){
    const t=j/10,t2=t*t,t3=t2*t;
    const interp=k=>.5*((2*b[k])+(-a[k]+c[k])*t+
     (2*a[k]-5*b[k]+4*c[k]-d[k])*t2+(-a[k]+3*b[k]-3*c[k]+d[k])*t3);
    route.push({x:clamp(interp(0),.03,.97),y:clamp(interp(1),.07,.93)});
   }
  }
  route.push({x:knots[knots.length-1][0],y:knots[knots.length-1][1]});
  return route;
 }
 return baseRoutePreset(kind);
}
function submittedCarArt(p){
 if(p?.topCanvas)return p.topCanvas;
 if(p?.canvas&&['photo','drawn'].includes(p.source))return p.canvas;
 return null;
}
function racerGeometry(p){
 const image=submittedCarArt(p);
 if(!image)return {image:null,length:92,width:46,rotation:0};
 // Uniform scaling retains even unusually shaped drawings and their original transparency.
 const portrait=image.height>image.width*1.05;
 const longAxis=portrait?image.height:image.width,shortAxis=portrait?image.width:image.height;
 const scale=Math.min(110/Math.max(1,longAxis),64/Math.max(1,shortAxis));
 return {image,length:longAxis*scale,width:shortAxis*scale,rotation:portrait?Math.PI/2:0};
}
function paintTopCar(c,p,heading=0){
 const art=racerGeometry(p);
 if(!art.image)return;
 c.save();c.rotate(heading+art.rotation);
 const w=art.rotation?art.width:art.length,h=art.rotation?art.length:art.width;
 c.drawImage(art.image,-w/2,-h/2,w,h);
 c.restore();
}
const areaCache=new WeakMap();
function silhouetteDensity(img){
 if(!img)return .5;if(areaCache.has(img))return areaCache.get(img);
 let value=.55;
 try{
  const canvas=document.createElement('canvas');canvas.width=canvas.height=48;
  const c=canvas.getContext('2d',{willReadFrequently:true});c.drawImage(img,0,0,48,48);
  const rgba=c.getImageData(0,0,48,48).data;let area=0,spans=0;
  for(let y=0;y<48;y++){let min=48,max=-1;for(let x=0;x<48;x++)if(rgba[(y*48+x)*4+3]>45){min=Math.min(min,x);max=x;area++}if(max>=min)spans+=max-min+1}
  value=clamp((spans*.75+area*.25)/2304,.2,1);
 }catch{}
 areaCache.set(img,value);return value;
}
function baseVehicleData(p){
 const a=racerGeometry(p),density=silhouetteDensity(a.image);
 const mass=clamp(66+a.length*a.width*(.026+.020*density),105,355);
 const bulk=clamp((mass-135)/205,0,1);
 const rear=p.wheels?.[0]||{x:.22,y:.5,r:.1},front=p.wheels?.[1]||{x:.78,y:.5,r:.1};
 const wheelbase=clamp((front.x-rear.x)*a.length,18,116);
 const grip=clamp(1.02+.32*Math.min(front.r,rear.r)-.45*Math.abs(front.r-rear.r)-.30*Math.abs(front.y-rear.y)-.22*Math.abs((front.x+rear.x)/2-.5),.66,1.13);
 const steer=clamp(1.13-.0037*(wheelbase-60)-.28*bulk,.62,1.35);
 return {length:a.length,width:a.width,mass,bulk,grip,steer,top:115+46*bulk,
  brake:clamp(265*grip*(1-.34*bulk),128,285),
  lateral:clamp(825*grip*(1-.36*bulk),380,935),
  yaw:clamp(2.8*steer*(1-.16*bulk),1.55,3.35)};
}
function downhillSpeedMultiplier(){
 const km=Math.max(1,Number(trackDistanceKm)||1);
 const distanceBoost=.45*clamp(Math.log2(km)/Math.log2(20),0,1);
 const routeBoost=.13*clamp(Math.max(0,(downhillGeometry?.length||0)-3300)/4700,0,1);
 return 1+distanceBoost+routeBoost;
}
function vehicleData(p){
 const v=baseVehicleData(p);
 // Turbo Bowl's fast drive scale; heavy silhouettes retain the prior straight-line
 // advantage, but pay for it through inertia and longer braking distances.
 v.top=clamp(235+120*v.bulk,235,355)*downhillSpeedMultiplier();
 v.brake=clamp(v.brake*1.27,160,365);
 v.lateral=clamp(v.lateral*1.10,400,1030);
 return v;
}
function entrySpeed(pos,v,mode){
 const k=Math.max(.00025,bendAt(pos-7),bendAt(pos),bendAt(pos+9));
 return clamp(Math.min(v.top,Math.sqrt(v.lateral/k),v.yaw/k)*(mode==='aggressive'?1.13:1),22,v.top);
}
function targetSpeed(pos,speed,v,mode){
 const braking=v.brake*(mode==='aggressive'?.92:1),margin=mode==='aggressive'?5:18+v.bulk*14;
 // High-speed straights require extra braking lookahead.
 const range=clamp(speed*speed/(2*braking)+140,135,780);
 let target=v.top;
 for(let d=0;d<=range;d+=12){
  const corner=entrySpeed(pos+d,v,mode);
  target=Math.min(target,Math.sqrt(corner*corner+2*braking*Math.max(0,d-margin)));
 }
 return target;
}
// Passing requires enough lateral room; narrow cars can exploit smaller gaps.
function bestLane(p,entrants,s,v){
 let front=null,gap=Infinity,desired=s.s<145?s.startLane:0;
 // No traffic avoidance or forced slowdown in non-contact races.
 if(!downhillCollisionsEnabled)return {lane:desired,front:null,passing:false};
 for(const other of entrants){
  const t=other.state;if(other===p||t?.status!=='racing')continue;
  const d=t.s-s.s;
  if(d>0&&d<160&&d<gap&&Math.abs(t.lane-s.lane)<(v.width+(t.vehicle?.width||40))*.6+12){front=t;gap=d}
 }
 if(!front)return {lane:desired,front:null,passing:false};
 const aggressive=s.driveMode==='aggressive',padding=aggressive?2:10;
 const separation=(v.width+front.vehicle.width)/2+padding;
 const limit=downhillRoadWidth/2-v.width/2-(aggressive?1:5);
 const candidates=[front.lane-separation,front.lane+separation].filter(l=>Math.abs(l)<limit);
 if(candidates.length&&s.speed>front.speed-(aggressive?24:4)){
  candidates.sort((a,b)=>Math.abs(a-s.lane)-Math.abs(b-s.lane));
  return {lane:candidates[0],front,gap,passing:true};
 }
 return {lane:desired,front,gap,passing:false};
}
function downhillImpact(energy){return clamp(Math.max(0,energy-1800)/9200,0,32)}
let downhillSparks=[],driftPuffs=[];
function downhillSpark(x,y,force){
 if(downhillSparks.length>70)downhillSparks.splice(0,downhillSparks.length-40);
 const count=clamp(Math.ceil(force/4),1,6);
 for(let i=0;i<count;i++){
  const a=Math.random()*Math.PI*2,v=50+Math.random()*95;
  downhillSparks.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,life:.22+Math.random()*.2});
 }
}
function localVelocity(st){
 const path=onRoute(st.s),nx=-path.ty,ny=path.tx;
 return {x:path.tx*st.speed+nx*st.lateralV,y:path.ty*st.speed+ny*st.lateralV};
}
function restoreVelocity(st,vx,vy){
 const path=onRoute(st.s),nx=-path.ty,ny=path.tx;
 st.speed=clamp(vx*path.tx+vy*path.ty,0,st.vehicle.top*1.52);
 st.lateralV=clamp(vx*nx+vy*ny,-250,250);
 st.vx=vx;st.vy=vy;
}
function edgeImpact(st,dt){
 const v=st.vehicle,maxLane=Math.max(3,downhillRoadWidth*.5-v.width*.47-3);
 const excess=Math.abs(st.lane)-maxLane;
 if(excess<=0){st.offroad=Math.max(0,st.offroad-dt);return}
 const outward=Math.sign(st.lane),normalSpeed=Math.max(0,st.lateralV*outward);
 st.lane=outward*maxLane;
 if(normalSpeed>0){
  const energy=.5*v.mass*normalSpeed*normalSpeed/145;
  const crash=downhillImpact(energy);
  // Turbo Bowl-style wall rebound, with speed loss and a glancing spin.
  st.lateralV=-outward*normalSpeed*.39;
  st.speed=Math.max(5,st.speed-Math.min(75,normalSpeed*.37));
  st.yawRate=clamp(st.yawRate-outward*Math.min(.7,normalSpeed*.004),-3.4,3.4);
  if(crash>.18){st.crashes=(st.crashes||0)+1;st.hitFlash=.20;
   downhillSpark(st.x,st.y,crash)}
 }
 st.offroad+=dt;
}
function locateRacer(s){
 const pt=onRoute(s.s),nx=-pt.ty,ny=pt.tx;s.x=pt.x+nx*s.lane;s.y=pt.y+ny*s.lane;
}
function simulateDownhill(dt){
 // Run collision-safe substeps at 180 Hz or finer; prevents high-speed tunnelling.
 const steps=Math.max(1,Math.ceil(dt/(1/180))),h=dt/steps;
 const entrants=players,finish=downhillGeometry.length,travel=1/trackDistanceKm;
 const longTrackAcceleration=1+.18*(downhillSpeedMultiplier()-1);
 for(let step=0;step<steps;step++){
  elapsed+=h;
  for(const p of entrants){
   const s=p.state;if(!s||s.status!=='racing')continue;
   const v=s.vehicle,mode=s.driveMode,line=bestLane(p,entrants,s,v);
   s.driftCooldown=Math.max(0,(s.driftCooldown||0)-h);
   const sweep=wrapAngle(onRoute(s.s+42).a-onRoute(s.s-20).a);
   const curve=Math.abs(sweep)/62,entry=mode==='aggressive'?140:163;
   const room=downhillRoadWidth*.5-v.width*.5-6;
   if(!(s.driftLeft>0)&&s.driftCooldown===0&&s.speed>=entry
      &&curve>.0038&&Math.abs(sweep)>.23&&room>9&&Math.abs(s.lane)<room*.58){
      s.driftLeft=clamp(.56+Math.abs(sweep)*.27,.68,1.06);
      s.driftSide=Math.sign(sweep);s.driftLane=s.lane;
      s.driftCooldown=2.35;s.smokeClock=0;
   }
   const drifting=(s.driftLeft||0)>0;
   let goal=targetSpeed(s.s,s.speed,v,mode);
   // Keep speed and racing line through the committed slide.
   if(drifting)goal=Math.max(goal,Math.min(v.top,s.speed*.99));
   if(line.front&&!drifting){
    const gap=mode==='aggressive'?10+s.speed*.11:23+s.speed*.32;
    if(!line.passing||Math.abs(s.lane-line.front.lane)<(v.width+line.front.vehicle.width)*.46)
     goal=Math.min(goal,Math.max(20,line.front.speed+Math.max(-65,(line.gap-gap)*.9)));
   }
   const battleMass=clamp(8-v.bulk*4,4,8);
   const thrust=525/(1+battleMass*.13)*longTrackAcceleration; // extra turbo acceleration on long courses
   const losses=7+.00014*s.speed*s.speed*(v.width/45);
   if(s.speed>goal)s.speed=Math.max(goal,s.speed-v.brake*h);
   else s.speed=Math.min(goal,s.speed+Math.max(15,thrust-losses)*h);
   s.speed=clamp(s.speed,0,v.top*1.52);
   const road=onRoute(s.s),look=onRoute(s.s+clamp(s.speed*.37,22,105));
   const wanted=drifting?s.driftLane:Math.abs(s.lane)>downhillRoadWidth*.44?0:line.lane;
   const desired=wrapAngle(look.a+clamp((wanted-s.lane)*.029-s.lateralV*.011,-.48,.48)+(drifting?s.driftSide*.30:0));
   const yawTarget=clamp(wrapAngle(desired-s.angle)*3.6*v.steer,-v.yaw,v.yaw);
   s.yawRate+=(yawTarget-s.yawRate)*clamp(h/(.11+.11*v.bulk),0,1);
   s.angle=wrapAngle(s.angle+s.yawRate*h);
   const diff=wrapAngle(s.angle-road.a);
   // Drifting trades tyre grip for a sustained lateral slide, without a teleport or fake speed boost.
   s.lateralV+=(Math.sin(diff)*s.speed-s.lateralV)*clamp(h*v.grip*(drifting?1.05:4.3),0,1);
   s.lane+=s.lateralV*h*travel;
   s.s+=Math.max(0,s.speed*Math.cos(diff))*h*travel;
   edgeImpact(s,h);
   s.topSpeed=Math.max(s.topSpeed,s.speed);
   const motion=localVelocity(s);s.vx=motion.x;s.vy=motion.y;
   s.hitFlash=Math.max(0,(s.hitFlash||0)-h);
   if(s.s>=finish){s.s=finish;s.status='finished';s.finishTime=elapsed}
   else if(elapsed>maxRaceSeconds())s.status='timed out';
   locateRacer(s);
   if(drifting){s.smokeClock=(s.smokeClock||0)+h;
    if(s.smokeClock>.10){s.smokeClock=0;driftPuffs.push({x:s.x-Math.cos(s.angle)*v.length*.35,y:s.y-Math.sin(s.angle)*v.length*.35,life:.55});}
    s.driftLeft=Math.max(0,s.driftLeft-h);
   }
  }
  // Replay opponents are render-only; no contacts or traffic braking.
  for(const spark of downhillSparks){
   spark.x+=spark.vx*h;spark.y+=spark.vy*h;
   spark.vx*=Math.exp(-3*h);spark.vy*=Math.exp(-3*h);spark.life-=h;
  }
  downhillSparks=downhillSparks.filter(s=>s.life>0);
  for(const p of driftPuffs)p.life-=h;
  driftPuffs=driftPuffs.filter(p=>p.life>0).slice(-100);
 }
 if(entrants.every(p=>p.state?.status!=='racing')){
  simulation='complete';
 }
}

 function setRoute(kind,points,width=105){
  downhillRoute=kind==='custom'?points.map(p=>({x:clamp(Number(p.x),0,1),y:clamp(Number(p.y),0,1)})):routePreset(kind);
  downhillRoadWidth=clamp(Number(width)||105,45,180);
  buildDownhillGeometry();
  return downhillGeometry.length;
 }
 function init(p,driveMode='realistic'){
  players=[p];elapsed=0;simulation='running';downhillSparks=[];driftPuffs=[];
  const origin=onRoute(0),v=vehicleData(p);
  p.state={s:0,lane:0,startLane:0,lateralV:0,speed:24,angle:origin.a,yawRate:0,offroad:0,driveMode,vehicle:v,status:'racing',finishTime:0,topSpeed:0,vx:24,vy:0,x:origin.x,y:origin.y};
  locateRacer(p.state);return p.state;
 }
 function step(dt){simulateDownhill(dt);return {elapsed,complete:simulation==='complete'};}
 function draw(c,w,h,car,ghosts=[],paintLabel=()=>{}){
  const s=car.state,scale=clamp(Math.min(w/820,h/480),.5,1.3);
  const vw=w/scale,vh=h/scale,camX=clamp(s.x-vw/2,-230,ROUTE_W-vw+230),camY=clamp(s.y-vh/2,-240,ROUTE_H-vh+240);
  const px=x=>(x-camX)*scale,py=y=>(y-camY)*scale;
  c.save();c.fillStyle='#407451';c.fillRect(0,0,w,h);c.scale(scale,scale);c.translate(-camX,-camY);
  const road=()=>{c.beginPath();downhillRoute.forEach((p,i)=>i?c.lineTo(p.x*ROUTE_W,p.y*ROUTE_H):c.moveTo(p.x*ROUTE_W,p.y*ROUTE_H))};
  c.lineCap='round';c.lineJoin='round';
  for(const [color,width] of [['#9fbe88',downhillRoadWidth+20],['#183747',downhillRoadWidth+7],['#4e5a67',downhillRoadWidth]]){road();c.strokeStyle=color;c.lineWidth=width;c.stroke()}
  road();c.strokeStyle='#f3d788';c.lineWidth=2.7;c.setLineDash([15,21]);c.stroke();c.setLineDash([]);
  function gate(distance,label){
   const q=onRoute(distance);c.save();c.translate(q.x,q.y);c.rotate(q.a);
   for(let i=0;i<8;i++){c.fillStyle=i%2?'#34414a':'#fff';c.fillRect(-5,-downhillRoadWidth/2+i*downhillRoadWidth/8,10,downhillRoadWidth/8)}
   c.fillStyle='#fff';c.font='bold 15px system-ui';c.fillText(label,12,-downhillRoadWidth/2-7);c.restore();
  }
  const a=onRoute(0),b=onRoute(downhillGeometry.length),loop=Math.hypot(a.x-b.x,a.y-b.y)<5;
  gate(0,loop?'START / FINISH':'START');if(!loop)gate(downhillGeometry.length,'FINISH');
  for(const puff of driftPuffs){c.globalAlpha=clamp(puff.life/.55,0,.28);c.fillStyle='#e4f0ed';c.beginPath();c.arc(puff.x,puff.y,3+(1-puff.life/.55)*10,0,Math.PI*2);c.fill()}
  for(const spark of downhillSparks){c.globalAlpha=clamp(spark.life/.35,0,1);c.fillStyle='#ffe2a5';c.beginPath();c.arc(spark.x,spark.y,2.6,0,Math.PI*2);c.fill()}c.globalAlpha=1;
  c.save();c.translate(s.x,s.y);paintTopCar(c,car,s.angle);c.restore();
  for(const g of ghosts){c.save();c.globalAlpha=Math.hypot(g.pose[1]-s.x,g.pose[2]-s.y)<70?.42:.72;c.translate(g.pose[1],g.pose[2]);paintTopCar(c,g.player,g.pose[3]);c.restore()}
  c.restore();
  if(ghosts.length){
   const occupied=[];paintLabel(c,car.name,px(s.x),py(s.y)-42,'#c4f26b',occupied);
   for(const g of ghosts)paintLabel(c,g.name,px(g.pose[1]),py(g.pose[2])-42,g.color,occupied);
  }
 }
 function editor(c,w,h,points,width=105){
  c.clearRect(0,0,w,h);c.fillStyle='#407451';c.fillRect(0,0,w,h);
  if(!points.length)return;
  const path=()=>{c.beginPath();points.forEach((p,i)=>i?c.lineTo(p.x*w,p.y*h):c.moveTo(p.x*w,p.y*h))};
  c.save();c.lineCap='round';c.lineJoin='round';const rw=width*Math.min(w/ROUTE_W,h/ROUTE_H);
  for(const [color,thick] of [['#9fbe88',rw+10],['#183747',rw+4],['#4e5a67',rw]]){path();c.strokeStyle=color;c.lineWidth=thick;c.stroke()}
  path();c.strokeStyle='#f3d788';c.lineWidth=2;c.setLineDash([10,11]);c.stroke();c.setLineDash([]);
  const first=points[0],last=points.at(-1),closed=Math.hypot((first.x-last.x)*w,(first.y-last.y)*h)<5;for(const [p,label,color] of (closed?[[first,'START / FINISH','#8cf0b6']]:[[first,'START','#8cf0b6'],[last,'FINISH','#ffe2a5']])){c.fillStyle=color;c.beginPath();c.arc(p.x*w,p.y*h,6,0,Math.PI*2);c.fill();c.font='bold 12px system-ui';c.fillText(label,clamp(p.x*w+10,8,w-66),clamp(p.y*h-10,15,h-5))}c.restore();
 }
 return {preset:routePreset,setRoute,init,step,draw,editor,progress:s=>clamp(s.s/Math.max(1,downhillGeometry.length)*1000,0,1000),geometry:racerGeometry,length:()=>downhillGeometry?.length||0};
})();
if(typeof module!=='undefined')module.exports=Circuit;
