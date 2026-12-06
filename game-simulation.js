/* Policy-driven Oxford Game runner. Uses the authoritative pure transition modules.
 * Policies see a redacted observation: only their own Souvenir destinations are visible.
 * Decision providers are synchronous and may return undefined to pause for a supplied decision.
 */
(function (root) {
  'use strict';
  const E = root.OxfordEngineState, B = root.OxfordBoardData, M = root.OxfordMoveSimulation, T = root.OxfordTurnSimulation;
  // Resolve the policy library at decision time, not module-load time. This makes
  // script ordering/cache recovery robust and prevents a missing library from
  // silently degrading named strategies to the generic fallback policy.
  const getPolicies = () => root.OxfordAIPolicies || null;
  const fail = message => { throw new Error(message); };
  const copy = value => E.cloneValue(value);
  function observation(snapshot, observerId = null, simulationTurn = null) {
    const view = E.clone(snapshot), f = view.fields;
    if(Number.isInteger(simulationTurn)&&simulationTurn>0)f.turn=simulationTurn;
    const observerIndex = observerId === null ? f.currentIdx : f.players.findIndex(p => p.id === observerId);
    if (observerIndex < 0) fail(`Unknown policy observer: ${observerId}`);
    f.currentIdx = observerIndex;
    const me = f.players[observerIndex];
    f.players.forEach(p => { if (p.id !== me.id) p.souvenirs = (p.souvenirs || []).map(s => ({ visited: !!s.visited })); });
    // Future card order and RNG state are engine-private. Revealed card identities
    // and current-shuffle draw history remain public for conditional card counting.
    f.publicHazardDeckCount = Array.isArray(f.hazardDeck) ? f.hazardDeck.length : 0;
    // Revealed card identities are public; the future shuffled order remains private.
    f.publicHazardHistory = copy(f.publicHazardHistory || []);
    f.publicHazardCycleDraws = copy(f.publicHazardCycleDraws || []);
    f.publicTurnCounts = copy(f.publicTurnCounts || {});
    f.hazardDeck = [];
    f.botTurnLogs = [];
    f.telemetryHistory = [];
    delete view.random;
    return view;
  }
  function distanceToObjective(player, stationId, blockers) {
    const targets = (player.souvenirs || []).filter(s => !s.visited).map(s => s.stationId);
    if (!targets.length) targets.push('sheldonian');
    return Math.min(...targets.map(id => B.blockerAwareDist(stationId, id, null, blockers)));
  }
  function defaultPolicy(type, view, options) {
    const f = view.fields, p = f.players[f.currentIdx];
    switch (type) {
      case 'move': return options.moves.slice().sort((a,b) => {
        const da=distanceToObjective(p,a.stationId,f.blockers), db=distanceToObjective(p,b.stationId,f.blockers);
        return da-db || b.steps-a.steps || a.stationId.localeCompare(b.stationId);
      })[0];
      case 'blocker-source': return options.sources[0];
      case 'blocker-destination': return options.destinations.slice().sort((a,b) => {
        const da=distanceToObjective(p,a,f.blockers), db=distanceToObjective(p,b,f.blockers);
        return db-da || a.localeCompare(b);
      })[0];
      case 'interchange': return options.lines.includes(p.currentLine) ? p.currentLine : options.lines[0];
      case 'graduate-destination':
      case 'direct-destination':
      case 'furthest-destination': return options.stations.slice().sort((a,b) => distanceToObjective(p,a,f.blockers)-distanceToObjective(p,b,f.blockers))[0];
      case 'gds-branch': return 'gds_jericho';
      case 'gds-friend':
      case 'direct-friend': return options.players.find(id => id !== p.id);
      default: return undefined;
    }
  }
  function decide(provider, type, snapshot, options, requireDecision = false, observerId = null, simulationTurn = null) {
    const view = observation(snapshot, observerId, simulationTurn), safeOptions = copy(options);
    let result;
    if (typeof provider === 'function') result = provider(type, view, safeOptions, snapshot);
    else if (provider && Array.isArray(provider[type]) && provider[type].length) result = provider[type].shift();
    // Trusted adapters may return a decision plus an updated deterministic RNG
    // snapshot. Apply it only to this private simulation copy.
    if (result && result.__oxfordDecision === true) {
      if (result.random) snapshot.random = copy(result.random);
      result = result.value;
    }
    if (result === undefined && !requireDecision) result = defaultPolicy(type, view, safeOptions);
    return result;
  }
  function legalBlockerDestinations(snapshot) {
    const f=snapshot.fields, occupied=new Set(f.players.map(p=>p.stationId));
    return B.STATIONS.map(s=>s.id).filter(id=>B.isLegalBlockerDestination(id,f.blockers,occupied,f.blockerForbiddenStationId||null));
  }
  function movementDiagnostic(fields, playerId, excludedTargetId = null) {
    const player = fields.players.find(x => x.id === playerId);
    if (!player) return null;
    let targets = (player.souvenirs || []).filter(x => !x.visited && x.stationId !== excludedTargetId).map(x => x.stationId);
    if (!targets.length && (player.souvenirs || []).every(x => x.visited || x.stationId === excludedTargetId)) targets = ['sheldonian'];
    const blockers = fields.blockers || new Set();
    const distances = targets.map(id => B.blockerAwareDist(player.stationId, id, player.currentLine, blockers));
    const objectiveDistance = distances.length ? Math.min(...distances) : 0;
    // Reachability ignores dice limits but treats blockers as impassable. This
    // distinguishes a detour from a target that currently needs a six/relocation.
    const start = B.STATION_MAP.get(player.stationId), queue = [], seen = new Set();
    if (start) (player.currentLine ? [player.currentLine] : [...start.lines]).forEach(line => queue.push([player.stationId, line]));
    while (queue.length) {
      const [sid, line] = queue.shift(), key = `${sid}@${line}`;
      if (seen.has(key)) continue; seen.add(key);
      const station = B.STATION_MAP.get(sid);
      if (station && station.lines.size > 1) station.lines.forEach(other => { if (other !== line) queue.push([sid, other]); });
      (B.ADJACENCY[line]?.get(sid) || new Set()).forEach(next => { if (!blockers.has(next)) queue.push([next, line]); });
    }
    const reachable = targets.filter(id => [...(B.STATION_MAP.get(id)?.lines || [])].some(line => seen.has(`${id}@${line}`))).length;
    const entrapment = B.blockerEntrapmentStatus(player.stationId, player.currentLine, blockers);
    return { stationId: player.stationId, lineId: player.currentLine, objectiveDistance, remainingObjectives: targets.length,
      reachableObjectives: reachable, blockedObjectives: Math.max(0, targets.length - reachable), entrapment: entrapment.status,
      blockerCount: blockers.size };
  }

  function runTurn(snapshot, config = {}) {
    if (!E || !B || !M || !T) fail('Load all Oxford simulation modules before game-simulation.js');
    let current=E.clone(snapshot), transitions=0;
    const chooseDecision=(provider,type,snapshot,options,requireDecision=false,observerId=null)=>decide(provider,type,snapshot,options,requireDecision,observerId,config.simulationTurn);
    const provider=(type,view,opts,snapshot)=>{
      const queue=config.decisions?.[type];
      if(Array.isArray(queue)&&queue.length) return queue.shift();
      const acting=view.fields.players[view.fields.currentIdx];
      const selected=config.policies?.[acting.id] || config.policies?.[acting.type] || config.policy;
      let policy=selected;
      if(typeof selected==='string') {
        const instances=config.policyInstances||(config.policyInstances={});
        const instanceKey=acting.id+'|'+selected;
        policy=instances[instanceKey];
        if(!policy){
          if(selected.startsWith('legacy-')){
            const legacy=root.OxfordLegacyAIAdapters;
            if(!legacy||typeof legacy.createPolicy!=='function')fail('Oxford legacy AI adapter library is not loaded. Deploy legacy-ai-adapters.js alongside index.html.');
            policy=legacy.createPolicy(selected.slice(7));
          }else{
            const library=getPolicies();
            if(!library||typeof library.createPolicy!=='function')fail('Oxford AI policy library is not loaded. Deploy ai-policies.js alongside index.html.');
            policy=selected==='committed-route-planner'?library.createCommittedRoutePolicy():selected==='disruption-aware'?library.createDisruptionAwareRoutePolicy():selected==='advance-only'?library.createAdvancingRoutePolicy('advance-only'):selected==='advance-replan'?library.createAdvancingRoutePolicy('advance-replan'):selected==='advance-threshold'?library.createAdvancingRoutePolicy('advance-threshold'):selected==='advance-threshold-05'?library.createAdvancingRoutePolicy('advance-threshold-05',{switchThreshold:0.05}):selected==='advance-threshold-30'?library.createAdvancingRoutePolicy('advance-threshold-30',{switchThreshold:0.30}):library.createPolicy(selected);
          }
          instances[instanceKey]=policy;
        }
      }
      if(typeof policy==='function') {
        const clock=()=>typeof performance!=='undefined'&&typeof performance.now==='function'?performance.now():Date.now();
        const started=clock();
        let metadata=null;
        try {
          const selectedResult=policy(type,view,opts,snapshot);
          metadata=selectedResult?.metadata || null;
          if(type==='move'&&typeof config.onMoveDecision==='function'){
            const strategy=typeof selected==='string'?selected:(policy?.policyName||'custom');
            config.onMoveDecision({playerId:acting.id,strategy,turn:config.simulationTurn,view,options:opts,chosen:selectedResult});
          }
          return selectedResult;
        } finally {
          if(typeof config.onDecisionTiming==='function') {
            const elapsedMs=Math.max(0,clock()-started);
            config.onDecisionTiming({playerId:acting.id,decisionType:type,elapsedMs,metadata});
          }
        }
      }
      return undefined;
    }, max=config.maxTransitions || 250;
    const trace=[];
    let activeHazardContext=null;
    const boardDelta=(beforeFields,afterFields)=>{
      const beforeBlockers=[...(beforeFields.blockers||[])].sort(),afterBlockers=[...(afterFields.blockers||[])].sort();
      const beforeSet=new Set(beforeBlockers),afterSet=new Set(afterBlockers);
      const players=beforeFields.players.map(oldPlayer=>{
        const newPlayer=afterFields.players.find(x=>x.id===oldPlayer.id);if(!newPlayer)return null;
        const before=movementDiagnostic(beforeFields,oldPlayer.id),after=movementDiagnostic(afterFields,oldPlayer.id);
        const beforeVisited=(oldPlayer.souvenirs||[]).filter(x=>x.visited).length,afterVisited=(newPlayer.souvenirs||[]).filter(x=>x.visited).length;
        const remainingTourCost=(fields,player)=>{
          const goals=(player.souvenirs||[]).filter(x=>!x.visited).map(x=>x.stationId);
          const planner=root.OxfordAIPolicies;
          if(!planner?.routePlanFrom)return null;
          const view={fields:{blockers:fields.blockers||[],players:fields.players,currentIdx:0}};
          const plan=planner.routePlanFrom(view,player.stationId,goals,player.currentLine||null);
          return Number.isFinite(plan?.cost)?plan.cost:null;
        };
        const beforeTourCost=remainingTourCost(beforeFields,oldPlayer),afterTourCost=remainingTourCost(afterFields,newPlayer);
        const changed=oldPlayer.stationId!==newPlayer.stationId||oldPlayer.currentLine!==newPlayer.currentLine||beforeVisited!==afterVisited||
          before.entrapment!==after.entrapment||before.objectiveDistance!==after.objectiveDistance||beforeTourCost!==afterTourCost;
        return {playerId:oldPlayer.id,changed,before:{stationId:before.stationId,lineId:before.lineId,objectiveDistance:before.objectiveDistance,remainingTourCost:beforeTourCost,
          remainingObjectives:before.remainingObjectives,reachableObjectives:before.reachableObjectives,blockedObjectives:before.blockedObjectives,entrapment:before.entrapment},
          after:{stationId:after.stationId,lineId:after.lineId,objectiveDistance:after.objectiveDistance,remainingTourCost:afterTourCost,remainingObjectives:after.remainingObjectives,
          reachableObjectives:after.reachableObjectives,blockedObjectives:after.blockedObjectives,entrapment:after.entrapment}};
      }).filter(Boolean);
      return {players,changedPlayers:players.filter(x=>x.changed).map(x=>x.playerId),
        blockersBefore:beforeBlockers,blockersAfter:afterBlockers,blockersAdded:afterBlockers.filter(x=>!beforeSet.has(x)),blockersRemoved:beforeBlockers.filter(x=>!afterSet.has(x))};
    };
    const problemSheetChoiceAnalysis=(fields,targetPlayerId,chooserId,selectedDestinationId)=>{
      const target=fields.players.find(player=>player.id===targetPlayerId);
      if(!target)return null;
      const goals=(target.souvenirs||[]).filter(card=>!card.visited).map(card=>card.stationId);
      const planner=root.OxfordAIPolicies;
      const candidates=B.STATIONS.map(station=>{
        const blockers=new Set(fields.blockers||[]);blockers.delete(station.id); // Teleport arrival reopens a blocker at the destination.
        const line=station.lines.size>1?null:[...station.lines][0]||null;
        let remaining=goals.filter(id=>id!==station.id);
        if(!remaining.length&&station.id!=='sheldonian')remaining=['sheldonian'];
        // Route-cost evaluation needs only public blockers. Do not pass player
        // objects (which contain hidden Souvenir station IDs) into diagnostics.
        const view={fields:{blockers}};
        const plan=planner?.routePlanFrom?planner.routePlanFrom(view,station.id,remaining,line):null;
        const entrapment=station.lines.size>1?'at-interchange':line?B.blockerEntrapmentStatus(station.id,line,blockers).status:'unknown';
        return {stationId:station.id,destinationName:station.name,remainingTourCost:Number.isFinite(plan?.cost)?plan.cost:null,entrapment};
      });
      const riskRank=status=>status==='six-dependent'?2:status==='partially-constrained'?1:0;
      const ranked=candidates.filter(row=>Number.isFinite(row.remainingTourCost)).sort((a,b)=>riskRank(b.entrapment)-riskRank(a.entrapment)||b.remainingTourCost-a.remainingTourCost||a.stationId.localeCompare(b.stationId));
      const selected=candidates.find(row=>row.stationId===selectedDestinationId),selectedRank=selected&&Number.isFinite(selected.remainingTourCost)?ranked.findIndex(row=>row.stationId===selectedDestinationId)+1:null;
      const publicCandidate=row=>row?{destinationIndex:B.STATIONS.findIndex(station=>station.id===row.stationId),destinationName:row.destinationName,remainingTourCost:row.remainingTourCost,entrapment:row.entrapment}:null;
      return {chooserId,targetPlayerId,candidateCount:candidates.length,selectedDestinationIndex:selected?B.STATIONS.findIndex(station=>station.id===selectedDestinationId):-1,selectedDestinationName:selected?.destinationName??null,selectedRemainingTourCost:selected?.remainingTourCost??null,
        selectedEntrapment:selected?.entrapment??null,selectedWorstCaseRank:selectedRank,worstCaseDestination:publicCandidate(ranked[0]),bestCaseDestination:publicCandidate(ranked[ranked.length-1]),
        candidates:candidates.map(publicCandidate),rankingDefinition:'Six-dependent destinations rank as most harmful, then partially constrained destinations, then free or single-exit destinations; remaining-tour cost breaks ties within each category.',
        method:'All board stations are legal Problem Sheet destinations under the current transition rules. Candidates are exported as public board indices and names, never station IDs. Costs are evaluated using only the drawer’s own remaining objectives and public blocker state; opponent Souvenir data is excluded from the calculation and export.'};
    };
    const record=(name,result)=>{
      const before=current, outcome=copy(result.outcome); current=result.snapshot;
      if(name==='complete-turn') {
        current.fields.publicTurnCounts ||= {};
        const actorId=before.fields.players?.[before.fields.currentIdx]?.id;
        if(actorId)current.fields.publicTurnCounts[actorId]=(current.fields.publicTurnCounts[actorId]||0)+1;
        (outcome?.skipped||[]).forEach(row=>{if(row.playerId)current.fields.publicTurnCounts[row.playerId]=(current.fields.publicTurnCounts[row.playerId]||0)+1;});
      }
      if(name==='choose-interchange'&&outcome?.hazardDrawn&&outcome.card){
        const history=current.fields.publicHazardHistory||[];
        activeHazardContext={cardId:outcome.card.id||null,effect:outcome.card.effect||null,actorId:outcome.playerId||null,turn:config.simulationTurn||null,drawIndex:Math.max(0,history.length-1)};
        if(history.length&&history[history.length-1].turn==null)history[history.length-1].turn=config.simulationTurn||null;
        const cycle=current.fields.publicHazardCycleDraws||[];if(cycle.length&&cycle[cycle.length-1].turn==null)cycle[cycle.length-1].turn=config.simulationTurn||null;
      }
      const event={action:name,outcome};
      if(name==='direct-destination'&&before.fields.directSelection){
        const selection=before.fields.directSelection,target=current.fields.players.find(player=>player.id===selection.targetId);
        event.hazardChoiceAnalysis=problemSheetChoiceAnalysis(before.fields,selection.targetId,selection.chooserId,target?.stationId||null);
      }
      if(name==='acknowledge-skipped-turn'&&before.fields.pendingTurnSkipAcknowledgement){
        event.skippedTurn={playerId:before.fields.pendingTurnSkipAcknowledgement.playerId,cardTitle:before.fields.pendingTurnSkipAcknowledgement.reason?.cardTitle||null};
      }
      if(activeHazardContext){event.hazardContext={...activeHazardContext};if(name==='choose-interchange')event.hazardDrawIndex=activeHazardContext.drawIndex;else event.hazardBoardDelta=boardDelta(before.fields,current.fields);}
      if (name==='resolve-hazard') {
        // Retain the original fields for existing diagnostics and consumers.
        event.hazardEffect=before.fields.pendingHazard?.effect || null;
        event.hazardActorId=before.fields.players?.[before.fields.currentIdx]?.id ?? null;
      }
      if (name==='move' && outcome?.playerId) {
        const excluded=outcome.souvenirCollected?.stationId || outcome.souvenirPending?.stationId || null;
        event.movement={playerId:outcome.playerId,before:movementDiagnostic(before.fields,outcome.playerId),after:movementDiagnostic(current.fields,outcome.playerId,excluded),souvenirCollected:!!(outcome.souvenirCollected||outcome.souvenirPending)};
      }
      if (name==='relocate-blocker') event.blockerLayout={count:current.fields.blockers.size,source:current.fields.blockerSequence?.source||null};
      trace.push(event); transitions++;
      if(activeHazardContext&&(current.fields.phase==='TURN_COMPLETE'||current.fields.phase==='GAME_OVER'||name==='acknowledge-skipped-turn'))activeHazardContext=null;
    };
    while (transitions < max) {
      const f=current.fields, phase=f.phase, p=f.players[f.currentIdx];
      if (phase==='GAME_OVER') return {snapshot:current,status:'game-over',winner:f.finishOrder?.[0]||p?.id,transitions,trace};
      if (phase==='ROLL_DIE') { record('roll',T.rollDie(current)); continue; }
      if (phase==='SELECT_MOVE') {
        const move=chooseDecision(provider,'move',current,{moves:copy(f.reachableMoves)},!!config.requireDecisions);
        if (!move) return {snapshot:current,status:'decision-required',decision:'move',options:copy(f.reachableMoves),transitions,trace};
        record('move',M.simulateMove(current,move)); continue;
      }
      if (phase==='MOVE_BLOCKER') {
        const seq=f.blockerSequence, source=chooseDecision(provider,'blocker-source',current,{sources:copy(seq.pendingBlockers)},!!config.requireDecisions);
        if (!source) return {snapshot:current,status:'decision-required',decision:'blocker-source',options:copy(seq.pendingBlockers),transitions,trace};
        const destinations=legalBlockerDestinations(current), destination=chooseDecision(provider,'blocker-destination',current,{from:source,destinations},!!config.requireDecisions);
        if (!destination) return {snapshot:current,status:'decision-required',decision:'blocker-destination',options:destinations,transitions,trace};
        record('relocate-blocker',T.relocateBlocker(current,source,destination)); continue;
      }
      if (phase==='SOUVENIR_ACK') { record('acknowledge-souvenir',T.acknowledgeSouvenir(current)); continue; }
      if (phase==='SELECT_INTERCHANGE') {
        const lines=[...B.STATION_MAP.get(p.stationId).lines], line=chooseDecision(provider,'interchange',current,{lines},!!config.requireDecisions);
        if (!line) return {snapshot:current,status:'decision-required',decision:'interchange',options:lines,transitions,trace};
        record('choose-interchange',T.chooseInterchangeLine(current,line)); continue;
      }
      if (phase==='HAZARD_RESOLUTION') { record('resolve-hazard',T.resolveHazard(current)); continue; }
      if (phase==='HAZARD_CHOICE') {
        const effect=f.pendingHazard?.effect;
        if(effect==='GOTO_ANYWHERE'){
          const stations=B.STATIONS.map(s=>s.id), id=chooseDecision(provider,'graduate-destination',current,{stations},!!config.requireDecisions);
          if(!id)return {snapshot:current,status:'decision-required',decision:'graduate-destination',options:stations,transitions,trace};
          record('graduate-destination',T.chooseGraduateDestination(current,id));continue;
        }
        if(effect==='GOTO_GDS_FRIEND'){
          if(!f.gdsSelection){const branch=chooseDecision(provider,'gds-branch',current,{branches:['gds_jericho','gds_south','gds_east']},!!config.requireDecisions);if(!branch)return {snapshot:current,status:'decision-required',decision:'gds-branch',options:['gds_jericho','gds_south','gds_east'],transitions,trace};record('gds-branch',T.chooseGdsBranch(current,branch));continue;}
          const ids=f.players.filter(x=>x.id!==p.id).map(x=>x.id),friend=chooseDecision(provider,'gds-friend',current,{players:ids},!!config.requireDecisions);if(!friend)return {snapshot:current,status:'decision-required',decision:'gds-friend',options:ids,transitions,trace};record('gds-friend',T.chooseGdsFriend(current,friend));continue;
        }
        if(effect==='DIRECT_ANYWHERE'){
          if(!f.directSelection){const ids=f.players.filter(x=>x.id!==p.id).map(x=>x.id),friend=chooseDecision(provider,'direct-friend',current,{players:ids},!!config.requireDecisions);if(!friend)return {snapshot:current,status:'decision-required',decision:'direct-friend',options:ids,transitions,trace};record('direct-friend',T.chooseDirectFriend(current,friend));continue;}
          const stations=B.STATIONS.map(s=>s.id),id=chooseDecision(provider,'direct-destination',current,{stations,chooserId:f.directSelection.chooserId},!!config.requireDecisions,f.directSelection.chooserId);if(!id)return {snapshot:current,status:'decision-required',decision:'direct-destination',options:stations,transitions,trace};record('direct-destination',T.chooseDirectDestination(current,id));continue;
        }
        if(effect==='GOTO_FURTHEST_LINE'){
          const stations=f.furthestSelection?.stationIds||[],id=chooseDecision(provider,'furthest-destination',current,{stations},!!config.requireDecisions);if(!id)return {snapshot:current,status:'decision-required',decision:'furthest-destination',options:stations,transitions,trace};record('furthest-destination',T.chooseFurthestDestination(current,id));continue;
        }
        return {snapshot:current,status:'unsupported-choice',effect,transitions,trace};
      }
      if (phase==='TURN_SKIP_ACK') {
        const skipped=T.acknowledgeSkippedTurn(current); record('acknowledge-skipped-turn',skipped);
        return {snapshot:current,status:'turn-skipped',transitions,trace,skippedPlayerId:skipped.outcome.acknowledgedPlayerId||skipped.outcome.playerId};
      }
      if (phase==='TURN_COMPLETE') {
        const completed=T.completeTurn(current); record('complete-turn',completed);
        if(current.fields.phase==='GAME_OVER')continue;
        if(completed.outcome.type==='extra-turn') continue;
        return {snapshot:current,status:'turn-complete',transitions,trace};
      }
      return {snapshot:current,status:'unsupported-phase',phase,transitions,trace};
    }
    return {snapshot:current,status:'transition-limit',transitions,trace};
  }
  function runGame(snapshot, config = {}) {
    let current=E.clone(snapshot), turns=0, allTrace=[];
    // One policy instance (and therefore one private commitment memory) per player/strategy/game.
    const policyInstances={};
    const gameConfig={...config,policyInstances};
    const policyDiagnostics=()=>Object.fromEntries(Object.entries(policyInstances).filter(([,p])=>p?.policyName==='committed-route-planner'||p?.policyName==='disruption-aware'||p?.policyName?.startsWith('advance-')).map(([key,p])=>{const m=p.memory;return [key,{policyName:p.policyName,switchThreshold:p.switchThreshold,disruptionWeight:p.disruptionWeight??0,replanEveryAssessment:!!p.replanEveryAssessment,routeChanges:m.routeChanges,materialSwitches:m.materialSwitches,forcedReplans:m.forcedReplans,reassessments:m.reassessments,blockerReassessments:m.blockerReassessments||0,positionReplans:m.positionReplans,routeAdvances:m.routeAdvances||0,suppressedNoOpMoves:m.suppressedNoOpMoves||0,commitmentSinceTurn:m.commitmentSinceTurn??null,switchReasons:m.switchReasons.slice(),assessments:m.assessments.map(x=>({...x,committedOrder:x.committedOrder.slice(),optimalOrder:x.optimalOrder.slice()}))}];}));
    const limit=config.maxTurns||500;
    while(turns<limit && current.fields.phase!=='GAME_OVER'){
      const result=runTurn(current,{...gameConfig,stopAfterTurn:true,simulationTurn:turns+1});
      current=result.snapshot; allTrace.push(...result.trace.map(x=>({...x,turn:turns+1})));
      if(result.status==='game-over')break;
      if(result.status==='turn-skipped'){turns++;continue;}
      if(result.status!=='turn-complete')return {snapshot:current,status:result.status,turns,transitions:allTrace.length,trace:allTrace,decision:result.decision,options:result.options,phase:result.phase,policyDiagnostics:policyDiagnostics()};
      turns++;
    }
    return {snapshot:current,status:current.fields.phase==='GAME_OVER'?'game-over':'turn-limit',winner:current.fields.finishOrder?.[0]||null,turns,transitions:allTrace.length,trace:allTrace,policyDiagnostics:policyDiagnostics()};
  }
  root.OxfordGameSimulation=Object.freeze({observation,runTurn,runGame,defaultPolicy});
})(typeof window !== 'undefined' ? window : globalThis);
