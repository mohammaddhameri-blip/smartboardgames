'use strict';
/* Shared sketch studio: normalized image and compact physical silhouette. */
(() => {
const $=id=>document.getElementById(id), P=window.TopsPhysics;
const SIZE=384, canvas=$('drawCanvas'), ctx=canvas.getContext('2d',{willReadFrequently:true});
const palette=['#18222f','#e53935','#fd8b2e','#ffd630','#74bc25','#0aa16c','#11aacc','#225ed8','#793cd2','#e34bae','#ffffff'];
let color=palette[0],eraser=false,history=[],active=null,owner=null,epoch=0;
const buttons=palette.map(c=>{let b=document.createElement('button');b.type='button';b.className='pen';b.style.background=c;b.setAttribute('aria-label','Pen '+c);b.onclick=()=>{color=c;eraser=false;update()};$('drawPalette').append(b);return b});
function status(s,error=false){$('drawMsg').textContent=s;$('drawMsg').classList.toggle('error',error)}
function snapshot(){history.push(ctx.getImageData(0,0,SIZE,SIZE));if(history.length>18)history.shift();update();}
function update(){buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(!eraser&&color===palette[i])));$('drawErase').setAttribute('aria-pressed',String(eraser));$('drawUndo').disabled=!history.length}
function clear(){ctx.clearRect(0,0,SIZE,SIZE)}
function at(e){const r=canvas.getBoundingClientRect();return {x:(e.clientX-r.left)*SIZE/r.width,y:(e.clientY-r.top)*SIZE/r.height}}
function stroke(a,b){ctx.save();ctx.globalCompositeOperation=eraser?'destination-out':'source-over';ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=Number($('drawSize').value);ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);if(a.x===b.x&&a.y===b.y){ctx.arc(a.x,a.y,ctx.lineWidth/2,0,Math.PI*2);ctx.fill()}else ctx.stroke();ctx.restore()}
canvas.addEventListener('pointerdown',e=>{if(active!==null)return;e.preventDefault();snapshot();active=e.pointerId;canvas.setPointerCapture(e.pointerId);let a=at(e);canvas.last=a;stroke(a,a)});
canvas.addEventListener('pointermove',e=>{if(active!==e.pointerId)return;e.preventDefault();const a=at(e);stroke(canvas.last,a);canvas.last=a});
for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,e=>{if(active===e.pointerId)active=null});
$('drawErase').onclick=()=>{eraser=!eraser;update()};
$('drawUndo').onclick=()=>{if(history.length)ctx.putImageData(history.pop(),0,0);update()};
$('drawClear').onclick=()=>{snapshot();clear()};
function copy(){const c=document.createElement('canvas');c.width=c.height=SIZE;c.getContext('2d').drawImage(canvas,0,0);return c}
function transform(flip){snapshot();const c=copy();clear();ctx.save();ctx.translate(SIZE/2,SIZE/2);if(flip)ctx.scale(-1,1);else ctx.rotate(Math.PI/2);ctx.drawImage(c,-SIZE/2,-SIZE/2);ctx.restore()}
$('drawRotate').onclick=()=>transform(false);$('drawFlip').onclick=()=>transform(true);
// Remove near-white paper pixels with a soft luminance threshold; retain coloured ink.
function cleanPaper(){const image=ctx.getImageData(0,0,SIZE,SIZE),a=image.data;for(let i=0;i<a.length;i+=4){let low=Math.min(a[i],a[i+1],a[i+2]),high=Math.max(a[i],a[i+1],a[i+2]);if(low>165&&high-low<48){a[i+3]=Math.round(a[i+3]*Math.max(0,Math.min(1,(238-low)/65)));}}ctx.putImageData(image,0,0)}
$('drawClean').onclick=()=>{snapshot();cleanPaper();status('Paper removed. Undo to restore.')};
async function loadPhoto(file){if(!file)return;const ticket=++epoch;const url=URL.createObjectURL(file);
  try{const img=new Image();img.src=url;await img.decode();if(ticket!==epoch||!owner)return;snapshot();clear();const s=SIZE/Math.max(img.width,img.height);ctx.drawImage(img,(SIZE-img.width*s)/2,(SIZE-img.height*s)/2,img.width*s,img.height*s);cleanPaper();status('Photo ready. Rotate, flip or erase if needed.')}
  catch{if(ticket===epoch)status('Could not read this image. Try a JPG or PNG.',true)}finally{URL.revokeObjectURL(url)}}
for(const id of ['drawCamera','drawUpload'])$(id).onchange=e=>{loadPhoto(e.target.files[0]);e.target.value=''};
function encode(){
  const a=ctx.getImageData(0,0,SIZE,SIZE).data;let l=SIZE,t=SIZE,r=-1,b=-1,n=0;
  for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++){if(a[(y*SIZE+x)*4+3]>35){l=Math.min(l,x);t=Math.min(t,y);r=Math.max(r,x);b=Math.max(b,y);n++}}
  if(n<20)throw Error('Draw something or add a photo first.');
  // Normalize artwork without changing its aspect ratio or silhouette.
  const cx=(l+r+1)/2,cy=(t+b+1)/2;let far=1;
  for(let y=t;y<=b;y++)for(let x=l;x<=r;x++)if(a[(y*SIZE+x)*4+3]>0)far=Math.max(far,Math.hypot(x+.5-cx,y+.5-cy));
  for(const size of [128,112,96,80,64,48,40,32]){
    const out=document.createElement('canvas');out.width=out.height=size;const c=out.getContext('2d');const s=(size/2-2)/far;
    c.translate(size/2,size/2);c.scale(s,s);c.translate(-cx,-cy);c.drawImage(canvas,0,0);
    const shape=P.shapeFromPixels(c.getImageData(0,0,size,size).data,size,size);
    if(!shape)continue;
    for(const q of [.88,.7,.5,.32]){const data=out.toDataURL('image/webp',q);if(P.validDrawing(data))return {drawing:data,shape}}
    const png=out.toDataURL('image/png');if(P.validDrawing(png))return {drawing:png,shape};
  }
  throw Error('Drawing too detailed. Try a simpler sketch.');
}
$('drawSave').onclick=()=>{if(!owner)return;try{const image=encode();if(owner(image)!==false)$('drawingStudio').close()}catch(e){status(e.message,true)}};
$('drawClose').onclick=()=>$('drawingStudio').close();
$('drawingStudio').addEventListener('close',()=>{epoch++;owner=null;active=null});
function open(drawing,save){
  const ticket=++epoch;owner=save;active=null;history=[];eraser=false;color=palette[0];clear();update();status('Draw a closed outline from above, or photograph a sketch.');
  $('drawingStudio').showModal();
  if(drawing&&P.validDrawing(drawing)){let image=new Image();image.onload=()=>{if(ticket!==epoch||!owner||history.length)return;ctx.drawImage(image,0,0,SIZE,SIZE)};image.src=drawing;}
}
window.TopsDrawing={open};
})();

