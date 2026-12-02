/* Matched full-game tournament runner for Oxford Game AI strategies. */
(function(root){'use strict';
 const STRATEGIES=Object.freeze(['legacy-easy','legacy-medium','legacy-hard','fresher','commuter','don']);
 const perms=a=>a.length===1?[a]:a.flatMap((x,i)=>perms(a.filter((_,j)=>j!==i)).map(p=>[x,...p]));
 function buildSchedule(seeds=[20321202]){
  const rows=[];let id=0;
  for(const seed of seeds) for(let i=0;i<STRATEGIES.length;i++) for(let j=i+1;j<STRATEGIES.length;j++) for(let k=j+1;k<STRATEGIES.length;k++){
   const trio=[STRATEGIES[i],STRATEGIES[j],STRATEGIES[k]],matchId=`${seed}-${i}${j}${k}`;
   for(const order of perms(trio)) rows.push({id:++id,matchId,seed,strategies:order});
  }
  return rows;
 }
 const percentile=(values,p)=>{if(!values.length)return 0;const a=[...values].sort((x,y)=>x-y),i=Math.max(0,Math.min(a.length-1,Math.ceil(p*a.length)-1));return a[i];};
 function decisionSummary(samples){
  const times=samples.map(x=>typeof x==='number'?x:x.elapsedMs).filter(Number.isFinite);
  return {count:times.length,totalMs:times.reduce((a,b)=>a+b,0),averageMs:times.length?times.reduce((a,b)=>a+b,0)/times.length:0,medianMs:percentile(times,.5),p95Ms:percentile(times,.95),maxMs:times.length?times.reduce((a,b)=>Math.max(a,b),-Infinity):0};
 }
 function diagnose(result,assignment){
  const players=result.snapshot.fields.players, byId={};
  players.forEach(p=>byId[p.id]={id:p.id,strategy:assignment[p.id],visits:[p.startStationId||'sheldonian'],uniqueStations:new Set([p.startStationId||'sheldonian']),moveCount:0,souvenirCount:0,consecutiveMovesWithoutSouvenir:0,maxMovesWithoutSouvenir:0,lastSouvenirTurn:0,cycleRepeats:0});
  (result.trace||[]).forEach(event=>{
   const o=event.outcome||{};if(event.action!=='move'||!byId[o.playerId])return;
   const d=byId[o.playerId];d.visits.push(o.stationId);d.uniqueStations.add(o.stationId);d.moveCount++;
   if(o.souvenirCollected||o.souvenirPending){d.souvenirCount++;d.consecutiveMovesWithoutSouvenir=0;d.lastSouvenirTurn=event.turn||0;}
   else {d.consecutiveMovesWithoutSouvenir++;d.maxMovesWithoutSouvenir=Math.max(d.maxMovesWithoutSouvenir,d.consecutiveMovesWithoutSouvenir);}
  });
  const resultRows=Object.values(byId).map(d=>{
   const seq=d.visits;let repeatedPairs=0,repeatedTriples=0;
   for(let i=2;i<seq.length;i++)if(seq[i]===seq[i-2])repeatedPairs++;
   for(let i=3;i<seq.length;i++)if(seq[i]===seq[i-3]&&seq[i-1]===seq[i-2])repeatedTriples++;
   const revisits=seq.length-d.uniqueStations.size;
   return {playerId:d.id,strategy:d.strategy,moveCount:d.moveCount,uniqueStationsVisited:d.uniqueStations.size,stationRevisits:revisits,revisitRate:d.moveCount?revisits/d.moveCount:0,repeatedTwoStationPatternCount:repeatedPairs,repeatedThreeStationPatternCount:repeatedTriples,maxMovesWithoutSouvenir:d.maxMovesWithoutSouvenir,movesSinceLastSouvenir:d.consecutiveMovesWithoutSouvenir};
  });
  return {players:resultRows,gameStalled:result.status==='turn-limit'||result.status==='transition-limit'};
 }
 function metrics(result,assignment,elapsedMs,timings){
  const f=result.snapshot.fields, players=f.players;
  return {status:result.status,winner:result.winner||f.finishOrder?.[0]||null,turns:result.turns,transitions:result.transitions,gameRuntimeMs:elapsedMs,
   decisionTiming:timings.map(x=>({...x,strategy:assignment[x.playerId]})),stallDiagnostics:diagnose(result,assignment),
   players:players.map(p=>({id:p.id,strategy:assignment[p.id],stationId:p.stationId,souvenirsCollected:(p.souvenirs||[]).filter(s=>s.visited).length,souvenirsRemaining:(p.souvenirs||[]).filter(s=>!s.visited).length,finished:(p.souvenirs||[]).every(s=>s.visited)&&p.stationId==='sheldonian'}))};
 }
 function runOne(snapshot,strategies,options={}){
  const assignment={};strategies.forEach((s,i)=>assignment[`p${i+1}`]=s);
  const timings=[],start=typeof performance!=='undefined'&&performance.now?performance.now():Date.now();
  const result=root.OxfordGameSimulation.runGame(snapshot,{policies:assignment,maxTurns:options.maxTurns||360,maxTransitions:options.maxTransitions||10000,onDecisionTiming:x=>timings.push(x)});
  const end=typeof performance!=='undefined'&&performance.now?performance.now():Date.now();
  return metrics(result,assignment,Math.max(0,end-start),timings);
 }
 function aggregate(games){
  const out={};STRATEGIES.forEach(s=>out[s]={games:0,wins:0,completed:0,incomplete:0,turnsTotal:0,souvenirsTotal:0,decisionTiming:decisionSummary([]),decisionTypes:{}});
  const samples={};STRATEGIES.forEach(s=>samples[s]=[]);
  const statuses={};games.forEach(g=>{statuses[g.status]=(statuses[g.status]||0)+1;g.players.forEach(p=>{const a=out[p.strategy];a.games++;a.completed+=p.finished?1:0;a.incomplete+=p.finished?0:1;a.souvenirsTotal+=p.souvenirsCollected;a.turnsTotal+=g.turns||0;if(g.winner===p.id)a.wins++;});(g.decisionTiming||[]).forEach(x=>{if(samples[x.strategy])samples[x.strategy].push(x);});});
  Object.entries(out).forEach(([s,a])=>{a.winRate=a.games?a.wins/a.games:0;a.averageSouvenirs=a.games?a.souvenirsTotal/a.games:0;a.averageTurns=a.games?a.turnsTotal/a.games:0;const rows=samples[s];a.decisionTiming=decisionSummary(rows.map(x=>x.elapsedMs));const types={};rows.forEach(x=>(types[x.decisionType]??=[]).push(x.elapsedMs));Object.entries(types).forEach(([k,v])=>a.decisionTypes[k]=decisionSummary(v));});
  const runtimeValues=games.map(g=>g.gameRuntimeMs||0);return {strategies:out,gameStatuses:statuses,totalGames:games.length,stalledGames:games.filter(g=>g.stallDiagnostics?.gameStalled).length,totalGameRuntimeMs:runtimeValues.reduce((a,b)=>a+b,0),averageGameRuntimeMs:runtimeValues.length?runtimeValues.reduce((a,b)=>a+b,0)/runtimeValues.length:0};
 }
 async function runBatch(schedule,createSnapshot,options={}){
  const games=[],batchSize=Math.max(1,options.batchSize||1),onProgress=options.onProgress||(()=>{});
  for(let i=0;i<schedule.length;i++){
   const row=schedule[i],snapshot=createSnapshot(row),result=runOne(snapshot,row.strategies,options);games.push({...row,...result});
   onProgress({completed:i+1,total:schedule.length,game:games[games.length-1]});
   if((i+1)%batchSize===0) await new Promise(resolve=>setTimeout(resolve,0));
  }
  return {schema:'oxford-ai-tournament-v2',createdAt:new Date().toISOString(),method:'Matched full-game three-player races across independent seeds; all 20 strategy trios and six seat permutations per seed. Each matched group shares its seed, Souvenir allocation and shuffled 70-card Hazard deck.',timingDefinition:'Decision timing measures synchronous policy-selector execution only, excluding game simulation, observation construction and rendering. gameRuntimeMs is measured once per game and is not attributed to individual strategies.',diagnosticDefinition:'Stall diagnostics are computed after each game from public movement outcomes; they contain visit/revisit and no-Souvenir movement counts, not unvisited opponent Souvenir destinations.',strategies:[...STRATEGIES],seeds:[...new Set(schedule.map(x=>x.seed))],games,summary:aggregate(games)};
 }
 root.OxfordTournamentBenchmark=Object.freeze({STRATEGIES,buildSchedule,runOne,aggregate,runBatch,decisionSummary,diagnose});
})(typeof window!=='undefined'?window:globalThis);
