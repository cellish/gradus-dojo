// node test/exchange.test.js(MusicXML の書き出し・読み込み。js/exchange.js、DESIGN 4.5)
const G=require('../js/engine.js');
const T=require('../js/tonal.js');
const X=require('../js/exchange.js');
const assert=require('assert');
let pass=0;const t=(name,fn)=>{try{fn();pass++;}catch(e){console.error('FAIL',name,'\n ',e.stack||e.message);process.exitCode=1;}};
const SOL=require('./tonal-solutions.json').solutions;
const cpOf=o=>{const r={};for(const k in o)r[k]=G.N(o[k]);return r;};
const same=(got,want,msg)=>{
  assert.equal(got.sp,want.sp,msg);assert.deepEqual(got.cp,want.cp,msg);
  assert.deepEqual(got.cf.map(G.noteStr),want.cf.map(G.noteStr),msg);assert.equal(got.above,want.above,msg);
  if(want.sp===5)assert.deepEqual(got.rhythm,want.rhythm,msg);
};
// 書けるスロットの一部を空ける(未入力は未入力で戻ること)
const holes=(cp,every)=>{const r={};Object.keys(cp).forEach((k,i)=>{if(i%every)r[k]=cp[k];});return r;};

t('調性版: 全解答例が、書き出して読み込むと同じ解答に戻る(課題の情報あり。未入力も)',()=>{
  for(const s of SOL)for(const cpS of [s.cp,holes(s.cp,3)]){
    const cp=cpOf(cpS),x=T.taskById(s.task);
    const ex=X.exportAnswer({ed:'tonal',sp:s.sp,cp,rhythm:s.rhythm,ties:s.ties,task:s.task});
    assert(/<harmony/.test(ex.xml)&&/<part-name>ソプラノ<\/part-name>/.test(ex.xml)&&/<score-part id="S">/.test(ex.xml),s.task);
    const r=X.importAnswer(ex.xml,JSON.stringify(ex.info));
    assert.equal(r.ed,'tonal');assert.equal(r.task,s.task);
    same(r.data,{sp:s.sp,cp,cf:T.bassOf(x),above:true,rhythm:s.rhythm},`${s.task} 第${s.sp}類`);
    assert.equal(ex.unentered,r.emptyAsRest,`${s.task} 第${s.sp}類: 未入力の数`);
  }
});
t('調性版: 課題の情報が無くても、<harmony> から調性版、調・和音・バスから課題が分かる。類が2つ以上合えば選ばせる',()=>{
  let asked=0;
  for(const s of SOL){
    const cp=cpOf(s.cp),ex=X.exportAnswer({ed:'tonal',sp:s.sp,cp,rhythm:s.rhythm,ties:s.ties,task:s.task});
    const r=X.importAnswer(ex.xml,null);
    if(r.needChoice){asked++;assert.equal(r.ed,'tonal');assert(r.candidates.includes(s.sp),`${s.task} ${s.sp}: ${r.candidates}`);
      const r2=X.importAnswer(ex.xml,null,{sp:s.sp});assert.equal(r2.task,s.task);same(r2.data,{sp:s.sp,cp,cf:T.bassOf(T.taskById(s.task)),above:true,rhythm:s.rhythm},s.task);}
    else{assert.equal(r.task,s.task);assert.equal(r.data.sp,s.sp,`${s.task} 第${s.sp}類`);}
  }
  assert(asked>0);
});
t('厳格版: 定旋律 × 第1〜5類 × 上下が、書き出して読み込むと同じ解答に戻る(課題の情報あり。8分音符・タイを切った第4類・未入力も)',()=>{
  const cf=G.FUX_NOTES.dorian,n=cf.length;
  for(const above of [true,false])for(const sp of [1,2,3,4,5]){
    const rhythm=sp===5?G.defaultRhythm(n):[],ties=sp===4?[true,false,true]:[];
    if(sp===5){rhythm[2]='hqee';rhythm[4]='qeeqq';}
    const S=G.buildSlots(sp,n,rhythm,ties),cp={};
    S.filter(G.editable).forEach((sl,k)=>{if(!sl.optRest&&k%5!==3)cp[G.skey(sl)]={s:cf[sl.m].s+(above?1:-1)*[2,4,5,7][k%4],a:k%7===6?1:0};});
    const ex=X.exportAnswer({ed:'strict',sp,cp,rhythm,ties,cf,above,title:'ドリア(フックス)'});
    assert(!/<harmony/.test(ex.xml));
    const r=X.importAnswer(ex.xml,JSON.stringify(ex.info));
    assert.equal(r.ed,'strict');same(r.data,{sp,cp,cf,above,rhythm},`第${sp}類 ${above?'上':'下'}`);
    if(sp===4)assert.deepEqual(r.data.ties.slice(0,3),[true,false,true]);
  }
});
t('厳格版: 課題の情報が無いとき、定旋律は全音符だけの声部。第1類(両方とも全音符)は知っている定旋律と同じ声部、無ければ下とみなして知らせる',()=>{
  const cf=G.FUX_NOTES.dorian,n=cf.length,S=G.buildSlots(1,n,[],[]),cp={};
  S.forEach((sl,k)=>{cp[G.skey(sl)]={s:cf[sl.m].s-5+(k%3),a:0};});
  const ex=X.exportAnswer({ed:'strict',sp:1,cp,rhythm:[],ties:[],cf,above:false});
  const known=X.importAnswer(ex.xml,null,{cfs:[cf.map(G.noteStr).join(' ')]});
  assert.equal(known.data.above,false);assert(!known.cfGuessed);same(known.data,{sp:1,cp,cf,above:false},'known');
  const guess=X.importAnswer(ex.xml,null);assert(guess.cfGuessed);assert.equal(guess.data.above,true);   // 下を定旋律とみなした
  // 第3類は対旋律が4分音符なので、どちらが定旋律か分かる(対旋律が下でも)。音の並びは第5類(4分音符4つの型)とも同じなので選ばせる
  const S3=G.buildSlots(3,n,[],[]),cp3={};S3.filter(G.editable).forEach((sl,k)=>{if(!sl.optRest)cp3[G.skey(sl)]={s:cf[sl.m].s-4+(k%2),a:0};});
  const x3=X.exportAnswer({ed:'strict',sp:3,cp:cp3,rhythm:[],ties:[],cf,above:false}).xml;
  assert.deepEqual(X.importAnswer(x3,null).candidates,[3,5]);
  const r3=X.importAnswer(x3,null,{sp:3});assert(!r3.cfGuessed);same(r3.data,{sp:3,cp:cp3,cf,above:false},'sp3 below');
});
t('厳格版: 第2類の解答は、課題の情報が無いと第2・4・5類が合うので選ばせる。選んだ類で読む',()=>{
  const cf=G.FUX_NOTES.dorian,n=cf.length,S=G.buildSlots(2,n,[],[]),cp={};
  S.filter(G.editable).forEach((sl,k)=>{if(!sl.optRest)cp[G.skey(sl)]={s:cf[sl.m].s+[2,4][k%2],a:0};});
  const ex=X.exportAnswer({ed:'strict',sp:2,cp,rhythm:[],ties:[],cf,above:true});
  const r=X.importAnswer(ex.xml,null);
  assert(r.needChoice);assert.deepEqual(r.candidates,[2,4,5]);
  assert.equal(X.importAnswer(ex.xml,null,{sp:2}).data.sp,2);
  const r4=X.importAnswer(ex.xml,null,{sp:4});assert.equal(r4.data.sp,4);
  assert.equal(X.importAnswer(ex.xml,JSON.stringify(ex.info)).data.sp,2);   // 課題の情報があれば聞かない
});
t('読めないもの: 壊れた課題の情報・別の課題・声部の数・課題集に無い進行は、理由を言って断る',()=>{
  const s=SOL[0],ex=X.exportAnswer({ed:'tonal',sp:s.sp,cp:cpOf(s.cp),rhythm:s.rhythm,ties:s.ties,task:s.task});
  assert.throws(()=>X.importAnswer(ex.xml,'{'),/JSON/);
  assert.throws(()=>X.importAnswer(ex.xml,JSON.stringify({app:'x'})),/課題の情報/);
  assert.throws(()=>X.importAnswer(ex.xml,JSON.stringify(Object.assign({},ex.info,{taskId:'t-g-1'}))),/合いません/);
  assert.throws(()=>X.importAnswer('<a/>',null),/MusicXML/);
  assert.throws(()=>X.importAnswer(ex.xml.replace(/<harmony>[\s\S]*?<\/harmony>/,''),null),/課題集/);
});
t('調性版: 今までの課題 id(t-c-1 など)の課題の情報も読める(新しい id に読み替える)',()=>{
  const x=T.taskById('t-c-3'),s=SOL.find(y=>y.task===x.id&&y.sp===1),cp=cpOf(s.cp);
  const ex=X.exportAnswer({ed:'tonal',sp:1,cp,rhythm:[],ties:[],task:x.id});
  const r=X.importAnswer(ex.xml,JSON.stringify(Object.assign({},ex.info,{taskId:'t-c-3'})));
  assert.equal(r.task,'p5:C');same(r.data,{sp:1,cp,cf:T.bassOf(x),above:true},'legacy');
});
console.log(`${pass} tests passed`);
