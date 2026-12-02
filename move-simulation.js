/* Pure, deterministic move simulation for The Oxford Game.
 * Applies the immediate effects of one already-legal movement option to an
 * independent engine-state snapshot. It never touches live state, DOM or RNG.
 */
(function (root) {
  'use strict';

  const ENGINE = root.OxfordEngineState;
  const BOARD = root.OxfordBoardData;
  const REOPENED_SIX = '__REOPENED_SIX__';

  function sameArray(a, b) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => v === b[i]);
  }

  function sameMove(a, b) {
    if (!a || !b || a.stationId !== b.stationId || a.lineId !== b.lineId || a.steps !== b.steps) return false;
    if (b.path && !sameArray(a.path, b.path)) return false;
    if (b.reopenedBlockers && !sameArray(a.reopenedBlockers || [], b.reopenedBlockers)) return false;
    return true;
  }

  function getCandidates(fields, player) {
    if (Array.isArray(fields.reachableMoves) && fields.reachableMoves.length) return fields.reachableMoves;
    if (!Number.isInteger(fields.dieRoll) || fields.dieRoll < 0) {
      throw new TypeError('The snapshot needs legal reachableMoves or a valid dieRoll');
    }
    return BOARD.computeReachableMoves(
      player.stationId, player.currentLine, fields.dieRoll, fields.dieRoll === 6, fields.blockers
    );
  }

  function continuationFor(station, souvenir, wins) {
    if (wins) return ['victory'];
    const steps = [];
    if (souvenir) steps.push('souvenir-acknowledgement');
    if (station.lines && station.lines.size > 1) steps.push('interchange-choice');
    if (!steps.length) steps.push('complete-turn');
    return steps;
  }

  function simulateMove(snapshot, requestedMove) {
    if (!ENGINE || !BOARD) throw new Error('Oxford engine-state and board-data modules must be loaded first');
    if (!requestedMove || typeof requestedMove !== 'object') throw new TypeError('A movement option is required');

    const next = ENGINE.clone(snapshot);
    const fields = next.fields;
    if (fields.phase !== 'SELECT_MOVE') throw new Error(`Cannot simulate a move during phase ${String(fields.phase)}`);
    if (!Array.isArray(fields.players) || !Number.isInteger(fields.currentIdx) || !fields.players[fields.currentIdx]) {
      throw new TypeError('Snapshot does not contain a valid active player');
    }
    if (!(fields.blockers instanceof Set)) throw new TypeError('Snapshot blockers must be a Set');

    const player = fields.players[fields.currentIdx];
    const candidates = getCandidates(fields, player);
    const move = candidates.find(candidate => sameMove(candidate, requestedMove));
    if (!move) throw new Error('Requested move is not one of the snapshot’s legal movement options');

    const station = BOARD.STATION_MAP.get(move.stationId);
    if (!station) throw new Error(`Unknown destination station: ${move.stationId}`);
    if (!station.lines || !station.lines.has(move.lineId)) throw new Error('Movement option uses a line that does not serve its destination');

    const fromStationId = player.stationId;
    player.stationId = move.stationId;
    player.currentLine = move.lineId;
    player.previousLine = move.lineId;
    if (!Array.isArray(player.recentStations)) player.recentStations = [];
    player.recentStations.push(move.stationId);
    if (player.recentStations.length > 6) player.recentStations.splice(0, player.recentStations.length - 6);

    const reopenedBlockers = [...(move.reopenedBlockers || [])];
    reopenedBlockers.forEach(id => fields.blockers.delete(id));
    const souvenir = player.souvenirs.find(card => !card.visited && card.stationId === move.stationId) || null;
    const allSouvenirsVisitedAfterArrival = player.souvenirs.every(card => card.visited || card === souvenir);
    const winsAfterArrival = allSouvenirsVisitedAfterArrival && move.stationId === 'sheldonian';
    const continuation = continuationFor(station, souvenir, winsAfterArrival);

    fields.pendingMoveOption = null;
    fields.pendingArrival = { playerId: player.id, stationId: move.stationId, souvenirStationId: souvenir ? souvenir.stationId : null, lineId: move.lineId };
    if (reopenedBlockers.length) {
      fields.reachableMoves = [];
      fields.blockerSequenceCounter = (Number.isInteger(fields.blockerSequenceCounter) ? fields.blockerSequenceCounter : 0) + 1;
      fields.blockerSequence = {
        id: fields.blockerSequenceCounter,
        actorId: player.id,
        source: 'rolled six',
        remaining: reopenedBlockers.length,
        pendingBlockers: [...reopenedBlockers],
        reopened: true,
        sourceStations: [...reopenedBlockers],
        currentFrom: null,
        movedPairs: [],
        startedAt: null
      };
      fields.blockerMovesLeft = reopenedBlockers.length;
      fields.blockerActorId = player.id;
      fields.pickedUpBlocker = REOPENED_SIX;
      fields.reopeningFromSix = true;
      fields.phase = 'MOVE_BLOCKER';
    } else if (winsAfterArrival) {
      souvenir && (souvenir.visited = true);
      fields.phase = 'GAME_OVER';
      fields.pendingArrival = null;
      if (!fields.finishOrder.includes(player.id)) fields.finishOrder.push(player.id);
    } else if (souvenir) {
      souvenir.visited = true;
      fields.phase = 'SOUVENIR_ACK';
    } else if (station.lines && station.lines.size > 1) {
      fields.phase = 'SELECT_INTERCHANGE';
      fields.pendingArrival = null;
    } else {
      fields.phase = 'TURN_COMPLETE';
      fields.pendingArrival = null;
    }

    return {
      snapshot: next,
      outcome: {
        playerId: player.id,
        fromStationId,
        stationId: move.stationId,
        lineId: move.lineId,
        steps: move.steps,
        souvenirCollected: souvenir && !reopenedBlockers.length ? { stationId: souvenir.stationId, name: souvenir.name || null } : null,
        souvenirPending: souvenir && reopenedBlockers.length ? { stationId: souvenir.stationId, name: souvenir.name || null } : null,
        allSouvenirsVisited: allSouvenirsVisitedAfterArrival,
        wins: winsAfterArrival,
        reopenedBlockers,
        continuation: reopenedBlockers.length ? ['blocker-relocation', ...continuation] : continuation,
        availableInterchangeLines: station.lines && station.lines.size > 1 ? [...station.lines] : [],
        hazardDrawRequired: false,
        hazardDrawOnLineSwitch: !!(station.lines && station.lines.size > 1 && [...station.lines].some(lineId => lineId !== move.lineId))
      }
    };
  }

  root.OxfordMoveSimulation = Object.freeze({ simulateMove, sameMove });
})(typeof window !== 'undefined' ? window : globalThis);
