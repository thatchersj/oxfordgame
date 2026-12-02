/* Adapters for the actual production Easy/Medium/Hard decision selectors.
 * Movement, blocker relocation, interchange and Hazard choices are evaluated
 * through the developer test seam against redacted snapshots and isolated RNG.
 */
(function (root) {
  'use strict';
  const TYPES = Object.freeze(['easy', 'medium', 'hard']);
  function createPolicy(type) {
    if (!TYPES.includes(type)) throw new Error(`Unknown legacy Oxford AI tier: ${type}`);
    const policy = function (decisionType, observation, options, snapshot) {
      const seam = root.OxfordGameTest;
      if (!seam || (typeof seam.evaluateProductionAIMoveFromSnapshot !== 'function' || typeof seam.evaluateProductionAIDecisionFromSnapshot !== 'function')) {
        throw new Error('Production AI adapter requires the Oxford test harness (?test=1).');
      }
      const active = observation.fields.players[observation.fields.currentIdx];
      // Defence in depth: the trusted production selector receives a snapshot
      // with every opponent's unvisited destination identifiers removed.
      const safeSnapshot = root.OxfordEngineState.clone(snapshot);
      safeSnapshot.fields.players.forEach(player => {
        if (player.id !== active.id) player.souvenirs = (player.souvenirs || []).map(item => ({ visited: !!item.visited }));
      });
      if (!active) throw new Error('Production AI adapter could not identify the acting player.');
      const result = decisionType === 'move'
        ? seam.evaluateProductionAIMoveFromSnapshot(safeSnapshot, options.moves, type, active.id)
        : seam.evaluateProductionAIDecisionFromSnapshot(safeSnapshot, decisionType, options, type, active.id);
      if (!result || typeof result !== 'object') {
        throw new Error(`Production ${type} adapter returned no result for decision class: ${decisionType}.`);
      }
      const value = decisionType === 'move' ? result.move : result.value;
      if (value === undefined || value === null) {
        throw new Error(`Production ${type} selector returned no legal decision for: ${decisionType}.`);
      }
      return { __oxfordDecision: true, value, random: result.random || snapshot.random, metadata: result.searchDiagnostics || null };
    };
    Object.defineProperty(policy, 'policyName', { value: `legacy-${type}` });
    return policy;
  }
  function selectBlockerSource(sequence, sources, blockers, chooseSource) {
    const pending = Array.isArray(sources) ? sources : [];
    // Reopened blockers are removed from the board before their relocation,
    // but remain valid pending sources in the serialised blocker sequence.
    if (sequence?.reopened) {
      return pending.find(id => (sequence.pendingBlockers || []).includes(id)) || sequence.pendingBlockers?.[0] || null;
    }
    const eligible = (pending.length ? pending : Array.from(blockers || [])).filter(id => blockers?.has(id));
    return (typeof chooseSource === 'function' ? chooseSource(eligible) : null) || eligible[0] || null;
  }
  function createPolicies() {
    return Object.freeze(Object.fromEntries(TYPES.map(type => [type, createPolicy(type)])));
  }
  root.OxfordLegacyAIAdapters = Object.freeze({ TYPES, createPolicy, createPolicies, selectBlockerSource });
})(typeof window !== 'undefined' ? window : globalThis);
