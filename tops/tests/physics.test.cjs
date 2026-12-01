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

// Sketches are optional, bounded image data and do not change battle mechanics.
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
console.log('Custom sketch validation, 30-player state budget and equal physics passed.');
