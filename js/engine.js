/* Gradus 対位法ドリル — engine.js
 * 純粋な計算部。DOM・localStorage・画面の状態に触れない。
 * ブラウザ本体・Web Worker・Node のどこでも動く(globalThis.GE / module.exports)。
 */
(function(root){
'use strict';
const LEFT=78; // 五線の左余白(スロットのx座標計算に使う)

/* ================= music basics ================= */
const LETTERS=['C','D','E','F','G','A','B'];
const PC=[0,2,4,5,7,9,11];
const QN={P:'完全',M:'長',m:'短',A:'増',d:'減'};
// 音高・音程・進行の計算と、声部対の規則の判定は書法コア(vendor/dojo-shared/core。編集しない。直すときは dojo-shared で)。
// ここの N・midi・interval・motion は、アプリの音の形 {s, a} とコアの {step, alter} をつなぐ薄い包み。
// ブラウザ・Worker では index.html / worker.js がコアのファイルを先に読み込む(pitch.js・time.js・score.js・rules.js・rules/*.js・ruleset strict-2v.js)。
// time.js・score.js は楽譜データ(toScore・fromScore)のため。
const CORE='../vendor/dojo-shared/core/';
const DC=(root.DojoCore&&root.DojoCore.judge)?root.DojoCore
  :(typeof require!=='undefined'?(()=>{
    const C=Object.assign({},require(CORE+'src/pitch.js'),require(CORE+'src/time.js'),require(CORE+'src/score.js'),require(CORE+'src/rules.js'));
    require(CORE+'src/rules/motion.js');require(CORE+'src/rules/melodic.js');
    C.loadRuleset(require(CORE+'data/rulesets/strict-2v.js'));return C;})():null);
if(!DC||!DC.judge||!DC.createScore)throw new Error('engine.js は vendor/dojo-shared/core の pitch.js・time.js・score.js・rules.js・rules/*.js・data/rulesets/strict-2v.js の後に読み込む');
// 声部対の規則(交差・平行・反行・隠伏・大きな跳躍・音域)は、コアの judge が ruleset strict-2v で判定する。
// 規則 id はコアと同じ(段階3a で contrary・leap・ambitus に改めた。旧 id は ruleset の legacyId)。
const RULESET=DC.loadRuleset('strict-2v');
const core=n=>({step:n.s,alter:n.a});
// analyze の ctx → コアの判定の入力(列 = スロット、声部は上から順)。対旋律の打鍵 = editable、定旋律の打鍵 = 小節の頭
const CP_VOICE={id:'cp',role:'answer'},CF_VOICE={id:'cf',role:'given'};
function coreView(c){
  const {cf,above,slots:S,vals:V}=c;
  return {voices:above?[CP_VOICE,CF_VOICE]:[CF_VOICE,CP_VOICE],
    columns:S.map((s,i)=>{const p=V[i]?core(V[i]):null,q=core(cf[s.m]),pa=editable(s),qa=s.b===0;
      return above?{notes:[p,q],attack:[pa,qa]}:{notes:[q,p],attack:[qa,pa]};})};
}
// コアの Issue → GR の指摘 {id, lv, cols, t, x}
const fromCore=x=>({id:x.rule,lv:x.level==='error'?'err':'warn',cols:[...new Set(x.refs.map(r=>r.col))],t:x.msg,x:x.why});
// The app's own notation only: one optional # or b and a single-digit octave (the core reads more, e.g. 'C##4').
function N(name){
  if(typeof name!=='string'||!/^[A-G][#b]?\d$/.test(name))throw new TypeError(`音名として読めない: ${name}`);
  const p=DC.parsePitch(name);return {s:p.step,a:p.alter};
}
const midi=n=>DC.toMidi(core(n));
const nameOf=n=>LETTERS[n.s%7]+(n.a===1?'♯':n.a===-1?'♭':'')+Math.floor(n.s/7);
const cpy=n=>n?{s:n.s,a:n.a}:null;
// {d, dn, q, semi, perfect, cons}。計算はコアの interval(このファイルの旧実装から移したもの)
const interval=(lo,hi)=>DC.interval(core(lo),core(hi));
const ivName=v=>`${QN[v.q]}${v.d+1}度`;
function vInfo(cfN,cpN,above){
  let lo=above?cfN:cpN, hi=above?cpN:cfN, crossed=false;
  if(hi.s<lo.s){crossed=true;[lo,hi]=[hi,lo];}
  const v=interval(lo,hi);v.crossed=crossed;return v;
}
// 'none' | 'oblique' | 'contrary' | 'similar'。計算はコアの motion
const motion=(a0,a1,b0,b1)=>DC.motion(core(a0),core(a1),core(b0),core(b1));

/* ================= data ================= */
const FUX=[
  ['dorian','D4 F4 E4 D4 G4 F4 A4 G4 F4 E4 D4'],
  ['phrygian','E4 C4 D4 C4 A3 A4 G4 E4 F4 E4'],
  ['lydian','F4 G4 A4 F4 D4 E4 F4 C5 A4 F4 G4 F4'],
  ['mixolydian','G3 C4 B3 G3 C4 E4 D4 G4 E4 C4 D4 B3 A3 G3'],
  ['aeolian','A3 C4 B3 D4 C4 E4 F4 E4 D4 C4 B3 A3'],
  ['ionian','C4 E4 F4 G4 E4 A4 G4 E4 F4 E4 D4 C4']
];
const MODES={dorian:{name:'ドリア',f:'D4'},phrygian:{name:'フリギア',f:'E4'},lydian:{name:'リディア',f:'F4'},
  mixolydian:{name:'ミクソリディア',f:'G3'},aeolian:{name:'エオリア',f:'A3'},ionian:{name:'イオニア',f:'C4'}};
const FINAL_MODE={D:'dorian',E:'phrygian',F:'lydian',G:'mixolydian',A:'aeolian',C:'ionian'};
const FUX_NOTES={};FUX.forEach(([k,t])=>{FUX_NOTES[k]=t.split(' ').map(N);});
const noteStr=n=>LETTERS[n.s%7]+(n.a===1?'#':n.a===-1?'b':'')+Math.floor(n.s/7);
function modeOf(notes){const f=notes[notes.length-1];return f.a?null:(FINAL_MODE[LETTERS[f.s%7]]||null);}
const SPECIES={
  1:{name:'第1類',ratio:'1対1',MW:58,g:4},
  2:{name:'第2類',ratio:'2対1',MW:104,g:2},
  3:{name:'第3類',ratio:'4対1',MW:150,g:1},
  4:{name:'第4類',ratio:'掛留',MW:104,g:2},
  5:{name:'第5類',ratio:'華麗',MW:150,g:1}
};
const PATTERNS={
  hh:{d:[2,2],lab:'2分音符2つ'}, hht:{d:[2,2],tie:1,lab:'2分音符2つ(次の小節へタイ)'},
  hqq:{d:[2,1,1],lab:'2分音符+4分音符2つ'}, qqh:{d:[1,1,2],lab:'4分音符2つ+2分音符'},
  qqht:{d:[1,1,2],tie:1,lab:'4分音符2つ+2分音符(次の小節へタイ)'}, qqqq:{d:[1,1,1,1],lab:'4分音符4つ'},
  w:{d:[4],lab:'全音符'}, rh:{d:[2,2],rest:1,lab:'2分休符+2分音符'}, rht:{d:[2,2],rest:1,tie:1,lab:'2分休符+2分音符(次の小節へタイ)'},
  // Eighth notes come in pairs replacing one weak quarter (beat 2 or 4), following Fux/Jeppesen.
  hqee:{d:[2,1,0.5,0.5],lab:'2分音符+4分音符+8分音符2つ'}, qeeh:{d:[1,0.5,0.5,2],lab:'4分音符+8分音符2つ+2分音符'},
  qeeht:{d:[1,0.5,0.5,2],tie:1,lab:'4分音符+8分音符2つ+2分音符(次の小節へタイ)'},
  qeeqq:{d:[1,0.5,0.5,1,1],lab:'4分音符+8分音符2つ+4分音符2つ'}, qqqee:{d:[1,1,1,0.5,0.5],lab:'4分音符3つ+8分音符2つ'}
};
const PAT_FIRST=['rht','rh','hh','hht','hqq','qqh','qqht','qqqq'];
const PAT_MID=['hh','hht','hqq','qqh','qqht','qqqq','w','hqee','qeeh','qeeht','qeeqq','qqqee'];
const hasEighth=id=>!!(PATTERNS[id]&&PATTERNS[id].d.includes(0.5));
function defaultRhythm(n){
  const cyc=['hqq','qqqq','qqht','hh','qqh','hht','hh'],r=[];
  for(let m=0;m<n;m++)r[m]=m===0?'rht':m===n-1?'w':cyc[(m-1)%cyc.length];
  if(n-3>=1)r[n-3]='qqht';r[n-2]='hh';return r;
}
const RULES={
  crossing:'声部の交差', dissonance:'強拍の不協和', weakdis:'弱拍の不協和の扱い', susp:'掛留の解決', prep:'掛留の準備',
  first:'開始の音程', last:'終止の音程', unison:'途中の同度', spacing:'声部間の間隔', parallel:'平行5度・8度',
  contrary:'反行による連続5度・8度', hidden:'隠伏5度・8度', beatpar:'拍頭間の平行', run:'3度・6度の連続',
  chromatic:'半音階的進行', repeat:'同音反復', leap:'7度・オクターヴを超える跳躍', leapAug:'増・減音程の跳躍',
  sixth:'6度の跳躍', comp:'跳躍後の埋め合わせ', twoLeaps:'同方向の連続跳躍', ambitus:'対旋律の音域', climax:'最高音の重複',
  ficta:'変化音の使用', cadStep:'終止の順次進行', leading:'終止前の導音', cadForm:'終止の形', syncBreak:'シンコペーションの中断', rhythm:'リズムの変化',
  eighthStep:'8分音符の順次進行', eighthPlace:'8分音符の位置', eighthUp:'8分音符の上行', eighthMany:'8分音符が多すぎる'
};
// Level each rule is reported at by default (beatpar is err in species 2/3 and warn in species 4).
const RULE_LV={};
for(const id of Object.keys(RULES))RULE_LV[id]='err';
for(const id of ['spacing','run','repeat','sixth','comp','twoLeaps','ambitus','climax','ficta','syncBreak','rhythm','eighthUp','eighthMany'])RULE_LV[id]='warn';
// Presets: overrides of RULE_LV. solve() never receives levels, so model answers always follow 'fux'.
const PRESETS={
  fux:{name:'フックス厳格',levels:{}},
  lenient:{name:'ゆるめ',levels:{hidden:'warn',contrary:'off',spacing:'off',run:'off',climax:'off',sixth:'off',twoLeaps:'off',comp:'warn',beatpar:'warn'}}
};
const INJECT={parallel:[1,2,3,5],hidden:[1,2,3,5],dissonance:[1,2,3,5],weakdis:[2,3,5],susp:[4],prep:[4],unison:[1,2],
  leap:[1,2,3],leapAug:[1,2,3],leading:[1,2,3,4],repeat:[1,2],comp:[1,2],beatpar:[2],first:[1,2],sixth:[1,2],twoLeaps:[1,2,3],cadStep:[1,2],eighthStep:[5]};

/* ================= slots ================= */
function buildSlots(sp,n,rhythm,ties){
  const S=[],{MW,g}=SPECIES[sp];
  for(let m=0;m<n;m++){
    let durs,rest=false,tie=false;
    if(m===n-1||sp===1)durs=[4];
    else if(sp===2)durs=[2,2];
    else if(sp===3)durs=[1,1,1,1];
    else if(sp===4){durs=[2,2];rest=m===0;tie=m<=n-3&&ties[m]!==false;}
    else{const p=PATTERNS[rhythm[m]]||PATTERNS.hh;durs=p.d;rest=!!p.rest;tie=!!p.tie&&m<=n-3;}
    let b=0;
    durs.forEach((d,k)=>{S.push({i:S.length,m,b,dur:d,rest:rest&&k===0,optRest:(sp===2||sp===3)&&m===0&&k===0,tiedFrom:null,tieTo:null,
      x:LEFT+m*MW+MW*(b+g/2)/4});b+=d;});
    if(tie)S[S.length-1].tieNext=true;
  }
  S.forEach((s,i)=>{if(s.tieNext&&S[i+1]){S[i+1].tiedFrom=i;s.tieTo=i+1;}});
  return S;
}
const skey=s=>s.m+':'+s.b;
function valsOf(S,cp){return S.map(s=>s.rest?null:(cp[skey(s.tiedFrom!=null?S[s.tiedFrom]:s)]||null));}
const editable=s=>!s.rest&&s.tiedFrom==null;

/* ================= analysis ================= */
function analyze(c){
  const {sp,cf,above,slots:S,vals:V}=c, n=cf.length, L=S.length;
  const issues=[], add=(id,lv,cols,t,x)=>issues.push({id,lv,cols,t,x});
  const iv=S.map((s,i)=>V[i]?vInfo(cf[s.m],V[i],above):null);
  const atk=S.map(editable), dis=new Array(L).fill(null), mo=new Array(L).fill(null);
  const nxt=i=>{for(let j=i+1;j<L;j++)if(atk[j])return V[j]?j:-2;return -1;};
  const prv=i=>{for(let j=i-1;j>=0;j--)if(atk[j])return V[j]?j:(S[j].optRest?-1:-2);return -1;};
  const at={};S.forEach((s,i)=>{at[s.m+':'+s.b]=i;});
  let fi=-1;for(let i=0;i<L;i++)if(V[i]){fi=i;break;}
  // Voice-pair findings come from the core. They are put back where this function used to add them,
  // so the order of the list (and so what the screen and the solver see) stays the same.
  const crossAt={},motionAt={},leapAt={};let ambitus=null,placed=0;
  const found=DC.judge(coreView(c),RULESET);
  for(const x of found){const g=fromCore(x),to=x.span.to;
    if(x.rule==='crossing')crossAt[to]=g;else if(x.rule==='leap')leapAt[to]=g;else if(x.rule==='ambitus')ambitus=g;else motionAt[to]=g;}
  const put=g=>{issues.push(g);placed++;};

  for(let i=0;i<L;i++){const v=iv[i];if(!v)continue;const s=S[i],strong=s.b===0;
    if(crossAt[i])put(crossAt[i]);
    if(!v.cons){
      if(s.tiedFrom!=null){
        let nx=nxt(i);
        if(nx===-1)add('susp','err',[i],`掛留の解決(${ivName(v)})`,'掛留した不協和音は、次の音で2度下行して協和音に解決します。');
        else if(nx>=0){
          let d=V[nx].s-V[i].s, r=iv[nx];
          // Species 5: Fux himself ornaments the resolution by inserting one consonant note before it
          // (bar 9 of both p.7 examples: E5→A4→D5). Accept that, but only within the same bar (same CF note).
          if(sp===5&&!(d===-1&&r&&r.cons&&!r.crossed)&&r&&r.cons&&!r.crossed){
            const n2=nxt(nx);
            if(n2>=0&&S[n2].m===s.m&&V[n2].s-V[i].s===-1&&iv[n2].cons&&!iv[n2].crossed){nx=n2;d=-1;r=iv[n2];}
          }
          if(!(d===-1&&r&&r.cons&&!r.crossed))add('susp','err',[i,nx],`掛留の解決(${ivName(v)})`,'強拍で掛留した不協和音は、次の音で2度下行して協和音に解決します。'
            +(sp===5?'第5類では、解決音の前に協和音を1つはさんで飾ってもかまいません(同じ小節の中で)。':''));
          else if(!above&&r.dn===0)add('susp','err',[i,nx],'下声の掛留の解決','対旋律が下の掛留は2-3・4-5・9-10で解決します。オクターヴや同度への解決(7-8)は使いません。');
          else if(above&&v.d===1&&r.d===0)add('susp','err',[i,nx],'2-1の掛留','上声の掛留が同度へ解決すると声部が重なってしまいます。7-6・4-3・9-8を使います。');
          else dis[i]='掛';
        }else dis[i]='掛';
      }else if(s.tieNext)add('prep','err',[i],`掛留の準備が不協和(${ivName(v)})`,'タイで次の小節へ持ち越す音(掛留の準備)は、協和音程にします。');
      else if(strong||sp===1||i===L-1){
        add('dissonance','err',[i],`${sp===1?'':'強拍の'}不協和音程(${ivName(v)})`,
          (sp===1?'1対1の対位法では協和音程(完全1・5・8度、長短3・6度とその複音程)だけを使います。':'拍頭(強拍)には協和音程を置きます。強拍に不協和音を置けるのは、タイで持ち越した掛留だけです。')
          +(v.dn===3&&v.q==='P'?'2声では完全4度も不協和として扱います。':''));
      }else{
        const p=prv(i),nx=nxt(i);
        if(p===-2||nx===-2){dis[i]='?';}
        else{
          let kind=null;
          if(p>=0&&nx>=0){
            const d1=V[i].s-V[p].s,d2=V[nx].s-V[i].s;
            if(Math.abs(d1)===1&&Math.abs(d2)===1&&Math.sign(d1)===Math.sign(d2))kind='経';
            else if(s.dur<=1&&Math.abs(d1)===1&&Math.abs(d2)===1)kind='刺';
            else if(s.dur===1&&d1===-1&&d2===-2){const n2=nxt(nx);if(n2===-2||n2===-1||(n2>=0&&V[n2].s-V[nx].s===1))kind='カ';}
          }
          if(kind)dis[i]=kind;
          else if(s.dur===0.5){} // reported once per pair by eighthStep below
          else add('weakdis','err',[i],`弱拍の不協和(${ivName(v)})`,s.dur===1
            ?'弱拍の不協和音は、経過音(同じ方向に順次進行)、刺繍音(隣の音へ行って戻る)、カンビアータ(2度下行した不協和から3度下へ跳び、2度上がる)に限ります。'
            :'2分音符の弱拍に置ける不協和音は、経過音(前後とも同じ方向への順次進行)だけです。');
        }
      }
      continue;
    }
    if(i===fi&&s.m===0){ // only the opening bar: notes written out of order (e.g. the cadence first) are not "the start"
      if(!v.perfect)add('first','err',[i],'開始は完全協和音程で','最初の音程は完全協和音程(対旋律が上なら同度・5度・8度)にします。');
      else if(!above&&v.dn===4)add('first','err',[i],'下声での5度開始','対旋律が下のとき5度で始めると、最低音が終止音と違う音になり旋法があいまいになります。同度かオクターヴで始めます。');
    }else if(i===L-1){
      if(!(v.perfect&&v.dn===0))add('last','err',[i],'終止は同度かオクターヴで','最後の音程は同度またはオクターヴにします。');
    }else if(v.d===0&&strong)add('unison','err',[i],sp===1?'途中の同度':'拍頭の同度',sp===1?'同度では2声部がひとつに溶けてしまうため、開始と終止以外では使いません。':'同度は開始と終止以外の拍頭では使いません(弱拍なら使えます)。');
    if(v.d>9)add('spacing','warn',[i],'声部間が離れすぎ',`${ivName(v)}は広すぎます。2声部の間隔は10度以内が目安です。`);
  }

  for(let i=1;i<L;i++){const a=iv[i-1],b=iv[i];if(!a||!b)continue;
    const m=motion(cf[S[i-1].m],cf[S[i].m],V[i-1],V[i]);
    mo[i]=(m==='similar'&&a.dn===b.dn)?'parallel':m;
    if(motionAt[i])put(motionAt[i]); // parallel, contrary or hidden
  }
  const beatPairs=[];
  if(sp===2||sp===3||sp===5)for(let m=1;m<n;m++)beatPairs.push([at[(m-1)+':0'],at[m+':0'],'拍頭間の平行','弱拍をはさんでも、連続する拍頭の完全協和音程が同じ方向へ動くと平行に聞こえます。',sp===2?'err':'warn']);
  if(sp===4)for(let m=1;m<n-1;m++)beatPairs.push([at[(m-1)+':2'],at[m+':2'],'弱拍間の平行','掛留をはさんでも、準備音どうしの平行5度・8度は響きが残るので避けます。','warn']);
  for(const[i0,i1,t,x,lv]of beatPairs){
    if(i0==null||i1==null||i1===i0+1||!iv[i0]||!iv[i1])continue;const a=iv[i0],b=iv[i1];
    if(a.perfect&&b.perfect&&a.dn===b.dn&&!a.crossed&&!b.crossed&&motion(cf[S[i0].m],cf[S[i1].m],V[i0],V[i1])==='similar')
      add('beatpar',lv,[i0,i1],`${t}(${b.dn===4?'5度':'8度'})`,x);
  }
  if(sp===1){let run=[];
    for(let i=1;i<=L;i++){const cont=i<L&&mo[i]==='parallel'&&iv[i]&&iv[i].cons&&!iv[i].perfect;
      if(cont){if(!run.length)run=[i-1];run.push(i);}
      else{if(run.length>3){const v=iv[run[0]];add('run','warn',run.slice(),`${v.dn===2?'3度':'6度'}が${run.length}回連続`,'同じ種類の不完全協和音程が並行で続くと、声部の独立性が弱まります。3回程度までにします。');}run=[];}}
  }

  const P=[];for(let i=0;i<L;i++)if(atk[i])P.push(i);
  let leaps=0;
  for(let k=1;k<P.length;k++){const i0=P[k-1],i1=P[k],p=V[i0],q=V[i1];if(!p||!q)continue;
    const d=q.s-p.s,ad=Math.abs(d),semi=midi(q)-midi(p);
    if(ad===0){
      if(semi!==0)add('chromatic','err',[i0,i1],'半音階的進行',`${nameOf(p)}→${nameOf(q)}のような同じ音名の半音移動は、旋法的な旋律では使いません。`);
      else add('repeat','warn',[i0,i1],'同音反復',sp===4?'タイを使わずに同じ音を繰り返すと旋律が停滞します。':'同じ音の反復は旋律が停滞して聞こえるため控えます。');
      continue;}
    if(ad>=2)leaps++;
    const mi=interval(d>0?p:q,d>0?q:p);
    if(leapAt[i1])put(leapAt[i1]); // leap (a 7th or more than an octave) comes first, as before
    else if(mi.q==='A'||mi.q==='d')add('leapAug','err',[i0,i1],`${ivName(mi)}の跳躍`,'増・減音程(特に三全音)の旋律的進行は禁じられています。');
    else if(ad===5){
      if(d<0)add('sixth','warn',[i0,i1],'下行6度の跳躍','6度の跳躍は上行の短6度に限るのが原則です。');
      else if(mi.q==='M')add('sixth','warn',[i0,i1],'上行長6度の跳躍','6度の跳躍は上行の短6度に限るのが原則です。');
    }
  }
  for(let k=1;k<P.length-1;k++){const a=V[P[k-1]],b=V[P[k]],c2=V[P[k+1]];if(!a||!b||!c2)continue;
    const d1=b.s-a.s,d2=c2.s-b.s,cols=[P[k-1],P[k],P[k+1]];
    if(Math.abs(d1)>=3&&!(Math.sign(d2)===-Math.sign(d1)&&Math.abs(d2)<=2))add('comp','warn',cols,'跳躍の後の埋め合わせ','4度以上の跳躍の後は、反対方向へ順次進行(3度まで)で戻ります。');
    else if(Math.abs(d1)>=2&&Math.abs(d2)>=2&&Math.sign(d1)===Math.sign(d2)&&Math.abs(d1+d2)>4)add('twoLeaps','warn',cols,'同方向への連続跳躍','同じ方向に跳躍を重ねると旋律の輪郭が崩れます(三和音の分散程度まで)。');
  }
  const filled=P.filter(i=>V[i]);
  const missing=P.filter(i=>!V[i]&&!S[i].optRest).length;
  let span=0;
  if(filled.length>=2){
    const ss=filled.map(i=>V[i].s),mx=Math.max(...ss),mn=Math.min(...ss);span=mx-mn;
    if(ambitus)put(ambitus);
    const hm=Math.max(...filled.map(i=>midi(V[i]))),tops=filled.filter(i=>midi(V[i])===hm);
    if(tops.length>1&&!missing&&sp!==3&&sp!==5)add('climax','warn',tops,'最高音が複数回',`最高音(${nameOf(V[tops[0]])})が${tops.length}回現れます。頂点を一度にすると旋律の形がはっきりします。`);
    if(tops.length>2&&!missing&&(sp===3||sp===5))add('climax','warn',tops,'最高音が何度も現れる',`最高音(${nameOf(V[tops[0]])})が${tops.length}回現れます。頂点ははっきり一度にまとめます。`);
  }
  const fin=L-1,la=prv(fin);
  for(const i of filled){const x=V[i];if(!x.a)continue;
    if((i===la&&x.a===1)||(LETTERS[x.s%7]==='B'&&x.a===-1))continue;
    add('ficta','warn',[i],'変化音の使用',`${nameOf(x)}:変化音は終止の導音(♯)とB♭にほぼ限られます。`);}
  if(V[fin]&&la>=0){
    if(Math.abs(V[fin].s-V[la].s)!==1)add('cadStep','err',[la,fin],'終止は順次進行で','対旋律は隣の音から順次進行で終止音に入ります。');
    const pen=iv[la],cfStep=cf[n-1].s-cf[n-2].s;
    if(pen&&!pen.crossed&&pen.cons&&Math.abs(cfStep)===1&&S[la].m===n-2){
      const wantDn=(above===(cfStep<0))?5:2,cpUp=V[fin].s>V[la].s,wantQ=wantDn===5?'M':'m';
      if(pen.dn===wantDn&&cpUp&&pen.q!==wantQ){const fix={s:V[la].s,a:V[la].a+1};
        add('leading','err',[la],'導音を半音上げる',`終止の直前は${wantDn===5?'長6度':'短3度'}にして、対旋律を半音で終止音へ導きます。ここは${nameOf(fix)}にします。`);}
      else if(pen.dn!==wantDn)add('cadForm','err',[la,fin],'終止の形',wantDn===5
        ?`定旋律が${cfStep<0?'上から':'下から'}終止音に入るので、終止の直前は6度にして、2声部が反対方向へ順次進行してオクターヴに入ります。`
        :`定旋律が${cfStep<0?'上から':'下から'}終止音に入るので、終止の直前は3度(または10度)にして、2声部が反対方向へ順次進行して同度(またはオクターヴ)に入ります。`);
    }
  }
  if(sp===5){
    const pairs=[];for(let i=0;i+1<L;i++)if(S[i].dur===0.5&&S[i+1].dur===0.5&&S[i].m===S[i+1].m&&S[i].b%1===0){pairs.push([i,i+1]);i++;}
    pairs.forEach(([i,j])=>{const m=S[i].m;
      if(m===0||m>=n-2)add('eighthPlace','err',[i,j],'8分音符の位置','8分音符は最初の小節と終止(最後の2小節)では使いません。途中の小節の弱い拍で使います。');
      if(!V[i]||!V[j])return;
      const p=prv(i),nx=nxt(j),bad=[];
      if(p>=0&&Math.abs(V[i].s-V[p].s)!==1)bad.push(p);
      if(Math.abs(V[j].s-V[i].s)!==1)bad.push(i);
      if(nx>=0&&Math.abs(V[nx].s-V[j].s)!==1)bad.push(nx);
      if(bad.length)add('eighthStep','err',[...new Set([i,j,...bad])].sort((a,b)=>a-b),'8分音符の順次進行','8分音符の組は、前の音から順次進行で入り、2つの間も順次、次の音へも順次進行で出ます(経過音・刺繍音の形)。跳躍や同音反復は使いません。');
      else if(V[j].s>V[i].s)add('eighthUp','warn',[i,j],'8分音符の上行','8分音符の組は下行が基本です。上行は使えますが、下行で書けないか確かめましょう。');
    });
    if(pairs.length>=3)add('eighthMany','warn',pairs.flat(),`8分音符の組が${pairs.length}つ`,'8分音符は飾りなので、1曲に1〜2組までにします。');
  }
  if(sp===4){const br=[];for(let m=0;m<=n-3;m++)if(c.ties&&c.ties[m]===false)br.push(at[m+':2']);
    if(br.length>2)add('syncBreak','warn',br,`タイを${br.length}回切っています`,'第4類ではシンコペーション(タイ)を続けるのが基本です。切るのは、掛留がうまく続かないときだけにします。');}
  if(sp===5&&c.rhythm){const mid=c.rhythm.slice(1,n-1);
    if(mid.length>2&&mid.every(x=>x===mid[0]))add('rhythm','warn',[at['1:0']],'リズムが単調','第5類では小節ごとにリズムを変え、2分音符・4分音符・タイを組み合わせます。');
    else if(!c.rhythm.slice(0,n-2).some(x=>PATTERNS[x]&&PATTERNS[x].tie))add('rhythm','warn',[at['1:0']],'掛留がない','第5類では、タイを使った掛留を少なくとも1回入れます。');}

  if(placed!==found.length)throw new Error(`analyze: コアの指摘 ${found.length} 件のうち ${placed} 件しか並べられなかった`);
  issues.sort((a,b)=>(a.lv===b.lv?0:a.lv==='err'?-1:1)||a.cols[0]-b.cols[0]);
  let moves=0,contra=0,perf=0;
  for(let m=1;m<n;m++){const i1=at[m+':0'],i0=i1-1;if(i0<0||!V[i0]||!V[i1])continue;
    const t=motion(cf[m-1],cf[m],V[i0],V[i1]);if(t!=='none'){moves++;if(t==='contrary')contra++;}}
  for(let m=1;m<n-1;m++){const i=at[m+':0'];if(iv[i]&&iv[i].perfect)perf++;}
  // ctx.levels ({ruleId:'err'|'warn'|'off'}) re-labels findings after the fact; where each rule draws its line is unchanged.
  const lvs=c.levels, out=lvs?issues.filter(x=>lvs[x.id]!=='off').map(x=>lvs[x.id]?{...x,lv:lvs[x.id]}:x):issues;
  return {issues:out,iv,mo,dis,missing,complete:missing===0,la,stats:{moves,contra,perf,leaps,span:filled.length>=2?span+1:null}};
}

/* ================= grading =================
 * Based on classroom penalty rubrics (Nancy Rogers, FSU, Species Counterpoint Grading Guidelines):
 * 3 / 2 / 1 points by severity, escalating deductions for repeated weaknesses, and global deductions.
 */
const POINTS={parallel:3,contrary:3,hidden:2,dissonance:2,weakdis:2,susp:2,prep:2,beatpar:2,eighthStep:2};
function grade(r,c){
  const items=r.issues.map(x=>{
    let pts=POINTS[x.id]||1;
    if(x.id==='run')pts=Math.max(1,x.cols.length-3); // 4 in a row: 1 point, 5: 2 points ...
    return {id:x.id,t:x.t,pts,cols:x.cols};
  });
  const global=[],n=c.cf.length,mid=Math.max(1,n-2),ratio=r.stats.perf/mid;
  if(r.complete){
    if(ratio>1/2)global.push({t:'完全協和の使いすぎ(途中の拍頭の半分を超える)',pts:2});
    else if(ratio>1/3)global.push({t:'完全協和が多め(途中の拍頭の3分の1を超える)',pts:1});
  }
  const total=items.reduce((a,x)=>a+x.pts,0)+global.reduce((a,x)=>a+x.pts,0);
  const pass=r.complete&&!r.issues.some(x=>x.lv==='err');
  return {total,items,global,pass,complete:r.complete};
}

/* ================= solver ================= */
const STRICT=new Set(['beatpar','comp','sixth','spacing','ambitus','twoLeaps','repeat','climax','run','eighthUp','eighthMany']);
// The randomized depth-first search has a heavy tail: one unlucky early choice can keep it backtracking until the
// time limit. So the strict pass restarts with fresh random orders and a growing time slice, keeping the answer
// with the fewest findings. It returns as soon as one has none, or when several restarts in a row bring no
// improvement (some cantus firmi admit no answer free of warnings, and searching on only burns time).
function solve(sp,cf,above,S,rhythm,ties,limitMs){
  const t0=performance.now(),strictMs=limitMs*0.6;let best=null,bestW=Infinity,slice=80,stale=0;
  while(performance.now()-t0<strictMs&&!(best&&stale>=4)){
    const r=solveOnce(sp,cf,above,S,rhythm,ties,Math.min(slice,strictMs-(performance.now()-t0)),true);
    stale++;
    if(r){const w=analyze({sp,cf,above,slots:S,vals:valsOf(S,r),rhythm,ties}).issues.length;
      if(w<bestW){bestW=w;best=r;stale=0;}if(w===0)return r;}
    slice*=1.5;
  }
  return best||solveOnce(sp,cf,above,S,rhythm,ties,limitMs*0.4,false);
}
function solveOnce(sp,cf,above,S,rhythm,ties,limitMs,strict){
  const n=cf.length,L=S.length,ss=cf.map(x=>x.s);
  const lo=above?Math.min(...ss):Math.min(...ss)-9, hi=above?Math.max(...ss)+9:Math.max(...ss);
  const order=S.filter(s=>editable(s)&&!s.optRest).map(s=>s.i);
  const laPos=order[order.length-2];
  const cp={};let best=null,bestW=Infinity;const t0=performance.now();let stop=false;
  const ctx=()=>({sp,cf,above,slots:S,vals:valsOf(S,cp),rhythm,ties});
  function rec(k){
    if(stop)return true;
    if(performance.now()-t0>limitMs){stop=true;return true;}
    if(k===order.length){const r=analyze(ctx());if(r.issues.some(x=>x.lv==='err'))return false;
      if(r.issues.length<bestW){bestW=r.issues.length;best={...cp};}return r.issues.length===0;}
    const i=order[k],s=S[i],prev=k>0?cp[skey(S[order[k-1]])]:null,cfN=cf[s.m];
    const mustCons=s.b===0||s.tieNext||sp===1||i===L-1;
    const cands=[];
    for(let st=lo;st<=hi;st++)for(const a of(i===laPos?[0,1]:[0])){
      const note={s:st,a},v=vInfo(cfN,note,above);if(v.crossed||(strict&&v.d>9))continue;
      const ad=prev?Math.abs(st-prev.s):0;
      if(prev&&(ad===0||ad===6||ad>7))continue;
      if(s.dur===0.5&&prev&&ad!==1)continue;
      if(!v.cons&&(mustCons||ad!==1))continue;
      if(!v.cons&&s.dur>=4)continue;
      cands.push({note,r:Math.random()+(ad<=1?0:ad===2?(sp===3?0.5:0.3):ad===7?1.4:0.9)+(v.cons?0:0.35)});
    }
    cands.sort((x,y)=>x.r-y.r);
    const key=skey(s);
    for(const c of cands){cp[key]=c.note;
      const r=analyze(ctx());
      if(!r.issues.some(x=>x.lv==='err'||(strict&&STRICT.has(x.id)&&x.cols.includes(i)))&&rec(k+1))return true;
      if(stop)break;}
    delete cp[key];return false;
  }
  rec(0);return best;
}

/* ================= cantus firmus ================= */
const pickOne=a=>a[Math.floor(Math.random()*a.length)];
function melBad(a,b){
  const d=b.s-a.s,ad=Math.abs(d);
  if(ad===0)return midi(a)===midi(b)?'同音の反復':'半音階的な動き';
  const mi=interval(d>0?a:b,d>0?b:a);
  if(mi.q==='A'||mi.q==='d')return `${ivName(mi)}の跳躍`;
  if(ad===6)return '7度の跳躍';
  if(ad>7)return 'オクターヴを超える跳躍';
  if(ad===5&&(d<0||mi.q!=='m'))return `${d<0?'下行':'上行'}${ivName(mi)}の跳躍`;
  return null;
}
function cfIssues(c,strict){
  const out=[],n=c.length,pos=(i,j)=>j==null?`第${i+1}音`:`第${i+1}〜${j+1}音`;
  if(midi(c[0])!==midi(c[n-1]))out.push('最初と最後の音が同じ音(終止音)ではありません。');
  if(Math.abs(c[n-1].s-c[n-2].s)!==1)out.push('終止音へは順次進行で入ります。');
  for(let i=1;i<n;i++){const m=melBad(c[i-1],c[i]);if(m)out.push(`${m}があります(${pos(i-1,i)})。`);}
  let run=1;
  for(let i=2;i<n;i++){const d1=c[i-1].s-c[i-2].s,d2=c[i].s-c[i-1].s;
    if(Math.abs(d1)>=4&&!(Math.sign(d2)===-Math.sign(d1)&&Math.abs(d2)<=2))out.push(`5度以上の跳躍の後に反対方向へ戻っていません(${pos(i-2,i)})。`);
    else if(Math.abs(d1)>=2&&Math.abs(d2)>=2&&Math.sign(d1)===Math.sign(d2)&&(Math.abs(d1+d2)>7||(Math.abs(d1)>=3&&Math.abs(d2)>=3)))out.push(`同じ方向に大きな跳躍が続いています(${pos(i-2,i)})。`);
    run=Math.sign(d1)===Math.sign(d2)&&d1?run+1:1;
    if(run===6)out.push(`同じ方向への動きが長く続きます(${pos(i-6,i)})。`);}
  const ss=c.map(x=>x.s),span=Math.max(...ss)-Math.min(...ss);
  if(span>9)out.push('音域が10度を超えています。');
  if(span<3)out.push('音域が狭すぎます(4度未満)。');
  const hm=Math.max(...c.map(midi));if(c.filter(x=>midi(x)===hm).length>1)out.push('最高音が複数回現れます。頂点は一度にします。');
  const tp=[0];for(let i=1;i<n-1;i++){const d1=c[i].s-c[i-1].s,d2=c[i+1].s-c[i].s;if(d1&&d2&&Math.sign(d1)!==Math.sign(d2))tp.push(i);}tp.push(n-1);
  for(let k=1;k<tp.length;k++){const a=c[tp[k-1]],b=c[tp[k]];if(a.s===b.s)continue;const v=interval(a.s<b.s?a:b,a.s<b.s?b:a);
    if((v.dn===3&&v.q==='A')||(v.dn===4&&v.q==='d')){out.push(`旋律の輪郭が三全音になっています(${pos(tp[k-1],tp[k])})。`);break;}
    if(strict&&v.dn===6&&v.d<7){out.push(`旋律の輪郭が7度になっています(${pos(tp[k-1],tp[k])})。`);break;}}
  return out;
}
function genCF(mode,len){
  const fin=N(MODES[mode].f).s,lo=fin-(mode==='phrygian'||mode==='mixolydian'?3:2),hi=fin+8;
  const nat=s=>({s,a:0});
  for(let restart=0;restart<40;restart++){
    const low=(mode==='dorian'||mode==='aeolian'||mode==='ionian'||mode==='mixolydian')&&Math.random()<0.25;
    const pen=low?fin-1:fin+1,notes=new Array(len);notes[0]=nat(fin);notes[len-2]=nat(pen);notes[len-1]=nat(fin);
    let nodes=0;
    const localOk=(i)=>{
      const a=notes[i-1],b=notes[i];if(melBad(a,b)||Math.abs(b.s-a.s)===7)return false;
      if(i>=2){const d1=a.s-notes[i-2].s,d2=b.s-a.s;
        if(Math.abs(d1)>=3&&!(Math.sign(d2)===-Math.sign(d1)&&Math.abs(d2)===1))return false;
        if(Math.abs(d1)>=2&&Math.abs(d2)>=2&&Math.sign(d1)===Math.sign(d2))return false;
        let run=1;for(let j=i;j>=2;j--){const x=notes[j].s-notes[j-1].s,y2=notes[j-1].s-notes[j-2].s;if(Math.sign(x)===Math.sign(y2))run++;else break;}
        if(run>=5)return false;}
      const ss=notes.slice(0,i+1).map(x=>x.s).concat([fin,pen]);if(Math.max(...ss)-Math.min(...ss)>9)return false;
      if(notes.slice(0,i+1).filter(x=>x.s===b.s).length>3)return false;
      if(notes.slice(0,i+1).filter(x=>x.s<fin).length>2)return false;
      if(i>=3&&b.s===notes[i-2].s&&a.s===notes[i-3].s)return false;
      return true;};
    const rec=(i)=>{
      if(++nodes>3000)return false;
      if(i===len-2){
        if(!localOk(len-2)||!localOk(len-1))return false;
        if(cfIssues(notes,true).length)return false;
        const ss=notes.map(x=>x.s),mx=Math.max(...ss),top=ss.indexOf(mx);
        if(top<2||top>len-3||mx-Math.min(...ss)<4||mx-fin<3)return false;
        let leaps=0;for(let k=1;k<len;k++)if(Math.abs(ss[k]-ss[k-1])>=2)leaps++;
        return leaps>=(len>=10?2:1)&&leaps<=Math.max(2,Math.floor((len-1)*0.3));
      }
      const ds=[-4,-3,-2,-1,1,2,3,4,5].map(d=>({d,r:Math.random()*(Math.abs(d)===1?1:Math.abs(d)===2?1.9:2.8)})).sort((x,y)=>x.r-y.r);
      for(const {d} of ds){const st=notes[i-1].s+d;if(st<lo||st>hi)continue;notes[i]=nat(st);if(localOk(i)&&rec(i+1))return true;}
      notes[i]=undefined;return false;};
    if(rec(1))return notes.map(x=>({s:x.s,a:0}));
  }
  return null;
}
function cfSolvable(c,sps,ms){
  const n=c.length;
  for(const spp of sps)for(const above of[true,false]){
    const rh=spp===5?defaultRhythm(n):[],S=buildSlots(spp,n,rh,[]);
    if(!solve(spp,c,above,S,rh,[],ms))return false;}
  return true;
}
function parseCF(text){
  const toks=text.trim().split(/[\s,、・]+/).filter(Boolean);
  if(toks.length<5)return {err:'5音以上入力してください。'};
  if(toks.length>16)return {err:'16音までにしてください。'};
  const out=[];
  for(const t of toks){
    const m=t.match(/^([A-Ga-g])(#|♯|b|♭|is|es)?(\d)?$/);
    if(!m)return {err:`「${t}」を音名として読めません。D4、F#4、Bb3 のように書いてください。`};
    const L=LETTERS.indexOf(m[1].toUpperCase()),a=m[2]?(/[#♯]|is/.test(m[2])?1:-1):0;
    let s;
    if(m[3]!=null)s=+m[3]*7+L;
    else if(!out.length){s=4*7+L;if(s>32)s-=7;}
    else{const p=out[out.length-1].s;s=Math.floor(p/7)*7+L;if(s-p>3)s-=7;else if(p-s>3)s+=7;}
    out.push({s,a});
  }
  const ss=out.map(x=>x.s);
  if(Math.min(...ss)<21||Math.max(...ss)>37)return {err:'音域はA2〜E5の範囲にしてください(大譜表に収まる高さ)。'};
  return {notes:out};
}

/* 規則を満たし、指定した類すべてで解ける定旋律を探す(時間予算つき) */
const LEN={short:[8,9],mid:[10,11],long:[12,14]};
function genCFChecked(modeSel,lenSel,sps,budgetMs){
  const t0=performance.now();
  for(let k=0;k<40&&performance.now()-t0<budgetMs;k++){
    const m=modeSel==='random'?pickOne(Object.keys(MODES)):modeSel,[a,b]=LEN[lenSel]||LEN.mid,len=a+Math.floor(Math.random()*(b-a+1));
    const c=genCF(m,len);if(!c||!cfSolvable(c,sps,500))continue;
    return {mode:m,notes:c};
  }
  return null;
}

/* ================= review questions ================= */
function makeQuestion(rule,prefSp){
  const opts=INJECT[rule];if(!opts)return null;
  let sp=prefSp&&opts.includes(prefSp)?prefSp:opts[Math.floor(Math.random()*opts.length)];
  for(let attempt=0;attempt<9;attempt++){
    if(attempt===5)sp=opts[0];
    let c,label;
    if(Math.random()<0.5){const k=FUX[Math.floor(Math.random()*FUX.length)][0];c=FUX_NOTES[k];label=`${MODES[k].name}(フックス)`;}
    else{const m=pickOne(Object.keys(MODES));c=genCF(m,9+Math.floor(Math.random()*4));if(!c)continue;label=`${MODES[m].name}(自動生成)`;}
    const above=Math.random()<0.6,n=c.length;
    const rhythm=sp===5?defaultRhythm(n):[],ties=[];
    if(sp===5&&rule.startsWith('eighth')&&n>=6)rhythm[2]='hqee';
    const S=buildSlots(sp,n,rhythm,ties);
    const sol=solve(sp,c,above,S,rhythm,ties,1400);if(!sol)continue;
    const base={sp,cf:c,above,slots:S,rhythm,ties};
    // The relaxed solver pass may keep a warning of this very rule; such an answer cannot serve as the model answer.
    if(analyze({...base,vals:valsOf(S,sol)}).issues.some(x=>x.id===rule))continue;
    const cands=[];
    S.forEach(sl=>{if(!editable(sl)||sl.optRest)return;const k=skey(sl),cur=sol[k];if(!cur)return;
      const tries=[];for(let st=cur.s-6;st<=cur.s+6;st++)if(st!==cur.s)tries.push({s:st,a:0});
      tries.push({s:cur.s,a:cur.a?0:1});
      tries.forEach(nt=>{const cp=Object.assign({},sol);cp[k]=nt;
        const r=analyze({...base,vals:valsOf(S,cp)});const hits=r.issues.filter(x=>x.id===rule);if(!hits.length)return;
        const other=r.issues.filter(x=>x.id!==rule&&x.lv==='err').length;cands.push({cp,other,hits:hits.length,cols:hits[0].cols,lv:hits[0].lv});});});
    if(!cands.length)continue;
    // Prefer one finding of the rule and nothing else wrong: the question says there is exactly one place to fix.
    const mn=Math.min(...cands.map(x=>x.other*10+x.hits));const pool=cands.filter(x=>x.other*10+x.hits===mn);
    const pick=pool[Math.floor(Math.random()*pool.length)];
    return {rule,sp,cf:c,label,above,rhythm,ties,cp:pick.cp,answer:sol,target:pick.cols,lv:pick.lv,checked:false,result:null};
  }
  return null;
}

/* ================= saved data (storage keys and rule ids) =================
 * localStorage は app.js が読み書きする。ここは、読んだ文字列から保存データを決める純粋な部分だけ(Node でテストするため)。
 * 段階3a で規則 id を改めた(antiparallel→contrary、leapBig→leap、range→ambitus。ruleset の legacyId)ので、
 * 保存のキーを gradus-v2 から gradus-v3 に移した。gradus-v2 は書き換えず、消さない(古い版に戻しても設定が残るように)。 */
const STORE_KEY='gradus-v3',OLD_STORE_KEY='gradus-v2';
const RENAMED={};RULESET.rules.forEach(e=>{if(e.legacyId)RENAMED[e.legacyId]=e.rule;});
const isPlain=o=>!!o&&typeof o==='object'&&!Array.isArray(o);
// 保存データ(または書き出した記録の data)の中の規則 id を新しい id に直したコピーを返す。元のデータは変えない。
// 規則 id が入るのは prefs.levels(判定の基準)と stats(よく間違える規則)のキーだけ(history はプリセット名しか持たない)。
// 旧 id と新 id が両方あるとき: levels は新 id を採り、stats は回数を足す(t・sp は新しい方)
function migrateIds(d){
  if(!isPlain(d))return d;
  const out=Object.assign({},d);
  if(isPlain(d.prefs)&&isPlain(d.prefs.levels)){
    const lv={},src=d.prefs.levels;
    for(const[k,v]of Object.entries(src))if(!RENAMED[k])lv[k]=v;
    for(const[k,v]of Object.entries(src))if(RENAMED[k]&&!(RENAMED[k]in lv))lv[RENAMED[k]]=v;
    out.prefs=Object.assign({},d.prefs,{levels:lv});
  }
  if(isPlain(d.stats)){
    const st={};
    for(const[k,v]of Object.entries(d.stats)){
      const id=RENAMED[k]||k,cur=st[id];
      if(!isPlain(v)||!cur||!isPlain(cur)){if(!cur)st[id]=isPlain(v)?Object.assign({},v):v;continue;}
      const m=Object.assign({},cur);
      for(const c of ['n','nw','r','w'])if(Number.isFinite(v[c]))m[c]=(Number.isFinite(m[c])?m[c]:0)+v[c];
      if(Number.isFinite(v.t)&&!(m.t>=v.t)){m.t=v.t;if(v.sp!==undefined)m.sp=v.sp;}
      st[id]=m;
    }
    out.stats=st;
  }
  return out;
}
// get(key) は保存の文字列(無ければ null)を返す関数。gradus-v3 があればそれを、無ければ gradus-v2 を読んで id を直す。
// 返す from が gradus-v3 でなければ、呼ぶ側が gradus-v3 に書く(gradus-v2 には書かない)。読めないキーは無いものとして扱う
function readStore(get){
  const parse=k=>{try{const s=get(k);return s?JSON.parse(s):null;}catch(e){return null;}};
  for(const k of [STORE_KEY,OLD_STORE_KEY]){const d=parse(k);if(isPlain(d))return {data:migrateIds(d),from:k};}
  return {data:null,from:null};
}

/* ================= score data (dojo-shared core score.js) =================
 * GR の形 {sp, cf, above, cp, rhythm, ties} ⇔ コアの楽譜データ(dojo-score/1)。保存形式 gradus-v3 は変えない(ここは変換だけ)。
 * これで解答を MusicXML(コアの musicxml.js)や他のアプリに渡せる形にする。
 * 楽譜データ: 4/4、4分音符 = 1(スロットの b・dur と同じ単位)。声部は上から [対旋律, 定旋律](above)か [定旋律, 対旋律]。
 *   定旋律(id 'cf'、role given)= 小節ごとの全音符。対旋律(id 'cp'、role answer)= スロットごとの Event:
 *     休符のスロット(第4類・第5類の休符)と、空の optRest(第2・3類の頭)は休符 []。まだ書いていない音は未入力 null。
 *     タイで続くスロットは tieFrom(音は元のスロットの音)、タイの元は tieNext。
 *   meta.gradus = {sp, rhythm, ties}: リズム型・タイの配列は、音の並びだけでは元の配列に戻らない所がある
 *     (最後の小節のリズム型、最後の2小節のタイ、休符どうしのタイなど)ので、元の配列を持たせる。
 * fromScore(score, opts) → {data: {sp, cf, above, cp, rhythm, ties}, warnings: [{code, …}], candidates: [類…]}。GR の形にできなければ例外。
 *   candidates は、meta.gradus を使わずに音の並びだけで合う類の一覧(小さい順。T26 のメモ ①・DESIGN 4.5: 2つ以上なら利用者に選ばせる)。
 *   opts.sp を渡すと、その類が合えばその類で読む(合わなければ例外)。
 *   meta.gradus があり、それで作ったスロットが楽譜の音の並びと合えば、その sp・rhythm・ties を使う。
 *   無ければ(MusicXML から読んだ楽譜など)音の並びから決める: 類は第1類から順に合うものを採る(第2類と、タイの無い第4類・
 *   頭が休符で2分音符だけの第5類は音の並びが同じなので、小さい類になる)。リズム型は小節ごとに型の一覧から合うもの。
 *   休符になっている音(MusicXML の書き出しで未入力を休符にしたもの。D31 ①)は未入力として読む(warnings に emptyAsRest)。 */
const qf=x=>DC.frac(Math.round(x*8),8);
const okAlter=p=>p&&Number.isInteger(p.step)&&[-1,0,1].includes(p.alter);
const jsonArr=a=>Array.from(Array.isArray(a)?a:[],x=>x===undefined?null:x);
function toScore(g){
  const n=g.cf.length,rhythm=jsonArr(g.rhythm),ties=jsonArr(g.ties),S=buildSlots(g.sp,n,rhythm,ties),V=valsOf(S,g.cp||{});
  const cpEvents=S.map((s,i)=>{
    const e={t:qf(s.m*4+s.b),dur:qf(s.dur),pitches:s.rest||(s.optRest&&!V[i])?[]:V[i]?[core(V[i])]:null};
    if(s.tiedFrom!=null)e.tieFrom=true;if(s.tieTo!=null)e.tieNext=true;
    if(s.optRest)e.marks=['optional'];   // 省ける休符(第2・3類の頭。浄書で空のときに薄く描く。判定・MusicXML は印の無い休符と同じ。engrave/docs/DESIGN.md 6.2)
    return e;});
  const cp={id:'cp',name:'対旋律',role:'answer',events:cpEvents};
  const cf={id:'cf',name:'定旋律',role:'given',events:g.cf.map((x,m)=>({t:[m*4,1],dur:[4,1],pitches:[core(x)]}))};
  const sc=DC.createScore({meta:{gradus:{sp:g.sp,rhythm,ties}},meter:{beats:4,beatType:4}});
  sc.parts=g.above?[cp,cf]:[cf,cp];
  return sc;
}
// スロットの並び S が、対旋律の Event の並びと合うか(位置・長さ・休符・タイ)。
// 休符([])のタイは見ない(MusicXML の書き出しで未入力を休符にすると、タイが外れるため)
function slotsFit(S,evs){
  if(S.length!==evs.length)return false;
  return S.every((s,i)=>{const e=evs[i],rest=!!e.pitches&&e.pitches.length===0;
    if(!DC.eq(e.t,qf(s.m*4+s.b))||!DC.eq(e.dur,qf(s.dur)))return false;
    if(s.rest&&!rest)return false;
    if(!rest&&(!!e.tieFrom!==(s.tiedFrom!=null)||!!e.tieNext!==(s.tieTo!=null)))return false;
    return true;});
}
// 小節ごとのリズム型を、音の並びから決める(第5類)。型の一覧は PAT_FIRST(最初の小節)・PAT_MID の順に見る
function guessRhythm(evs,n){
  const r=[];
  for(let m=0;m<n;m++){
    if(m===n-1){r[m]='w';continue;}
    const bar=evs.filter(e=>DC.barOf(e.t,{beats:4,beatType:4})===m);
    const d=bar.map(e=>DC.toNumber(e.dur)),last=bar[bar.length-1],first=bar[0];
    const tie=!!(last&&last.tieNext),empty0=!!first&&!(first.pitches&&first.pitches.length);
    const cands=(m===0?PAT_FIRST:PAT_MID).filter(id=>{const p=PATTERNS[id];
      return p.d.length===d.length&&p.d.every((x,k)=>x===d[k])&&(!p.rest||empty0)&&(m>n-3||!!p.tie===tie);});
    // 頭が空なら休符の型を、そうでなければ休符でない型を先に。タイは音の並びのとおり(最後の2小節はタイが付かないので、付かない型を先に)
    cands.sort((a,b)=>(!!PATTERNS[b].rest===empty0)-(!!PATTERNS[a].rest===empty0)||(!!PATTERNS[a].tie-!!PATTERNS[b].tie));
    r[m]=cands.length?cands[0]:null;
  }
  return r;
}
function fromScore(score,opts){
  opts=opts||{};
  const warnings=[],warn=(code,x)=>warnings.push(Object.assign({code},x||{}));
  if(!score||score.schema!=='dojo-score/1'||!Array.isArray(score.parts))throw new Error('楽譜データ(dojo-score/1)でない');
  if(score.parts.length!==2)throw new Error(`声部が2つでない(${score.parts.length})`);
  const m0=score.meter;
  if(!Array.isArray(m0)||m0.length!==1||m0[0].beats!==4||m0[0].beatType!==4)throw new Error('4/4 の楽譜でない');
  let ci=score.parts.findIndex(p=>p.role==='given');
  if(ci<0)ci=score.parts.findIndex(p=>p.id==='cf');
  if(ci<0)throw new Error('定旋律(role given か id cf)の声部が無い');
  const cfp=score.parts[ci],cpp=score.parts[1-ci],above=ci===1;
  const n=cfp.events.length;
  if(n<2)throw new Error('定旋律が短い');
  const cf=cfp.events.map((e,m)=>{
    if(!DC.eq(e.t,[m*4,1])||!DC.eq(e.dur,[4,1])||!e.pitches||e.pitches.length!==1)throw new Error(`定旋律の ${m+1} 小節目が全音符1つでない`);
    const p=e.pitches[0];if(!okAlter(p))throw new Error(`定旋律の ${m+1} 小節目の音の臨時記号が ♯・♭ 1つまでの形でない`);
    return {s:p.step,a:p.alter};});
  const evs=cpp.events;
  // 類・リズム型・タイ: meta.gradus が合えばそれ、無ければ音の並びから
  const tries=[],mg=score.meta&&score.meta.gradus;
  if(mg&&SPECIES[mg.sp])tries.push({sp:mg.sp,rhythm:jsonArr(mg.rhythm),ties:jsonArr(mg.ties),meta:true});
  for(const sp of [1,2,3,4,5]){
    const ties=sp===4?cf.map((_,m)=>{
      if(m>n-3)return false;
      const bar=evs.filter(e=>DC.barOf(e.t,{beats:4,beatType:4})===m),last=bar[bar.length-1];
      return !last||(last.pitches&&!last.pitches.length)?true:!!last.tieNext;}):[];   // 休符で終わる小節はタイが分からないので、GR の既定(タイあり)
    tries.push({sp,rhythm:sp===5?guessRhythm(evs,n):[],ties});
  }
  const fits=tries.filter(x=>slotsFit(buildSlots(x.sp,n,x.rhythm,x.ties),evs));
  const candidates=fits.filter(x=>!x.meta).map(x=>x.sp);
  let hit=fits[0];
  if(opts.sp!=null){hit=fits.find(x=>x.sp===opts.sp);   // meta.gradus が同じ類なら、そのリズム型・タイ(tries の先頭)
    if(!hit)throw new Error(`対旋律の音の並びが、第${opts.sp}類のスロットと合わない`);}
  if(!hit)throw new Error('対旋律の音の並びが、どの類のスロットとも合わない');
  if(mg&&!hit.meta)warn('metaIgnored',{sp:mg.sp});
  const S=buildSlots(hit.sp,n,hit.rhythm,hit.ties),cp={};
  S.forEach((s,i)=>{
    const e=evs[i],ps=e.pitches;
    if(s.rest)return;
    if(s.tiedFrom!=null){
      const src=cp[skey(S[s.tiedFrom])];
      if(ps&&ps.length&&!(src&&src.s===ps[0].step&&src.a===ps[0].alter))warn('tieMismatch',{slot:i});
      return;}
    if(ps===null)return;
    if(!ps.length){if(!s.optRest)warn('emptyAsRest',{slot:i});return;}
    if(ps.length>1)warn('chord',{slot:i});
    if(!okAlter(ps[0])){warn('alter',{slot:i});return;}
    cp[skey(s)]={s:ps[0].step,a:ps[0].alter};
  });
  return {data:{sp:hit.sp,cf,above,cp,rhythm:hit.rhythm,ties:hit.ties},warnings,candidates};
}

function solveFor(sp,cf,above,rhythm,ties,ms){
  const S=buildSlots(sp,cf.length,rhythm||[],ties||[]);
  return solve(sp,cf,above,S,rhythm||[],ties||[],ms);
}

const GE={LEFT,LETTERS,PC,QN,N,midi,nameOf,noteStr,cpy,interval,ivName,vInfo,motion,
  FUX,MODES,FINAL_MODE,FUX_NOTES,modeOf,SPECIES,PATTERNS,PAT_FIRST,PAT_MID,hasEighth,defaultRhythm,RULES,INJECT,
  buildSlots,skey,valsOf,editable,analyze,RULE_LV,PRESETS,POINTS,grade,STRICT,solve,solveOnce,solveFor,
  pickOne,melBad,cfIssues,genCF,cfSolvable,parseCF,genCFChecked,makeQuestion,
  STORE_KEY,OLD_STORE_KEY,RENAMED,migrateIds,readStore,toScore,fromScore};
root.GE=GE;
if(typeof module!=='undefined'&&module.exports)module.exports=GE;
})(typeof self!=='undefined'?self:globalThis);
