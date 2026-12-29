/* Four-seat Oxford Game online rooms. The room creator is the authoritative game host. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  let socket = null, room = null, seat = null, isHost = false, applyingRemote = false;
  let latestVersion = 0, snapshotTimer = null, roomPlayers = [];
  const style = document.createElement('style');
  style.textContent = '#ox-online{position:fixed;inset:0;z-index:10000;background:#f8f5ee;color:#002147;display:none;align-items:center;justify-content:center;padding:18px;font-family:Inter,sans-serif}#ox-online .panel{width:min(440px,100%);background:white;border:1px solid #d8d1c3;border-radius:22px;padding:22px;box-shadow:0 20px 70px #00214730}#ox-online input{width:100%;padding:12px;border:1px solid #cbd5e1;border-radius:10px;margin:6px 0 12px}#ox-online button{padding:11px 14px;border-radius:11px;font-weight:700;font-size:12px}#ox-online .primary{background:#002147;color:white}#ox-online .muted{background:#e8edf3;color:#002147}#ox-online .status{font-size:12px;color:#475569;min-height:34px;margin:12px 0}';
  document.head.appendChild(style);
  const panel = document.createElement('div'); panel.id = 'ox-online';
  panel.innerHTML = `<div class="panel"><div style="font-family:Cinzel,serif;font-size:20px;font-weight:800">OXFORD ONLINE</div><p style="font-size:12px;color:#64748b;margin:4px 0 18px">Four players · private room · room code invitation</p><label style="font-size:11px;font-weight:700">YOUR NAME</label><input id="ox-online-name" maxlength="24" placeholder="Your name"><label style="font-size:11px;font-weight:700">ROOM CODE (leave blank to create)</label><input id="ox-online-code" maxlength="6" placeholder="e.g. A7K2Q9" style="text-transform:uppercase"><div class="status" id="ox-online-status">Create a room or enter a friend's room code.</div><div style="display:flex;gap:8px"><button class="primary" id="ox-online-connect" style="flex:1">CREATE / JOIN ROOM</button><button class="muted" id="ox-online-close">CLOSE</button></div><div id="ox-online-seats" style="font-size:12px;margin-top:16px"></div><button class="primary" id="ox-online-start" style="width:100%;margin-top:14px;display:none">START FOUR-PLAYER GAME</button></div>`;
  document.body.appendChild(panel);
  const status = msg => { $('ox-online-status').textContent = msg; };
  const show = () => { panel.style.display = 'flex'; };
  const hide = () => { panel.style.display = 'none'; };
  function code() { return Math.random().toString(36).slice(2,8).toUpperCase(); }
  function send(data) { if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(data)); }
  function renderSeats(players) {
    roomPlayers = players || [];
    $('ox-online-seats').innerHTML = '<b>ROOM ' + room + '</b><br>' + [0,1,2,3].map(i => { const p=players.find(x=>x.seat===i); return `${i+1}. ${p ? p.name + (p.seat===seat?' (you)':'') : '<span style="color:#94a3b8">Waiting for player…</span>'}`; }).join('<br>');
    $('ox-online-start').style.display = isHost && players.length>=2 && players.length<=4 ? 'block' : 'none';
$('ox-online-start').textContent = `START GAME (${players.length} PLAYERS)`;
  }
  function startSnapshotLoop() {
    clearInterval(snapshotTimer);
    snapshotTimer=setInterval(() => { if(!applyingRemote && window.OxfordGameTest?.engineState) send({type:'snapshot',version:++latestVersion,snapshot:window.OxfordEngineState.serialize(window.OxfordGameTest.engineState.capture())}); },350);
  }
  function connect() {
    const name = ($('ox-online-name').value || 'Player').trim().slice(0,24);
    room = ($('ox-online-code').value || code()).toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6);
    if (room.length < 4) { status('Room codes must contain at least four characters.'); return; }
    const base = window.OXFORD_MULTIPLAYER_URL || 'wss://YOUR-WORKER.your-subdomain.workers.dev';
    if (base.includes('YOUR-WORKER')) { status('Hosting is not configured yet. Deploy the Cloudflare Worker and set OXFORD_MULTIPLAYER_URL in multiplayer.js.'); return; }
    const url = new URL(base); url.searchParams.set('room',room); url.searchParams.set('name',name);
    socket = new WebSocket(url.toString()); status('Connecting…');
    socket.onopen = () => status('Connected. Waiting for room details…');
    socket.onmessage = ev => {
      const msg = JSON.parse(ev.data);
      if (msg.type==='welcome') { seat=msg.seat; isHost=msg.host; status(isHost?'You created the room. Invite 1–3 other players.':'Joined room. Waiting for the host.'); renderSeats(msg.players); if(isHost) startSnapshotLoop(); }
      if (msg.type==='players') { renderSeats(msg.players); if(msg.players.length===4) status('All four players are connected.'); }
      if (msg.type==='action' && isHost) {
        try { if (msg.seat !== window.OxfordGameTest.engineState.capture().fields.currentIdx) return; if (msg.station) window.OxfordGameTest.handleStationClick(msg.station); else if (msg.button) $(msg.button)?.click(); } catch(err) { console.error('Remote action rejected',err); }
      }
      if (msg.type==='snapshot' && !isHost && msg.version>latestVersion) {
        latestVersion=msg.version;
        try { applyingRemote=true; window.OxfordGameTest.engineState.restore(window.OxfordEngineState.deserialize(msg.snapshot)); }
        catch(err) { console.error('Online state update failed',err); status('Could not apply game update: '+err.message); }
        finally { applyingRemote=false; }
      }
      if (msg.type==='start') status('Game started. Your turn is controlled from your device.');
      if (msg.type==='error') status(msg.message);
    };
    socket.onclose = () => { status('Disconnected. Reopen the online panel to reconnect.'); clearInterval(snapshotTimer); };
    socket.onerror = () => status('Connection failed. Check the deployed Worker URL and try again.');
  }
  $('ox-online-connect').onclick = connect;
  $('ox-online-close').onclick = hide;
  $('btn-online-multiplayer')?.addEventListener('click', show);
  $('ox-online-start').onclick = () => {
    if (!isHost) return;
    window.__oxfordOnlineStarting = true;
    const roster = roomPlayers.slice().sort((a,b)=>a.seat-b.seat).map((p,i)=>({name:p.name || `Player ${i+1}`,type:'human'}));
if (roster.length < 2 || roster.length > 4) {
  status('A game needs 2–4 connected players.');
  return;
}
    window.__oxfordOnlineRoster = roster;
    send({type:'start'});
    hide();
    try { window.OxfordGameTest.startOnlineMatch(roster); } catch(e) { status('Could not start game: '+e.message); console.error(e); return; }
    setTimeout(()=>{ if(window.OxfordGameTest?.engineState) send({type:'snapshot',version:++latestVersion,snapshot:window.OxfordEngineState.serialize(window.OxfordGameTest.engineState.capture())}); },500);
  };
  // Non-host clients send semantic clicks to the host. The host alone advances the engine.
  document.addEventListener('click', e => {
    if (!socket || applyingRemote || socket.readyState!==WebSocket.OPEN) return;
    const station=e.target.closest?.('[data-sid]');
    const button=e.target.closest?.('button[id]');
    if (!station && !button) return;
    const current=window.OxfordGameTest?.engineState?.capture?.();
    if (!current || current.fields.phase === 'WELCOME' || panel.style.display === 'flex') return;
    if (current.fields.players?.[current.fields.currentIdx]?.id!==seat) { e.preventDefault(); e.stopImmediatePropagation(); return; }
    if (isHost) return;
    e.preventDefault(); e.stopImmediatePropagation();
    send(station?{type:'action',seat,station:station.getAttribute('data-sid')}:{type:'action',seat,button:button.id});
  },true);
  window.addEventListener('beforeunload',()=>{try{socket?.close();}catch(_){}});
})();
