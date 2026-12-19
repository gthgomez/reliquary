// Usage from a Reliquary checkout: node scripts/combat-audit.mjs . [pre-fix-root post-fix-root [pre-tell-root post-tell-root]]
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {chromium} from 'playwright';

const roots = process.argv.slice(2);
if (!roots.length) roots.push('.');
const load = (dir, file) => import(pathToFileURL(resolve(dir, 'src/game/'+file+'.ts')));
const rng = seed => () => ((seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const fixtures = [
  ['wild', [['dewslime',8]]], ['wild', [['mothwisp',12]]],
  ['trial', [['gutterrat',9], ['briarling',10]]], ['trial', [['fenwitch',17], ['rootwight',18]]],
];
function team(makeBeast, rows, prefix) {
  return rows.map(([id,level],i)=>({...makeBeast(id,level,{random:()=>0.5}),uid:prefix+i}));
}
const party = [['emberkit',10],['briarling',10]];
const bag = {tonic:2,nectar:1,salve:1,common_sigil:3};
async function audit(root) {
  const {makeBeast,SKILLS} = await load(root,'content');
  const {BattleSession,legalSkillIdsForDraft} = await load(root,'systems/battle-session');
  const {createChronicleState} = await load(root,'systems/chronicle');
  function start(f,seed) {
    const [kind,foes] = fixtures[f], wild = kind==='wild';
    const session = new BattleSession({
      battleId:'pilot',kind,bg:wild?'grass':'keep',canBind:wild,canFlee:wild,
      trainerName:wild?undefined:'Warden Cael',wildMapName:wild?'Briar Road':undefined,
      party:team(makeBeast,party,'p'),foes:team(makeBeast,foes,'f'),box:[],playerIndex:0,
      inventory:{...bag},flags:{},seen:{},caught:{},records:{},milestones:{},habitats:{},
      chronicle:createChronicleState(),gold:100,random:rng(seed)
    });
    session.finishEntryImmediate();
    return session;
  }
  function options(s) {
    const draft=s.getDraftSnapshot();
    return [
      {kind:'strike'},
      ...legalSkillIdsForDraft(draft).map(techniqueId=>({kind:'skill',techniqueId})),
      ...['tonic','nectar','salve'].map(itemId=>({kind:'item',itemId})),
      ...draft.party.map(b=>({kind:'switch',uid:b.uid})),
      {kind:'bind',sigilId:'common_sigil'},{kind:'flee'}
    ].filter(c=>s.validate(s.decision(),c)===null);
  }
  function act(s,c) {
    const decision=s.decision();
    const r=s.submitAndDrainInstant({decision,command:c});
    assert.ok(r.ok,JSON.stringify(r));
    const errors=new Set();
    for(const a of r.batch.actions) {
      for(const e of a.announce) {
        if(['action','switch-in','switch-out'].includes(e.kind) && a.impact.some(x=>x.kind===e.kind && x.actor?.uid===e.actor?.uid))
          errors.add('repeat-'+a.action);
      }
    }
    const v=r.view;
    for(const b of [v.actors.player,v.actors.foe,...v.actors.reserves]) {
      assert.ok(b.hp>=0 && b.hp<=b.hpMax && b.mp>=0 && b.mp<=b.mpMax);
    }
    assert.deepEqual(s.submit({decision,command:c}),{ok:false,reason:'stale'});
    assert.deepEqual(s.view(),v);
    if(v.outcome) assert.deepEqual(s.buildSettledOutcome(),s.buildSettledOutcome());
    return errors;
  }
  function replay(f,seed,trace,error) {
    const s=start(f,seed);
    for (const c of trace) {
      if(s.validate(s.decision(),c)!==null) return false;
      if(act(s,c).has(error)) return true;
    }
    return false;
  }
  function reduce(f,seed,trace,error) {
    let t=trace.slice();
    for(let i=0;i<t.length;) {
      const candidate=t.filter((_,j)=>j!==i);
      if(replay(f,seed,candidate,error)) {t=candidate;i=0;} else i++;
    }
    assert.ok(replay(f,seed,t,error));
    return t;
  }
  function run(policy) {
    const states=new Set(), hits={}, actions={},outcomes={},coverage=[], findings={};
    let total=0;
    for (let f=0;f<fixtures.length;f++) {
      let episodes=0, remaining=250;
      const unique=new Set();
      while(remaining>0) {
        const seed=1000*(f+1)+episodes++, s=start(f,seed), pick=rng(seed^0x5991c);
        const trace=[];
        while(!s.view().outcome && remaining>0) {
          const v=s.view(), {player,foe}=v.actors;
          const opts=options(s); assert.ok(opts.length);
          // Count distinct decision contexts, excluding raw RNG, turn, UID and exact HP.
          const context=b=>[b.speciesId,b.condition?.id||null,Math.ceil(4*b.hp/b.hpMax)];
          const key=JSON.stringify([f,v.phase,context(player),context(foe),v.intent?.skillId,opts]);
          unique.add(key); states.add(key);
          const tonic=opts.find(c=>c.itemId==='tonic');
          const attack=opts.filter(c=>c.kind==='skill' && SKILLS[c.techniqueId].power>0)
            .sort((a,b)=>SKILLS[b.techniqueId].power-SKILLS[a.techniqueId].power)[0];
          const c=policy==='generated'? opts[Math.floor(pick()*opts.length)]
            : policy==='tactical'? ((tonic && player.hp<=player.hpMax*0.42)?tonic:attack??opts[0])
            : opts[0];
          trace.push(c); remaining--; total++;
          actions[c.kind]=(actions[c.kind]||0)+1;
          for(const error of act(s,c)) {
            hits[error]=(hits[error]||0)+1;
            findings[error]??={f,seed,trace:[...trace],index:total};
          }
        }
        const result=s.view().outcome?.kind??'budget-cutoff';
        outcomes[result]=(outcomes[result]||0)+1;
      }
      coverage.push(unique.size);
    }
    for(const [error,item] of Object.entries(findings)) item.minimized=reduce(item.f,item.seed,item.trace,error);
    return {policy,total,distinct:states.size,coverage,actions,outcomes,hits,findings};
  }
  const profiles=['strike','tactical','generated'].map(run);
  return {profiles,replay};
}

// Same complete game API in Node and Chromium. No artwork, physical controls or server needed.
function play(ReliquaryGame,makeBeast,speed) {
  globalThis.requestAnimationFrame??=()=>0;
  const records=[];
  for(let f=0;f<fixtures.length;f++) for(let seed=1;seed<=(f===0?11:10);seed++) {
    const [kind,foes]=fixtures[f];
    const game=new ReliquaryGame({random:rng(seed)});
    Object.assign(game,{mode:'world',lifecycle:'booted',mapId:'briar_road',party:team(makeBeast,party,'p'),inventory:{...bag}});
    if(seed===11) Object.assign(game.party[0],{status:"freeze",statusTurns:2});
    game.setBattleSpeed(speed);
    const opponents=team(makeBeast,foes,'f');
    if(kind==='wild') game.beginWild(opponents[0]); else game.beginWarden(opponents);
    const s=game.battleSession;
    const steps=[];
    for(let turn=0;turn<=80;turn++) {
      let frames=0;
      while(s.view().phase==='entry'||s.view().phase==='playing') {
        if(++frames>1000) throw Error('stalled presentation');
        game.loop((game.lastTs||0)+16);
      }
      const v=s.view();
      const snapshot=b=>[b.speciesId,b.hp,b.mp,b.condition?.id||null];
      steps.push([v.phase,snapshot(v.actors.player),snapshot(v.actors.foe),v.actors.reserves.map(snapshot),v.outcome?.kind||null,game.battle.phase,
        v.actors.inventory,v.actors.player.exp,v.outcome?.reward??null,
        v.history.filter(e=>e.kind==='interrupt').map(e=>[e.turn,e.reason,e.actor.side])]);
      if(v.outcome) break;
      if(turn===80) throw Error('battle did not end');
      if(game.battle.phase==='party') game.chooseBattle(game.party.findIndex(b=>b.hp>0));
      else if(turn%2===1 && game.battleSkillIds().length && v.actors.player.mp===v.actors.player.mpMax) {
        game.chooseBattleCommand('Skill'); game.chooseBattle(0);
      } else game.chooseBattleCommand('Strike');
    }
    records.push({f,seed,steps});
  }
  return records;
}
async function parity(root) {
  const {ReliquaryGame}=await load(root,'engine'), {makeBeast}=await load(root,'content');
  const expected=play(ReliquaryGame,makeBeast,'instant');
  assert.ok(expected.some(x=>x.steps.at(-1)[8]));
  assert.ok(expected.some(x=>x.steps.at(-1)[4]==='defeat'));
  assert.ok(expected.find(x=>x.seed===11).steps.some(step=>step[9].some(e=>e[1]==='freeze')));
  const contents=`
    import {ReliquaryGame} from './src/game/engine.ts';
    import {makeBeast} from './src/game/content.ts';
    const rng=${rng},fixtures=${JSON.stringify(fixtures)},party=${JSON.stringify(party)},bag=${JSON.stringify(bag)};
    ${team}
    ${play}
    globalThis.runCombat=speed=>play(ReliquaryGame,makeBeast,speed);
  `;
  const bundle=await build({stdin:{contents,resolveDir:resolve(root)},bundle:true,format:'esm',write:false});
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
  try {
    const page=await browser.newPage();
    await page.route('**/*',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>Combat parity</title>'}));
    await page.goto('http://localhost/');
    await page.addScriptTag({type:'module',content:bundle.outputFiles[0].text});
    await page.waitForFunction(()=>typeof globalThis.runCombat==='function');
    const comparisons=[];
    for(const speed of ['instant','normal','fast']) {
      const observed=await page.evaluate(speed=>globalThis.runCombat(speed),speed);
      assert.deepEqual(observed,expected);
      comparisons.push({speed,matched:observed.length,checkpoints:observed.reduce((n,x)=>n+x.steps.length,0)});
    }
    return {chromium:browser.version(),comparisons,expected};
  } finally {await browser.close();}
}
async function openingTell(root) {
  const {BattleSession}=await load(root,'systems/battle-session');
  const {createChronicleState}=await load(root,'systems/chronicle');
  const {makeBeast}=await load(root,'content');
  const s=new BattleSession({
    battleId:'opening',kind:'boss',bg:'keep',encounterId:'cairnmaw_trial',
    canBind:false,canFlee:false,party:team(makeBeast,party,'p'),foes:team(makeBeast,[['cairnmaw',21]],'f'),
    box:[],playerIndex:0,inventory:{...bag},flags:{},seen:{},caught:{},records:{},milestones:{},
    habitats:{},chronicle:createChronicleState(),gold:100,random:rng(421)
  });
  const opening=s.view().intent?.skillName??null;
  s.finishEntryImmediate();
  const firstDecision=s.view().intent?.skillName??null;
  assert.equal(firstDecision,'Cairn Breath');
  return {opening,firstDecision};
}
assert.ok([1,3,5].includes(roots.length),'expected current root and zero, one or two paired historical roots');
const opening=await Promise.all([roots[0],...roots.slice(3)].map(openingTell));
if(opening.length===3) assert.deepEqual(opening.map(x=>x.opening===x.firstDecision),[true,false,true]);
const results=[];
for (const root of roots.slice(0,3)) results.push(await audit(root));
const controls=[];
if(results.length===3) {
  for(const [error,item] of Object.entries(results[1].profiles[2].findings)) {
    const reproduced=results.map(r=>r.replay(item.f,item.seed,item.minimized,error));
    assert.deepEqual(reproduced,[false,true,false]);
    controls.push({error,reproduced});
  }
  assert.ok(controls.length);
}
const browser=await parity(roots[0]);
console.log(JSON.stringify({node:process.version,opening,fixtures,party,results:results.map(r=>r.profiles),controls,browser},null,2));
assert.equal(opening[0].opening,opening[0].firstDecision);
assert.ok(!results[0].profiles.some(p=>Object.keys(p.hits).length),'current regression');
