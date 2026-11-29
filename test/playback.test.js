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
console.log(`playback: ${pass} passed`);
