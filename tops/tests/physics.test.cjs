const assert=require('node:assert/strict');
const P=require('../physics.js');
function grid(n,arena){
 const arr=[];
 for(let ring of [.64,.38,.84,.15])for(let j=0;j<24&&arr.length<n;j++){
   let a=j*Math.PI/12,x=Math.cos(a)*ring,y=Math.sin(a)*ring;
   if(P.validSpawn(x,y,arr,arena))continue;
   arr.push({id:String(arr.length),name:'Player '+(arr.length+1),color:P.PALETTE[arr.length%P.PALETTE.length],x,y,angle:a+Math.PI*.5});
 }
 assert.equal(arr.length,n);
 return arr;
}
for(const arena of Object.keys(P.ARENAS)){
 for(const count of [2,10,30]){
  const players=grid(count,arena),battle=new P.Battle(players,arena);
  assert.equal(battle.remaining,count);
  for(let i=0;i<80/P.DT+10&&!battle.done;i++)battle.step();
  assert(battle.done);
  assert.equal(battle.results.length,count);
  assert.equal(battle.results[0].rank,1);
  assert(battle.results.every(p=>Number.isFinite(p.time)));
  assert(battle.tops.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&Number.isFinite(p.spin)));
  assert.equal(new Set(battle.results.map(p=>p.id)).size,count);
  assert(battle.results.every((p,i,a)=>i===0||p.rank>=a[i-1].rank));
  console.log(arena,count,'players:',battle.time.toFixed(1),'seconds',battle.results.filter(p=>p.rank===1).map(p=>p.name).join(','));
 }
}
assert(P.validSpawn(1.1,0,[],'bowl'));
assert(P.validSpawn(-.37,.02,[],'obstacle'));
assert(P.validSpawn(0,0,[{x:0,y:0,id:'0'}],'bowl'));
assert(P.validatePlayer({name:'',color:P.PALETTE[0],angle:0,x:0,y:0},[],'bowl'));
const a=new P.Battle([{id:'1',name:'A',color:P.PALETTE[0],x:-.15,y:0,angle:0},{id:'2',name:'B',color:P.PALETTE[1],x:.15,y:0,angle:Math.PI}],'knockout');
for(let i=0;i<30;i++)a.step();
assert(a.tops[0].vx<0&&a.tops[1].vx>0,'equal-mass head-on rebound');
assert(Math.abs(a.tops[0].spin-a.tops[1].spin)<1e-7,'symmetric spin loss');
console.log('All physics tests passed.');

// Legacy sketches with no usable silhouette safely fall back to a standard top.
const artwork='data:image/webp;base64,UklGRg==';
assert(P.validDrawing(null));
assert(P.validDrawing(artwork));
assert(P.validDrawing('data:image/png;base64,YQ=='));
assert(!P.validDrawing('data:image/svg+xml;base64,YQ=='));
assert(!P.validDrawing('https://example.com/image.png'));
assert(!P.validDrawing('data:image/webp;base64,'+'A'.repeat(P.DRAWING_MAX)));
assert(!P.validDrawing({}));
const standard=grid(30,'bowl'),custom=standard.map(p=>({...p,drawing:artwork}));
assert(custom.every(p=>!P.validatePlayer(p,custom,'bowl',p.id)));
assert(P.validatePlayer({...custom[0],drawing:'bad'},custom,'bowl',custom[0].id));
const originalBattle=new P.Battle(standard),sketchBattle=new P.Battle(custom);
for(let i=0;i<80/P.DT+10&&!originalBattle.done;i++){originalBattle.step();sketchBattle.step();}
assert.deepEqual(sketchBattle.results,originalBattle.results);
assert(sketchBattle.tops.every(p=>p.drawing===artwork));
assert(JSON.stringify({players:custom.map(p=>({...p,drawing:'data:image/webp;base64,'+'A'.repeat(5476)}))}).length<180000);
console.log('Custom sketch validation, 30-player state budget and legacy fallback passed.');


// Draw synthetic alpha silhouettes, including closed outlines such as pupil sketches.
function mask(fn,outline=false){
  const n=128, data=new Uint8ClampedArray(n*n*4);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const xx=(x+.5-n/2)/60,yy=(y+.5-n/2)/60,r=Math.hypot(xx,yy),limit=fn(Math.atan2(yy,xx));
    if(r<=limit&&(!outline||r>=limit-.045))data[(y*n+x)*4+3]=255;
  }
  return P.shapeFromPixels(data,n,n);
}
const circle=mask(()=>1),ring=mask(()=>1,true),star=mask(a=>.75+.25*Math.cos(5*a)),uneven=mask(a=>.60+.40*Math.cos(a));
const hex=mask(a=>Math.cos(Math.PI/6)/Math.cos((((a+Math.PI/6)%(Math.PI/3))+(Math.PI/3))%(Math.PI/3)-Math.PI/6));
for(const shape of [circle,ring,star,hex,uneven])assert(P.validShape(shape));
assert(ring.area>.9,'closed drawn outline represents a solid body');
assert(star.balance<.03&&hex.balance<.03,'symmetric designs stay balanced');
assert(uneven.balance>.25,'off-centre mass detected');
assert(P.shapeStats(star,1,.077).edge>P.shapeStats(hex,1,.077).edge+.4);
assert(!P.validShape({...star,profile:[NaN]}));
assert(!P.validShape({...star,area:Infinity}));
assert(P.validatePlayer({...standard[0],size:5},standard,'bowl',standard[0].id));
function design(i,shape,size=1){return {id:String(i),name:'P'+i,color:P.PALETTE[i],x:0,y:0,angle:0,drawing:artwork,shape,size};}
function contact(shape){
  const battle=new P.Battle([design(0,shape),design(1,circle)]);
  const [a,b]=battle.tops;a.x=-.06;b.x=.06;a.vx=.7;b.vx=-.7;a.vy=b.vy=0;
  const momentum=a.mass*a.vx+b.mass*b.vx;
  const totalEnergy=()=>[a,b].reduce((e,p)=>e+.5*p.mass*(p.vx*p.vx+p.vy*p.vy)+.5*p.inertia*(p.spin*p.omega0)**2,0);
  const before=totalEnergy();battle.collide(a,b,P.DT);
  assert(Math.abs(a.mass*a.vx+b.mass*b.vx-momentum)<1e-9,'collision conserves linear momentum');
  assert(totalEnergy()<before,'collision does not create energy');
  return [a,b];
}
const [roundSelf,roundOther]=contact(circle),[sharpSelf,sharpOther]=contact(star);
assert(sharpOther.vx>roundOther.vx*2,'pointed top pushes opponent harder');
assert(sharpOther.spin<roundOther.spin,'pointed top inflicts more damage');
assert(sharpSelf.spin<roundSelf.spin,'pointed top spends its own spin');
const mixed=new P.Battle([design(0,circle,.8),design(1,circle,1.2),design(2,uneven),design(3,star)]);
assert(mixed.tops[0].mass<mixed.tops[1].mass&&mixed.tops[0].r<mixed.tops[1].r);
assert(mixed.tops[0].vx>mixed.tops[1].vx,'lighter top launches faster for equal launch energy');
assert(mixed.tops[2].wobble>mixed.tops[3].wobble+.15);
assert(P.radialAt(mixed.tops[3],0)>P.radialAt(mixed.tops[3],Math.PI/5),'rotating silhouette has tips and valleys');
const zoom=new P.Battle([design(0,circle),design(1,circle)]);
const tile=P.ZOOM_CARDS[0],z=zoom.tops[0];z.x=tile.x;z.y=tile.y;z.vx=0;z.vy=-.6;z.spin=.6;
zoom.zoom(z);const boostedSpin=z.spin;
assert(Math.abs(Math.atan2(z.vy,z.vx)-tile.angle)<1e-8);
assert(Math.hypot(z.vx,z.vy)>.6&&z.spin>.6);
assert(zoom.impacts.some(e=>e.kind==='boost'));
zoom.time=1;zoom.zoom(z);assert.equal(z.spin,boostedSpin,'no repeated boost while standing on tile');
z.x=0;z.y=0;zoom.zoom(z);z.x=tile.x;z.y=tile.y;zoom.zoom(z);
assert(z.spin>boostedSpin&&z.spin<=1.42,'re-entry boosts, with a spin cap');
for(const arena of Object.keys(P.ARENAS)){
  const players=grid(30,arena).map((p,i)=>({...p,drawing:artwork,shape:[circle,star,hex,uneven][i%4],size:[.8,1,1.2][i%3]}));
  const b=new P.Battle(players,arena);
  for(let i=0;i<80/P.DT+2&&!b.done;i++){
    b.step();
    assert(b.tops.every(p=>[p.x,p.y,p.spin,p.vx,p.vy,p.rotation].every(Number.isFinite)));
    assert(b.impacts.length<=150);
  }
  assert.equal(b.results.length,30);
}
const shaped=custom.map(p=>({...p,drawing:'data:image/webp;base64,'+'A'.repeat(5476),shape:star,size:1.2}));
assert(JSON.stringify({players:shaped}).length<195000,'30-player packet remains compact');
console.log('Shape, size, energy, wobble, directional zoom and mixed 30-player tests passed.');
