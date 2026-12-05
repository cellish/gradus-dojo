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

/* ================= 課題集(DESIGN 4.2。2026-11-29 から「進行 × 主音 × 長短」) =================
 * 課題 = 進行 + 調。1小節に1和音。バスを与えてソプラノを書く(D33)。バスは和音のバス音(スラッシュの音、無ければ根音。D34)。
 * 進行は今までの課題集の7つ。進行ごとに長調形・短調形を持ち、不自然な形しか無いもの(短調の ii° の根音位置、長調の vii° の根音位置)は
 * その長短では使わない(null。利用者の決定 2026-11-29)。短調の V・V7 は導音を上げた形(和音の名前の長短で決まる)。
 * 度数の書き方: 大文字 = 長三和音、小文字 = 短三和音、° = 減三和音、7 = 属七(V7 だけ)、末尾の 6 = 第1転回形。
 * 和音の根音は調の自然な音階(短調は自然短音階)の音。 */
const PROGS=[
  {id:'p1',major:'I IV V I',minor:'i iv V i',aim:'基本の終止'},
  {id:'p2',major:'I IV V7 I',minor:'i iv V7 i',aim:'属七の第7音の解決'},
  {id:'p3',major:'I vi IV V I',minor:'i VI iv V i',aim:'6度の和音をはさむ終止'},
  {id:'p4',major:'I vi ii V7 I',minor:null,aim:'ii–V–I'},
  {id:'p5',major:'I V6 vi IV V I',minor:'i V6 VI iv V i',aim:'第1転回形のバス(順次の下行)'},
  {id:'p6',major:'I V6 vi IV V7 I',minor:'i V6 VI iv V7 i',aim:'第1転回形のバスと属七'},
  {id:'p7',major:null,minor:'i iv VII III VI iv V i',name:'5度圏の連鎖',aim:'5度圏の連鎖(長めの課題)'}
];
const progById=id=>PROGS.find(p=>p.id===id)||null;
const progTitle=(p,mode)=>p.name||p[mode].split(' ').join('–');
// 進行の選択肢の名前(長調形 / 短調形)
const progLabel=p=>p.name||[p.major,p.minor].filter(Boolean).map(x=>x.split(' ').join('–')).join(' / ');
const ROMAN=['i','ii','iii','iv','v','vi','vii'];
const LET='CDEFGAB',NAT=[0,2,4,5,7,9,11];
const pcName=x=>LET[x.letter]+(x.alter>0?'#'.repeat(x.alter):'b'.repeat(-x.alter));
// 主音の12の音高クラス(0 = C)と、選択肢の名前
const ROOTS=['C','C♯/D♭','D','E♭/D♯','E','F','F♯/G♭','G','A♭/G♯','A','B♭/A♯','B'];
function chordOf(tok,key){
  const m=tok.match(/^([ivIV]+)(°)?(7)?(6)?$/);if(!m)throw new Error(`度数が読めない: ${tok}`);
  const deg=ROMAN.indexOf(m[1].toLowerCase());if(deg<0)throw new Error(`度数が読めない: ${tok}`);
  const root=DC.scaleOf(key,'natural')[deg];
  const q=m[3]?'7':m[2]?'dim':m[1]===m[1].toUpperCase()?'':'m';
  let name=pcName(root)+q;
  if(m[4]){const sp=DC.chordSpelling(DC.parseChord(name));name+='/'+pcName(sp.third);}
  return name;
}
// その調で書く音(長調の音階、短調は旋律的短音階の上げた6度・7度も)と和音の音が、どれも ♯・♭ 1つまでか
const singleAcc=x=>x.alter>=-1&&x.alter<=1;
function keyOk(key,names){
  if(!DC.scaleOf(key,'natural').every(singleAcc))return false;
  if(key.mode==='minor'&&!DC.scaleOf(key,'melodic').every(singleAcc))return false;
  return names.every(n=>{const sp=DC.chordSpelling(DC.parseChord(n));return sp.tones.every(singleAcc)&&(!sp.bass||singleAcc(sp.bass));});
}
// 主音の音高クラスと長短 → 調の文字列(C・F#・Db・C#m・Bbm など)。綴りは調号の少ない方(同じなら ♯ の方)。
// 重嬰・重変が要る綴りは使わない(G♯短調 → A♭短調。このアプリの音は ♯・♭ 1つまで)
function keyName(pc,mode){
  const cands=[];
  for(let l=0;l<7;l++)for(const a of [-1,0,1])if((((NAT[l]+a)%12)+12)%12===pc){
    const str=pcName({letter:l,alter:a})+(mode==='minor'?'m':''),key=DC.parseKey(str);
    if(!DC.scaleOf(key,'natural').every(singleAcc)||(mode==='minor'&&!DC.scaleOf(key,'melodic').every(singleAcc)))continue;   // 和音の名前を作る前に
    const all=PROGS.filter(p=>p[mode]).flatMap(p=>p[mode].split(' ').map(t=>chordOf(t,key)));
    if(keyOk(key,all))cands.push({str,f:DC.keySignature(key).fifths});}
  cands.sort((x,y)=>Math.abs(x.f)-Math.abs(y.f)||y.f-x.f);
  return cands.length?cands[0].str:null;
}
// バス: 和音のバス音を音域 E2〜D4(tonal-2v の range の B)の中に置く。跳躍(度数)の合計が小さく、低めの音域になる並びを選ぶ
const BASS_LO=GE.N('E2').s,BASS_HI=GE.N('D4').s;
function placeBass(pcs){
  const lo=GE.midi(GE.N('E2')),hi=GE.midi(GE.N('D4'));   // 臨時記号で外へ出る音(E♭2 など)も除く
  const cand=pcs.map(x=>{const r=[];for(let s=BASS_LO-1;s<=BASS_HI+1;s++){const n={s,a:x.alter};if(s%7===x.letter&&GE.midi(n)>=lo&&GE.midi(n)<=hi)r.push(n);}return r;});
  // 動的計画法: cost = 跳躍の度数の合計 + 6度以上の跳躍に1 + D3 より上の音に少し
  let prev=cand[0].map(n=>({cost:0.3*Math.max(0,n.s-GE.N('D3').s),path:[n]}));
  for(let k=1;k<cand.length;k++)prev=cand[k].map(n=>{let best=null;
    for(const p of prev){const d=Math.abs(n.s-p.path[p.path.length-1].s),c=p.cost+d+(d>=5?1:0)+0.3*Math.max(0,n.s-GE.N('D3').s);
      if(!best||c<best.cost)best={cost:c,path:p.path.concat([n])};}
    return best;});
  prev.sort((x,y)=>x.cost-y.cost);
  return prev[0].path;
}
const cache={};
// 進行 id と調の文字列 → 課題。その長短に進行の形が無い、または調が使えなければ null
function makeTask(progId,keyStr){
  const id=progId+':'+keyStr;if(id in cache)return cache[id];
  const p=progById(progId);let key=null;try{key=DC.parseKey(keyStr);}catch(e){}
  const mode=key&&key.mode,toks=p&&key&&p[mode];
  if(!toks||keyName(DC.pitchClassNumber(key.tonic),mode)!==keyStr)return (cache[id]=null);
  const names=toks.split(' ').map(t=>chordOf(t,key));
  const bass=placeBass(names.map(n=>{const sp=DC.chordSpelling(DC.parseChord(n));return sp.bass||sp.root;}));
  return (cache[id]={id,ed:'tonal-2v',meter:[4,4],given:'bass',source:{kind:'original'},prog:p.id,mode,key:keyStr,
    keyJa:DC.formatKey(key,{style:'ja'}),title:progTitle(p,mode),aim:p.aim,chords:names.join(' | '),bass:bass.map(GE.noteStr).join(' ')});
}
// 今までの課題 id(固定の10題。2026-11-28 まで)→ 新しい id。下書き・記録・書き出した課題の情報の読み替えに使う
const LEGACY={'t-c-1':'p1:C','t-g-1':'p1:G','t-f-1':'p2:F','t-d-1':'p3:D','t-c-2':'p4:C','t-c-3':'p5:C','t-g-2':'p6:G','t-a-1':'p1:Am','t-d-2':'p2:Dm','t-a-2':'p7:Am'};
function taskById(id){
  if(typeof id!=='string')return null;id=LEGACY[id]||id;
  const i=id.indexOf(':');return i<0?null:makeTask(id.slice(0,i),id.slice(i+1));
}
// 代表の10題(今までの課題集にあたるもの。テストと解答例に使う)
const TASKS=Object.values(LEGACY).map(taskById);
// 選び方 sel = {prog: 'random'|進行 id, root: 'random'|0〜11, mode: 'random'|'major'|'minor'} → 課題。
// 「ランダム」の欄は、redraw が真なら引き直し、偽なら cur(今の課題)の値を使う。rnd は 0〜1 の乱数の関数
function pickTask(sel,cur,redraw,rnd){
  rnd=rnd||Math.random;
  const curRoot=cur?DC.pitchClassNumber(DC.parseKey(cur.key).tonic):null;
  const choose=(field,all,curVal)=>sel[field]!=='random'?[sel[field]]:(!redraw&&curVal!=null?[curVal]:all);
  const progs=choose('prog',PROGS.map(p=>p.id),cur&&cur.prog),roots=choose('root',[...Array(12).keys()],curRoot),modes=choose('mode',['major','minor'],cur&&cur.mode);
  let combos=[];
  for(const p of progs)for(const r of roots)for(const m of modes){const k=keyName(+r,m);if(k&&progById(p)&&progById(p)[m])combos.push(p+':'+k);}
  // 今の値を残す欄で合う組み合わせが無ければ(長短だけ変えて、進行がその長短に無いなど)、ランダムの欄を引き直す
  if(!combos.length&&!redraw)return pickTask(sel,cur,true,rnd);
  return combos.length?taskById(combos[Math.floor(rnd()*combos.length)]):null;
}
// 選べる組み合わせか(画面で選択肢を使えなくするため)
const progHas=(progId,mode)=>!!(progById(progId)&&progById(progId)[mode]);
const bassOf=t=>t.bass.trim().split(/\s+/).map(GE.N);
// コード名の表示(B♭・D/F♯ など)。小節ごとの配列の配列
// dim・dim7・m7(♭5) follow the ⚙ choice (D82, DojoUI.chordName; absent in the tests, where it is the letter form)
const chordDim=()=>(typeof DojoUI!=='undefined'&&DojoUI.chordName)?DojoUI.chordName.get().dim:'text';
const chordNames=t=>t.chords.split('|').map(bar=>bar.trim().split(/\s+/).map(x=>DC.formatChord(DC.parseChord(x),{dim:chordDim()})));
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

const GT={TASKS,PROGS,ROOTS,LEGACY,progById,progLabel,progHas,makeTask,keyName,pickTask,taskById,bassOf,chordNames,chordsOf,label,toScore,taskFromScore,RULESET,
  keyAlter,alterChoices,APP,NAMES,RULE_LV,POINTS,analyze,grade,pointsOf,viewOf,CHORD_RULES,crossStrict,crossTonal,matched};
root.GT=GT;
if(typeof module!=='undefined'&&module.exports)module.exports=GT;
})(typeof self!=='undefined'?self:globalThis);
