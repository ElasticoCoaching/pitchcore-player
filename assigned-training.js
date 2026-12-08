/* Fictional-data pilot: read-only published training, no local persistence. */
(function(root){
'use strict';
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
function rows(a,valid){if(!Array.isArray(a)||a.some(r=>!r||!uuid(r.id)||!valid(r))||new Set(a.map(r=>r.id)).size!==a.length)throw Error('Ugyldige træningsdata');return a;}
async function load(identity,read){
 if(!uuid(identity.club_id)||!uuid(identity.player_id))throw Error('Ugyldig spilleridentitet');
 const club=identity.club_id,player=identity.player_id;
 const assignments=rows(await read('training_player_assignments','id,club_id,session_id,player_id,assigned_date,status,published_at',`club_id=eq.${club}&player_id=eq.${player}&status=eq.published&order=assigned_date,id`),r=>r.club_id===club&&r.player_id===player&&r.status==='published'&&r.published_at&&uuid(r.session_id));
 const out=[];
 for(const a of assignments){
 const id=a.session_id;
 const sessions=rows(await read('training_sessions','id,club_id,title,description,session_type,planned_date,planned_start,duration_minutes,access_category',`id=eq.${id}&club_id=eq.${club}&access_category=eq.physical`),r=>r.id===id&&r.club_id===club&&r.access_category==='physical');
 if(!sessions.length)continue;
 const [segments,groups,exercises]=await Promise.all([
 read('training_session_segments','id,session_id,title,segment_type,description,duration_minutes,work_seconds,rest_seconds,rounds,sort_order',`session_id=eq.${id}&order=sort_order,id`),
 read('training_exercise_groups','id,session_id,segment_id,group_type,label,sort_order',`session_id=eq.${id}&order=sort_order,id`),
 read('training_session_exercises','id,session_id,group_id,label,name,load_text,sets_text,reps_text,dosage_text,instructions,sort_order',`session_id=eq.${id}&order=sort_order,id`)]);
 const ss=rows(segments,r=>r.session_id===id),sm=new Set(ss.map(r=>r.id));
 const gg=rows(groups,r=>r.session_id===id&&(r.segment_id===null||sm.has(r.segment_id))&&['single','superset'].includes(r.group_type)),gm=new Set(gg.map(r=>r.id));
 const ee=rows(exercises,r=>r.session_id===id&&gm.has(r.group_id));
 const nested=gg.map(g=>({...g,exercises:ee.filter(e=>e.group_id===g.id)}));
 if(nested.some(g=>g.group_type==='single'?g.exercises.length!==1:g.exercises.length<2))throw Error('Ufuldstændigt træningspas');
 out.push({assignment:a,session:sessions[0],segments:ss,groups:nested});
 }
 return out;
}
root.PitchCoreAssignedTraining=Object.freeze({load});
})(globalThis);
