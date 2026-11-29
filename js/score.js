/* Gradus 対位法ドリル — score.js
 * 楽譜の浄書は道場シリーズの浄書の部品 DojoEngrave(vendor/dojo-shared/engrave/。VexFlow 5)に任せる(段階6、T52)。
 * ここは GR の受け渡しだけ: 楽譜データ(core の Score)に GR の音部記号(pickClef。D50)を書き、GR の描き方の opts
 * (2段・小節の幅を揃える・臨時記号は GR の決め方・8分音符の対に連桁・声部ごとの色)で engrave を呼ぶ。
 * 選択枠・色分け・音程の行などの重ね描きは app.js が、engrave の返す geo と座標の関数(DojoEngrave.cells・yOf・stepAt)から描く。
 * 声部ごとに1段(上の段=上声、下の段=下声)。
 */
(function(root){
'use strict';
const DE=()=>root.DojoEngrave;

/* ---- 音部記号の選択(GR の決め方。D50: 書く前に予想した声域で決め、Part の clef に書いて渡す) ---- */
const CLEF={treble:{top:38,bot:30},bass:{top:26,bot:18}};
function ledgers(ss,clef){const c=CLEF[clef];let n=0;for(const s of ss){if(s>c.top+1)n+=Math.floor((s-c.top)/2);if(s<c.bot-1)n+=Math.floor((c.bot-s)/2);}return n;}
function pickClef(ss,pref){const t=ledgers(ss,'treble'),b=ledgers(ss,'bass');return t<b?'treble':b<t?'bass':pref;}

/* ---- 抜粋(ドリル・「学ぶ」)の楽譜データ ----
 * スロットの並びが類の決まった形でない(課題の一部を切り出す)ので、engine.js の toScore と同じ形(声部 cp・cf)をここで作る */
const qf=x=>root.DojoCore.frac(Math.round(x*8),8);
function snippetScore(cf,slots,vals,above){
  const cp={id:'cp',name:'対旋律',role:'answer',events:slots.map((s,i)=>{
    const v=vals[i],e={t:qf(s.m*4+s.b),dur:qf(s.dur),pitches:s.rest?[]:v?[{step:v.s,alter:v.a}]:null};
    if(s.tiedFrom!=null)e.tieFrom=true;if(s.tieTo!=null)e.tieNext=true;return e;})};
  const c={id:'cf',name:'定旋律',role:'given',events:cf.map((x,m)=>({t:[m*4,1],dur:[4,1],pitches:[{step:x.s,alter:x.a}]}))};
  const sc=root.DojoCore.createScore({meter:{beats:4,beatType:4}});
  sc.parts=above?[cp,c]:[c,cp];
  return sc;
}

/* ---- 1回の浄書 ----
 * sc: 楽譜データ。o: {cpId, cfId, above, cf:[{s,a}], MW(小節の音符の幅), col:{ink,staff,cp,faint}, cpSS?, topPad?}
 *   cpSS: 対旋律の声域の予想(音部記号と段の縦位置。省くと定旋律から5度上・下)、topPad: 上の段の上に足す余白(調性版の和音記号の行)
 * 返り値: engrave の {inner, geo} に、重ね描きがよく使う値を geo から読んで添えたもの
 *   cp・cf: 対旋律・定旋律の段(geo の staves の要素 {topY, topStep, step, clef})、cpStaff: 'up'|'lo'
 *   slotX・slotL・slotR: 対旋律の各音の x と枠の左右(notes と cells)、cfX: 定旋律の各音の x
 *   measX・measW: 小節の中身の頭と幅、top・bottom: 枠の上下、rowY: 音程の行の y */
function engrave(sc,o){
  const E=DE(),{cpId,cfId,above,col}=o;
  const cpSS=o.cpSS||o.cf.map(x=>x.s+(above?5:-5));
  const clef={[cpId]:pickClef(cpSS,above?'treble':'bass'),[cfId]:pickClef(o.cf.map(x=>x.s),above?'bass':'treble')};
  const score=Object.assign({},sc,{parts:sc.parts.map(p=>clef[p.id]?Object.assign({},p,{clef:clef[p.id]}):p)});
  // 声部ごとの色。加線は既定が黒で、ダークテーマの背景に溶けるので色を指定する。省ける休符(marks の optional)が空なら薄く
  const paint=c=>({fillStyle:c,strokeStyle:c});
  const style=(id,i,e)=>{
    if(id===cfId)return {note:paint(col.ink),ledger:{strokeStyle:col.ink,lineWidth:1.5}};
    if(e.pitches===null)return null;
    if(!e.pitches.length)return {note:paint(e.marks&&e.marks.includes('optional')?col.faint:col.cp)};
    return {note:paint(col.cp),ledger:{strokeStyle:col.cp,lineWidth:1.5}};
  };
  const r=E.engrave(score,{layout:'bars',staves:above?[{parts:[cpId]},{parts:[cfId]}]:[{parts:[cfId]},{parts:[cpId]}],
    drawOrder:[cfId,cpId],barWidth:o.MW,topPad:o.topPad||0,ranges:{[cpId]:cpSS},keySignature:false,beams:'pairs',
    colors:{ink:col.ink,staff:col.staff},style});
  const g=r.geo,sys=g.systems[0],[up,lo]=sys.staves,byEv=(a,f)=>{const out=[];a.forEach(x=>{out[x.ev]=f(x);});return out;};
  const cells=E.cells(g,cpId);
  return {inner:r.inner,geo:g,W:g.W,H:g.H,up,lo,cp:above?up:lo,cf:above?lo:up,cpStaff:above?'up':'lo',
    slotX:byEv(g.notes[cpId]||[],n=>n.x),slotL:byEv(cells,c=>c.left),slotR:byEv(cells,c=>c.right),cfX:byEv(g.notes[cfId]||[],n=>n.x),
    measX:sys.bars.map(b=>b.x),measW:sys.bars.map(b=>b.w),top:sys.top,bottom:sys.bottom,rowY:sys.extentBottom+18};
}

/* ---- 準備(フォントの読み込み待ち) ---- */
const ready=()=>!!DE()&&DE().ready();
function waitFonts(cb){if(!DE())return;DE().whenReady(()=>{if(ready())cb();});}
function clearCache(){if(DE())DE().clearCache();}
root.GScore={engrave,snippetScore,pickClef,ready,waitFonts,clearCache};
})(typeof self!=='undefined'?self:globalThis);
