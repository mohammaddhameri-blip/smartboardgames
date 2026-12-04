const assert=require('node:assert/strict');
const Photo=require('../photo.js');
const w=120,h=90,data=new Uint8ClampedArray(w*h*4),idx=(x,y)=>(y*w+x)*4;
// Gray paper with a gradual shadow, dark pencil, faint pencil and coloured ink.
for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=idx(x,y),v=Math.round(230-80*x/w);data.set([v,v,v,255],i);
}
function rect(x0,y0,x1,y1,rgb){for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)data.set([...rgb,255],idx(x,y))}
rect(10,10,55,13,[25,25,25]);rect(60,22,95,25,[125,125,125]);rect(40,40,90,62,[35,35,35]);
rect(10,65,60,70,[230,32,35]);rect(70,70,95,75,[240,210,55]);
const original=new Uint8ClampedArray(data),off=Photo.cleanPixels(data,w,h,0),gentle=Photo.cleanPixels(data,w,h,20),balanced=Photo.cleanPixels(data,w,h,55),strong=Photo.cleanPixels(data,w,h,100);
assert.deepEqual(off,original,'off returns unmodified photo');
assert.deepEqual(data,original,'original is never mutated');
const alpha=(a,x,y)=>a[idx(x,y)+3];
for(const [x,y] of [[5,5],[110,40]])assert(alpha(balanced,x,y)<=5,'paper and soft shadow removed');
for(const [x,y] of [[30,11],[65,50],[30,67],[82,72]])assert(alpha(balanced,x,y)>220,'dark/color ink retained');
assert(alpha(gentle,75,23)>alpha(balanced,75,23)&&alpha(balanced,75,23)>alpha(strong,75,23),'slider recovers faint ink');
for(let i=3;i<data.length;i+=4){assert(gentle[i]>=balanced[i]&&balanced[i]>=strong[i],'cleanup monotonically increases')}
assert.deepEqual(Photo.cleanPixels(data,w,h,20),gentle,'lowering slider restores exactly');
assert(!Photo.hasTransparency(original));
const transparent=new Uint8ClampedArray(original);for(let i=3;i<transparent.length/3;i+=4)transparent[i]=0;
assert(Photo.hasTransparency(transparent));
const result=Photo.cleanPixels(transparent,w,h,55);for(let i=3;i<data.length;i+=4)assert(result[i]<=transparent[i],'existing transparency preserved');
assert(Photo.inkBounds(new Uint8ClampedArray(16*16*4),16,16)===null);
assert(Photo.inkBounds(balanced,w,h).w<w,'auto-trim removes empty margins');
const thick=Photo.thickenInk(balanced,w,h);assert(alpha(thick,30,9)>alpha(balanced,30,9),'thin strokes strengthened');
assert.deepEqual(Photo.selection({x:.8,y:.9},{x:.2,y:.1}),{x:.2,y:.1,w:.6000000000000001,h:.8});
assert.deepEqual(Photo.cropPixels({x:.25,y:.25,w:.5,h:.5},400,200),{x:100,y:50,w:200,h:100});
assert.deepEqual(Photo.cropPixels(Photo.fullCrop(),400,200),{x:0,y:0,w:400,h:200});
assert.deepEqual(Photo.fit(600,300,560,420),{x:0,y:70,w:560,h:280});
assert.deepEqual(Photo.fit(300,600,560,420),{x:175,y:0,w:210,h:420});
console.log('Photo crop, adaptive cleanup, adjustable threshold, transparency, ink and fit tests passed.');
