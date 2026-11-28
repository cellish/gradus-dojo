/* Gradus 対位法ドリル — exchange.js
 * 解答の MusicXML の書き出し・読み込み(docs/DESIGN.md 4.5、QUEUE T33)。純粋な計算部(DOM・localStorage・画面の状態に触れない)。
 * 楽譜データ ⇔ MusicXML は書法コアの musicxml.js(toMusicXML・fromMusicXML)。GR の形 ⇔ 楽譜データは engine.js(toScore・fromScore)と
 * tonal.js(調性版の toScore。声部 S・B、調・和音つき)。
 * MusicXML には課題の役割・版・類を書かない(D09)。代わりに「課題の情報」の JSON(.gradus.json)を一緒に出す:
 *   {app:'gradus', kind:'task', format:1, ed:'strict-2v'|'tonal-2v', sp, rhythm, ties, given:'cf'|'bass', above,
 *    taskId?, key?, chords?(調性版), cf?(厳格版の定旋律の音名), title}
 * 読み込み: 課題の情報があれば類・版・与えた声部をそこから。無ければ、<harmony>(和音)があれば調性版、無ければ厳格版とし、
 *   類は fromScore の「音の並びに合う類の一覧」から。2つ以上なら needChoice を返して、利用者に選ばせる(黙って決めない)。
 * ブラウザでは engine.js・tonal.js と書法コアの musicxml.js の後に読み込む。globalThis.GX、Node では module.exports。
 */
(function(root){
'use strict';
const CORE='../vendor/dojo-shared/core/';
const isNode=typeof module!=='undefined'&&module.exports&&typeof require!=='undefined'&&!(root.DojoCore&&root.DojoCore.toMusicXML);
const GE=root.GE||(isNode?require('./engine.js'):null);
const GT=root.GT||(isNode?require('./tonal.js'):null);
const DC=isNode?require(CORE+'src/musicxml.js'):root.DojoCore;
if(!GE||!GT||!DC||!DC.toMusicXML)throw new Error('exchange.js は engine.js・tonal.js と書法コアの musicxml.js の後に読み込む');

const ED={strict:'strict-2v',tonal:'tonal-2v'};
const isObj=o=>!!o&&typeof o==='object'&&!Array.isArray(o);

/* a = {ed:'strict'|'tonal', sp, cp, rhythm, ties, task?(課題 id。調性版), cf?(厳格版の定旋律 [{s,a}]), above?, title?}
 * → {xml, info, unentered(休符として書いた未入力の音の数), warnings} */
function exportAnswer(a){
  const g={sp:a.sp,cp:a.cp||{},rhythm:a.rhythm||[],ties:a.ties||[]};
  let sc,info;
  if(a.ed==='tonal'){
    const t=GT.taskById(a.task);if(!t)throw new Error(`課題が無い: ${a.task}`);
    sc=GT.toScore(t,g);
    info={app:'gradus',kind:'task',format:1,ed:ED.tonal,sp:a.sp,rhythm:g.rhythm,ties:g.ties,given:'bass',above:true,taskId:t.id,key:t.key,chords:t.chords,title:GT.label(t)};
  }else{
    sc=GE.toScore(Object.assign(g,{cf:a.cf,above:a.above}));
    if(a.title)sc.meta.title=a.title;
    info={app:'gradus',kind:'task',format:1,ed:ED.strict,sp:a.sp,rhythm:g.rhythm,ties:g.ties,given:'cf',above:!!a.above,cf:a.cf.map(GE.noteStr).join(' '),title:a.title||''};
  }
  const ans=sc.parts.find(p=>p.role==='answer');
  const unentered=ans.events.filter(e=>e.pitches===null&&!e.tieFrom).length;   // タイで続く側は同じ音
  const out=DC.toMusicXML(sc);
  return {xml:out.xml,info,unentered,warnings:out.warnings};
}

// 課題の情報の検査。読めなければ例外
function parseInfo(text){
  let o;try{o=JSON.parse(text);}catch(e){throw new Error('課題の情報(.gradus.json)を JSON として読めません。');}
  if(!isObj(o)||o.app!=='gradus'||o.kind!=='task')throw new Error('Gradus の課題の情報(.gradus.json)ではありません。');
  if(![ED.strict,ED.tonal].includes(o.ed)||!GE.SPECIES[o.sp])throw new Error('課題の情報の版か類が読めません。');
  if(o.ed===ED.tonal&&!GT.taskById(o.taskId))throw new Error(`課題の情報の課題(${o.taskId})が、この版の課題集にありません。`);
  if(o.ed===ED.tonal)o.taskId=GT.taskById(o.taskId).id;   // 今までの id(t-c-1 など)は新しい id に読み替える
  return o;
}
const wholeBars=p=>p.events.length>0&&p.events.every((e,m)=>e.t[0]===m*4*e.t[1]&&e.dur[0]===4*e.dur[1]&&e.pitches&&e.pitches.length===1);
const notesOf=p=>p.events.map(e=>GE.noteStr({s:e.pitches[0].step,a:e.pitches[0].alter})).join(' ');

/* xml: MusicXML の文字列、infoText: 課題の情報(無ければ null)、opts = {sp?(利用者が選んだ類), cfs?: [音名の文字列](知っている定旋律)}
 * → {ed:'strict'|'tonal', data:{sp, cf, above, cp, rhythm, ties}, task?, candidates, warnings, emptyAsRest, cfGuessed}
 *   | {needChoice:true, ed, candidates}(類を選ばせる)。読めなければ例外(文は画面にそのまま出せる日本語) */
function importAnswer(xml,infoText,opts){
  opts=opts||{};
  const info=infoText&&String(infoText).trim()?parseInfo(infoText):null;
  let rd;try{rd=DC.fromMusicXML(String(xml||''));}catch(e){throw new Error('MusicXML として読めません('+e.message+')。');}
  const sc=rd.score;
  if(sc.parts.length!==2)throw new Error(`声部が2つの楽譜ではありません(${sc.parts.length}声部)。`);
  const ed=info?(info.ed===ED.tonal?'tonal':'strict'):((sc.chords||[]).length?'tonal':'strict');
  // 与えた声部(定旋律・バス): 課題の情報 → 調性版はバス(下) → 厳格版は全音符だけの声部 → 知っている定旋律と同じ音の声部 → 下の声部
  let gi=1,cfGuessed=false;
  if(info)gi=info.ed===ED.tonal||info.above?1:0;
  else if(ed==='strict'){
    const w=sc.parts.map(wholeBars);
    if(w[0]!==w[1])gi=w[0]?0:1;
    else{const known=(opts.cfs||[]).map(x=>x.trim());const k=sc.parts.findIndex(p=>w[0]&&known.includes(notesOf(p)));
      if(k>=0)gi=k;else cfGuessed=true;}
  }
  sc.parts.forEach((p,k)=>{p.role=k===gi?'given':'answer';});
  if(info)sc.meta.gradus={sp:info.sp,rhythm:Array.isArray(info.rhythm)?info.rhythm:[],ties:Array.isArray(info.ties)?info.ties:[]};
  let fs;
  try{fs=GE.fromScore(sc,opts.sp!=null?{sp:opts.sp}:undefined);}catch(e){throw new Error('Gradus の解答の形に読めません('+e.message+')。');}
  if(!info&&opts.sp==null&&fs.candidates.length>=2)return {needChoice:true,ed,candidates:fs.candidates};
  let task=null;
  if(ed==='tonal'){
    if(!fs.data.above)throw new Error('調性版の解答は、ソプラノ(上の声部)を書く形です。');
    // 課題は「進行 × 調」。調はファイルの調、進行は和音とバスが合うもの
    const got=GT.taskFromScore(sc);
    task=GT.PROGS.map(p=>GT.makeTask(p.id,got.key)).find(t=>t&&t.chords===got.chords&&t.bass===got.bass)||null;
    if(!task)throw new Error(`課題集の進行と、調・和音・バスが合いません(${got.key}、${got.chords})。`);
    if(info&&info.taskId!==task.id)throw new Error(`課題の情報の課題(${info.taskId})と、MusicXML の調・和音・バス(${task.id})が合いません。`);
  }
  const warnings=rd.warnings.concat(fs.warnings);
  return {ed,data:fs.data,task:task&&task.id,candidates:fs.candidates,warnings,emptyAsRest:fs.warnings.filter(x=>x.code==='emptyAsRest').length,cfGuessed};
}

const GX={exportAnswer,importAnswer,parseInfo};
root.GX=GX;
if(typeof module!=='undefined'&&module.exports)module.exports=GX;
})(typeof self!=='undefined'?self:globalThis);
