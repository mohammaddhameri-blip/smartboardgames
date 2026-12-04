/* Sketch-photo tools shared by the smartboard and phone host.
   Adaptive contrast/chroma cleanup follows Sketch Rally's paper-removal approach. */
(function(root,factory){const api=factory();if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.TopsPhoto=api;})(typeof globalThis!=='undefined'?globalThis:this,()=>{
'use strict';
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const fullCrop=()=>({x:0,y:0,w:1,h:1});
function selection(a,b){return {x:clamp(Math.min(a.x,b.x)),y:clamp(Math.min(a.y,b.y)),w:clamp(Math.abs(clamp(a.x)-clamp(b.x))),h:clamp(Math.abs(clamp(a.y)-clamp(b.y)))}}
function cropPixels(c,w,h){
  const x=Math.min(w-1,Math.floor(clamp(c.x)*w)),y=Math.min(h-1,Math.floor(clamp(c.y)*h));
  const r=Math.max(x+1,Math.min(w,Math.ceil(clamp(c.x+c.w)*w))),b=Math.max(y+1,Math.min(h,Math.ceil(clamp(c.y+c.h)*h)));
  return {x,y,w:r-x,h:b-y};
}
function fit(w,h,maxW,maxH){const scale=Math.min(maxW/w,maxH/h);const fw=w*scale,fh=h*scale;return {x:(maxW-fw)/2,y:(maxH-fh)/2,w:fw,h:fh};}
function strengthLabel(v){return v===0?'Off':v<35?'Gentle':v<75?'Balanced':'Strong';}
function hasTransparency(data){let samples=0,transparent=0;const stride=Math.max(4,Math.floor(data.length/8000/4)*4);
  for(let i=3;i<data.length;i+=stride){samples++;if(data[i]<230)transparent++;}
  return transparent>samples*.01;
}
/* Non-destructive: always take the original filtered RGBA image as input.
   Integral images estimate local paper brightness, including in uneven light.
   High-chroma colours and near-black interiors are retained independently. */
function cleanPixels(src,w,h,strength=55){
  strength=clamp(Number(strength)||0,0,100);const out=new Uint8ClampedArray(src);
  if(strength===0)return out;
  const stride=w+1,lum=new Float32Array(w*h),sum=new Float64Array((w+1)*(h+1)),weight=new Float64Array(sum.length);
  for(let y=0;y<h;y++){let l=0,a=0;for(let x=0;x<w;x++){
    const k=y*w+x,i=k*4,v=.2126*src[i]+.7152*src[i+1]+.0722*src[i+2],alpha=src[i+3]/255;lum[k]=v;l+=v*alpha;a+=alpha;
    const index=(y+1)*stride+x+1;sum[index]=sum[index-stride]+l;weight[index]=weight[index-stride]+a;
  }}
  const radius=Math.max(6,Math.round(Math.min(w,h)*.045));
  const contrastCutoff=5+strength*.36,chromaCutoff=15+strength*.38,darkCutoff=158-strength*.68;
  const mix=Math.min(1,strength/20),contrastSoft=38;
  for(let y=0;y<h;y++){
    const y0=Math.max(0,y-radius),y1=Math.min(h,y+radius+1);
    for(let x=0;x<w;x++){
      const k=y*w+x,i=k*4;if(!src[i+3])continue;
      const x0=Math.max(0,x-radius),x1=Math.min(w,x+radius+1);
      const a=y1*stride+x1,b=y0*stride+x1,c=y1*stride+x0,d=y0*stride+x0;
      const count=weight[a]-weight[b]-weight[c]+weight[d];
      const average=count>1e-6?(sum[a]-sum[b]-sum[c]+sum[d])/count:lum[k];
      const chroma=Math.max(src[i],src[i+1],src[i+2])-Math.min(src[i],src[i+1],src[i+2]);
      const local=clamp((average-lum[k]-contrastCutoff)/contrastSoft);
      const coloured=clamp((chroma-chromaCutoff)/78)*clamp((252-lum[k])/40);
      const dark=clamp((darkCutoff-lum[k])/55);
      let keep=Math.max(local,coloured,dark);if(keep<.035)keep=0;
      out[i+3]=Math.round(src[i+3]*(1-mix+mix*keep));
    }
  }
  return out;
}
/* Strengthen very thin dark pencil outlines before fitting to the studio.
   Do not use this for an already-transparent image or cleanup=Off. */
function thickenInk(src,w,h){
  const out=new Uint8ClampedArray(src);
  for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
    const i=(y*w+x)*4;if(src[i+3]<100)continue;
    const lum=.2126*src[i]+.7152*src[i+1]+.0722*src[i+2];if(lum>155)continue;
    for(const j of [i-4,i+4,i-w*4,i+w*4]){
      const alpha=Math.round(src[i+3]*.65);if(out[j+3]>=alpha)continue;
      out[j]=src[i];out[j+1]=src[i+1];out[j+2]=src[i+2];out[j+3]=alpha;
    }
  }
  return out;
}
function inkBounds(src,w,h,threshold=42,minInk=20){
  let x0=w,y0=h,x1=-1,y1=-1,n=0;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(src[(y*w+x)*4+3]>threshold){
    x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);n++;
  }
  if(n<minInk)return null;
  const pad=Math.max(1,Math.round(Math.min(w,h)*.018)),x=Math.max(0,x0-pad),y=Math.max(0,y0-pad);
  return {x,y,w:Math.min(w,x1+pad+1)-x,h:Math.min(h,y1+pad+1)-y};
}
return {fullCrop,selection,cropPixels,fit,strengthLabel,hasTransparency,cleanPixels,thickenInk,inkBounds};
});
