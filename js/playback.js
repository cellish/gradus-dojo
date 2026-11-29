/* Gradus 対位法ドリル — playback.js
 * Builds the note lists to play (pure: no DOM, no Web Audio). app.js only hands these lists to
 * DojoAudio's player.schedule, so the scheduled times can be tested in Node.
 *
 * A note list uses DojoAudio's shape {t, midi, dur, part} (seconds; t is relative to the start).
 * part is 'cf' (cantus firmus, or the bass in the tonal edition) or 'cp' (counterpoint / soprano).
 * Times and lengths are the values the app used when it played its own oscillators (app.js tone).
 */
(function(root){
'use strict';
const G=root.GE||(typeof require!=='undefined'?require('./engine.js'):null);
const midiOf=n=>G.midi(n);

// A whole exercise: the cantus one whole note per bar, the counterpoint slot by slot.
// Tied-over slots carry no sound of their own (the first slot of the tie plays the joined length),
// but each still gets a mark so the playback cursor walks every slot as before.
// opts: beat (seconds per quarter), voices 'both'|'cf'|'cp', last (beats of the final bar),
// cfMul/cfLastMul/cpMul (how much of each note sounds), tail (seconds after the last bar until playback ends).
function piece(cf,slots,vals,opts){
  const o=Object.assign({voices:'both',last:6,cfMul:0.98,cfLastMul:1,cpMul:0.96,tail:0.8},opts),q=o.beat,n=cf.length,events=[],marks=[];
  if(!(q>0))throw new Error('playback: beat must be a positive number of seconds');
  if(o.voices!=='cp')cf.forEach((note,m)=>{const last=m===n-1;
    events.push({t:m*4*q,midi:midiOf(note),dur:(last?o.last:4)*q*(last?o.cfLastMul:o.cfMul),part:'cf'});});
  slots.forEach((s,i)=>{const t=(s.m*4+s.b)*q;marks.push({i,t});
    if(o.voices==='cf'||!vals[i]||s.tiedFrom!=null)return;
    let d=s.dur;if(s.tieTo!=null)d+=slots[s.tieTo].dur;
    events.push({t,midi:midiOf(vals[i]),dur:(s.m===n-1?o.last:d)*q*o.cpMul,part:'cp'});});
  events.sort((a,b)=>a.t-b.t);
  return {events,marks,end:n*4*q+o.tail};
}
// The settings the app used: the practice score (playAll) and the short excerpts (drills, "学ぶ").
const PRACTICE={last:6,cfMul:0.98,cfLastMul:1,cpMul:0.96};
const EXCERPT={last:5,cfMul:0.97,cfLastMul:0.97,cpMul:0.95};

// Both voices of one slot together (clicking a note, Enter, the drills' "dyad" questions).
function dyad(cfNote,cpNote,dur){
  const ev=[{t:0,midi:midiOf(cfNote),dur,part:'cf'}];
  if(cpNote)ev.push({t:0,midi:midiOf(cpNote),dur,part:'cp'});
  return ev;
}
// Selected slots one after another, each with its cantus note (an issue's places, a review hint).
function cols(cf,slots,vals,list,step=0.7,mul=0.95){
  const ev=[];
  list.forEach((i,k)=>{const t=k*step,d=step*mul;
    ev.push({t,midi:midiOf(cf[slots[i].m]),dur:d,part:'cf'});
    if(vals[i])ev.push({t,midi:midiOf(vals[i]),dur:d,part:'cp'});});
  return ev;
}
// Excerpts keep their tempo between 60 and 160 (and 96 if the field is empty), as before.
const excerptBeat=tempo=>60/Math.max(60,Math.min(160,+tempo||96));

const GP={piece,dyad,cols,excerptBeat,PRACTICE,EXCERPT};
root.GP=GP;
if(typeof module!=='undefined'&&module.exports)module.exports=GP;
})(typeof self!=='undefined'?self:globalThis);
