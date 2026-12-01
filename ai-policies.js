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
   case 'move': return chooseMove(kind,view,options);
   case 'blocker-source': return options.sources.slice().sort(stable)[0];
   case 'blocker-destination': {
    const players=f.players;
    return options.destinations.slice().sort((a,b)=>{
     const value=id=>players.reduce((n,x)=>n+distance(x.stationId,id,blockers),0);
     return value(b)-value(a)||stable(a,b);
    })[0];
   }
   case 'interchange': {
    const goals=remaining(p),targets=goals.length?goals:['sheldonian'];
    return options.lines.slice().sort((a,b)=>{
     const da=Math.min(...targets.map(t=>B.blockerAwareDist(p.stationId,t,a,blockers)));
     const db=Math.min(...targets.map(t=>B.blockerAwareDist(p.stationId,t,b,blockers)));
     return da-db||(a===p.currentLine?-1:b===p.currentLine?1:stable(a,b));
    })[0];
   }
   case 'graduate-destination': case 'direct-destination': case 'furthest-destination': {
    const observer=type==='direct-destination'&&options.chooserId?f.players.find(x=>x.id===options.chooserId)||p:p;
    const goals=remaining(observer),targets=goals.length?goals:['sheldonian'];
    return options.stations.slice().sort((a,b)=>nearest(a,targets,blockers)-nearest(b,targets,blockers)||stable(a,b))[0];
   }
   case 'gds-branch': return options.branches.slice().sort((a,b)=>{
    const da=nearest(a,remaining(p),blockers),db=nearest(b,remaining(p),blockers);return da-db||stable(a,b);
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
  if(!['fresher','commuter','don'].includes(kind))throw new Error(`Unknown Oxford policy: ${kind}`);
  const policy=(type,view,options)=>choose(kind,type,view,options);
  Object.defineProperties(policy,{policyName:{value:kind},policyVersion:{value:'2.9.0'}});
  return policy;
 }
 const createPolicies=()=>({easy:createPolicy('fresher'),medium:createPolicy('commuter'),hard:createPolicy('don')});
 root.OxfordAIPolicies=Object.freeze({createPolicy,createPolicies,scoreMove});
})(typeof window!=='undefined'?window:globalThis);
