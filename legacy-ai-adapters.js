/* Adapters that expose the actual production Easy/Medium/Hard move selector
 * to the pure simulation runner. The selector is evaluated through the
 * developer test seam, against a redacted snapshot and an isolated RNG copy.
 * This deliberately adapts move selection only; other decision classes retain
 * the simulator's explicit default/supplied-decision behaviour.
 */
(function (root) {
  'use strict';
  const TYPES = Object.freeze(['easy', 'medium', 'hard']);
  function createPolicy(type) {
    if (!TYPES.includes(type)) throw new Error(`Unknown legacy Oxford AI tier: ${type}`);
    const policy = function (decisionType, observation, options, snapshot) {
      if (decisionType !== 'move') return undefined;
      const seam = root.OxfordGameTest;
      if (!seam || typeof seam.evaluateProductionAIMoveFromSnapshot !== 'function') {
        throw new Error('Production AI adapter requires the Oxford test harness (?test=1).');
      }
      const active = observation.fields.players[observation.fields.currentIdx];
      // Defence in depth: the trusted production selector receives a snapshot
      // with every opponent's unvisited destination identifiers removed.
      const safeSnapshot = root.OxfordEngineState.clone(snapshot);
      safeSnapshot.fields.players.forEach(player => {
        if (player.id !== active.id) player.souvenirs = (player.souvenirs || []).map(item => ({ visited: !!item.visited }));
      });
      const result = seam.evaluateProductionAIMoveFromSnapshot(safeSnapshot, options.moves, type, active.id);
      return { __oxfordDecision: true, value: result.move, random: result.random };
    };
    Object.defineProperty(policy, 'policyName', { value: `legacy-${type}` });
    return policy;
  }
  function createPolicies() {
    return Object.freeze(Object.fromEntries(TYPES.map(type => [type, createPolicy(type)])));
  }
  root.OxfordLegacyAIAdapters = Object.freeze({ TYPES, createPolicy, createPolicies });
})(typeof window !== 'undefined' ? window : globalThis);
