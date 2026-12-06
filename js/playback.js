/* Gradus 対位法ドリル — playback.js
 * Builds the note lists to play (pure: no DOM, no Web Audio). app.js only hands these lists to
 * DojoAudio's player.schedule, so the scheduled times can be tested in Node.
 *
 * A note list uses DojoAudio's shape {t, midi, dur, part} (seconds; t is relative to the start).
 * part is 'cf' (cantus firmus, or the bass in the tonal edition) or 'cp' (counterpoint / soprano).
 * Times and lengths are the values the app used when it played its own oscillators (app.js tone).
 * A temperament other than equal adds `cents` to each note (QUEUE T119): `tuning(kind, ref)` gives the
 * function (note {s, a}, cantus note sounding with it or null) → cents, and piece/dyad/cols take it as an
 * option. Equal temperament passes none, so its note lists are exactly as before. Just intonation (QUEUE
 * T128, D86) is the only one that looks at the second argument.
 */
(function(root){
'use strict';
const G=root.GE||(typeof require!=='undefined'?require('./engine.js'):null);
const midiOf=n=>G.midi(n);

// Pythagorean tuning: pure fifths stacked from a reference note, which stays at its equal-tempered pitch.
// A note's place on the line of fifths comes from its spelling (letter and accidental), so G♯ and A♭ differ;
// each fifth above the reference is 1.955 cents sharper than equal temperament. Moving the reference only
// shifts every note by the same amount, so the intervals do not depend on it (the app gives the final).
const FIFTHS_OF=[0,2,4,-1,1,3,5];   // C D E F G A B on the line of fifths, C = 0
const PYTH_FIFTH=1200*Math.log2(3/2)-700;
const fifthsOf=n=>FIFTHS_OF[((n.s%7)+7)%7]+7*(n.a||0);
const TEMPERAMENTS=['equal','pythagorean','just'];
/* Just intonation (D86): the cantus keeps its Pythagorean pitch, and each counterpoint note is tuned against the
 * cantus note sounding when it starts: pure ratios for the consonances, the Pythagorean interval for everything
 * else. The interval comes from the spelling (steps and semitones), so a diminished fourth is not a major third.
 * The perfect intervals are already pure in Pythagorean tuning (3:2, 4:3, 1:1 and octaves), so only the thirds
 * and sixths move: major ones 21.5 cents narrower than Pythagorean (the syntonic comma), minor ones wider. A note
 * keeps the pitch it starts with: a suspension (the 4th species' tie) sounds over the next cantus note at the pitch
 * it had against the previous one (D86). A counterpoint note with no cantus note (or a cantus note) is Pythagorean. */
const JUST={'0,0':1,'2,3':6/5,'2,4':5/4,'3,5':4/3,'4,7':3/2,'5,8':8/5,'5,9':5/3};   // simple interval: steps,semitones → ratio
function justInterval(lo,hi){   // cents of the pure interval from lo up to hi, or null when it is not a consonance
  const steps=hi.s-lo.s,semis=midiOf(hi)-midiOf(lo),oct=Math.floor(steps/7),r=JUST[(steps-7*oct)+','+(semis-12*oct)];
  return r?1200*Math.log2(r)+1200*oct:null;
}
function tuning(kind,ref){
  if((kind!=='pythagorean'&&kind!=='just')||!ref)return null;
  const r=fifthsOf(ref),pyth=n=>(fifthsOf(n)-r)*PYTH_FIFTH||0;
  if(kind==='pythagorean')return pyth;
  return (n,cf)=>{
    if(!cf)return pyth(n);
    const up=n.s>cf.s||(n.s===cf.s&&midiOf(n)>=midiOf(cf)),j=up?justInterval(cf,n):justInterval(n,cf);
    if(j==null)return pyth(n);
    // the cantus note's own cents, plus how far the pure interval is from the equal-tempered one
    return pyth(cf)+(up?j:-j)-100*(midiOf(n)-midiOf(cf))||0;
  };
}
// a note event, with its cents when a tuning is given (against: the cantus note sounding when it starts)
function ev(t,note,dur,part,cents,against){const e={t,midi:midiOf(note),dur,part};if(cents)e.cents=cents(note,against||null);return e;}

// A whole exercise: the cantus one whole note per bar, the counterpoint slot by slot.
// Tied-over slots carry no sound of their own (the first slot of the tie plays the joined length),
// but each still gets a mark so the playback cursor walks every slot as before.
// opts: beat (seconds per quarter), voices 'both'|'cf'|'cp', last (beats of the final bar),
// cfMul/cfLastMul/cpMul (how much of each note sounds), tail (seconds after the last bar until playback ends).
function piece(cf,slots,vals,opts){
  const o=Object.assign({voices:'both',last:6,cfMul:0.98,cfLastMul:1,cpMul:0.96,tail:0.8,cents:null},opts),q=o.beat,n=cf.length,events=[],marks=[];
  if(!(q>0))throw new Error('playback: beat must be a positive number of seconds');
  if(o.voices!=='cp')cf.forEach((note,m)=>{const last=m===n-1;
    events.push(ev(m*4*q,note,(last?o.last:4)*q*(last?o.cfLastMul:o.cfMul),'cf',o.cents));});
  slots.forEach((s,i)=>{const t=(s.m*4+s.b)*q;marks.push({i,t});
    if(o.voices==='cf'||!vals[i]||s.tiedFrom!=null)return;
    let d=s.dur;if(s.tieTo!=null)d+=slots[s.tieTo].dur;
    events.push(ev(t,vals[i],(s.m===n-1?o.last:d)*q*o.cpMul,'cp',o.cents,cf[s.m]));});
  events.sort((a,b)=>a.t-b.t);
  return {events,marks,end:n*4*q+o.tail};
}
// The settings the app used: the practice score (playAll) and the short excerpts (drills, "学ぶ").
const PRACTICE={last:6,cfMul:0.98,cfLastMul:1,cpMul:0.96};
const EXCERPT={last:5,cfMul:0.97,cfLastMul:0.97,cpMul:0.95};

// Both voices of one slot together (clicking a note, Enter, the drills' "dyad" questions).
function dyad(cfNote,cpNote,dur,cents=null){
  const out=[ev(0,cfNote,dur,'cf',cents)];
  if(cpNote)out.push(ev(0,cpNote,dur,'cp',cents,cfNote));
  return out;
}
// Selected slots one after another, each with its cantus note (an issue's places, a review hint).
function cols(cf,slots,vals,list,step=0.7,mul=0.95,cents=null){
  const out=[];
  list.forEach((i,k)=>{const t=k*step,d=step*mul;
    out.push(ev(t,cf[slots[i].m],d,'cf',cents));
    if(vals[i])out.push(ev(t,vals[i],d,'cp',cents,cf[slots[i].m]));});
  return out;
}
// Excerpts keep their tempo between 60 and 160 (and 96 if the field is empty), as before.
const excerptBeat=tempo=>60/Math.max(60,Math.min(160,+tempo||96));

const GP={piece,dyad,cols,excerptBeat,PRACTICE,EXCERPT,tuning,TEMPERAMENTS};
root.GP=GP;
if(typeof module!=='undefined'&&module.exports)module.exports=GP;
})(typeof self!=='undefined'?self:globalThis);
