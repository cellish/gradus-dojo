/* Gradus 対位法ドリル — tonal.js
 * 調性版(tonal × 二声。docs/DESIGN.md 4章、段階7a)の純粋な計算部。DOM・localStorage・画面の状態に触れない。
 * 課題集(4.2)、課題 → GR の形・楽譜データ(dojo-score/1)の変換、tonal-2v での判定 analyze と採点 grade。
 * 厳格版の engine.js(GE)を使う: スロット・音の形 {s, a} はそのまま。バス = 定旋律の位置(全音符)、ソプラノ = 対旋律の位置(上)。
 * ブラウザでは engine.js と書法コア(key.js・chord.js・data/chord-qualities.js・rules/harmonic.js・data/rulesets/tonal-2v.js)の後に読み込む。
 * globalThis.GT に公開し、Node では module.exports。
 */
(function(root){
'use strict';
const CORE='../vendor/dojo-shared/core/';
const isNode=typeof module!=='undefined'&&module.exports&&typeof require!=='undefined'&&!(root.DojoCore&&root.DojoCore.nctForm);
const GE=root.GE||(isNode?require('./engine.js'):null);
const DC=isNode?(()=>{
  const C=Object.assign({},require(CORE+'src/pitch.js'),require(CORE+'src/time.js'),require(CORE+'src/key.js'),require(CORE+'src/chord.js'),
    require(CORE+'src/score.js'),require(CORE+'src/rules.js'));
  require(CORE+'src/rules/motion.js');require(CORE+'src/rules/melodic.js');Object.assign(C,require(CORE+'src/rules/harmonic.js'));
  C.loadRuleset(require(CORE+'data/rulesets/tonal-2v.js'));return C;})():root.DojoCore;
if(!GE||!DC||!DC.nctForm||!DC.chordSpelling||!DC.parseKey)throw new Error('tonal.js は engine.js と書法コア(key.js・chord.js・data/chord-qualities.js・rules/harmonic.js・data/rulesets/tonal-2v.js)の後に読み込む');
const RULESET=DC.loadRuleset('tonal-2v');

/* ================= 課題集(DESIGN 4.2) =================
 * 1小節に1和音。バスを与えてソプラノを書く(D33)。バスは和音のバス音(スラッシュの音、無ければ根音。D34)で、
 * 音域は tonal-2v の range(B: E2〜D4)の中。調は長調7つ・短調3つ。 */
const TASKS=[
  {id:'t-c-1',key:'C',keyJa:'ハ長調',title:'I–IV–V–I',chords:'C | F | G | C',bass:'C3 F2 G2 C3',aim:'基本の終止'},
  {id:'t-g-1',key:'G',keyJa:'ト長調',title:'I–IV–V–I',chords:'G | C | D | G',bass:'G2 C3 D3 G2',aim:'同じ型を別の調で'},
  {id:'t-f-1',key:'F',keyJa:'ヘ長調',title:'I–IV–V7–I',chords:'F | Bb | C7 | F',bass:'F2 Bb2 C3 F2',aim:'属七の第7音の解決'},
  {id:'t-d-1',key:'D',keyJa:'ニ長調',title:'I–vi–IV–V–I',chords:'D | Bm | G | A | D',bass:'D3 B2 G2 A2 D3',aim:'I–vi–IV–V–I'},
  {id:'t-c-2',key:'C',keyJa:'ハ長調',title:'I–vi–ii–V7–I',chords:'C | Am | Dm | G7 | C',bass:'C3 A2 D3 G2 C3',aim:'ii–V–I'},
  {id:'t-c-3',key:'C',keyJa:'ハ長調',title:'I–V6–vi–IV–V–I',chords:'C | G/B | Am | F | G | C',bass:'C3 B2 A2 F2 G2 C3',aim:'第1転回形のバス(順次の下行)'},
  {id:'t-g-2',key:'G',keyJa:'ト長調',title:'I–V6–vi–IV–V7–I',chords:'G | D/F# | Em | C | D7 | G',bass:'G3 F#3 E3 C3 D3 G2',aim:'第1転回形のバスと属七'},
  {id:'t-a-1',key:'Am',keyJa:'イ短調',title:'i–iv–V–i',chords:'Am | Dm | E | Am',bass:'A2 D3 E3 A2',aim:'短調の導音'},
  {id:'t-d-2',key:'Dm',keyJa:'ニ短調',title:'i–iv–V7–i',chords:'Dm | Gm | A7 | Dm',bass:'D3 G2 A2 D3',aim:'短調の属七'},
  {id:'t-a-2',key:'Am',keyJa:'イ短調',title:'5度圏の連鎖',chords:'Am | Dm | G | C | F | Dm | E | Am',bass:'A2 D3 G2 C3 F3 D3 E3 A2',aim:'5度圏の連鎖(長めの課題)'}
].map(t=>Object.assign({ed:'tonal-2v',meter:[4,4],given:'bass',source:{kind:'original'}},t));
const taskById=id=>TASKS.find(t=>t.id===id)||null;
const bassOf=t=>t.bass.trim().split(/\s+/).map(GE.N);
// コード名の表示(B♭・D/F♯ など)。小節ごとの配列の配列
const chordNames=t=>t.chords.split('|').map(bar=>bar.trim().split(/\s+/).map(x=>DC.formatChord(DC.parseChord(x))));
// コアの楽譜データの chords(t は小節の中を等分した位置。dur は持たない = 次の和音まで)
function chordsOf(t){
  const out=[];
  t.chords.split('|').forEach((bar,m)=>{const toks=bar.trim().split(/\s+/);
    toks.forEach((tk,k)=>{const c=DC.parseChord(tk);if(!c)throw new Error(`${t.id}: コード名が読めない: ${tk}`);
      out.push(Object.assign({t:DC.frac(4*m*toks.length+4*k,toks.length)},c));});});
  return out;
}
const label=t=>`${t.keyJa} ${t.title}`;

/* ================= 課題 ⇔ 楽譜データ =================
 * g = {sp, cp, rhythm, ties}(GR の形の、課題に依らない部分)。声部は上から S(ソプラノ、解答)・B(バス、与えた声部)。
 * 楽譜データは engine.js の toScore で作り、声部の id・名前を VL と同じ S・B にして、調・和音・課題の情報(meta.gradus.ed・task)を足す。 */
function toScore(t,g){
  const sc=GE.toScore({sp:g.sp,cf:bassOf(t),above:true,cp:g.cp||{},rhythm:g.rhythm||[],ties:g.ties||[]});
  Object.assign(sc.parts[0],{id:'S',name:'ソプラノ'});Object.assign(sc.parts[1],{id:'B',name:'バス'});
  sc.keys=[{from:[0,1],key:DC.parseKey(t.key)}];
  sc.chords=chordsOf(t);
  sc.meta.title=label(t);
  Object.assign(sc.meta.gradus,{ed:t.ed,task:t.id});
  return sc;
}
// 楽譜データ → 課題の形 {key, chords, bass}(コード名は英字。1小節に複数の和音は空白で区切る)。課題集の検査と読み込みに使う
function taskFromScore(sc){
  const B=sc.parts.find(p=>p.id==='B')||sc.parts.find(p=>p.role==='given');
  if(!B)throw new Error('バスの声部が無い');
  const n=B.events.length,k=sc.keys&&sc.keys[0]&&sc.keys[0].key;
  if(!k)throw new Error('調が無い');
  const bars=Array.from({length:n},()=>[]);
  for(const c of sc.chords||[]){const m=DC.barOf(c.t,sc.meter);if(bars[m])bars[m].push(DC.formatChord(c,{style:'ascii'}));}
  const tonic=DC.formatPitchClass?DC.formatPitchClass(k.tonic,{style:'ascii'}):'CDEFGAB'[k.tonic.letter]+(k.tonic.alter>0?'#':k.tonic.alter<0?'b':'');
  return {key:tonic+(k.mode==='minor'?'m':''),chords:bars.map(b=>b.join(' ')).join(' | '),
    bass:B.events.map(e=>GE.noteStr({s:e.pitches[0].step,a:e.pitches[0].alter})).join(' ')};
}

/* ================= 調と音の綴り ================= */
const keyOf=t=>DC.parseKey(t.key);
// 音名(s の文字)の、調号の臨時記号。入力の既定(ト長調で F を押すと F♯)に使う
const keyAlter=(t,s)=>DC.keySignature(keyOf(t)).alters[((s%7)+7)%7];
// 候補として出す臨時記号: 調号の音と、短調では旋律的短音階で上げた6度・7度(D37)
function alterChoices(t,s){
  const k=keyOf(t),l=((s%7)+7)%7,out=[keyAlter(t,s)];
  if(k.mode==='minor'){const m=DC.scaleOf(k,'melodic').find(x=>x.letter===l);if(m&&!out.includes(m.alter))out.push(m.alter);}
  return out;
}

/* ================= 判定(tonal-2v)と採点 =================
 * 判定の入力は engine.js の analyze と同じ ctx {sp, cf(= バス), above(= true), slots, vals, rhythm, ties, levels?}。
 * - 声部対・和音の文脈の規則(ruleset tonal-2v の app でない規則): 解答を楽譜データにし、コアの columns(調・和音・拍頭つき)と judge で判定する。
 *   楽譜データの列はスロットと1対1(どのスロットにも Event があり、バスの全音符は小節の頭のスロットと同じ位置)。
 * - 旋律の規則(ruleset の app: true。repeat・sixth・comp など): D38 で「厳格版と同じ段階・点数」なので、厳格版の analyze を
 *   バスを定旋律として走らせ、その指摘のうち app の規則だけを採る(規則を二重に書かない)。
 * 返り値は analyze と同じ形 {issues, iv, mo, dis, missing, complete, la, stats}。dis は音の役割の印(roles)。 */
const APP=new Set(RULESET.rules.filter(e=>e.app).map(e=>e.rule));
const NAMES={},RULE_LV={},POINTS={};
RULESET.rules.forEach(e=>{NAMES[e.rule]=e.name.ja;RULE_LV[e.rule]=e.level==='error'?'err':'warn';POINTS[e.rule]=e.points;});
const fromCore=x=>({id:x.rule,lv:x.level==='error'?'err':'warn',cols:[...new Set(x.refs.map(r=>r.col))].sort((a,b)=>a-b),t:NAMES[x.rule],x:x.msg});
const core=n=>({step:n.s,alter:n.a});
// ctx の解答 → GR の形の cp(書けるスロットの音だけ)
function cpOf(c){const cp={};c.slots.forEach((s,i)=>{if(GE.editable(s)&&c.vals[i])cp[GE.skey(s)]=c.vals[i];});return cp;}
// t が無い(厳格版の解答を tonal-2v で判定し直す。DESIGN 4.4)ときは、調・和音の無い楽譜データ。声部は上から S・B
// (tonal-2v の range が声部の id で音域を引くため。対旋律が下なら、対旋律が B)
function scoreOfCtx(c,t){
  const g={sp:c.sp,cp:cpOf(c),rhythm:c.rhythm,ties:c.ties};
  if(t)return toScore(t,g);
  const sc=GE.toScore(Object.assign(g,{cf:c.cf,above:c.above}));
  sc.parts[0].id='S';sc.parts[1].id='B';
  return sc;
}
function viewOf(c,t){
  const S=c.slots;
  const view=DC.columns(scoreOfCtx(c,t),{species:c.sp});
  if(view.columns.length!==S.length)throw new Error(`tonal: 列 ${view.columns.length} とスロット ${S.length} の数が合わない`);
  return view;
}
// 和音の中の音の役割: 構成音は度数(R・3・5・7)、非和声音は形(経・刺・カ・二)、拍頭の掛留は「掛」、形の合わない非和声音は「非」、
// 前後が未入力で形が決まらないものは「?」(engine.js の dis と同じく「保」と表示する)。
// 形がその類で許されるか(D35)はコアの nct が決めるので、nct・chordTone の指摘がある音は形にかかわらず「非」にする(表を二重に持たない)
const FORM_MARK={passing:'経',neighbor:'刺',cambiata:'カ',doubleNeighbor:'二'};
function roles(c,view,found){
  const S=c.slots,V=c.vals,out=new Array(S.length).fill(null),bad=new Set();
  found.forEach(x=>{if(x.rule==='nct'||x.rule==='chordTone')x.refs.forEach(r=>bad.add(r.col));});
  const P=[];S.forEach((s,i)=>{if(GE.editable(s)&&!(s.optRest&&!V[i]))P.push(i);});
  const at=k=>k<0||k>=P.length?undefined:(V[P[k]]?core(V[P[k]]):null);
  S.forEach((s,i)=>{
    const v=V[i],ch=view.columns[i].chord;if(!v||!ch||s.rest)return;
    const p=core(v),same=x=>x&&x.letter===((p.step%7)+7)%7&&x.alter===p.alter;
    if(same(ch.root))out[i]='R';else if(same(ch.third))out[i]='3';else if(same(ch.fifth))out[i]='5';else if(same(ch.seventh))out[i]='7';
    else if(ch.tones.some(same))out[i]='○';
    else if(s.tiedFrom!=null)out[i]=s.b===0?'掛':'非';
    else if(s.b===0||bad.has(i))out[i]='非';
    else{const k=P.indexOf(i),f=DC.nctForm(at(k-2),at(k-1),p,at(k+1),at(k+2));
      out[i]=f.forms.length?FORM_MARK[f.forms[0]]:f.pending?'?':'非';}
  });
  return out;
}
function analyze(c,t){
  const base=GE.analyze(Object.assign({},c,{levels:undefined}));
  const view=viewOf(c,t),found=DC.judge(view,RULESET);
  let issues=base.issues.filter(x=>APP.has(x.id)).concat(found.map(fromCore));
  const lvs=c.levels;
  if(lvs)issues=issues.filter(x=>lvs[x.id]!=='off').map(x=>lvs[x.id]?Object.assign({},x,{lv:lvs[x.id]}):x);
  issues.sort((a,b)=>(a.lv===b.lv?0:a.lv==='err'?-1:1)||a.cols[0]-b.cols[0]);
  return {issues,iv:base.iv,mo:base.mo,dis:roles(c,view,found),missing:base.missing,complete:base.complete,la:base.la,stats:base.stats};
}
/* ================= 別の版で判定し直す(DESIGN 4.4) =================
 * 調性 → 厳格: 解答を楽譜データにし、fromScore で GR の形に戻して(バス = 定旋律)、厳格版の analyze で判定する。
 * 厳格 → 調性: 和音も調も無いので、和音と調を使う規則(CHORD_RULES)は何も出さない。声部対と旋律の規則だけを tonal-2v で判定する。 */
const CHORD_RULES=['chordTone','nct','susp','prep','bassNote','sixFour','third','ltDouble','ltOuter','seventh','first','last','outOfKey'];
function crossStrict(c,t,levels){
  const g=GE.fromScore(toScore(t,{sp:c.sp,cp:cpOf(c),rhythm:c.rhythm,ties:c.ties})).data;
  const S=GE.buildSlots(g.sp,g.cf.length,g.rhythm,g.ties);
  return GE.analyze({sp:g.sp,cf:g.cf,above:g.above,slots:S,vals:GE.valsOf(S,g.cp),rhythm:g.rhythm,ties:g.ties,levels});
}
const crossTonal=(c,levels)=>analyze(Object.assign({},c,{levels}),null);
// a の指摘ごとに、b に同じ規則 id で位置(列)の重なる指摘があるか。無いものが「その版だけで出る指摘」
const matched=(a,b)=>a.map(x=>b.some(y=>y.id===x.id&&y.cols.some(k=>x.cols.includes(k))));

// 採点: 点数は ruleset tonal-2v(D38)。3度・6度の連続は厳格版と同じく累進。全体の減点(完全協和の使いすぎ)は厳格版だけのもの
const pointsOf=x=>x.id==='run'?Math.max(1,x.cols.length-3):(POINTS[x.id]||1);
function grade(r){
  const items=r.issues.map(x=>({id:x.id,t:x.t,pts:pointsOf(x),cols:x.cols}));
  const total=items.reduce((a,x)=>a+x.pts,0);
  return {total,items,global:[],pass:r.complete&&!r.issues.some(x=>x.lv==='err'),complete:r.complete};
}

const GT={TASKS,taskById,bassOf,chordNames,chordsOf,label,toScore,taskFromScore,RULESET,
  keyAlter,alterChoices,APP,NAMES,RULE_LV,POINTS,analyze,grade,pointsOf,viewOf,CHORD_RULES,crossStrict,crossTonal,matched};
root.GT=GT;
if(typeof module!=='undefined'&&module.exports)module.exports=GT;
})(typeof self!=='undefined'?self:globalThis);
