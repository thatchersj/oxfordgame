/* Serializable, independent copies of the Oxford Game's simulation state.
 * Presentation state, browser timers and callback closures are deliberately excluded.
 */
(function (root) {
  'use strict';

  const SCHEMA = 'oxford-game-engine-state';
  const VERSION = 1;
  const STATE_FIELDS = Object.freeze([
    'phase', 'players', 'currentIdx', 'blockers', 'initialBlockersLeft',
    'hazardDeck', 'hazardDiscard', 'publicHazardHistory', 'publicHazardCycleDraws', 'publicTurnCounts', 'dieRoll', 'reachableMoves',
    'pendingMoveOption', 'graduateSelection', 'gdsSelection', 'furthestSelection',
    'pendingHazard', 'pendingBotHazardSummary', 'directSelection',
    'blockerMovesLeft', 'blockerActorId', 'blockerSequence',
    'blockerSequenceCounter', 'blockerForbiddenStationId', 'pickedUpBlocker',
    'reopeningFromSix', 'beaconStationId', 'actionLog', 'botTurnLogs',
    'telemetryHistory', 'finishOrder', 'pendingArrival', 'pendingTurnSkipAcknowledgement',
    'pendingTeleportQueue', 'pendingTeleportMoverId'
  ]);

  function cloneValue(value, seen = new WeakMap()) {
    if (value === null || typeof value !== 'object') {
      if (typeof value === 'function' || typeof value === 'symbol' || typeof value === 'bigint') {
        throw new TypeError(`Engine state contains unsupported ${typeof value} value`);
      }
      return value;
    }
    if (seen.has(value)) return seen.get(value);
    if (value instanceof Date) return new Date(value.getTime());
    if (value instanceof Set) {
      const out = new Set(); seen.set(value, out);
      value.forEach(item => out.add(cloneValue(item, seen)));
      return out;
    }
    if (value instanceof Map) {
      const out = new Map(); seen.set(value, out);
      value.forEach((v, k) => out.set(cloneValue(k, seen), cloneValue(v, seen)));
      return out;
    }
    if (ArrayBuffer.isView(value)) return new value.constructor(value);
    if (value instanceof ArrayBuffer) return value.slice(0);
    const out = Array.isArray(value) ? [] : {};
    seen.set(value, out);
    Object.keys(value).forEach(key => { out[key] = cloneValue(value[key], seen); });
    return out;
  }

  function capture(state) {
    if (!state || typeof state !== 'object') throw new TypeError('A live engine state object is required');
    const fields = {};
    STATE_FIELDS.forEach(key => { fields[key] = cloneValue(state[key]); });
    fields.blockers = new Set(state.blockers || []);
    fields.players = cloneValue(state.players || []);
    const random = state.randomSources;
    if (!random || typeof random.snapshot !== 'function') throw new TypeError('Engine random sources are unavailable');
    return { schema: SCHEMA, version: VERSION, fields, random: cloneValue(random.snapshot()) };
  }

  function clone(snapshot) {
    validate(snapshot);
    return cloneValue(snapshot);
  }

  function validate(snapshot) {
    if (!snapshot || snapshot.schema !== SCHEMA || snapshot.version !== VERSION ||
        !snapshot.fields || typeof snapshot.fields !== 'object' || !snapshot.random) {
      throw new TypeError('Invalid or unsupported Oxford engine-state snapshot');
    }
  }

  function encode(value, seen = new WeakSet()) {
    if (value === undefined) return { $type: 'Undefined' };
    if (value === null || typeof value !== 'object') return value;
    if (seen.has(value)) throw new TypeError('Engine state snapshots cannot contain circular references');
    seen.add(value);
    let out;
    if (value instanceof Set) out = { $type: 'Set', values: Array.from(value, v => encode(v, seen)) };
    else if (value instanceof Map) out = { $type: 'Map', entries: Array.from(value, ([k, v]) => [encode(k, seen), encode(v, seen)]) };
    else if (value instanceof Date) out = { $type: 'Date', value: value.toISOString() };
    else if (Array.isArray(value)) out = value.map(v => encode(v, seen));
    else if (ArrayBuffer.isView(value)) out = { $type: value.constructor.name, values: Array.from(value) };
    else if (value instanceof ArrayBuffer) out = { $type: 'ArrayBuffer', values: Array.from(new Uint8Array(value)) };
    else {
      out = {};
      Object.keys(value).forEach(key => { out[key] = encode(value[key], seen); });
    }
    seen.delete(value);
    return out;
  }

  function decode(value) {
    if (value === null || typeof value !== 'object') return value;
    if (Array.isArray(value)) return value.map(decode);
    if (value.$type === 'Undefined') return undefined;
    if (value.$type === 'Set') return new Set((value.values || []).map(decode));
    if (value.$type === 'Map') return new Map((value.entries || []).map(([k, v]) => [decode(k), decode(v)]));
    if (value.$type === 'Date') return new Date(value.value);
    if (value.$type === 'ArrayBuffer') return new Uint8Array(value.values || []).buffer;
    const typed = { Uint8Array, Uint8ClampedArray, Int8Array, Uint16Array, Int16Array, Uint32Array, Int32Array, Float32Array, Float64Array };
    if (typed[value.$type]) return new typed[value.$type](value.values || []);
    const out = {};
    Object.keys(value).forEach(key => { out[key] = decode(value[key]); });
    return out;
  }

  function serialize(snapshot) {
    validate(snapshot);
    return JSON.stringify(encode(snapshot));
  }

  function deserialize(serialized) {
    if (typeof serialized !== 'string') throw new TypeError('Serialized engine state must be a string');
    const parsed = decode(JSON.parse(serialized));
    validate(parsed);
    return parsed;
  }

  root.OxfordEngineState = Object.freeze({ SCHEMA, VERSION, STATE_FIELDS, cloneValue, capture, clone, validate, serialize, deserialize });
})(typeof window !== 'undefined' ? window : globalThis);
