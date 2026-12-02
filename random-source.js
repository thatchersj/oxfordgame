/* Deterministic, forkable random streams for The Oxford Game.
 * No dependency on Math.random; consumers receive explicit stream objects.
 * This is simulation/gameplay randomness, not cryptographic randomness.
 */
(function (root) {
  'use strict';

  const STREAM_NAMES = Object.freeze(['deal', 'hazard', 'dice', 'ai', 'benchmark', 'belief', 'search', 'rollout']);

  function entropySeed() {
    try {
      const words = new Uint32Array(1);
      root.crypto.getRandomValues(words);
      return words[0] >>> 0;
    } catch (_) {
      const perf = root.performance && typeof root.performance.now === 'function' ? root.performance.now() : 0;
      return (Date.now() ^ Math.floor(perf * 1000) ^ 0x9e3779b9) >>> 0;
    }
  }

  function hashSeed(seed, label) {
    let h = (seed >>> 0) ^ 2166136261;
    for (let i = 0; i < label.length; i++) {
      h ^= label.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0 || 0x6d2b79f5;
  }

  function createStream(seed, initialDraws = 0) {
    let state = seed >>> 0;
    if (!state) state = 0x6d2b79f5;
    let draws = Number.isSafeInteger(initialDraws) && initialDraws >= 0 ? initialDraws : 0;
    function nextFloat() {
      // Mulberry32: compact and deterministic; not intended for cryptography.
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      draws++;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    return Object.freeze({
      nextFloat,
      nextInt(maxExclusive) {
        if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) throw new RangeError('maxExclusive must be a positive integer');
        return Math.floor(nextFloat() * maxExclusive);
      },
      getDrawCount: () => draws,
      getState: () => state,
      clone: () => createStream(state, draws),
      fork(label) { return createStream(hashSeed(state, String(label))); }
    });
  }

  function createStreams(seedOrSnapshot) {
    const isSnapshot = !!seedOrSnapshot && typeof seedOrSnapshot === 'object' && seedOrSnapshot.states;
    const rootSeed = isSnapshot ? (seedOrSnapshot.seed >>> 0)
      : (Number.isFinite(seedOrSnapshot) ? (seedOrSnapshot >>> 0) : entropySeed());
    const streams = {};
    for (const name of STREAM_NAMES) {
      const restoredState = isSnapshot && Number.isFinite(seedOrSnapshot.states[name])
        ? seedOrSnapshot.states[name] : hashSeed(rootSeed, name);
      const restoredDraws = isSnapshot && seedOrSnapshot.drawCounts
        ? seedOrSnapshot.drawCounts[name] : 0;
      streams[name] = createStream(restoredState, restoredDraws);
    }
    return Object.freeze({
      seed: rootSeed,
      streams,
      get(name) {
        if (!streams[name]) throw new Error(`Unknown random stream: ${name}`);
        return streams[name];
      },
      snapshot() {
        const states = {};
        const drawCounts = {};
        for (const name of STREAM_NAMES) {
          states[name] = streams[name].getState();
          drawCounts[name] = streams[name].getDrawCount();
        }
        return Object.freeze({ seed: rootSeed, states: Object.freeze(states), drawCounts: Object.freeze(drawCounts) });
      },
      clone() { return createStreams(this.snapshot()); }
    });
  }

  root.OxfordRandom = Object.freeze({ algorithm: 'mulberry32-v1', STREAM_NAMES, createStream, createStreams });
})(typeof window !== 'undefined' ? window : globalThis);
