/* Oxford Game multiplayer room relay. Durable Object is authoritative for lobby,
 * membership, readiness, reconnect grace and host election. The game host remains
 * authoritative for game rules; snapshots are transferred on host migration. */
const MAX_HUMANS = 4, MAX_PLAYERS = 6, GRACE_MS = 15000;
const cleanName = v => String(v || 'Player').trim().slice(0, 24) || 'Player';
const validCode = v => /^[A-Z0-9]{4,6}$/.test(v);

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/health') return new Response('Oxford multiplayer room service is running.');
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('WebSocket upgrade required.', {status:426});
    const room = (url.searchParams.get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!validCode(room)) return new Response('Invalid room code.', {status:400});
    return env.OXFORD_ROOMS.get(env.OXFORD_ROOMS.idFromName(room)).fetch(request);
  }
};

export class OxfordRoom {
  constructor(ctx) {
    this.ctx = ctx; this.sockets = new Map(); this.state = null;
    this.ready = this.load();
  }
  async load() {
    this.state = await this.ctx.storage.get('room') || {
      phase:'lobby', room:null, gameName:'Oxford Game', players:[], hostId:null, nextSeat:0,
      snapshot:null, version:0, hostGraceUntil:null, paused:false
    };
  }
  async save() { await this.ctx.storage.put('room', this.state); }
  connected(id) { for (const [ws,p] of this.sockets) if (p.id===id) return ws; return null; }
  send(ws,msg) { try { ws?.send(JSON.stringify(msg)); } catch (_) {} }
  broadcast(msg) { for (const ws of this.sockets.keys()) this.send(ws,msg); }
  publicState() {
    return {room:this.state.room, gameName:this.state.gameName, phase:this.state.phase, hostId:this.state.hostId,
      paused:this.state.paused, players:this.state.players.map(p=>({id:p.id,seat:p.seat,name:p.name,type:p.type,
        connected:!!this.connected(p.id),ready:!!p.ready,host:p.id===this.state.hostId,status:p.status||'active'}))};
  }
  publish() { this.broadcast({type:'lobby', state:this.publicState()}); }
  async fetch(request) {
    await this.ready;
    const url = new URL(request.url), name=cleanName(url.searchParams.get('name'));
    const token=(url.searchParams.get('token')||'').slice(0,100);
    const pair=new WebSocketPair(), [client,server]=Object.values(pair);
    let player = token ? this.state.players.find(p=>p.token===token) : null;
    if (player?.status==='disconnected' && player.disconnectedAt && Date.now()-player.disconnectedAt>=GRACE_MS) {
      await this.alarm();
      player=this.state.players.find(p=>p.token===token) || null;
    }
    if (player && player.status==='inactive') return new Response('This player is inactive and cannot rejoin this match.',{status:409});
    if (player && this.connected(player.id)) return new Response('This player is already connected.',{status:409});
    if (!player) {
      if (this.state.phase!=='lobby') return new Response('This game has already started.',{status:409});
      if (this.state.players.filter(p=>p.type==='human').length>=MAX_HUMANS) return new Response('This room already has four human players.',{status:409});
      const id='h'+crypto.randomUUID().replace(/-/g,'').slice(0,12);
      player={id,seat:this.state.nextSeat++,name,type:'human',token:crypto.randomUUID(),ready:false,status:'active'};
      if (!this.state.hostId) this.state.hostId=id;
      this.state.players.push(player);
    } else {
      player.name=name || player.name; player.status='active'; player.disconnectedAt=null;
    }
    server.accept(); this.sockets.set(server,{id:player.id});
    this.send(server,{type:'welcome',id:player.id,token:player.token,state:this.publicState(),snapshot:this.state.snapshot,version:this.state.version});
    this.publish(); await this.save();
    server.addEventListener('message',ev=>this.onMessage(server,ev));
    const close=()=>this.onClose(server);
    server.addEventListener('close',close); server.addEventListener('error',close);
    return new Response(null,{status:101,webSocket:client});
  }
  async onMessage(ws,ev) {
    await this.ready;
    let m; try {m=JSON.parse(ev.data);} catch {return;}
    const conn=this.sockets.get(ws); if(!conn)return;
    const actor=this.state.players.find(p=>p.id===conn.id); if(!actor)return;
    const host=actor.id===this.state.hostId;
    if(m.type==='gameName' && host && this.state.phase==='lobby') { this.state.gameName=cleanName(m.name); this.publish(); }
    else if(m.type==='rename' && this.state.phase==='lobby') { actor.name=cleanName(m.name); this.publish(); }
    else if(m.type==='ready' && this.state.phase==='lobby' && !host) { actor.ready=!!m.ready; this.publish(); }
    else if(m.type==='addBot' && host && this.state.phase==='lobby') {
      if(this.state.players.length>=MAX_PLAYERS){this.send(ws,{type:'error',message:'The game supports at most six players.'});return;}
      const type=['easy','medium','hard'].includes(m.difficulty)?m.difficulty:'medium';
      this.state.players.push({id:'b'+crypto.randomUUID().slice(0,8),seat:this.state.nextSeat++,name:cleanName(m.name||`Bot ${this.state.players.filter(p=>p.type!=='human').length+1}`),type,ready:true,status:'active'}); this.state.players.forEach((p,i)=>p.seat=i); this.state.nextSeat=this.state.players.length; this.publish();
    } else if(m.type==='removeBot' && host && this.state.phase==='lobby') {
      this.state.players=this.state.players.filter(p=>p.id!==m.id || p.type==='human'); this.state.players.forEach((p,i)=>p.seat=i); this.state.nextSeat=this.state.players.length; this.publish();
    } else if(m.type==='start' && host && this.state.phase==='lobby') {
      const humans=this.state.players.filter(p=>p.type==='human');
      if(this.state.players.length<2||this.state.players.length>MAX_PLAYERS||humans.some(p=>p.id!==this.state.hostId&&!p.ready)) {
        this.send(ws,{type:'error',message:'At least two players are required, and every connected guest must be Matriculated.'});return;
      }
      this.state.phase='game'; this.state.players.forEach(p=>{if(p.type==='human')p.ready=true;});
      const roster=this.state.players.map(p=>({id:p.id,name:p.name,type:p.type==='human'?'human':p.type,seat:p.seat}));
      this.broadcast({type:'start',roster,hostId:this.state.hostId,gameName:this.state.gameName}); this.publish();
    } else if(m.type==='snapshot' && host && this.state.phase==='game' && typeof m.snapshot==='string' && m.snapshot.length<500000) {
      this.state.snapshot=m.snapshot; this.state.version=Math.max(this.state.version+1,Number(m.version)||0);
      this.broadcast({type:'snapshot',version:this.state.version,snapshot:m.snapshot});
    } else if(m.type==='action' && this.state.phase==='game' && !host && actor.status==='active') {
      if (this.state.paused) return;
      this.send(this.connected(this.state.hostId),{type:'action',seat:actor.seat,playerId:actor.id,station:m.station,button:m.button,action:m.action});
    } else if(m.type==='hostResume' && host && this.state.paused) {
      this.state.paused=false; this.state.hostGraceUntil=null; await this.ctx.storage.deleteAlarm();
      this.broadcast({type:'resume',hostId:this.state.hostId,snapshot:this.state.snapshot,version:this.state.version});
    }
    await this.save();
  }
  async onClose(ws) {
    await this.ready;
    const c=this.sockets.get(ws); if(!c)return; this.sockets.delete(ws);
    const p=this.state.players.find(x=>x.id===c.id); if(!p)return;
    if(this.state.phase==='lobby') {
      this.state.players=this.state.players.filter(x=>x.id!==p.id);
      if(p.id===this.state.hostId)this.state.hostId=this.state.players.find(x=>x.type==='human')?.id||null;
      this.state.players.forEach((x,i)=>{x.seat=i;}); this.state.nextSeat=this.state.players.length;
    } else {
      p.status='disconnected'; p.disconnectedAt=Date.now(); p.ready=false;
      if(p.id===this.state.hostId){this.state.paused=true;this.state.hostGraceUntil=Date.now()+GRACE_MS;}
      await this.ctx.storage.setAlarm(Date.now()+GRACE_MS);
    }
    this.publish(); await this.save();
  }
  async alarm() {
    await this.ready; const now=Date.now();
    for(const p of this.state.players) if(p.status==='disconnected'&&p.disconnectedAt&&now-p.disconnectedAt>=GRACE_MS) {
      if(p.id===this.state.hostId) continue;
      p.status='inactive'; p.disconnectedAt=null;
      this.broadcast({type:'playerInactive',playerId:p.id,seat:p.seat});
    }
    if(this.state.paused&&this.state.hostGraceUntil&&now>=this.state.hostGraceUntil) {
      const next=this.state.players.find(p=>p.type==='human'&&p.id!==this.state.hostId&&p.status==='active'&&this.connected(p.id));
      if(next){const oldHost=this.state.players.find(p=>p.id===this.state.hostId);if(oldHost){oldHost.status='inactive';oldHost.disconnectedAt=null;this.broadcast({type:'playerInactive',playerId:oldHost.id,seat:oldHost.seat});}this.state.hostId=next.id;this.state.paused=false;this.state.hostGraceUntil=null;this.broadcast({type:'hostChanged',hostId:next.id,snapshot:this.state.snapshot,version:this.state.version});}
      else {this.state.hostGraceUntil=now+GRACE_MS;await this.ctx.storage.setAlarm(this.state.hostGraceUntil);}
    }
    const pending=this.state.players.some(p=>p.status==='disconnected'&&p.disconnectedAt);
    if(pending&&!this.state.hostGraceUntil) await this.ctx.storage.setAlarm(now+GRACE_MS);
    else if(!pending&&!this.state.paused) await this.ctx.storage.deleteAlarm();
    this.publish(); await this.save();
  }
}
