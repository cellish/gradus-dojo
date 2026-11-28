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

const GT={TASKS,taskById,bassOf,chordNames,chordsOf,label,toScore,taskFromScore,RULESET};
root.GT=GT;
if(typeof module!=='undefined'&&module.exports)module.exports=GT;
})(typeof self!=='undefined'?self:globalThis);
