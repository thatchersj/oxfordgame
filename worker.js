export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/health') return new Response('Oxford multiplayer room service is running.');
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('WebSocket upgrade required.', { status: 426 });
    const room = (url.searchParams.get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const name = (url.searchParams.get('name') || 'Player').slice(0, 24);
    if (room.length < 4 || room.length > 6) return new Response('Invalid room code.', { status: 400 });
    const id = env.OXFORD_ROOMS.idFromName(room);
    return env.OXFORD_ROOMS.get(id).fetch(request, { headers: { 'x-room': room, 'x-player-name': name } });
  }
};

export class OxfordRoom {
  constructor(ctx) { this.ctx = ctx; this.sockets = new Map(); this.host = null; this.nextSeat = 0; this.version = 0; this.latestSnapshot = null; }
  players() { return [...this.sockets.entries()].map(([ws, p]) => ({ seat: p.seat, name: p.name, host: ws === this.host })); }
  broadcast(message) { const data = JSON.stringify(message); for (const ws of this.sockets.keys()) { try { ws.send(data); } catch (_) {} } }
  async fetch(request) {
    const pair = new WebSocketPair(); const [client, server] = Object.values(pair);
    const name = request.headers.get('x-player-name') || 'Player';
    if (this.nextSeat >= 4) return new Response('This room already has four players.', { status: 409 });
    const seat = this.nextSeat++;
    server.accept(); this.sockets.set(server, { seat, name });
    if (!this.host) this.host = server;
    server.send(JSON.stringify({ type: 'welcome', seat, host: server === this.host, players: this.players() }));
    this.broadcast({ type: 'players', players: this.players() });
    if (this.latestSnapshot && server !== this.host) server.send(JSON.stringify({ type: 'snapshot', version: this.version, snapshot: this.latestSnapshot }));
    server.addEventListener('message', event => {
      let msg; try { msg = JSON.parse(event.data); } catch (_) { return; }
      if (msg.type === 'snapshot' && server === this.host && typeof msg.snapshot === 'string' && msg.snapshot.length < 500000) {
        this.version = Math.max(this.version + 1, Number(msg.version) || 0); this.latestSnapshot = msg.snapshot;
        this.broadcast({ type: 'snapshot', version: this.version, snapshot: msg.snapshot });
      } else if (msg.type === 'action' && Number.isInteger(msg.seat) && msg.seat === seat && server !== this.host) {
        this.host?.send(JSON.stringify({ type: 'action', seat, station: msg.station, button: msg.button }));
      } else if (msg.type === 'start' && server === this.host) this.broadcast({ type: 'start' });
    });
    const close = () => {
      this.sockets.delete(server);
      if (server === this.host) { this.host = this.sockets.keys().next().value || null; }
      this.broadcast({ type: 'players', players: this.players() });
    };
    server.addEventListener('close', close); server.addEventListener('error', close);
    return new Response(null, { status: 101, webSocket: client });
  }
}
