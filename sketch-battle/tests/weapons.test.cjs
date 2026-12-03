"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const base=path.join(__dirname,"..");
const html=fs.readFileSync(path.join(base,"index.html"),"utf8");
const layout=require(path.join(base,"multibot-layout.js"));
function section(start,end){const a=html.indexOf(start),b=html.indexOf(end,a);assert.ok(a>=0&&b>a);return html.slice(a,b)}
function setup(){
 const elements=new Map();
 const $=id=>{if(!elements.has(id))elements.set(id,{textContent:"",value:"",classList:{toggle(){}},setAttribute(){},style:{}});return elements.get(id)};
 const saved=new Map();
 const context=vm.createContext({$,document:{querySelectorAll:()=>[]},localStorage:{setItem:(k,v)=>saved.set(k,v)},message(){},
  render(){},chooseTool(){},photoLoaded(){},renderExtraArenaBots(){},view:"workshop",W:800,H:500,
  KEY:"draft",ROSTER:"roster",colors:["#7fb4c9"],draft:null,activeWeapon:0,roster:[],
  clamp:(x,a,b)=>Math.max(a,Math.min(b,x)),dist:(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),
  BOWL:{cx:400,cy:250,r:220,gravity:158,drag:.105,restitution:.53},arenaObstacles:[],
  duel:{bots:[],remain:90,duration:90,clock:0,running:true,debris:[],sparks:[],hits:{},eliminations:[]},
  rotTo:(a,b,max)=>a+Math.max(-max,Math.min(max,Math.atan2(Math.sin(b-a),Math.cos(b-a))))
 });
 vm.runInContext(section("const defaultBot=()=>","let draft=defaultBot()")+
  section("function point(p){","function message(t,kind)")+
  section("function bounds(poly){","function paintBackground(c)")+
  section('for(let i=0;i<2;i++)$("weaponSlot"+(i+1)).onclick=','$("botName").oninput=')+
  section("function fighter(bot,x","function arenaBackground(){")+
  "\ndraft=defaultBot();",context);
 return {c:context,$,saved};
}
const clone=v=>JSON.parse(JSON.stringify(v));
function make(c,type="drill",size=1,angle=-90){
 const bot=vm.runInContext("defaultBot()",c);
 bot.weapons=[{type,x:400,y:250,angle,size}];
 const f=c.fighter(bot,400,0,0,0,90);
 f.mid={x:400,y:250};f.y=250;return f;
}
function target(c,x,y){const f=make(c);f.x=x;f.y=y;f.radius=20;return f}
test("old saves migrate without losing type, mount or angle; imports enforce at most two weapons and safe sizes",()=>{
 const {c}=setup();const b=clone(c.draft);delete b.weapons;
 b.weapon={type:"hammer",x:333,y:250,angle:0};
 const migrated=c.cleanBot(b);
 assert.deepEqual(clone(migrated.weapons),[{...b.weapon,size:1,slot:0,widthScale:1,lengthScale:1}]);
 const repaired=c.cleanBot({...b,weapons:[{...b.weapon,size:9},{...b.weapon,size:.1},{type:"slasher"}]});
 assert.deepEqual(clone(repaired.weapons.map(w=>w.size)),[2,.5]);
});
test("Workshop controls equip, independently resize and rotate, persist, and remove weapon two",()=>{
 const {c,$,saved}=setup();const old=clone(c.draft.weapons[0]);
 $("addWeapon").onclick();$("addWeapon").onclick();
 assert.equal(c.draft.weapons.length,2);
 assert.equal(c.allWeaponsOK(),true);
 $("weaponSize").oninput({target:{value:"175"}});
 $("weaponAngle").oninput({target:{value:"0"}});
 assert.deepEqual(clone(c.draft.weapons[0]),old);
 assert.equal(c.draft.weapons[1].size,1.75);
 assert.equal(JSON.parse(saved.get("draft")).weapons[1].angle,0);
 $("weaponSlot1").onclick();$("weaponSize").oninput({target:{value:"50"}});
 assert.equal(c.draft.weapons[0].size,.5);
 assert.equal(c.draft.weapons[1].size,1.75);
 // Different mounts are required, but choosing the same type is allowed.
 Object.assign(c.draft.weapons[1],c.draft.weapons[0]);
 assert.equal(c.allWeaponsOK(),false);
 $("weaponSlot2").onclick();$("removeWeapon").onclick();
 assert.equal(c.draft.weapons.length,1);$("removeWeapon").onclick();
 assert.equal(c.draft.weapons.length,0);assert.equal(c.allWeaponsOK(),true);
});
test("every type has greater physical reach when sized up, scaled with the arena bot size",()=>{
 const {c}=setup();
 for(const type of ["drill","hammer","slasher"]){
  const f=make(c,type),w=f.bot.weapons[0];
  const enemy=target(c,400,202);
  assert.equal(c.weaponContact(f,w,enemy),null,type+" standard weapon must miss");
  w.size=2;
  assert.ok(c.weaponContact(f,w,enemy),type+" larger weapon must reach");
  enemy.y=150;assert.equal(c.weaponContact(f,w,enemy),null,type+" does not have unlimited reach");
  f.scale=.12;enemy.radius=6;enemy.y=235.6;w.size=1;
  assert.equal(c.weaponContact(f,w,enemy),null,type+" shrinks in a crowded arena");
  w.size=2;assert.ok(c.weaponContact(f,w,enemy),type+" retains size multiplier in a crowded arena");
 }
});
test("two weapons have separate target directions, animation, cooldown, damage and detachment",()=>{
 const {c}=setup();
 const f=make(c,"slasher");
 f.bot.weapons.push({type:"slasher",x:400,y:250,angle:90,size:1});
 f.weaponStates.push({...f.weaponStates[0]});
 const north=target(c,400,220),south=target(c,400,280);
 c.updateWeaponAnimation(f,[f,north,south],.01);
 assert.ok(north.body<100&&south.body<100);
 assert.equal(f.weaponStates[0].cd,.72);assert.equal(f.weaponStates[1].cd,.72);
 assert.ok(f.weaponStates.every(w=>w.spin>0));
 // Disable weapon 1; weapon 2 continues to attack with its own state.
 f.weaponStates[0].health=0;f.weaponStates[1].cd=0;
 const n=north.body,s=south.body;
 c.updateWeaponAnimation(f,[f,north,south],.01);
 assert.equal(north.body,n);assert.ok(south.body<s);
 const two=make(c,"drill");
 two.bot.weapons=[{type:"drill",x:400,y:164,angle:-90,size:1},{type:"hammer",x:400,y:355,angle:90,size:1}];
 two.weaponStates.push({...two.weaponStates[0]});two.weaponStates[0].health=1;
 c.hitDamage(two,null,10,c.mountPoint(two,two.bot.weapons[0]),"bot");
 assert.equal(two.weaponStates[0].health,0);assert.equal(two.weaponStates[1].health,100);
 assert.equal(c.duel.debris.at(-1).type,"weapon");
});
test("hammer strikes animate separately and an out-of-range hammer does no damage",()=>{
 const {c}=setup();const f=make(c,"hammer",2),enemy=target(c,400,200);
 for(let i=0;i<50;i++)c.updateWeaponAnimation(f,[f,enemy],.01);
 assert.ok(enemy.body<100);assert.ok(f.weaponStates[0].hammerFired);
 const miss=make(c,"hammer"),far=target(c,400,130);
 for(let i=0;i<100;i++)c.updateWeaponAnimation(miss,[miss,far],.01);
 assert.equal(far.body,100);
});
test("real two-weapon combat engine stays finite with 30 bots",()=>{
 const {c}=setup(),n=30,scale=layout.scaleForCount(n);
 c.duel.bots=layout.layout(n).map((pos,i)=>{
  const b=vm.runInContext("defaultBot()",c);b.id="p"+i;b.name=b.id;
  b.weapons.push({type:i%2?"hammer":"slasher",x:400,y:355,angle:90,size:2});
  const f=c.fighter(b,pos.x,0,i,pos.angle,90);
  f.y=pos.y;f.scale*=scale;f.radius*=scale;c.launchFighter(f);return f;
 });
 for(let i=0;i<450&&c.duel.running;i++)c.stepDuel(1/90);
 for(const f of c.duel.bots){
  assert.ok([f.x,f.y,f.vx,f.vy,f.body,f.score].every(Number.isFinite));
  assert.ok(f.weaponStates.every(w=>Number.isFinite(w.health)&&Number.isFinite(w.spin)));
 }
 assert.ok(c.duel.hits.weapon>0,"weapons actually hit in crowded battles");
});
test("precision controls address weapon two rather than overwriting weapon one",()=>{
 const {c}=setup(),elements=new Map(),buttons=[{dataset:{sbDir:"1,0"}}];
 const option={disabled:true};
 const $=id=>{if(!elements.has(id))elements.set(id,{value:id==="sbTarget"?"weapon0":id==="sbStep"?"5":"",querySelector:()=>option,addEventListener(){}});return elements.get(id)};
 c.$("addWeapon").onclick();
 const context=vm.createContext({$,document:{activeElement:null},precision:{querySelectorAll:()=>buttons},
  api:{getDraft:()=>clone(c.draft),moveEquipment(kind,i,x,y){const p=kind==="weapon"?c.draft.weapons[i]:c.draft.wheels[i];Object.assign(p,{x,y})}}
 });
 const script=fs.readFileSync(path.join(base,"classroom.js"),"utf8");
 vm.runInContext(script.slice(script.indexOf("function targetPoint("),script.indexOf('$("sbAuto").onclick=')),context);
 $("sbTarget").value="weapon1";context.refreshPrecision();
 assert.equal(option.disabled,false);
 const first=clone(c.draft.weapons[0]),second=clone(c.draft.weapons[1]);
 buttons[0].onclick();
 assert.deepEqual(clone(c.draft.weapons[0]),first);assert.equal(c.draft.weapons[1].x,second.x+5);
 c.draft.weapons.pop();context.refreshPrecision();
 assert.equal(option.disabled,true);assert.equal($("sbTarget").value,"weapon0");
});

test("weapon width and length change independently, with matching physical range, mass and damage",()=>{
 const {c}=setup(),f=make(c,"drill"),w=f.bot.weapons[0],enemy=target(c,400,210);
 w.widthScale=2;w.lengthScale=.5;
 assert.equal(c.weaponContact(f,w,enemy),null,"a wider drill does not automatically grow longer");
 w.lengthScale=2;assert.ok(c.weaponContact(f,w,enemy));
 const short={...w,widthScale:1,lengthScale:1},long={...w,widthScale:2,lengthScale:2};
 assert.ok(c.weaponMass(long)>c.weaponMass(short));assert.ok(c.weaponImpact(long)>c.weaponImpact(short));
 const bot=vm.runInContext("defaultBot()",c),bare={...bot,weapons:[]};
 const heavy={...bot,weapons:[long]};
 const u=c.fighter(bare,400,0,0,0,90),v=c.fighter(heavy,400,0,0,0,90);
 assert.ok(v.mass>u.mass);assert.ok(v.speed<u.speed);assert.ok(v.turn<u.turn);
 assert.ok(Number.isFinite(c.battleScore(u)));
});
test("empty and second-slot-only saves survive reload and remain valid combatants",()=>{
 const {c}=setup(),b=clone(c.draft);
 b.weapons=[];let restored=c.cleanBot(b);
 assert.equal(restored.weapons.length,0);
 const bare=c.fighter(restored,400,0,0,0,90);assert.equal(bare.weaponStates.length,0);
 assert.ok(Number.isFinite(c.battleScore(bare)));
 c.updateWeaponAnimation(bare,[bare],.1);
 b.weapons=[{type:"hammer",slot:1,x:400,y:355,angle:90,widthScale:.7,lengthScale:1.8}];
 restored=c.cleanBot(b);
 assert.equal(restored.weapons[0].slot,1);assert.equal(restored.weapons[0].widthScale,.7);assert.equal(restored.weapons[0].lengthScale,1.8);
});
