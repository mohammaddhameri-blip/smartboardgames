'use strict';
/* Shared sketch studio: normalized image and compact physical silhouette. */
(() => {
const $=id=>document.getElementById(id), P=window.TopsPhysics, Photo=window.TopsPhoto;
const SIZE=384, canvas=$('drawCanvas'), ctx=canvas.getContext('2d',{willReadFrequently:true});
const palette=['#18222f','#e53935','#fd8b2e','#ffd630','#74bc25','#0aa16c','#11aacc','#225ed8','#793cd2','#e34bae','#ffffff'];
let color=palette[0],eraser=false,history=[],active=null,owner=null,epoch=0,acceptedPhoto=null;
const buttons=palette.map(c=>{let b=document.createElement('button');b.type='button';b.className='pen';b.style.background=c;b.setAttribute('aria-label','Pen '+c);b.onclick=()=>{color=c;eraser=false;update()};$('drawPalette').append(b);return b});
function status(s,error=false){$('drawMsg').textContent=s;$('drawMsg').classList.toggle('error',error)}
function snapshot(){history.push(ctx.getImageData(0,0,SIZE,SIZE));if(history.length>18)history.shift();update();}
function update(){buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(!eraser&&color===palette[i])));$('drawErase').setAttribute('aria-pressed',String(eraser));$('drawUndo').disabled=!history.length;$('drawClean').textContent=acceptedPhoto?'Edit photo':'Remove paper'}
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
// The existing canvas cleanup is still available to hand-drawn designs.
function cleanPaper(){const image=ctx.getImageData(0,0,SIZE,SIZE),a=image.data;for(let i=0;i<a.length;i+=4){const low=Math.min(a[i],a[i+1],a[i+2]),high=Math.max(a[i],a[i+1],a[i+2]);if(low>165&&high-low<48)a[i+3]=Math.round(a[i+3]*Math.max(0,Math.min(1,(238-low)/65)));}ctx.putImageData(image,0,0)}
$('drawClean').onclick=()=>{if(acceptedPhoto){openPhoto(acceptedPhoto.base,acceptedPhoto);return;}snapshot();cleanPaper();status('Paper removed. Undo to restore.')};

// Photo and upload use the same non-destructive editor for both devices.
const photoDialog=$('photoStudio'),pv=$('photoCanvas'),pc=pv.getContext('2d');
const filters={none:'none',contrast:'contrast(1.7) brightness(1.06)',bw:'grayscale(1) contrast(1.65)',vivid:'saturate(1.8) contrast(1.2)'};
let draft=null,photoPointer=null,previewFrame=0;
const createCanvas=(w,h)=>{const c=document.createElement('canvas');c.width=Math.max(1,Math.round(w));c.height=Math.max(1,Math.round(h));return c};
function scaled(source,max,filter='none'){
  const w=source.naturalWidth||source.width,h=source.naturalHeight||source.height,s=Math.min(1,max/Math.max(w,h));
  const out=createCanvas(w*s,h*s),c=out.getContext('2d',{willReadFrequently:true});
  if('filter' in c)c.filter=filters[filter]||'none';
  c.drawImage(source,0,0,out.width,out.height);
  if('filter' in c)c.filter='none';return out;
}
function rotated(base,angle){
  if(!angle)return base;
  const a=angle*Math.PI/180,co=Math.cos(a),si=Math.sin(a),w=base.width,h=base.height;
  const out=createCanvas(Math.ceil(Math.abs(w*co)+Math.abs(h*si)-1e-8),Math.ceil(Math.abs(w*si)+Math.abs(h*co)-1e-8)),c=out.getContext('2d');
  c.translate(out.width/2,out.height/2);c.rotate(a);c.drawImage(base,-w/2,-h/2);return out;
}
function photoStatus(message,error=false){$('photoMsg').textContent=message;$('photoMsg').classList.toggle('error',error)}
function cleanCanvas(source,strength,thicken=false){
  if(!strength)return source;
  const out=createCanvas(source.width,source.height),c=out.getContext('2d',{willReadFrequently:true});
  c.drawImage(source,0,0);const img=c.getImageData(0,0,out.width,out.height);
  let data=Photo.cleanPixels(img.data,out.width,out.height,strength);
  if(thicken)data=Photo.thickenInk(data,out.width,out.height);
  img.data.set(data);c.putImageData(img,0,0);return out;
}
function syncPhotoControls(){
  if(!draft)return;
  $('photoRotation').value=draft.angle;$('photoRotationValue').textContent=draft.angle+'°';
  $('photoCleanup').value=draft.strength;$('photoCleanupValue').textContent=draft.strength+'% · '+Photo.strengthLabel(draft.strength);
  $('photoBefore').setAttribute('aria-pressed',String(draft.before));$('photoBefore').textContent=draft.before?'Show after':'Show before';
  for(const button of $('photoFilters').querySelectorAll('button'))button.setAttribute('aria-pressed',String(button.dataset.filter===draft.filter));
}
function openPhoto(base,settings=null){
  const transparent=settings?.transparent??Photo.hasTransparency(base.getContext('2d',{willReadFrequently:true}).getImageData(0,0,base.width,base.height).data);
  draft={base,transparent,angle:settings?.angle||0,crop:settings?{...settings.crop}:Photo.fullCrop(),strength:settings?.strength??(transparent?0:55),filter:settings?.filter||'none',before:false,source:null,rawPreview:null,cleanPreview:null,frame:null};
  photoPointer=null;syncPhotoControls();
  photoStatus(transparent?'Transparent image detected. Background removal is off by default.':'Adjust the slider until only your sketch remains.');
  photoDialog.showModal();refreshPhoto();
}
function refreshPhoto(){
  if(!draft)return;
  if(!draft.source)draft.source=rotated(draft.base,draft.angle);
  if(!draft.rawPreview)draft.rawPreview=scaled(draft.source,680,draft.filter);
  if(!draft.before&&!draft.cleanPreview)draft.cleanPreview=cleanCanvas(draft.rawPreview,draft.strength);
  const image=draft.before?draft.rawPreview:draft.cleanPreview,f=Photo.fit(image.width,image.height,pv.width,pv.height);
  draft.frame=f;pc.clearRect(0,0,pv.width,pv.height);
  // Dark margins outside the image; transparent pixels show the checkerboard.
  pc.fillStyle='#111b26';pc.fillRect(0,0,pv.width,f.y);pc.fillRect(0,f.y+f.h,pv.width,pv.height-f.y-f.h);
  pc.fillRect(0,f.y,f.x,f.h);pc.fillRect(f.x+f.w,f.y,pv.width-f.x-f.w,f.h);
  pc.drawImage(image,f.x,f.y,f.w,f.h);drawCrop(f);
}
function drawCrop(f){
  const r=draft.crop,x=f.x+r.x*f.w,y=f.y+r.y*f.h,w=r.w*f.w,h=r.h*f.h;
  pc.fillStyle='#07101b99';
  pc.fillRect(f.x,f.y,f.w,y-f.y);pc.fillRect(f.x,y+h,f.w,f.y+f.h-y-h);
  pc.fillRect(f.x,y,x-f.x,h);pc.fillRect(x+w,y,f.x+f.w-x-w,h);
  pc.strokeStyle='#c4f26b';pc.lineWidth=2.5;pc.strokeRect(x,y,w,h);
  pc.fillStyle='#c4f26b';
  for(const [px,py] of [[x,y],[x+w,y],[x,y+h],[x+w,y+h]]){pc.fillRect(px-4,py-4,8,8);}
}
function queuePreview(){if(!previewFrame)previewFrame=requestAnimationFrame(()=>{previewFrame=0;refreshPhoto()})}
function invalidatePhoto(rotation=false){
  if(!draft)return;
  if(rotation)draft.source=null;
  draft.rawPreview=null;draft.cleanPreview=null;queuePreview();
}
function setPhotoRotation(v){
  if(!draft)return;const angle=((Math.round(v)+180)%360+360)%360-180;
  if(angle===draft.angle)return;
  draft.angle=angle;draft.crop=Photo.fullCrop();photoPointer=null;syncPhotoControls();invalidatePhoto(true);
}
$('photoRotation').oninput=e=>setPhotoRotation(Number(e.target.value));
$('photoRotateLeft').onclick=()=>{if(draft)setPhotoRotation(draft.angle-90)};
$('photoRotateRight').onclick=()=>{if(draft)setPhotoRotation(draft.angle+90)};
$('photoResetCrop').onclick=()=>{if(draft){draft.crop=Photo.fullCrop();photoPointer=null;queuePreview()}};
$('photoCleanup').oninput=e=>{if(!draft)return;draft.strength=Number(e.target.value);draft.before=false;draft.cleanPreview=null;syncPhotoControls();queuePreview()};
$('photoBefore').onclick=()=>{if(draft){draft.before=!draft.before;syncPhotoControls();queuePreview()}};
for(const button of $('photoFilters').querySelectorAll('button'))button.onclick=()=>{if(!draft)return;draft.filter=button.dataset.filter;syncPhotoControls();invalidatePhoto()};
function photoPoint(e){
  const rect=pv.getBoundingClientRect(),f=draft.frame,px=(e.clientX-rect.left)*pv.width/rect.width,py=(e.clientY-rect.top)*pv.height/rect.height;
  return {x:Math.max(0,Math.min(1,(px-f.x)/f.w)),y:Math.max(0,Math.min(1,(py-f.y)/f.h)),px,py};
}
pv.addEventListener('pointerdown',e=>{
  if(!draft?.frame||photoPointer)return;e.preventDefault();const p=photoPoint(e),r=draft.crop,f=draft.frame;
  if(p.px<f.x-10||p.px>f.x+f.w+10||p.py<f.y-10||p.py>f.y+f.h+10)return;
  let anchor=p;
  const corners=[[r.x,r.y,r.x+r.w,r.y+r.h],[r.x+r.w,r.y,r.x,r.y+r.h],[r.x,r.y+r.h,r.x+r.w,r.y],[r.x+r.w,r.y+r.h,r.x,r.y]];
  for(const [x,y,ax,ay] of corners)if(Math.hypot((p.x-x)*f.w,(p.y-y)*f.h)<15){anchor={x:ax,y:ay};break}
  photoPointer={id:e.pointerId,anchor,previous:{...r},moved:false};pv.setPointerCapture(e.pointerId);
});
pv.addEventListener('pointermove',e=>{
  if(!draft||photoPointer?.id!==e.pointerId)return;e.preventDefault();photoPointer.moved=true;
  draft.crop=Photo.selection(photoPointer.anchor,photoPoint(e));refreshPhoto();
});
function endPhotoPointer(e,cancel=false){
  if(!draft||photoPointer?.id!==e.pointerId)return;
  if(cancel||!photoPointer.moved||draft.crop.w<.035||draft.crop.h<.035)draft.crop=photoPointer.previous;
  photoPointer=null;refreshPhoto();
}
pv.addEventListener('pointerup',e=>endPhotoPointer(e));
pv.addEventListener('pointercancel',e=>endPhotoPointer(e,true));
pv.addEventListener('lostpointercapture',e=>endPhotoPointer(e,true));
function closePhoto(){draft=null;photoPointer=null;if(previewFrame)cancelAnimationFrame(previewFrame);previewFrame=0;if(photoDialog.open)photoDialog.close()}
$('photoClose').onclick=closePhoto;
photoDialog.addEventListener('close',()=>{if(!photoDialog.open){draft=null;photoPointer=null;if(previewFrame)cancelAnimationFrame(previewFrame);previewFrame=0}});
$('photoRetake').onclick=()=>{closePhoto();status('Choose Photo or Upload to select another picture.')};
$('photoApply').onclick=()=>{
  if(!draft||!owner)return;
  try{
    const source=draft.source||rotated(draft.base,draft.angle),raw=scaled(source,940,draft.filter);
    const cleaned=cleanCanvas(raw,draft.strength,!draft.transparent);
    const r=Photo.cropPixels(draft.crop,cleaned.width,cleaned.height),crop=createCanvas(r.w,r.h),cc=crop.getContext('2d',{willReadFrequently:true});
    cc.drawImage(cleaned,r.x,r.y,r.w,r.h,0,0,r.w,r.h);
    const bounds=Photo.inkBounds(cc.getImageData(0,0,r.w,r.h).data,r.w,r.h);
    if(!bounds){photoStatus('No sketch remains. Lower background removal or reset the crop.',true);return}
    const f=Photo.fit(bounds.w,bounds.h,SIZE-8,SIZE-8);
    // Nothing in the sketch is changed until Use cropped photo is pressed.
    snapshot();clear();ctx.drawImage(crop,bounds.x,bounds.y,bounds.w,bounds.h,f.x+4,f.y+4,f.w,f.h);
    acceptedPhoto={base:draft.base,transparent:draft.transparent,angle:draft.angle,crop:{...draft.crop},strength:draft.strength,filter:draft.filter};
    closePhoto();update();status('Photo ready. Edit photo, draw or erase if needed.');
  }catch(e){console.warn(e);photoStatus('Could not process this photo. Try another image.',true)}
};
async function loadPhoto(file){
  if(!file)return;const ticket=++epoch,url=URL.createObjectURL(file);
  try{
    const img=new Image();
    if(typeof img.decode==='function'){img.src=url;await img.decode()}
    else await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=reject;img.src=url});
    if(ticket!==epoch||!owner)return;
    const base=scaled(img,1400);openPhoto(base);
  }catch(e){if(ticket===epoch)status('Could not read this image. Try a JPG or PNG.',true)}
  finally{URL.revokeObjectURL(url)}
}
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
$('drawingStudio').addEventListener('close',()=>{epoch++;owner=null;active=null;acceptedPhoto=null;closePhoto()});
function open(drawing,save){
  const ticket=++epoch;owner=save;active=null;acceptedPhoto=null;history=[];eraser=false;color=palette[0];clear();update();status('Draw a closed outline from above, or photograph a sketch.');
  $('drawingStudio').showModal();
  if(drawing&&P.validDrawing(drawing)){let image=new Image();image.onload=()=>{if(ticket!==epoch||!owner||history.length)return;ctx.drawImage(image,0,0,SIZE,SIZE)};image.src=drawing;}
}
window.TopsDrawing={open};
})();


