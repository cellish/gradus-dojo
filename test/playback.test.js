// node test/playback.test.js(再生する音の列。js/playback.js と、それを DojoAudio の予約の部品に通したときの時刻)
const G=require('../js/engine.js');
const P=require('../js/playback.js');
const A=require('../vendor/dojo-shared/audio/src/schedule.js');
const assert=require('assert');
let pass=0;const t=(name,fn)=>{try{fn();pass++;}catch(e){console.error('FAIL',name,'\n ',e.stack||e.message);process.exitCode=1;}};
const near=(a,b,msg)=>assert(Math.abs(a-b)<1e-9,`${msg}: ${a} != ${b}`);
const notes=s=>s.split(' ').map(G.N);
const cf=notes('D4 F4 E4 D4');

t('第1類: 定旋律と対旋律が各小節の頭に、最後の小節は6拍、終わりは小節の後 0.8 秒',()=>{
  const S=G.buildSlots(1,4,[],[]),V=notes('A4 A4 C5 D5'),q=0.5;
  const r=P.piece(cf,S,V,{...P.PRACTICE,beat:q});
  const c=r.events.filter(e=>e.part==='cf'),p=r.events.filter(e=>e.part==='cp');
  assert.deepEqual(c.map(e=>e.t),[0,2,4,6]);assert.deepEqual(p.map(e=>e.t),[0,2,4,6]);
  assert.deepEqual(c.map(e=>e.midi),[62,65,64,62]);assert.deepEqual(p.map(e=>e.midi),[69,69,72,74]);
  near(c[0].dur,4*q*0.98,'定旋律の長さ');near(c[3].dur,6*q,'定旋律の最後');
  near(p[0].dur,4*q*0.96,'対旋律の長さ');near(p[3].dur,6*q*0.96,'対旋律の最後');
  assert.deepEqual(r.marks,[0,1,2,3].map(i=>({i,t:i*2})));near(r.end,4*4*q+0.8,'終わり');
});
t('第2類: 拍の位置どおり、未入力と休符は鳴らさないが再生位置の印は付く',()=>{
  const S=G.buildSlots(2,4,[],[]),V=[null,G.N('A4'),G.N('C5'),null,G.N('G4'),G.N('A4'),G.N('D5')],q=60/96;
  const r=P.piece(cf,S,V,{...P.PRACTICE,beat:q}),p=r.events.filter(e=>e.part==='cp');
  assert.deepEqual(p.map(e=>e.t/q),[2,4,8,10,12]);
  assert.deepEqual(r.marks.map(m=>m.t/q),[0,2,4,6,8,10,12].map(x=>x));
  near(p[0].dur,2*q*0.96,'2分音符');
});
t('第4類: タイで続く側は鳴らさず、タイの始めがつないだ長さで鳴る',()=>{
  const S=G.buildSlots(4,4,[],[]),V=[null,G.N('A4'),G.N('A4'),G.N('G4'),G.N('G4'),G.N('F4'),G.N('D5')];
  const r=P.piece(cf,S,V,{...P.PRACTICE,beat:1}),p=r.events.filter(e=>e.part==='cp');
  assert(S[2].tiedFrom===1&&S[4].tiedFrom===3,'タイの形');
  assert.deepEqual(p.map(e=>[e.t,e.dur]),[[2,4*0.96],[6,4*0.96],[10,2*0.96],[12,6*0.96]]);
  assert.equal(r.marks.length,S.length);
});
t('声部の選択: 定旋律のみ・対旋律のみ',()=>{
  const S=G.buildSlots(1,4,[],[]),V=notes('A4 A4 C5 D5');
  assert(P.piece(cf,S,V,{...P.PRACTICE,beat:1,voices:'cf'}).events.every(e=>e.part==='cf'));
  const only=P.piece(cf,S,V,{...P.PRACTICE,beat:1,voices:'cp'});
  assert(only.events.length===4&&only.events.every(e=>e.part==='cp'));assert.equal(only.marks.length,4);
});
t('抜粋(ドリル・学ぶ)の値: 最後は5拍、どちらも 0.97・0.95。テンポは 60〜160(空なら 96)',()=>{
  const S=G.buildSlots(1,4,[],[]),V=notes('A4 A4 C5 D5'),q=P.excerptBeat(120);
  const r=P.piece(cf,S,V,{...P.EXCERPT,beat:q}),c=r.events.filter(e=>e.part==='cf'),p=r.events.filter(e=>e.part==='cp');
  near(c[0].dur,4*q*0.97,'定旋律');near(c[3].dur,5*q*0.97,'定旋律の最後');near(p[3].dur,5*q*0.95,'対旋律の最後');
  near(P.excerptBeat(30),1,'下限');near(P.excerptBeat(300),60/160,'上限');near(P.excerptBeat(''),60/96,'空');
});
t('1音(両声部を同時に)と、指摘の位置を順に',()=>{
  assert.deepEqual(P.dyad(G.N('D4'),G.N('A4'),0.9),[{t:0,midi:62,dur:0.9,part:'cf'},{t:0,midi:69,dur:0.9,part:'cp'}]);
  assert.deepEqual(P.dyad(G.N('D4'),null,1.8),[{t:0,midi:62,dur:1.8,part:'cf'}]);
  const S=G.buildSlots(2,4,[],[]),V=[null,G.N('A4'),G.N('C5'),null,null,null,G.N('D5')];
  const ev=P.cols(cf,S,V,[2,3,6]);
  assert.deepEqual(ev.map(e=>[e.t,e.midi,e.part]),[[0,65,'cf'],[0,72,'cp'],[0.7,65,'cf'],[1.4,62,'cf'],[1.4,74,'cp']]);
  near(ev[0].dur,0.7*0.95,'長さ');
});
t('DojoAudio の予約の部品に通すと、各音が楽譜どおりのサンプルで鳴り始め、長さの後に止まる',()=>{
  const S=G.buildSlots(3,4,[],[]),V=S.map((s,i)=>G.N(['A4','B4','C5','D5'][i%4])),q=60/80,sr=48000,at=1.25;
  const r=P.piece(cf,S,V,{...P.PRACTICE,beat:q});
  const pl=A.createPlanner({sampleRate:sr});pl.setPart('cf',{program:0,pan:-0.3});pl.setPart('cp',{program:0,pan:0.3});
  pl.add(r.events,at);
  const msgs=pl.pump(at+r.end);   // everything is inside the look-ahead window by then
  const on=msgs.filter(m=>m[1]===A.EV.NOTE_ON),off=msgs.filter(m=>m[1]===A.EV.NOTE_OFF);
  assert.equal(on.length,r.events.length);assert.equal(off.length,r.events.length);
  const frame=x=>Math.round(x*sr)+1;
  const want=r.events.map(e=>[frame(at+e.t),e.midi]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  assert.deepEqual(on.map(m=>[m[0],m[3]]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]),want);
  const wantOff=r.events.map(e=>[frame(at+e.t+e.dur),e.midi]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  assert.deepEqual(off.map(m=>[m[0],m[3]]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]),wantOff);
  // the two parts go to two channels (pan per part)
  const chOf=part=>new Set(on.filter(m=>r.events.some(e=>e.part===part&&frame(at+e.t)===m[0]&&e.midi===m[3])).map(m=>m[2]));
  assert.equal(chOf('cf').size,1);assert.equal(chOf('cp').size,1);assert.notDeepEqual([...chOf('cf')],[...chOf('cp')]);
});

// QUEUE T119: the temperament. Equal adds no cents (the lists stay as before); Pythagorean stacks pure fifths
// from the reference (the cantus's last note), by spelling.
t('音律: 平均律は cents を付けない。ピタゴラス音律は終止音から5度を積んだ値(綴りで決まる)',()=>{
  assert.equal(P.tuning('equal',G.N('D4')),null);
  assert.equal(P.tuning('pythagorean',null),null);
  const c=P.tuning('pythagorean',G.N('D4')),F=1200*Math.log2(1.5)-700;
  near(c(G.N('D4')),0,'終止音');near(c(G.N('D5')),0,'オクターヴ上');
  near(c(G.N('A4')),F,'5度上');near(c(G.N('G3')),-F,'4度下');near(c(G.N('E4')),2*F,'長2度');
  near(c(G.N('F#4')),4*F,'長3度(ピタゴラスの長3度 = 平均律 + 7.82)');near(c(G.N('F4')),-3*F,'短3度');
  near(c(G.N('Bb4')),-4*F,'B♭');
  // G♯ and A♭ are different notes: 12 fifths apart, the Pythagorean comma (23.46 cents)
  near(c(G.N('G#4'))-c(G.N('Ab4')),1200*Math.log2(3**12/2**19),'ピタゴラス・コンマ');
  // the vertical intervals: a fifth is pure (701.955), a major third 407.82
  const iv=(lo,hi)=>(G.midi(G.N(hi))-G.midi(G.N(lo)))*100+c(G.N(hi))-c(G.N(lo));
  near(iv('D4','A4'),1200*Math.log2(1.5),'純正な5度');near(iv('C4','E4'),1200*Math.log2(81/64),'ピタゴラスの長3度');
});
t('音律: piece・dyad・cols は渡したときだけ cents を付ける(平均律の列は前と同じ)',()=>{
  const S=G.buildSlots(1,4,[],[]),V=S.map(()=>G.N('A4')),q=0.5;
  const plain=P.piece(cf,S,V,{...P.PRACTICE,beat:q});
  assert.ok(plain.events.every(e=>!('cents' in e)));
  assert.deepEqual(P.piece(cf,S,V,{...P.PRACTICE,beat:q,cents:P.tuning('equal',cf[cf.length-1])}).events,plain.events);
  const c=P.tuning('pythagorean',cf[cf.length-1]),py=P.piece(cf,S,V,{...P.PRACTICE,beat:q,cents:c});
  assert.deepEqual(py.events.map(e=>[e.t,e.midi,e.dur,e.part]),plain.events.map(e=>[e.t,e.midi,e.dur,e.part]));
  py.events.forEach(e=>assert.ok(typeof e.cents==='number'&&Math.abs(e.cents)<100));
  const d=P.dyad(cf[0],V[0],1,c);assert.equal(d[0].cents,c(cf[0]));assert.equal(d[1].cents,c(V[0]));
  assert.ok(P.dyad(cf[0],V[0],1).every(e=>!('cents' in e)));
  const k=P.cols(cf,S,V,[0,1],0.7,0.95,c);assert.equal(k[1].cents,c(V[0]));
  // the planner takes the cents (retuned channels) without errors
  const A2=A.createPlanner({sampleRate:48000});A2.setPart('cf',{program:0});A2.setPart('cp',{program:0});
  A2.add(py.events,0);assert.ok(A2.pump(py.end).length>0);
});
// QUEUE T128 (D86): just intonation. The cantus is Pythagorean; each counterpoint note is pure against the cantus
// note it starts over (consonances), or Pythagorean (dissonances, and with no cantus note).
t('純正律: 協和音程は定旋律に対して純正な比、不協和はピタゴラス、定旋律はピタゴラスのまま',()=>{
  assert.deepEqual(P.TEMPERAMENTS,['equal','pythagorean','just']);
  assert.equal(P.tuning('just',null),null);
  const ref=G.N('D4'),j=P.tuning('just',ref),py=P.tuning('pythagorean',ref);
  const C=r=>1200*Math.log2(r);
  // the sounding interval in cents from the cantus note cfn to the counterpoint note n
  const iv=(cfn,n)=>{const a=G.N(cfn),b=G.N(n);return (G.midi(b)-G.midi(a))*100+j(b,a)-j(a);};
  for(const [cfn,n,want,name] of [
    ['D4','D4',0,'1度'],['D4','A4',C(3/2),'完全5度'],['D4','G4',C(4/3),'完全4度'],['D4','D5',1200,'8度'],
    ['D4','F#4',C(5/4),'長3度'],['D4','F4',C(6/5),'短3度'],['D4','B4',C(5/3),'長6度'],['D4','Bb4',C(8/5),'短6度'],
    ['E4','C5',C(8/5),'短6度(E–C)'],['F4','A5',1200+C(5/4),'長10度'],['D4','F#5',1200+C(5/4),'長3度+8度'],
    ['A4','F4',-C(5/4),'長3度下'],['E4','C4',-C(5/4),'長3度下(E–C)'],['D4','B3',-C(6/5),'短3度下'],['D4','F3',-C(5/3),'長6度下'],
    ['D4','E4',C(9/8),'長2度(ピタゴラス)'],['D4','C5',C(16/9),'短7度(ピタゴラス)'],['B3','F4',C(1024/729),'減5度(ピタゴラス)'],
    ['D4','Gb4',C(8192/6561),'減4度は長3度と同じ高さでも不協和(ピタゴラス)'],
  ])near(iv(cfn,n),want,name);
  // the cantus and notes without a cantus note are Pythagorean
  for(const n of ['D4','F4','E4','Bb3','C#4'])near(j(G.N(n)),py(G.N(n)),n);
  // a pure major third is the syntonic comma (21.5 cents) narrower than the Pythagorean one
  near(j(G.N('F#4'),G.N('D4'))-py(G.N('F#4')),-C(81/80),'シントニック・コンマ');
  // the same counterpoint note differs by the comma over different cantus notes: A4 over D4 (5th) and over F4 (3rd)
  near(j(G.N('A4'),G.N('D4'))-j(G.N('A4'),G.N('F4')),C(81/80),'同じ A4 でも定旋律で 21.5 セント違う');
});
t('純正律: piece・dyad・cols の対旋律はそのとき鳴っている定旋律の音に、掛留(第4類)は鳴り始めの定旋律に合わせる',()=>{
  const ref=cf[cf.length-1],j=P.tuning('just',ref),q=0.5;
  const S1=G.buildSlots(1,4,[],[]),V1=notes('A4 A4 C5 D5');
  const r=P.piece(cf,S1,V1,{...P.PRACTICE,beat:q,cents:j});
  const cp=r.events.filter(e=>e.part==='cp'),cfe=r.events.filter(e=>e.part==='cf');
  cp.forEach((e,k)=>near(e.cents,j(V1[k],cf[k]),'第'+(k+1)+'小節'));
  cfe.forEach((e,k)=>near(e.cents,j(cf[k]),'定旋律'));
  near(cp[1].cents-cp[0].cents,-1200*Math.log2(81/80),'A4: D4 の上の5度と F4 の上の長3度');
  // the 4th species: a tied note sounds once, at the pitch it has against the cantus note it starts over
  const S4=G.buildSlots(4,4,[],[]),tied=S4.findIndex(s=>s.tieTo!=null);
  assert.ok(tied>=0,'第4類にタイがある');
  const V4=S4.map(()=>G.N('A4')),r4=P.piece(cf,S4,V4,{...P.PRACTICE,beat:q,cents:j});
  const at=(S4[tied].m*4+S4[tied].b)*q,e4=r4.events.find(e=>e.part==='cp'&&Math.abs(e.t-at)<1e-9);
  near(e4.cents,j(V4[tied],cf[S4[tied].m]),'掛留は鳴り始めの定旋律に合わせる');
  assert.ok(!r4.events.some(e=>e.part==='cp'&&Math.abs(e.t-(S4[S4[tied].tieTo].m*4+S4[S4[tied].tieTo].b)*q)<1e-9),'タイの後ろは鳴らない');
  const d=P.dyad(G.N('D4'),G.N('F#4'),1,j);near(d[1].cents-d[0].cents,1200*Math.log2(5/4)-400,'dyad');
  const k=P.cols(cf,S1,V1,[1],0.7,0.95,j);near(k[1].cents,j(V1[1],cf[1]),'cols');
  // equal and Pythagorean lists are as before (no second argument is looked at)
  const py=P.tuning('pythagorean',ref);
  assert.deepEqual(P.piece(cf,S1,V1,{...P.PRACTICE,beat:q,cents:py}).events,P.piece(cf,S1,V1,{...P.PRACTICE,beat:q,cents:n=>py(n)}).events);
});
console.log(`playback: ${pass} passed`);
