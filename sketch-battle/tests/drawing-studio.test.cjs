"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const studio=require("../drawing-studio.js");
const rect={kind:"shape",type:"square",color:"#3a86db",x:300,y:250,w:160,h:100,angle:0,sides:5};
test("opposite-corner anchor stays fixed during independent shape resizing",()=>{
 const old=studio.cornersFor(rect,"shape");
 const next=studio.resizeShape(rect,2,{x:450,y:330});
 assert.equal(next.w,230);assert.equal(next.h,130);
 assert.deepEqual(studio.cornersFor(next,"shape")[0],old[0]);
 const rotated={...rect,angle:Math.PI/3},cs=studio.cornersFor(rotated,"shape");
 const after=studio.resizeShape(rotated,2,{x:cs[2].x+25,y:cs[2].y+50});
 assert.ok(Math.abs(studio.cornersFor(after,"shape")[0].x-cs[0].x)<1e-8);
 assert.ok(Math.abs(studio.cornersFor(after,"shape")[0].y-cs[0].y)<1e-8);
});
test("weapon handles change reach and width independently, keeping the mount fixed",()=>{
 const start={type:"drill",x:300,y:250,angle:-90,size:1,widthScale:1,lengthScale:1};
 const a=studio.resizeWeapon(start,1,{x:330,y:225});
 assert.equal(a.widthScale,2);assert.equal(a.lengthScale,.5);assert.equal(a.x,300);assert.equal(a.y,250);
 const b=studio.resizeWeapon(start,1,{x:310,y:150});
 assert.equal(b.widthScale,2/3);assert.equal(b.lengthScale,2);
 const rotated={...start,angle:0};
 const c=studio.resizeWeapon(rotated,1,{x:400,y:280});
 assert.equal(c.widthScale,2);assert.equal(c.lengthScale,2);
});
test("connected mask retains inward corners and actual area; disconnected pieces have one collision envelope",()=>{
 const w=10,h=10,outside=new Uint8Array(w*h).fill(1);
 for(let y=1;y<9;y++)for(let x=1;x<9;x++)if(x<4||y>5)outside[y*w+x]=0;
 const a=studio.maskGeometry(outside,w,h,4);
 assert.equal(a.bodyArea,(8*3+5*3)*16);
 assert.equal(a.outline.length,6);
 assert.ok(a.outline.some(p=>p.x===16&&p.y===24));
 assert.ok(a.bodyCenter.x<20);
 outside[2*w+7]=0;
 const b=studio.maskGeometry(outside,w,h,4);
 assert.equal(b.bodyArea,a.bodyArea+16);
 assert.ok(b.outline.length>=3);
});
test("editable art serializes safely and legacy outlines become solid editable layers",()=>{
 const orig=[rect,{kind:"pen",color:"#123456",width:8,points:[{x:2,y:3},{x:5,y:6}]},{kind:"erase",width:10,points:[{x:10,y:20}]}];
 const saved=studio.cleanArt(JSON.parse(JSON.stringify(orig)));
 assert.deepEqual(saved[0],rect);assert.deepEqual(saved[1],orig[1]);assert.equal(saved[2].kind,"erase");
 assert.equal(studio.cleanArt(null),null);
 assert.deepEqual(studio.cleanArt([]),[]);
 const art=studio.fromOutline([{x:100,y:100},{x:300,y:100},{x:300,y:400},{x:100,y:400}],"#3a86db");
 assert.equal(art[0].w,200);assert.equal(art[0].h,300);assert.equal(art[0].type,"outline");
 const bad=studio.cleanArt([{...rect,w:99999,h:0,color:"evil",angle:NaN}])[0];
 assert.equal(bad.w,800);assert.equal(bad.h,8);assert.equal(bad.color,"#1a2e44");
});
