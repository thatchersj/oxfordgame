/* Matched full-game tournament runner for Oxford Game AI strategies. */
(function(root){'use strict';
 const STRATEGIES=Object.freeze(['legacy-easy','legacy-medium','legacy-hard','fresher','commuter','don','route-planner','committed-route-planner','advance-only','advance-replan','advance-threshold-05','advance-threshold','advance-threshold-30','disruption-aware']);
 const SEED_POOLS=Object.freeze({initial:Object.freeze([20321202,20321203,20321204]),replication:Object.freeze([20321205,20321206,20321207])});
 const perms=a=>a.length===1?[a]:a.flatMap((x,i)=>perms(a.filter((_,j)=>j!==i)).map(p=>[x,...p]));
 function buildSeedList(seedSet='initial',count=3,startIndex=0){
  if(!Number.isInteger(count)||count<1||count>100)throw new RangeError('Tournament seed count must be an integer from 1 to 100.');
  if(!Number.isInteger(startIndex)||startIndex<0||startIndex>10000)throw new RangeError('Tournament seed start index must be an integer from 0 to 10000.');
  const pool=SEED_POOLS[seedSet];if(!pool)throw new Error('Unknown tournament seed set.');
  const base=pool[0],seeds=[];
  for(let index=startIndex;index<startIndex+count;index++)seeds.push(index<pool.length?pool[index]:(base+index*7919)>>>0);
  if(new Set(seeds).size!==seeds.length)throw new Error('Tournament seed generator produced a duplicate seed.');
  return seeds;
 }
 function buildSchedule(seeds=[20321202],selectedStrategies=STRATEGIES,options={}){
  const chosen=[...new Set(selectedStrategies)].filter(s=>STRATEGIES.includes(s));
  if(chosen.length<3)throw new Error('Select at least three valid strategies for a three-player tournament.');
  const rows=[];let id=0;const setOrders=options.crossSouvenirSets?perms([1,2,3]):[[1,2,3]];
  for(const seed of seeds) for(let i=0;i<chosen.length;i++) for(let j=i+1;j<chosen.length;j++) for(let k=j+1;k<chosen.length;k++){
   const trio=[chosen[i],chosen[j],chosen[k]],matchId=`${seed}-${i}${j}${k}`;let seatPermutation=0;
   for(const order of perms(trio)){seatPermutation++;let souvenirSetPermutation=0;
    for(const setOrder of setOrders){souvenirSetPermutation++;rows.push({id:++id,matchId,seed,strategies:order,seatPermutation,souvenirSetPermutation,souvenirSetOrder:[...setOrder]});}
   }
  }
  return rows;
 }
 function buildSouvenirSets(stationIds,random){
  if(!Array.isArray(stationIds)||stationIds.length<18)throw new TypeError('Souvenir allocation requires at least 18 eligible station IDs.');
  if(!random||typeof random.nextInt!=='function')throw new TypeError('Souvenir allocation requires an explicit random stream.');
  const ids=[...stationIds];
  if(ids.some(id=>typeof id!=='string'||!id||id==='sheldonian')||new Set(ids).size!==ids.length)throw new Error('Souvenir pool must contain unique, valid, non-Sheldonian station IDs.');
  for(let i=ids.length-1;i>0;i--){const j=random.nextInt(i+1);[ids[i],ids[j]]=[ids[j],ids[i]];}
  return [ids.slice(0,6),ids.slice(6,12),ids.slice(12,18)];
 }
 const percentile=(values,p)=>{if(!values.length)return 0;const a=[...values].sort((x,y)=>x-y),i=Math.max(0,Math.min(a.length-1,Math.ceil(p*a.length)-1));return a[i];};
 function initialBlockerLayout(stationIds, count=6, random=null){
  if(!Array.isArray(stationIds))throw new TypeError('Initial blocker layout requires station IDs.');
  if(!Number.isInteger(count)||count<0)throw new TypeError('Initial blocker count must be a non-negative integer.');
  const pool=[...new Set(stationIds.filter(id=>id&&id!=='sheldonian'))];
  if(random&&typeof random.nextInt==='function')for(let i=pool.length-1;i>0;i--){const j=random.nextInt(i+1);[pool[i],pool[j]]=[pool[j],pool[i]];}
  if(pool.length<count)throw new Error(`Cannot place ${count} initial blockers on ${pool.length} eligible stations.`);
  return pool.slice(0,count);
 }
 function decisionSummary(samples){
  const times=samples.map(x=>typeof x==='number'?x:x.elapsedMs).filter(Number.isFinite);
  return {count:times.length,totalMs:times.reduce((a,b)=>a+b,0),averageMs:times.length?times.reduce((a,b)=>a+b,0)/times.length:0,medianMs:percentile(times,.5),p95Ms:percentile(times,.95),maxMs:times.length?times.reduce((a,b)=>Math.max(a,b),-Infinity):0};
 }
 function diagnose(result,assignment){
  const players=result.snapshot.fields.players, byId={};
  players.forEach(p=>byId[p.id]={id:p.id,strategy:assignment[p.id],visits:[p.startStationId||'sheldonian'],uniqueStations:new Set([p.startStationId||'sheldonian']),moveCount:0,souvenirCount:0,consecutiveMovesWithoutSouvenir:0,maxMovesWithoutSouvenir:0,lastSouvenirTurn:0,cycleRepeats:0,progressImproved:0,progressWorsened:0,progressUnchanged:0,objectiveTargetChanges:0,blockerEntrappedMoves:0,blockerConstrainedMoves:0,blockedObjectiveObservations:0,unreachableObjectiveObservations:0,entrapmentTurns:new Set(),moveAllBlockerHazards:0,entrapmentAfterMoveAll:0,pendingMoveAllObservation:false,sixDependentEntrances:0,sixDependentEscapes:0});
  (result.trace||[]).forEach(event=>{
   const o=event.outcome||{};
   if(event.action==='resolve-hazard' && event.hazardEffect==='MOVE_ALL_BLOCKERS') Object.values(byId).forEach(d=>{d.moveAllBlockerHazards++;d.pendingMoveAllObservation=true;});
   if(event.action==='move' && event.movement && byId[event.movement.playerId]){
    const d=byId[event.movement.playerId],m=event.movement,b=m.before,a=m.after;
    if(m.souvenirCollected)d.objectiveTargetChanges++;
    else if(b&&a&&Number.isFinite(b.objectiveDistance)&&Number.isFinite(a.objectiveDistance)){
      const delta=b.objectiveDistance-a.objectiveDistance;
      if(delta>0.001)d.progressImproved++;else if(delta< -0.001)d.progressWorsened++;else d.progressUnchanged++;
    }
    const trappedBefore=b?.entrapment==='six-dependent',trappedAfter=a?.entrapment==='six-dependent';
    if(trappedBefore||trappedAfter){d.blockerEntrappedMoves++;if(event.turn)d.entrapmentTurns.add(event.turn);}
    if(!trappedBefore&&trappedAfter)d.sixDependentEntrances++;
    if(trappedBefore&&!trappedAfter)d.sixDependentEscapes++;
    if(b?.entrapment==='partially-constrained'||a?.entrapment==='partially-constrained')d.blockerConstrainedMoves++;
    if(d.pendingMoveAllObservation){if(trappedBefore||trappedAfter)d.entrapmentAfterMoveAll++;d.pendingMoveAllObservation=false;}
    if(a){d.blockedObjectiveObservations+=a.blockedObjectives||0;d.unreachableObjectiveObservations+=(a.remainingObjectives||0)>0&&!(a.reachableObjectives||0)?1:0;}
   }
   if(event.action!=='move'||!byId[o.playerId])return;
   const d=byId[o.playerId];d.visits.push(o.stationId);d.uniqueStations.add(o.stationId);d.moveCount++;
   if(o.souvenirCollected||o.souvenirPending){d.souvenirCount++;d.consecutiveMovesWithoutSouvenir=0;d.lastSouvenirTurn=event.turn||0;}
   else {d.consecutiveMovesWithoutSouvenir++;d.maxMovesWithoutSouvenir=Math.max(d.maxMovesWithoutSouvenir,d.consecutiveMovesWithoutSouvenir);}
  });
  const resultRows=Object.values(byId).map(d=>{
   const seq=d.visits;let repeatedPairs=0,repeatedTriples=0;
   for(let i=2;i<seq.length;i++)if(seq[i]===seq[i-2])repeatedPairs++;
   for(let i=3;i<seq.length;i++)if(seq[i]===seq[i-3]&&seq[i-1]===seq[i-2])repeatedTriples++;
   const revisits=seq.length-d.uniqueStations.size;
   return {playerId:d.id,strategy:d.strategy,moveCount:d.moveCount,uniqueStationsVisited:d.uniqueStations.size,stationRevisits:revisits,revisitRate:d.moveCount?revisits/d.moveCount:0,repeatedTwoStationPatternCount:repeatedPairs,repeatedThreeStationPatternCount:repeatedTriples,maxMovesWithoutSouvenir:d.maxMovesWithoutSouvenir,movesSinceLastSouvenir:d.consecutiveMovesWithoutSouvenir,objectiveProgress:{improved:d.progressImproved,worsened:d.progressWorsened,unchanged:d.progressUnchanged,targetSetChanged:d.objectiveTargetChanges,measure:"nearest remaining own Souvenir (or Sheldonian after collection); collection moves are excluded from distance deltas"},blockerConstraint:{sixDependentMoves:d.blockerEntrappedMoves,partiallyConstrainedMoves:d.blockerConstrainedMoves,sixDependentTurns:d.entrapmentTurns.size,moveAllBlockerHazards:d.moveAllBlockerHazards,sixDependentAtNextMoveAfterMoveAll:d.entrapmentAfterMoveAll,sixDependentEntrances:d.sixDependentEntrances,sixDependentEscapes:d.sixDependentEscapes,blockedObjectiveObservations:d.blockedObjectiveObservations,observationsWithNoReachableObjective:d.unreachableObjectiveObservations}};
  });
  return {players:resultRows,gameStalled:result.status==='turn-limit'||result.status==='transition-limit'};
 }
 function compactMoveDecisionContext(record,initialHazardCardCounts={}){
  const f=record.view.fields,players=f.players.map(p=>({id:p.id,stationId:p.stationId,currentLine:p.currentLine||null,
   recentStations:Array.isArray(p.recentStations)?p.recentStations.slice():[],
   souvenirs:(p.souvenirs||[]).map(item=>({...(item.stationId?{stationId:item.stationId}:{}),visited:!!item.visited}))}));
  const moves=(record.options.moves||[]).map(m=>({stationId:m.stationId,lineId:m.lineId||null,steps:m.steps,
   path:Array.isArray(m.path)?m.path.slice():[],reopenedBlockers:Array.isArray(m.reopenedBlockers)?m.reopenedBlockers.slice():[]}));
  const chosen=record.chosen&&typeof record.chosen==='object'?{stationId:record.chosen.stationId,lineId:record.chosen.lineId||null,steps:record.chosen.steps,
   path:Array.isArray(record.chosen.path)?record.chosen.path.slice():[],reopenedBlockers:Array.isArray(record.chosen.reopenedBlockers)?record.chosen.reopenedBlockers.slice():[]}:null;
  const active=players[f.currentIdx],blockers=f.blockers||[],goals=(active?.souvenirs||[]).filter(x=>!x.visited&&x.stationId).map(x=>x.stationId);
  const B=root.OxfordBoardData,A=root.OxfordAIPolicies;
  const objectiveAssessments=goals.map(stationId=>{
   const clearDistance=B.graphDist(active.stationId,stationId,active.currentLine||null);
   const blockedDistance=B.blockerAwareDist(active.stationId,stationId,active.currentLine||null,blockers);
   const opponents=players.filter(x=>x.id!==active.id).map(x=>({playerId:x.id,stationId:x.stationId,
    distanceToObjective:B.blockerAwareDist(x.stationId,stationId,x.currentLine||null,blockers)}));
   const exposure=A?.objectiveExposure(record.view,stationId,active.id,0.15)||null;
   return {stationId,clearDistance,blockerAwareDistance:blockedDistance,
    blockerDetour:Number.isFinite(clearDistance)&&Number.isFinite(blockedDistance)?blockedDistance-clearDistance:null,
    objectiveBlocked:!!blockers.has?.(stationId),opponentDistances:opponents,
    opponentExposure:exposure?{nearestOpponentDistance:exposure.nearestOpponentDistance,exposure:exposure.exposure,penaltyPerTravelStepAtDefaultWeight:exposure.penaltyPerStep}:null};
  });
  const baselineRoute=A&&goals.length?A.routePlanFrom(record.view,active.stationId,goals,active.currentLine||null):
   (A?A.routePlanFrom(record.view,active.stationId,[],active?.currentLine||null):null);
  const candidateRouteCosts=moves.map(move=>{
   const result=A?.routeCostFrom(record.view,move.stationId,goals,move.lineId||active?.currentLine||null);
   const remainingAfterMove=goals.filter(id=>id!==move.stationId);
   const adjusted=A?.disruptionRoutePlanFrom(record.view,move.stationId,remainingAfterMove,goals.includes(move.stationId)?null:(move.lineId||active?.currentLine||null),0.15);
   return {stationId:move.stationId,lineId:move.lineId,steps:move.steps,
    collectsObjective:goals.includes(move.stationId),routeCost:Number.isFinite(result?.plan?.cost)?result.plan.cost:null,
    routeOrder:result?.plan?.order||[],disruptionAdjustedRouteCost:Number.isFinite(adjusted?.cost)?adjusted.cost:null,
    disruptionAdjustedRouteOrder:adjusted?.order||[]};
  });
  const discard=(f.hazardDiscard||[]).map(card=>({id:card.id,effect:card.effect}));
  const cycleDraws=(f.publicHazardCycleDraws||[]).length?(f.publicHazardCycleDraws||[]):(f.hazardDiscard||[]);
  const cycleCounts={};cycleDraws.forEach(card=>{const id=card.cardId||card.id;if(id)cycleCounts[id]=(cycleCounts[id]||0)+1;});
  const hazardCardCounts={};Object.entries(initialHazardCardCounts||{}).forEach(([id,count])=>{
   const drawn=cycleCounts[id]||0,remaining=Math.max(0,count-drawn);
   hazardCardCounts[id]={initialCount:count,drawnThisShuffle:drawn,remainingCount:remaining,
    probabilityOnNextDraw:(f.publicHazardDeckCount||0)>0?remaining/f.publicHazardDeckCount:0};
  });
  const history=f.publicHazardHistory||[];
  const drawsByPlayer={};history.forEach(draw=>{if(draw.playerId)drawsByPlayer[draw.playerId]=(drawsByPlayer[draw.playerId]||0)+1;});
  const completedTurnsByPlayer=f.publicTurnCounts||{};
  const opponentAcquisitionContext=players.filter(x=>x.id!==active?.id).map(opponent=>{
   const meta=B.STATION_MAP.get(opponent.stationId),lines=meta?[...meta.lines]:[];
   const hasAlternativeLine=!!(meta&&meta.lines.size>1&&opponent.currentLine&&lines.some(line=>line!==opponent.currentLine));
   return {playerId:opponent.id,stationId:opponent.stationId,currentLine:opponent.currentLine,
    observedHazardDraws:drawsByPlayer[opponent.id]||0,completedTurnsObserved:completedTurnsByPlayer[opponent.id]||0,
    observedHazardDrawsPerCompletedTurn:(completedTurnsByPlayer[opponent.id]||0)>0?(drawsByPlayer[opponent.id]||0)/completedTurnsByPlayer[opponent.id]:null,
    atInterchange:!!(meta&&meta.lines.size>1),
    hasAlternativeLineAtCurrentStation:hasAlternativeLine,alternativeLines:hasAlternativeLine?lines.filter(line=>line!==opponent.currentLine):[]};
  });
  const cardProbabilities=Object.entries(hazardCardCounts).map(([id,row])=>({cardId:id,remainingCount:row.remainingCount,
   probabilityOnNextDraw:row.probabilityOnNextDraw}));
  return {playerId:record.playerId,strategy:record.strategy,turn:record.turn,
   state:{currentIdx:f.currentIdx,dieRoll:f.dieRoll,blockers:[...blockers],players},moves,chosen,
   strategicAssessment:{remainingObjectives:goals,objectiveAssessments,
    baselineRoute:baselineRoute?{cost:Number.isFinite(baselineRoute.cost)?baselineRoute.cost:null,order:baselineRoute.order||[]}:null,
    candidateRouteCosts,disruptionModel:{weight:0.15,exposureRadius:4,maxExposedLegDistance:8,formula:'max(0, 4 - nearest opponent blocker-aware distance) × min(objective-leg distance, 8) × 0.15',usesOnlyPublicPositions:true},publicHazards:{deckRemaining:Number.isFinite(f.publicHazardDeckCount)?f.publicHazardDeckCount:null,
     discard,cardCounts:hazardCardCounts,cardProbabilities,drawsObserved:history.length,drawsByPlayer,
     currentShuffleDrawCount:cycleDraws.length,opponentAcquisitionContext,completedTurnsByPlayer,
     interpretation:'Card probabilities are conditional on a Hazard being drawn. Per-player draw rates are observed draws divided by completed turns. Current interchange data describes local line options only; it is not a prediction that the player will switch lines.'}}};
 }
 function diagnoseHazards(result,assignment={}){
  const groups=new Map(),drawsByPlayer={},drawsByEffect={};
  (result.trace||[]).forEach(event=>{
   if(event.action==='choose-interchange'&&event.outcome?.hazardDrawn&&event.outcome.card){
    const actorId=event.outcome.playerId,card=event.outcome.card,key=[event.turn||0,actorId,event.hazardDrawIndex??event.outcome.card.id??card.effect].join('|');
    groups.set(key,{turn:event.turn||null,traceIndex:(result.trace||[]).indexOf(event),actorId,actorStrategy:assignment[actorId]||null,cardId:card.id||null,cardTitle:card.title||card.id||null,effect:card.effect||null,
     effectEvents:[],choices:[],choiceAnalyses:[],resolutionOutcomes:[],turnEconomyEvents:[],players:{},blockersAdded:new Set(),blockersRemoved:new Set()});
    drawsByPlayer[actorId]=(drawsByPlayer[actorId]||0)+1;drawsByEffect[card.effect]=(drawsByEffect[card.effect]||0)+1;
   }
   const context=event.hazardContext;if(!context)return;
   const key=[context.turn||event.turn||0,context.actorId,context.drawIndex??context.cardId??context.effect].join('|');
   let group=groups.get(key);if(!group){group={turn:context.turn||event.turn||null,traceIndex:(result.trace||[]).indexOf(event),actorId:context.actorId,actorStrategy:assignment[context.actorId]||null,cardId:context.cardId,cardTitle:context.cardId,effect:context.effect,effectEvents:[],choices:[],choiceAnalyses:[],resolutionOutcomes:[],turnEconomyEvents:[],players:{},blockersAdded:new Set(),blockersRemoved:new Set()};groups.set(key,group);}
   group.effectEvents.push(event.action);
   if(event.action==='resolve-hazard')group.resolutionOutcomes.push(event.outcome);
   if(event.action==='complete-turn'||event.action==='acknowledge-skipped-turn')group.turnEconomyEvents.push({action:event.action,outcome:event.outcome});
   if(['graduate-destination','gds-branch','gds-friend','direct-friend','direct-destination','furthest-destination','relocate-blocker'].includes(event.action))group.choices.push({action:event.action,outcome:event.outcome});
   if(event.hazardChoiceAnalysis)group.choiceAnalyses.push(event.hazardChoiceAnalysis);
   const delta=event.hazardBoardDelta;if(!delta)return;
   delta.players.forEach(row=>{
    if(!group.players[row.playerId])group.players[row.playerId]={playerId:row.playerId,before:row.before,after:row.after};
    else group.players[row.playerId].after=row.after;
   });
   (delta.blockersAdded||[]).forEach(id=>group.blockersAdded.add(id));(delta.blockersRemoved||[]).forEach(id=>group.blockersRemoved.add(id));
  });
  const events=[...groups.values()].map(group=>{
   const drawerRow=group.players[group.actorId],drawerTourDelta=drawerRow&&Number.isFinite(drawerRow.before.remainingTourCost)&&Number.isFinite(drawerRow.after.remainingTourCost)?drawerRow.after.remainingTourCost-drawerRow.before.remainingTourCost:null;
   const affectedPlayers=Object.values(group.players).map(row=>{
    const tourDelta=Number.isFinite(row.before.remainingTourCost)&&Number.isFinite(row.after.remainingTourCost)?row.after.remainingTourCost-row.before.remainingTourCost:null;
    return {playerId:row.playerId,stationChanged:row.before.stationId!==row.after.stationId,
    stationBefore:row.before.stationId,stationAfter:row.after.stationId,lineBefore:row.before.lineId,lineAfter:row.after.lineId,
    objectiveDistanceBefore:row.before.objectiveDistance,objectiveDistanceAfter:row.after.objectiveDistance,
    remainingTourCostBefore:row.before.remainingTourCost,remainingTourCostAfter:row.after.remainingTourCost,
    remainingTourCostChange:Number.isFinite(row.before.remainingTourCost)&&Number.isFinite(row.after.remainingTourCost)?row.after.remainingTourCost-row.before.remainingTourCost:null,
    objectiveDistanceChange:Number.isFinite(row.before.objectiveDistance)&&Number.isFinite(row.after.objectiveDistance)?row.after.objectiveDistance-row.before.objectiveDistance:null,
    remainingObjectivesBefore:row.before.remainingObjectives,remainingObjectivesAfter:row.after.remainingObjectives,
    entrapmentBefore:row.before.entrapment,entrapmentAfter:row.after.entrapment,
    becameSixDependent:row.before.entrapment!=='six-dependent'&&row.after.entrapment==='six-dependent',escapedSixDependent:row.before.entrapment==='six-dependent'&&row.after.entrapment!=='six-dependent',
    relativeToDrawerTourCostChange:tourDelta!==null&&drawerTourDelta!==null?tourDelta-drawerTourDelta:null};
   });
   const turnEffect=group.effect==='EXTRA_TURN'?'extra-turn':group.effect==='MISS_TURN'?'miss-next-turn':group.effect==='GOTO_JERICHO_SKIP'?'relocation-and-miss-next-turn':null;
   const extraTurnApplied=group.effect==='EXTRA_TURN'&&group.turnEconomyEvents.some(row=>row.action==='complete-turn'&&row.outcome?.type==='extra-turn'&&row.outcome?.playerId===group.actorId);
   const laterEvents=(result.trace||[]).slice((group.traceIndex??-1)+1);
   const skippedTurnObserved=laterEvents.some(event=>(event.action==='complete-turn'&&(event.outcome?.skipped||[]).some(skipped=>skipped.playerId===group.actorId&&skipped.reason?.cardTitle===group.cardTitle))||
    (event.action==='acknowledge-skipped-turn'&&event.skippedTurn?.playerId===group.actorId&&event.skippedTurn?.cardTitle===group.cardTitle));
   return {turn:group.turn,actorId:group.actorId,actorStrategy:group.actorStrategy,cardId:group.cardId,effect:group.effect,affectedPlayers,
    relativeImpactDefinition:'Per-player change in blocker-aware remaining-tour cost minus the drawer’s change; positive values mean that player’s spatial route cost worsened more than the drawer’s. This excludes turn tempo.',
    turnEconomy:{scheduledEffect:turnEffect,extraTurnApplied,missedTurnScheduled:turnEffect==='miss-next-turn'||turnEffect==='relocation-and-miss-next-turn',missedTurnConfirmed:turnEffect==='miss-next-turn'||turnEffect==='relocation-and-miss-next-turn'?skippedTurnObserved:null},
    blockersAdded:[...group.blockersAdded],blockersRemoved:[...group.blockersRemoved],effectEvents:[...new Set(group.effectEvents)],choices:group.choices,choiceAnalyses:group.choiceAnalyses,resolutionOutcomes:group.resolutionOutcomes};
  });
  return {drawCount:events.length,drawsByPlayer,drawsByEffect,events,
   interpretation:'Observed consequences, not causal estimates. Objective distances and remaining-tour costs are each player’s own measures; no opponent Souvenir station identifiers are exported. Problem Sheet candidate station IDs are public board locations, with the drawer’s numeric post-arrival route cost and entrapment status evaluated for each. Relative route-cost change is measured against the drawer and excludes turn tempo; extra and missed turns are reported separately.'};
 }
 function metrics(result,assignment,elapsedMs,timings,initialPublicState,moveDecisionContexts=[]){
  const f=result.snapshot.fields, players=f.players;
  return {status:result.status,winner:result.winner||f.finishOrder?.[0]||null,turns:result.turns,transitions:result.transitions,gameRuntimeMs:elapsedMs,eventLog:(result.trace||[]).map(e=>JSON.parse(JSON.stringify(e))),initialPublicState,hazardDiagnostics:diagnoseHazards(result,assignment),
   decisionTiming:timings.map(x=>({...x,strategy:assignment[x.playerId]})),moveDecisionContexts,stallDiagnostics:diagnose(result,assignment),routeCommitment:result.policyDiagnostics||{},
   players:players.map(p=>({id:p.id,strategy:assignment[p.id],stationId:p.stationId,souvenirsCollected:(p.souvenirs||[]).filter(s=>s.visited).length,souvenirsRemaining:(p.souvenirs||[]).filter(s=>!s.visited).length,finished:(p.souvenirs||[]).every(s=>s.visited)&&p.stationId==='sheldonian'}))};
 }
 function describeSouvenirAllocations(players,assignment={},setOrder=[1,2,3],blockers=[]){
  const board=root.OxfordBoardData,blockerSet=new Set(blockers||[]);
  return players.map(p=>{const seat=Number(String(p.id||'').replace(/^p/,''))||0;return {playerId:p.id,strategy:assignment[p.id]||null,souvenirSet:seat?setOrder[seat-1]||null:null,objectives:(p.souvenirs||[]).map(item=>{
   const station=board?.STATION_MAP?.get(item.stationId),distance=board?.graphDist?.('sheldonian',item.stationId),blockedDistance=board?.blockerAwareDist?.('sheldonian',item.stationId,null,blockerSet);
   return {stationId:item.stationId,stationName:station?.name||null,stationType:station?.type||null,clearDistance:Number.isFinite(distance)?distance:null,initialBlockerAwareDistance:Number.isFinite(blockedDistance)?blockedDistance:null};
  })};});
 }
 function runOne(snapshot,strategies,options={}){
  const assignment={};strategies.forEach((s,i)=>assignment[`p${i+1}`]=s);
  const moveDecisionContexts=[];
  const players=snapshot.fields.players;
  const souvenirAllocations=describeSouvenirAllocations(players,assignment,options.souvenirSetOrder||[1,2,3],snapshot.fields.blockers||[]);
  const initialPublicState={
   blockers:[...(snapshot.fields.blockers||[])].sort(),
   playerStarts:players.map(p=>({id:p.id,stationId:p.stationId,line:p.currentLine||null})),
   souvenirAllocations,
   souvenirAllocationReplay:{method:'deterministic Fisher-Yates shuffle of the 57-station Souvenir pool (non-square, non-Sheldonian stations); six consecutive destinations dealt to each of three sets, then assigned to seats by the recorded set permutation',seed:options.setupSeed??null,matchId:options.matchId??null,souvenirSetOrder:[...(options.souvenirSetOrder||[1,2,3])]} ,
   hazardDeckOrder:(snapshot.fields.hazardDeck||[]).map(card=>card.id),
   hazardCardCounts:(snapshot.fields.hazardDeck||[]).reduce((counts,card)=>{counts[card.id]=(counts[card.id]||0)+1;return counts;},{}),
   randomStreamsAtStart:JSON.parse(JSON.stringify(snapshot.random||null))
  };
  const timings=[],start=typeof performance!=='undefined'&&performance.now?performance.now():Date.now();
  const result=root.OxfordGameSimulation.runGame(snapshot,{policies:assignment,maxTurns:options.maxTurns||360,maxTransitions:options.maxTransitions||10000,
   onDecisionTiming:x=>timings.push(x),onMoveDecision:x=>moveDecisionContexts.push(compactMoveDecisionContext(x,initialPublicState.hazardCardCounts))});
  const end=typeof performance!=='undefined'&&performance.now?performance.now():Date.now();
  return metrics(result,assignment,Math.max(0,end-start),timings,initialPublicState,moveDecisionContexts);
 }
 function aggregate(games,selectedStrategies=null){
  const included=selectedStrategies||[...new Set([...STRATEGIES,...games.flatMap(g=>[...(g.players||[]).map(p=>p.strategy),...(g.decisionTiming||[]).map(x=>x.strategy),...Object.keys(g.routeCommitment||{}).map(k=>k.split('|').slice(1).join('|'))])])];
  const out={};included.forEach(s=>out[s]={games:0,wins:0,completed:0,incomplete:0,turnsTotal:0,souvenirsTotal:0,decisionTiming:decisionSummary([]),decisionTypes:{},hardSearchBudgetFallbacks:0,objectiveProgress:{improved:0,worsened:0,unchanged:0,targetSetChanged:0},blockerConstraint:{movementObservations:0,sixDependentMoves:0,partiallyConstrainedMoves:0,sixDependentTurns:0,moveAllBlockerHazards:0,sixDependentAtNextMoveAfterMoveAll:0,sixDependentEntrances:0,sixDependentEscapes:0,blockedObjectiveObservations:0,observationsWithNoReachableObjective:0},routeCommitment:{routeChanges:0,materialSwitches:0,forcedReplans:0,reassessments:0,blockerReassessments:0,positionReplans:0,routeAdvances:0,suppressedNoOpMoves:0,games:0}});
  const samples={};included.forEach(s=>samples[s]=[]);
  const statuses={};games.forEach(g=>{
   statuses[g.status]=(statuses[g.status]||0)+1;
   (g.players||[]).forEach(p=>{const a=out[p.strategy];if(!a)return;a.games++;a.completed+=p.finished?1:0;a.incomplete+=p.finished?0:1;a.souvenirsTotal+=p.souvenirsCollected||0;a.turnsTotal+=g.turns||0;if(g.winner===p.id)a.wins++;});
   (g.stallDiagnostics?.players||[]).forEach(row=>{const a=out[row.strategy];if(!a)return;const p=row.objectiveProgress||{},b=row.blockerConstraint||{};Object.keys(a.objectiveProgress).forEach(k=>a.objectiveProgress[k]+=p[k]||0);Object.keys(a.blockerConstraint).forEach(k=>{if(k!=='movementObservations')a.blockerConstraint[k]+=b[k]||0;});a.blockerConstraint.movementObservations+=row.moveCount||0;});
   Object.entries(g.routeCommitment||{}).forEach(([key,m])=>{
    const strategy=key.split('|').slice(1).join('|'),a=out[strategy];if(!a)return;
    a.routeCommitment.games++;['routeChanges','materialSwitches','forcedReplans','reassessments','blockerReassessments','positionReplans','routeAdvances','suppressedNoOpMoves'].forEach(k=>a.routeCommitment[k]+=m[k]||0);
   });
   (g.decisionTiming||[]).forEach(x=>{if(samples[x.strategy])samples[x.strategy].push(x);if(x.strategy==='legacy-hard'&&x.metadata?.fallbackUsed&&out[x.strategy])out[x.strategy].hardSearchBudgetFallbacks++;});
  });
  Object.entries(out).forEach(([s,a])=>{
   a.winRate=a.games?a.wins/a.games:0;a.averageSouvenirs=a.games?a.souvenirsTotal/a.games:0;a.averageTurns=a.games?a.turnsTotal/a.games:0;
   const p=a.objectiveProgress;p.comparableMoves=p.improved+p.worsened+p.unchanged;p.improvementRate=p.comparableMoves?p.improved/p.comparableMoves:0;p.worseningRate=p.comparableMoves?p.worsened/p.comparableMoves:0;
   const b=a.blockerConstraint;b.sixDependentMoveRate=b.movementObservations?b.sixDependentMoves/b.movementObservations:0;b.moveAllNextObservationEntrapmentRate=b.moveAllBlockerHazards?b.sixDependentAtNextMoveAfterMoveAll/b.moveAllBlockerHazards:0;
   const rc=a.routeCommitment;rc.averageRouteChangesPerGame=rc.games?rc.routeChanges/rc.games:0;rc.averageRouteAdvancesPerGame=rc.games?rc.routeAdvances/rc.games:0;rc.averageSuppressedNoOpMovesPerGame=rc.games?rc.suppressedNoOpMoves/rc.games:0;rc.materialSwitchRate=rc.routeChanges?rc.materialSwitches/rc.routeChanges:0;
   const rows=samples[s]||[];a.decisionTiming=decisionSummary(rows.map(x=>x.elapsedMs));const types={};rows.forEach(x=>(types[x.decisionType]??=[]).push(x.elapsedMs));Object.entries(types).forEach(([k,v])=>a.decisionTypes[k]=decisionSummary(v));
  });
  const seatRows={},strategySeatSet={};
  const ensureCell=(obj,key)=>obj[key]||(obj[key]={games:0,wins:0,souvenirsTotal:0,finished:0});
  games.forEach(g=>(g.players||[]).forEach(p=>{const seat=Number(String(p.id||'').replace(/^p/,''))||0,set=(g.souvenirSetOrder||[1,2,3])[seat-1]||null;if(!seat)return;const cell=ensureCell(seatRows,String(seat));cell.games++;cell.wins+=g.winner===p.id?1:0;cell.souvenirsTotal+=p.souvenirsCollected||0;cell.finished+=p.finished?1:0;if(set!==null){const key=`${p.strategy}|seat${seat}|set${set}`;const cross=ensureCell(strategySeatSet,key);cross.games++;cross.wins+=g.winner===p.id?1:0;cross.souvenirsTotal+=p.souvenirsCollected||0;cross.finished+=p.finished?1:0;}}));
  const finishCells=obj=>Object.fromEntries(Object.entries(obj).map(([k,v])=>[k,{...v,winRate:v.games?v.wins/v.games:0,averageSouvenirs:v.games?v.souvenirsTotal/v.games:0,finishRate:v.games?v.finished/v.games:0}]));
  const runtimeValues=games.map(g=>g.gameRuntimeMs||0);return {strategies:out,seatDiagnostics:{bySeat:finishCells(seatRows),byStrategySeatSouvenirSet:finishCells(strategySeatSet)},gameStatuses:statuses,totalGames:games.length,stalledGames:games.filter(g=>g.stallDiagnostics?.gameStalled).length,totalGameRuntimeMs:runtimeValues.reduce((a,b)=>a+b,0),averageGameRuntimeMs:runtimeValues.length?runtimeValues.reduce((a,b)=>a+b,0)/runtimeValues.length:0};
 }
 function auditTelemetry(games,selectedStrategies=[]){
  const issues=[],eventCounts={},routeAssessmentCounts={},decisionCounts={},moveContextCounts={},missing={eventLog:0,initialPublicState:0,decisionTiming:0,routeCommitment:0,moveDecisionContexts:0};
  const required=[...new Set(selectedStrategies)];
  games.forEach((g,index)=>{
   const label=g.id??index;
   if(!Array.isArray(g.eventLog)){missing.eventLog++;issues.push({game:label,field:'eventLog',reason:'missing chronological event array'});}
   if(!g.initialPublicState||!Array.isArray(g.initialPublicState.blockers)||!g.initialPublicState.souvenirAllocationReplay||!Number.isFinite(g.initialPublicState.souvenirAllocationReplay.seed)||typeof g.initialPublicState.souvenirAllocationReplay.matchId!=='string'||!Array.isArray(g.initialPublicState.hazardDeckOrder)||!g.initialPublicState.hazardCardCounts||!g.initialPublicState.randomStreamsAtStart){missing.initialPublicState++;issues.push({game:label,field:'initialPublicState',reason:'incomplete reproducibility metadata'});}
   if(!Array.isArray(g.decisionTiming)){missing.decisionTiming++;issues.push({game:label,field:'decisionTiming',reason:'missing decision timing array'});}
   if(!Array.isArray(g.moveDecisionContexts)){missing.moveDecisionContexts++;issues.push({game:label,field:'moveDecisionContexts',reason:'missing counterfactual move-decision context array'});}
   if(!g.routeCommitment||typeof g.routeCommitment!=='object'){missing.routeCommitment++;issues.push({game:label,field:'routeCommitment',reason:'missing route telemetry object'});}
   (g.eventLog||[]).forEach(e=>{eventCounts[e.action]=(eventCounts[e.action]||0)+1;});
   (g.decisionTiming||[]).forEach(d=>{decisionCounts[d.strategy]=(decisionCounts[d.strategy]||0)+1;});
   const contexts=g.moveDecisionContexts||[];
   contexts.forEach((context,contextIndex)=>{
    const strategy=context.strategy,playerId=context.playerId;
    moveContextCounts[strategy]=(moveContextCounts[strategy]||0)+1;
    if(!STRATEGIES.includes(strategy))issues.push({game:label,contextIndex,field:'strategy',reason:'unknown strategy in strategic decision context',strategy});
    if(!Number.isInteger(context.turn)||context.turn<1||!context.state||!Array.isArray(context.state.players)||!Array.isArray(context.state.blockers)||!Array.isArray(context.moves)||!context.chosen)
     issues.push({game:label,contextIndex,field:'moveDecisionContexts',reason:'incomplete movement decision context'});
    const active=context.state?.players?.[context.state?.currentIdx];
    if(!active||active.id!==playerId)issues.push({game:label,contextIndex,field:'currentIdx',reason:'decision context active player does not match actor'});
    (context.state?.players||[]).forEach((player,index)=>{if(index!==context.state.currentIdx&&(player.souvenirs||[]).some(item=>Object.prototype.hasOwnProperty.call(item,'stationId')))
     issues.push({game:label,contextIndex,field:'privacy',reason:'opponent Souvenir destination leaked into redacted decision context'});});
    const legal=(context.moves||[]).some(m=>m.stationId===context.chosen?.stationId&&(m.lineId||null)===(context.chosen?.lineId||null)&&m.steps===context.chosen?.steps);
    if(!legal)issues.push({game:label,contextIndex,field:'chosen',reason:'selected move is not present in the legal move list'});
    const strategic=context.strategicAssessment,hazards=strategic?.publicHazards;
    if(!strategic||!Array.isArray(strategic.remainingObjectives)||!Array.isArray(strategic.objectiveAssessments)||!Array.isArray(strategic.candidateRouteCosts)||!strategic.candidateRouteCosts.every(x=>Number.isFinite(x.disruptionAdjustedRouteCost)&&Array.isArray(x.disruptionAdjustedRouteOrder))||!strategic.objectiveAssessments.every(x=>x.opponentExposure&&Number.isFinite(x.opponentExposure.penaltyPerTravelStepAtDefaultWeight))||!hazards||!Number.isFinite(hazards.deckRemaining)||!hazards.cardCounts||!Array.isArray(hazards.discard)||!Array.isArray(hazards.cardProbabilities)||!Array.isArray(hazards.opponentAcquisitionContext)||!Number.isInteger(hazards.drawsObserved)||!strategic.disruptionModel||strategic.disruptionModel.weight!==0.15||strategic.disruptionModel.exposureRadius!==4||strategic.disruptionModel.maxExposedLegDistance!==8||strategic.disruptionModel.usesOnlyPublicPositions!==true)issues.push({game:label,contextIndex,field:'strategicAssessment',reason:'public strategic decision assessment is incomplete'});
    if(hazards){
     if(Object.keys(hazards.cardCounts||{}).some(id=>!Number.isInteger(hazards.cardCounts[id].remainingCount)||hazards.cardCounts[id].remainingCount<0||hazards.cardCounts[id].remainingCount>hazards.cardCounts[id].initialCount||!Number.isFinite(hazards.cardCounts[id].probabilityOnNextDraw)||hazards.cardCounts[id].probabilityOnNextDraw<0||hazards.cardCounts[id].probabilityOnNextDraw>1))issues.push({game:label,contextIndex,field:'publicHazards',reason:'public hazard remaining-card counts are invalid'});
     const counted=Object.values(hazards.cardCounts||{}).reduce((n,x)=>n+x.remainingCount,0);
     if(counted!==hazards.deckRemaining)issues.push({game:label,contextIndex,field:'publicHazards',reason:'public remaining-card counts do not reconcile with the deck count',counted,deckRemaining:hazards.deckRemaining});
    }
    const matching=(g.eventLog||[]).some(e=>e.action==='move'&&e.turn===context.turn&&e.outcome?.playerId===playerId&&e.outcome?.stationId===context.chosen?.stationId&&(e.outcome?.lineId||null)===(context.chosen?.lineId||null)&&e.outcome?.steps===context.chosen?.steps);
    if(!matching)issues.push({game:label,contextIndex,field:'eventLog',reason:'selected move context does not match the recorded game transition'});
   });
   const hazardDrawEvents=(g.eventLog||[]).filter(e=>e.action==='choose-interchange'&&e.outcome?.hazardDrawn);
   if(!g.hazardDiagnostics||!Array.isArray(g.hazardDiagnostics.events))issues.push({game:label,field:'hazardDiagnostics',reason:'per-game Hazard consequence diagnostics are missing'});
   else {
    if(g.hazardDiagnostics.drawCount!==hazardDrawEvents.length||g.hazardDiagnostics.events.length!==hazardDrawEvents.length)
     issues.push({game:label,field:'hazardDiagnostics',reason:'Hazard draw summary does not reconcile with the event log',drawEvents:hazardDrawEvents.length,summaryDraws:g.hazardDiagnostics.drawCount,summaryEvents:g.hazardDiagnostics.events.length});
    const totalByPlayer=Object.values(g.hazardDiagnostics.drawsByPlayer||{}).reduce((n,x)=>n+x,0);
    if(totalByPlayer!==hazardDrawEvents.length)issues.push({game:label,field:'hazardDiagnostics',reason:'Per-player Hazard draw counts do not reconcile with total draws'});
   }
   hazardDrawEvents.forEach((draw,index)=>{
    const linked=(g.eventLog||[]).some(e=>e.hazardContext?.actorId===draw.outcome.playerId&&e.hazardContext?.effect===draw.outcome.card?.effect&&e.hazardContext?.turn===draw.turn&&e.hazardContext?.drawIndex===draw.hazardDrawIndex&&e.hazardBoardDelta);
    if(!linked)issues.push({game:label,eventIndex:index,field:'hazardEventContext',reason:'Hazard draw has no linked board-consequence telemetry'});
   });
   (g.strategies||[]).forEach(strategy=>{
     const expected=(g.decisionTiming||[]).filter(d=>d.strategy===strategy&&d.decisionType==='move').length;
     const actual=contexts.filter(c=>c.strategy===strategy).length;
     if(expected!==actual)issues.push({game:label,strategy,field:'moveDecisionContexts',reason:'captured context count does not match movement decision timing count',expected,actual});
   });
   Object.entries(g.routeCommitment||{}).forEach(([key,value])=>{
    const strategy=key.split('|').slice(1).join('|'),assessments=Array.isArray(value?.assessments)?value.assessments:[];
    routeAssessmentCounts[strategy]=(routeAssessmentCounts[strategy]||0)+assessments.length;
    assessments.forEach((a,assessmentIndex)=>{
     if(!Number.isInteger(a.turn)||a.turn<1)issues.push({game:label,strategy,assessmentIndex,field:'turn',reason:'route assessment is missing a positive integer simulation turn'});
     if(typeof a.routeAdvance!=='boolean')issues.push({game:label,strategy,assessmentIndex,field:'routeAdvance',reason:'route advancement flag is missing'});
     if(strategy==='disruption-aware'&&(!Number.isFinite(a.disruptionWeight)||a.disruptionWeight!==0.15||!Number.isFinite(a.committedExposureCost)||!Number.isFinite(a.optimalExposureCost)||!Array.isArray(a.objectiveExposure)))issues.push({game:label,strategy,assessmentIndex,field:'disruptionAssessment',reason:'disruption-aware assessment is missing its exposure model or cost breakdown'});
     if(a.commitmentOrderChanged!==undefined){
      const flags=['blockerChanged','positionChanged','objectiveSetChanged','commitmentOrderChanged'];
      if(flags.some(k=>typeof a[k]!=='boolean')||!Array.isArray(a.previousCommittedOrder)||!Array.isArray(a.committedOrder)||!Array.isArray(a.optimalOrder)||!(a.previousRemainingObjectiveCount===null||Number.isInteger(a.previousRemainingObjectiveCount))||!Number.isInteger(a.currentRemainingObjectiveCount)||a.currentRemainingObjectiveCount<0||a.currentRemainingObjectiveCount!==a.remainingObjectiveCount||!Number.isFinite(a.switchThreshold)||typeof a.replanEveryAssessment!=='boolean'||typeof a.voluntarySwitch!=='boolean'||!Number.isFinite(a.routeCostRegret)||!Number.isFinite(a.preSwitchCommittedCost)||!Number.isFinite(a.preSwitchRouteCostRegret)||!Number.isFinite(a.requiredSwitchImprovement)||typeof a.switchOpportunity!=='boolean'||!Number.isFinite(a.selectedRouteCostRegret))issues.push({game:label,strategy,assessmentIndex,field:'commitmentContext',reason:'route commitment transition context or objective counts are incomplete'});
     }
    });
    if(Number.isFinite(value?.reassessments)&&value.reassessments!==assessments.length)
     issues.push({game:label,strategy,field:'reassessments',reason:'assessment counter does not equal detailed assessment record count',counter:value.reassessments,records:assessments.length});
    if(Number.isFinite(value?.routeAdvances)){
     const recordedAdvances=assessments.filter(a=>a.routeAdvance===true).length;
     if(value.routeAdvances!==recordedAdvances)
      issues.push({game:label,strategy,field:'routeAdvances',reason:'route advancement counter does not equal flagged assessment count',counter:value.routeAdvances,records:recordedAdvances});
    }
    if(Number.isFinite(value?.blockerReassessments)&&value.blockerReassessments<0)
     issues.push({game:label,strategy,field:'blockerReassessments',reason:'blocker reassessment count cannot be negative'});
   });
  });
  const absentStrategies=required.filter(s=>!games.some(g=>(g.strategies||[]).includes(s)));
  const routeStrategies=required.filter(s=>['route-planner','committed-route-planner','disruption-aware'].includes(s)||s.startsWith('advance-'));
  const missingRouteAssessments=routeStrategies.filter(s=>!(routeAssessmentCounts[s]>0));
  missingRouteAssessments.forEach(strategy=>issues.push({field:'routeCommitment.assessments',strategy,reason:'selected route strategy produced no exported route assessments'}));
  return {schema:'oxford-ai-telemetry-audit-v5',gamesAudited:games.length,passed:issues.length===0,issues,missing,absentStrategies,missingRouteAssessments,eventCounts,decisionCounts,routeAssessmentCounts,moveContextCounts,
   checks:{eventHistoryPreserved:missing.eventLog===0,initialConditionsReproducible:missing.initialPublicState===0,decisionTimingsPresent:missing.decisionTiming===0,routeTelemetryContainerPresent:missing.routeCommitment===0,moveDecisionContextsPresent:missing.moveDecisionContexts===0,moveDecisionContextsReconcile:!issues.some(x=>x.field==='moveDecisionContexts'||x.field==='chosen'||x.field==='eventLog'||x.field==='privacy'||x.field==='strategicAssessment'||x.field==='publicHazards'||x.field==='disruptionAssessment'),strategicAssessmentPresent:!issues.some(x=>x.field==='strategicAssessment'),publicHazardCountsReconcile:!issues.some(x=>x.field==='publicHazards'),selectedStrategiesRepresented:absentStrategies.length===0,routeAssessmentsPresent:missingRouteAssessments.length===0,routeAssessmentTurnsPresent:!issues.some(x=>x.field==='turn'),assessmentCountersReconcile:!issues.some(x=>x.field==='reassessments'),routeAdvancementCountersReconcile:!issues.some(x=>x.field==='routeAdvances'),hazardEventDiagnosticsReconcile:!issues.some(x=>x.field==='hazardDiagnostics'||x.field==='hazardEventContext')}};
 }
 async function runBatch(schedule,createSnapshot,options={}){
  const games=[...(options.initialGames||[])],completedIds=new Set(games.map(g=>g.id)),batchSize=Math.max(1,options.batchSize||1),onProgress=options.onProgress||(()=>{});
  for(let i=0;i<schedule.length;i++){
   const row=schedule[i];if(completedIds.has(row.id))continue;
   const snapshot=createSnapshot(row),setupSeed=row.seed*1009+Number(row.matchId.split('-').slice(1).join('')),result=runOne(snapshot,row.strategies,{...options,setupSeed,matchId:row.matchId,souvenirSetOrder:row.souvenirSetOrder||[1,2,3]}),game={...row,...result};games.push(game);completedIds.add(row.id);
   await onProgress({completed:games.length,total:schedule.length,game,index:i});
   if((i+1)%batchSize===0) await new Promise(resolve=>setTimeout(resolve,0));
  }
  games.sort((a,b)=>a.id-b.id);
  const selected=[...new Set(schedule.flatMap(x=>x.strategies))];
  const report={schema:'oxford-ai-tournament-v16',createdAt:new Date().toISOString(),buildVersion:'Engine Audit 45.0 — Milestone 3.6.5 Valid Souvenir Allocation Diagnostics',
   randomisationDefinition:'Each game setup is deterministically generated from seed and matchId using OxfordRandom named benchmark and hazard streams. Souvenir objectives are shuffled only from the game’s 57-station non-square, non-Sheldonian Souvenir pool. The export records each player’s six initial objective IDs, names, types and clear network distances, plus a deterministic replay recipe, exact Hazard deck order, blocker layout, player starts and the complete initial named-stream RNG snapshot.',
   method:options.crossSouvenirSets?'Matched full-game three-player races across all six strategy seat permutations crossed with all six assignments of three disjoint six-objective sets drawn from the legal Souvenir pool per seed. Each matched group shares its seed, six legal initial blockers and shuffled 70-card Hazard deck; every strategy-seat-Souvenir-set cell is observed four times per seed.':'Matched full-game three-player races across selected strategy trios and all six seat permutations per seed, with three disjoint legal Souvenir sets fixed to seats. Each matched group shares its seed, Souvenir allocation, six legal initial blockers and shuffled 70-card Hazard deck.',
   initialBlockerSetup:{count:6,method:'Six unique non-Sheldonian stations selected by the seeded benchmark random stream; Souvenir destinations remain eligible, matching the game rule.'},
   timingDefinition:'Decision timing measures synchronous policy-selector execution only, excluding game simulation, observation construction and rendering. gameRuntimeMs is measured once per game and is not attributed to individual strategies.',
   diagnosticDefinition:'Each game retains its full chronological event log, a redacted strategic decision context for every movement decision, public Hazard draw history, conditional remaining-card probabilities, opponent line-switch opportunity snapshots, and before/after board diagnostics for every Hazard consequence transition. Hazard acquisition context reports observed opponent draws and whether a switch-triggering line choice is available at their current station; it does not predict that they will switch. Card probabilities are conditional on a Hazard draw. Hazard consequences report each player’s own nearest-objective distance and six-dependent entrapment state without exporting opponent objective station identifiers. Exact initial Hazard order and RNG state are retained separately for reproducibility, never in policy observations.',
   strategies:selected,selectedStrategies:selected,seeds:[...new Set(schedule.map(x=>x.seed))],
   seedConfiguration:{seedSet:options.seedSet||'custom',seedStartIndex:options.seedStartIndex||0,seedCount:new Set(schedule.map(x=>x.seed)).size,distinctSeedCount:new Set(schedule.map(x=>x.seed)).size,additionalSeedMethod:'Seed index addresses the selected set. The original three seeds occupy indices 0–2; further seeds are generated deterministically as (baseSeed + index × 7919) modulo 2^32.'},
   statisticalUnitDefinition:'The seed is the independent randomisation unit. Games within a seed share the same initial blocker layout and shuffled Hazard deck; seat and Souvenir-set permutations are matched assignments, not independent random samples.',
   scheduleDefinition:{threePlayerCombinations:true,seatPermutationsPerCombination:6,souvenirSetPermutationsPerCombination:options.crossSouvenirSets?6:1,crossedSouvenirSetAudit:!!options.crossSouvenirSets,gameCount:schedule.length,completedGameCount:games.length,canResumeFromCompletedGameIds:true},
   games,summary:aggregate(games,selected),telemetryAudit:auditTelemetry(games,selected)};
  return report;
 }
 root.OxfordTournamentBenchmark=Object.freeze({STRATEGIES,SEED_POOLS,buildSeedList,buildSchedule,buildSouvenirSets,describeSouvenirAllocations,runOne,aggregate,runBatch,decisionSummary,diagnose,diagnoseHazards,initialBlockerLayout,auditTelemetry,compactMoveDecisionContext});
})(typeof window!=='undefined'?window:globalThis);
