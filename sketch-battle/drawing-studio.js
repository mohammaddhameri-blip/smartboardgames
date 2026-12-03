/* Sketch Battle drawing studio. All art/equipment is retained as editable data. */
(function(root){
"use strict";
const W=800,H=500,TAU=Math.PI*2;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),copy=v=>JSON.parse(JSON.stringify(v));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),num=(v,d=0)=>Number.isFinite(+v)?+v:d;
const TYPES=["square","circle","polygon","outline"];
const palette=["#1a2e44","#ed665e","#3a86db","#45a36c","#f0b04b","#9b6fc3"];
function rot(p,a){const c=Math.cos(a),s=Math.sin(a);return{x:p.x*c-p.y*s,y:p.x*s+p.y*c}}
function local(p,o,a){return rot({x:p.x-o.x,y:p.y-o.y},-a)}
function world(p,o,a){const q=rot(p,a);return{x:o.x+q.x,y:o.y+q.y}}
function cleanArt(art){
 if(!Array.isArray(art))return null;
 return art.slice(0,180).flatMap(o=>{
  if(!o||typeof o!=="object")return [];
  const color=/^#[0-9a-f]{6}$/i.test(o.color)?o.color:palette[0];
  if(o.kind==="pen"||o.kind==="erase"){
   if(!Array.isArray(o.points))return [];
   const points=o.points.slice(0,600).filter(p=>p&&Number.isFinite(+p.x)&&Number.isFinite(+p.y)).map(p=>({x:clamp(+p.x,0,W),y:clamp(+p.y,0,H)}));
   return points.length?[{kind:o.kind,color,width:clamp(num(o.width,8),3,30),points}]:[];
  }
  if(o.kind!=="shape"||!TYPES.includes(o.type))return [];
  const item={kind:"shape",type:o.type,color,x:clamp(num(o.x,400),0,W),y:clamp(num(o.y,250),0,H),w:clamp(num(o.w,80),8,W),h:clamp(num(o.h,80),8,H),angle:num(o.angle)%TAU,sides:clamp(Math.round(num(o.sides,5)),3,8)};
  if(o.type==="outline"){
   if(!Array.isArray(o.points)||o.points.length<3)return [];
   item.points=o.points.slice(0,140).filter(p=>p&&Number.isFinite(+p.x)&&Number.isFinite(+p.y)).map(p=>({x:clamp(+p.x,-1,1),y:clamp(+p.y,-1,1)}));
   if(item.points.length<3)return [];
  }
  return [item];
 });
}
function fromOutline(poly,color){
 if(!poly||poly.length<3)return [];
 const minX=Math.min(...poly.map(p=>p.x)),maxX=Math.max(...poly.map(p=>p.x));
 const minY=Math.min(...poly.map(p=>p.y)),maxY=Math.max(...poly.map(p=>p.y));
 const w=Math.max(8,maxX-minX),h=Math.max(8,maxY-minY),x=(minX+maxX)/2,y=(minY+maxY)/2;
 return [{kind:"shape",type:"outline",color,x,y,w,h,angle:0,sides:5,points:poly.map(p=>({x:(p.x-x)/w,y:(p.y-y)/h}))}];
}
function pathShape(c,s){
 c.beginPath();
 if(s.type==="circle"){c.ellipse(0,0,s.w/2,s.h/2,0,0,TAU);return}
 if(s.type==="square"){c.rect(-s.w/2,-s.h/2,s.w,s.h);return}
 const pts=s.type==="outline"?s.points.map(p=>({x:p.x*s.w,y:p.y*s.h})):Array.from({length:s.sides},(_,i)=>({x:Math.cos(-Math.PI/2+i*TAU/s.sides)*s.w/2,y:Math.sin(-Math.PI/2+i*TAU/s.sides)*s.h/2}));
 pts.forEach((p,i)=>i?c.lineTo(p.x,p.y):c.moveTo(p.x,p.y));c.closePath();
}
function paintLayers(c,art){
 for(const o of art||[]){
  c.save();c.fillStyle=o.color;
  if(o.kind==="shape"){c.translate(o.x,o.y);c.rotate(o.angle);pathShape(c,o);c.fill()}
  else{
   c.globalCompositeOperation=o.kind==="erase"?"destination-out":"source-over";c.strokeStyle=o.kind==="erase"?"#000":o.color;
   c.lineWidth=o.width;c.lineCap="round";c.lineJoin="round";c.beginPath();
   c.moveTo(o.points[0].x,o.points[0].y);if(o.points.length===1)c.lineTo(o.points[0].x+.01,o.points[0].y+.01);else o.points.slice(1).forEach(p=>c.lineTo(p.x,p.y));c.stroke();
  }
  c.restore();
 }
}
const cache=new WeakMap();
function raster(art){
 const c=document.createElement("canvas");c.width=W;c.height=H;paintLayers(c.getContext("2d"),art);return c;
}
function paintBot(c,bot){
 let entry=cache.get(bot);
 if(!entry||entry.art!==bot.art){entry={art:bot.art,canvas:raster(bot.art)};cache.set(bot,entry)}
 c.drawImage(entry.canvas,0,0);
}
function hull(pts){
 if(pts.length<3)return [];
 pts.sort((a,b)=>a.x-b.x||a.y-b.y);
 const cross=(o,a,b)=>(a.x-o.x)*(b.y-o.y)-(a.y-o.y)*(b.x-o.x),half=arr=>{const h=[];for(const p of arr){while(h.length>=2&&cross(h[h.length-2],h[h.length-1],p)<=0)h.pop();h.push(p)}return h};
 return half(pts).slice(0,-1).concat(half(pts.slice().reverse()).slice(0,-1));
}
// A filled chassis mask includes enclosed pen outlines, but excludes empty external space.
function geometry(art){
 const step=4,w=W/step,h=H/step,c=document.createElement("canvas");c.width=w;c.height=h;
 const g=c.getContext("2d",{willReadFrequently:true});g.scale(1/step,1/step);paintLayers(g,art);
 const pixels=g.getImageData(0,0,w,h).data,solid=new Uint8Array(w*h),outside=new Uint8Array(w*h),q=[];
 for(let i=0;i<solid.length;i++)solid[i]=pixels[i*4+3]>40?1:0;
 const add=i=>{if(i>=0&&i<solid.length&&!solid[i]&&!outside[i]){outside[i]=1;q.push(i)}};
 for(let x=0;x<w;x++){add(x);add((h-1)*w+x)}
 for(let y=0;y<h;y++){add(y*w);add(y*w+w-1)}
 for(let i=0;i<q.length;i++){const n=q[i],x=n%w;if(x)add(n-1);if(x<w-1)add(n+1);add(n-w);add(n+w)}
 return maskGeometry(outside,w,h,step);
}
// Trace the outside edges of a connected silhouette. For disconnected drawing
// pieces the legacy single-body collision envelope uses the hull of all pieces.
function maskGeometry(outside,w,h,step=4){
 let count=0,cx=0,cy=0;const pts=[],edges=[],lookup=new Map(),key=(x,y)=>y*(w+1)+x;
 const addEdge=(ax,ay,bx,by)=>{const i=edges.length,k=key(ax,ay);edges.push({ax,ay,bx,by});if(!lookup.has(k))lookup.set(k,[]);lookup.get(k).push(i)};
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=y*w+x;if(outside[i])continue;count++;cx+=(x+.5)*step;cy+=(y+.5)*step;
  if(y===0||outside[i-w])addEdge(x,y,x+1,y);
  if(x===w-1||outside[i+1])addEdge(x+1,y,x+1,y+1);
  if(y===h-1||outside[i+w])addEdge(x+1,y+1,x,y+1);
  if(x===0||outside[i-1])addEdge(x,y+1,x,y);
 }
 const used=new Uint8Array(edges.length),loops=[];
 for(let i=0;i<edges.length;i++){
  if(used[i])continue;let at=i,closed=false,poly=[];
  while(at!==undefined&&!used[at]){
   const e=edges[at];used[at]=1;poly.push({x:e.ax*step,y:e.ay*step});pts.push(poly.at(-1));
   const k=key(e.bx,e.by);if(k===key(edges[i].ax,edges[i].ay)){closed=true;break}
   at=(lookup.get(k)||[]).find(j=>!used[j]);
  }
  if(closed&&poly.length>=4)loops.push(poly);
 }
 function signedArea(p){return p.reduce((sum,v,i)=>{const q=p[(i+1)%p.length];return sum+v.x*q.y-v.y*q.x},0)/2}
 const outer=loops.filter(p=>signedArea(p)>0);
 let outline=outer.length===1?outer[0]:hull(pts);
 // Remove redundant collinear grid vertices, retain concavities, bound the saved geometry.
 outline=outline.filter((p,i,arr)=>{const a=arr[(i+arr.length-1)%arr.length],b=arr[(i+1)%arr.length];return (p.x-a.x)*(b.y-p.y)-(p.y-a.y)*(b.x-p.x)!==0});
 while(outline.length>140){
  let best=Infinity,j=0;for(let i=0;i<outline.length;i++){const a=outline[(i+outline.length-1)%outline.length],b=outline[i],c=outline[(i+1)%outline.length];const n=Math.abs((b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x))/Math.max(1,distance(a,c));if(n<best){best=n;j=i}}outline.splice(j,1);
 }
 return {outline,bodyArea:count*step*step,bodyCenter:count?{x:cx/count,y:cy/count}:null};
}
function weaponDimensions(w){
 const sx=clamp(w.widthScale??w.size??1,.5,2),sy=clamp(w.lengthScale??w.size??1,.5,2);
 const type=w.type,edge=type==="drill"?15:type==="hammer"?24:38,top=type==="drill"?50:type==="hammer"?65:66;
 return {sx,sy,edge,top,base:15};
}
function weaponBox(w){
 const d=weaponDimensions(w),angle=(w.angle+90)*Math.PI/180;
 return{minX:-d.edge*d.sx,maxX:d.edge*d.sx,minY:-d.top*d.sy,maxY:d.base*d.sy,angle};
}
function boxFor(obj,kind){
 if(kind==="weapon")return weaponBox(obj);
 return{minX:-obj.w/2,maxX:obj.w/2,minY:-obj.h/2,maxY:obj.h/2,angle:obj.angle};
}
function cornersFor(o,kind){
 const b=boxFor(o,kind),cs=[{x:b.minX,y:b.minY},{x:b.maxX,y:b.minY},{x:b.maxX,y:b.maxY},{x:b.minX,y:b.maxY}];
 return cs.map(p=>world(p,o,b.angle));
}
function resizeShape(start,corner,p){
 const angle=start.angle,anchor=cornersFor(start,"shape")[(corner+2)%4],q=local(p,anchor,angle);
 const signX=corner===0||corner===3?-1:1,signY=corner<2?-1:1;
 const w=clamp(q.x*signX,8,W),h=clamp(q.y*signY,8,H),mid=world({x:signX*w/2,y:signY*h/2},anchor,angle);
 return {...start,w,h,x:clamp(mid.x,0,W),y:clamp(mid.y,0,H)};
}
function resizeWeapon(start,corner,p){
 const d=weaponDimensions(start),angle=(start.angle+90)*Math.PI/180,q=local(p,start,angle);
 // Keep the mounting point fixed. Width and reach are independently adjustable.
 const sx=clamp(Math.abs(q.x)/d.edge,.5,2),sy=clamp((corner<2?-q.y:q.y)/(corner<2?d.top:d.base),.5,2);
 return {...start,widthScale:sx,lengthScale:sy,size:Math.sqrt(sx*sy)};
}
function create(api){
 const $=id=>document.getElementById(id);
 const screen=document.createElement("section");screen.id="sbDrawStudio";screen.className="sb-drawing hide";screen.setAttribute("role","dialog");screen.setAttribute("aria-modal","true");screen.setAttribute("aria-labelledby","sbDrawTitle");
 const options='<option value="none">None</option><option value="drill">Drill</option><option value="hammer">Hammer</option><option value="slasher">Slasher</option>';
 screen.innerHTML='<header><h2 id="sbDrawTitle">Draw your bot</h2><div class="sb-drawing-group"><button class="btn" id="sbDrawCancel">Cancel</button><button class="btn primary" id="sbDrawDone">Done ✓</button></div></header>'+
 '<div class="sb-drawing-tools"><div class="sb-drawing-group" aria-label="Pen colours">'+palette.map((c,i)=>'<button class="sb-ink'+(i===0?' on':'')+'" data-ink="'+c+'" aria-label="'+["Dark","Red","Blue","Green","Yellow","Purple"][i]+'" style="--swatch:'+c+'"></button>').join("")+'</div>'+
 '<div class="sb-drawing-group"><button class="btn on" data-draw-tool="pen">✎ Pen</button><button class="btn" data-draw-tool="square">■ Square</button><button class="btn" data-draw-tool="circle">● Circle</button><button class="btn" data-draw-tool="polygon">⬟ Polygon</button><label>Sides <select id="sbPolygonSides"><option>3</option><option>4</option><option selected>5</option><option>6</option><option>7</option><option>8</option></select></label><button class="btn" data-draw-tool="erase">⌫ Eraser</button><label>Size <input id="sbBrush" type="range" min="3" max="30" value="8"></label></div>'+
 '<div class="sb-drawing-group"><button class="btn" data-draw-tool="select">✥ Select</button><button class="btn" data-draw-tool="wheels">Move wheels</button><button class="btn" id="sbAutoMounts">Auto-place</button><label>Weapon 1 <select id="sbWeapon1">'+options+'</select></label><label>Weapon 2 <select id="sbWeapon2">'+options+'</select></label></div>'+
 '<div class="sb-drawing-group"><button class="btn" id="sbDrawUndo">↶ Undo</button><button class="btn" id="sbDrawRedo">↷ Redo</button><button class="btn warn" id="sbDrawClear">Clear</button></div><div class="sb-drawing-group sb-transform-actions hide" id="sbLayerActions"><button class="btn" id="sbLayerForward">Bring forward</button><button class="btn" id="sbLayerBack">Send backward</button><button class="btn" id="sbLayerDuplicate">Duplicate</button><button class="btn warn" id="sbLayerDelete">Delete</button></div></div>'+
 '<div class="sb-canvas-area" id="sbCanvasArea"><div class="sb-canvas-frame" id="sbCanvasFrame"><canvas id="sbDrawCanvas" width="800" height="500" aria-label="Top-view battlebot drawing canvas"></canvas></div></div>'+
 '<footer><span id="sbDrawingStatus" role="status">Double-tap a shape or weapon to edit it.</span><span id="sbDrawingMass"></span></footer>';
 document.body.append(screen);
 const canvas=$("sbDrawCanvas"),ctx=canvas.getContext("2d"),artCanvas=document.createElement("canvas");artCanvas.width=W;artCanvas.height=H;
 const ac=artCanvas.getContext("2d");
 let bot=null,tool="pen",ink=palette[0],active=null,gesture=null,lastTap=null,history=[],future=[],ref=null,preview=null;
 function status(t){$("sbDrawingStatus").textContent=t}
 function setTool(t,clear=true){tool=t;if(clear)active=null;screen.querySelectorAll("[data-draw-tool]").forEach(b=>b.classList.toggle("on",b.dataset.drawTool===t));draw()}
 function selectObj(k,i){active={kind:k,i};setTool("select",false)}
 function selected(){return active&&(active.kind==="shape"?bot.art[active.i]:bot.weapons.find(w=>w.slot===active.i))}
 function snapshot(){return copy(bot)}
 function remember(){history.push(snapshot());if(history.length>30)history.shift();future=[]}
 function rebuild(auto=false){
  const before=bot.outline.length>=3&&(bot.bodyArea===undefined||bot.bodyArea>1800);
  Object.assign(bot,geometry(bot.art));
  if((auto||!before)&&bot.outline.length>=3&&bot.bodyArea>1800)api.suggest(bot);
 }
 function syncMenus(){
  for(let i=0;i<2;i++)$("sbWeapon"+(i+1)).value=bot.weapons.find(w=>w.slot===i)?.type||"none";
  $("sbDrawUndo").disabled=!history.length;$("sbDrawRedo").disabled=!future.length;
 }
 function handleData(){
  const o=selected();if(!o)return null;
  const b=boxFor(o,active.kind),corners=cornersFor(o,active.kind);
  const top=world({x:(b.minX+b.maxX)/2,y:b.minY},o,b.angle),rotate=world({x:(b.minX+b.maxX)/2,y:b.minY-29},o,b.angle);
  return {corners,top,rotate};
 }
 function draw(){
  if(!bot)return;
  ctx.clearRect(0,0,W,H);ctx.fillStyle="#fff";ctx.fillRect(0,0,W,H);
  ctx.fillStyle="#e1e7ee";for(let x=20;x<W;x+=20)for(let y=20;y<H;y+=20)ctx.fillRect(x,y,1.5,1.5);
  if(ref){ctx.save();ctx.globalAlpha=.28;ctx.drawImage(ref,60,44,680,412);ctx.restore()}
  ac.clearRect(0,0,W,H);paintLayers(ac,preview?[...bot.art,preview]:bot.art);ctx.drawImage(artCanvas,0,0);
  if(bot.outline.length>=3||tool==="wheels"||bot.weapons.length){
   api.drawWheels(ctx,bot);
   if(bot.outline.length>=3)bot.wheels.forEach((p,i)=>{if(!api.wheelValid(bot,i)){ctx.strokeStyle="#e65359";ctx.lineWidth=2;ctx.strokeRect(p.x-20,p.y-26,40,52)}});
  }
  bot.weapons.forEach((w,i)=>{
   api.drawWeapon(ctx,w,w.type,w.angle,w.size);
   ctx.fillStyle=api.weaponValid(bot,i)?"#26885d":"#dc5252";ctx.beginPath();ctx.arc(w.x,w.y,5,0,TAU);ctx.fill();
   ctx.font="bold 12px system-ui";ctx.fillText(String(w.slot+1),w.x+10,w.y+5);
  });
  const h=handleData();
  if(h){ctx.save();ctx.strokeStyle="#1766c8";ctx.fillStyle="#fff";ctx.lineWidth=2;ctx.setLineDash([6,4]);ctx.beginPath();h.corners.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();ctx.stroke();ctx.setLineDash([]);ctx.beginPath();ctx.moveTo(h.top.x,h.top.y);ctx.lineTo(h.rotate.x,h.rotate.y);ctx.stroke();
   h.corners.forEach(p=>{ctx.fillRect(p.x-7,p.y-7,14,14);ctx.strokeRect(p.x-7,p.y-7,14,14)});
   ctx.beginPath();ctx.arc(h.rotate.x,h.rotate.y,8,0,TAU);ctx.fill();ctx.stroke();ctx.restore()}
  $("sbLayerActions").classList.toggle("hide",active?.kind!=="shape"||!selected());
  const valid=bot.outline.length>=3&&bot.bodyArea>1800;
  $("sbDrawingMass").textContent=valid?"Mass "+api.botMass(bot).toFixed(1)+" u":"";
  syncMenus();
 }
 function fit(){
  if(screen.classList.contains("hide"))return;
  const a=$("sbCanvasArea"),f=$("sbCanvasFrame"),r=a.getBoundingClientRect();
  const width=Math.max(1,Math.min(r.width-8,(r.height-8)*W/H));
  f.style.width=width+"px";f.style.height=width*H/W+"px";
 }
 new ResizeObserver(fit).observe($("sbCanvasArea"));
 function open(equipment){
  bot=copy(api.getDraft());
  if(bot.fresh&&!equipment){bot.art=[];bot.outline=[];bot.bodyArea=0;bot.bodyCenter=null;bot.weapons=[];bot.reference=""}
  else if(!Array.isArray(bot.art))bot.art=fromOutline(bot.outline,bot.color);
  bot.fresh=false;bot.weapons.forEach((w,i)=>{w.slot=w.slot??i;w.size=w.size??1;w.widthScale=w.widthScale??w.size;w.lengthScale=w.lengthScale??w.size});
  history=[];future=[];gesture=null;active=null;preview=null;lastTap=null;ref=null;
  if(bot.reference){const img=new Image();img.onload=()=>{if(bot&&bot.reference===img.src){ref=img;draw()}};img.src=bot.reference}
  rebuild();screen.classList.remove("hide");document.querySelector(".app").inert=true;document.body.classList.add("sb-drawing-open");setTool(equipment?"select":"pen");
  status(equipment?"Drag wheels or double-tap a weapon.":"Double-tap a shape or weapon to edit it.");
  fit();$("sbDrawDone").focus();
 }
 function close(save){
  if(save){
   rebuild();
   if(bot.outline.length<3||bot.bodyArea<1800){status("Draw a larger chassis first.");return}
   // Draft can be saved even with mounts needing correction; Save bot validates mounts.
   api.onSave(copy(bot));
  }
  screen.classList.add("hide");document.querySelector(".app").inert=false;document.body.classList.remove("sb-drawing-open");
  bot=null;active=null;gesture=null;preview=null;ref=null;
  $("openDrawing").focus();
 }
 $("sbDrawCancel").onclick=()=>close(false);$("sbDrawDone").onclick=()=>close(true);
 screen.addEventListener("keydown",e=>{if(e.key==="Escape"){e.preventDefault();close(false)}});
 screen.querySelectorAll("[data-ink]").forEach(b=>b.onclick=()=>{ink=b.dataset.ink;screen.querySelectorAll("[data-ink]").forEach(x=>x.classList.toggle("on",x===b))});
 screen.querySelectorAll("[data-draw-tool]").forEach(b=>b.onclick=()=>{setTool(b.dataset.drawTool);status(tool==="wheels"?"Drag the four wheels.":tool==="select"?"Tap a shape or weapon. Drag its handles to edit.":"Double-tap a shape or weapon to edit it.")});
 function undoRedo(from,to){if(!from.length)return;to.push(snapshot());bot=from.pop();active=null;preview=null;gesture=null;draw()}
 $("sbDrawUndo").onclick=()=>undoRedo(history,future);$("sbDrawRedo").onclick=()=>undoRedo(future,history);
 $("sbDrawClear").onclick=()=>{remember();bot.art=[];bot.outline=[];bot.bodyArea=0;bot.bodyCenter=null;bot.reference="";ref=null;active=null;draw()};
 $("sbAutoMounts").onclick=()=>{if(bot.outline.length<3){status("Draw your chassis before placing equipment.");return}remember();api.suggest(bot);draw()};
 function placeWeapon(slot,type){
  let w=bot.weapons.find(w=>w.slot===slot);
  if(w){w.type=type;return}
  const y=bot.outline.length? (slot===0?Math.min(...bot.outline.map(p=>p.y)):Math.max(...bot.outline.map(p=>p.y))):(slot===0?165:355);
  const x=bot.outline.length?(Math.min(...bot.outline.map(p=>p.x))+Math.max(...bot.outline.map(p=>p.x)))/2:400;
  w={type,slot,x:clamp(x,20,780),y:clamp(y,20,480),angle:slot===0?-90:90,size:1,widthScale:1,lengthScale:1};
  bot.weapons.push(w);bot.weapons.sort((a,b)=>a.slot-b.slot);
 }
 for(let i=0;i<2;i++)$("sbWeapon"+(i+1)).onchange=e=>{
  remember();const type=e.target.value;
  if(type==="none"){bot.weapons=bot.weapons.filter(w=>w.slot!==i);active=null}
  else{placeWeapon(i,type);selectObj("weapon",i)}
  status(type==="none"?"Weapon removed.":"Drag the weapon. Double-tap it to resize or rotate.");draw();
 };
 function layerAction(fn){
  if(active?.kind!=="shape"||!selected())return;
  remember();fn(active.i);rebuild();draw();
 }
 $("sbLayerForward").onclick=()=>layerAction(i=>{if(i<bot.art.length-1){[bot.art[i],bot.art[i+1]]=[bot.art[i+1],bot.art[i]];active.i++}});
 $("sbLayerBack").onclick=()=>layerAction(i=>{if(i>0){[bot.art[i],bot.art[i-1]]=[bot.art[i-1],bot.art[i]];active.i--}});
 $("sbLayerDuplicate").onclick=()=>layerAction(i=>{if(bot.art.length>=180)return;const o=copy(bot.art[i]);o.x=clamp(o.x+22,0,W);o.y=clamp(o.y+22,0,H);bot.art.splice(i+1,0,o);active.i++});
 $("sbLayerDelete").onclick=()=>layerAction(i=>{bot.art.splice(i,1);active=null});
 function pos(e){const r=canvas.getBoundingClientRect();return{x:Math.round(clamp((e.clientX-r.left)/r.width*W,0,W)),y:Math.round(clamp((e.clientY-r.top)/r.height*H,0,H))}}
 function hit(p){
  for(let i=bot.weapons.length-1;i>=0;i--){const w=bot.weapons[i],b=weaponBox(w),q=local(p,w,b.angle);if(q.x>=b.minX-6&&q.x<=b.maxX+6&&q.y>=b.minY-6&&q.y<=b.maxY+6)return{kind:"weapon",i:w.slot}}
  for(let i=bot.art.length-1;i>=0;i--){const o=bot.art[i];if(o.kind!=="shape")continue;const q=local(p,o,o.angle);if(Math.abs(q.x)<=o.w/2&&Math.abs(q.y)<=o.h/2){ac.save();ac.translate(o.x,o.y);ac.rotate(o.angle);pathShape(ac,o);ac.restore();if(ac.isPointInPath(p.x,p.y))return{kind:"shape",i}}}
  return null;
 }
 function hitWheel(p){let i=-1,d=34;bot.wheels.forEach((w,j)=>{const n=distance(w,p);if(n<d){i=j;d=n}});return i}
 function same(a,b){return a&&b&&a.kind===b.kind&&a.i===b.i}
 function handleAt(p){
  const h=handleData();if(!h)return null;
  const hitRadius=Math.max(12,Math.min(26,10*W/canvas.getBoundingClientRect().width));
  if(distance(p,h.rotate)<hitRadius)return{kind:"rotate"};
  for(let i=0;i<4;i++)if(distance(p,h.corners[i])<hitRadius)return{kind:"resize",corner:i};
  return null;
 }
 function beginArt(p){
  if(bot.art.length>=180){status("Drawing layer limit reached. Delete a layer to continue.");return}
  if(tool==="pen"||tool==="erase"){preview={kind:tool,color:ink,width:+$("sbBrush").value,points:[p]};gesture.mode="line"}
  else if(TYPES.includes(tool)&&tool!=="outline"){preview={kind:"shape",type:tool,color:ink,x:p.x,y:p.y,w:0,h:0,angle:0,sides:+$("sbPolygonSides").value};gesture.mode="create"}
 }
 canvas.addEventListener("pointerdown",e=>{
  if(!bot||gesture||e.button!==0)return;e.preventDefault();canvas.setPointerCapture(e.pointerId);
  const p=pos(e),obj=hit(p),h=handleAt(p),wheel=hitWheel(p);
  gesture={id:e.pointerId,start:p,last:p,obj,mode:"pending",moved:false};
  if(h&&selected()){gesture.mode=h.kind;gesture.corner=h.corner;gesture.original=copy(selected());return}
  if(tool==="wheels"&&wheel>=0){gesture.mode="wheel";gesture.i=wheel;return}
  if(tool==="select"){
   if(obj){selectObj(obj.kind,obj.i);gesture.mode="move";gesture.original=copy(selected())}
   else if(wheel>=0){active=null;gesture.mode="wheel";gesture.i=wheel}
   else {active=null;draw()}
  }else if(obj?.kind==="weapon"){gesture.mode="weaponPending"}
  else if(!obj){beginArt(p)}
 });
 canvas.addEventListener("pointermove",e=>{
  if(!gesture||gesture.id!==e.pointerId)return;e.preventDefault();
  const p=pos(e),g=gesture;g.moved=g.moved||distance(p,g.start)>5;
  if(g.mode==="pending"&&g.moved&&tool!=="select"){beginArt(g.start)}
  if(g.mode==="weaponPending"&&g.moved){selectObj("weapon",g.obj.i);g.mode="move";g.original=copy(selected())}
  if(g.moved&&!g.remembered&&["wheel","move","resize","rotate"].includes(g.mode)){remember();g.remembered=true}
  if(g.mode==="line"){if(preview.points.length<600&&distance(p,preview.points.at(-1))>=2)preview.points.push(p)}
  if(g.mode==="create"){
   let dx=p.x-g.start.x,dy=p.y-g.start.y;if(tool==="square"||tool==="circle"){const size=Math.min(Math.abs(dx),Math.abs(dy));dx=Math.sign(dx)*size;dy=Math.sign(dy)*size}
   Object.assign(preview,{x:g.start.x+dx/2,y:g.start.y+dy/2,w:Math.abs(dx),h:Math.abs(dy)});
  }
  if(g.moved&&g.mode==="wheel"){bot.wheels[g.i]={x:clamp(p.x,20,780),y:clamp(p.y,20,480)}}
  if(g.moved&&g.mode==="move"&&selected()){const o=selected(),margin=active.kind==="weapon"?20:0;o.x=clamp(g.original.x+p.x-g.start.x,margin,W-margin);o.y=clamp(g.original.y+p.y-g.start.y,margin,H-margin)}
  if(g.moved&&g.mode==="resize"&&selected()){Object.assign(selected(),active.kind==="shape"?resizeShape(g.original,g.corner,p):resizeWeapon(g.original,g.corner,p))}
  if(g.moved&&g.mode==="rotate"&&selected()){
   const o=selected(),a=Math.atan2(p.y-o.y,p.x-o.x),b=Math.atan2(g.start.y-o.y,g.start.x-o.x);
   if(active.kind==="shape")o.angle=(g.original.angle+a-b)%TAU;
   else o.angle=((g.original.angle+(a-b)*180/Math.PI+540)%360)-180;
  }
  g.last=p;draw();
 });
 function end(e,cancel=false){
  if(!gesture||gesture.id!==e.pointerId)return;
  const g=gesture,p=pos(e);gesture=null;
  if(cancel){if(g.remembered&&history.length){bot=history.pop();active=null}preview=null;draw();return}
  if(preview){
   if((preview.kind==="shape"&&preview.w>=8&&preview.h>=8)||(preview.kind!=="shape")){
    remember();bot.art.push(preview);rebuild();active=null;
   }
   preview=null;
  }else if(!g.moved&&g.obj){
   // Pointer-based double tap also works on touchscreens without native dblclick.
   const now=performance.now();if(lastTap&&now-lastTap.time<420&&same(lastTap.obj,g.obj)&&distance(lastTap.p,p)<35){selectObj(g.obj.kind,g.obj.i);lastTap=null;status("Drag corners to resize; drag the round handle to rotate.")}
   else lastTap={time:now,obj:g.obj,p};
  }else if(g.moved&&(g.mode==="move"||g.mode==="resize"||g.mode==="rotate")&&active?.kind==="shape"){rebuild()}
  draw();
 }
 canvas.addEventListener("pointerup",end);canvas.addEventListener("pointercancel",e=>end(e,true));
 return {open};
}
const exports={cleanArt,fromOutline,paintBot,geometry,maskGeometry,resizeShape,resizeWeapon,weaponBox,cornersFor,create};
if(typeof module!=="undefined"&&module.exports)module.exports=exports;else root.SketchBattleStudio=exports;
})(typeof window!=="undefined"?window:globalThis);
