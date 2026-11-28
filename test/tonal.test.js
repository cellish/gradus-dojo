// node test/tonal.test.js(調性版。js/tonal.js)
const G=require('../js/engine.js');
const T=require('../js/tonal.js');
const C=Object.assign({},require('../vendor/dojo-shared/core/src/chord.js'),require('../vendor/dojo-shared/core/src/key.js'));
const assert=require('assert');
let pass=0;const t=(name,fn)=>{try{fn();pass++;}catch(e){console.error('FAIL',name,'\n ',e.stack||e.message);process.exitCode=1;}};

t('課題: 7つの進行 × 12の主音 × 長短の、選べる組み合わせすべてで、コード名が読め、バスが和音のバス音で音域の中、どの音も ♯・♭ 1つまで',()=>{
  let n=0;
  for(const p of T.PROGS)for(const mode of ['major','minor'])for(let pc=0;pc<12;pc++){
    const k=T.keyName(pc,mode);assert(k,`${pc} ${mode}`);
    const x=T.makeTask(p.id,k);
    if(!T.progHas(p.id,mode)){assert.equal(x,null,`${p.id} ${mode}`);continue;}
    assert(x,`${p.id}:${k}`);n++;
    assert.equal(T.taskById(x.id),x);assert.equal(x.mode,mode);
    const bass=T.bassOf(x),chords=T.chordsOf(x);assert.equal(chords.length,bass.length);
    chords.forEach((c,m)=>{const sp=C.chordSpelling(c),want=sp.bass||sp.root,b=bass[m];
      assert.equal(b.s%7,want.letter,`${x.id} ${m+1}`);assert.equal(b.a,want.alter,`${x.id} ${m+1}`);
      const mi=G.midi(b);assert(mi>=40&&mi<=62,`${x.id} ${m+1}: ${mi}`);
      for(const t of sp.tones)assert(Math.abs(t.alter)<=1,`${x.id} ${c.name||''}`);});
    assert.deepEqual(T.taskFromScore(T.toScore(x,{sp:1,cp:{}})),{key:x.key,chords:x.chords,bass:x.bass},x.id);
  }
  assert.equal(n,(5*2+2)*12);
  // 不自然な形しか無い組み合わせ(利用者の決定 2026-11-29)
  assert(!T.progHas('p4','minor')&&!T.progHas('p7','major'));
  // 綴り: 調号の少ない方、重嬰が要る短調は異名の調
  assert.deepEqual([1,6,8,3].map(pc=>T.keyName(pc,'major')),['Db','F#','Ab','Eb']);
  assert.deepEqual([1,8,3,10].map(pc=>T.keyName(pc,'minor')),['C#m','Abm','Ebm','Bbm']);
});
t('課題: 今までの id は新しい id に読み替え、選び方(ランダムを含む)から課題を作る',()=>{
  assert.equal(T.taskById('t-a-2').id,'p7:Am');assert.equal(T.taskById('t-c-3').id,'p5:C');assert.equal(T.taskById('nope'),null);
  let i=0;const rnd=()=>((i++*0.37)%1);
  const cur=T.taskById('p3:D');
  // 決めた欄はその値、ランダムの欄は redraw しなければ今の値
  assert.equal(T.pickTask({prog:'random',root:2,mode:'minor'},cur,false,rnd).id,'p3:Dm');
  assert.equal(T.pickTask({prog:'p1',root:'random',mode:'random'},cur,false,rnd).id,'p1:D');
  // 今の値の進行がその長短に無ければ、ランダムの欄を引き直す(p4 は長調だけ)
  const t4=T.pickTask({prog:'random',root:0,mode:'minor'},T.taskById('p4:C'),false,rnd);assert(t4&&t4.mode==='minor'&&t4.key==='Cm'&&t4.prog!=='p4',t4&&t4.id);
  // 全部ランダムで引き直すと、選べる組み合わせだけが出る
  for(let k=0;k<200;k++){const t=T.pickTask({prog:'random',root:'random',mode:'random'},cur,true);assert(t&&T.progHas(t.prog,t.mode));}
  assert.equal(T.pickTask({prog:'p7',root:0,mode:'major'},cur,true),null);   // 選べない組み合わせ
});
t('課題集: 代表の10題(今までの課題集にあたるもの)。id が重ならず、長調7つ・短調3つ',()=>{
  assert.equal(T.TASKS.length,10);
  assert.equal(new Set(T.TASKS.map(x=>x.id)).size,10);
  assert.equal(T.TASKS.filter(x=>/m$/.test(x.key)).length,3);
});
t('課題集: どのコード名もコアで読め、1小節に1和音で、与えたバスが和音のバス音(D34)で音域 E2〜D4 の中',()=>{
  for(const x of T.TASKS){
    const bass=T.bassOf(x),chords=T.chordsOf(x);
    assert.equal(chords.length,bass.length,x.id);
    chords.forEach((c,m)=>{
      const sp=C.chordSpelling(c),want=sp.bass||sp.root,b=bass[m];
      assert.equal(b.s%7,want.letter,`${x.id} ${m+1}小節目`);assert.equal(b.a,want.alter,`${x.id} ${m+1}小節目`);
      const mi=G.midi(b);assert(mi>=40&&mi<=62,`${x.id} ${m+1}小節目のバスが音域外: ${mi}`);
    });
    C.parseKey(x.key);
  }
});
t('課題 → 楽譜データ → 課題が元に戻る(調・和音・バス)',()=>{
  for(const x of T.TASKS){
    const sc=T.toScore(x,{sp:3,cp:{}});
    assert.deepEqual(sc.parts.map(p=>[p.id,p.role]),[['S','answer'],['B','given']]);
    assert.deepEqual(T.taskFromScore(sc),{key:x.key,chords:x.chords,bass:x.bass},x.id);
    assert.equal(sc.meta.gradus.task,x.id);assert.equal(sc.meta.gradus.ed,'tonal-2v');
  }
});
t('楽譜データの解答は GR の形に戻る(engine.js の fromScore。バスが定旋律の位置)',()=>{
  const x=T.taskById('t-c-1'),cp={'0:0':G.N('E4'),'0:2':G.N('G4'),'1:0':G.N('A4'),'1:2':G.N('C5'),'2:0':G.N('B4'),'2:2':G.N('D5'),'3:0':G.N('C5')};
  const r=G.fromScore(T.toScore(x,{sp:2,cp}));
  assert.equal(r.data.sp,2);assert.equal(r.data.above,true);assert.deepEqual(r.data.cp,cp);
  assert.deepEqual(r.data.cf.map(G.noteStr).join(' '),x.bass);
});

// 解答例(tools/tonal-solve.js が作った test/tonal-solutions.json)を GR の ctx にする
const SOL=require('./tonal-solutions.json').solutions;
const ctxOf=(task,sp,cpStr,rhythm=[],ties=[],levels)=>{
  const cf=T.bassOf(task),S=G.buildSlots(sp,cf.length,rhythm,ties),cp={};
  for(const k in cpStr)cp[k]=G.N(cpStr[k]);
  return {sp,cf,above:true,slots:S,vals:G.valsOf(S,cp),rhythm,ties,levels};
};
// 書く順に音を並べた文字列('-' は未入力。第2・3類の頭の休符にできる位置も数える)→ cp
const line=(task,sp,str,rhythm=[],ties=[])=>{const S=G.buildSlots(sp,T.bassOf(task).length,rhythm,ties),cp={},toks=str.split(/\s+/);
  S.filter(G.editable).forEach((s,k)=>{if(toks[k]&&toks[k]!=='-')cp[G.skey(s)]=toks[k];});return cp;};
const ids=r=>r.issues.map(x=>x.id);
const STRICT_ONLY=['dissonance','weakdis','ficta','cadStep','leading','cadForm','chromatic','leapAug','ambitus'];

t('どの課題も「誤り」なしに解ける(代表の10題 × 第1〜5類と、ほかの進行 × 長短 × 主音3つの第1・4類。解答例を tonal-2v で判定し直す)',()=>{
  for(const x of T.TASKS)for(const sp of [1,2,3,4,5])assert(SOL.some(y=>y.task===x.id&&y.sp===sp),`${x.id} 第${sp}類の解答例が無い`);
  for(const p of T.PROGS)for(const mode of ['major','minor'])if(T.progHas(p.id,mode))
    assert(SOL.filter(y=>{const t=T.taskById(y.task);return t.prog===p.id&&t.mode===mode;}).length>=6,`${p.id} ${mode}`);
  for(const s of SOL){const x=T.taskById(s.task),sp=s.sp;assert(x,s.task);
    const r=T.analyze(ctxOf(x,sp,s.cp,s.rhythm,s.ties),x),g=T.grade(r);
    assert(r.complete,`${x.id} 第${sp}類: 未入力 ${r.missing}`);
    assert.deepEqual(r.issues.filter(i=>i.lv==='err').map(i=>i.x),[],`${x.id} 第${sp}類`);
    assert(g.pass,`${x.id} 第${sp}類`);assert.equal(g.total,r.issues.reduce((a,i)=>a+T.pointsOf(i),0));
  }
});
t('判定の列はスロットと1対1(全課題 × 第1〜5類、書きかけも)',()=>{
  for(const s of SOL){const x=T.taskById(s.task),c=ctxOf(x,s.sp,s.cp,s.rhythm,s.ties);
    const v=T.viewOf(c,x);assert.equal(v.columns.length,c.slots.length);
    c.slots.forEach((sl,i)=>assert.equal(v.columns[i].t[0]/v.columns[i].t[1],sl.m*4+sl.b,`${s.task} ${s.sp} ${i}`));
    T.analyze(ctxOf(x,s.sp,{},s.rhythm,s.ties),x);   // 何も書いていなくても例外にならない
  }
});
t('厳格版だけの規則(不協和・ficta・終止の形など)は調性版では出ない',()=>{
  const x=T.taskById('t-g-1');
  // 不協和の音程・調号の F♯・跳躍だらけの解答でも、厳格版の規則の id は出ない
  const bad=[ctxOf(x,1,line(x,1,'F#4 G5 C4 B4')),ctxOf(x,2,line(x,2,'B4 F#5 E4 C#5 A4 D4 G4')),ctxOf(x,3,line(x,3,'D5 C5 B4 A4 G4 F#4 E4 C5 B4 A4 G4 A4 B4'))];
  for(const c of bad){const got=ids(T.analyze(c,x));assert(got.length>0);for(const id of STRICT_ONLY)assert(!got.includes(id),`${id}: ${got}`);}
});
t('和音の規則: 拍頭の構成音でない音は chordTone、許した形でない弱拍の非和声音は nct(違反する例・しない例)',()=>{
  const x=T.taskById('t-c-1');
  let r=T.analyze(ctxOf(x,1,line(x,1,'E4 B4 B4 C5')),x);   // F の上の B4
  assert.deepEqual(r.issues.filter(i=>i.id==='chordTone').map(i=>i.cols),[[1]]);assert.equal(r.issues.find(i=>i.id==='chordTone').lv,'err');
  r=T.analyze(ctxOf(x,1,line(x,1,'E4 A4 B4 C5')),x);
  assert(!ids(r).includes('chordTone'),ids(r).join());
  r=T.analyze(ctxOf(x,2,line(x,2,'C5 B4 A4 C5 B4 D5 C5')),x);   // C の上の B4 は経過音
  assert(!ids(r).includes('nct'),ids(r).join());assert.equal(r.dis[1],'経');assert.equal(r.dis[0],'R');assert.equal(r.dis[2],'3');
  r=T.analyze(ctxOf(x,2,line(x,2,'C5 A4 A4 C5 B4 D5 C5')),x);   // 跳躍で入る A4(C の上)
  assert.deepEqual(r.issues.filter(i=>i.id==='nct').map(i=>i.cols),[[1]]);assert.equal(r.dis[1],'非');
  r=T.analyze(ctxOf(x,2,line(x,2,'E4 F4 A4 G4 B4 D5 C5')),x);   // 第2類ではカンビアータの形も許さない(D35)
  assert(ids(r).includes('nct'));assert.equal(r.dis[1],'非');
});
t('旋律の規則(ruleset の app)は厳格版の analyze の指摘を、そのままの段階で使う',()=>{
  const x=T.taskById('t-c-1'),c=ctxOf(x,1,line(x,1,'C5 C5 B4 C5'));
  const strict=G.analyze(c).issues.filter(i=>T.APP.has(i.id)),got=T.analyze(c,x).issues.filter(i=>T.APP.has(i.id));
  assert.deepEqual(got,strict);assert(got.some(i=>i.id==='repeat'));
});
t('判定の基準(levels)は段階を置き換えるだけ。採点の点数は tonal-2v(D38)',()=>{
  const x=T.taskById('t-c-1'),cp=line(x,1,'G4 A4 D5 C5');
  const r0=T.analyze(ctxOf(x,1,cp),x);
  assert.deepEqual(r0.issues.map(i=>i.id+':'+i.lv),['hidden:err','third:warn']);
  assert.equal(T.grade(r0).total,3);assert(!T.grade(r0).pass);
  const r1=T.analyze(ctxOf(x,1,cp,[],[],{hidden:'warn',third:'off'}),x);
  assert.deepEqual(r1.issues.map(i=>i.id+':'+i.lv),['hidden:warn']);assert(T.grade(r1).pass);
});
t('音の役割の印は、コアの roleOf(RH と同じ)で和声音のときに限り度数になる(構想 7.1 の3)',()=>{
  let n=0;
  for(const s of SOL){const x=T.taskById(s.task),c=ctxOf(x,s.sp,s.cp,s.rhythm,s.ties),r=T.analyze(c,x),v=T.viewOf(c,x),ch=T.chordsOf(x);
    c.slots.forEach((sl,i)=>{const p=c.vals[i];if(!p||sl.rest)return;
      const k=C.roleOf({step:p.s,alter:p.a},ch[sl.m]).kind==='ct',mine=['R','3','5','7','○'].includes(r.dis[i]);
      assert.equal(mine,k,`${s.task} 第${s.sp}類 ${i}: ${r.dis[i]}`);n++;});}
  assert(n>400,String(n));
});
t('別の版で判定: 調性 → 厳格は、楽譜データを通して GR の形に戻した解答の analyze と同じ(全解答例)',()=>{
  for(const s of SOL){const x=T.taskById(s.task),c=ctxOf(x,s.sp,s.cp,s.rhythm,s.ties);
    assert.deepEqual(T.crossStrict(c,x),G.analyze(c),`${s.task} 第${s.sp}類`);}
  // 誤りのある解答も
  const x=T.taskById('t-c-1'),c=ctxOf(x,1,line(x,1,'G4 C5 D5 C5'));
  const r=T.crossStrict(c,x);assert.deepEqual(r,G.analyze(c));assert(r.issues.some(i=>i.id==='parallel'),ids(r).join());
});
t('別の版で判定: 厳格 → 調性は、和音と調を使う規則(CHORD_RULES)を出さず、声部対と旋律の規則だけ',()=>{
  const core=T.RULESET.rules.filter(e=>!e.app).map(e=>e.rule);
  assert.deepEqual(core.filter(id=>!T.CHORD_RULES.includes(id)).sort(),['augMel','contrary','crossing','hidden','leap','overlap','parallel','range','spacing','unison']);
  for(const id of T.CHORD_RULES)assert(core.includes(id),id);
  const cf=G.FUX_NOTES.dorian;
  for(const above of [true,false])for(const sp of [1,2,3,4,5]){
    const rh=sp===5?G.defaultRhythm(cf.length):[],S=G.buildSlots(sp,cf.length,rh,[]),cp={};
    S.filter(G.editable).forEach((sl,k)=>{const b=cf[sl.m];cp[G.skey(sl)]={s:b.s+(above?1:-1)*[4,2,7,5][k%4],a:0};});
    const c={sp,cf,above,slots:S,vals:G.valsOf(S,cp),rhythm:rh,ties:[]};
    const r=T.crossTonal(c);for(const i of r.issues)assert(!T.CHORD_RULES.includes(i.id),`${i.id} 第${sp}類 ${above}`);
    assert(r.dis.every(x=>x===null));
  }
  // 平行5度は厳格版でも調性版の規則でも出る
  const S=G.buildSlots(1,cf.length,[],[]),cp={};S.forEach((sl,k)=>{cp[G.skey(sl)]={s:cf[sl.m].s+4,a:0};});
  const c={sp:1,cf,above:true,slots:S,vals:G.valsOf(S,cp),rhythm:[],ties:[]};
  assert(T.crossTonal(c).issues.some(i=>i.id==='parallel'));
});
t('別の版で判定: その版だけで出る指摘の印(同じ規則 id で位置が重なれば同じ指摘)',()=>{
  const a=[{id:'parallel',cols:[2,3]},{id:'third',cols:[4]},{id:'repeat',cols:[5,6]}],b=[{id:'parallel',cols:[3,4]},{id:'repeat',cols:[7,8]}];
  assert.deepEqual(T.matched(a,b),[true,false,false]);
});
console.log(`${pass} tests passed`);
