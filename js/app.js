/* Gradus 対位法ドリル — app.js(画面・操作・保存・音・MIDI)
 * 計算は engine.js(GE)。重い計算は worker.js 経由で task() から呼ぶ。
 */
(function(){
'use strict';
const G=window.GE;
const T=window.GT;   // 調性版(js/tonal.js)
const X=window.GX;   // MusicXML の書き出し・読み込み(js/exchange.js)
const {LETTERS,N,midi,nameOf,noteStr,cpy,ivName,FUX,MODES,FUX_NOTES,modeOf,SPECIES,PATTERNS,PAT_FIRST,PAT_MID,hasEighth,
  defaultRhythm,RULES,RULE_LV,PRESETS,INJECT,buildSlots,skey,valsOf,editable,analyze,cfIssues,parseCF,migrateIds}=G;
const LEFT=G.LEFT;
const SAMPLE={'1-dorian-above':'A4 A4 B4 A4 B4 D5 C5 D5 D5 C5 D5'};
const $=s=>document.querySelector(s);
const esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
// A chord name in HTML, typeset by the shared part (D81: the chosen font, ♭ ♯ ° ø as chord-symbol glyphs)
const cnH=nm=>`<span class="dojo-cn">${DojoUI.chordName.html(nm)}</span>`;

/* ================= worker ================= */
let worker=null,wseq=0;const wwait={};
function runLocal(type,a){
  if(type==='solve')return G.solveFor(a.sp,a.cf,a.above,a.rhythm,a.ties,a.ms||2500);
  if(type==='genCF')return G.genCFChecked(a.mode,a.len,a.sps,a.budget||9000);
  if(type==='question')return G.makeQuestion(a.rule,a.prefSp);
  if(type==='cfSolvable')return G.cfSolvable(a.notes,a.sps,a.ms||600);
  if(type==='drill')return window.GD.make(a.id);
  throw new Error('unknown task '+type);
}
function runPendingLocally(){
  for(const [id,w] of Object.entries(wwait)){delete wwait[id];setTimeout(()=>{try{w.res(runLocal(w.type,w.args));}catch(e){w.rej(e);}},10);}
}
function failoverWorker(){
  if(!worker)return;try{worker.terminate();}catch(e){}worker=null;runPendingLocally();
}
// A task posted on a channel (e.g. 'drill') replaces an older one on the same channel that has not answered yet.
// The worker runs one task at a time and cannot be interrupted, so it is restarted; other waiting tasks are re-sent.
function supersede(chan){
  const old=Object.keys(wwait).filter(id=>wwait[id].chan===chan);if(!old.length||!worker)return;
  try{worker.terminate();}catch(e){}worker=null;
  for(const id of old){const w=wwait[id];delete wwait[id];w.rej(new Error('superseded'));}
  initWorker();
  if(!worker){runPendingLocally();return;}
  for(const [id,w] of Object.entries(wwait))worker.postMessage({id:+id,type:w.type,args:w.args});
}
function initWorker(){
  try{
    worker=new Worker('js/worker.js');
    worker.onmessage=e=>{const {id,ok,result,error}=e.data||{};const w=wwait[id];if(!w)return;delete wwait[id];ok?w.res(result):w.rej(new Error(error));};
    worker.onerror=ev=>{if(ev&&ev.preventDefault)ev.preventDefault();failoverWorker();};
  }catch(e){worker=null;}
}
function task(type,args,chan){
  if(chan)supersede(chan);
  if(worker)return new Promise((res,rej)=>{const id=++wseq;wwait[id]={res,rej,type,args,chan};worker.postMessage({id,type,args});});
  return new Promise((res,rej)=>setTimeout(()=>{try{res(runLocal(type,args));}catch(e){rej(e);}},20));
}

/* ================= storage ================= */
// Saved through the shared DojoUI.createStore (QUEUE T67): it reads gradus-v3, else gradus-v2 (read only,
// never changed or removed: D25), batches writes and flushes them when the page is hidden. The keys and
// the stored JSON are exactly as before; `store` and `tstore` stay the app's data objects, and each
// write hands the current object to its DojoUI store (the app replaces them on import and reset).
const STORE=G.STORE_KEY;
const storeDefaults=()=>({drafts:{},prefs:{},history:[],stats:{},cfs:[],cfSeq:0,drillStats:{}});
let store=storeDefaults();
let mainStore=null,tonalStore=null;
// Stored and imported data are checked entry by entry: one broken entry (e.g. from a hand-edited export) must not stop the app.
const isObj=o=>!!o&&typeof o==='object'&&!Array.isArray(o);
const okNote=n=>isObj(n)&&Number.isInteger(n.s)&&n.s>=0&&n.s<70&&[-1,0,1].includes(n.a);
const okNoteStr=t=>typeof t==='string'&&t.trim().split(/\s+/).every(x=>/^[A-G][#b]?\d$/.test(x));
function cleanCp(cp){const r={};if(isObj(cp))for(const[k,v]of Object.entries(cp))if(/^\d+:\d+(\.5)?$/.test(k)&&okNote(v))r[k]={s:v.s,a:v.a};return r;}
const cleanArr=a=>Array.isArray(a)?a:[];
function normStore(){
  const d={};for(const[k,v]of Object.entries(isObj(store.drafts)?store.drafts:{})){
    if(k.startsWith('_seen_'))d[k]=1;else if(isObj(v))d[k]={cp:cleanCp(v.cp),rhythm:cleanArr(v.rhythm),ties:cleanArr(v.ties)};}
  store.drafts=d;
  store.prefs=isObj(store.prefs)?store.prefs:{};
  store.history=cleanArr(store.history).filter(e=>isObj(e)&&SPECIES[e.sp]&&typeof e.id==='string'&&isObj(e.cp))
    .map(e=>({...e,cp:cleanCp(e.cp),rhythm:cleanArr(e.rhythm),ties:cleanArr(e.ties),cfNotes:okNoteStr(e.cfNotes)?e.cfNotes:undefined}));
  store.stats=isObj(store.stats)?Object.fromEntries(Object.entries(store.stats).filter(([k,v])=>RULES[k]&&isObj(v))):{};
  store.cfs=cleanArr(store.cfs).filter(e=>isObj(e)&&typeof e.id==='string'&&okNoteStr(e.notes)&&e.notes.trim().split(/\s+/).length>=2);
  store.cfSeq=Number.isInteger(store.cfSeq)?store.cfSeq:0;
  store.drillStats=isObj(store.drillStats)?Object.fromEntries(Object.entries(store.drillStats).filter(([,v])=>isObj(v)&&Number.isFinite(v.n)&&Number.isFinite(v.ok))):{};
}
function loadStore(){
  // Rule ids are migrated whichever key the data came from (as G.readStore did), then checked entry by entry.
  mainStore=DojoUI.createStore({key:STORE,legacy:[G.OLD_STORE_KEY],defaults:storeDefaults,
    normalize:d=>{store=migrateIds(d);normStore();return store;}});
  mainStore.onFail(storeFailed);
  store=mainStore.data;
  if(mainStore.from)return;
  try{
    const old=JSON.parse(localStorage.getItem('gradus-drafts-v1')||'null');
    if(old&&old.drafts){
      for(const k in old.drafts){
        if(k.startsWith('_seen_')){store.drafts['_seen_1-'+k.slice(6)]=1;continue;}
        const cp={};(old.drafts[k]||[]).forEach((x,m)=>{if(x)cp[m+':0']=x;});store.drafts['1-'+k]={cp};
      }
      store.prefs={sp:1,mode:old.mode,above:old.above};normStore();
    }
  }catch(e){}
}
// Every note entry saves the draft, and the store also carries up to 300 saved answers, so writes are batched
// (at most one per 400 ms, DojoUI's default) and flushed when the page is hidden or closed.
// Both stores report a failed write; one notice covers both until a write works again.
let failShown=false;
function storeFailed(){if(failShown)return;failShown=true;toast('ブラウザに保存できませんでした(保存容量が足りない可能性があります)。記録タブの「書き出し」で控えを取ってください。');}
function syncStores(){mainStore.data=store;if(tdirty)tonalStore.data=tstore;}
function persistNow(){syncStores();const ok=mainStore.saveNow()&&(!tdirty||tonalStore.saveNow());if(ok)failShown=false;}
function persist(){syncStores();mainStore.save();if(tdirty)tonalStore.save();}
/* 調性版の保存(D25・DESIGN 4.4): 別のキー gradus-tonal-v1 に {drafts, prefs, history, stats} を置き、gradus-v3 の構造は変えない
 * (古い版が調性版のデータを厳格版の記録と取り違えないように)。版の選択だけは gradus-v3 の prefs.edition に置く(古い版は読まない) */
const TSTORE='gradus-tonal-v1';
let tstore={drafts:{},prefs:{},history:[],stats:{}};
const okSp=x=>!!SPECIES[x];
function normTStore(){
  // 課題 id は T.taskById で今の id に直す(2026-11-28 までの固定の10題の id t-c-1 などを、進行:調 の id に読み替える)
  const canon=id=>{const t=T.taskById(id);return t?t.id:null;};
  const d={};for(const[k,v]of Object.entries(isObj(tstore.drafts)?tstore.drafts:{})){const m=k.match(/^([1-5])-(.+)$/),id=m&&canon(m[2]);
    if(id&&isObj(v)&&!d[m[1]+'-'+id])d[m[1]+'-'+id]={cp:cleanCp(v.cp),rhythm:cleanArr(v.rhythm),ties:cleanArr(v.ties)};}
  tstore.drafts=d;
  const pf=isObj(tstore.prefs)?tstore.prefs:{},sl=isObj(pf.sel)?pf.sel:{};
  const sel={prog:sl.prog==='random'||T.progById(sl.prog)?sl.prog:'p1',root:sl.root==='random'||(Number.isInteger(sl.root)&&sl.root>=0&&sl.root<12)?sl.root:0,
    mode:['random','major','minor'].includes(sl.mode)?sl.mode:'major'};
  tstore.prefs={sp:okSp(pf.sp)?pf.sp:1,task:canon(pf.task)||T.TASKS[0].id,sel,levels:cleanLevels(pf.levels,'tonal')};
  tstore.history=cleanArr(tstore.history).filter(e=>isObj(e)&&okSp(e.sp)&&typeof e.id==='string'&&canon(e.task)&&isObj(e.cp))
    .map(e=>({...e,task:canon(e.task),key:e.sp+'-'+canon(e.task),cp:cleanCp(e.cp),rhythm:cleanArr(e.rhythm),ties:cleanArr(e.ties)}));
  tstore.stats=isObj(tstore.stats)?Object.fromEntries(Object.entries(tstore.stats).filter(([k,v])=>T.NAMES[k]&&isObj(v))):{};
}
function loadTStore(){
  tonalStore=DojoUI.createStore({key:TSTORE,defaults:()=>({drafts:{},prefs:{},history:[],stats:{}}),
    normalize:d=>{tstore=d;normTStore();return tstore;}});
  tonalStore.onFail(storeFailed);
  tstore=tonalStore.data;
}
let tdirty=false;   // 調性版を使うまでは gradus-tonal-v1 を作らない

/* ================= cantus firmus entries ================= */
function cfEntry(id){
  if(FUX_NOTES[id])return {id,kind:'fux',notes:FUX_NOTES[id],label:`${MODES[id].name}(${LETTERS[FUX_NOTES[id][FUX_NOTES[id].length-1].s%7]})`,short:`${MODES[id].name}(フックス)`};
  const e=store.cfs.find(x=>x.id===id);
  return e?{id,kind:e.kind,notes:e.notes.split(' ').map(N),label:e.label,short:e.label}:null;
}
const cfNotes=id=>(cfEntry(id)||cfEntry('dorian')).notes;

/* ================= state ================= */
const H=6,TOP=26,SMAX=45,SMIN=14,GAP=30;
const y=s=>TOP+(SMAX-s)*H+(s<=27?GAP:0);
function stepAt(yy){if(yy>y(28)+H+GAP/2)return Math.min(27,Math.round(SMAX-(yy-TOP-GAP)/H));return Math.max(28,Math.round(SMAX-(yy-TOP)/H));}
const NOTE_BOTTOM=y(SMIN);
const state={edition:'strict',task:null,tsel:{prog:'p1',root:0,mode:'major'},cross:false,cfTemp:null,view:'practice',sp:1,mode:'dorian',above:true,cp:{},rhythm:[],ties:[],sel:0,
  hints:false,fb:'live',ivMode:'raw',levels:{},zoom:1,checkedSig:null,compare:null,focus:[],hist:[],future:[],example:false,playing:false,playSlot:-1};
const busy={cmp:false,gen:false,review:false,custom:false,fill:false};
let review=null,stash=null,curS=[],curV=[],lastR=null,clefFit=null,drawer=null;
const tonal=()=>state.edition==='tonal';
const curTask=()=>T.taskById(state.task)||T.TASKS[0];
const cf=()=>state.cfTemp||(tonal()?T.bassOf(curTask()):cfNotes(state.mode));
const dkey=()=>tonal()?`${state.sp}-${curTask().id}`:`${state.sp}-${state.mode}-${state.above?'above':'below'}`;
// 下書き・記録・規則の集計は版ごと(厳格版は gradus-v3、調性版は gradus-v3 とは別の gradus-tonal-v1)
const drafts=()=>tonal()?tstore.drafts:store.drafts;
const hist=()=>tonal()?tstore.history:store.history;
const stats=()=>tonal()?tstore.stats:store.stats;
const ruleNames=()=>tonal()?T.NAMES:RULES;
// 判定: 厳格版は engine.js の analyze、調性版は tonal.js の analyze(同じ ctx、同じ形の結果)
const judgeNow=c=>tonal()?T.analyze(c,curTask()):analyze(c);
// 入力の既定の臨時記号: 調性版は調号の音(ト長調で F を押すと F♯)
const defA=s=>tonal()?T.keyAlter(curTask(),s):0;
const cmpKey=()=>dkey()+'|'+JSON.stringify([state.rhythm,state.ties]);
const sig=()=>cmpKey()+'|'+JSON.stringify(state.cp);
// Review questions are built and checked against the strict (fux) rules, so the user's levels apply everywhere else.
const ctx=()=>({sp:state.sp,cf:cf(),above:state.above,slots:curS,vals:curV,rhythm:state.rhythm,ties:state.ties,
  levels:state.view==='review'||!Object.keys(state.levels).length?undefined:state.levels});
// state.levels holds only the rules that differ from the edition's default (RULE_LV for fux, the tonal-2v levels for tonal).
// 判定の基準は版ごとに持つ(DESIGN 4.4): 厳格版は gradus-v3 の prefs.levels、調性版は gradus-tonal-v1 の prefs.levels
const PRESETS_T={tonal:{name:'既定(tonal-2v)',levels:{}}};
const edOf=ed=>ed||(tonal()?'tonal':'strict');
function cleanLevels(o,ed){const t=edOf(ed)==='tonal',names=t?T.NAMES:RULES,def=t?T.RULE_LV:RULE_LV,r={};
  if(o&&typeof o==='object')for(const[k,v]of Object.entries(o))if(names[k]&&['err','warn','off'].includes(v)&&v!==def[k])r[k]=v;return r;}
const presets=()=>tonal()?PRESETS_T:PRESETS;
function presetOf(lv){for(const[k,p]of Object.entries(presets())){const a=cleanLevels(p.levels);
  if(Object.keys(a).length===Object.keys(lv).length&&Object.keys(a).every(x=>a[x]===lv[x]))return k;}return null;}
const presetName=lv=>{const k=presetOf(lv);return k?presets()[k].name:'カスタム';};
function showJudg(){
  if(state.view==='review')return !!(review&&review.result);
  if(state.fill)return !!state.fill.guided||state.fill.checkedSig===sig();
  return state.fb==='live'||state.checkedSig===sig();
}
function refreshSlots(){
  const n=cf().length;
  if(state.sp===5&&state.rhythm.length!==n)state.rhythm=defaultRhythm(n);
  curS=buildSlots(state.sp,n,state.rhythm,state.ties);curV=valsOf(curS,state.cp);
  if(!(state.sel<curS.length)||!editable(curS[state.sel])){
    let j=Math.min(state.sel,curS.length-1);
    if(curS[j]&&curS[j].tiedFrom!=null)j=curS[j].tiedFrom;
    while(j<curS.length&&!editable(curS[j]))j++;
    if(j>=curS.length){j=curS.length-1;while(j>0&&!editable(curS[j]))j--;}
    state.sel=j;
  }
}
function snapshot(){return {cp:JSON.parse(JSON.stringify(state.cp)),rhythm:state.rhythm.slice(),ties:state.ties.slice()};}
function applySnap(s){state.cp=s.cp;state.rhythm=s.rhythm;state.ties=s.ties;}
function loadDraft(){
  const k=dkey(),d=drafts()[k];state.example=false;state.compare=null;state.checkedSig=null;
  if(d){state.cp=JSON.parse(JSON.stringify(d.cp||{}));state.rhythm=(d.rhythm||[]).slice();state.ties=(d.ties||[]).slice();}
  else if(!tonal()&&SAMPLE[k]&&!store.drafts['_seen_'+k]){state.cp={};SAMPLE[k].split(' ').forEach((x,m)=>{state.cp[m+':0']=N(x);});state.rhythm=[];state.ties=[];state.example=true;store.drafts['_seen_'+k]=1;persist();}
  else{state.cp={};state.rhythm=[];state.ties=[];}
  state.hist=[];state.future=[];state.focus=[];state.sel=0;refreshSlots();
  if(state.example)state.sel=3;
  else{const e=curS.findIndex((s,i)=>editable(s)&&!s.optRest&&!curV[i]);if(e>=0)state.sel=e;}
}
function saveDraft(){if(state.view==='review'||state.fill)return;if(tonal())tdirty=true;
  // 調性版はランダムで課題をいくつも開くので、何も書いていない課題の下書きは残さない
  if(tonal()&&!Object.keys(state.cp).length)delete tstore.drafts[dkey()];else drafts()[dkey()]=snapshot();
  savePrefs();}
// 調性版を開いている間、厳格版の類・位置・判定の基準は strictKeep に取っておき、gradus-v3 にはそれを書く
let strictKeep=null;
function savePrefs(){
  const sk=tonal()?strictKeep:{sp:state.sp,above:state.above,levels:state.levels};
  store.prefs={sp:sk.sp,mode:state.mode,above:sk.above,hint:state.hints,fb:state.fb,ivMode:state.ivMode,levels:sk.levels,zoom:state.zoom,tempo:+$('#tempo').value,midi:midiOn,edition:state.edition};
  if(tonal()){tstore.prefs={sp:state.sp,task:curTask().id,sel:Object.assign({},state.tsel),levels:state.levels};tdirty=true;}
  persist();}
function switchTask(t){if(state.playing)stopPlayback();if(t.id===curTask().id){render();return;}saveDraft();state.task=t.id;loadDraft();saveDraft();render();}
// 課題を直接開いたとき(記録・読み込み)、値を決めてある欄をその課題に合わせる(「ランダム」の欄はそのまま)
function syncSel(t){let root=0;for(let k=0;k<12;k++)if(T.keyName(k,t.mode)===t.key)root=k;
  if(state.tsel.prog!=='random')state.tsel.prog=t.prog;if(state.tsel.root!=='random')state.tsel.root=root;if(state.tsel.mode!=='random')state.tsel.mode=t.mode;}
function drawTaskSel(){
  const t=curTask(),sl=state.tsel;
  $('#progSel').value=sl.prog;$('#rootSel').value=String(sl.root);$('#modeSel').value=sl.mode;
  // 決めてある長短に無い進行、決めてある進行に無い長短は選べない
  [...$('#progSel').options].forEach(o=>{o.disabled=o.value!=='random'&&sl.mode!=='random'&&!T.progHas(o.value,sl.mode);});
  [...$('#modeSel').options].forEach(o=>{o.disabled=o.value!=='random'&&sl.prog!=='random'&&!T.progHas(sl.prog,o.value);});
  $('#taskNow').innerHTML=`今の課題: <b>${esc(T.label(t))}</b>(${T.chordNames(t).map(b=>b.map(cnH).join(' ')).join(' | ')})`;
}
// 版の切り替え(DESIGN 4.4)。調性版は「練習」と「記録」だけ
function setEdition(ed,boot){
  if(ed!=='tonal')ed='strict';if(ed===state.edition)return;
  if(!boot){if(!fillGuard('ed'))return;if(state.playing)stopPlayback();closeDrawer();leaveReview();saveDraft();}
  if(ed==='tonal'){
    strictKeep={sp:state.sp,above:state.above,levels:state.levels};
    state.edition='tonal';state.sp=tstore.prefs.sp;state.task=tstore.prefs.task;state.tsel=Object.assign({},tstore.prefs.sel);state.above=true;state.levels=cleanLevels(tstore.prefs.levels,'tonal');
    if(!['practice','history'].includes(state.view))state.view='practice';
  }else{
    const sk=strictKeep||{sp:1,above:true,levels:{}};strictKeep=null;
    state.edition='strict';state.sp=sk.sp;state.above=sk.above;state.levels=sk.levels;
  }
  ioMode=null;ioMsg='';if(!mx.inXml)mx.mode=null;
  if(!boot){loadDraft();saveDraft();render();}
}
// pre runs after the change and before the save and the redraw: a note is played from the new slots
// (refreshSlots, cheap) before the redraw, so the sound does not wait for it (ui INPUT.md 6.3).
function commit(next,pre){
  state.hist.push(snapshot());if(state.hist.length>200)state.hist.shift();state.future=[];
  applySnap(next);state.example=false;state.focus=[];
  if(pre){refreshSlots();pre();}
  saveDraft();render();
}
function undo(){if(!state.hist.length)return;state.future.push(snapshot());applySnap(state.hist.pop());state.focus=[];saveDraft();render();}
function redo(){if(!state.future.length)return;state.hist.push(snapshot());applySnap(state.future.pop());state.focus=[];saveDraft();render();}
// play: true, false, or the number of the MIDI key that holds the sound (playSlot's holdKey).
// then: runs after the note is played and before the redraw. Returns whether the note was written.
function setNote(i,note,play=true,then){
  const s=curS[i];if(!s)return false;const root=s.tiedFrom!=null?curS[s.tiedFrom]:s;
  if(state.fill&&state.fill.locked.has(skey(root))){toast('この音は固定です。点線の枠を埋めてください。');return false;}
  const cp=JSON.parse(JSON.stringify(state.cp));
  if(note)cp[skey(root)]=note;else delete cp[skey(root)];
  const sn=snapshot();sn.cp=cp;commit(sn,()=>{if(play!==false&&note)playSlot(root.i,undefined,typeof play==='number'?play:null);if(then)then();});
  return true;
}
function restructure(rhythm,ties){
  const before=curS,vb=curV,after=buildSlots(state.sp,cf().length,rhythm,ties),cp={};
  after.forEach(s=>{if(!editable(s))return;const j=before.findIndex(t=>t.m===s.m&&t.b===s.b);if(j>=0&&vb[j])cp[skey(s)]=cpy(vb[j]);});
  commit({cp,rhythm,ties});
}
// 調性版のソプラノは tonal-2v の音域(C4〜G5)の少し外まで
function vrange(){if(tonal())return [N('A3').s,N('B5').s];const ss=cf().map(x=>x.s),mn=Math.min(...ss),mx=Math.max(...ss);
  const lo=state.above?mn-2:mn-11,hi=state.above?mx+11:mx+2;return [Math.max(SMIN+1,lo),Math.min(SMAX,hi)];}

/* ================= audio ================= */
// Sound comes from the shared DojoAudio (vendor/dojo-shared/audio/), or DojoAudio's own oscillators when the
// SoundFont cannot be used (file://, a page on Claude, or while it is still loading).
// The timbre is chosen in the gear (QUEUE T110, D51): the church organ (default; the extra SoundFont
// dojo-organ-1.sf2 in slot 1, as Voice-leading Dojo) or the two synthesised electronic organs of Harmony Dojo
// (DojoAudio's ha-organ and ha-soft, played on oscillators: no file). DojoAudio fixes `extra` when the player is
// made, so the player always asks for the organ set; the synthesised timbres do not wait for it.
// The piano (QUEUE T119) is the basic set's program 0.
// The cantus and the counterpoint stay slightly left and right, as two parts with their own pan.
// The note lists come from playback.js (GP), so their times are tested in Node.
const TIMBRES={organ:{program:19,slot:1},'ha-organ':{synth:'ha-organ'},'ha-soft':{synth:'ha-soft'},piano:{program:0}};
const timbreOf=v=>Object.prototype.hasOwnProperty.call(TIMBRES,v)?v:'organ';
// A new key of its own (B8), so gradus-v3 keeps its shape; written only when the person picks a timbre.
const timbreSaved=DojoUI.createValue({key:'dojo.gradus.timbre.v1',raw:true,fallback:'organ'});
let timbre=timbreOf(timbreSaved.get());
const timbreParts=t=>({cf:Object.assign({pan:-0.3},TIMBRES[t]),cp:Object.assign({pan:0.3},TIMBRES[t])});
const player=window.DojoAudio?DojoAudio.create({base:'vendor/dojo-shared/audio/',extra:'assets/dojo-organ-1.sf2',volume:0.7,
  parts:timbreParts(timbre)}):null;
function setTimbre(v){
  timbre=timbreOf(v);timbreSaved.set(timbre);
  if(player){const p=timbreParts(timbre);player.setPart('cf',p.cf);player.setPart('cp',p.cp);}
}
// The temperament (QUEUE T119): equal (default), Pythagorean (pure fifths from the last note of the cantus: the
// final in Fux's exercises, the tonic in the tonal edition) or just (QUEUE T128, D86: the cantus Pythagorean, each
// counterpoint note pure against the cantus note it starts over; playback.js). Its own key, written only when picked.
const temperSaved=DojoUI.createValue({key:'dojo.gradus.temperament.v1',raw:true,fallback:'equal'});
const temperOf=v=>GP.TEMPERAMENTS.includes(v)?v:'equal';
let temper=temperOf(temperSaved.get());
function setTemper(v){temper=temperOf(v);temperSaved.set(temper);}
const centsFor=cfNotes=>GP.tuning(temper,cfNotes&&cfNotes[cfNotes.length-1]);
let playCancels=[];
// Fetch the SoundFonts and the wasm once the page has settled (no action needed), so the first sound is already the organ.
// データ節約の設定と file:// では読まない(DojoAudio.prefetch が判断する)。読み終わる前に鳴らしたときは、今までどおり発振器から始まる
if(player&&player.prefetch)setTimeout(()=>{try{player.prefetch().catch(()=>{});}catch(e){}},1500);
// unlock() creates the AudioContext synchronously, so calling this inside a click or key handler
// satisfies the browsers' autoplay rule; later calls resume a suspended context.
function ensureAudio(){if(!player)return false;player.unlock();return player.state!=='silent'&&player.state!=='idle';}
function stopAll(){if(player)player.stop();}
// A click or a key plays the slot (cantus and counterpoint) for 1 s. A MIDI key passes its number as holdKey:
// the slot then sounds until that key is let go (releaseHeld from the input's 'off').
let heldKey=null,heldIds=[];
function playSlot(i,dur=1,holdKey=null){if(!ensureAudio()||state.playing)return;stopAll();
  heldKey=null;heldIds=[];   // stopAll has silenced the voices of a key still held
  const ev=GP.dyad(cf()[curS[i].m],curV[i],dur,centsFor(cf()));
  if(holdKey==null){player.schedule(ev,player.now()+0.02);return;}
  heldKey=holdKey;heldIds=ev.map(e=>player.noteOn(e.midi,{part:e.part,cents:e.cents}));}
function releaseHeld(m){if(m!==heldKey)return;const ids=heldIds;heldKey=null;heldIds=[];ids.forEach(id=>player.noteOff(id));}
function playCols(cols){if(!ensureAudio()||state.playing)return;stopAll();
  player.schedule(GP.cols(cf(),curS,curV,cols,undefined,undefined,centsFor(cf())),player.now()+0.03);}
function playAll(override){
  if(state.playing){stopPlayback();return;}
  if(!ensureAudio())return;stopAll();
  const r=GP.piece(cf(),curS,override||curV,{...GP.PRACTICE,beat:60/+$('#tempo').value,voices:$('#voiceSel').value,cents:centsFor(cf())}),at=player.now()+0.1;
  player.schedule(r.events,at);
  state.playing=true;
  // The cursor follows the audio clock (player.at), not setTimeout from now, so it stays with the sound.
  playCancels=r.marks.map(m=>player.at(at+m.t,()=>markPlaying(m.i)));
  playCancels.push(player.at(at+r.end,()=>stopPlayback(false)));
  render();
}
function markPlaying(i){
  state.playSlot=i;const r=geo&&document.getElementById('playMark');
  if(!r){drawStaff(lastR);return;} // hand-drawn fallback staff: redraw as before
  r.setAttribute('x',geo.slotL[i]+2);r.setAttribute('width',Math.max(6,geo.slotR[i]-geo.slotL[i]-4));r.removeAttribute('visibility');
  followStaff();
}
function stopPlayback(cut=true){playCancels.forEach(c=>c());playCancels=[];if(cut)stopAll();state.playing=false;state.playSlot=-1;render();}

/* ================= drawing ================= */
function noteSVG(n,x,cls,dur,stem,hideAcc){
  const yy=y(n.s);let s='';const led=[];
  if(n.s>=40)for(let k=40;k<=n.s;k+=2)led.push(k);
  if(n.s===28)led.push(28);
  if(n.s<=16)for(let k=16;k>=n.s;k-=2)led.push(k);
  const sc=cls.split(' ')[0];
  led.forEach(k=>{s+=`<line class="ledger ${sc}" x1="${x-13}" x2="${x+13}" y1="${y(k)}" y2="${y(k)}"/>`;});
  if(dur>=4)s+=`<g class="${cls}" transform="translate(${x},${yy})"><ellipse class="nb" rx="8.3" ry="5.9"/><ellipse class="hole" rx="4.3" ry="2.6" transform="rotate(-38)"/></g>`;
  else{
    s+=`<g class="${cls}" transform="translate(${x},${yy})"><ellipse class="nb" rx="7.2" ry="5.1" transform="rotate(-22)"/>${dur===2?'<ellipse class="hole" rx="4.9" ry="2.2" transform="rotate(-22)"/>':''}</g>`;
    if(stem==='up')s+=`<line class="stem ${sc}" x1="${x+6.4}" x2="${x+6.4}" y1="${yy-1.5}" y2="${yy-40}"/>`;
    else if(stem==='down')s+=`<line class="stem ${sc}" x1="${x-6.4}" x2="${x-6.4}" y1="${yy+1.5}" y2="${yy+40}"/>`;
  }
  if(n.a&&!hideAcc)s+=`<text class="acc ${sc}" x="${x-17}" y="${yy}" text-anchor="middle" dominant-baseline="central">${n.a>0?'♯':'♭'}</text>`;
  return s;
}
function restSVG(x,dur,opt){
  const mid=y(state.above?34:22),o=opt?' opt':'';
  if(dur===2)return `<rect class="rest${o}" x="${x-6}" y="${mid-5}" width="12" height="5"/>`;
  return `<path class="qrest${o}" d="M${x-3},${mid-13} L${x+3},${mid-6} L${x-2},${mid} L${x+3},${mid+6} Q${x-4},${mid+3} ${x-1},${mid+12}"/>`;
}
function hintSet(i){
  const res=[],[lo,hi]=vrange(),s=curS[i];
  for(let st=lo;st<=hi;st++){for(const a of(tonal()?T.alterChoices(curTask(),st):i===lastR.la?[0,1]:[0])){
    const cp=Object.assign({},state.cp);cp[skey(s)]={s:st,a};
    const r=judgeNow({...ctx(),vals:valsOf(curS,cp)});
    if(!r.issues.some(x=>x.lv==='err'&&x.cols.includes(i))){res.push({s:st,a});break;}}}
  return res;
}
function ivLabel(v){
  if(state.ivMode==='simple')return String(v.d===0?1:((v.d-1)%7)+2);
  if(state.ivMode==='quality')return v.q+(v.d+1);
  return String(v.d+1);
}
const LINE_RULES=new Set(['parallel','hidden','beatpar','contrary']);
function drawStaffLegacy(r){
  const c=cf(),n=c.length,S=curS,V=curV,{MW,g}=SPECIES[state.sp],judge=showJudg();
  const W=LEFT+n*MW+28,Hh=NOTE_BOTTOM+80,svg=$('#staff');
  svg.setAttribute('width',W);svg.setAttribute('height',Hh);svg.setAttribute('viewBox',`0 0 ${W} ${Hh}`);
  const lv=new Array(S.length).fill(null);
  if(judge)r.issues.forEach(is=>is.cols.forEach(i=>{if(is.lv==='err')lv[i]='err';else if(!lv[i])lv[i]='warn';}));
  const tt=y(38)-24,tb=y(18)+24,rx=i=>LEFT+S[i].m*MW+MW*S[i].b/4,rw=i=>MW*S[i].dur/4,cfx=m=>LEFT+m*MW+MW*(g/2)/4;let s='';
  for(let i=0;i<S.length;i++){
    if(lv[i])s+=`<rect class="t-${lv[i]}" x="${rx(i)+2}" y="${tt}" width="${rw(i)-4}" height="${tb-tt}" rx="6"/>`;
    if(i===state.playSlot)s+=`<rect class="t-play" x="${rx(i)+2}" y="${tt}" width="${rw(i)-4}" height="${tb-tt}" rx="6"/>`;}
  if(!state.playing)s+=`<rect class="t-sel" x="${rx(state.sel)+2}" y="${tt}" width="${rw(state.sel)-4}" height="${tb-tt}" rx="6"/>`;
  if(state.focus.length){const a=Math.min(...state.focus),b=Math.max(...state.focus);
    s+=`<rect class="t-focus" x="${rx(a)}" y="${tt-3}" width="${rx(b)+rw(b)-rx(a)}" height="${tb-tt+6}" rx="8"/>`;}
  for(const k of[30,32,34,36,38,18,20,22,24,26])s+=`<line class="sl" x1="12" x2="${W-12}" y1="${y(k)}" y2="${y(k)}"/>`;
  s+=`<line class="sys" x1="12" x2="12" y1="${y(38)}" y2="${y(18)}"/>`;
  for(let m=1;m<n;m++){const x=LEFT+m*MW;s+=`<line class="bar" x1="${x}" x2="${x}" y1="${y(38)}" y2="${y(18)}"/>`;}
  for(let m=0;m<n;m++)s+=`<text class="mnum" x="${LEFT+m*MW+4}" y="11">${m+1}</text>`;
  s+=`<line class="bar-end" x1="${W-19}" x2="${W-19}" y1="${y(38)}" y2="${y(18)}"/><line class="bar-end-thick" x1="${W-14}" x2="${W-14}" y1="${y(38)}" y2="${y(18)}"/>`;
  if(clefFit)for(const[k,ch]of[['t','\u{1D11E}'],['b','\u{1D122}']]){const f=clefFit[k];
    if(f)s+=`<text class="clef" font-size="100" x="0" y="0" transform="translate(${f.tx.toFixed(2)},${f.ty.toFixed(2)}) scale(${f.sc.toFixed(4)})">${ch}</text>`;}
  if(state.hints&&state.view==='practice'&&!state.playing){const x=S[state.sel].x;
    hintSet(state.sel).forEach(h=>{s+=`<circle class="hint" cx="${x}" cy="${y(h.s)}" r="3.4"/>`;
      if(h.a)s+=`<text class="hint-acc" x="${x-11}" y="${y(h.s)}" text-anchor="middle" dominant-baseline="central">♯</text>`;});}
  for(let m=0;m<n;m++)s+=noteSVG(c[m],cfx(m),'cf',4,null);
  const stem=state.above?'up':'down',off=[];
  for(let i=0;i<S.length;i++){const sl=S[i];off[i]=0;
    if(sl.rest){s+=restSVG(sl.x,sl.dur,false);continue;}
    if(!V[i]){if(sl.optRest)s+=restSVG(sl.x,sl.dur,true);continue;}
    off[i]=(sl.b===0&&Math.abs(V[i].s-c[sl.m].s)<=1)?15:0;
    s+=noteSVG(V[i],sl.x+off[i],'cp'+(i===state.sel?' on':''),sl.dur,stem,sl.tiedFrom!=null);}
  for(let i=0;i<S.length;i++){const sl=S[i];if(sl.tieTo==null||!V[i])continue;
    const x1=sl.x+off[i]+7,x2=S[sl.tieTo].x+(off[sl.tieTo]||0)-7,yy=y(V[i].s),dy=state.above?1:-1;
    s+=`<path class="tie" d="M${x1},${yy+dy*7} Q${(x1+x2)/2},${yy+dy*17} ${x2},${yy+dy*7}"/>`;}
  // 解答例の重ね表示
  if(state.compare&&state.view==='practice'){
    const SV=valsOf(S,state.compare.cp);
    for(let i=0;i<S.length;i++){const sl=S[i];if(!SV[i]||sl.tiedFrom!=null)continue;
      if(V[i]&&V[i].s===SV[i].s&&V[i].a===SV[i].a){s+=`<circle class="solsame" cx="${sl.x+off[i]}" cy="${y(V[i].s)}" r="11"/>`;continue;}
      s+=noteSVG(SV[i],sl.x+(V[i]?16:0),'sol',sl.dur,stem,false);}
  }
  // 最高音の印
  const filledIdx=S.map((sl,i)=>i).filter(i=>V[i]&&S[i].tiedFrom==null);
  if(filledIdx.length>=3){
    const hm=Math.max(...filledIdx.map(i=>midi(V[i]))),tops=filledIdx.filter(i=>midi(V[i])===hm);
    const many=tops.length>((state.sp===3||state.sp===5)?2:1);
    tops.forEach(i=>{const x=S[i].x+off[i],yy=y(V[i].s)-((state.above&&S[i].dur<4)?48:15);
      s+=`<path class="climax${many?' warn':''}" d="M${x-4},${yy-6} L${x+4},${yy-6} L${x},${yy}"><title>最高音</title></path>`;});
  }
  // 平行・隠伏の2音を結ぶ線
  if(judge)r.issues.forEach(is=>{if(!LINE_RULES.has(is.id)||is.cols.length<2)return;
    const [i0,i1]=is.cols;if(!V[i0]||!V[i1])return;const w=is.lv==='warn'?' warn':'';
    s+=`<line class="parline${w}" x1="${S[i0].x+off[i0]}" y1="${y(V[i0].s)}" x2="${S[i1].x+off[i1]}" y2="${y(V[i1].s)}"/>`;
    s+=`<line class="parline${w}" x1="${cfx(S[i0].m)}" y1="${y(c[S[i0].m].s)}" x2="${cfx(S[i1].m)}" y2="${y(c[S[i1].m].s)}"/>`;});
  s+='<g id="ghost"></g>';
  const ny=NOTE_BOTTOM+22;
  s+=`<text class="rowlab" x="14" y="${ny}" dominant-baseline="central">音程</text><text class="rowlab" x="14" y="${ny+32}" dominant-baseline="central">進行</text>`;
  for(let i=0;i<S.length;i++){const v=r.iv[i];if(S[i].rest)continue;
    if(!v){if(editable(S[i])&&!S[i].optRest)s+=`<text class="ivn iv-none" x="${S[i].x}" y="${ny}" text-anchor="middle" dominant-baseline="central">·</text>`;continue;}
    const cl=(!v.cons||v.crossed)?'iv-x':v.perfect?'iv-p':'iv-i';
    s+=`<text class="ivn ${cl}" x="${S[i].x}" y="${ny}" text-anchor="middle" dominant-baseline="central"><title>${ivName(v)}</title>${ivLabel(v)}</text>`;
    if(r.dis[i]==='?')s+=`<text class="distag pend" x="${S[i].x}" y="${ny+15}" text-anchor="middle" dominant-baseline="central"><title>前後の音が未入力のため判定を保留しています</title>保</text>`;
    else if(r.dis[i])s+=`<text class="distag" x="${S[i].x}" y="${ny+15}" text-anchor="middle" dominant-baseline="central">${r.dis[i]}</text>`;}
  const ML={contrary:'反',oblique:'斜',similar:'並',parallel:'平',none:'―'};
  for(let i=1;i<S.length;i++){if(S[i].b!==0)continue;const m=r.mo[i];if(!m)continue;
    s+=`<text class="mot m-${m}" x="${LEFT+S[i].m*MW}" y="${ny+32}" text-anchor="middle" dominant-baseline="central">${ML[m]}</text>`;}
  svg.innerHTML=s;
}
/* ---- 浄書の部品(DojoEngrave。score.js が受け渡す)による楽譜と、その座標に重ねる表示 ---- */
const VF_MW={1:64,2:104,3:120,4:104,5:120};  // 小節の音符の幅。11小節ほどが、幅いっぱいの楽譜(倍率 0.75〜1)に収まるようにしてある
const VF_SC=1.2;  // VexFlow の譜表(線の間隔10)を画面で少し大きく
// The zoom select multiplies this for the main staff only (100% = the size used so far); snippets keep VF_SC.
// On narrow screens 160% makes the two staves taller than the phone screen, so cap at 130% there.
// state.zoom keeps the user's choice, so a wide screen still shows 160% when that was chosen.
const ZOOMS=[1,1.3,1.6],NARROW_MAX=1.3;
const effZoom=()=>matchMedia('(max-width:1080px)').matches?Math.min(state.zoom,NARROW_MAX):state.zoom;
// 広い画面では、小節がスクロールなしで並ぶ大きさ(vfFit)を基準にし、「拡大」はそれに掛ける。狭い画面は従来どおり VF_SC。
// 類によって五線の高さが大きく変わらないよう、倍率は 0.75〜1 に限る
const VF_FIT_MIN=0.75,VF_FIT_MAX=1;let vfFit=VF_SC;
const mainSc=()=>vfFit*effZoom();
function fitIn(b,W){if(!b||matchMedia('(max-width:1080px)').matches||!b.clientWidth)return VF_SC;
  return Math.max(VF_FIT_MIN,Math.min(VF_FIT_MAX,(b.clientWidth-2)/W));}
function calcFit(W){return fitIn($('#staffScroll'),W);}
function syncZoomSel(){const sel=$('#zoomSel');if(!sel)return;const cap=matchMedia('(max-width:1080px)').matches;
  for(const o of sel.options){const big=+o.value>NARROW_MAX;o.hidden=cap&&big;o.disabled=cap&&big;}
  sel.value=String(effZoom());}
let geo=null;
const useVF=()=>!!(window.GScore&&GScore.ready());   // VexFlow とフォントが使えるか(DojoEngrave.ready)
function cssv(n){return getComputedStyle(document.documentElement).getPropertyValue(n).trim();}
// 練習の楽譜: 今の解答を楽譜データ(toScore。調性版は声部 S・B)にして、浄書の部品に渡す
function engraveMain(){
  const g={sp:state.sp,cp:state.cp,rhythm:state.rhythm,ties:state.ties};
  // 調性版: ソプラノはバスから離れて書くので、音部記号はソプラノの音域(C4〜G5)から選ぶ。上に和音記号の行をとる
  const o=tonal()?{sc:T.toScore(curTask(),g),cpId:'S',cfId:'B',above:true,cpSS:[N('E4').s,N('C5').s,N('G5').s],topPad:18}
    :{sc:G.toScore({...g,cf:cf(),above:state.above}),cpId:'cp',cfId:'cf',above:state.above};
  return GScore.engrave(o.sc,{...o,cf:cf(),MW:VF_MW[state.sp],col:vfCol()});
}
// 段(geo.cp・geo.cf)の上の音の高さ s の y
const yOn=(st,s)=>DojoEngrave.yOf(st,s);
const cpSt=()=>geo.cp,cfSt=()=>geo.cf;
function ledgerSVG(st,s,x,cls){let o='';const top=st.topStep,bot=top-8;
  if(s>=top+2)for(let k=top+2;k<=s;k+=2)o+=`<line class="ledger ${cls}" x1="${x-10}" x2="${x+10}" y1="${yOn(st,k)}" y2="${yOn(st,k)}"/>`;
  if(s<=bot-2)for(let k=bot-2;k>=s;k-=2)o+=`<line class="ledger ${cls}" x1="${x-10}" x2="${x+10}" y1="${yOn(st,k)}" y2="${yOn(st,k)}"/>`;
  return o;}
function headSVG(n,x,cls){const st=cpSt(),yy=yOn(st,n.s);
  return ledgerSVG(st,n.s,x,cls)+`<g class="${cls}" transform="translate(${x},${yy})"><ellipse class="nb" rx="6.6" ry="4.7" transform="rotate(-20)"/></g>`+
    (n.a?`<text class="acc ${cls}" x="${x-14}" y="${yy}" text-anchor="middle" dominant-baseline="central" font-size="15">${n.a>0?'♯':n.a<0?'♭':'♮'}</text>`:'');}
function drawStaffVF(r){
  const c=cf(),n=c.length,S=curS,V=curV,judge=showJudg();
  geo=engraveMain();vfFit=calcFit(geo.W);
  // 譜表を縮めても、小節番号・音程・進行の文字は読める大きさに保つ(縮んだぶん、文字と行間を大きくする)
  const tz=Math.max(1,0.95/mainSc());
  const W=geo.W,H=Math.ceil(geo.H+(tz-1)*40),svg=$('#staff'),X=geo.slotX,cs=cpSt(),fs=cfSt();
  svg.style.setProperty('--tz',tz.toFixed(3));
  svg.setAttribute('width',Math.round(W*mainSc()));svg.setAttribute('height',Math.round(H*mainSc()));svg.setAttribute('viewBox',`0 0 ${W} ${H}`);
  const lv=new Array(S.length).fill(null);
  if(judge)r.issues.forEach(is=>is.cols.forEach(i=>{if(is.lv==='err')lv[i]='err';else if(!lv[i])lv[i]='warn';}));
  const tt=geo.top-16,tb=geo.bottom+16;let s='';
  const box=(i,cls)=>`<rect class="${cls}" x="${geo.slotL[i]+2}" y="${tt}" width="${Math.max(6,geo.slotR[i]-geo.slotL[i]-4)}" height="${tb-tt}" rx="6"/>`;
  for(let i=0;i<S.length;i++){if(lv[i])s+=box(i,'t-'+lv[i]);}
  // One playback frame, moved note by note by markPlaying() instead of redrawing the whole staff.
  if(state.playing)s+=box(Math.max(0,state.playSlot),'t-play').replace('<rect','<rect id="playMark"'+(state.playSlot<0?' visibility="hidden"':''));
  if(state.fill)S.forEach((sl,i)=>{if(state.fill.blanks.includes(skey(sl)))s+=box(i,'t-blank');});
  if(!state.playing)s+=box(state.sel,'t-sel');
  if(state.focus.length){const a=Math.min(...state.focus),b=Math.max(...state.focus);
    s+=`<rect class="t-focus" x="${geo.slotL[a]}" y="${tt-3}" width="${geo.slotR[b]-geo.slotL[a]}" height="${tb-tt+6}" rx="8"/>`;}
  for(let m=0;m<n;m++)s+=`<text class="mnum" x="${geo.measX[m]+3}" y="${(11*tz).toFixed(1)}">${m+1}</text>`;
  // 調性版: 和音記号(小節の中を等分した位置。今の課題集は1小節に1和音)
  if(tonal())T.chordNames(curTask()).forEach((bar,m)=>{const x0=X[S.findIndex(sl=>sl.m===m)],w=geo.measW[m];
    bar.forEach((nm,k)=>{s+=`<text class="chordsym dojo-cn" aria-label="${esc(nm)}" x="${(x0-6+k*w/bar.length).toFixed(1)}" y="${(28*tz).toFixed(1)}">${DojoUI.chordName.svg(nm)}</text>`;});});
  s+=`<g class="vfw">${geo.inner}</g>`;
  if(state.hints&&state.view==='practice'&&!state.playing){const x=X[state.sel];
    hintSet(state.sel).forEach(h=>{s+=`<circle class="hint" cx="${x}" cy="${yOn(cs,h.s)}" r="3"/>`;
      if(h.a)s+=`<text class="hint-acc" x="${x-10}" y="${yOn(cs,h.s)}" text-anchor="middle" dominant-baseline="central">♯</text>`;});}
  // 解答例の重ね表示
  if(state.compare&&state.view==='practice'){
    const SV=valsOf(S,state.compare.cp);
    for(let i=0;i<S.length;i++){if(!SV[i]||S[i].tiedFrom!=null)continue;
      if(V[i]&&V[i].s===SV[i].s&&V[i].a===SV[i].a){s+=`<circle class="solsame" cx="${X[i]}" cy="${yOn(cs,V[i].s)}" r="9"/>`;continue;}
      s+=headSVG(SV[i],X[i]+(V[i]?13:0),'sol');}
  }
  // 最高音の印
  const filledIdx=S.map((sl,i)=>i).filter(i=>V[i]&&S[i].tiedFrom==null);
  if(filledIdx.length>=3){
    const hm=Math.max(...filledIdx.map(i=>midi(V[i]))),tops=filledIdx.filter(i=>midi(V[i])===hm);
    const many=tops.length>((state.sp===3||state.sp===5)?2:1),ymin0=Math.min(yOn(cs,V[tops[0]].s)-34,cs.topY-12),ymin=geo.cpStaff==='lo'?Math.max(ymin0,geo.up.topY+4*10+18):ymin0;  // 下の段のとき、上の段の音(定旋律)に印が重ならないようにする
    tops.forEach(i=>{const x=X[i];s+=`<path class="climax${many?' warn':''}" d="M${x-4},${ymin-6} L${x+4},${ymin-6} L${x},${ymin}"><title>最高音</title></path>`;});
  }
  // 平行・隠伏の2音を結ぶ線
  if(judge)r.issues.forEach(is=>{if(!LINE_RULES.has(is.id)||is.cols.length<2)return;
    const [i0,i1]=is.cols;if(!V[i0]||!V[i1])return;const w=is.lv==='warn'?' warn':'';
    s+=`<line class="parline${w}" x1="${X[i0]}" y1="${yOn(cs,V[i0].s)}" x2="${X[i1]}" y2="${yOn(cs,V[i1].s)}"/>`;
    s+=`<line class="parline${w}" x1="${geo.cfX[S[i0].m]}" y1="${yOn(fs,c[S[i0].m].s)}" x2="${geo.cfX[S[i1].m]}" y2="${yOn(fs,c[S[i1].m].s)}"/>`;});
  s+='<g id="ghost"></g>';
  const ny=geo.rowY+(tz-1)*8;
  s+=`<text class="rowlab" x="6" y="${ny}" dominant-baseline="central">音程</text><text class="rowlab" x="6" y="${ny+28*tz}" dominant-baseline="central">進行</text>`;
  for(let i=0;i<S.length;i++){const v=r.iv[i];if(S[i].rest)continue;
    if(!v){if(editable(S[i])&&!S[i].optRest)s+=`<text class="ivn iv-none" x="${X[i]}" y="${ny}" text-anchor="middle" dominant-baseline="central">·</text>`;continue;}
    const cl=(!v.cons||v.crossed)?'iv-x':v.perfect?'iv-p':'iv-i';
    s+=`<text class="ivn ${cl}" x="${X[i]}" y="${ny}" text-anchor="middle" dominant-baseline="central"><title>${ivName(v)}</title>${ivLabel(v)}</text>`;
    if(r.dis[i]==='?')s+=`<text class="distag pend" x="${X[i]}" y="${ny+14*tz}" text-anchor="middle" dominant-baseline="central"><title>前後の音が未入力のため判定を保留しています</title>保</text>`;
    else if(r.dis[i])s+=`<text class="distag${tonal()&&['R','3','5','7','○'].includes(r.dis[i])?' ct':''}" x="${X[i]}" y="${ny+14*tz}" text-anchor="middle" dominant-baseline="central">${r.dis[i]}</text>`;}
  const ML={contrary:'反',oblique:'斜',similar:'並',parallel:'平',none:'―'};
  for(let i=1;i<S.length;i++){if(S[i].b!==0)continue;const m=r.mo[i];if(!m)continue;
    s+=`<text class="mot m-${m}" x="${geo.slotL[i]}" y="${ny+28*tz}" text-anchor="middle" dominant-baseline="central">${ML[m]}</text>`;}
  svg.innerHTML=s;
}
function drawStaff(r){
  syncZoomSel();
  svgEl.classList.toggle('vf',useVF());
  if(useVF()){try{drawStaffVF(r);followStaff();drawMiniMap();return;}catch(e){console.error(e);geo=null;}}
  geo=null;drawStaffLegacy(r);drawMiniMap();
}

/* ---- narrow screens: keep the selected (or playing) note in view, and a strip map of all bars ---- */
const narrow=()=>matchMedia('(max-width:1080px)').matches;
const staffBox=()=>$('#staffScroll');
// Even at 1280px eleven bars are wider than the staff card, so the map and the follow apply whenever the staff overflows.
const staffOverflows=()=>{const b=staffBox();return !!b&&b.scrollWidth>b.clientWidth+2;};
function followStaff(){
  if(!geo||!staffOverflows())return;
  const box=staffBox(),i=state.playing&&state.playSlot>=0?state.playSlot:state.sel;
  if(!box||i==null||i<0||geo.slotX[i]==null)return;
  // Only recentre when the note leaves the middle half, so tapping a visible note does not jerk the staff under the finger.
  const sc=mainSc(),w=box.clientWidth,sl=box.scrollLeft,x=geo.slotX[i]*sc-sl,L=geo.slotL[i]*sc,R=geo.slotR[i]*sc;
  const boxFits=R-L<=w,boxOut=L<sl||R>sl+w;
  if(x<w*0.25||x>w*0.75||(boxFits&&boxOut)){
    let t=geo.slotX[i]*sc-w/2;
    if(boxFits)t=Math.min(L,Math.max(R-w,t));   // a wide slot (e.g. the final whole note) is shown whole
    box.scrollLeft=Math.max(0,t);
  }
  syncMiniFrame();
}
function drawMiniMap(){
  const mm=$('#miniMap');if(!mm)return;
  const on=!!geo&&staffOverflows()&&state.view!=='learn'&&state.view!=='drill'&&state.view!=='history';
  mm.hidden=!on;if(!on)return;
  const n=geo.measX.length,key=n+'|'+geo.W+'|'+geo.measX[0];
  if(mm.dataset.k!==key){
    // Bars are laid out at their real proportions (bar 1 also carries the clefs) so the frame lines up with the staff.
    let h='';for(let m=0;m<n;m++){const x0=m===0?0:geo.measX[m],x1=m+1<n?geo.measX[m+1]:geo.W;
      h+=`<button type="button" class="mm-bar" data-mm="${m}" style="flex:${(x1-x0).toFixed(1)} 1 0" aria-label="第${m+1}小節へ">${m+1}</button>`;}
    mm.innerHTML=h+'<i class="mm-frame" aria-hidden="true"></i>';mm.dataset.k=key;}
  syncMiniFrame();
}
function syncMiniFrame(){
  const mm=$('#miniMap'),box=staffBox();if(!mm||mm.hidden||!geo||!box)return;
  const f=mm.querySelector('.mm-frame'),tot=geo.W*mainSc();if(!f)return;
  const a=Math.min(1,box.scrollLeft/tot),b=Math.min(1,(box.scrollLeft+box.clientWidth)/tot);
  f.style.left=(a*100)+'%';f.style.width=(Math.max(0.02,b-a)*100)+'%';
}

function rhythmIcon(id){
  const p=PATTERNS[id],W=hasEighth(id)?66:58,Hh=30,u=(W-10)/4;let s=`<line class="r-line" x1="2" x2="${W-2}" y1="22" y2="22"/>`,b=0,lastE=null;
  p.d.forEach((d,k)=>{const cx=7+b*u+2,cy=22;
    if(p.rest&&k===0)s+=`<rect class="r-fill" x="${cx-4}" y="${cy-4}" width="9" height="4"/>`;
    else if(d===4)s+=`<ellipse class="r-open" cx="${cx+2}" cy="${cy}" rx="4.6" ry="3.4"/>`;
    else{s+=`<ellipse class="${d<=1?'r-fill':'r-open'}" cx="${cx}" cy="${cy}" rx="3.9" ry="2.9" transform="rotate(-22 ${cx} ${cy})"/><line class="r-stem" x1="${cx+3.6}" x2="${cx+3.6}" y1="${cy-1}" y2="${cy-17}"/>`;
      if(d===0.5){if(lastE!=null){s+=`<rect class="r-fill" x="${lastE}" y="${cy-18}" width="${cx+3.6-lastE+0.7}" height="3"/>`;lastE=null;}else lastE=cx+3.6-0.7;}}
    b+=d;});
  if(p.tie)s+=`<path class="r-tie" d="M${W-14},${Hh-3} Q${W-6},${Hh+1} ${W-1},${Hh-5}"/>`;
  return `<svg viewBox="0 0 ${W} ${Hh}" width="${W}" height="${Hh}" aria-hidden="true">${s}</svg>`;
}
const editList=()=>curS.filter(editable).map(s=>s.i);
function drawEditor(r){
  const i=state.sel,s=curS[i],c=cf()[s.m],p=curV[i],v=r.iv[i],n=cf().length;
  const ivTxt=v?`<span class="chip ${(!v.cons||v.crossed)?'c-x':v.perfect?'c-p':'c-i'}">${ivName(v)}${v.crossed?'(交差)':''}</span>`:'';
  const pos=state.sp===1||s.m===n-1?`第${s.m+1}小節`:`第${s.m+1}小節 ${beatLabel(s.b)}`;
  const [lc,lp]=tonal()?['バス','ソプラノ']:['定旋律','対旋律'],chTxt=tonal()?`<span>和音 <b>${T.chordNames(curTask())[s.m].map(cnH).join(' ')}</b></span>`:'';
  $('#edInfo').innerHTML=`<span class="ed-pos">${pos}</span>${chTxt}<span>${lc} <b>${nameOf(c)}</b></span><span>${lp} <b>${p?nameOf(p):s.optRest?'休符':'―'}</b></span>${ivTxt}`;
  const L=editList();
  document.querySelectorAll('[data-act]').forEach(b=>{const a=b.dataset.act;
    if(['sharp','natural','flat','del'].includes(a))b.disabled=!p;
    if(a==='prev')b.disabled=!L.some(j=>j<i);
    if(a==='next')b.disabled=!L.some(j=>j>i);
    b.setAttribute('aria-pressed',!!p&&((a==='sharp'&&p.a===1)||(a==='flat'&&p.a===-1)||(a==='natural'&&p.a===0)));});
  let ex='';
  if(state.sp===4&&state.view==='practice'){
    if(s.m<=n-3){const on=state.ties[s.m]!==false;
      ex=`<span>第${s.m+1}小節の2拍目から次の小節へ</span><button class="btn" type="button" data-tie="${s.m}" aria-pressed="${on}">${on?'タイでつなぐ(オン)':'タイを切る(オフ)'}</button>`;}
    else ex='<span>終止の小節ではタイを使いません。</span>';
  }
  if(state.sp===5&&state.view==='practice'){
    if(s.m===n-1)ex='<span>最後の小節は全音符です。</span>';
    else{ex=`<span>第${s.m+1}小節のリズム</span>`;
      (s.m===0?PAT_FIRST:PAT_MID).forEach(id=>{const eNo=hasEighth(id)&&(s.m===0||s.m>=n-2),dis=(PATTERNS[id].tie&&s.m>n-3)||eNo;
        const tl=PATTERNS[id].lab+(eNo?'(8分音符は最初の小節と終止では使えません)':'');
        ex+=`<button class="btn rbtn" type="button" data-pat="${id}" aria-label="${tl}" title="${tl}" aria-pressed="${state.rhythm[s.m]===id}"${dis?' disabled':''}>${rhythmIcon(id)}</button>`;});}
  }
  $('#edExtra').innerHTML=ex;
  // 選んだ音に関わる指摘
  let si='';
  if(showJudg()){
    const mine=new Set([i]);curS.forEach((t,k)=>{if(t.tiedFrom===i)mine.add(k);});
    const list=r.issues.filter(x=>x.cols.some(k=>mine.has(k))).slice(0,3);
    si=list.map(x=>`<div class="si"><span class="sev ${x.lv}">${x.lv==='err'?'誤り':'注意'}</span><b>${x.t}</b><span class="x">${x.x}</span></div>`).join('');
  }
  $('#selIssues').innerHTML=si;
}
const beatLabel=b=>Number.isInteger(b)?`${b+1}拍目`:`${Math.floor(b)+1}拍目の後半`;
function where(cols){const a=curS[Math.min(...cols)],b=curS[Math.max(...cols)];
  const f=s=>state.sp===1||s.b===0&&curS.filter(t=>t.m===s.m).length===1?`${s.m+1}`:`${s.m+1}-${Number.isInteger(s.b)?s.b+1:Math.floor(s.b)+1+'後'}`;
  return a===b?`第${f(a)}`:`第${f(a)}〜${f(b)}`;}
let toastT=null,toastMsg='';
// Clearing a message only empties the message line; the rest of the screen has not changed.
function toast(m){toastMsg=m;clearTimeout(toastT);toastT=setTimeout(()=>{toastMsg='';document.querySelectorAll('.toast').forEach(el=>{el.textContent='';});},5500);render();}
// only: 「別の版で判定」のとき、その版だけで出る指摘に付ける印の文字(list と同じ並びの配列。無ければ印なし)
function issueList(list,only){
  return '<div class="issues">'+list.map((it,k)=>`<button class="issue" type="button" data-issue="${lastR.issues.indexOf(it)}"><span class="sev ${it.lv}">${it.lv==='err'?'誤り':'注意'}</span><span><span class="it-title">${it.t}</span>${only&&only[k]?`<span class="onlyed">${only[k]}</span>`:''}<span class="it-where"><span class="it-play" aria-hidden="true">▶</span>${where(it.cols)}</span><span class="pts">−${ptsOf(it)}</span></span><span class="it-x">${it.x}</span></button>`).join('')+'</div>';
}
function scoreOf(r){const e=r.issues.filter(x=>x.lv==='err').length,w=r.issues.length-e,g=tonal()?T.grade(r):G.grade(r,ctx());return {e,w,g};}
const ptsOf=x=>tonal()?T.pointsOf(x):x.id==='run'?Math.max(1,x.cols.length-3):(G.POINTS[x.id]||1);
function compareBox(){
  if(!state.compare)return '';
  const SV=valsOf(curS,state.compare.cp);let diff=0;
  curS.forEach((s,i)=>{if(SV[i]&&s.tiedFrom==null&&!(curV[i]&&curV[i].s===SV[i].s&&curV[i].a===SV[i].a))diff++;});
  return `<div class="cmpbox"><p><b>解答例と比べています。</b>青い白抜きの音符が解答例で、自分と同じ音は青い円で囲んでいます。違う音は${diff}か所です。</p>
    <div class="btnrow"><button class="btn" type="button" id="cmpPlay">解答例を再生</button><button class="btn" type="button" id="cmpMine">自分の解答を再生</button></div>
    <div class="btnrow"><button class="btn" type="button" id="cmpAnother"${busy.cmp?' disabled':''}>${busy.cmp?'探しています…':'別の解答例'}</button><button class="btn" type="button" id="cmpAdopt">解答例を採用</button><button class="btn" type="button" id="cmpOff">比べるのをやめる</button></div>
    <p class="muted">解答例は探索で作った一例で、唯一の正解ではありません。「採用」しても「元に戻す」で自分の解答に戻れます。</p></div>`;
}
function drawPracticePanel(r){
  const {e,w,g}=scoreOf(r),st=r.stats,judge=showJudg();
  let h='';
  if(state.example)h+=`<div class="note-ex">例として、誤りを含む解答を表示しています。五線をクリックして自由に書き換えてください。</div>`;
  if(!judge&&!state.fill){
    const changed=state.checkedSig!=null;
    h+=`<div class="pending"><span>${r.complete?'書き終えたら答え合わせをしましょう。':`未入力 ${r.missing}音。書き終えたら答え合わせをしましょう。`}${changed?'(前回の答え合わせの後に変更があります)':''}</span>
      <button class="btn primary" type="button" id="checkBtn">答え合わせ</button></div>`;
  }else{
    // With nothing (or only part) written, "no violations" would read as a pass, so say what is actually known.
    const none=!curV.some(Boolean);
    const big=none?'<span>まだ音がありません</span>':!e&&!w?(r.complete?`<span class="good">規則違反なし</span>`:'<span class="good">いまのところ違反なし</span>'):`${e?`<span class="e">誤り ${e}</span>`:'<span class="good">誤り 0</span>'} · ${w?`<span class="w">注意 ${w}</span>`:'注意 0'}`;
    h+=`<div class="verdict"><div class="big">${big}${g.pass?'<span class="passbadge">合格</span>':''}</div><div class="sub">${r.complete?`減点 ${g.total}(重い誤り3点・中くらい2点・軽い1点)`:`未入力 ${r.missing}音(採点は書き終えてから)`}</div></div>`;
  }
  h+=compareBox();
  if(state.fill)h=(state.fill.guided?guidedBox(r):fillBox(r))+h;
  else h+=`<div class="btnrow"><button class="btn primary" type="button" id="saveBtn">この解答を保存</button><button class="btn" type="button" id="crossBtn" aria-pressed="${state.cross}" title="もう一方の版の規則で、同じ解答を判定し直します">${state.cross?'別の版の判定を閉じる':`${tonal()?'厳格版':'調性版'}で判定し直す`}</button><button class="btn" type="button" id="mxBtn" aria-pressed="${!!mx.mode}" title="解答を MusicXML で書き出す・読み込む(MuseScore などの楽譜ソフトとの受け渡し)">MusicXML…</button></div>`+mxBox();
  h+=`<dl class="stats"><div><dt>拍頭での反行の割合</dt><dd>${st.moves?Math.round(st.contra/st.moves*100)+'%':'―'}</dd></div><div><dt>途中の拍頭の完全協和</dt><dd>${st.perf}回</dd></div><div><dt>${tonal()?'ソプラノ':'対旋律'}の音域</dt><dd>${st.span?st.span+'度':'―'}</dd></div><div><dt>跳躍(3度以上)</dt><dd>${st.leaps}回</dd></div></dl>`;
  if(judge){
    h+=`<h2>指摘<span>${r.issues.length}件 · ▶ の指摘を押すと、その場所が鳴ります</span></h2>`;
    const cx=crossJudge(r);
    if(!r.issues.length)h+=!curV.some(Boolean)?`<div class="ok">${tonal()?'ソプラノ':'対旋律'}を書くと、ここに指摘が出ます。</div>`:r.complete?`<div class="ok"><b>よくできました。</b>${SPECIES[state.sp].name}の規則をすべて満たしています。保存して記録に残しておけます。</div>`:`<div class="ok">いまのところ規則違反はありません。</div>`;
    else h+=issueList(r.issues,cx&&cx.mine.map(m=>m?'':'この版だけ'));
    if(g.global.length)h+='<div class="issues">'+g.global.map(x=>`<div class="issue gl"><span class="sev warn">全体</span><span><span class="it-title">${x.t}</span><span class="pts">−${x.pts}</span></span><span class="it-x">途中の拍頭は、3度・6度を中心にすると2声部が独立して聞こえます。</span></div>`).join('')+'</div>';
  }
  if(judge&&state.cross)h+=crossBox(crossJudge(r));
  h+=`<p class="toast" role="status">${toastMsg}</p>`;
  $('#panel').innerHTML=h;
}
/* MusicXML の書き出し・読み込み(DESIGN 4.5)。課題の役割・版・類は MusicXML に入れず(D09)、課題の情報の JSON(.gradus.json)を一緒に出す。
 * ファイルの保存が使えない所(Claude上のページ)のために、テキストも表示してコピーできるようにする(CLAUDE.md 9) */
const mx={mode:null,xml:'',info:'',base:'',msg:'',choice:null,inXml:'',inInfo:''};
function download(name,text,type){try{const url=URL.createObjectURL(new Blob([text],{type}));const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),4000);return true;}catch(e){return false;}}
function mxExport(){
  const ent=cfEntry(state.mode),ex=X.exportAnswer({ed:state.edition,sp:state.sp,cp:state.cp,rhythm:state.rhythm,ties:state.ties,task:tonal()?curTask().id:undefined,
    cf:cf(),above:state.above,title:tonal()?undefined:`${ent?ent.short:'定旋律'} · ${SPECIES[state.sp].name}`});
  const base=`gradus-${tonal()?curTask().id:state.mode}-sp${state.sp}`;
  mx.mode='export';mx.base=base;mx.xml=ex.xml;mx.info=JSON.stringify(ex.info,null,1);mx.choice=null;
  mx.msg=(ex.unentered?`未入力の ${ex.unentered} 音は休符として書きました(このアプリで読み込むと未入力に戻ります)。`:'')+'「ファイルに保存」で1つずつ保存します。MusicXML と課題の情報(.gradus.json)の両方を保存すると、読み込み直すときに類を聞かれません。保存が始まらない場合(Claude上のページなど)は、テキストをコピーして、名前の終わりを .musicxml と .gradus.json にして保存してください。';
  render();
}
function mxImport(sp){
  let res;
  try{res=X.importAnswer(mx.inXml,mx.inInfo,{sp,cfs:Object.keys(FUX_NOTES).map(k=>FUX_NOTES[k].map(noteStr).join(' ')).concat(store.cfs.map(e=>e.notes))});}
  catch(e){mx.msg=esc(e.message);mx.choice=null;render();return;}
  if(res.needChoice){mx.choice=res;mx.msg=`課題の情報(.gradus.json)が無く、音の並びだけでは類が決まりません(${res.candidates.map(k=>SPECIES[k].name).join('・')}のどれとも読めます)。類を選んでください。`;render();return;}
  applyImport(res);
}
function applyImport(res){
  if(state.playing)stopPlayback();
  const d=res.data;
  if(res.ed==='tonal'){setEdition('tonal');saveDraft();state.task=res.task;syncSel(curTask());}
  else{
    setEdition('strict');saveDraft();
    const notes=d.cf.map(noteStr).join(' ');
    let id=Object.keys(FUX_NOTES).find(k=>FUX_NOTES[k].map(noteStr).join(' ')===notes)||(store.cfs.find(e=>e.notes===notes)||{}).id;
    if(!id){id=addCF('user',d.cf);const e=store.cfs.find(x=>x.id===id);if(e)e.label=e.label.replace(/^自作/,'読み込み');}
    state.mode=id;state.above=d.above;refreshCfSelect();
  }
  state.sp=d.sp;loadDraft();state.view='practice';
  mx.mode=null;mx.choice=null;mx.msg='';mx.inXml='';mx.inInfo='';
  commit({cp:d.cp,rhythm:d.rhythm.slice(),ties:d.ties.slice()});
  const notes=[];
  if(res.emptyAsRest)notes.push(`休符になっていた ${res.emptyAsRest} 音は未入力として読みました`);
  if(res.cfGuessed)notes.push('どちらが定旋律か分からなかったので、下の声部を定旋律としました');
  const un=res.warnings.filter(x=>x.code==='unsupported');if(un.length)notes.push(`読み込まなかった要素があります(${un.map(x=>x.element).join('・')})`);
  toast(`MusicXML を読み込みました(${res.ed==='tonal'?'調性版 · '+T.label(curTask()):'厳格版'} · ${SPECIES[d.sp].name})。${notes.length?notes.join('。')+'。':''}「元に戻す」で、この課題の読み込む前の書きかけに戻れます。`);
}
function mxBox(){
  if(!mx.mode)return '';
  let h=`<div class="mxbox"><h2>MusicXML<span>MuseScore などの楽譜ソフトとの受け渡し</span></h2><div class="btnrow"><button class="btn${mx.mode==='export'?' primary':''}" type="button" id="mxExp">書き出す</button><button class="btn${mx.mode==='import'?' primary':''}" type="button" id="mxImp">読み込む…</button></div>`;
  if(mx.mode==='export')h+=`<p class="muted">${mx.msg}</p><label class="mini" for="mxXml">MusicXML(.musicxml)</label><textarea id="mxXml" readonly>${esc(mx.xml)}</textarea><div class="btnrow"><button class="btn" type="button" data-mxsave="xml">ファイルに保存</button><button class="btn" type="button" data-mxcopy="mxXml">コピー</button></div>
    <label class="mini" for="mxInfo">課題の情報(.gradus.json。版・類・課題。MusicXML と一緒に渡すと、読み込むときに類を聞かれません)</label><textarea id="mxInfo" readonly>${esc(mx.info)}</textarea><div class="btnrow"><button class="btn" type="button" data-mxsave="info">ファイルに保存</button><button class="btn" type="button" data-mxcopy="mxInfo">コピー</button></div>`;
  if(mx.mode==='import'){
    h+=`<p class="muted">MusicXML(.musicxml)と、あれば課題の情報(.gradus.json)を選ぶか、テキストを貼り付けてください。和音(コード名)のある楽譜は調性版、無い楽譜は厳格版として開きます。今の書きかけは下書きとして残ります。</p>
    <input type="file" id="mxFile" multiple accept=".musicxml,.xml,.json,application/json,application/vnd.recordare.musicxml+xml">
    <label class="mini" for="mxInXml">MusicXML</label><textarea id="mxInXml" placeholder="ここに貼り付け">${esc(mx.inXml)}</textarea>
    <label class="mini" for="mxInInfo">課題の情報(任意)</label><textarea id="mxInInfo" placeholder="ここに貼り付け(無くてもよい)">${esc(mx.inInfo)}</textarea>
    <div class="btnrow"><button class="btn primary" type="button" id="mxGo">読み込む</button></div>`;
    if(mx.msg)h+=`<p class="muted">${mx.msg}</p>`;
    if(mx.choice)h+='<div class="btnrow">'+mx.choice.candidates.map((k,i)=>`<button class="btn${i===0?' primary':''}" type="button" data-mxsp="${k}">${SPECIES[k].name}(${SPECIES[k].ratio})として読む</button>`).join('')+'</div>';
  }
  return h+'</div>';
}

/* 別の版で判定し直す(DESIGN 4.4)。調性 → 厳格はバスを定旋律として厳格版の analyze、厳格 → 調性は和音と調の規則を除いて tonal-2v。
 * 判定の基準(levels)は、もう一方の版に保存してあるもの。今の版の指摘と同じ規則 id・位置の指摘が無いものに「その版だけ」の印 */
let crossCache=null;
function crossJudge(r){
  if(!state.cross||state.view!=='practice'||state.fill)return null;
  if(crossCache&&crossCache.r===r)return crossCache;
  const c=ctx();
  const other=tonal()?T.crossStrict(c,curTask(),strictKeep&&Object.keys(strictKeep.levels).length?strictKeep.levels:undefined)
    :T.crossTonal(c,Object.keys(tstore.prefs.levels||{}).length?tstore.prefs.levels:undefined);
  crossCache={r,other,mine:T.matched(r.issues,other.issues),theirs:T.matched(other.issues,r.issues)};
  return crossCache;
}
function crossBox(cx){
  if(!cx)return '';
  const o=cx.other,e=o.issues.filter(x=>x.lv==='err').length,w=o.issues.length-e,name=tonal()?'厳格版(フックス)':'調性版(tonal-2v)';
  let h=`<div class="crossbox"><h2>${name}で判定すると<span>誤り ${e} · 注意 ${w}</span></h2>`;
  h+=tonal()?`<p class="muted">バスを定旋律として、厳格版の規則で判定しました(旋法の代わりに調で書いた定旋律として扱います)。</p>`
    :`<p class="muted">和音が無いので、和音と調を使う規則(${T.CHORD_RULES.map(id=>esc(T.NAMES[id])).join('・')})は判定していません。声部対と旋律の規則だけです。</p>`;
  if(!o.issues.length)h+=`<div class="ok">${name}の規則では指摘がありません。</div>`;
  else h+='<div class="issues">'+o.issues.map((it,k)=>`<button class="issue" type="button" data-xissue="${k}"><span class="sev ${it.lv}">${it.lv==='err'?'誤り':'注意'}</span><span><span class="it-title">${esc(it.t)}</span>${cx.theirs[k]?'':`<span class="onlyed">${tonal()?'厳格版だけ':'調性版だけ'}</span>`}<span class="it-where"><span class="it-play" aria-hidden="true">▶</span>${where(it.cols)}</span></span><span class="it-x">${esc(it.x)}</span></button>`).join('')+'</div>';
  return h+'</div>';
}
function drawReviewPanel(r){
  if(!review){$('#panel').innerHTML=`<p class="muted">問題を作っています…</p><p class="toast" role="status">${toastMsg}</p>`;return;}
  const q=review;let h=`<div class="mission"><span class="k">${SPECIES[q.sp].name} · ${q.label||''} · 対旋律が${q.above?'上':'下'} · 第${q.no}問</span>
    <span class="rule">${RULES[q.rule]}</span>
    <p>この対旋律には「${RULES[q.rule]}」の${q.lv==='warn'?'注意':'誤り'}が1か所あります。音を直して「答え合わせ」を押してください。</p></div>`;
  h+=`<div class="btnrow"><button class="btn primary" type="button" id="rvCheck">答え合わせ</button><button class="btn" type="button" id="rvHint">場所のヒント</button><button class="btn" type="button" id="rvShow">模範解答</button></div>`;
  if(q.result){
    const res=q.result;
    if(res.shown)h+=`<p class="muted">模範解答を表示しています。聴き比べてから次の問題へ進んでください。</p>`;
    else if(res.ok)h+=`<p class="res-ok">正解です。「${RULES[q.rule]}」が解消され、ほかの誤りもありません。</p>`;
    else if(res.targetLeft)h+=`<p class="res-ng">まだ「${RULES[q.rule]}」が残っています。</p>`;
    else if(!res.complete)h+=`<p class="res-ng">空いている位置があります。すべての音を入れてください。</p>`;
    else h+=`<p class="res-ng">「${RULES[q.rule]}」は解消しましたが、別の誤りがあります。</p>`;
    const errs=r.issues.filter(x=>x.lv==='err');
    if(!res.ok&&!res.shown&&errs.length)h+=issueList(errs);
  }
  h+=`<div class="btnrow"><button class="btn${q.result&&(q.result.ok||q.result.shown)?' primary':''}" type="button" id="rvNext">次の問題</button><button class="btn" type="button" id="rvQuit">練習に戻る</button></div>`;
  h+=`<h2>出題のもとになる規則<span>誤りの多い順</span></h2>${weakHTML(5)}`;
  h+=`<p class="toast" role="status">${toastMsg}</p>`;
  $('#panel').innerHTML=h;
}
function weakRows(){
  const names=ruleNames();
  return Object.entries(stats()).map(([id,s])=>({id,s,p:(s.n||0)+0.5*(s.nw||0)+2*(s.w||0)-1.5*(s.r||0)})).filter(x=>names[x.id]&&((x.s.n||0)+(x.s.nw||0)+(x.s.w||0)+(x.s.r||0))>0).sort((a,b)=>b.p-a.p);
}
function weakHTML(limit){
  const rows=weakRows().slice(0,limit);
  if(!rows.length)return tonal()?`<p class="muted">解答を保存すると、誤りの多かった規則がここに並びます。</p>`:`<p class="muted">解答を保存すると、誤りの多かった規則がここに並び、そこから優先して出題します。まだ記録がないので、よくある誤りから出題しています。</p>`;
  const mx=Math.max(...rows.map(x=>(x.s.n||0)+(x.s.nw||0)),1);
  return '<div class="weak">'+rows.map(x=>{const cnt=(x.s.n||0)+(x.s.nw||0),rv=(x.s.r||0)+(x.s.w||0);
    return `<div class="wrow"><div><div class="w-name">${ruleNames()[x.id]}</div><div class="w-meta">保存した解答で ${cnt}回${rv?` · 復習 ${x.s.r||0}/${rv}問正解`:''}</div></div>${!tonal()&&INJECT[x.id]?`<button class="btn" type="button" data-review="${x.id}">復習</button>`:'<span></span>'}<div class="wbar"><i style="width:${Math.max(4,cnt/mx*100)}%"></i></div></div>`;}).join('')+'</div>';
}
let ioMode=null,ioText='',ioMsg='';
function drawHistory(){
  const L=hist();let h=`<div class="hist-head"><h2>保存した解答${tonal()?'(調性版)':''}</h2><span class="muted">${L.length}件 · この端末のブラウザ内に保存</span></div>`;
  if(!L.length)h+=`<div class="empty">まだ保存した解答はありません。練習画面の「この解答を保存」で追加できます。</div>`;
  else h+=L.map(e=>{const d=new Date(e.t),ds=`${d.getFullYear()}/${d.getMonth()+1}/${d.getDate()} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;
    const ttl=tonal()?`${SPECIES[e.sp].name} · ${esc(T.label(T.taskById(e.task)))}`:`${SPECIES[e.sp].name} · ${esc(e.label||(cfEntry(e.mode)||{short:''}).short)} · 対旋律が${e.above?'上':'下'}`;
    return `<div class="hrow"><div><div class="h-title">${ttl}</div><div class="h-sub">${ds} · 誤り ${e.errs} · 注意 ${e.warns}${e.complete?'':' · 未完成'}${e.preset&&e.preset!==PRESETS.fux.name&&e.preset!==PRESETS_T.tonal.name?` · 基準: ${esc(e.preset)}`:''}</div></div>
      <div class="h-score${e.complete?'':' inc'}">${!e.complete?'未完成':e.pts!=null?`−${e.pts}${e.pass?'<small class="passbadge">合格</small>':''}`:e.score}</div>
      <div class="h-acts"><button class="btn" type="button" data-hopen="${e.id}">${pendingDel==='open:'+e.id?'置き換えて開く':'開く'}</button><button class="btn danger" type="button" data-hdel="${e.id}">${pendingDel===e.id?'本当に削除':'削除'}</button></div></div>`;}).join('');
  $('#histView').innerHTML=h;
  let p=`<h2>よく間違える規則<span>保存した解答と復習の記録</span></h2>${weakHTML(10)}`;
  if(!tonal())p+=`<div class="btnrow"><button class="btn primary" type="button" id="goReview">苦手な規則を復習する</button></div>`;
  const ds=tonal()?[]:DRILLS.concat([{id:'fill',title:'穴埋め課題'}]).filter(d=>store.drillStats[d.id]&&store.drillStats[d.id].n);
  if(!tonal())p+=`<h2>ドリルの成績<span>正解 / 回答数</span></h2>`+(ds.length?'<div class="weak">'+ds.map(d=>{const st=store.drillStats[d.id],r=st.ok/st.n;
    return `<div class="wrow"><div><div class="w-name">${esc(d.title)}</div><div class="w-meta">${st.ok}/${st.n}問正解 · 最高連続 ${st.best||0}</div></div><span></span><div class="wbar"><i style="width:${Math.max(4,r*100)}%;background:var(--imperfect)"></i></div></div>`;}).join('')+'</div>':'<p class="muted">まだドリルに答えていません。</p>');
  p+=`<h2>記録の書き出し・読み込み<span>バックアップや端末の移行に</span></h2>
    <div class="io"><div class="btnrow"><button class="btn" type="button" id="exFile">ファイルに保存</button><button class="btn" type="button" id="exText">テキストで表示</button><button class="btn" type="button" id="imOpen">読み込む…</button></div>`;
  if(ioMode==='export')p+=`<textarea id="ioText" readonly aria-label="書き出した記録">${esc(ioText)}</textarea><div class="btnrow"><button class="btn" type="button" id="exCopy">コピー</button></div>`;
  if(ioMode==='import')p+=`<p class="muted">書き出したファイルを選ぶか、テキストを貼り付けてください。今の記録はすべて置き換わります。</p>
    <input type="file" id="imFile" accept=".json,application/json"><textarea id="imText" aria-label="読み込む記録" placeholder="ここに貼り付け">${esc(ioText)}</textarea>
    <div class="btnrow"><button class="btn danger" type="button" id="imGo">${pendingDel==='import'?'本当に置き換える':'読み込んで置き換える'}</button></div>`;
  if(ioMsg)p+=`<p class="muted">${ioMsg}</p>`;
  p+='</div>';
  if(tonal()){if(L.length||Object.keys(tstore.stats).length)p+=`<div class="btnrow"><button class="btn danger" type="button" id="wipe">${pendingDel==='*'?'本当にすべて消去':'調性版の記録をすべて消去'}</button></div>`;}
  else if(L.length||Object.keys(store.stats).length||Object.keys(store.drillStats).length)p+=`<div class="btnrow"><button class="btn danger" type="button" id="wipe">${pendingDel==='*'?'本当にすべて消去':'記録をすべて消去'}</button></div>`;
  p+=`<p class="toast" role="status">${toastMsg}</p>`;
  $('#panel').innerHTML=p;
}
let pendingDel=null,pendingT=null;
function armDelete(id){pendingDel=id;clearTimeout(pendingT);pendingT=setTimeout(()=>{pendingDel=null;render();},3500);render();}

const RULE_TEXT={
  common:[['縦の音程',['開始は完全協和音程。対旋律が下なら同度かオクターヴ。','終止は同度かオクターヴ。','2声部の間隔は10度以内が目安。声部を交差させない。']],
    ['声部進行',['平行5度・平行8度は禁止。','並行(同方向)の動きで完全協和音程に入る隠伏5度・8度も禁止。','反行を主体にする。']],
    ['対旋律の旋律',['順次進行が主体。7度、オクターヴを超える跳躍、増減音程の跳躍は禁止。','6度の跳躍は上行の短6度だけ。','4度以上の跳躍の後は反対方向へ戻る。','音域は10度以内、最高音ははっきり一度。']],
    ['終止',['定旋律が2→1で終わるとき、対旋律が上なら長6度 → オクターヴ、下なら短3度 → 同度(短10度 → オクターヴ)。','定旋律が7→1で終わるときは、上なら3度(10度)、下なら6度から反対方向へ順次進行して入る。','必要なら導音を♯で半音上げる(フリギアでは不要)。変化音は導音の♯とB♭にほぼ限る。']]],
  1:['1対1',['すべての音程を協和音程(完全1・5・8度、長短3・6度)にする。2声では4度も不協和。','途中で同度は使わない。同音反復は避ける。','同じ種類の3度・6度の連続は3回程度まで。']],
  2:['2対1',['各小節の1拍目(強拍)は協和音程。','2拍目(弱拍)の不協和は経過音(前後とも同じ方向の順次進行)だけ。','弱拍なら同度も使える。','弱拍をはさんでも、拍頭どうしの平行5度・8度は避ける。','最初の小節は2分休符から始めてもよい(空けておくと休符になる)。']],
  3:['4対1',['各小節の1拍目は協和音程。','2〜4拍目の不協和は、経過音・刺繍音、またはカンビアータ(2度下行した不協和から3度下へ跳び、2度上がる)。','拍頭どうしの平行5度・8度に注意する。','最初の拍は4分休符にしてもよい。']],
  4:['掛留',['2拍目(準備、協和音)をタイで次の小節の1拍目へ持ち越す。','持ち越した音が不協和なら、2度下行して協和音に解決する。上声は7-6・4-3・9-8、下声は2-3・4-5・9-10。','持ち越した音が協和なら、どちらへ進んでもよい。','タイを切るのは、掛留がうまく続かないときだけ(五線の下の編集欄で切り替え)。','終止は上声なら7-6-8、下声なら2-3-1。']],
  5:['華麗(混合)',['小節ごとにリズムを選ぶ(五線の下の編集欄)。2分音符・4分音符・タイを組み合わせる。','拍頭は協和音程(タイで持ち越した掛留を除く)。','4分音符の不協和は経過音・刺繍音・カンビアータ、2分音符の弱拍の不協和は経過音だけ。','タイを使った掛留を少なくとも1回入れる。','掛留の不協和は、解決音(2度下)の前に協和音を1つはさんで飾ってもよい(例: 7度 E5 → A4 → 6度 D5)。解決音は同じ小節の中に置く。','8分音符は2つ1組で、弱い拍(2拍目か4拍目)の4分音符1つの代わりに使う。前の音から順次で入り、2つの間も、次の音へも順次で進む(経過音・刺繍音の形)。下行が基本。','8分音符は最初の小節と終止(最後の2小節)では使わない。1曲に1〜2組まで。']]
};
// 調性版の規則の一覧(ruleset tonal-2v の名前・段階・点数。DESIGN 4.3、D33〜D38)
function drawRulesTonal(){
  const L={error:'誤り',warn:'注意'},rs=T.RULESET.rules;
  const row=e=>`<li>${esc(e.name.ja)} <small>${L[e.level]} ${e.points}点</small></li>`;
  let h=`<div class="rules-grid"><div><h3>調性版の書き方</h3><ul><li>和音の進行(コード名)とバスが与えられ、その上にソプラノを書きます。ソプラノのリズムは${SPECIES[state.sp].name}(${SPECIES[state.sp].ratio})です。</li>
    <li>拍頭の音は和音の構成音にします(第4類の掛留を除く)。</li><li>拍頭以外の非和声音は、第2類で経過音・刺繍音、第3類でこれにカンビアータ・二重刺繍。第4類は掛留(前の和音の構成音で準備し、2度下行で今の和音の構成音へ解決)。第5類はこれらの組み合わせ。</li>
    <li>導音は主音へ、和音の第7音は2度下行します。始まりは主和音の構成音、終わりはソプラノが主音へ 2→1 か 7→1。</li></ul></div>
    <div><h3>和音の文脈と声部の規則</h3><ul>${rs.filter(e=>!e.app).map(row).join('')}</ul></div>
    <div><h3>旋律の規則(厳格版と同じ)</h3><ul>${rs.filter(e=>e.app).map(row).join('')}</ul></div>
    <div><h3>採点のしかた</h3><ul><li>指摘ごとに、上の点を引きます(3度・6度の連続は厳格版と同じく、4つで1点、5つで2点)。</li><li>書き終えていて「誤り」が0なら合格です。</li></ul></div></div>`;
  h+=levelsHTML();
  $('#rulesBody').innerHTML=h;
}
function drawRules(){
  if(tonal()){drawRulesTonal();return;}
  const sp=RULE_TEXT[state.sp];
  let h=`<div class="rules-grid"><div><h3>${SPECIES[state.sp].name}(${sp[0]})の要点</h3><ul>${sp[1].map(x=>`<li>${x}</li>`).join('')}</ul></div>`;
  RULE_TEXT.common.forEach(([t,l])=>{h+=`<div><h3>${t}</h3><ul>${l.map(x=>`<li>${x}</li>`).join('')}</ul></div>`;});
  h+=`<div><h3>採点のしかた</h3><ul><li>授業で使われている罰点表にならい、指摘ごとに点を引きます。重い誤り(平行5度・8度、反行による連続5度・8度)は3点、中くらいの誤り(隠伏5度・8度、不協和の扱い、掛留)は2点、それ以外は1点。</li><li>同じ種類の3度・6度の連続は、4つで1点、5つで2点と重くなります。途中の拍頭に完全協和が多すぎると、全体で1〜2点引きます。</li><li>書き終えていて「誤り」が0なら合格です。</li></ul></div>`;
  h+=`</div><p class="fine">教科書によって細部は異なります。既定(フックス厳格)ではフックスの規則をやや厳しめに適用しています。採点は N. Rogers(フロリダ州立大学)の類別対位法の採点基準を土台にしています。</p>`;
  h+=levelsHTML();
  $('#rulesBody').innerHTML=h;
}
function levelsHTML(){
  const pk=presetOf(state.levels),L={err:'誤り',warn:'注意',off:'無視'},names=ruleNames(),def=tonal()?T.RULE_LV:RULE_LV;
  let h=`<section class="levels"><h3>判定の基準</h3><p class="muted">規則ごとに「誤り」「注意」「無視」を選べます。誤りは合格の妨げになり、注意は直すとよい点、無視は表示も採点もしません。どこからを違反とみなすかの線引きは変わりません。${tonal()?'基準は厳格版と調性版で別々に持ちます。':'解答例と復習の問題は、いつもフックス厳格の基準で作ります。'}</p>
  <div class="row"><label class="mini" for="lvPreset">基準</label><select id="lvPreset">${Object.entries(presets()).map(([k,p])=>`<option value="${k}"${k===pk?' selected':''}>${p.name}</option>`).join('')}${pk?'':'<option value="" selected>カスタム</option>'}</select></div>
  <ul class="lvlist">`;
  for(const id of Object.keys(names)){const cur=state.levels[id]||def[id],chg=!!state.levels[id];
    h+=`<li${chg?' class="chg"':''}><span>${names[id]}${chg?`<small>既定: ${L[def[id]]}</small>`:''}</span><select data-lv="${id}" aria-label="${names[id]}">${['err','warn','off'].map(v=>`<option value="${v}"${v===cur?' selected':''}>${L[v]}</option>`).join('')}</select></li>`;}
  return h+'</ul></section>';
}
function setLevels(lv){const b=document.querySelector('.drawer-body'),y=b?b.scrollTop:0;state.levels=cleanLevels(lv);savePrefs();drawRules();render();if(b)b.scrollTop=y;}

/* ================= drawer ================= */
function openDrawer(kind){
  drawer=kind;const d=$('#drawer');
  $('#drawerTitle').textContent=kind==='rules'?(tonal()?`調性版(${SPECIES[state.sp].name})の規則`:`${SPECIES[state.sp].name}の規則`):'定旋律の管理';
  $('#paneRules').hidden=kind!=='rules';$('#paneCf').hidden=kind!=='cf';
  d.hidden=false;$('#drawerBack').hidden=false;
  if(kind==='rules')drawRules();else drawCfTools();
  $('#drawerClose').focus();
}
function closeDrawer(){if(!drawer)return;const k=drawer;drawer=null;$('#drawer').hidden=true;$('#drawerBack').hidden=true;
  const opener=document.querySelector(`[data-drawer="${k}"]`);if(opener)opener.focus();}

/* ================= fill-in exercise ================= */
function fillBox(r){
  const f=state.fill,left=f.blanks.filter(k=>!state.cp[k]).length;
  let h=`<div class="fillbox"><span class="k">穴埋め課題 · ${SPECIES[state.sp].name}</span><p>点線の枠の${f.blanks.length}か所を埋めて、「答え合わせ」を押してください。ほかの音は固定です。${left?`(あと${left}か所)`:''}</p>
    <div class="btnrow"><button class="btn primary" type="button" id="fillCheck">答え合わせ</button><button class="btn" type="button" id="fillHint">ヒント(1か所)</button><button class="btn" type="button" id="fillQuit">やめる</button></div>`;
  if(f.result){const x=f.result;
    h+=x.ok?`<p class="res-ok">正解です。規則違反はありません${x.same?'(解答例と同じ音です)':'(解答例とは違う音ですが、これも正解です)'}。</p>`
      :x.left?`<p class="res-ng">まだ空いている枠が${x.left}か所あります。</p>`:`<p class="res-ng">誤りが${x.errs}件あります。下の指摘を見て直してください。</p>`;}
  return h+'</div>';
}
function pickBlanks(S,sol){
  const n=cf().length,ok=s=>editable(s)&&!s.optRest&&s.m>0,keys=[];
  const tail=S.filter(s=>ok(s)&&s.m>=n-2),mid=S.filter(s=>ok(s)&&s.m<n-2);
  if(state.sp===4){
    // Prefer the resolution of a dissonant suspension: that is the point of the 4th species.
    const r=analyze({...ctx(),slots:S,vals:valsOf(S,sol)});
    const res=S.filter((s,i)=>i>0&&r.dis[i-1]==='掛'&&ok(s)&&s.m<n-2);
    if(res.length)keys.push(skey(G.pickOne(res)));
  }
  if(tail.length)keys.push(skey(G.pickOne(tail)));
  const want=Math.random()<0.5?3:2;
  for(const s of mid.slice().sort(()=>Math.random()-0.5)){if(keys.length>=want)break;if(!keys.includes(skey(s)))keys.push(skey(s));}
  return keys;
}
async function startFill(){
  if(state.fill||busy.fill)return;
  busy.fill=true;render();
  let sol=null;try{sol=await task('solve',{sp:state.sp,cf:cf(),above:state.above,rhythm:state.rhythm,ties:state.ties,ms:2500});}catch(e){sol=null;}
  busy.fill=false;
  if(!sol||state.view!=='practice'){if(!sol)toast('課題を作れませんでした。もう一度押してください。');render();return;}
  const blanks=pickBlanks(curS,sol),cp=JSON.parse(JSON.stringify(sol));blanks.forEach(k=>{delete cp[k];});
  const locked=new Set(curS.filter(s=>editable(s)&&!blanks.includes(skey(s))).map(skey));
  state.fill={blanks,locked,answer:sol,checkedSig:null,result:null,stash:{snap:snapshot(),hist:state.hist,future:state.future,example:state.example,compare:state.compare}};
  state.cp=cp;state.hist=[];state.future=[];state.compare=null;state.example=false;state.focus=[];
  refreshSlots();const first=curS.filter(s=>blanks.includes(skey(s))).map(s=>s.i).sort((a,b)=>a-b)[0];if(first!=null)state.sel=first;
  render();toast(`穴埋め課題です。${blanks.length}か所を埋めてください。`);
}
function quitFill(){
  const f=state.fill;if(!f)return;state.fill=null;
  if(f.stash.sp){state.sp=f.stash.sp;state.mode=f.stash.mode;state.above=f.stash.above;}
  applySnap(f.stash.snap);state.hist=f.stash.hist;state.future=f.stash.future;state.example=f.stash.example;state.compare=f.stash.compare;state.focus=[];
}
function checkFill(){
  const f=state.fill;if(!f)return;const r=lastR;
  const left=f.blanks.filter(k=>!state.cp[k]).length,errs=r.issues.filter(x=>x.lv==='err').length;
  const ok=!left&&!errs,same=f.blanks.every(k=>state.cp[k]&&f.answer[k]&&state.cp[k].s===f.answer[k].s&&state.cp[k].a===f.answer[k].a);
  f.checkedSig=sig();f.result={ok,left,errs,same};
  if(!left&&!f.recorded){f.recorded=true;const st=store.drillStats.fill||(store.drillStats.fill={n:0,ok:0,streak:0,best:0});
    st.n++;if(ok)st.ok++;st.streak=ok?(st.streak||0)+1:0;st.best=Math.max(st.best||0,st.streak);st.t=Date.now();persist();}
  render();
}
function hintFill(){
  const f=state.fill;if(!f)return;
  const k=f.blanks.find(k=>!(state.cp[k]&&state.cp[k].s===f.answer[k].s&&state.cp[k].a===f.answer[k].a));
  if(!k){toast('すべての枠が解答例と同じ音になっています。');return;}
  const cp=JSON.parse(JSON.stringify(state.cp));cp[k]=f.answer[k];const sn=snapshot();sn.cp=cp;commit(sn);
  toast('1か所に解答例の音を入れました。');
}
// While a fill-in exercise is open, actions that would change the exercise ask once before quitting it.
function fillGuard(key){
  if(!state.fill)return true;
  if(pendingDel==='fill:'+key){pendingDel=null;quitFill();return true;}
  const what=state.fill.guided?'「書いてみる」':'穴埋め課題';
  armDelete('fill:'+key);toast(`${what}の途中です。もう一度押すと、${what}をやめて実行します。`);return false;
}

/* ================= drills ================= */
const DRILLS=(window.GD&&GD.DRILLS)||[];
const drill={id:DRILLS.length?DRILLS[0].id:null,q:null,answered:null,loading:false,token:0,streak:0};
const drillInfo=id=>DRILLS.find(d=>d.id===id)||{title:'',desc:''};
function vfCol(){return {ink:cssv('--ink'),staff:cssv('--staff'),cp:cssv('--accent'),faint:cssv('--faint')};}
function snippetVals(sc,answered){return sc.vals.map((v,i)=>{if(!answered&&sc.hide.includes(i))return null;if(!answered&&sc.pre&&sc.pre[i])return sc.pre[i];return v;});}
function drawSnippet(svg,sc,answered){
  if(!useVF()){svg.innerHTML='';svg.removeAttribute('width');return;}
  const vals=snippetVals(sc,answered);
  const g=GScore.engrave(GScore.snippetScore(sc.cf,sc.slots,vals,sc.above),{cpId:'cp',cfId:'cf',above:sc.above,cf:sc.cf,MW:VF_MW[sc.sp]||120,col:vfCol()});
  // Snippets draw no interval rows, so trim the space VexFlow reserves below the lower staff.
  // 上の余白も詰める(枠は g.top-16 から始まる)。広い画面では、小節がスクロールなしで並ぶ大きさにする(練習タブと同じ)。
  const y0=Math.max(0,Math.round(g.top-22)),HH=Math.min(g.H,Math.round(g.bottom+22))-y0,k=fitIn(svg.parentElement,g.W);
  svg.setAttribute('width',Math.round(g.W*k));svg.setAttribute('height',Math.round(HH*k));svg.setAttribute('viewBox',`0 ${y0} ${g.W} ${HH}`);
  const tt=g.top-16,tb=g.bottom+16;let h='';
  sc.marks.forEach(i=>{h+=`<rect class="t-sel" x="${g.slotL[i]+2}" y="${tt}" width="${Math.max(6,g.slotR[i]-g.slotL[i]-4)}" height="${tb-tt}" rx="6"/>`;});
  h+=`<g class="vfw">${g.inner}</g>`;
  svg.innerHTML=h;
}
// The 「聴く」 button of a lesson example turns into 「停止」 while that example sounds. The key names the example
// on the page shown now, so a redraw keeps the button right and leaving the page stops the sound.
let lessonPlay=null;   // {key, cancel}
const lessonPage=()=>`${learn.sp}:${learn.sec}:`;
function markLessonButtons(){
  document.querySelectorAll('#lnBody [data-lplay]').forEach(b=>{
    const on=!!lessonPlay&&lessonPlay.key===lessonPage()+b.dataset.lplay;b.textContent=on?'■ 停止':'▶ 聴く';});
}
function endLessonPlay(){if(!lessonPlay)return false;lessonPlay.cancel();lessonPlay=null;markLessonButtons();return true;}
function toggleLessonPlay(k){
  const key=lessonPage()+k,it=learnSvgs[+k];if(!it)return;
  if(lessonPlay&&lessonPlay.key===key){endLessonPlay();stopAll();return;}
  const end=playScore(it.sc,it.sc.vals,false);if(end==null)return;
  lessonPlay={key,cancel:player.at(end,endLessonPlay)};markLessonButtons();
}
function playSnippet(){
  const q=drill.q;if(!q)return;
  playScore(q.score,snippetVals(q.score,drill.answered!=null),q.play==='dyad');
}
function playScore(sc,vals,dyad){
  if(!ensureAudio())return;endLessonPlay();stopAll();const t0=player.now()+0.05;
  if(dyad){player.schedule(GP.dyad(sc.cf[0],vals[0],1.8,centsFor(sc.cf)),t0);return;}
  const r=GP.piece(sc.cf,sc.slots,vals,{...GP.EXCERPT,beat:GP.excerptBeat($('#tempo').value),cents:centsFor(sc.cf)});
  player.schedule(r.events,t0);
  return t0+r.end;   // when it is over, on the audio clock
}
async function newDrill(id){
  if(id)drill.id=id;drill.q=null;drill.answered=null;drill.loading=true;const tk=++drill.token;render();
  let q=null;try{q=await task('drill',{id:drill.id},'drill');}catch(e){q=null;}
  if(tk!==drill.token)return;
  drill.loading=false;drill.q=q;
  if(!q)toast('問題を作れませんでした。もう一度「次の問題」を押してください。');
  render();
  if(q&&q.hideScore)playSnippet();
}
function answerDrill(k){
  const q=drill.q;if(!q||drill.answered!=null||!q.choices[k])return;
  drill.answered=k;const ok=q.choices[k].ok;
  drill.streak=ok?drill.streak+1:0;
  const st=store.drillStats[q.id]||(store.drillStats[q.id]={n:0,ok:0,streak:0,best:0});
  st.n++;if(ok)st.ok++;st.streak=ok?(st.streak||0)+1:0;st.best=Math.max(st.best||0,st.streak);st.t=Date.now();persist();
  render();
}
function drawDrill(){
  $('#drillList').innerHTML=DRILLS.map(d=>{const st=store.drillStats[d.id];
    return `<button type="button" data-drill="${d.id}" aria-pressed="${d.id===drill.id}" title="${esc(d.desc)}">${esc(d.title)}${st&&st.n?`<small>${st.ok}/${st.n}</small>`:''}</button>`;}).join('');
  $('#drDesc').textContent=drillInfo(drill.id).desc;
  const q=drill.q,answered=drill.answered!=null,svg=$('#drStaff');
  const hidden=!!(q&&q.hideScore&&!answered);
  $('#drHidden').hidden=!hidden;svg.style.display=hidden||!q?'none':'';
  $('#drPlay').disabled=!q;
  if(q&&!hidden)drawSnippet(svg,q.score,answered);
  let h='';
  if(drill.loading||!q)h=`<p class="muted">${drill.loading?'問題を作っています…':'上の一覧からドリルを選んでください。'}</p>`;
  else{
    h+=`<p class="dq">${esc(q.prompt)}</p><div class="dch">`+q.choices.map((c,i)=>{
      const cls=answered?(c.ok?'right':(i===drill.answered?'wrong':'')):'';
      return `<button type="button" data-ch="${i}" class="${cls}"${answered?' disabled':''}><kbd>${i+1}</kbd>${esc(c.label)}</button>`;}).join('')+'</div>';
    if(answered){const ok=q.choices[drill.answered].ok;
      h+=`<p class="dres ${ok?'good':'bad'}">${ok?'正解です。':'不正解です。正しい答えは「'+esc(q.choices.find(c=>c.ok).label)+'」です。'}</p><p class="dexp">${esc(q.explain)}</p>`;
      h+=`<div class="btnrow"><button class="btn primary" type="button" id="drNext">次の問題(Enter)</button>${q.play?'<button class="btn" type="button" id="drReplay">もう一度聴く</button>':''}</div>`;}
    const st=store.drillStats[drill.id];
    h+=`<p class="dstreak">連続正解 ${drill.streak}${st&&st.n?` · この種類の成績 ${st.ok}/${st.n}(最高連続 ${st.best||0})`:''}</p>`;
  }
  h+=`<p class="toast" role="status">${toastMsg}</p>`;
  $('#panel').innerHTML=h;
}

/* ================= learn (lessons) ================= */
const GLs=window.GL||null;
const SECTIONS=[['intro','考え方'],['examples','模範例'],['bad','悪い例と直し方'],['guided','書いてみる']];
const learn={sp:1,sec:'intro',fixed:{}};
const learnSvgs=[];
function lessonSc(b,marks){return {sp:b.sp,above:b.above,cf:b.cf,slots:b.slots,vals:b.vals,marks:marks||[],hide:[],pre:{}};}
function atLabel(at){const p=GLs.pos(at),beat=p.b+1;return `第${p.m+1}小節${p.b?(Number.isInteger(beat)?` ${beat}拍目`:` ${Math.floor(beat)}拍目の後半`):''}`;}
function issueKey(x){return x.id+':'+x.cols.join(',');}
const issueLis=list=>`<ul class="lissues">${list.map(x=>`<li><span class="sev ${x.lv}">${x.lv==='err'?'誤り':'注意'}</span><b>${esc(x.t)}</b> ${esc(x.x)}</li>`).join('')}</ul>`;
function drawLearn(){
  const L=GLs.LESSONS[learn.sp];learnSvgs.length=0;
  $('#lnSp').innerHTML=[1,2,3,4,5].map(k=>`<button type="button" data-lsp="${k}" aria-pressed="${k===learn.sp}">${SPECIES[k].name}<small>${SPECIES[k].ratio}</small></button>`).join('');
  $('#lnSec').innerHTML=SECTIONS.map(([id,t])=>`<button type="button" data-lsec="${id}" aria-pressed="${id===learn.sec}">${t}</button>`).join('');
  let h='';
  if(learn.sec==='intro'){
    h+=`<article class="lesson"><h2>${esc(L.title)}</h2>${L.intro.map(p=>`<p>${esc(p)}</p>`).join('')}
      <h3>要点</h3><dl class="lpoints">${L.points.map(p=>`<div><dt>${esc(p.h)}</dt><dd>${esc(p.body)}</dd></div>`).join('')}</dl></article>`;
  }else if(learn.sec==='examples'){
    h+=`<p class="lsrc">模範例はすべて ${esc(GLs.SOURCE)} から書き起こしたものです。定旋律は原書の D の定旋律(ドリア)です。</p>`;
    L.examples.forEach((ex,i)=>{
      const b=GLs.build(learn.sp,ex),r=GLs.analyzeBuilt(b),k=learnSvgs.length;
      learnSvgs.push({sc:lessonSc(b,[]),b,notes:ex.notes});
      const allowed=r.issues.filter(x=>x.lv==='err');
      h+=`<section class="lex"><div class="lex-head"><h3>${esc(ex.title)}</h3><span class="muted">原書 ${ex.page}ページ</span></div>
        <div class="staff-scroll"><svg class="lsvg" data-k="${k}" role="img" aria-label="${esc(L.title)} ${esc(ex.title)}の模範例"></svg></div>
        <div class="btnrow"><button class="btn primary" type="button" data-lplay="${k}">▶ 聴く</button></div>
        <ol class="lnotes">${ex.notes.map((n,j)=>`<li><button type="button" data-lnote="${k}:${j}"><b>${atLabel(n.at)}</b>${esc(n.text)}</button></li>`).join('')}</ol>
        ${allowed.length?`<p class="lwarn">このアプリの判定では「${[...new Set(allowed.map(x=>RULES[x.id]))].join('」「')}」が誤りになります(上の注釈を見てください)。</p>`:''}</section>`;
    });
  }else if(learn.sec==='bad'){
    h+=`<p class="lsrc">模範例の1音を変えて、規則に反する形を作りました。「直す」で原例に戻して聴き比べてください。</p>`;
    L.bad.forEach((bd,i)=>{
      const ex=L.examples[bd.ex],fixed=!!learn.fixed[learn.sp+':'+i];
      const orig=GLs.build(learn.sp,ex),bb=GLs.build(learn.sp,ex,bd.change),b=fixed?orig:bb;
      const base=new Set(GLs.analyzeBuilt(orig).issues.map(issueKey));
      const added=GLs.analyzeBuilt(bb).issues.filter(x=>!base.has(issueKey(x)));
      // The point of the example comes first; findings the change causes on the way are listed apart.
      const side=added.filter(x=>x.id!==bd.rule);
      const k=learnSvgs.length;learnSvgs.push({sc:lessonSc(b,bb.changed),b});
      h+=`<section class="lex"><div class="lex-head"><h3>${esc(bd.title)}</h3><span class="muted">${esc(L.examples[bd.ex].title)}の模範例から</span></div>
        <div class="staff-scroll"><svg class="lsvg" data-k="${k}" role="img" aria-label="${esc(bd.title)}の例"></svg></div>
        <div class="btnrow"><button class="btn primary" type="button" data-lplay="${k}">▶ 聴く</button><button class="btn" type="button" data-lfix="${i}" aria-pressed="${fixed}">${fixed?'悪い例に戻す':'直す'}</button></div>
        ${fixed?`<p class="res-ok">原例に戻しました。枠の音を聴き比べてください。</p>`:issueLis(added.filter(x=>x.id===bd.rule))+(side.length?`<p class="lside-note">1音を変えたため、ほかにも次の指摘が出ます。</p>${issueLis(side)}`:'')}
        <p class="lfix"><b>直し方</b> ${esc(bd.text)}</p></section>`;
    });
  }else{
    const g=L.guided,cfn=FUX_NOTES[g.mode];
    h+=`<article class="lesson"><h2>書いてみる</h2><p>フックスの${MODES[g.mode].name}の定旋律に、対旋律を${g.above?'上':'下'}に付けます。練習画面で、次の4つの手順に分けて書きます。手順ごとに、書く場所だけが開き、ほかは固定されます。</p>
      <ol class="lsteps">${GLs.GUIDED_STEPS.map(st=>`<li><b>${esc(st.title)}</b> ${esc(st.text)}</li>`).join('')}</ol>
      <p class="muted">定旋律: ${cfn.map(nameOf).join(' ')}</p>
      <div class="btnrow"><button class="btn primary" type="button" id="lnGuided">練習画面で始める</button></div>
      <p class="muted">書き終えると、そのまま練習画面の解答として残ります(定旋律の一覧の「フックスの定旋律」の${MODES[g.mode].name})。</p></article>`;
  }
  $('#lnBody').innerHTML=h;
  document.querySelectorAll('#lnBody svg.lsvg').forEach(svg=>{const it=learnSvgs[+svg.dataset.k];if(!it)return;drawSnippet(svg,it.sc,true);scrollToMark(svg);});
  // The intro section already shows the points; elsewhere the panel keeps them at hand.
  let p=learn.sec==='intro'?`<h2>${esc(L.title)}</h2><p class="muted">考え方を読んだら、模範例を聴いてみましょう。</p>`:`<h2>${esc(L.title)}<span>要点</span></h2><ul class="lside">${L.points.map(x=>`<li><b>${esc(x.h)}</b><br>${esc(x.body)}</li>`).join('')}</ul>
    <div class="btnrow"><button class="btn primary" type="button" id="lnPractice">練習タブで${SPECIES[learn.sp].name}を開く</button></div>`;
  p+=`<p class="toast" role="status">${toastMsg}</p>`;
  $('#panel').innerHTML=p;
  markLessonButtons();
}
// Keep a marked note in view: a bad example's change may sit past the visible width of the staff.
function scrollToMark(svg){
  const r=svg.querySelector('rect.t-sel'),box=svg.parentElement;if(!r||!box)return;
  const k=svg.getBoundingClientRect().width/((svg.viewBox&&svg.viewBox.baseVal&&svg.viewBox.baseVal.width)||1);
  const x=(+r.getAttribute('x'))*k;
  if(x<box.scrollLeft+40||x>box.scrollLeft+box.clientWidth-80)box.scrollLeft=Math.max(0,x-box.clientWidth/3);
}
/* ---- guided task: the practice screen opened step by step ---- */
function guidedSteps(){
  const n=cf().length,ok=s=>editable(s);
  return {cadence:curS.filter(s=>ok(s)&&s.m>=n-2),opening:curS.filter(s=>ok(s)&&s.m===0),
    climax:curS.filter(s=>ok(s)&&s.m>0&&s.m<n-2),rest:curS.filter(s=>ok(s)&&s.m>0&&s.m<n-2)};
}
function guidedApply(){
  const f=state.fill,gs=guidedSteps(),open=new Set();
  GLs.GUIDED_STEPS.slice(0,f.guided.idx+1).forEach(st=>gs[st.kind].forEach(s=>open.add(skey(s))));
  const cur=gs[GLs.GUIDED_STEPS[f.guided.idx].kind];
  f.blanks=cur.map(skey);f.locked=new Set(curS.filter(s=>editable(s)&&!open.has(skey(s))).map(skey));
  const first=cur.find(s=>!curV[s.i]&&!s.optRest)||cur[0];if(first)state.sel=first.i;
}
function guidedDone(r){
  const f=state.fill,st=GLs.GUIDED_STEPS[f.guided.idx],slots=guidedSteps()[st.kind],idx=new Set(slots.map(s=>s.i));
  const errHere=r.issues.some(x=>x.lv==='err'&&x.cols.some(c=>idx.has(c)));
  if(st.kind==='climax')return slots.some(s=>curV[s.i])&&!errHere;
  if(st.kind==='rest')return r.complete&&!r.issues.some(x=>x.lv==='err');
  return slots.every(s=>curV[s.i]||s.optRest)&&!errHere;
}
function guidedBox(r){
  const f=state.fill,k=f.guided.idx,st=GLs.GUIDED_STEPS[k],last=k===GLs.GUIDED_STEPS.length-1,done=guidedDone(r);
  const filledMid=st.kind==='climax'?guidedSteps().climax.filter(s=>curV[s.i]):[];
  let h=`<div class="fillbox"><span class="k">書いてみる · ${SPECIES[state.sp].name} · 手順 ${k+1}/4</span><p><b>${esc(st.title)}</b> ${esc(st.text)}</p>`;
  if(st.kind==='climax'&&filledMid.length)h+=`<p class="muted">置いた音のうち最も高い音: ${nameOf(filledMid.map(s=>curV[s.i]).sort((a,b)=>midi(b)-midi(a))[0])}</p>`;
  h+=`<div class="btnrow"><button class="btn primary" type="button" id="gdNext"${done?'':' disabled'}>${last?'完成':'次へ'}</button><button class="btn" type="button" id="gdQuit">やめる</button></div>`;
  if(!done)h+=`<p class="muted">${st.kind==='rest'?'すべての音を入れ、誤りをなくすと完成です。':st.kind==='climax'?'途中の小節に1音置くと次へ進めます(誤りがないこと)。':'点線の枠をすべて埋め、誤りをなくすと次へ進めます。'}</p>`;
  return h+'</div>';
}
function startGuided(sp){
  const g=GLs.LESSONS[sp].guided;if(state.playing)stopPlayback();
  saveDraft();
  const stash={sp:state.sp,mode:state.mode,above:state.above,snap:snapshot(),hist:state.hist,future:state.future,example:state.example,compare:state.compare};
  state.sp=sp;state.mode=g.mode;state.above=g.above;state.cp={};state.rhythm=[];state.ties=[];
  state.hist=[];state.future=[];state.compare=null;state.example=false;state.focus=[];state.checkedSig=null;state.sel=0;
  state.view='practice';refreshCfSelect();refreshSlots();
  state.fill={guided:{sp,idx:0},blanks:[],locked:new Set(),answer:null,checkedSig:null,result:null,stash};
  guidedApply();render();toast('手順1: 最後の2小節から書きます。');
}
function guidedNext(){
  const f=state.fill;if(!f||!f.guided||!guidedDone(lastR))return;
  if(f.guided.idx<GLs.GUIDED_STEPS.length-1){f.guided.idx++;guidedApply();render();toast(`手順${f.guided.idx+1}: ${GLs.GUIDED_STEPS[f.guided.idx].title}`);return;}
  state.fill=null;saveDraft();render();toast('完成です。ここからは通常の練習画面です。保存して記録に残せます。');
}

/* ================= render ================= */
function drawMbar(r){
  const b=$('#mbar');
  if(state.view==='history'||state.view==='drill'||state.view==='learn'){b.hidden=true;return;}
  b.hidden=false;
  if(state.view==='review'){b.innerHTML=`<span>復習:${review?RULES[review.rule]:'問題を作っています…'}</span><span>操作へ ↓</span>`;return;}
  const {e,w}=scoreOf(r);
  const left=!curV.some(Boolean)?`まだ音がありません · 未入力 ${r.missing}音`:!showJudg()?`答え合わせ前${r.complete?'':` · 未入力 ${r.missing}音`}`:(!e&&!w?`<span class="good">${r.complete?'規則違反なし':'いまのところ違反なし'}</span>`:`<span class="e">誤り ${e}</span> · <span class="w">注意 ${w}</span>`)+(r.complete||!showJudg()?'':` · 未入力 ${r.missing}`);
  b.innerHTML=`<span>${left}</span><span>指摘を見る ↓</span>`;
}
function render(){
  if(lessonPlay&&(state.view!=='learn'||!lessonPlay.key.startsWith(lessonPage()))){endLessonPlay();stopAll();}
  if(state.compare&&state.compare.key!==cmpKey())state.compare=null;
  refreshSlots();
  const r=judgeNow(ctx());lastR=r;const v=state.view;
  document.querySelectorAll('[data-show]').forEach(el=>{el.hidden=!el.dataset.show.split(' ').includes(v);});
  // 版だけで使うもの(data-ed-only)と、調性版で隠すタブ(学ぶ・ドリル・復習)
  document.querySelectorAll('[data-ed-only]').forEach(el=>{if(el.dataset.edOnly!==state.edition)el.hidden=true;else if(!el.dataset.show)el.hidden=false;});
  document.querySelectorAll('.tabs [data-view]').forEach(b=>{b.hidden=tonal()&&!['practice','history'].includes(b.dataset.view);});
  document.querySelectorAll('#edSeg [data-ed]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.ed===state.edition));
  {const vs=$('#voiceSel').options,[a,b]=tonal()?['バスのみ','ソプラノのみ']:['定旋律のみ','対旋律のみ'];vs[1].textContent=a;vs[2].textContent=b;}
  if(tonal())drawTaskSel();
  document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-selected',b.dataset.view===v));
  {const pk=presetOf(state.levels);$('#rulesBtn').textContent=(tonal()?'調性版の規則':`${SPECIES[state.sp].name}の規則`)+(pk==='fux'||pk==='tonal'?'':` · ${presetName(state.levels)}`);}
  drawMbar(r);
  if(v==='history'){drawHistory();return;}
  if(v==='drill'){drawDrill();return;}
  if(v==='learn'){drawLearn();return;}
  drawStaff(r);drawEditor(r);
  if(drawer==='rules')drawRules();
  if(drawer==='cf')drawCfTools();
  if(v==='review')drawReviewPanel(r);else drawPracticePanel(r);
  $('#playBtn').textContent=state.playing?'■ 停止':'▶ 再生';
  $('#undoBtn').disabled=!state.hist.length;$('#redoBtn').disabled=!state.future.length;
  const cb=$('#cmpBtn');cb.setAttribute('aria-pressed',!!state.compare);cb.disabled=busy.cmp;cb.classList.toggle('busy',busy.cmp);
  cb.textContent=busy.cmp?'解答例を探しています…':state.compare?'比べるのをやめる':'解答例と比べる';
  const qg=$('#quickGen');qg.disabled=busy.gen;qg.textContent=busy.gen?'作っています…':'新しい定旋律';
  const gb=$('#genBtn');gb.disabled=busy.gen;gb.textContent=busy.gen?'作っています…':'生成する';
  $('#posAbove').setAttribute('aria-pressed',state.above);$('#posBelow').setAttribute('aria-pressed',!state.above);
  document.querySelectorAll('#spSeg button').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.sp===state.sp));
  sel.disabled=!!state.fill;$('#fillBtn').textContent=busy.fill?'作っています…':state.fill?'穴埋め中':'穴埋め';$('#fillBtn').setAttribute('aria-pressed',!!state.fill);
  $('#cfSel').value=state.mode;$('#hintChk').checked=state.hints;$('#fbSel').value=state.fb;$('#ivSel').value=state.ivMode;
}

/* ================= save / history / review ================= */
function recordStats(r){
  const seen={};r.issues.forEach(x=>{if(seen[x.id])return;seen[x.id]=1;
    const st=stats(),s=st[x.id]||(st[x.id]={n:0,nw:0,r:0,w:0});if(x.lv==='err')s.n++;else s.nw++;s.sp=state.sp;s.t=Date.now();});
}
function saveAnswer(){
  const r=lastR;if(!Object.keys(state.cp).length){toast('保存する音がまだありません。');return;}
  const {e,w,g}=scoreOf(r),snap=snapshot();
  const last=hist().find(x=>x.key===dkey());
  if(last&&JSON.stringify({cp:last.cp,rhythm:last.rhythm,ties:last.ties})===JSON.stringify(snap)){last.t=Date.now();persist();toast('同じ解答がすでに保存されています(日時を更新しました)。');return;}
  const id=Date.now().toString(36)+Math.random().toString(36).slice(2,6);
  if(tonal()){tstore.history.unshift({id,t:Date.now(),key:dkey(),sp:state.sp,task:curTask().id,cp:snap.cp,rhythm:snap.rhythm,ties:snap.ties,
    preset:presetName(state.levels),pts:g.total,pass:g.pass,errs:e,warns:w,complete:r.complete});
    if(tstore.history.length>300)tstore.history.length=300;
    recordStats(r);tdirty=true;persist();toast('保存しました。「記録」タブで見返せます。');return;}
  store.history.unshift({id,t:Date.now(),key:dkey(),sp:state.sp,mode:state.mode,label:(cfEntry(state.mode)||{short:''}).short,cfNotes:cf().map(noteStr).join(' '),above:state.above,
    cp:snap.cp,rhythm:snap.rhythm,ties:snap.ties,preset:presetName(state.levels),pts:g.total,pass:g.pass,errs:e,warns:w,complete:r.complete});
  if(store.history.length>300)store.history.length=300;
  recordStats(r);
  persist();toast('保存しました。「記録」タブで見返せます。');
}
function openHistory(id){
  if(state.fill)quitFill();
  const e=hist().find(x=>x.id===id);if(!e)return;
  leaveReview();
  if(tonal()){state.sp=e.sp;state.task=e.task;syncSel(curTask());}else{
  if(!cfEntry(e.mode)){
    if(!e.cfNotes){toast('この解答の定旋律は削除されているため開けません。');return;}
    store.cfs.push({id:e.mode,kind:'user',label:e.label||'復元した定旋律',notes:e.cfNotes,t:Date.now()});refreshCfSelect();
  }
  state.sp=e.sp;state.mode=e.mode;state.above=e.above;}
  state.cp=JSON.parse(JSON.stringify(e.cp));state.rhythm=(e.rhythm||[]).slice();state.ties=(e.ties||[]).slice();
  state.hist=[];state.future=[];state.focus=[];state.example=false;state.compare=null;state.checkedSig=null;state.sel=0;state.view='practice';saveDraft();
  toast('記録の解答を開きました。');
}
// Opening a record replaces the draft kept for the same species, cantus firmus and voice position.
function openConflict(id){
  const e=hist().find(x=>x.id===id);if(!e)return false;const d=drafts()[e.key];
  if(!d||!d.cp||!Object.keys(d.cp).length)return false;
  return JSON.stringify({cp:d.cp,rhythm:d.rhythm||[],ties:d.ties||[]})!==JSON.stringify({cp:e.cp,rhythm:e.rhythm||[],ties:e.ties||[]});
}
function pickRule(exclude){
  const rows=weakRows().filter(x=>INJECT[x.id]&&x.p>0&&x.id!==exclude).slice(0,4).map(x=>x.id);
  const pool=rows.length?rows:['parallel','hidden','dissonance','leading','leapAug','weakdis','susp','unison'].filter(x=>x!==exclude);
  return pool[Math.floor(Math.random()*pool.length)];
}
let reviewToken=0;
async function startReview(rule){
  if(state.playing)stopPlayback();
  if(state.view!=='review'){stash={sp:state.sp,mode:state.mode,above:state.above,snap:snapshot(),sel:state.sel,hist:state.hist,future:state.future,example:state.example,compare:state.compare};}
  state.view='review';const no=review?review.no+1:1,prevRule=review?review.rule:null;review=null;render();
  const token=++reviewToken;
  let q=null,r=rule||pickRule(prevRule);
  for(let k=0;k<4&&!q;k++){
    try{q=await task('question',{rule:r,prefSp:store.stats[r]&&store.stats[r].sp},'review');}catch(e){q=null;}
    if(token!==reviewToken||state.view!=='review')return;
    if(!q)r=pickRule(r);
  }
  if(!q){toast('問題を作れませんでした。もう一度「次の問題」を押してください。');review={rule:r,sp:1,label:'',above:true,no,result:null,answer:null,target:[]};render();return;}
  q.no=no;review=q;state.sp=q.sp;state.cfTemp=q.cf;state.above=q.above;applySnap({cp:q.cp,rhythm:q.rhythm,ties:q.ties});
  state.hist=[];state.future=[];state.focus=[];state.example=false;state.compare=null;state.sel=0;toastMsg='';render();
}
function leaveReview(){
  if(state.view!=='review')return;if(state.playing)stopPlayback();reviewToken++;
  review=null;state.cfTemp=null;
  if(stash){state.sp=stash.sp;state.mode=stash.mode;state.above=stash.above;applySnap(stash.snap);state.sel=stash.sel;state.hist=stash.hist;state.future=stash.future||[];state.example=stash.example;state.compare=stash.compare||null;}
  stash=null;state.view='practice';state.focus=[];
}
function checkReview(){
  if(!review||!review.answer)return;const r=lastR;
  const targetLeft=r.issues.some(x=>x.id===review.rule),errs=r.issues.filter(x=>x.lv==='err').length;
  const ok=!targetLeft&&!errs&&r.complete;
  if(!review.checked){review.checked=true;const s=store.stats[review.rule]||(store.stats[review.rule]={n:0,nw:0,r:0,w:0});if(ok)s.r++;else s.w++;s.sp=review.sp;persist();}
  review.result={ok,targetLeft,complete:r.complete};render();
}

/* ================= compare with a model answer ================= */
async function requestCompare(){
  if(busy.cmp)return;busy.cmp=true;render();
  const key=cmpKey();
  let sol=null;try{sol=await task('solve',{sp:state.sp,cf:cf(),above:state.above,rhythm:state.rhythm,ties:state.ties,ms:2500});}catch(e){sol=null;}
  busy.cmp=false;
  if(key!==cmpKey()){render();return;}
  if(!sol){toast('解答例が見つかりませんでした。もう一度押すか、リズムやタイを変えてみてください。');return;}
  state.compare={key,cp:sol};render();
}

/* ================= cantus firmus management ================= */
function addCF(kind,notes){
  store.cfSeq=(store.cfSeq||0)+1;const md=modeOf(notes);
  const mname=md?MODES[md].name:`${nameOf(notes[notes.length-1]).replace(/\d/,'')}終止`;
  const id=(kind==='gen'?'g':'u')+Date.now().toString(36)+Math.random().toString(36).slice(2,5);
  store.cfs.push({id,kind,label:`${kind==='gen'?'生成':'自作'}${store.cfSeq} · ${mname} · ${notes.length}音`,notes:notes.map(noteStr).join(' '),t:Date.now()});
  const gens=store.cfs.filter(x=>x.kind==='gen');
  if(gens.length>60)removeCF(gens[0].id);
  return id;
}
function removeCF(id){
  store.cfs=store.cfs.filter(x=>x.id!==id);
  for(const k of Object.keys(store.drafts))if(k.includes(`-${id}-`))delete store.drafts[k];
  persist();
}
const sel=$('#cfSel');
function refreshCfSelect(){
  const groups=[['フックスの定旋律',FUX.map(([k])=>cfEntry(k))],['自動生成',store.cfs.filter(x=>x.kind==='gen').slice().reverse().map(x=>cfEntry(x.id))],['自分で入力',store.cfs.filter(x=>x.kind!=='gen').slice().reverse().map(x=>cfEntry(x.id))]];
  sel.innerHTML=groups.filter(g=>g[1].length).map(([t,l])=>`<optgroup label="${t}">${l.map(e=>`<option value="${e.id}">${esc(e.label)}</option>`).join('')}</optgroup>`).join('');
  if(!cfEntry(state.mode))state.mode='dorian';
  sel.value=state.mode;
}
function switchCF(id){if(state.playing)stopPlayback();saveDraft();state.mode=id;loadDraft();saveDraft();refreshCfSelect();render();}
async function generateNew(){
  if(busy.gen)return;busy.gen=true;render();
  const sps=[4,state.sp,1,2,3,5].filter((x,i,a)=>a.indexOf(x)===i);
  let res=null;try{res=await task('genCF',{mode:$('#genMode').value,len:$('#genLen').value,sps,budget:9000});}catch(e){res=null;}
  busy.gen=false;
  if(!res||state.view!=='practice'){if(!res)toast('条件に合う定旋律が見つかりませんでした。もう一度押すか、長さや旋法を変えてください。');else render();return;}
  const id=addCF('gen',res.notes);persist();switchCF(id);
  toast(`新しい定旋律(${MODES[res.mode].name}・${res.notes.length}音)を作りました。第1〜5類のどれでも、対旋律が上でも下でも解答が作れることを確かめてあります。`);
}
let cfMsg='';
async function addCustom(){
  if(busy.custom)return;
  const r=parseCF($('#cfText').value);
  if(r.err){cfMsg=`<p class="cf-err">${esc(r.err)}</p>`;render();return;}
  busy.custom=true;cfMsg='<p class="muted">確かめています…</p>';render();
  const warns=cfIssues(r.notes);
  let solv=true;try{solv=await task('cfSolvable',{notes:r.notes,sps:[1],ms:600});}catch(e){}
  busy.custom=false;
  const id=addCF('user',r.notes);persist();$('#cfText').value='';
  let m=`<p class="cf-ok">追加しました(${r.notes.map(nameOf).join(' ')})。</p>`;
  if(!solv)m+=`<p class="cf-err">この定旋律では、第1類で規則を満たす解答が見つかりませんでした。書くことはできますが、誤りが残る可能性があります。</p>`;
  if(warns.length)m+=`<p class="muted">定旋律として気になる点:</p><ul class="cf-warn">${warns.map(w=>`<li>${esc(w)}</li>`).join('')}</ul>`;
  cfMsg=m;switchCF(id);
}
function drawCfTools(){
  const e=cfEntry(state.mode);if(!e)return;
  const kind={fux:'フックス『Gradus ad Parnassum』の定旋律',gen:'自動生成した定旋律',user:'自分で入力した定旋律'}[e.kind];
  let h=`<h3>選択中の定旋律</h3><p class="cf-cur"><b>${esc(e.label)}</b><br><span class="muted">${kind} · ${e.notes.map(nameOf).join(' ')}</span></p>`;
  if(e.kind!=='fux')h+=`<button class="btn danger" type="button" id="cfDel">${pendingDel==='cf:'+e.id?'本当に削除':'この定旋律を削除'}</button>`;
  $('#cfCur').innerHTML=h;$('#cfMsg').innerHTML=cfMsg;
}

/* ================= export / import ================= */
// 調性版の記録は tonal に入れる(format は 3 のまま。古い版は tonal を読まない)
// DojoUI.backup.make writes the same text as before: {app, format, exported, data, tonal}, one-space indent.
function exportJSON(){return DojoUI.backup.make({app:'gradus',format:3,data:store,extra:{tonal:tstore}});}
function exportFile(){
  const txt=exportJSON();
  DojoUI.backup.save(DojoUI.backup.fileName('gradus-記録'),txt);
  ioMode='export';ioText=txt;ioMsg='ファイルの保存が始まらない場合(Claude上のページなど)は、下のテキストをコピーして保存してください。';render();
}
function importFrom(text){
  // DojoUI.backup.read checks the envelope; its message for unreadable JSON is the one Gradus used.
  const r=DojoUI.backup.read(text,'gradus');
  if(!r.ok&&r.error.code==='json'){ioMsg=r.error.ja;render();return;}
  const o=r.ok?r.raw:null,d=r.ok?r.data:null;
  if(!d||!Array.isArray(d.history||[])){ioMsg='Gradus の記録として読み取れませんでした。';render();return;}
  // 書き出した記録には規則 id(prefs.levels・stats)が入る。format 2 以前の記録は旧 id なので直す
  store={drafts:{},prefs:{},history:[],stats:{},cfs:[],cfSeq:0,drillStats:{},...migrateIds(d)};normStore();
  // 調性版の記録が無い書き出し(調性版より前の版のもの)では、今の調性版の記録を残す
  const hadT=isObj(o.tonal);if(hadT){tstore={drafts:{},prefs:{},history:[],stats:{},...o.tonal};normTStore();tdirty=true;}
  const ed=store.prefs.edition==='tonal'?'tonal':'strict';strictKeep=null;state.edition='strict';
  persistNow();
  ioMode=null;ioText='';ioMsg='';pendingDel=null;
  applyPrefs(store.prefs);if(ed==='tonal')setEdition('tonal',true);
  refreshCfSelect();loadDraft();toast(`記録を読み込みました(保存した解答 ${store.history.length}件${hadT?`、調性版 ${tstore.history.length}件`:''})。`);
}

// Used at start-up and after an import, so an imported record brings its settings along (MIDI stays as it is).
function applyPrefs(pf){
  state.sp=SPECIES[pf.sp]?pf.sp:1;state.mode=cfEntry(pf.mode)?pf.mode:'dorian';state.above=pf.above!==false;
  state.hints=pf.hint===true;state.zoom=ZOOMS.includes(pf.zoom)?pf.zoom:1;$('#zoomSel').value=String(state.zoom);state.levels=cleanLevels(pf.levels,'strict');
  state.fb=pf.fb==='check'?'check':'live';state.ivMode=['raw','simple','quality'].includes(pf.ivMode)?pf.ivMode:'raw';
  const tp=+pf.tempo,t=$('#tempo');
  if(tp>=+t.min&&tp<=+t.max){t.value=tp;$('#tempoVal').textContent='♩ = '+tp;}
}

/* ================= MIDI keyboard (step input) ================= */
// 綴り: 白鍵は幹音、黒鍵は C♯・E♭・F♯・G♯・B♭(厳格対位法で使う変化音は導音の♯とB♭がほとんどのため)
const MIDI_SPELL=[[0,0],[0,1],[1,0],[2,-1],[2,0],[3,0],[3,1],[4,0],[4,1],[5,0],[6,-1],[6,0]];
function midiToNote(m){const [L,a]=MIDI_SPELL[m%12];return {s:(Math.floor(m/12)-1)*7+L,a};}
// Web MIDI is DojoUI.input (QUEUE T104, ui INPUT.md 4): only its 'on' is used, a note is written where the
// selection is; 'off' is ignored. No PC keys (the arrows and letters edit the score). The spelling stays MIDI_SPELL.
const noteInput=DojoUI.input.create({pc:false});
let midiOn=false;
noteInput.onNote(ev=>{if(ev.type==='on')midiNote(ev.midi);else releaseHeld(ev.midi);});
noteInput.midi.onChange(st=>{midiOn=st.state==='ready'||st.state==='no-device';updMidi();});
function midiNote(m){
  if(!midiOn||state.view==='history'||state.view==='learn'||state.view==='drill'||state.playing||drawer)return;
  const note=midiToNote(m);
  if(note.s<SMIN+1||note.s>SMAX){toast(`${nameOf(note)}は五線に表示できる範囲の外です。`);return;}
  const i=state.sel;ensureAudio();
  // Move to the next free slot after the note is played and before the one redraw
  const next=()=>{const L=state.fill?editList().filter(x=>!state.fill.locked.has(skey(curS[x]))):editList();
    const j=L.find(x=>x>i);if(j!=null){state.sel=j;state.focus=[];return true;}return false;};
  if(!setNote(i,note,m,next)&&next())render();
}
async function midiEnable(auto){
  const st=await noteInput.midi.enable({auto});
  if(st.state==='off'||st.state==='denied'){
    if(!auto)toast('MIDI機器へのアクセスが許可されませんでした。ブラウザのサイト設定で「MIDIデバイス」を許可してください。Claude上のページでは使えないため、公開したアプリ版をChromeかEdgeで開いてください。');
    return;}
  savePrefs();
  if(!auto){const ins=st.inputs;
    toast(ins.length?`MIDI鍵盤(${ins.map(i=>i.name||'名称不明').join('、')})を使えます。押した音が選択中の位置に入り、次の位置へ進みます。`:'MIDI入力をオンにしました。鍵盤をつなぐと自動で使えるようになります。');}
}
function midiDisable(){noteInput.midi.disable();savePrefs();toast('MIDI鍵盤の入力をオフにしました。');}
function updMidi(){
  const b=$('#midiBtn'),ins=noteInput.midi.status().inputs;
  b.setAttribute('aria-pressed',midiOn);b.classList.toggle('nodev',midiOn&&!ins.length);
  b.textContent=!midiOn?'MIDI鍵盤を使う':ins.length?`MIDI: ${ins[0].name||'鍵盤'}${ins.length>1?` ほか${ins.length-1}台`:''}`:'MIDI: 鍵盤が未接続';
  b.title=midiOn?'クリックでMIDI入力をオフにします':'MIDI鍵盤から音を入力します(Chrome・Edge)';
  $('#midiHelp').hidden=!midiOn;
}

/* ================= clefs ================= */
// 音部記号は文字(Noto Music)で描く。大きさと位置は、文字の外枠ではなく記号の実際の形(インクの範囲)を測って合わせる。
// 目標: ト音記号 = 第5線の約1.75間上〜第1線の約1.5間下、ヘ音記号 = 第5線のわずか上〜第2線の少し下(点はF線をはさむ)。
const CLEF_FONT='"Noto Music","Bravura Text","Segoe UI Symbol","Apple Symbols",serif';
function measureClefs(){
  let ctx=null;try{ctx=document.createElement('canvas').getContext('2d');}catch(e){}
  if(!ctx)return null;
  ctx.font=`100px ${CLEF_FONT}`;
  const yT=s=>TOP+(SMAX-s)*H, yB=s=>TOP+(SMAX-s)*H+GAP; // ト音譜表・ヘ音譜表それぞれの連続座標
  const fit={};
  for(const[k,ch,top,bot,left]of[['t','\u{1D11E}',yT(41.6),yT(27.0),20],['b','\u{1D122}',yB(26.3),yB(20.5),22]]){
    const m=ctx.measureText(ch),asc=m.actualBoundingBoxAscent,desc=m.actualBoundingBoxDescent,l=m.actualBoundingBoxLeft||0;
    if(!(asc+desc>1)){fit[k]=null;continue;}
    const sc=(bot-top)/(asc+desc);
    fit[k]={sc,tx:left+l*sc,ty:top+asc*sc};
  }
  return fit;
}

/* ================= events ================= */
const svgEl=$('#staff');
function ptLegacy(e){
  const bb=svgEl.getBoundingClientRect(),x=e.clientX-bb.left,yy=e.clientY-bb.top,{MW}=SPECIES[state.sp],m=Math.floor((x-LEFT)/MW);
  if(m<0||m>=cf().length||yy<TOP-16||yy>NOTE_BOTTOM+8)return null;
  const q=(x-LEFT-m*MW)/MW*4;let sl=curS.find(s=>s.m===m&&q>=s.b&&q<s.b+s.dur);
  if(!sl)return null;if(sl.tiedFrom!=null)sl=curS[sl.tiedFrom];if(sl.rest)return null;
  const[lo,hi]=vrange();return {i:sl.i,s:Math.max(lo,Math.min(hi,stepAt(yy)))};
}
function ptVF(e){
  const bb=svgEl.getBoundingClientRect(),k=geo.W/bb.width,x=(e.clientX-bb.left)*k,yy=(e.clientY-bb.top)*k;
  if(yy<geo.top-40||yy>geo.bottom+20)return null;
  let i=curS.findIndex((s,j)=>x>=geo.slotL[j]&&x<geo.slotR[j]);if(i<0)return null;
  let sl=curS[i];if(sl.tiedFrom!=null)sl=curS[sl.tiedFrom];if(sl.rest)return null;
  const st=cpSt(),s0=DojoEngrave.stepAt(st,yy);
  const[lo,hi]=vrange();return {i:sl.i,s:Math.max(lo,Math.min(hi,s0))};
}
function pt(e){return geo?ptVF(e):ptLegacy(e);}
staffBox().addEventListener('scroll',syncMiniFrame,{passive:true});
$('#miniMap').addEventListener('click',e=>{const b=e.target.closest('[data-mm]');if(!b||!geo)return;
  const m=+b.dataset.mm,box=staffBox();box.scrollLeft=Math.max(0,(m===0?0:geo.measX[m])*mainSc()-16);
  // Select the first editable note of that bar so the next render keeps the view there.
  const j=curS.findIndex(s=>s.m===m&&editable(s));if(j>=0&&state.view==='practice'){state.sel=j;render();}else syncMiniFrame();});
$('#zoomSel').addEventListener('change',e=>{const z=+e.target.value;state.zoom=ZOOMS.includes(z)?z:1;savePrefs();render();});
addEventListener('resize',()=>{if(geo&&Math.abs(calcFit(geo.W)-vfFit)>0.01){render();return;}drawMiniMap();followStaff();});
// The staff's width changes once the music fonts load, which can make it start (or stop) overflowing.
if(window.ResizeObserver)new ResizeObserver(()=>{drawMiniMap();}).observe(svgEl);
matchMedia('(max-width:1080px)').addEventListener('change',()=>render());
svgEl.addEventListener('pointermove',e=>{const g=$('#ghost');if(!g)return;if(e.pointerType!=='mouse'){g.innerHTML='';return;}
  const p=pt(e);if(!p||(curV[p.i]&&curV[p.i].s===p.s)){g.innerHTML='';return;}
  g.innerHTML=geo?headSVG({s:p.s,a:defA(p.s)},geo.slotX[p.i],'ghost'):noteSVG({s:p.s,a:defA(p.s)},curS[p.i].x,'ghost',curS[p.i].dur,state.above?'up':'down');});
svgEl.addEventListener('pointerleave',()=>{const g=$('#ghost');if(g)g.innerHTML='';});
svgEl.addEventListener('click',e=>{const p=pt(e);if(!p)return;ensureAudio();state.sel=p.i;
  const cur=curV[p.i];if(cur&&cur.s===p.s){state.focus=[];render();playSlot(p.i);return;}
  setNote(p.i,{s:p.s,a:defA(p.s)});});
function setAcc(a){const cur=curV[state.sel];if(!cur||cur.a===a)return;setNote(state.sel,{s:cur.s,a});}
function moveNote(dir){const i=state.sel,cur=curV[i],[lo,hi]=vrange(),c=cf()[curS[i].m];
  const s0=cur?cur.s+dir:tonal()?c.s+14:(state.above?c.s+2:c.s-5),s=Math.max(lo,Math.min(hi,s0));setNote(i,{s,a:defA(s)});}
function selStep(dir){const L=editList();const j=dir>0?L.find(x=>x>state.sel):[...L].reverse().find(x=>x<state.sel);
  if(j!=null){state.sel=j;state.focus=[];render();}}
document.querySelectorAll('[data-act]').forEach(b=>b.addEventListener('click',()=>{ensureAudio();const a=b.dataset.act;
  if(a==='prev')selStep(-1);else if(a==='next')selStep(1);else if(a==='up')moveNote(1);else if(a==='down')moveNote(-1);
  else if(a==='sharp')setAcc(1);else if(a==='flat')setAcc(-1);else if(a==='natural')setAcc(0);else if(a==='del')setNote(state.sel,null,false);}));
$('#edExtra').addEventListener('click',e=>{
  if(state.fill){toast('穴埋め中はリズムやタイを変えられません。');return;}
  const t=e.target.closest('[data-tie]'),p=e.target.closest('[data-pat]');
  if(t){const m=+t.dataset.tie,ties=state.ties.slice();ties[m]=ties[m]===false?true:false;restructure(state.rhythm.slice(),ties);}
  if(p&&!p.disabled){const m=curS[state.sel].m,rh=state.rhythm.slice();if(rh[m]===p.dataset.pat)return;rh[m]=p.dataset.pat;restructure(rh,state.ties.slice());}
});
$('#panel').addEventListener('click',e=>{
  const ch=e.target.closest('[data-ch]');if(ch){answerDrill(+ch.dataset.ch);return;}
  if(e.target.id==='drNext'){newDrill();return;}
  if(e.target.id==='fillCheck'){checkFill();return;}
  if(e.target.id==='gdNext'){guidedNext();return;}
  if(e.target.id==='gdQuit'){quitFill();state.view='learn';render();toast('書いてみるをやめて、元の練習に戻しました。');return;}
  if(e.target.id==='lnPractice'){saveDraft();state.sp=learn.sp;loadDraft();state.view='practice';render();return;}
  if(e.target.id==='fillHint'){hintFill();return;}
  if(e.target.id==='fillQuit'){quitFill();render();toast('穴埋めをやめて、元の解答に戻しました。');return;}
  if(e.target.id==='drReplay'){playSnippet();return;}
  const xb=e.target.closest('[data-xissue]');
  if(xb&&crossCache){const it=crossCache.other.issues[+xb.dataset.xissue];if(!it)return;state.focus=it.cols.slice();drawStaff(lastR);ensureAudio();playCols(it.cols);return;}
  const b=e.target.closest('[data-issue]');
  if(b&&lastR){const it=lastR.issues[+b.dataset.issue];if(!it)return;state.sel=curS[it.cols[0]].tiedFrom!=null?curS[it.cols[0]].tiedFrom:it.cols[0];render();state.focus=it.cols.slice();drawStaff(lastR);ensureAudio();playCols(it.cols);
    if(window.matchMedia('(max-width:1080px)').matches)$('.staff-card').scrollIntoView({behavior:'smooth',block:'start'});return;}
  const rv=e.target.closest('[data-review]');if(rv){startReview(rv.dataset.review);return;}
  const id=e.target.id;
  if(id==='saveBtn')saveAnswer();
  else if(id==='crossBtn'){state.cross=!state.cross;render();}
  else if(id==='mxBtn'){if(mx.mode){mx.mode=null;mx.choice=null;mx.msg='';render();}else mxExport();}
  else if(id==='mxExp')mxExport();
  else if(id==='mxImp'){mx.mode='import';mx.msg='';mx.choice=null;render();}
  else if(id==='mxGo'){mx.inXml=$('#mxInXml').value;mx.inInfo=$('#mxInInfo').value;if(!mx.inXml.trim()){mx.msg='読み込む MusicXML がありません。';render();return;}mxImport();}
  else if(e.target.dataset.mxsp){mxImport(+e.target.dataset.mxsp);}
  else if(e.target.dataset.mxsave){const x=e.target.dataset.mxsave==='xml';if(!download(x?mx.base+'.musicxml':mx.base+'.gradus.json',x?mx.xml:mx.info,x?'application/vnd.recordare.musicxml+xml':'application/json'))toast('保存できませんでした。テキストをコピーしてください。');}
  else if(e.target.dataset.mxcopy){const ta=$('#'+e.target.dataset.mxcopy);if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(ta.value).then(()=>toast('コピーしました。'),()=>{ta.select();});else ta.select();}
  else if(id==='checkBtn'){state.checkedSig=sig();render();}
  else if(id==='cmpPlay'&&state.compare)playAll(valsOf(curS,state.compare.cp));
  else if(id==='cmpMine')playAll();
  else if(id==='cmpAnother'){state.compare=null;requestCompare();}
  else if(id==='cmpAdopt'&&state.compare){const sn=snapshot();sn.cp=JSON.parse(JSON.stringify(state.compare.cp));state.compare=null;commit(sn);toast('解答例を採用しました。「元に戻す」で自分の解答に戻れます。');}
  else if(id==='cmpOff'){state.compare=null;render();}
  else if(id==='rvCheck')checkReview();
  else if(id==='rvHint'&&review&&review.target){state.focus=review.target.slice();drawStaff(lastR);ensureAudio();playCols(review.target);}
  else if(id==='rvShow'&&review&&review.answer){if(!review.checked){review.checked=true;const s=store.stats[review.rule]||(store.stats[review.rule]={n:0,nw:0,r:0,w:0});s.w++;persist();}
    state.cp=JSON.parse(JSON.stringify(review.answer));review.result={shown:true};state.focus=[];render();}
  else if(id==='rvNext')startReview();
  else if(id==='rvQuit'){leaveReview();render();}
  else if(id==='goReview')startReview();
  else if(id==='exFile')exportFile();
  else if(id==='exText'){ioMode='export';ioText=exportJSON();ioMsg='';render();}
  else if(id==='exCopy'){const ta=$('#ioText');const done=()=>{ioMsg='コピーしました。';render();};
    if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(ioText).then(done,()=>{ta.select();ioMsg='選択しました。Ctrl+C(⌘+C)でコピーしてください。';});else{ta.select();}}
  else if(id==='imOpen'){ioMode='import';ioText='';ioMsg='';render();}
  else if(id==='imGo'){const t=$('#imText').value.trim();if(!t){ioMsg='読み込むテキストがありません。';render();return;}
    if(pendingDel!=='import'){ioText=t;armDelete('import');return;}importFrom(t);}
  else if(id==='wipe'&&tonal()){if(pendingDel!=='*'){armDelete('*');return;}tstore.history=[];tstore.stats={};tdirty=true;persist();pendingDel=null;toast('調性版の記録(保存した解答・よく間違える規則)を消去しました。');}
  else if(id==='wipe'){if(pendingDel!=='*'){armDelete('*');return;}store.history=[];store.stats={};store.drillStats={};persist();pendingDel=null;toast('記録(保存した解答・よく間違える規則・ドリルの成績)を消去しました。');}
});
$('#panel').addEventListener('change',e=>{
  if(e.target.id==='mxFile'&&e.target.files){
    // 中身が { で始まるものは課題の情報、ほかは MusicXML として読む
    const fs=[...e.target.files];let left=fs.length;
    fs.forEach(f=>{const fr=new FileReader();fr.onload=()=>{const t=String(fr.result||'');if(t.trim().startsWith('{'))mx.inInfo=t;else mx.inXml=t;
      if(--left===0){mx.msg='ファイルを読み込みました。「読み込む」を押してください。';mx.choice=null;render();}};fr.readAsText(f);});
    return;}
  if(e.target.id!=='imFile'||!e.target.files||!e.target.files[0])return;
  const fr=new FileReader();fr.onload=()=>{ioText=String(fr.result||'');ioMsg='ファイルを読み込みました。内容を確かめてから「読み込んで置き換える」を押してください。';render();};fr.readAsText(e.target.files[0]);
});
$('#panel').addEventListener('input',e=>{if(e.target.id==='imText')ioText=e.target.value;if(e.target.id==='mxInXml')mx.inXml=e.target.value;if(e.target.id==='mxInInfo')mx.inInfo=e.target.value;});
$('#drillList').addEventListener('click',e=>{const b=e.target.closest('[data-drill]');if(!b)return;drill.streak=0;newDrill(b.dataset.drill);});
$('#drPlay').addEventListener('click',playSnippet);
$('#histView').addEventListener('click',e=>{
  const o=e.target.closest('[data-hopen]'),d=e.target.closest('[data-hdel]');
  if(o){const id=o.dataset.hopen;
    if(openConflict(id)&&pendingDel!=='open:'+id){armDelete('open:'+id);toast(tonal()?'同じ類・課題の書きかけの解答があります。開くと置き換わります。もう一度押すと開きます。':'同じ類・定旋律・位置の書きかけの解答があります。開くと置き換わります。もう一度押すと開きます。');return;}
    pendingDel=null;openHistory(id);}
  if(d){const id=d.dataset.hdel;if(pendingDel!==id){armDelete(id);return;}if(tonal()){tstore.history=tstore.history.filter(x=>x.id!==id);tdirty=true;}else store.history=store.history.filter(x=>x.id!==id);pendingDel=null;persist();toast('削除しました。');}
});
document.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>{
  const v=b.dataset.view;if(v===state.view)return;
  // Leaving the practice screen ends a fill-in or guided task, so ask once instead of dropping the work silently.
  if(!fillGuard('view:'+v))return;
  if(state.playing)stopPlayback();closeDrawer();
  if(v==='review'){startReview();return;}
  leaveReview();state.view=v;ioMode=null;ioMsg='';render();
  if(v==='drill'&&!drill.q&&!drill.loading)newDrill();}));
$('#lnSp').addEventListener('click',e=>{const b=e.target.closest('[data-lsp]');if(!b)return;learn.sp=+b.dataset.lsp;render();});
$('#lnSec').addEventListener('click',e=>{const b=e.target.closest('[data-lsec]');if(!b)return;learn.sec=b.dataset.lsec;render();});
$('#lnBody').addEventListener('click',e=>{
  const pl=e.target.closest('[data-lplay]');if(pl){toggleLessonPlay(pl.dataset.lplay);return;}
  const fx=e.target.closest('[data-lfix]');if(fx){const k=learn.sp+':'+fx.dataset.lfix;learn.fixed[k]=!learn.fixed[k];endLessonPlay();stopAll();render();return;}
  const nt=e.target.closest('[data-lnote]');if(nt){const [k,j]=nt.dataset.lnote.split(':').map(Number),it=learnSvgs[k];if(!it)return;
    const i=GLs.slotAt(it.b,it.notes[j].at),svg=document.querySelector(`#lnBody svg[data-k="${k}"]`);
    if(i>=0&&svg){drawSnippet(svg,{...it.sc,marks:[i]},true);scrollToMark(svg);const S=it.sc.slots,m=S[i].m;
      playScore({...it.sc,cf:it.sc.cf.slice(m,m+2),slots:S.filter(s=>s.m>=m&&s.m<=m+1).map(s=>({...s,m:s.m-m,tiedFrom:null,tieTo:null})),vals:[]},
        S.map((s,x)=>x).filter(x=>S[x].m>=m&&S[x].m<=m+1).map(x=>it.sc.vals[x]),false);}
    return;}
  if(e.target.id==='lnGuided')startGuided(learn.sp);
});
document.querySelectorAll('[data-drawer]').forEach(b=>b.addEventListener('click',()=>{if(drawer===b.dataset.drawer)closeDrawer();else openDrawer(b.dataset.drawer);}));
$('#drawerClose').addEventListener('click',closeDrawer);
$('#drawerBack').addEventListener('click',closeDrawer);
$('#rulesBody').addEventListener('change',e=>{const t=e.target;
  if(t.id==='lvPreset'&&presets()[t.value]){const p=presets()[t.value];setLevels(p.levels);toast(`判定の基準を「${p.name}」にしました。`);}
  else if(t.dataset.lv)setLevels({...state.levels,[t.dataset.lv]:t.value});});
$('#mbar').addEventListener('click',()=>{$('#panel').scrollIntoView({behavior:'smooth',block:'start'});});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&drawer){closeDrawer();return;}
  if(state.view==='drill'&&!drawer){
    const tg=(document.activeElement&&document.activeElement.tagName)||'';if(['SELECT','INPUT','TEXTAREA'].includes(tg))return;
    if(/^[1-4]$/.test(e.key)){e.preventDefault();answerDrill(+e.key-1);}
    else if(e.key==='Enter'&&drill.answered!=null){e.preventDefault();newDrill();}
    else if(e.key===' '||e.key==='p'){e.preventDefault();playSnippet();}
    return;}
  if(state.view==='history'||state.view==='learn'||drawer)return;
  const tag=(document.activeElement&&document.activeElement.tagName)||'';
  if(['SELECT','INPUT','TEXTAREA'].includes(tag))return;
  if(e.metaKey||e.ctrlKey){const k=e.key.toLowerCase();
    if(k==='z'&&e.shiftKey){e.preventDefault();redo();}else if(k==='z'){e.preventDefault();undo();}else if(k==='y'){e.preventDefault();redo();}
    return;}
  if(tag==='BUTTON'&&(e.key===' '||e.key==='Enter'))return;
  switch(e.key){
    case'ArrowLeft':selStep(-1);break;case'ArrowRight':selStep(1);break;
    case'ArrowUp':ensureAudio();moveNote(1);break;case'ArrowDown':ensureAudio();moveNote(-1);break;
    case'#':case's':setAcc(1);break;case'b':setAcc(-1);break;case'n':setAcc(0);break;
    case'Backspace':case'Delete':setNote(state.sel,null,false);break;
    case' ':playAll();break;case'Enter':ensureAudio();playSlot(state.sel);break;
    default:return;}
  e.preventDefault();
});
const spSeg=$('#spSeg');[1,2,3,4,5].forEach(k=>{const b=document.createElement('button');b.type='button';b.dataset.sp=k;
  b.innerHTML=`<b>${k}</b><small>${SPECIES[k].ratio}</small>`;b.setAttribute('aria-label',`${SPECIES[k].name}(${SPECIES[k].ratio})`);spSeg.appendChild(b);});
spSeg.addEventListener('click',e=>{const b=e.target.closest('[data-sp]');if(!b||+b.dataset.sp===state.sp)return;if(!fillGuard('sp'))return;if(state.playing)stopPlayback();saveDraft();state.sp=+b.dataset.sp;loadDraft();saveDraft();render();});
sel.addEventListener('change',()=>{cfMsg='';switchCF(sel.value);});
$('#quickGen').addEventListener('click',()=>{if(!fillGuard('gen'))return;cfMsg='';generateNew();});
// The drawer's buttons also switch the cantus firmus, so they need the same guard as the task bar while a fill-in is open.
$('#genBtn').addEventListener('click',()=>{if(!fillGuard('gen'))return;cfMsg='';generateNew();});
$('#cfAdd').addEventListener('click',()=>{if(!fillGuard('add'))return;addCustom();});
$('#cfText').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();if(!fillGuard('add'))return;addCustom();}});
$('#paneCf').addEventListener('click',e=>{if(e.target.id!=='cfDel')return;const id=state.mode;
  if(!fillGuard('del'))return;
  if(pendingDel!=='cf:'+id){armDelete('cf:'+id);return;}
  pendingDel=null;removeCF(id);cfMsg='';state.mode='dorian';loadDraft();saveDraft();refreshCfSelect();render();toast('定旋律を削除しました(保存した解答の記録は残ります)。');});
function setPos(ab){if(state.above===ab)return;if(!fillGuard('pos'))return;if(state.playing)stopPlayback();saveDraft();state.above=ab;loadDraft();saveDraft();render();}
$('#posAbove').addEventListener('click',()=>setPos(true));$('#posBelow').addEventListener('click',()=>setPos(false));
$('#edSeg').addEventListener('click',e=>{const b=e.target.closest('[data-ed]');if(b)setEdition(b.dataset.ed);});
/* 調性版の課題の選び方(進行・主音・長短。どれも「ランダム」を選べる。PLAN 2026-11-29)。
 * 値を選ぶとすぐその課題にし、「ランダム」の欄は今の課題の値のまま、「新しい課題」で引き直す。選べない組み合わせの選択肢は使えなくする */
{const opt=(v,t)=>`<option value="${v}">${esc(t)}</option>`,R='ランダム';
  $('#progSel').innerHTML=opt('random',`進行: ${R}`)+T.PROGS.map(p=>opt(p.id,p.name?`${p.name}(${p.minor.split(' ').join('–')})`:T.progLabel(p))).join('');
  $('#rootSel').innerHTML=opt('random',`主音: ${R}`)+T.ROOTS.map((n,k)=>opt(k,'主音 '+n)).join('');
  $('#modeSel').innerHTML=opt('random',`長短: ${R}`)+opt('major','長調')+opt('minor','短調');
  const onSel=(field,v)=>{state.tsel[field]=v==='random'?'random':field==='root'?+v:v;const t=T.pickTask(state.tsel,curTask(),false);if(t)switchTask(t);else{savePrefs();render();}};
  $('#progSel').addEventListener('change',e=>onSel('prog',e.target.value));
  $('#rootSel').addEventListener('change',e=>onSel('root',e.target.value));
  $('#modeSel').addEventListener('change',e=>onSel('mode',e.target.value));
  $('#newTask').addEventListener('click',()=>{const t=T.pickTask(state.tsel,curTask(),true);
    if(!['prog','root','mode'].some(f=>state.tsel[f]==='random'))toast('「ランダム」の欄がありません。進行・主音・長短のどれかを「ランダム」にすると、そこを引き直します。');
    if(t)switchTask(t);});}
$('#playBtn').addEventListener('click',()=>playAll());
$('#tempo').addEventListener('input',e=>{$('#tempoVal').textContent='♩ = '+e.target.value;});
$('#tempo').addEventListener('change',()=>{if(state.view!=='review')savePrefs();});
$('#undoBtn').addEventListener('click',undo);
$('#redoBtn').addEventListener('click',redo);
$('#clearBtn').addEventListener('click',()=>{if(!fillGuard('clear'))return;if(!Object.keys(state.cp).length)return;const sn=snapshot();sn.cp={};state.sel=0;commit(sn);toast('対旋律を消去しました。「元に戻す」で戻せます。');});
$('#hintChk').addEventListener('change',e=>{state.hints=e.target.checked;savePrefs();render();});
$('#fbSel').addEventListener('change',e=>{state.fb=e.target.value;state.checkedSig=null;savePrefs();render();});
$('#ivSel').addEventListener('change',e=>{state.ivMode=e.target.value;savePrefs();render();});
$('#cmpBtn').addEventListener('click',()=>{if(!fillGuard('cmp'))return;if(state.compare){state.compare=null;render();}else requestCompare();});
$('#fillBtn').addEventListener('click',()=>{if(state.fill){toast('穴埋め課題の途中です。右の「やめる」で終われます。');return;}startFill();});

/* ================= boot ================= */
loadStore();loadTStore();
const pf=store.prefs||{};
applyPrefs(pf);
// 版: URL(?ed=tonal、Claude 上のページ向けに #ed=tonal も)があればそれ、無ければ前回の版
{const q=new URLSearchParams(location.search).get('ed'),h=(location.hash.match(/ed=(tonal|strict)/)||[])[1],ed=q||h||pf.edition;
  if(ed==='tonal'){tdirty=true;setEdition('tonal',true);}}
if(noteInput.midi.supported){
  $('#midiBtn').hidden=false;
  $('#midiBtn').addEventListener('click',()=>{if(midiOn)midiDisable();else midiEnable(false);});
  if(pf.midi)midiEnable(true);
}
initWorker();
if(window.GScore)GScore.waitFonts(()=>{GScore.clearCache();render();});
// The score is drawn with colours read from CSS, so redraw when the theme changes (also when the OS
// scheme flips while on 自動).
const rethemed=()=>{if(window.GScore)GScore.clearCache();render();};
DojoUI.menu.init();   // the gear at the top right of the header (holds the colour scheme)
DojoUI.theme.onChange(rethemed);
DojoUI.bindChoice($('#themeSel'),{get:DojoUI.theme.get,set:DojoUI.theme.set,onChange:DojoUI.theme.onChange});
DojoUI.bindChoice($('#timbreSel'),{get:()=>timbre,set:setTimbre});
DojoUI.bindChoice($('#temperSel'),{get:()=>temper,set:setTemper});
// Language: the mechanism only; the app stays in Japanese for now (D53).
DojoUI.i18n.init({key:'dojo.gradus.lang.v1',langs:['ja'],fallback:'ja'});
// ⚙ コード名 (D81・D82, QUEUE T107) after 表示, after i18n.init so its labels are Japanese. A new dim writing changes the names; a font change needs a redraw
// only for the score's SVG names (they carry the glyphs), and so does the fonts' finishing loading.
{const pop=$('#gearMenu .dojo-pop');pop.insertBefore(DojoUI.chordName.section({maj:false}).el,pop.children[1]||null);
 DojoUI.chordName.onChange(()=>{if(tonal())drawTaskSel();if(window.GScore)GScore.clearCache();render();});}
refreshCfSelect();
loadDraft();
clefFit=measureClefs();render();
const refit=()=>{clefFit=measureClefs();render();};
if(document.fonts){document.fonts.load('100px "Noto Music"','\u{1D11E}\u{1D122}').then(refit,()=>{});document.fonts.ready.then(refit);}
})();
