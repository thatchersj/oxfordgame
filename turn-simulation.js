/* Pure continuation transitions for The Oxford Game.
 * Blocker relocation, interchange/Hazard draw, supported Hazard effects and turn advancement.
 * Every operation clones its input and restores RNG only inside that clone.
 */
(function (root) {
  'use strict';
  const ENGINE = root.OxfordEngineState;
  const BOARD = root.OxfordBoardData;
  const RANDOM = root.OxfordRandom;
  const REOPENED_SIX = '__REOPENED_SIX__';

  function fail(message) { throw new Error(message); }
  function active(fields) {
    const p = fields.players?.[fields.currentIdx];
    if (!p) fail('Snapshot has no active player');
    return p;
  }
  function clone(snapshot) {
    if (!ENGINE || !BOARD || !RANDOM) fail('Load engine-state, board-data and random-source modules first');
    return ENGINE.clone(snapshot);
  }
  function station(id) {
    const s = BOARD.STATION_MAP.get(id);
    if (!s) fail(`Unknown station: ${id}`);
    return s;
  }
  function occupied(fields) { return new Set((fields.players || []).map(p => p.stationId)); }
  function legal(fields, id) {
    return BOARD.isLegalBlockerDestination(id, fields.blockers, occupied(fields), fields.blockerForbiddenStationId || null);
  }
  function randomFor(snapshot) { return RANDOM.createStreams(snapshot.random); }
  function storeRandom(snapshot, streams) { snapshot.random = streams.snapshot(); }

  function advanceTurn(snapshot) {
    const next = clone(snapshot), f = next.fields;
    if (f.phase === 'GAME_OVER') return { snapshot: next, outcome: { type: 'game-over' } };
    const finished = active(f);
    f.reachableMoves = [];
    f.pendingMoveOption = null;
    f.dieRoll = null;
    if (finished.extraTurn) {
      finished.extraTurn = false;
      f.phase = 'ROLL_DIE';
      f.pendingTurnSkipAcknowledgement = null;
      return { snapshot: next, outcome: { type: 'extra-turn', playerId: finished.id, skipped: [] } };
    }
    const skipped = [];
    let idx = f.currentIdx;
    const limit = Math.max(1, (f.players || []).length * 2);
    for (let n = 0; n < limit; n++) {
      idx = (idx + 1) % f.players.length;
      const p = f.players[idx];
      if (!p.skipNextTurn) {
        f.currentIdx = idx;
        f.phase = 'ROLL_DIE';
        f.pendingTurnSkipAcknowledgement = null;
        return { snapshot: next, outcome: { type: 'next-player', playerId: p.id, skipped } };
      }
      const reason = p.skipNextTurnReason || null;
      p.skipNextTurn = false;
      p.skipNextTurnReason = null;
      f.currentIdx = idx;
      skipped.push({ playerId: p.id, reason });
      if (p.type === 'human') {
        f.phase = 'TURN_SKIP_ACK';
        f.pendingTurnSkipAcknowledgement = { playerId: p.id, reason };
        return { snapshot: next, outcome: { type: 'human-skip-acknowledgement', playerId: p.id, skipped } };
      }
    }
    // All players were skipped (or the safety bound was reached): retain a valid turn owner.
    f.currentIdx = idx;
    f.phase = 'ROLL_DIE';
    f.pendingTurnSkipAcknowledgement = null;
    return { snapshot: next, outcome: { type: 'next-player', playerId: f.players[idx]?.id ?? null, skipped, safetyLimitReached: true } };
  }

  function acknowledgeSkippedTurn(snapshot) {
    const next = clone(snapshot), f = next.fields;
    if (f.phase !== 'TURN_SKIP_ACK' || !f.pendingTurnSkipAcknowledgement) fail('No human missed-turn acknowledgement is pending');
    const previous = f.players[f.currentIdx];
    const skippedPlayerId = f.pendingTurnSkipAcknowledgement.playerId;
    f.pendingTurnSkipAcknowledgement = null;
    // Continue from the player who just acknowledged, without processing their turn.
    const skipped = [];
    let idx = f.currentIdx;
    for (let n = 0; n < Math.max(1, f.players.length * 2); n++) {
      idx = (idx + 1) % f.players.length;
      const p = f.players[idx];
      if (!p.skipNextTurn) {
        f.currentIdx = idx; f.phase = 'ROLL_DIE';
        return { snapshot: next, outcome: { type: 'next-player', playerId: p.id, skipped, acknowledgedPlayerId: skippedPlayerId } };
      }
      const reason = p.skipNextTurnReason || null;
      p.skipNextTurn = false; p.skipNextTurnReason = null; f.currentIdx = idx;
      skipped.push({ playerId: p.id, reason });
      if (p.type === 'human') {
        f.phase = 'TURN_SKIP_ACK'; f.pendingTurnSkipAcknowledgement = { playerId: p.id, reason };
        return { snapshot: next, outcome: { type: 'human-skip-acknowledgement', playerId: p.id, skipped, acknowledgedPlayerId: skippedPlayerId } };
      }
    }
    f.phase = 'ROLL_DIE';
    return { snapshot: next, outcome: { type: 'next-player', playerId: previous.id, skipped, safetyLimitReached: true } };
  }

  function relocateBlocker(snapshot, fromId, toId) {
    const next = clone(snapshot), f = next.fields, seq = f.blockerSequence;
    if (f.phase !== 'MOVE_BLOCKER' || !seq || seq.remaining <= 0) fail('No blocker relocation is pending');
    if (!seq.pendingBlockers?.includes(fromId)) fail('That blocker is not awaiting relocation');
    const reopened = !!seq.reopened;
    if (!reopened && !f.blockers.has(fromId)) fail('The selected source no longer contains a blocker');
    if (!legal(f, toId)) fail('Illegal blocker destination');
    if (!reopened) f.blockers.delete(fromId);
    f.blockers.add(toId);
    seq.pendingBlockers = seq.pendingBlockers.filter(id => id !== fromId);
    seq.movedPairs = [...(seq.movedPairs || []), { from: fromId, to: toId }];
    seq.remaining -= 1;
    f.blockerMovesLeft = seq.remaining;
    if (seq.remaining > 0) {
      f.pickedUpBlocker = null;
      return { snapshot: next, outcome: { type: 'blocker-relocated', from: fromId, to: toId, remaining: seq.remaining } };
    }
    const source = seq.source;
    f.blockerSequence = null; f.blockerMovesLeft = 0; f.blockerActorId = null;
    f.pickedUpBlocker = null; f.reopeningFromSix = false;
    if (source === 'teleport arrival') f.blockerForbiddenStationId = null;
    const arrival = f.pendingArrival || null;
    if (arrival) {
      const p = f.players.find(x => x.id === arrival.playerId);
      if (!p) fail('Pending arrival player no longer exists');
      if (arrival.souvenirStationId) {
        const card = p.souvenirs.find(s => !s.visited && s.stationId === arrival.souvenirStationId);
        if (card) card.visited = true;
      }
      if (p.souvenirs.every(s => s.visited) && arrival.stationId === 'sheldonian') {
        f.phase = 'GAME_OVER'; f.pendingArrival = null; f.finishOrder ||= [];
        if (!f.finishOrder.includes(p.id)) f.finishOrder.push(p.id);
      } else if (arrival.souvenirStationId) f.phase = 'SOUVENIR_ACK';
      else if (station(arrival.stationId).lines.size > 1) { f.pendingArrival = null; f.phase = 'SELECT_INTERCHANGE'; }
      else { f.pendingArrival = null; f.phase = 'TURN_COMPLETE'; }
    } else f.phase = 'TURN_COMPLETE';
    return { snapshot: next, outcome: { type: 'blocker-sequence-complete', from: fromId, to: toId, source, nextPhase: f.phase } };
  }

  function skipRemainingBlockers(snapshot) {
    const next = clone(snapshot), f = next.fields, seq = f.blockerSequence;
    if (f.phase !== 'MOVE_BLOCKER' || !seq || seq.source !== 'MOVE_ALL_BLOCKERS') fail('Only a MOVE_ALL_BLOCKERS sequence may be skipped');
    f.blockerSequence = null; f.blockerMovesLeft = 0; f.blockerActorId = null;
    f.pickedUpBlocker = null; f.reopeningFromSix = false; f.phase = 'TURN_COMPLETE';
    return { snapshot: next, outcome: { type: 'blocker-sequence-skipped', blockersLeftInPlace: seq.pendingBlockers.length } };
  }

  function drawHazard(f, snapshot) {
    const streams = randomFor(snapshot), rng = streams.get('hazard');
    if (!Array.isArray(f.hazardDeck)) fail('Hazard deck is missing');
    if (!f.hazardDeck.length) {
      const refill = [...(f.hazardDiscard || [])];
      for (let i = refill.length - 1; i > 0; i--) { const j = rng.nextInt(i + 1); [refill[i], refill[j]] = [refill[j], refill[i]]; }
      f.hazardDeck = refill; f.hazardDiscard = [];
    }
    if (!f.hazardDeck.length) fail('No Hazard cards are available to draw');
    const card = f.hazardDeck.pop();
    f.hazardDiscard ||= []; f.hazardDiscard.push(card);
    storeRandom(snapshot, streams);
    return card;
  }

  function chooseInterchangeLine(snapshot, lineId) {
    const next = clone(snapshot), f = next.fields, p = active(f);
    if (!['SELECT_INTERCHANGE', 'SOUVENIR_ACK'].includes(f.phase)) fail('The active player is not choosing an interchange line');
    if (f.phase === 'SOUVENIR_ACK') fail('A Souvenir acknowledgement must be completed before choosing a line');
    const st = station(p.stationId);
    if (!st.lines.has(lineId)) fail('Selected line does not serve this interchange');
    if (lineId === p.currentLine) {
      f.phase = 'TURN_COMPLETE';
      return { snapshot: next, outcome: { type: 'stayed-on-line', playerId: p.id, lineId, hazardDrawn: false } };
    }
    p.previousLine = p.currentLine;
    p.currentLine = lineId;
    const card = drawHazard(f, next);
    f.pendingHazard = card;
    f.phase = 'HAZARD_RESOLUTION';
    return { snapshot: next, outcome: { type: 'switched-line', playerId: p.id, fromLine: p.previousLine, lineId, hazardDrawn: true, card } };
  }

  function acknowledgeSouvenir(snapshot) {
    const next = clone(snapshot), f = next.fields;
    if (f.phase !== 'SOUVENIR_ACK' || !f.pendingArrival) fail('No Souvenir acknowledgement is pending');
    const arrival = f.pendingArrival; f.pendingArrival = null;
    f.phase = station(arrival.stationId).lines.size > 1 ? 'SELECT_INTERCHANGE' : 'TURN_COMPLETE';
    return { snapshot: next, outcome: { type: 'souvenir-acknowledged', nextPhase: f.phase, stationId: arrival.stationId } };
  }

  function resolveHazard(snapshot) {
    const next = clone(snapshot), f = next.fields, p = active(f), card = f.pendingHazard;
    if (f.phase !== 'HAZARD_RESOLUTION' || !card) fail('No Hazard card is awaiting resolution');
    f.pendingHazard = null;
    switch (card.effect) {
      case 'EXTRA_TURN':
        p.extraTurn = true; f.phase = 'TURN_COMPLETE';
        return { snapshot: next, outcome: { type: 'extra-turn-granted', playerId: p.id, continuation: 'turn-advance' } };
      case 'MISS_TURN':
        p.skipNextTurn = true; p.skipNextTurnReason = { cardTitle: card.title, cardDesc: card.desc };
        f.phase = 'TURN_COMPLETE';
        return { snapshot: next, outcome: { type: 'miss-next-turn', playerId: p.id } };
      case 'MOVE_ONE_BLOCKER':
      case 'MOVE_ALL_BLOCKERS': {
        const ids = [...f.blockers];
        if (!ids.length) { f.phase = 'TURN_COMPLETE'; return { snapshot: next, outcome: { type: 'no-blockers', continuation: 'turn-advance' } }; }
        const count = card.effect === 'MOVE_ALL_BLOCKERS' ? ids.length : 1;
        f.blockerSequenceCounter = (f.blockerSequenceCounter || 0) + 1;
        f.blockerSequence = { id: f.blockerSequenceCounter, actorId: p.id, source: card.effect, remaining: count, pendingBlockers: ids, reopened: false, sourceStations: [...ids], currentFrom: null, movedPairs: [], startedAt: null };
        f.blockerMovesLeft = count; f.blockerActorId = p.id; f.pickedUpBlocker = null; f.reopeningFromSix = false; f.phase = 'MOVE_BLOCKER';
        return { snapshot: next, outcome: { type: 'blocker-relocation-required', count, source: card.effect } };
      }
      default:
        // Effects requiring a player/destination choice remain explicit; no guessed choice is made.
        f.pendingHazard = card; f.phase = 'HAZARD_CHOICE';
        return { snapshot: next, outcome: { type: 'hazard-choice-required', effect: card.effect, card } };
    }
  }

  function completeTurn(snapshot) {
    const next = clone(snapshot);
    if (next.fields.phase !== 'TURN_COMPLETE') fail('Turn is not ready to advance');
    return advanceTurn(next);
  }

  root.OxfordTurnSimulation = Object.freeze({
    relocateBlocker, skipRemainingBlockers, chooseInterchangeLine,
    acknowledgeSouvenir, resolveHazard, advanceTurn, completeTurn, acknowledgeSkippedTurn
  });
})(typeof window !== 'undefined' ? window : globalThis);
