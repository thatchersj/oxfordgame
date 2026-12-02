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
 function metrics(result,assignment,elapsedMs){
  const f=result.snapshot.fields, players=f.players;
  return {status:result.status,winner:result.winner||f.finishOrder?.[0]||null,turns:result.turns,transitions:result.transitions,elapsedMs,
   players:players.map(p=>({id:p.id,strategy:assignment[p.id],stationId:p.stationId,souvenirsCollected:(p.souvenirs||[]).filter(s=>s.visited).length,souvenirsRemaining:(p.souvenirs||[]).filter(s=>!s.visited).length,finished:(p.souvenirs||[]).every(s=>s.visited)&&p.stationId==='sheldonian',recentHistoryLength:(p.recentStations||[]).length}))};
 }
 function runOne(snapshot,strategies,options={}){
  const assignment={};strategies.forEach((s,i)=>assignment[`p${i+1}`]=s);
  const policy={};Object.entries(assignment).forEach(([id,s])=>policy[id]=s);
  const start=Date.now(),result=root.OxfordGameSimulation.runGame(snapshot,{policies:policy,maxTurns:options.maxTurns||360,maxTransitions:options.maxTransitions||10000});
  return metrics(result,assignment,Date.now()-start);
 }
 function aggregate(games){
  const out={};STRATEGIES.forEach(s=>out[s]={games:0,wins:0,completed:0,incomplete:0,turnsTotal:0,souvenirsTotal:0,decisionTimeMsTotal:0});
  games.forEach(g=>g.players.forEach(p=>{const a=out[p.strategy];a.games++;a.completed+=p.finished?1:0;a.incomplete+=p.finished?0:1;a.souvenirsTotal+=p.souvenirsCollected;a.turnsTotal+=g.turns||0;a.decisionTimeMsTotal+=g.elapsedMs||0;if(g.winner===p.id)a.wins++;}));
  Object.values(out).forEach(a=>{a.winRate=a.games?a.wins/a.games:0;a.averageSouvenirs=a.games?a.souvenirsTotal/a.games:0;a.averageTurns=a.games?a.turnsTotal/a.games:0;a.averageGameRuntimeMs=a.games?a.decisionTimeMsTotal/a.games:0;});return out;
 }
 async function runBatch(schedule,createSnapshot,options={}){
  const games=[],batchSize=Math.max(1,options.batchSize||1),onProgress=options.onProgress||(()=>{});
  for(let i=0;i<schedule.length;i++){
   const row=schedule[i],snapshot=createSnapshot(row);const result=runOne(snapshot,row.strategies,options);games.push({...row,...result});
   onProgress({completed:i+1,total:schedule.length,game:games[games.length-1]});
   if((i+1)%batchSize===0) await new Promise(resolve=>setTimeout(resolve,0));
  }
  return {schema:'oxford-ai-tournament-v1',createdAt:new Date().toISOString(),method:'Full-game matched three-player races; all 20 strategy trios, all six seat permutations per trio, identical seed, Souvenir allocation and Hazard deck within each matched six-game group.',strategies:[...STRATEGIES],games,summary:aggregate(games)};
 }
 root.OxfordTournamentBenchmark=Object.freeze({STRATEGIES,buildSchedule,runOne,aggregate,runBatch});
})(typeof window!=='undefined'?window:globalThis);
