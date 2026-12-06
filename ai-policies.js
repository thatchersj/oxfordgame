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

 const exposureCache=new WeakMap();
 // Public opponent-proximity proxy for disruption exposure. It deliberately
 // does not infer hidden opponent objectives or predict future actions. An
 // objective is treated as exposed when an opponent is within four network
 // steps; the penalty is a small, explicit route-cost adjustment.
 function objectiveExposure(view,stationId,observerId,weight=0.15){
  let cache=exposureCache.get(view);if(!cache){cache=new Map();exposureCache.set(view,cache);}
  const cacheKey=observerId+'|'+stationId+'|'+weight;if(cache.has(cacheKey))return cache.get(cacheKey);
  const f=view.fields,blockers=f.blockers||[];
  const opponents=f.players.filter(x=>x.id!==observerId).map(x=>({playerId:x.id,stationId:x.stationId,
   distance:B.blockerAwareDist(x.stationId,stationId,x.currentLine||null,blockers)}));
  const nearestDistance=opponents.length?Math.min(...opponents.map(x=>x.distance)):Infinity;
  const exposure=Math.max(0,4-nearestDistance);
  const result={opponentDistances:opponents,nearestOpponentDistance:Number.isFinite(nearestDistance)?nearestDistance:null,
   exposure,penaltyPerStep:exposure*weight,penalty:exposure*weight};cache.set(cacheKey,result);return result;
 }
 function disruptionRoutePlanFrom(view,from,goals,startLine=null,weight=0.15){
  const blockers=view.fields.blockers||[],cache=new Map();
  const dist=(a,b)=>{
   const key=a+'|'+b+'|'+(a===from?(startLine||''):'');
   if(!cache.has(key)){
    const base=B.blockerAwareDist(a,b,a===from?startLine:null,blockers);
    const pressure=(goals||[]).includes(b)?objectiveExposure(view,b,view.fields.players[view.fields.currentIdx].id,weight).exposure:0;
    const risk=pressure*Math.min(base,8)*weight;
    cache.set(key,base+risk);
   }
   return cache.get(key);
  };
  return planRoute(from,goals,dist);
 }

 function routeCostFrom(view,stationId,goals,startLine=null){
  const collected=(goals||[]).includes(stationId);
  const left=(goals||[]).filter(id=>id!==stationId);
  // Once this candidate collects an objective, score the remaining route from
  // the post-collection state. Later route legs are planned without carrying
  // the incoming-line restriction, just as routePlanFrom does after its first leg.
  return {plan:routePlanFrom(view,stationId,left,collected?null:startLine),collected};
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

 // Stateful route commitment. The instance is created once per player/game by
 // game-simulation.js; its memory contains only serialisable primitive values.
 function openPathReachable(from,to,startLine,blockers){
  if(from===to)return true;
  if(blockers.has(to))return false;
  const start=B.STATION_MAP.get(from);if(!start)return false;
  const queue=[],seen=new Set();
  (startLine?[startLine]:[...start.lines]).forEach(line=>queue.push([from,line]));
  while(queue.length){
   const [station,line]=queue.shift(),key=station+'@'+line;if(seen.has(key))continue;seen.add(key);
   if(station===to)return true;
   const st=B.STATION_MAP.get(station);
   if(st&&st.lines.size>1)st.lines.forEach(other=>{if(other!==line)queue.push([station,other]);});
   (B.ADJACENCY[line]?.get(station)||new Set()).forEach(next=>{if(!blockers.has(next))queue.push([next,line]);});
  }
  return false;
 }
 function createCommittedRoutePolicy(options={}){
  const threshold=Number.isFinite(options.switchThreshold)?Math.max(0,options.switchThreshold):0.05;
  const disruptionWeight=Number.isFinite(options.disruptionWeight)?Math.max(0,options.disruptionWeight):0;
  const policyName=options.policyName||(disruptionWeight>0?'disruption-aware':'committed-route-planner');
  const planFrom=(view,from,goals,line)=>disruptionWeight>0?disruptionRoutePlanFrom(view,from,goals,line,disruptionWeight):routePlanFrom(view,from,goals,line);
  const exposureCostForOrder=(view,from,order,startLine)=>{
   if(disruptionWeight<=0)return 0;const blockers=view.fields.blockers||[],observerId=view.fields.players[view.fields.currentIdx].id;let at=from,line=startLine,total=0;
   for(const id of order){const leg=B.blockerAwareDist(at,id,line,blockers),pressure=objectiveExposure(view,id,observerId,disruptionWeight).exposure;total+=pressure*Math.min(leg,8)*disruptionWeight;at=id;line=null;}
   return total;
  };
  const memory={target:null,order:[],lastStation:null,lastBlockerSignature:'',lastRouteCost:null,
   routeChanges:0,materialSwitches:0,forcedReplans:0,reassessments:0,blockerReassessments:0,positionReplans:0,routeAdvances:0,
   targetHistory:[],switchReasons:[],assessments:[]};
  const routeCostForOrder=(view,from,order,startLine)=>{
   const blockers=view.fields.blockers||[];let at=from,line=startLine,cost=0;
   for(const target of order.concat(['sheldonian'])){
    cost+=B.blockerAwareDist(at,target,line,blockers);
    if(target!=='sheldonian'&&disruptionWeight>0){const leg=B.blockerAwareDist(at,target,line,blockers),pressure=objectiveExposure(view,target,view.fields.players[view.fields.currentIdx].id,disruptionWeight).exposure;cost+=pressure*Math.min(leg,8)*disruptionWeight;}
    at=target;line=null;
   }
   return cost;
  };
  function update(view){
   const f=view.fields,p=f.players[f.currentIdx],goals=remaining(p),blockers=f.blockers||[],blockerSignature=[...blockers].sort(stable).join(',');
   const reachableGoals=goals.filter(id=>openPathReachable(p.stationId,id,p.currentLine,blockers));
   const planningGoals=reachableGoals.length?reachableGoals:goals;
   const previousOrder=memory.order.filter(id=>planningGoals.includes(id));
   const stillValid=memory.target&&planningGoals.includes(memory.target)&&openPathReachable(p.stationId,memory.target,p.currentLine,blockers);
   const optimal=planFrom(view,p.stationId,planningGoals,p.currentLine);
   let order=previousOrder,reason=null,forced=false;
   if(!stillValid||!order.length){
    order=optimal.order.slice();reason=memory.target&&goals.includes(memory.target)?'target-unreachable':'target-collected-or-no-plan';forced=true;
   }else{
    if(memory.lastStation&&memory.lastStation!==p.stationId)memory.positionReplans++;
    if(memory.lastBlockerSignature!==blockerSignature&&memory.lastBlockerSignature)memory.blockerReassessments++;
    const committedCost=routeCostForOrder(view,p.stationId,order,p.currentLine);
    const improvement=committedCost-optimal.cost;
    const required=Math.max(1,Math.abs(committedCost)*threshold);
    if(improvement>=required){
     order=optimal.order.slice();reason='materially-better-route';
    }else if(previousOrder.length!==memory.order.length){
     reason='collected-objective';forced=true;
    }
   }
   if(!order.length)order=optimal.order.slice();
   const target=order[0]||'sheldonian';
   const oldTarget=memory.target,oldOrder=memory.order.join('|'),newOrder=order.join('|');
   const commitmentChanged=!!oldTarget&&(target!==oldTarget||oldOrder!==newOrder);
   if(commitmentChanged){
    memory.routeChanges++;
    if(reason==='materially-better-route')memory.materialSwitches++;
    if(forced)memory.forcedReplans++;
    memory.targetHistory.push({from:oldTarget,to:target,reason:reason||'replan'});
    memory.switchReasons.push(reason||'replan');
   }
   const committedCostNow=routeCostForOrder(view,p.stationId,order,p.currentLine);
   const optimalCost=Number.isFinite(optimal.cost)?optimal.cost:routeCostForOrder(view,p.stationId,optimal.order,p.currentLine);
   const routeAdvance=!!(memory.target&&!goals.includes(memory.target));
   if(routeAdvance)memory.routeAdvances++;
   memory.assessments.push({playerId:p.id,turn:f.turn||null,position:p.stationId,line:p.currentLine||null,
    remainingObjectiveCount:goals.length,committedOrder:order.slice(),optimalOrder:(optimal.order||[]).slice(),
    routeAdvance,
    disruptionWeight,committedExposureCost:exposureCostForOrder(view,p.stationId,order,p.currentLine),optimalExposureCost:exposureCostForOrder(view,p.stationId,optimal.order||[],p.currentLine),
    objectiveExposure:(goals||[]).map(id=>({stationId:id,...objectiveExposure(view,id,p.id,disruptionWeight)})),
    committedCost:committedCostNow,optimalCost,absoluteImprovement:committedCostNow-optimalCost,
    relativeImprovement:committedCostNow>0?(committedCostNow-optimalCost)/committedCostNow:0,
    targetValid:!!stillValid,blockerSignature,reason:reason||'retain-commitment',forced:!!forced,
    routeChanged:!!(oldTarget&&(target!==oldTarget||oldOrder!==newOrder))});
   memory.target=target;memory.order=order;memory.lastStation=p.stationId;
   memory.lastBlockerSignature=blockerSignature;
   memory.lastRouteCost=committedCostNow;
   memory.reassessments++;
   return {p,goals,order,target};
  }
  const policy=(type,view,opts)=>{
   if(type==='move'){
    const {p,goals,order,target}=update(view),f=view.fields,recent=p.recentStations||[];
    return opts.moves.map(move=>{
     const hit=goals.includes(move.stationId);
     const result=routeCostForOrder(view,move.stationId,order.filter(x=>x!==move.stationId),hit?null:(move.lineId||p.currentLine));
     const revisit=recent.includes(move.stationId);
     const reverse=recent.length>1&&recent[recent.length-2]===move.stationId;
     const targetDistance=B.blockerAwareDist(move.stationId,target,move.lineId||p.currentLine,f.blockers||[]);
     const score=-result*100+(hit?80:0)-targetDistance*3-(revisit?4:0)-(reverse?8:0)+move.steps*.02;
     return {move,score};
    }).sort((a,b)=>b.score-a.score||b.move.steps-a.move.steps||stable(a.move.stationId,b.move.stationId))[0]?.move;
   }
   // Keep the same commitment for all non-movement decisions. The shared
   // planner remains the evaluator for legal destination options.
   return choose('route-planner',type,view,opts);
  };
  Object.defineProperties(policy,{policyName:{value:policyName},policyVersion:{value:disruptionWeight>0?'3.6.1':'3.5.14'},memory:{get:()=>JSON.parse(JSON.stringify(memory))},switchThreshold:{value:threshold},disruptionWeight:{value:disruptionWeight}});
  return policy;
 }
 function createDisruptionAwareRoutePolicy(options={}){
  return createCommittedRoutePolicy({...options,disruptionWeight:Number.isFinite(options.disruptionWeight)?options.disruptionWeight:0.15,policyName:'disruption-aware'});
 }


 // Experimental commitment policies: both advance the existing route suffix
 // after collecting its current target. The threshold variant may replace that
 // suffix when a freshly optimised route is materially cheaper.
 function createAdvancingRoutePolicy(mode='advance-only',options={}){
  const defaultThreshold=mode==='advance-threshold-05'?0.05:mode==='advance-threshold-30'?0.30:0.15;
  const threshold=Number.isFinite(options.switchThreshold)?Math.max(0,options.switchThreshold):defaultThreshold;
  const policyName=mode;
  const allowMaterialSwitch=mode.startsWith('advance-threshold');
  const replanEveryAssessment=mode==='advance-replan';
  if(!['advance-only','advance-replan','advance-threshold','advance-threshold-05','advance-threshold-30'].includes(mode))throw new Error(`Unknown advancing route mode: ${mode}`);
  const memory={target:null,order:[],lastStation:null,lastBlockerSignature:'',lastRouteCost:null,
   routeChanges:0,materialSwitches:0,forcedReplans:0,reassessments:0,blockerReassessments:0,positionReplans:0,routeAdvances:0,
   targetHistory:[],switchReasons:[],assessments:[],suppressedNoOpMoves:0,commitmentSinceTurn:null,
   lastObjectiveSetSignature:null,lastRemainingObjectiveCount:null};
  const routeCostForOrder=(view,from,order,startLine)=>{
   const blockers=view.fields.blockers||[];let at=from,line=startLine,cost=0;
   for(const target of order.concat(['sheldonian'])){cost+=B.blockerAwareDist(at,target,line,blockers);at=target;line=null;}
   return cost;
  };
  function update(view){
   const f=view.fields,p=f.players[f.currentIdx],goals=remaining(p),blockers=f.blockers||[],blockerSignature=[...blockers].sort(stable).join(',');
   const reachableGoals=goals.filter(id=>openPathReachable(p.stationId,id,p.currentLine,blockers));
   const planningGoals=reachableGoals.length?reachableGoals:goals;
   const previousOrder=memory.order.filter(id=>planningGoals.includes(id));
   const previousCommittedOrder=memory.order.slice(),previousRemainingCommittedOrder=memory.order.filter(id=>goals.includes(id)),previousTarget=memory.target;
   const previousBlockerSignature=memory.lastBlockerSignature;
   const previousPosition=memory.lastStation;
   const previousObjectiveSetSignature=memory.lastObjectiveSetSignature;
   const previousRemainingObjectiveCount=memory.lastRemainingObjectiveCount;
   const hadPlan=!!memory.target||memory.order.length>0;
   const previousCommitmentCost=hadPlan?routeCostForOrder(view,p.stationId,previousRemainingCommittedOrder,p.currentLine):null;
   const previousCommitmentAgeTurns=Number.isInteger(memory.commitmentSinceTurn)&&Number.isInteger(f.turn)?Math.max(0,f.turn-memory.commitmentSinceTurn):null;
   const targetCollected=!!memory.target&&!goals.includes(memory.target);
   const targetReachable=!!memory.target&&goals.includes(memory.target)&&openPathReachable(p.stationId,memory.target,p.currentLine,blockers);
   const unreachableCommitted=memory.order.some(id=>goals.includes(id)&&!reachableGoals.includes(id));
   const optimal=routePlanFrom(view,p.stationId,planningGoals,p.currentLine);
   let order=previousOrder.slice(),reason='retain-commitment',forced=false;
   if(!hadPlan){order=optimal.order.slice();reason='initial-plan';}
   else if(unreachableCommitted){order=optimal.order.slice();reason=memory.target&&goals.includes(memory.target)?'target-unreachable':'committed-objective-unreachable';forced=true;}
   else if(targetCollected){
    if(!goals.length){order=[];reason='target-collected-advance';}
    else if(order.length&&openPathReachable(p.stationId,order[0],p.currentLine,blockers)){reason='target-collected-advance';}
    else {order=optimal.order.slice();reason='no-valid-committed-route';forced=true;}
   }else if(!targetReachable){order=optimal.order.slice();reason='target-unreachable';forced=true;}
   else if(!order.length){order=optimal.order.slice();reason='no-valid-committed-route';forced=true;}
   else if(memory.order.some(id=>!goals.includes(id))){reason='collected-later-objective';}

   const committedCost=routeCostForOrder(view,p.stationId,order,p.currentLine);
   const improvement=committedCost-optimal.cost;
   const required=Math.max(1,Math.abs(committedCost)*threshold);
   if(allowMaterialSwitch&&!forced&&reason!=='initial-plan'&&improvement>=required){
    order=optimal.order.slice();reason='materially-better-route';
   }
   if(!order.length&&goals.length){order=optimal.order.slice();if(reason==='retain-commitment')reason='no-valid-committed-route';forced=true;}
   if(replanEveryAssessment&&!forced&&hadPlan){order=optimal.order.slice();reason='reoptimise-every-assessment';}
   const target=order[0]||'sheldonian';
   const oldTarget=memory.target,oldOrder=memory.order.join('|'),newOrder=order.join('|');
   const changed=!!oldTarget&&(target!==oldTarget||oldOrder!==newOrder);
   const commitmentOrderChanged=oldOrder!==newOrder||oldTarget!==target;
   const objectiveCollected=memory.order.some(id=>!goals.includes(id));
   if(objectiveCollected)memory.routeAdvances++;
   const normalAdvance=objectiveCollected&&(reason==='target-collected-advance'||reason==='collected-later-objective');
   if(changed&&!normalAdvance){memory.routeChanges++;if(reason==='materially-better-route')memory.materialSwitches++;if(forced)memory.forcedReplans++;memory.targetHistory.push({from:oldTarget,to:target,reason});memory.switchReasons.push(reason);}
   if(memory.lastStation&&memory.lastStation!==p.stationId)memory.positionReplans++;
   if(memory.lastBlockerSignature&&memory.lastBlockerSignature!==blockerSignature)memory.blockerReassessments++;
   const committedCostNow=routeCostForOrder(view,p.stationId,order,p.currentLine);
   const optimalCost=Number.isFinite(optimal.cost)?optimal.cost:routeCostForOrder(view,p.stationId,optimal.order,p.currentLine);
   const blockerChanged=!!previousBlockerSignature&&previousBlockerSignature!==blockerSignature;
   const positionChanged=!!previousPosition&&previousPosition!==p.stationId;
   // Track the actual remaining objective set independently of the committed
   // route: a route may intentionally contain only currently reachable goals.
   const currentObjectiveSetSignature=goals.slice().sort(stable).join('|');
   const objectiveSetChanged=previousObjectiveSetSignature!==null&&previousObjectiveSetSignature!==currentObjectiveSetSignature;
   if(memory.commitmentSinceTurn===null||commitmentOrderChanged)memory.commitmentSinceTurn=Number.isInteger(f.turn)?f.turn:null;
   memory.assessments.push({playerId:p.id,turn:f.turn||null,position:p.stationId,line:p.currentLine||null,
    remainingObjectiveCount:goals.length,previousRemainingObjectiveCount:previousRemainingObjectiveCount===null?null:previousRemainingObjectiveCount,
    currentRemainingObjectiveCount:goals.length,previousTarget,previousCommittedOrder,previousRemainingCommittedOrder,previousCommitmentCost,previousCommitmentAgeTurns,
    previousTargetReachable:!!(previousTarget&&goals.includes(previousTarget)&&openPathReachable(p.stationId,previousTarget,p.currentLine,blockers)),
    blockerChanged,positionChanged,objectiveSetChanged,commitmentOrderChanged,
    switchThreshold:threshold,replanEveryAssessment,voluntarySwitch:!!(changed&&!normalAdvance&&!forced),
    switchOpportunity:!!(allowMaterialSwitch&&!forced&&reason!=='initial-plan'),
    preSwitchCommittedCost:committedCost,preSwitchRouteCostRegret:improvement,requiredSwitchImprovement:required,
    committedOrder:order.slice(),optimalOrder:(optimal.order||[]).slice(),
    committedCost:committedCostNow,optimalCost,routeCostRegret:improvement,selectedRouteCostRegret:committedCostNow-optimalCost,absoluteImprovement:committedCostNow-optimalCost,
    relativeImprovement:committedCostNow>0?(committedCostNow-optimalCost)/committedCostNow:0,
    targetValid:target==='sheldonian'||openPathReachable(p.stationId,target,p.currentLine,blockers),blockerSignature,reason,forced:!!forced,routeAdvance:!!objectiveCollected,routeChanged:!!(changed&&!normalAdvance)});
   memory.target=target;memory.order=order;memory.lastStation=p.stationId;memory.lastBlockerSignature=blockerSignature;memory.lastRouteCost=committedCostNow;memory.lastObjectiveSetSignature=currentObjectiveSetSignature;memory.lastRemainingObjectiveCount=goals.length;memory.reassessments++;
   return {p,goals,order,target};
  }
  const policy=(type,view,opts)=>{
   if(type==='move'){
    const {p,goals,order,target}=update(view),f=view.fields,recent=p.recentStations||[];
    const legalMoves=opts.moves||[];
    // A true no-op is staying at the same station on the same line. Do not
    // let route-cost arithmetic select it when any legal move makes progress.
    // Zero-step interchange changes remain eligible because the line changes.
    const hasPositiveDistance=legalMoves.some(move=>move.steps>0||move.stationId!==p.stationId);
    const candidates=hasPositiveDistance?legalMoves.filter(move=>{
     const noOp=move.stationId===p.stationId&&(move.lineId||p.currentLine)===(p.currentLine||null)&&!(move.steps>0);
     if(noOp)memory.suppressedNoOpMoves++;
     return !noOp;
    }):legalMoves;
    return candidates.map(move=>{
     const hit=goals.includes(move.stationId);
     const result=routeCostForOrder(view,move.stationId,order.filter(x=>x!==move.stationId),hit?null:(move.lineId||p.currentLine));
     const revisit=recent.includes(move.stationId),reverse=recent.length>1&&recent[recent.length-2]===move.stationId;
     const targetDistance=B.blockerAwareDist(move.stationId,target,move.lineId||p.currentLine,f.blockers||[]);
     return {move,score:-result*100+(hit?80:0)-targetDistance*3-(revisit?4:0)-(reverse?8:0)+move.steps*.02};
    }).sort((a,b)=>b.score-a.score||b.move.steps-a.move.steps||stable(a.move.stationId,b.move.stationId))[0]?.move;
   }
   return choose('route-planner',type,view,opts);
  };
  Object.defineProperties(policy,{policyName:{value:policyName},policyVersion:{value:'3.5.14'},memory:{get:()=>JSON.parse(JSON.stringify(memory))},switchThreshold:{value:threshold},replanEveryAssessment:{value:replanEveryAssessment}});
  return policy;
 }

 function createPolicy(kind){
  if(!['fresher','commuter','don','route-planner'].includes(kind))throw new Error(`Unknown Oxford policy: ${kind}`);
  const policy=(type,view,options)=>choose(kind,type,view,options);
  Object.defineProperties(policy,{policyName:{value:kind},policyVersion:{value:kind==='route-planner'?'3.5.2':'2.9.0'}});
  return policy;
 }
 const createPolicies=()=>({easy:createPolicy('fresher'),medium:createPolicy('commuter'),hard:createPolicy('don')});
 root.OxfordAIPolicies=Object.freeze({createPolicy,createCommittedRoutePolicy,createDisruptionAwareRoutePolicy,createAdvancingRoutePolicy,createPolicies,scoreMove,planRoute,routePlannerMove,routePlanFrom,routeCostFrom,objectiveExposure,disruptionRoutePlanFrom});
})(typeof window!=='undefined'?window:globalThis);
