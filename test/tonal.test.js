// node test/tonal.test.js(調性版。js/tonal.js)
const G=require('../js/engine.js');
const T=require('../js/tonal.js');
const C=Object.assign({},require('../vendor/dojo-shared/core/src/chord.js'),require('../vendor/dojo-shared/core/src/key.js'));
const assert=require('assert');
let pass=0;const t=(name,fn)=>{try{fn();pass++;}catch(e){console.error('FAIL',name,'\n ',e.stack||e.message);process.exitCode=1;}};

t('課題集: 10題、id が重ならず、長調7つ・短調3つ',()=>{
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
console.log(`${pass} tests passed`);
