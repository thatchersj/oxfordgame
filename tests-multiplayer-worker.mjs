import fs from 'node:fs';
import assert from 'node:assert/strict';
const src=fs.readFileSync(new URL('./worker.js',import.meta.url),'utf8');
const mod=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));
class Storage { constructor(){this.data=new Map();this.alarmAt=null;} async get(k){return this.data.get(k)} async put(k,v){this.data.set(k,structuredClone(v))} async setAlarm(t){this.alarmAt=t} async deleteAlarm(){this.alarmAt=null;} }
class WS { constructor(){this.sent=[];this.listeners={};} accept(){} send(s){this.sent.push(JSON.parse(s))} addEventListener(k,f){this.listeners[k]=f} }
const storage=new Storage(), room=new mod.OxfordRoom({storage}); await room.ready;
const host=new WS(), guest=new WS();
room.state.room='ABCD';
room.state.players=[{id:'h1',seat:0,name:'Host',type:'human',token:'t1',ready:false,status:'active'},{id:'h2',seat:1,name:'Guest',type:'human',token:'t2',ready:false,status:'active'}]; room.state.hostId='h1'; room.sockets.set(host,{id:'h1'}); room.sockets.set(guest,{id:'h2'});
await room.onMessage(host,{data:JSON.stringify({type:'start'})}); assert.equal(host.sent.at(-1).type,'error','host cannot start before guest ready');
await room.onMessage(guest,{data:JSON.stringify({type:'ready',ready:true})}); assert.equal(room.state.players[1].ready,true);
await room.onMessage(host,{data:JSON.stringify({type:'addBot',name:'Bot A',difficulty:'hard'})}); assert.equal(room.state.players.length,3); assert.equal(room.state.players[2].type,'hard');
await room.onMessage(guest,{data:JSON.stringify({type:'addBot',name:'Cheat'})}); assert.equal(room.state.players.length,3,'guest cannot add bots');
await room.onMessage(host,{data:JSON.stringify({type:'start'})}); assert.equal(room.state.phase,'game'); assert.equal(host.sent.at(-1).type,'lobby'); const startMessage=host.sent.find(m=>m.type==='start'); assert.ok(startMessage); assert.deepEqual(startMessage.roster.map(p=>p.id),['h1','h2','b'+room.state.players[2].id.slice(1)]); assert.equal(startMessage.hostId,'h1');
await room.onMessage(guest,{data:JSON.stringify({type:'action',action:'roll'})}); const forwardedRoll=host.sent.findLast(m=>m.type==='action'); assert.equal(forwardedRoll?.action,'roll','Worker forwards semantic guest dice-roll action'); assert.equal(forwardedRoll?.seat,1);
await room.onMessage(host,{data:JSON.stringify({type:'snapshot',version:1,snapshot:'snapshot-v1'})}); assert.equal(room.state.snapshot,'snapshot-v1');
await room.onClose(guest); assert.equal(room.state.players[1].status,'disconnected'); assert.ok(storage.alarmAt);
room.state.players[1].disconnectedAt=Date.now()-16000; await room.alarm(); assert.equal(room.state.players[1].status,'inactive');
console.log('PASS worker lobby readiness, bot permission, start validation, snapshot and inactive timeout');
const storage2=new Storage(), room2=new mod.OxfordRoom({storage:storage2}); await room2.ready;
const h=new WS(), g=new WS(); room2.state={room:'WXYZ',phase:'lobby',gameName:'Test',players:[{id:'host',seat:0,name:'H',type:'human',token:'h',ready:false,status:'active'},{id:'guest',seat:1,name:'G',type:'human',token:'g',ready:false,status:'active'}],hostId:'host',nextSeat:2,snapshot:null,version:0,hostGraceUntil:null,paused:false};room2.sockets.set(h,{id:'host'});room2.sockets.set(g,{id:'guest'});
await room2.onClose(g); assert.equal(room2.state.players.length,1,'pregame disconnect releases seat'); assert.equal(room2.state.players[0].id,'host');
const storage3=new Storage(), room3=new mod.OxfordRoom({storage:storage3}); await room3.ready;
const old=new WS(), successor=new WS();room3.state={room:'MIGR',phase:'game',gameName:'Test',players:[{id:'old',seat:0,name:'Old host',type:'human',token:'o',ready:true,status:'disconnected',disconnectedAt:Date.now()-16000},{id:'new',seat:1,name:'Next host',type:'human',token:'n',ready:true,status:'active'}],hostId:'old',nextSeat:2,snapshot:'latest-state',version:7,hostGraceUntil:Date.now()-1,paused:true};room3.sockets.set(successor,{id:'new'});
await room3.alarm();assert.equal(room3.state.hostId,'new','connected human is promoted after host grace');assert.equal(room3.state.paused,false);assert.ok(successor.sent.some(m=>m.type==='hostChanged'&&m.snapshot==='latest-state'&&m.version===7));
console.log('PASS pregame seat release and 15-second host migration with snapshot transfer');
