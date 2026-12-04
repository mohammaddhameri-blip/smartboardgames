'use strict';
(() => {
const P=window.TopsPhysics, $=id=>document.getElementById(id);
const params=new URLSearchParams(location.search), isPhone=params.get('host')==='1';
const SB_URL='https://qekcgsfeomjckctiubgm.supabase.co';
const SB_KEY='sb_publishable_yJbCYOLDeMreuqM01g_oqA_eF5YEWwq';
const colors=['Red','Orange','Yellow','Lime','Green','Cyan','Blue','Indigo','Violet','Pink','Silver','Bronze'];
const randomId=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
const roomAlphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const randomRoom=()=>Array.from(crypto.getRandomValues(new Uint8Array(8)),n=>roomAlphabet[n%roomAlphabet.length]).join('');
const normalizeRoom=s=>String(s||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,8);
const read=(k,f)=>{try{return JSON.parse(sessionStorage.getItem(k))??f}catch{return f}};
const write=(k,v)=>{try{sessionStorage.setItem(k,JSON.stringify(v))}catch{}};
const setStatus=(el,msg,ok=false)=>{el.textContent=msg;el.classList.toggle('ok',ok)};
const msg=(el,s,error=false)=>{el.textContent=s;el.classList.toggle('error',error)};
const el=(tag,cls,content)=>{let e=document.createElement(tag);if(cls)e.className=cls;if(content!=null)e.textContent=content;return e};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
let room='', channel=null, client=null, subscribed=false, lastPhone=0, lastBoard=0, activePhone=null;
let pb=read('tops-phone-token',null)||randomId();write('tops-phone-token',pb);
let boardId=read('tops-board-token',null)||randomId();write('tops-board-token',boardId);
let remoteBoard=null, connected=false, pending=null, lastRosterSignature='', lastRanksSignature='';
const recent=new Map();
const initialArena='bowl';
const blankState=()=>({players:[],arena:initialArena,phase:'lobby',remaining:0,results:[],fullscreen:false});
let state=blankState(), localPicker=null, phonePicker=null, battle=null, count=0, pausedFrom='battle', lastFrame=performance.now(), accumulator=0, lastSync=0;
let routeToken=0,pairTimer=0,chosenNames=read('tops-name-queue',[]), queueIndex=read('tops-name-index',0);
function currentName(){return chosenNames[queueIndex]||'';}
function setNextName(){ $('nameInput').value=currentName(); }
function fillSelect(node){for(const [key,label] of Object.entries(P.ARENAS)){const o=el('option','',label);o.value=key;node.append(o);}}
fillSelect($('arenaSelect'));fillSelect($('hostArena'));

/* Shared arena rendering; world coordinates are identical on host and board. */
function geometry(canvas){
  const rect=canvas.getBoundingClientRect(),w=rect.width,h=rect.height;
  return {w,h,cx:w/2,cy:h/2,r:Math.max(1,Math.min(w,h)*.455)};
}
function arrow(ctx,x,y,angle,length,color){
  ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.strokeStyle=color;ctx.fillStyle=color;
  ctx.lineWidth=2.6;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(length,0);ctx.stroke();
  ctx.beginPath();ctx.moveTo(length+4,0);ctx.lineTo(length-6,-5);ctx.lineTo(length-6,5);ctx.closePath();ctx.fill();ctx.restore();
}
const drawingCache=new Map();
function imageFor(src){
  if(!src)return null;
  if(drawingCache.has(src))return drawingCache.get(src);
  if(!P.validDrawing(src))return null;
  {const img=new Image();img.src=src;img.onload=()=>{
    const sprite=document.createElement('canvas');sprite.width=sprite.height=160;const c=sprite.getContext('2d');
    for(let i=0;i<8;i++){const a=i*Math.PI/4;c.drawImage(img,4+Math.cos(a)*2.5,4+Math.sin(a)*2.5,152,152);}
    c.globalCompositeOperation='source-in';c.fillStyle='#eaf1f6';c.fillRect(0,0,160,160);
    c.globalCompositeOperation='source-over';c.drawImage(img,4,4,152,152);img.sprite=sprite;
    // Recover physical geometry for drawings saved by the previous version.
    const mask=document.createElement('canvas');mask.width=mask.height=128;const mc=mask.getContext('2d',{willReadFrequently:true});
    mc.drawImage(img,0,0,128,128);img.shape=P.shapeFromPixels(mc.getImageData(0,0,128,128).data,128,128);
  };drawingCache.set(src,img);if(drawingCache.size>90)drawingCache.delete(drawingCache.keys().next().value);}
  return drawingCache.get(src);
}
function withShape(p){
  if(!p.drawing)return {...p,shape:null};
  return {...p,shape:p.shape&&P.validShape(p.shape)?p.shape:imageFor(p.drawing)?.shape||null};
}
function topDraw(ctx,x,y,r,p,playing){
  const phase=p.rotation||0,spin=p.spin??1;
  ctx.save();ctx.translate(x,y);
  if(playing){
    const tilt=P.clamp((p.wobble||0)+(1-Math.min(spin,1))**4*.55,0,1),a=phase*.24;
    ctx.translate(Math.cos(a)*r*.24*tilt,Math.sin(a)*r*.24*tilt);
    ctx.rotate(a);ctx.scale(1,1-.34*tilt);ctx.rotate(-a);
    if(p.boost>0||p.flash>0){ctx.shadowColor=p.boost>0?'#47efff':'#ffb060';ctx.shadowBlur=r*(p.boost>0?1.1:.8);}
  }
  const shadow=ctx.createRadialGradient(3,5,0,3,5,r*1.75);shadow.addColorStop(0,'#000a');shadow.addColorStop(1,'#0000');ctx.fillStyle=shadow;ctx.fillRect(-r*2,-r*2,r*4,r*4);
  ctx.rotate(phase);
  const artwork=imageFor(p.drawing);
  if(artwork?.complete&&artwork.naturalWidth){
    // Keep the real silhouette visible; no circular rim hiding a drawn shape.
    ctx.drawImage(artwork.sprite||artwork,-r,-r,r*2,r*2);ctx.restore();return;
  }
  const metal=ctx.createLinearGradient(-r,-r,r,r);metal.addColorStop(0,'#f3f9ff');metal.addColorStop(.18,'#7c91a5');metal.addColorStop(.56,'#202f3d');metal.addColorStop(.86,'#b5c4d3');metal.addColorStop(1,'#516477');
  ctx.beginPath();for(let i=0;i<24;i++){let a=i*Math.PI/12,rr=r*(i%3===0?1: i%3===1?.91:.97);ctx[i===0?'moveTo':'lineTo'](Math.cos(a)*rr,Math.sin(a)*rr)}ctx.closePath();ctx.fillStyle=metal;ctx.fill();ctx.lineWidth=1;ctx.strokeStyle='#d8e7f4';ctx.stroke();
  ctx.beginPath();ctx.arc(0,0,r*.81,0,Math.PI*2);ctx.fillStyle=p.color;ctx.fill();ctx.strokeStyle='#111a24';ctx.lineWidth=r*.085;ctx.stroke();
  for(let i=0;i<3;i++){ctx.save();ctx.rotate(i*Math.PI*2/3);ctx.beginPath();ctx.moveTo(r*.2,-r*.15);ctx.lineTo(r*.73,-r*.34);ctx.lineTo(r*.64,r*.12);ctx.closePath();ctx.fillStyle='#ffffff91';ctx.fill();ctx.restore()}
  ctx.beginPath();ctx.arc(0,0,r*.27,0,Math.PI*2);ctx.fillStyle='#17212e';ctx.fill();ctx.strokeStyle='#e1eef1';ctx.lineWidth=1.8;ctx.stroke();
  ctx.restore();
}
function renderArena(canvas,players,arena,opt={}){
  const g=geometry(canvas);if(g.w<2||g.h<2)return g;const dpr=Math.min(devicePixelRatio||1,2),w=Math.round(g.w*dpr),h=Math.round(g.h*dpr);
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
  const ctx=canvas.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,g.w,g.h);
  const {cx,cy,r}=g;const point=p=>({x:cx+p.x*r,y:cy+p.y*r});
  const bg=ctx.createRadialGradient(cx,cy,r*.1,cx,cy,Math.max(g.w,g.h)*.68);bg.addColorStop(0,'#223347');bg.addColorStop(.6,'#101b28');bg.addColorStop(1,'#090e15');
  ctx.fillStyle=bg;ctx.fillRect(0,0,g.w,g.h);
  ctx.save();ctx.shadowBlur=r*.1;ctx.shadowColor='#0009';ctx.beginPath();ctx.arc(cx,cy,r*1.036,0,Math.PI*2);ctx.fillStyle='#233242';ctx.fill();ctx.restore();
  const floor=ctx.createRadialGradient(cx-r*.12,cy-r*.18,r*.04,cx,cy,r);
  if(arena==='dome'){floor.addColorStop(0,'#63838e');floor.addColorStop(.52,'#394e60');floor.addColorStop(1,'#182a3b');}
  else if(arena==='knockout'){floor.addColorStop(0,'#3d5662');floor.addColorStop(1,'#28404a');}
  else{floor.addColorStop(0,'#253c50');floor.addColorStop(.64,'#354d61');floor.addColorStop(.9,'#416074');floor.addColorStop(1,'#172c3a');}
  ctx.beginPath();ctx.arc(cx,cy,r,0,Math.PI*2);ctx.fillStyle=floor;ctx.fill();
  ctx.lineWidth=Math.max(1,r*.004);ctx.strokeStyle='#9ac7d319';for(let i=1;i<6;i++){ctx.beginPath();ctx.arc(cx,cy,r*i/6,0,Math.PI*2);ctx.stroke()}
  ctx.save();ctx.translate(cx,cy);for(let a=0;a<16;a++){ctx.rotate(Math.PI/8);ctx.strokeStyle='#b3d5e326';ctx.beginPath();ctx.moveTo(r*.89,0);ctx.lineTo(r*.96,0);ctx.stroke()}ctx.restore();
  ctx.strokeStyle=arena==='knockout'?'#ffb344': '#95bdce';ctx.lineWidth=Math.max(2,r*.012);ctx.beginPath();ctx.arc(cx,cy,r,0,Math.PI*2);ctx.stroke();
  ctx.strokeStyle='#101e28';ctx.lineWidth=Math.max(2,r*.014);ctx.beginPath();ctx.arc(cx,cy,r*1.024,0,Math.PI*2);ctx.stroke();
  if(arena==='obstacle')for(const o of P.OBSTACLES){let q=point(o);ctx.beginPath();ctx.arc(q.x+2,q.y+3,o.r*r*1.08,0,Math.PI*2);ctx.fillStyle='#0006';ctx.fill();const grad=ctx.createRadialGradient(q.x-o.r*r*.3,q.y-o.r*r*.4,0,q.x,q.y,o.r*r);grad.addColorStop(0,'#e1b675');grad.addColorStop(1,'#715237');ctx.beginPath();ctx.arc(q.x,q.y,o.r*r,0,Math.PI*2);ctx.fillStyle=grad;ctx.fill();ctx.strokeStyle='#b69364';ctx.lineWidth=2;ctx.stroke();}
  // Powered directional floor tiles are visible during spawn selection and battle.
  for(const c of P.ZOOM_CARDS){
    const q=point(c),w=c.w*r,h=c.h*r;ctx.save();ctx.translate(q.x,q.y);ctx.rotate(c.angle);
    const pulse=opt.playing?.55+.25*Math.sin((opt.time||0)*7+c.x*4):.65;
    ctx.shadowColor='#36e7ff';ctx.shadowBlur=r*.025;ctx.fillStyle='#073e54';ctx.strokeStyle='#52dff2';ctx.lineWidth=Math.max(1.5,r*.005);
    ctx.beginPath();if(ctx.roundRect)ctx.roundRect(-w/2,-h/2,w,h,Math.max(2,r*.012));else ctx.rect(-w/2,-h/2,w,h);ctx.fill();ctx.stroke();ctx.shadowBlur=0;
    ctx.globalAlpha=pulse;ctx.fillStyle='#30cbeb';
    for(let i=0;i<3;i++){const x=(-.30+i*.25)*w;ctx.beginPath();ctx.moveTo(x-h*.16,-h*.34);ctx.lineTo(x+h*.29,0);ctx.lineTo(x-h*.16,h*.34);ctx.lineTo(x+h*.03,0);ctx.closePath();ctx.fill();}
    ctx.restore();
  }
  const tr=P.radius(players.length+(opt.draft&&!opt.edit?1:0))*r;
  if(opt.playing)for(const p of players){
    if(!p.alive)continue;const trail=[...(p.trail||[]),p],pr=(p.r||P.radius(players.length)*P.sizeOf(p))*r;
    for(let i=1;i<trail.length;i++){const a=point(trail[i-1]),b=point(trail[i]),boost=trail[i].boost>0;
      ctx.globalAlpha=(boost?.65:.28)*i/trail.length;ctx.strokeStyle=boost?'#54edff':p.color;ctx.lineWidth=pr*(.13+.55*i/trail.length);ctx.lineCap='round';
      ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();}
    ctx.globalAlpha=1;
  }
  for(const p of players){
    if(opt.playing&&!p.alive)continue;const q=point(p),rr=opt.playing&&p.r?p.r*r:tr*P.sizeOf(p);
    if(!opt.playing)arrow(ctx,q.x,q.y,p.angle,rr*2.15,p.color);
    topDraw(ctx,q.x,q.y,rr,p,opt.playing);
    if(opt.playing){ctx.beginPath();ctx.arc(q.x,q.y,rr*1.17,-Math.PI/2,-Math.PI/2+Math.PI*2*P.clamp(p.spin,0,1));ctx.strokeStyle=p.spin>.25?p.color:'#ffdb8a';ctx.lineWidth=Math.max(1.5,r*.005);ctx.stroke();}
  }
  if(opt.labels)for(const p of players){if(opt.playing&&!p.alive)continue;const q=point(p);const sz=Math.max(11,Math.min(20,tr*.68));ctx.font='750 '+sz+'px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';const name=p.name.length>21?p.name.slice(0,19)+'…':p.name;const ly=q.y+(opt.playing&&p.r?p.r*r:tr*P.sizeOf(p))+sz*.8;
    ctx.lineJoin='round';ctx.strokeStyle='#0b1119';ctx.lineWidth=4;ctx.strokeText(name,q.x,ly);ctx.fillStyle='#fff';ctx.fillText(name,q.x,ly);}
  if(opt.draft?.point){const q=point(opt.draft.point),dr=tr*P.sizeOf(opt.draft);ctx.beginPath();ctx.arc(q.x,q.y,dr*1.35,0,2*Math.PI);ctx.lineWidth=2.4;ctx.strokeStyle='#ffffff';ctx.setLineDash([4,4]);ctx.stroke();ctx.setLineDash([]);topDraw(ctx,q.x,q.y,dr,{color:opt.draft.color,drawing:opt.draft.drawing,rotation:0},false);if(Number.isFinite(opt.draft.angle))arrow(ctx,q.x,q.y,opt.draft.angle,dr*2.7,'#fff');}
  if(opt.impacts)for(const e of opt.impacts){
    const q=point(e),t=P.clamp(e.life/e.maxLife,0,1),boost=e.kind==='boost',power=P.clamp(e.strength,.35,3);
    ctx.save();ctx.globalAlpha=t;ctx.strokeStyle=boost?'#55f6ff':'#ffce79';ctx.lineWidth=Math.max(1.5,tr*.12*t);
    ctx.beginPath();ctx.arc(q.x,q.y,tr*(.35+(1-t)*(1.6+power)),0,2*Math.PI);ctx.stroke();
    const flash=ctx.createRadialGradient(q.x,q.y,0,q.x,q.y,tr*(.5+power*.35));flash.addColorStop(0,boost?'#e3ffff':'#fff9dc');flash.addColorStop(1,'#ffffff00');
    ctx.globalAlpha=t*t;ctx.fillStyle=flash;ctx.fillRect(q.x-tr*2,q.y-tr*2,tr*4,tr*4);
    ctx.globalAlpha=t;ctx.lineCap='round';ctx.strokeStyle=boost?'#8df9ff':'#fff1a7';
    for(let i=0;i<(boost?5:9);i++){const a=boost?e.angle+Math.PI+(i-2)*.2:e.angle+i*2.399,dist=tr*(.3+(1-t)*(1.1+power))*(.65+(i%3)*.25),len=tr*(.18+.34*power)*t;
      ctx.beginPath();ctx.moveTo(q.x+Math.cos(a)*dist,q.y+Math.sin(a)*dist);ctx.lineTo(q.x+Math.cos(a)*(dist+len),q.y+Math.sin(a)*(dist+len));ctx.stroke();}
    ctx.restore();
  }
  return g;
}
/* Registration: one colour tap, one spawn tap, one direction tap.
   Choosing direction submits immediately if the name is ready. */
class Picker {
  constructor(o){
    this.o=o;this.color=null;this.point=null;this.angle=null;this.drawing=null;this.shape=null;this.size=1;this.edit=null;this.busy=false;this.draftId=randomId();
    this.swatches=P.PALETTE.map((c,i)=>{const b=el('button','swatch');b.type='button';b.style.background=c;b.title=colors[i];b.setAttribute('aria-label',colors[i]);b.onclick=()=>{if(this.busy)return;this.color=c;if(!this.edit){this.point=null;this.angle=null;}this.update();};o.colors.append(b);return b});
    o.canvas.addEventListener('pointerdown',e=>{if(this.busy)return;e.preventDefault();if(!this.color){this.tell('Choose a colour first.',true);return;}
      const g=geometry(o.canvas),rect=o.canvas.getBoundingClientRect(),x=(e.clientX-rect.left-g.cx)/g.r,y=(e.clientY-rect.top-g.cy)/g.r;
      if(!this.point||this.angle!==null){let err=P.validSpawn(x,y,state.players,state.arena,this.edit,this.size);if(err){this.tell(err,true);return;}this.point={x,y};this.angle=null;this.update();return;}
      const dx=x-this.point.x,dy=y-this.point.y;if(Math.hypot(dx,dy)<.08){this.tell('Tap a little farther away to choose direction.',true);return;}
      this.angle=Math.atan2(dy,dx);this.update();this.submit();
    });
    o.name.addEventListener('keydown',e=>{if(e.key==='Enter'&&this.angle!==null){e.preventDefault();this.submit()}});
    o.name.addEventListener('input',()=>{if(this.angle!==null)this.update()});
    o.retry.onclick=()=>this.submit();
    this.drawButton=el('button','secondary compact','✎ Draw your top');this.drawButton.type='button';
    this.drawButton.onclick=()=>{if(this.busy)return;window.TopsDrawing.open(this.drawing,design=>{if(this.busy)return false;this.drawing=design.drawing;this.shape=design.shape;this.update();return true;});};
    this.removeDrawing=el('button','text-btn','Use standard');this.removeDrawing.type='button';this.removeDrawing.onclick=()=>{if(!this.busy){this.drawing=null;this.shape=null;this.update()}};
    this.sizeSelect=el('select');this.sizeSelect.setAttribute('aria-label','Top size');
    for(const [v,label] of [[.8,'Small'],[1,'Medium'],[1.2,'Large']]){const option=el('option','',label);option.value=v;this.sizeSelect.append(option);}
    const sizeLabel=el('label','top-size','Size');sizeLabel.append(this.sizeSelect);
    this.sizeSelect.onchange=()=>{if(this.busy)return;this.size=Number(this.sizeSelect.value);
      if(this.point&&P.validSpawn(this.point.x,this.point.y,state.players,state.arena,this.edit,this.size)){this.point=null;this.angle=null;this.update();this.tell('Choose a free point for the new size.');}else this.update();};
    o.drawing.append(this.drawButton,this.removeDrawing,sizeLabel);
    new ResizeObserver(()=>this.draw()).observe(o.canvas);
  }
  tell(s,error=false){msg(this.o.message,s,error)}
  reset(clearName=true){this.color=null;this.point=null;this.angle=null;this.drawing=null;this.shape=null;this.size=1;this.edit=null;this.busy=false;this.draftId=randomId();if(clearName)this.o.name.value='';this.update()}
  startEdit(p){this.reset(false);this.edit=p.id;this.o.name.value=p.name;this.color=p.color;this.point={x:p.x,y:p.y};this.angle=p.angle;this.drawing=p.drawing||null;this.shape=p.shape||null;this.size=P.sizeOf(p);this.update();}
  undo(){if(this.busy)return;if(this.angle!==null)this.angle=null;else if(this.point)this.point=null;else this.color=null;this.update()}
  update(){
    const o=this.o;let n=!this.color?1:!this.point?2:!Number.isFinite(this.angle)?3:4;
    o.num.textContent=n===4?'✓':n;o.step.textContent=['','Choose a colour','Tap spawn point','Tap launch direction','Ready to register'][n];
    for(let i=0;i<this.swatches.length;i++){let selected=P.PALETTE[i]===this.color;this.swatches[i].classList.toggle('selected',selected);this.swatches[i].setAttribute('aria-pressed',String(selected));this.swatches[i].disabled=this.busy;}
    this.drawButton.replaceChildren();
    if(this.drawing){const thumb=el('img');thumb.src=this.drawing;thumb.alt='Custom top preview';this.drawButton.append(thumb,document.createTextNode('Edit drawing'));}
    else this.drawButton.textContent='✎ Draw your top';
    this.sizeSelect.value=String(this.size);this.sizeSelect.disabled=this.busy;this.drawButton.disabled=this.busy;this.removeDrawing.hidden=!this.drawing;this.removeDrawing.disabled=this.busy;
    o.retry.textContent=this.edit?'Save changes':'Register';o.retry.hidden=n!==4;o.retry.disabled=this.busy;
    if(o.undo)o.undo.hidden=n===1;if(o.cancel)o.cancel.hidden=!this.edit;
    if(o.title)o.title.textContent=this.edit?'Edit player':'Add player';
    this.tell(this.busy?'Registering…':n===1?'Choose a colour, then tap the arena twice.':n===2?'Choose a free starting position.':n===3?'Tap anywhere in the direction to launch.':(this.edit?'Save changes when ready.':'Enter the name if needed, then press Register.'));
    this.draw();
  }
  draw(){renderArena(this.o.canvas,state.players.filter(p=>p.id!==this.edit),state.arena,{draft:{color:this.color,point:this.point,angle:this.angle,drawing:this.drawing,size:this.size},edit:!!this.edit,labels:false})}
  async submit(){
    if(this.busy||!this.color||!this.point||!Number.isFinite(this.angle))return;
    const name=this.o.name.value.trim();if(!name){this.tell('Enter the pupil’s name.',true);this.o.name.focus();return;}
    const p={id:this.edit||this.draftId,name,color:this.color,x:this.point.x,y:this.point.y,angle:this.angle,drawing:this.drawing,shape:this.shape,size:this.size};
    const err=P.validatePlayer(p,state.players,state.arena,this.edit|| (state.players.some(q=>q.id===p.id)?p.id:null));if(err){this.tell(err,true);return;}
    const wasEdit=this.edit;this.busy=true;this.update();try{await this.o.submit(p,wasEdit);this.reset();this.o.after?.(p,wasEdit);this.tell(wasEdit?'Player updated.':'Registered: '+name);}
    catch(e){this.busy=false;this.update();this.tell(e.message||'Unable to register.',true);}
  }
}
function roster(node,players,canEdit,onRemove,onEdit){
  node.replaceChildren();if(!players.length){node.append(el('p','hint','No players yet.'));return;}
  for(const p of players){const row=el('div','roster-row'),dot=el('span','dot');dot.style.background=p.color;row.append(dot);if(p.drawing&&P.validDrawing(p.drawing)){const thumb=el('img','roster-thumb');thumb.src=p.drawing;thumb.alt='Custom top';row.append(thumb)}row.append(el('span','roster-name',p.name));
    if(canEdit&&onEdit){const b=el('button','','Edit');b.onclick=()=>onEdit(p);row.append(b)}
    if(canEdit){const b=el('button','','×');b.setAttribute('aria-label','Remove '+p.name);b.onclick=()=>onRemove(p.id);row.append(b)}node.append(row);}
}
function ranks(node,results){node.replaceChildren();for(const r of results){
  const row=el('div','rank-row'),dot=el('span','dot');dot.style.background=r.color;row.append(el('strong','',r.rank===1?'🏆':String(r.rank)),dot,el('span','',r.name),el('span','rank-time',r.time.toFixed(1)+'s · '+r.reason));node.append(row);
}}
/* Public broadcast room with a random 8-character code. The board is authoritative.
   No pupil data is stored in Supabase tables. The first paired phone controls the room. */
async function openChannel(code,events,onStatus){
  if(!window.supabase?.createClient){onStatus('LIBRARY_UNAVAILABLE');return;}
  const token=++routeToken;subscribed=false;
  if(channel&&client){await client.removeChannel(channel).catch(()=>{});channel=null}
  if(token!==routeToken)return;
  client ||= window.supabase.createClient(SB_URL,SB_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  const ch=client.channel('tops:v1:'+code,{config:{private:false,broadcast:{ack:true,self:false}}});channel=ch;
  for(const [event,handler] of Object.entries(events))ch.on('broadcast',{event},({payload})=>{if(channel===ch&&payload&&typeof payload==='object')handler(payload)});
  ch.subscribe((status)=>{if(channel!==ch)return;subscribed=status==='SUBSCRIBED';onStatus(status)});
}
async function broadcast(event,payload){
  if(!subscribed||!channel)throw Error('Not connected.');const result=await channel.send({type:'broadcast',event,payload});if(result!=='ok')throw Error('Connection interrupted.');
}
function announce(){if(subscribed&&activePhone)broadcast('state',{boardId,phone:activePhone,state:publicState()}).catch(()=>{})}
function publicState(){return {...state,fullscreen:!!(document.fullscreenElement||document.webkitFullscreenElement||matchMedia('(display-mode: fullscreen)').matches||matchMedia('(display-mode: standalone)').matches)};}
function updateBoard(){state.remaining=battle?battle.remaining:state.players.length;const lobby=state.phase==='lobby';const results=state.phase==='results';
  document.body.classList.toggle('battle-mode',!lobby);$('boardCount').textContent=state.players.length+' / 30';
  $('arenaSelect').value=state.arena;$('arenaSelect').disabled=!lobby;$('boardStart').disabled=!lobby||state.players.length<2;
  $('localAdd').disabled=!lobby||state.players.length>=P.MAX;
  $('stageText').textContent=lobby?state.players.length+' / 30 ready':results?'Battle over':state.remaining+' remaining';
  $('countdown').hidden=state.phase!=='countdown';$('pauseLabel').hidden=state.phase!=='paused';
  $('localControls').hidden=lobby||results||!!(activePhone&&Date.now()-lastPhone<11000);
  $('localPause').textContent=state.phase==='paused'?'Resume':'Pause';
  $('result').hidden=!results;
  if(results){let winners=state.results.filter(r=>r.rank===1);$('winner').textContent=winners.length===1?winners[0].name+' wins!':winners.map(w=>w.name).join(' & ')+' tie!';ranks($('rankList'),state.results)}
  roster($('boardRoster'),state.players,lobby,id=>{try{apply('remove',{id});}catch(e){msg($('setupMsg'),e.message,true)}},p=>{localPicker.startEdit(p);$('localDialog').showModal();});
  const online=activePhone&&Date.now()-lastPhone<11000;
  setStatus($('boardStatus'),online?'Phone connected':subscribed?'Ready to pair':'Connecting…',!!online);
  msg($('setupMsg'),state.players.length<2?'Register at least two players.':state.players.length>=30?'Arena full. Ready to battle.':'Ready to battle.');
  write('tops-board-save',{room,players:state.players,arena:state.arena,activePhone});
  localPicker?.draw();
}
function apply(action,data={}){
  if(action==='add'||action==='edit'){
    if(state.phase!=='lobby')throw Error('Registration is closed during battle.');
    let p=data.player;if(typeof p?.id!=='string'||!/^[0-9a-f]{32}$/.test(p.id))throw Error('Invalid player.');
    let idx=state.players.findIndex(q=>q.id===p.id);
    if(action==='add'&&idx!==-1)return;
    if(action==='edit'&&idx===-1)throw Error('Player is no longer registered.');
    if(idx===-1&&state.players.length>=P.MAX)throw Error('Arena is full (30 players).');
    let err=P.validatePlayer(p,state.players,state.arena,idx<0?null:p.id);if(err)throw Error(err);
    let player={id:p.id,name:p.name.trim(),color:p.color,x:p.x,y:p.y,angle:p.angle,drawing:p.drawing||null,shape:p.drawing?p.shape||null:null,size:P.sizeOf(p)};
    if(idx<0)state.players.push(player);else state.players[idx]=player;
  }else if(action==='remove'){if(state.phase!=='lobby')throw Error('Battle in progress.');state.players=state.players.filter(p=>p.id!==data.id);}
  else if(action==='arena'){
    if(state.phase!=='lobby'||!Object.hasOwn(P.ARENAS,data.arena))throw Error('Invalid arena selection.');
    if(data.arena==='obstacle'&&state.players.some(p=>P.validSpawn(p.x,p.y,state.players,data.arena,p.id,P.sizeOf(p))))throw Error('A player overlaps an obstacle. Move that player before switching.');
    state.arena=data.arena;
  }else if(action==='start'||action==='restart'){
    if(state.players.length<2)throw Error('Register at least two players.');
    if(action==='start'&&!['lobby','results'].includes(state.phase))throw Error('Battle already started.');
    battle=new P.Battle(state.players.map(withShape),state.arena);state.results=[];state.phase='countdown';count=3;accumulator=0;$('countdown').textContent='3';
    requestFull();
  }else if(action==='pause'){
    if(!['countdown','battle'].includes(state.phase))throw Error('Battle is not running.');
    pausedFrom=state.phase;state.phase='paused';
  }else if(action==='resume'){
    if(state.phase!=='paused')throw Error('Battle is not paused.');state.phase=pausedFrom;
  }else if(action==='setup'||action==='end'){state.phase='lobby';state.results=[];battle=null;count=0;accumulator=0;}
  else throw Error('Unknown command.');
  updateBoard();announce();
}
async function requestFull(){
  if(document.fullscreenElement||document.webkitFullscreenElement||matchMedia('(display-mode: fullscreen)').matches)return;
  try{const method=document.documentElement.requestFullscreen||document.documentElement.webkitRequestFullscreen;if(method)await method.call(document.documentElement);}catch{}
}
function runFrame(now){
  const elapsed=Math.min(.10,(now-lastFrame)/1000);lastFrame=now;
  if(state.phase==='countdown'){count-=elapsed;$('countdown').textContent=Math.max(1,Math.ceil(count));if(count<=0){battle=new P.Battle(state.players.map(withShape),state.arena);state.phase='battle';updateBoard();announce();}}
  if(state.phase==='battle'&&battle){
    accumulator+=elapsed;
    while(accumulator>=P.DT&&!battle.done){battle.step();accumulator-=P.DT;}
    if(battle.done){state.phase='results';state.results=battle.results;updateBoard();announce();}
  }
  const active=battle&&state.phase!=='lobby';
  renderArena($('arenaCanvas'),active?battle.tops:state.players,state.arena,{labels:true,playing:!!active,impacts:active?battle.impacts:null,time:active?battle.time:0});
  if(active&&state.phase!=='results'){$('stageText').textContent=battle.remaining+' remaining';state.remaining=battle.remaining}
  if(now-lastSync>1700){lastSync=now;announce();const online=activePhone&&Date.now()-lastPhone<11000;$('localControls').hidden=['lobby','results'].includes(state.phase)||!!online;if(subscribed)setStatus($('boardStatus'),online?'Phone connected':'Ready to pair',!!online)}
  requestAnimationFrame(runFrame);
}
async function boardInit(){
  $('board').hidden=false;const saved=read('tops-board-save',null);
  if(saved&&normalizeRoom(saved.room).length===8){room=saved.room;state.players=Array.isArray(saved.players)?saved.players.slice(0,30):[];state.arena=P.ARENAS[saved.arena]?saved.arena:initialArena;activePhone=saved.activePhone||null;}else room=randomRoom();
  $('roomCode').textContent=room;const hashLink=new URL('host.html?room='+room,location.href).href;$('hostLink').href=hashLink;
  if(window.QRCode)try{new QRCode($('qr'),{text:hashLink,width:92,height:92,correctLevel:QRCode.CorrectLevel.M});}catch{}
  $('copyLink').onclick=async()=>{try{await navigator.clipboard.writeText(hashLink);$('copyLink').textContent='Copied!';setTimeout(()=>$('copyLink').textContent='Copy pairing link',1200)}catch{prompt('Copy this phone pairing link',hashLink)}};
  $('fullBtn').onclick=requestFull;document.addEventListener('fullscreenchange',()=>{ $('fullBtn').textContent=document.fullscreenElement?'⛶ Full screen enabled':'⛶ Full screen';announce();});
  $('arenaSelect').onchange=()=>{try{apply('arena',{arena:$('arenaSelect').value})}catch(e){$('arenaSelect').value=state.arena;msg($('setupMsg'),e.message,true)}};
  $('boardStart').onclick=()=>apply('start');$('again').onclick=()=>apply('start');$('backSetup').onclick=()=>apply('setup');
  $('localPause').onclick=()=>apply(state.phase==='paused'?'resume':'pause');$('localEnd').onclick=()=>apply('end');
  $('localAdd').onclick=()=>{localPicker.reset();$('localDialog').showModal();};$('closeLocal').onclick=()=>$('localDialog').close();
  localPicker=new Picker({name:$('localName'),drawing:$('localDrawing'),colors:$('localColours'),canvas:$('localCanvas'),num:$('localStepNum'),step:$('localStepText'),message:$('localMsg'),retry:$('localRetry'),submit:async(p,edit)=>apply(edit?'edit':'add',{player:p}),after:()=>$('localDialog').close()});localPicker.update();
  updateBoard();requestAnimationFrame(runFrame);
  await openChannel(room,{
    hello:p=>{
      if(typeof p.phone!=='string'||!/^[0-9a-f]{32}$/.test(p.phone))return;
      if(activePhone&&p.phone!==activePhone&&Date.now()-lastPhone<11000){broadcast('busy',{phone:p.phone}).catch(()=>{});return;}
      const changed=activePhone!==p.phone||Date.now()-lastPhone>=11000;activePhone=p.phone;lastPhone=Date.now();if(changed)updateBoard();announce();
    },
    command:p=>{
      if(p.phone!==activePhone||p.boardId!==boardId||typeof p.requestId!=='string'||typeof p.action!=='string')return;
      lastPhone=Date.now();
      let ack=recent.get(p.requestId);if(!ack){ack={phone:activePhone,boardId,requestId:p.requestId,ok:true};try{apply(p.action,p.data)}catch(e){ack.ok=false;ack.error=e.message}recent.set(p.requestId,ack);if(recent.size>200)recent.delete(recent.keys().next().value)}
      broadcast('ack',ack).catch(()=>{});announce();
    },
    leave:p=>{if(p.phone===activePhone){activePhone=null;lastPhone=0;updateBoard();}}
  },s=>{if(s==='SUBSCRIBED'){setStatus($('boardStatus'),'Ready to pair');announce()}else setStatus($('boardStatus'),s==='LIBRARY_UNAVAILABLE'?'Offline — add locally':'Pairing unavailable');});
}
function updatePhone(){
  const lobby=state.phase==='lobby',running=['battle','countdown','paused'].includes(state.phase),result=state.phase==='results';
  $('phoneCount').textContent=state.players.length+' / 30 players';$('remainingPhone').textContent=running?state.remaining+' remaining':'';
  $('registerPanel').hidden=!lobby||(state.players.length>=30&&!phonePicker?.edit);
  $('hostArenaPanel').hidden=!lobby;$('hostArena').value=state.arena;
  $('hostStart').hidden=running;$('hostStart').textContent=result?'Battle Again':'Start Battle';
  $('hostStart').disabled=!connected||!!pending||state.players.length<2;
  $('hostPause').hidden=!running;$('hostPause').textContent=state.phase==='paused'?'Resume':'Pause';
  $('hostRestart').hidden=!running;$('hostEnd').hidden=!running;$('hostSetup').hidden=!result;
  for(const id of ['hostPause','hostRestart','hostEnd','hostSetup','hostArena'])$(id).disabled=!connected||!!pending;
  $('phoneResults').hidden=!result;if(result){const sig=JSON.stringify(state.results);if(sig!==lastRanksSignature){lastRanksSignature=sig;ranks($('phoneRanks'),state.results);}}else lastRanksSignature='';
  const sig=JSON.stringify([state.players,lobby&&connected&&!pending]);if(sig!==lastRosterSignature){lastRosterSignature=sig;roster($('phoneRoster'),state.players,lobby&&connected&&!pending,id=>command('remove',{id}).catch(e=>msg($('actionMsg'),e.message,true)),p=>{phonePicker.startEdit(p);$('registerPanel').hidden=false;$('registerPanel').scrollIntoView({behavior:'smooth',block:'start'})});}
  $('fullscreenHint').hidden=!lobby||state.fullscreen;
  phonePicker?.draw();
}
async function command(action,data={}){
  if(!connected||!subscribed||!remoteBoard)throw Error('Connect to the smartboard first.');
  if(pending)throw Error('Please wait for the previous action.');
  const requestId=randomId(),payload={phone:pb,boardId:remoteBoard,requestId,action,data};
  return new Promise((resolve,reject)=>{
    const clear=()=>{if(!pending||pending.requestId!==requestId)return;clearInterval(pending.retry);clearTimeout(pending.timeout);pending=null;updatePhone()};
    const success=()=>{clear();resolve()};const fail=e=>{clear();reject(Error(e))};
    pending={requestId,success,fail,retry:null,timeout:null};
    pending.retry=setInterval(()=>broadcast('command',payload).catch(()=>{}),1250);
    pending.timeout=setTimeout(()=>fail('No response from smartboard. Check pairing and try again.'),7500);
    updatePhone();broadcast('command',payload).catch(()=>{});
  });
}
async function connectPhone(code){
  if(code.length!==8){msg($('connectMsg'),'Enter the 8-character code.',true);return;}
  room=code;remoteBoard=null;connected=false;state=blankState();lastBoard=0;lastRosterSignature='';lastRanksSignature='';
  $('roomInput').value=code;$('connectPanel').hidden=false;$('controller').hidden=true;
  setStatus($('phoneStatus'),'Connecting…');msg($('connectMsg'),'Connecting to '+code+'…');
  clearInterval(pairTimer);
  await openChannel(code,{
    state:p=>{
      if(p.phone!==pb||typeof p.boardId!=='string'||!p.state||!Array.isArray(p.state.players))return;
      if(remoteBoard&&remoteBoard!==p.boardId)pending?.fail('Smartboard restarted. Try again.');
      remoteBoard=p.boardId;state=p.state;lastBoard=Date.now();connected=true;
      $('connectPanel').hidden=true;$('controller').hidden=false;setStatus($('phoneStatus'),'Connected',true);
      updatePhone();
    },
    ack:p=>{if(p.phone!==pb||p.boardId!==remoteBoard||!pending||pending.requestId!==p.requestId)return;p.ok?pending.success():pending.fail(p.error||'Command rejected.');},
    busy:p=>{if(p.phone===pb&&!connected)msg($('connectMsg'),'Another phone is paired. Disconnect it or wait for it to leave.',true)}
  },s=>{
    if(s==='SUBSCRIBED'){broadcast('hello',{phone:pb}).catch(()=>{});msg($('connectMsg'),'Waiting for the smartboard…');}
    else{connected=false;setStatus($('phoneStatus'),'Not connected');msg($('connectMsg'),s==='LIBRARY_UNAVAILABLE'?'Connection library unavailable. Check internet and reload.':'Connection interrupted. Retrying…',true);updatePhone();}
  });
  pairTimer=setInterval(()=>{
    if(subscribed)broadcast('hello',{phone:pb}).catch(()=>{});
    if(connected&&Date.now()-lastBoard>8500){connected=false;setStatus($('phoneStatus'),'Reconnecting…');updatePhone();}
  },2200);
}
function phoneInit(){
  $('phone').hidden=false;document.title='TOPS Host';$('manifest').href='host.webmanifest';
  phonePicker=new Picker({name:$('nameInput'),drawing:$('phoneDrawing'),colors:$('colours'),canvas:$('pickCanvas'),num:$('stepNum'),step:$('stepText'),message:$('regMsg'),retry:$('retryReg'),undo:$('undoStep'),cancel:$('cancelEdit'),title:$('regTitle'),
    submit:(p,edit)=>command(edit?'edit':'add',{player:p}),after:(p,edit)=>{if(!edit&&currentName()&&p.name===currentName()){queueIndex++;write('tops-name-index',queueIndex);}setNextName();updatePhone();}});
  phonePicker.update();setNextName();$('undoStep').onclick=()=>phonePicker.undo();$('cancelEdit').onclick=()=>{phonePicker.reset();setNextName();updatePhone()};
  $('namesBtn').onclick=()=>{$('namesBox').hidden=!$('namesBox').hidden;$('namesInput').value=chosenNames.slice(queueIndex).join('\n')};
  $('useNames').onclick=()=>{chosenNames=$('namesInput').value.split(/\r?\n/).map(n=>n.trim().slice(0,32)).filter(Boolean).slice(0,30);queueIndex=0;write('tops-name-queue',chosenNames);write('tops-name-index',0);setNextName();$('namesBox').hidden=true;};
  $('connectForm').onsubmit=e=>{e.preventDefault();connectPhone(normalizeRoom($('roomInput').value))};
  $('disconnect').onclick=async()=>{if(connected)await broadcast('leave',{phone:pb}).catch(()=>{});clearInterval(pairTimer);routeToken++;const ch=channel;channel=null;subscribed=false;connected=false;remoteBoard=null;if(ch)await client.removeChannel(ch).catch(()=>{});$('connectPanel').hidden=false;$('controller').hidden=true;setStatus($('phoneStatus'),'Not paired');msg($('connectMsg'),'Enter the code displayed on the smartboard.');};
  const perform=(action,data)=>command(action,data).then(()=>msg($('actionMsg'),'')).catch(e=>{msg($('actionMsg'),e.message,true);updatePhone()});
  $('hostArena').onchange=()=>perform('arena',{arena:$('hostArena').value});
  $('hostStart').onclick=()=>perform('start');$('hostPause').onclick=()=>perform(state.phase==='paused'?'resume':'pause');
  $('hostRestart').onclick=()=>perform('restart');$('hostEnd').onclick=()=>perform('end');$('hostSetup').onclick=()=>perform('setup');
  const code=normalizeRoom(params.get('room'));if(code.length===8)connectPhone(code);
}
if(isPhone)phoneInit();else boardInit();
if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('./sw.js?v=1.3.0').catch(()=>{});
})();


