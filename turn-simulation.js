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

  const GDS_BRANCHES = new Set(['gds_jericho', 'gds_south', 'gds_east']);

  function rememberStation(player, stationId) {
    if (!Array.isArray(player.recentStations)) player.recentStations = [];
    player.recentStations.push(stationId);
    if (player.recentStations.length > 6) player.recentStations.splice(0, player.recentStations.length - 6);
  }

  function arrivalResult(fields, player, stationId, teleport) {
    const souvenir = player.souvenirs.find(card => !card.visited && card.stationId === stationId);
    if (souvenir) souvenir.visited = true;
    if (player.souvenirs.every(card => card.visited) && stationId === 'sheldonian') {
      fields.phase = 'GAME_OVER';
      fields.pendingArrival = null;
      fields.pendingTeleportQueue = null;
      fields.pendingTeleportMoverId = null;
      fields.finishOrder ||= [];
      if (!fields.finishOrder.includes(player.id)) fields.finishOrder.push(player.id);
      return { type: 'victory', playerId: player.id, stationId };
    }
    if (souvenir) {
      fields.pendingArrival = { playerId: player.id, stationId, souvenirStationId: stationId, teleport: !!teleport };
      fields.phase = 'SOUVENIR_ACK';
      return { type: 'souvenir-acknowledgement-required', playerId: player.id, stationId };
    }
    fields.pendingArrival = null;
    fields.phase = teleport ? 'TELEPORT_CONTINUATION' : 'TURN_COMPLETE';
    return { type: teleport ? 'teleport-arrival-complete' : 'arrival-complete', playerId: player.id, stationId };
  }

  function continueTeleportQueue(fields) {
    const queue = fields.pendingTeleportQueue || [];
    while (queue.length) {
      const entry = queue.shift();
      const player = fields.players.find(item => item.id === entry.playerId);
      if (!player) fail(`Teleport queue references unknown player: ${entry.playerId}`);
      const destination = station(entry.stationId);
      // Teleport movement takes effect before blocker placement, freeing the origin.
      player.stationId = entry.stationId;
      player.currentLine = destination.lines.size > 1 ? null : [...destination.lines][0];
      rememberStation(player, entry.stationId);
      if (fields.blockers.has(entry.stationId)) {
        fields.blockers.delete(entry.stationId);
        fields.blockerForbiddenStationId = entry.stationId;
        fields.blockerSequenceCounter = (fields.blockerSequenceCounter || 0) + 1;
        fields.blockerSequence = {
          id: fields.blockerSequenceCounter, actorId: fields.pendingTeleportMoverId || player.id,
          source: 'teleport arrival', remaining: 1, pendingBlockers: [entry.stationId],
          reopened: true, sourceStations: [entry.stationId], currentFrom: null,
          movedPairs: [], startedAt: null
        };
        fields.blockerMovesLeft = 1;
        fields.blockerActorId = fields.pendingTeleportMoverId || player.id;
        fields.pickedUpBlocker = REOPENED_SIX;
        fields.reopeningFromSix = true;
        fields.pendingArrival = { playerId: player.id, stationId: entry.stationId, teleport: true };
        fields.phase = 'MOVE_BLOCKER';
        return { type: 'teleport-blocker-relocation-required', playerId: player.id, stationId: entry.stationId };
      }
      const outcome = arrivalResult(fields, player, entry.stationId, true);
      if (outcome.type === 'victory' || outcome.type === 'souvenir-acknowledgement-required') return outcome;
      // Continue immediately to the next queued player.
    }
    fields.pendingTeleportQueue = null;
    fields.pendingTeleportMoverId = null;
    fields.pendingArrival = null;
    fields.phase = 'TURN_COMPLETE';
    return { type: 'teleport-queue-complete' };
  }

  function startTeleportQueue(snapshot, entries, moverId) {
    const next = clone(snapshot), f = next.fields;
    if (!Array.isArray(entries) || !entries.length) fail('A teleport queue needs at least one arrival');
    f.pendingTeleportQueue = entries.map(entry => ({ playerId: entry.playerId, stationId: entry.stationId }));
    f.pendingTeleportMoverId = moverId ?? active(f).id;
    f.pendingHazard = null;
    const outcome = continueTeleportQueue(f);
    return { snapshot: next, outcome };
  }

  function selectedPlayer(fields, id, label) {
    const player = fields.players.find(item => item.id === id);
    if (!player) fail(`${label} player does not exist`);
    return player;
  }

  function requireHazardChoice(fields, effect) {
    if (fields.phase !== 'HAZARD_CHOICE' || fields.pendingHazard?.effect !== effect) fail(`No ${effect} choice is pending`);
    return active(fields);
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
    let continuation = null;
    if (arrival) {
      const p = f.players.find(x => x.id === arrival.playerId);
      if (!p) fail('Pending arrival player no longer exists');
      if (arrival.teleport) {
        const result = arrivalResult(f, p, arrival.stationId, true);
        if (result.type !== 'souvenir-acknowledgement-required' && result.type !== 'victory') continuation = continueTeleportQueue(f);
      } else {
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
      }
    } else f.phase = 'TURN_COMPLETE';
    return { snapshot: next, outcome: { type: 'blocker-sequence-complete', from: fromId, to: toId, source, nextPhase: f.phase, continuation } };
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
      // Once the discard pile is reshuffled, previously drawn cards are back
      // in the available pool. Keep lifetime history separately, but reset
      // the public within-shuffle count used for conditional card probabilities.
      f.publicHazardCycleDraws = [];
    }
    if (!f.hazardDeck.length) fail('No Hazard cards are available to draw');
    const card = f.hazardDeck.pop();
    f.hazardDiscard ||= []; f.hazardDiscard.push(card);
    const draw = { cardId: card.id || null, effect: card.effect || null, playerId: f.players?.[f.currentIdx]?.id || null };
    f.publicHazardHistory ||= []; f.publicHazardHistory.push(draw);
    f.publicHazardCycleDraws ||= []; f.publicHazardCycleDraws.push(draw);
    storeRandom(snapshot, streams);
    return card;
  }

  function rollDie(snapshot) {
    const next = clone(snapshot), f = next.fields;
    if (f.phase !== 'ROLL_DIE') fail('The active player is not ready to roll');
    const player = active(f);
    const streams = randomFor(next), dice = streams.get('dice');
    const roll = dice.nextInt(6) + 1;
    storeRandom(next, streams);
    f.dieRoll = roll;
    f.reachableMoves = BOARD.computeReachableMoves(
      player.stationId, player.currentLine, roll, roll === 6, f.blockers
    );
    if (f.reachableMoves.length) {
      f.phase = 'SELECT_MOVE';
      return { snapshot: next, outcome: {
        type: 'move-selection-required', playerId: player.id, roll,
        moveCount: f.reachableMoves.length,
        canReopenBlockers: roll === 6,
        moves: ENGINE.cloneValue(f.reachableMoves)
      } };
    }
    const currentStation = station(player.stationId);
    if (currentStation.lines.size > 1) {
      f.phase = 'SELECT_INTERCHANGE';
      return { snapshot: next, outcome: {
        type: 'no-legal-moves-interchange-choice', playerId: player.id, roll,
        lineIds: [...currentStation.lines], canEndTurnWithoutSwitching: true
      } };
    }
    f.phase = 'TURN_COMPLETE';
    return { snapshot: next, outcome: { type: 'no-legal-moves', playerId: player.id, roll } };
  }

  function chooseInterchangeLine(snapshot, lineId) {
    const next = clone(snapshot), f = next.fields, p = active(f);
    if (!['SELECT_INTERCHANGE', 'SOUVENIR_ACK'].includes(f.phase)) fail('The active player is not choosing an interchange line');
    if (f.phase === 'SOUVENIR_ACK') fail('A Souvenir acknowledgement must be completed before choosing a line');
    const st = station(p.stationId);
    if (!st.lines.has(lineId)) fail('Selected line does not serve this interchange');
    if (p.currentLine === null) {
      // A teleport may leave a player uncommitted at an interchange. Their next
      // line choice is a free commitment, not a line switch, so no Hazard is drawn.
      p.previousLine = null;
      p.currentLine = lineId;
      f.phase = 'TURN_COMPLETE';
      return { snapshot: next, outcome: { type: 'committed-uncommitted-line', playerId: p.id, lineId, hazardDrawn: false } };
    }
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
    if (arrival.teleport) {
      const outcome = continueTeleportQueue(f);
      return { snapshot: next, outcome: { type: 'souvenir-acknowledged', stationId: arrival.stationId, continuation: outcome } };
    }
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
      case 'GOTO_JERICHO_SKIP':
        p.skipNextTurn = true;
        p.skipNextTurnReason = { cardTitle: card.title, cardDesc: card.desc };
        return startTeleportQueue(next, [{ playerId: p.id, stationId: 'jericho_health' }], p.id);
      case 'GOTO_BODLEIAN':
        return startTeleportQueue(next, [{ playerId: p.id, stationId: 'bodleian' }], p.id);
      case 'ALL_BOATHOUSE':
        return startTeleportQueue(next, f.players.map(player => ({ playerId: player.id, stationId: 'boathouse_island' })), p.id);
      case 'GOTO_FURTHEST_LINE': {
        const lineId = p.previousLine || p.currentLine || [...station(p.stationId).lines][0];
        if (!lineId) fail('Cannot determine the line for the furthest-station Hazard');
        const furthest = BOARD.furthestStationsOnLine(p.stationId, lineId).stations;
        if (!furthest.length) fail('No furthest station exists on the selected line');
        if (furthest.length > 1) {
          f.pendingHazard = card; f.furthestSelection = { playerId: p.id, lineId, stationIds: [...furthest] };
          f.phase = 'HAZARD_CHOICE';
          return { snapshot: next, outcome: { type: 'hazard-choice-required', effect: card.effect, stationIds: [...furthest] } };
        }
        return startTeleportQueue(next, [{ playerId: p.id, stationId: furthest[0] }], p.id);
      }
      case 'GOTO_ANYWHERE':
      case 'GOTO_GDS_FRIEND':
      case 'DIRECT_ANYWHERE':
        f.pendingHazard = card; f.phase = 'HAZARD_CHOICE';
        return { snapshot: next, outcome: { type: 'hazard-choice-required', effect: card.effect, card } };
      default:
        // Unknown future effects remain explicit rather than being silently approximated.
        f.pendingHazard = card; f.phase = 'HAZARD_CHOICE';
        return { snapshot: next, outcome: { type: 'unsupported-hazard-choice', effect: card.effect, card } };
    }
  }

  function chooseGraduateDestination(snapshot, stationId) {
    const next = clone(snapshot), f = next.fields, p = requireHazardChoice(f, 'GOTO_ANYWHERE');
    station(stationId);
    return startTeleportQueue(next, [{ playerId: p.id, stationId }], p.id);
  }

  function chooseGdsBranch(snapshot, branchId) {
    const next = clone(snapshot), f = next.fields, p = requireHazardChoice(f, 'GOTO_GDS_FRIEND');
    if (!GDS_BRANCHES.has(branchId)) fail('Choose one of the three G&D branches');
    f.gdsSelection = { playerId: p.id, branchId };
    return { snapshot: next, outcome: { type: 'gds-friend-choice-required', playerId: p.id, branchId } };
  }

  function chooseGdsFriend(snapshot, friendId) {
    const next = clone(snapshot), f = next.fields, p = requireHazardChoice(f, 'GOTO_GDS_FRIEND');
    const selection = f.gdsSelection;
    if (!selection || selection.playerId !== p.id || !GDS_BRANCHES.has(selection.branchId)) fail('Choose a G&D branch before choosing a friend');
    const friend = selectedPlayer(f, friendId, 'Friend');
    if (friend.id === p.id) fail('The active player cannot choose themselves as their friend');
    f.gdsSelection = null;
    return startTeleportQueue(next, [{ playerId: p.id, stationId: selection.branchId }, { playerId: friend.id, stationId: selection.branchId }], p.id);
  }

  function chooseDirectFriend(snapshot, friendId) {
    const next = clone(snapshot), f = next.fields, p = requireHazardChoice(f, 'DIRECT_ANYWHERE');
    const friend = selectedPlayer(f, friendId, 'Friend');
    if (friend.id === p.id) fail('The active player cannot direct themselves');
    f.directSelection = { chooserId: friend.id, targetId: p.id, askedByHuman: p.type === 'human' };
    return { snapshot: next, outcome: { type: 'direct-destination-choice-required', chooserId: friend.id, targetId: p.id } };
  }

  function chooseDirectDestination(snapshot, stationId) {
    const next = clone(snapshot), f = next.fields, p = requireHazardChoice(f, 'DIRECT_ANYWHERE');
    if (!f.directSelection || f.directSelection.targetId !== p.id) fail('Choose a directing player first');
    station(stationId);
    f.directSelection = null;
    return startTeleportQueue(next, [{ playerId: p.id, stationId }], p.id);
  }

  function chooseFurthestDestination(snapshot, stationId) {
    const next = clone(snapshot), f = next.fields, p = requireHazardChoice(f, 'GOTO_FURTHEST_LINE');
    const selection = f.furthestSelection;
    if (!selection || selection.playerId !== p.id || !selection.stationIds.includes(stationId)) fail('Destination is not one of the tied furthest stations');
    f.furthestSelection = null;
    return startTeleportQueue(next, [{ playerId: p.id, stationId }], p.id);
  }

  function completeTurn(snapshot) {
    const next = clone(snapshot);
    if (next.fields.phase !== 'TURN_COMPLETE') fail('Turn is not ready to advance');
    return advanceTurn(next);
  }

  root.OxfordTurnSimulation = Object.freeze({
    relocateBlocker, skipRemainingBlockers, rollDie, chooseInterchangeLine,
    acknowledgeSouvenir, resolveHazard, chooseGraduateDestination,
    chooseGdsBranch, chooseGdsFriend, chooseDirectFriend, chooseDirectDestination,
    chooseFurthestDestination, startTeleportQueue, advanceTurn, completeTurn, acknowledgeSkippedTurn
  });
})(typeof window !== 'undefined' ? window : globalThis);
