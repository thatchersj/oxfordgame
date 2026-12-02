/* Observable-information AI policies for the Oxford Game simulation engine.
 * These are benchmark policies, not yet replacements for the live in-game bots.
 */
(function(root){
 'use strict';
 const B=root.OxfordBoardData;
 const distance=(a,b,blockers)=>B.blockerAwareDist(a,b,null,blockers||[]);
 const remaining=p=>(p.souvenirs||[]).filter(s=>!s.visited).map(s=>s.stationId);
 const nearest=(from,targets,blockers)=>targets.length?Math.min(...targets.map(t=>distance(from,t,blockers))):distance(from,'sheldonian',blockers);
 const stable=(a,b)=>String(a).localeCompare(String(b));
 // Exact Held-Karp route ordering. The player's own remaining objectives are
 // visited in the cheapest estimated order, followed by the Sheldonian return.
 // At most six Souvenirs are active, so this remains tiny on mobile devices.
 function planRoute(from,goals,distanceFn,finish='sheldonian'){
  const targets=[...new Set((goals||[]).filter(id=>id&&id!==finish))].sort(stable);
  if(!targets.length)return {cost:distanceFn(from,finish),order:[]};
  const memo=new Map();
  function solve(mask,last){
   const key=mask+'|'+last;
   if(memo.has(key))return memo.get(key);
   if(mask===0){const result={cost:distanceFn(last,finish),order:[]};memo.set(key,result);return result;}
   let best={cost:Infinity,order:[]};
   for(let i=0;i<targets.length;i++)if(mask&(1<<i)){
    const tail=solve(mask&~(1<<i),targets[i]);
    const cost=distanceFn(last,targets[i])+tail.cost;
    const order=[targets[i],...tail.order];
    if(cost<best.cost-1e-9||(Math.abs(cost-best.cost)<=1e-9&&order.join('|')<best.order.join('|')))best={cost,order};
   }
   memo.set(key,best);return best;
  }
  return solve((1<<targets.length)-1,from);
 }
 // Build the same complete-tour plan for every route-sensitive decision. The
 // first leg honours the currently selected (or candidate) line; later legs
 // use the best available line and include the board's interchange penalty.
 function routePlanFrom(view,from,goals,startLine=null){
  const blockers=view.fields.blockers||[],cache=new Map();
  const dist=(a,b)=>{
   const key=a+'|'+b+'|'+(a===from?(startLine||''):'');
   if(!cache.has(key))cache.set(key,B.blockerAwareDist(a,b,a===from?startLine:null,blockers));
   return cache.get(key);
  };
  return planRoute(from,goals,dist);
 }
 function routeCostFrom(view,stationId,goals,startLine=null){
  const left=(goals||[]).filter(id=>id!==stationId);
  return {plan:routePlanFrom(view,stationId,left,startLine),collected:(goals||[]).includes(stationId)};
 }
 function routePlannerMove(view,options){
  const f=view.fields,p=f.players[f.currentIdx],goals=remaining(p);
  const currentPlan=routePlanFrom(view,p.stationId,goals,p.currentLine);
  const nextTarget=currentPlan.order[0]||'sheldonian';
  const recent=p.recentStations||[];
  return options.moves.map(move=>{
   const startLine=move.lineId||p.currentLine||null;
   const result=routeCostFrom(view,move.stationId,goals,startLine);
   const targetDistance=B.blockerAwareDist(move.stationId,nextTarget,startLine,f.blockers||[]);
   const revisit=recent.includes(move.stationId),reverse=recent.length>1&&recent[recent.length-2]===move.stationId;
   // Full remaining-tour cost is primary; the current plan's next stop is a
   // tie-breaker, not a competing nearest-objective heuristic.
   const score=-result.plan.cost*100+ (result.collected?80:0)-targetDistance*3-(revisit?4:0)-(reverse?8:0)+move.steps*.02;
   return {move,score,plan:result.plan};
  }).sort((a,b)=>b.score-a.score||b.move.steps-a.move.steps||stable(a.move.stationId,b.move.stationId))[0]?.move;
 }
 function scoreMove(kind,p,move,view){
  const f=view.fields, blockers=f.blockers||[], goals=remaining(p), targets=goals.length?goals:['sheldonian'];
  const before=nearest(p.stationId,targets,blockers), after=nearest(move.stationId,targets,blockers);
  const hit=goals.includes(move.stationId), recent=p.recentStations||[];
  const revisit=recent.includes(move.stationId), reverse=recent.length>1&&recent[recent.length-2]===move.stationId;
  const ordered=targets.map(t=>distance(move.stationId,t,blockers)).sort((a,b)=>a-b);
  const second=ordered.length>1?ordered[1]:ordered[0];
  const progress=before-after, stepEfficiency=move.steps/(Math.max(1,view.fields.dieRoll||move.steps||1));
  if(kind==='fresher') return (hit?100:0)-after*4+move.steps*.15-(revisit?1.5:0);
  if(kind==='commuter') return (hit?180:0)-after*7-second*1.8+progress*1.4+move.steps*.25-(revisit?5:0)-(reverse?8:0);
  // Don is a deeper deterministic heuristic: balance nearest-target progress,
  // the next objective, loop avoidance, and efficient use of the current roll.
  const multiGoal=ordered.slice(0,Math.min(3,ordered.length)).reduce((n,d,i)=>n+d/(i+1),0);
  const opponentPressure=f.players.filter(x=>x.id!==p.id).reduce((best,x)=>Math.min(best,distance(x.stationId,move.stationId,blockers)),Infinity);
  const contest=Number.isFinite(opponentPressure)?Math.max(0,5-opponentPressure)*.35:0;
  return (hit?260:0)-after*8.5-multiGoal*1.35+progress*1.8+move.steps*.4-(revisit?10:0)-(reverse?16:0)-contest+(stepEfficiency*.2);
 }
 function chooseMove(kind,view,options){
  const p=view.fields.players[view.fields.currentIdx];
  return options.moves.slice().sort((a,b)=>scoreMove(kind,p,b,view)-scoreMove(kind,p,a,view)||b.steps-a.steps||stable(a.stationId,b.stationId))[0];
 }
 function choose(kind,type,view,options){
  const f=view.fields,p=f.players[f.currentIdx], blockers=f.blockers||[];
  switch(type){
   case 'move': return kind==='route-planner'?routePlannerMove(view,options):chooseMove(kind,view,options);
   case 'blocker-source': return options.sources.slice().sort(stable)[0];
   case 'blocker-destination': {
    const players=f.players;
    return options.destinations.slice().sort((a,b)=>{
     const value=id=>players.reduce((n,x)=>n+distance(x.stationId,id,blockers),0);
     return value(b)-value(a)||stable(a,b);
    })[0];
   }
   case 'interchange': {
    const goals=remaining(p);
    return options.lines.slice().sort((a,b)=>{
     const ca=routePlanFrom(view,p.stationId,goals,a).cost;
     const cb=routePlanFrom(view,p.stationId,goals,b).cost;
     return ca-cb||(a===p.currentLine?-1:b===p.currentLine?1:stable(a,b));
    })[0];
   }
   case 'graduate-destination': case 'direct-destination': case 'furthest-destination': {
    const observer=type==='direct-destination'&&options.chooserId?f.players.find(x=>x.id===options.chooserId)||p:p;
    const goals=remaining(observer);
    return options.stations.slice().sort((a,b)=>{
     const ca=routeCostFrom(view,a,goals).plan.cost,cb=routeCostFrom(view,b,goals).plan.cost;
     const ha=goals.includes(a),hb=goals.includes(b);
     return ca-cb||(ha===hb?stable(a,b):ha?-1:1);
    })[0];
   }
   case 'gds-branch': return options.branches.slice().sort((a,b)=>{
    const goals=remaining(p),ca=routeCostFrom(view,a,goals).plan.cost,cb=routeCostFrom(view,b,goals).plan.cost;
    return ca-cb||stable(a,b);
   })[0];
   case 'gds-friend': case 'direct-friend': {
    return options.players.slice().sort((a,b)=>{
     const pa=f.players.find(x=>x.id===a),pb=f.players.find(x=>x.id===b);
     return distance(pa.stationId,p.stationId,blockers)-distance(pb.stationId,p.stationId,blockers)||stable(a,b);
    })[0];
   }
   default:return undefined;
  }
 }
 function createPolicy(kind){
  if(!['fresher','commuter','don','route-planner'].includes(kind))throw new Error(`Unknown Oxford policy: ${kind}`);
  const policy=(type,view,options)=>choose(kind,type,view,options);
  Object.defineProperties(policy,{policyName:{value:kind},policyVersion:{value:kind==='route-planner'?'3.5.2':'2.9.0'}});
  return policy;
 }
 const createPolicies=()=>({easy:createPolicy('fresher'),medium:createPolicy('commuter'),hard:createPolicy('don')});
 root.OxfordAIPolicies=Object.freeze({createPolicy,createPolicies,scoreMove,planRoute,routePlannerMove,routePlanFrom,routeCostFrom});
})(typeof window!=='undefined'?window:globalThis);
