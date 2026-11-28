// 調性版の課題集(js/tonal.js の TASKS)が、第1〜5類のどれでも「誤り」なしで解けることを確かめるための解答例を作る。
// node tools/tonal-solve.js > test/tonal-solutions.json
// 乱数を使う深さ優先探索。判定は GT.analyze(tonal-2v)。誤りが0で、注意のなるべく少ない解答を、時間の範囲で探す。
// アプリの機能ではない(調性版の解答例の表示は計画にない)。test/tonal.test.js がこの結果を判定し直す。
const G=require('../js/engine.js');
const T=require('../js/tonal.js');
let seed=12345;const rnd=()=>{seed=(seed*1103515245+12345)%2147483648;return seed/2147483648;};
const LO=G.N('C4').s,HI=G.N('G5').s;   // tonal-2v の range: S は C4〜G5

function solveOnce(t,sp,rhythm,ties,limitMs){
  const cf=T.bassOf(t),S=G.buildSlots(sp,cf.length,rhythm,ties);
  const order=S.filter(s=>G.editable(s)&&!s.optRest).map(s=>s.i);
  const cp={},t0=Date.now();let best=null,bestW=Infinity,stop=false;
  const ctx=()=>({sp,cf,above:true,slots:S,vals:G.valsOf(S,cp),rhythm,ties});
  function rec(k){
    if(stop||Date.now()-t0>limitMs){stop=true;return true;}
    if(k===order.length){const r=T.analyze(ctx(),t);if(r.issues.some(x=>x.lv==='err'))return false;
      if(r.issues.length<bestW){bestW=r.issues.length;best=JSON.parse(JSON.stringify(cp));}return r.issues.length===0;}
    const i=order[k],key=G.skey(S[i]),prev=k>0?cp[G.skey(S[order[k-1]])]:null,cands=[];
    for(let s=LO;s<=HI;s++)for(const a of T.alterChoices(t,s)){
      const d=prev?Math.abs(s-prev.s):0;if(prev&&(d===6||d>7))continue;   // 7度とオクターヴを超える跳躍は誤り(leap)
      cands.push({n:{s,a},r:rnd()+(d===1?0:d===2?0.4:d===0?1.2:d<=4?1:2)});}
    cands.sort((x,y)=>x.r-y.r);
    for(const c of cands){cp[key]=c.n;
      const r=T.analyze(ctx(),t);
      if(!r.issues.some(x=>x.lv==='err')&&rec(k+1))return true;
      if(stop)break;}
    delete cp[key];return false;
  }
  rec(0);return best?{cp:best,warns:bestW}:null;
}
const out={about:'node tools/tonal-solve.js で作った、調性版の課題の解答例(代表の10題 × 第1〜5類と、ほかの組み合わせの第1・4類)。誤りが0であることを test/tonal.test.js が確かめる。音楽的に良い解答の見本ではない',solutions:[]};
// 代表の10題 × 第1〜5類と、ほかの組み合わせ(進行 × 長短ごとに主音を3つ、第1類と第4類)
const jobs=[];
for(const t of T.TASKS)for(const sp of [1,2,3,4,5])jobs.push([t,sp]);
for(const p of T.PROGS)for(const mode of ['major','minor'])for(const pc of [2,6,10]){
  const t=T.makeTask(p.id,T.keyName(pc,mode));if(!t||T.TASKS.includes(t))continue;
  for(const sp of [1,4])jobs.push([t,sp]);}
for(const [t,sp] of jobs){
  const n=T.bassOf(t).length,rhythm=sp===5?G.defaultRhythm(n):[],ties=[];
  let best=null;
  for(let k=0;k<6&&!(best&&best.warns===0);k++){const r=solveOnce(t,sp,rhythm,ties,1500);if(r&&(!best||r.warns<best.warns))best=r;}
  if(!best){console.error('解けない',t.id,sp);process.exitCode=1;continue;}
  const cp={};Object.keys(best.cp).sort((a,b)=>{const[x,y]=a.split(':').map(Number),[u,v]=b.split(':').map(Number);return x-u||y-v;}).forEach(k=>{cp[k]=G.noteStr(best.cp[k]);});
  out.solutions.push({task:t.id,sp,rhythm,ties,cp,warns:best.warns});
  console.error(t.id,sp,'注意',best.warns);
}
console.log(JSON.stringify(out,null,1));
