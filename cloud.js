'use strict';
const ROOT='https://rtmypqeunxsibtgxiuuc.supabase.co';
const API='sb_publishable_bJG4XMwNAcekbQ1VilMemw_bAKSgkuX';
const SESSION='pitchcore-cloud-session-v04-dev';
const MODE='pitchcore-launch-mode-v04';
let persistenceOK=true;
function markMode(mode){try{localStorage.setItem(MODE,mode);return true;}catch{persistenceOK=false;return false;}}
const $=id=>document.getElementById(id);
let session=null,busy=false,invalidated=false;
const status=t=>{$('status').textContent=t};
function hideIdentity(keepMedia=false){if(keepMedia!==true)globalThis.PitchCoreCloudMedia?.close();$('identity').hidden=true;$('profiles').replaceChildren();$('training').replaceChildren();}
function showLogin(t){hideIdentity();$('login').hidden=false;$('logout').hidden=!session;$('retry').hidden=!session;status(t);}
function clearSession(){selectedTrainingDate=null;openTrainingPasses.clear();session=null;try{localStorage.removeItem(SESSION)}catch{persistenceOK=false;}try{sessionStorage.removeItem(SESSION)}catch{}hideIdentity();$('password').value='';}
function storeSession(s){if(invalidated)throw Error('Session ændret i anden fane');if(typeof s?.access_token!=='string'||!s.access_token||typeof s.refresh_token!=='string'||!s.refresh_token||!Number.isFinite(s.expires_in)||s.expires_in<=0)throw Error('Ugyldig session');session={access_token:s.access_token,refresh_token:s.refresh_token,expires_at:Date.now()+s.expires_in*1000};try{localStorage.setItem(SESSION,JSON.stringify(session));sessionStorage.removeItem(SESSION);}catch{persistenceOK=false;}}
async function request(path,body,token){const headers={apikey:API,'Content-Type':'application/json'};if(token)headers.Authorization='Bearer '+token;const r=await fetch(ROOT+path,{method:'POST',headers,body:JSON.stringify(body),cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(15000)});if(!r.ok){const e=Error('Serverafvisning');e.status=r.status;throw e;}return r.status===204?null:await r.json();}
async function refreshToken(){const old=session.refresh_token;const s=await request('/auth/v1/token?grant_type=refresh_token',{refresh_token:old});if(persistenceOK){let saved;try{saved=JSON.parse(localStorage.getItem(SESSION)||'null');}catch{persistenceOK=false;}if(persistenceOK&&saved?.refresh_token!==old){invalidated=true;hideIdentity();location.reload();throw Error('Session ændret i anden fane');}}storeSession(s);}
const uuid=s=>typeof s==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
function validateRows(rows){if(!Array.isArray(rows)||!rows.every(r=>r&&uuid(r.player_id)&&uuid(r.club_id)&&uuid(r.team_id)&&[r.player_name,r.club_name,r.team_name].every(v=>typeof v==='string'&&v.trim())&&(r.position===null||typeof r.position==='string')&&(r.shirt_number===null||Number.isInteger(r.shirt_number)))||new Set(rows.map(r=>r.club_id)).size!==rows.length){const e=Error('Ugyldigt identitetssvar');e.status=422;throw e;}return rows;}
function showRows(rows){hideIdentity(true);for(const r of rows){const card=document.createElement('article');card.className='card';const name=document.createElement('h2');name.textContent=r.player_name;const club=document.createElement('p');club.textContent=r.club_name+' · '+r.team_name;const detail=document.createElement('p');detail.className='muted';detail.textContent=[r.position,r.shirt_number===null?null:'#'+r.shirt_number].filter(Boolean).join(' · ');card.append(name,club,detail);$('profiles').append(card);}$('login').hidden=true;$('logout').hidden=false;$('identity').hidden=false;$('retry').hidden=true;status('Adgang verificeret på serveren.'+(!persistenceOK?' Sessionslagring er utilgængelig; login kan kræves igen.':''));}
async function readTraining(table,columns,filter,token){
 const all=[];
 for(let offset=0;offset<10000;offset+=100){
 const r=await fetch(ROOT+'/rest/v1/'+table+'?select='+columns+'&'+filter,{headers:{apikey:API,Authorization:'Bearer '+token,Range:`${offset}-${offset+99}`,'Range-Unit':'items'},cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!r.ok){const e=Error('Træningsdata afvist');e.status=r.status;throw e;}
 const data=await r.json();if(!Array.isArray(data)||data.length>100)throw Error('Ugyldigt træningssvar');all.push(...data);if(data.length<100)return all;
 }throw Error('For mange træningsdata');
}
// R2c.1: presentation only; never modify the stored prescription.
function formatTrainingDate(value){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value||''))return 'Dato ikke angivet';
 const d=new Date(value+'T12:00:00Z');
 if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==value)return 'Dato ikke angivet';
 return value.split('-').reverse().join('.');
}
function formatTrainingDose(e){
 const clean=v=>typeof v==='string'?v.trim():'';
 const load=clean(e.load_text),sets=clean(e.sets_text),reps=clean(e.reps_text);
 const count=sets&&reps?sets+' × '+reps:sets?'Sæt: '+sets:reps?'Gentagelser: '+reps:'';
 const parts=[load,count].filter(Boolean);
 const norm=v=>v.toLowerCase().replace(/\s+/g,'').replace(/×/g,'x');
 const seen=new Set(parts.map(norm));
 for(const extra of clean(e.dosage_text).split(/\s*·\s*/).filter(Boolean)){
  const key=norm(extra);if(!seen.has(key)){parts.push(extra);seen.add(key);}
 }
 return parts.join(' · ');
}
// Calendar navigation is view state only. The verified response is never persisted.
const calendarDateFormat = new Intl.DateTimeFormat('da-DK', {dateStyle:'full', timeZone:'UTC'});
const calendarRangeFormat = new Intl.DateTimeFormat('da-DK', {day:'numeric', month:'short', timeZone:'UTC'});
let selectedTrainingDate = null;
const openTrainingPasses = new Set();

function localCalendarDate(){
 const now = new Date();
 return [now.getFullYear(), now.getMonth()+1, now.getDate()]
  .map(value => String(value).padStart(2,'0')).join('-');
}

function shiftCalendarDate(date, days){
 const day = new Date(date+'T12:00:00Z');
 day.setUTCDate(day.getUTCDate()+days);
 return day.toISOString().slice(0,10);
}

const feedbackLabels = {done:'Udført',skipped:'Ikke udført'};

async function loadFeedback(item,token){
 const assignment = item.assignment.id;
 const rows = await readTraining('training_exercise_feedback','assignment_id,exercise_id,status',
  'assignment_id=eq.'+assignment+'&order=exercise_id',token);
 const exerciseIds = new Set(item.groups.flatMap(group => group.exercises.map(exercise => exercise.id)));
 const saved = new Map();
 for(const row of rows){
  if(row.assignment_id!==assignment||!exerciseIds.has(row.exercise_id)
   ||!Object.hasOwn(feedbackLabels,row.status)||saved.has(row.exercise_id)){
   throw Error('Ugyldig træningsfeedback');
  }
  saved.set(row.exercise_id,row.status);
 }
 return saved;
}

function renderFeedback(card,assignment,exercise,feedback){
 if(!uuid(assignment)||!uuid(exercise)||!feedback)return;
 const row = document.createElement('div');
 row.className = 'exercise-feedback';
 const message = document.createElement('span');
 message.className = 'muted';
 message.setAttribute('role','status');
 const controls = [];
 function render(){
  const current = feedback.get(exercise);
  message.textContent = current ? feedbackLabels[current] : 'Ubesvaret';
  for(const [button,value] of controls)button.setAttribute('aria-pressed',String(value===current));
 }
 for(const [value,label] of Object.entries(feedbackLabels)){
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'btn ghost';
  button.textContent = label;
  button.dataset.value = value;
  button.addEventListener('click',()=>run(async()=>{
   if(!row.isConnected||!session||invalidated||value===feedback.get(exercise))return;
   const token = session.access_token;
   message.textContent = 'Gemmer…';
   try{
    const result = await request('/rest/v1/rpc/pitchcore_set_exercise_feedback',{
     p_assignment_id:assignment,p_exercise_id:exercise,p_status:value
    },token);
    if(result?.status!==value)throw Error('Uventet gemmesvar');
    if(!row.isConnected||invalidated||session?.access_token!==token)return;
    feedback.set(exercise,value);
    render();
   }catch(error){
    if(!row.isConnected||invalidated)return;
    if(error.status===401){await verify();return;}
    message.textContent = 'Kunne ikke bekræfte ændringen. Prøv igen.';
   }
  }));
  controls.push([button,value]);
  row.append(button);
 }
 row.append(message);
 card.append(row);
 render();
}

function showTraining(results){
 const host = $('training');
 const entries = results.flatMap(({identity,items}) => items.map(item => {
  const date = item.assignment.assigned_date || item.session.planned_date;
  return {identity,item,date:formatTrainingDate(date)==='Dato ikke angivet' ? null : date};
 }));
 const add = (parent,tag,value,cls) => {
  const element = document.createElement(tag);
  element.textContent = value ?? '';
  if(cls) element.className = cls;
  parent.append(element);
  return element;
 };
 const button = (parent,label,accessibleLabel,action,cls='btn ghost') => {
  const control = add(parent,'button',label,cls);
  control.type = 'button';
  control.setAttribute('aria-label',accessibleLabel);
  control.addEventListener('click',action);
  return control;
 };

 function renderPass(parent,{identity,item}){
  const {session,assignment} = item;
  const key = identity.club_id+'|'+assignment.id;
  const card = add(parent,'details','','card calendar-pass');
  card.open = openTrainingPasses.has(key);
  card.addEventListener('toggle',() => {
   if(!card.isConnected) return;
   if(card.open) openTrainingPasses.add(key);
   else openTrainingPasses.delete(key);
  });
  const summary = add(card,'summary','');
  add(summary,'strong',session.title);
  add(summary,'span',[
   identity.club_name, session.planned_start,
   session.duration_minutes!=null ? session.duration_minutes+' min.' : null
  ].filter(Boolean).join(' · '),'muted');
  if(session.description) add(card,'p',session.description);
  const renderGroups = segmentId => {
   for(const group of item.groups.filter(group => group.segment_id===segmentId)){
    for(const exercise of group.exercises){
     const titleRow=add(card,'div','','exercise-title-row');
     add(titleRow,'h4',[exercise.label,exercise.name].filter(Boolean).join(' · '));
     globalThis.PitchCoreCloudMedia?.render(titleRow,exercise,assignment.id,item.media?.get(exercise.id),
      (table,columns,filter)=>readTraining(table,columns,filter,session.access_token));
     const dose = formatTrainingDose(exercise);
     if(dose) add(card,'p',dose,'muted');
     if(exercise.instructions) add(card,'p',exercise.instructions);
     renderFeedback(card,assignment.id,exercise.id,item.feedback);
    }
   }
  };
  renderGroups(null);
  for(const segment of item.segments){
   add(card,'h3',segment.title);
   if(segment.description) add(card,'p',segment.description);
   renderGroups(segment.id);
  }
 }

 function renderCalendar(focusTarget){
  host.replaceChildren();
  add(host,'h2','Kalender');
  const today = localCalendarDate();
  const date = selectedTrainingDate || today;
  const isoWeekday = (new Date(date+'T12:00:00Z').getUTCDay()+6)%7;
  const week = shiftCalendarDate(date,-isoWeekday);
  const days = Array.from({length:7},(_,i) => shiftCalendarDate(week,i));
  const controls = add(host,'div','','calendar-controls');
  const changeDate = (next,focus) => {
   selectedTrainingDate = next;
   renderCalendar(focus);
  };
  const previous = button(controls,'‹','Forrige uge',
   () => changeDate(shiftCalendarDate(week,-7),'previous'));
  add(controls,'b',days.filter((_,i) => i===0 || i===6)
   .map(day => calendarRangeFormat.format(new Date(day+'T12:00:00Z'))).join(' – '));
  const next = button(controls,'›','Næste uge',
   () => changeDate(shiftCalendarDate(week,7),'next'));
  const dayList = add(host,'div','','calendar-days');
  const dateLabel = day => calendarDateFormat.format(new Date(day+'T12:00:00Z'));
  let activeDay;
  days.forEach((day,i) => {
   const count = entries.filter(entry => entry.date===day).length;
   const control = button(dayList,['Man','Tir','Ons','Tor','Fre','Lør','Søn'][i],
    dateLabel(day)+(count ? ', '+count+' træningspas' : ''),
    () => changeDate(day,'day'),'calendar-day');
   control.setAttribute('aria-pressed',String(day===date));
   if(day===today) control.setAttribute('aria-current','date');
   add(control,'b',String(Number(day.slice(-2))));
   if(count) add(control,'span','•','calendar-marker').setAttribute('aria-hidden','true');
   if(day===date) activeDay = control;
  });
  const selection = add(host,'div','','calendar-controls calendar-selection');
  add(selection,'h3',dateLabel(date));
  const goToday = button(selection,'I dag','Gå til i dag',() => changeDate(null,'today'));
  const matches = entries.filter(entry => entry.date===date);
  for(const entry of matches) renderPass(host,entry);
  if(!matches.length) add(host,'p','Ingen træning på denne dag.','muted');
  const undated = entries.filter(entry => !entry.date);
  if(undated.length){
   add(host,'h3','Pas uden gyldig dato');
   for(const entry of undated) renderPass(host,entry);
  }
  ({previous,next,day:activeDay,today:goToday})[focusTarget]?.focus();
 }
 renderCalendar();
}
async function revoke(){const old=session;clearSession();if(!old)return persistenceOK;try{await request('/auth/v1/logout?scope=local',{},old.access_token);return persistenceOK}catch{return false}}
async function verify(){hideIdentity(true);if(invalidated)return;if(!session){showLogin('Log ind med din testkonto.');return;}status('Kontrollerer adgang…');let stage='identity';try{if(Date.now()+60000>=session.expires_at)await refreshToken();let rows;try{rows=await request('/rest/v1/rpc/pitchcore_get_my_player_identity',{},session.access_token)}catch(e){if(e.status!==401)throw e;await refreshToken();rows=await request('/rest/v1/rpc/pitchcore_get_my_player_identity',{},session.access_token)}rows=validateRows(rows);if(invalidated)return;if(!rows.length){await revoke();showLogin('Ingen aktiv spilleradgang.');return;}if(invalidated||document.visibilityState==='hidden'){hideIdentity();return;}stage='training';const token=session.access_token;const results=await Promise.all(rows.map(async identity=>{
 const items=await PitchCoreAssignedTraining.load(identity,(t,c,f)=>readTraining(t,c,f,token));
 for(const item of items){
  item.feedback=await loadFeedback(item,token);
  if(globalThis.PitchCoreCloudMedia)item.media=await PitchCoreCloudMedia.load(item,(t,c,f)=>readTraining(t,c,f,token));
 }
 return {identity,items};
 }));if(invalidated||document.visibilityState==='hidden'||session?.access_token!==token){hideIdentity();return;}globalThis.PitchCoreCloudMedia?.reconcile(results);showRows(rows);showTraining(results);}catch(e){if(invalidated)return;if(!e.status||e.status>=500||e.status===429){showLogin(stage==='training'?'Træningsdata kunne ikke hentes sikkert. Ingen profil eller træning vises. Tryk Prøv igen.':'Adgang kunne ikke verificeres. Ingen profil vises. Prøv igen, når forbindelsen virker.');}else{await revoke();showLogin('Adgang kunne ikke verificeres. Log ind igen.');}}}
async function run(fn){if(busy)return;busy=true;for(const b of document.querySelectorAll('button'))b.disabled=true;try{await fn()}finally{busy=false;for(const b of document.querySelectorAll('button'))b.disabled=false;}}
$('login').addEventListener('submit',e=>{e.preventDefault();run(async()=>{const email=$('email').value.trim(),password=$('password').value;$('password').value='';clearSession();status('Logger ind…');try{storeSession(await request('/auth/v1/token?grant_type=password',{email,password}));await verify()}catch{if(invalidated)return;clearSession();showLogin('Login mislykkedes. Kontrollér oplysninger og forbindelse.');}})});
$('retry').addEventListener('click',()=>run(verify));
$('refresh').addEventListener('click',()=>run(verify));
$('logout').addEventListener('click',()=>run(async()=>{const ok=await revoke();showLogin(ok?'Du er logget ud.':'Logud kunne ikke bekræftes fuldt ud. Profilen er skjult.');}));
$('local').addEventListener('click',()=>run(async()=>{const ok=await revoke();if(!ok){showLogin('Logud kunne ikke bekræftes fuldt ud. Profilen er skjult. Tryk tilbage igen.');return;}if(!markMode('demo')){showLogin('Kunne ikke skifte startvisning. Kontrollér browserens lager.');return;}location.replace('index.html');}));
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')hideIdentity();else if(session)run(verify);});
window.addEventListener('pagehide',hideIdentity);window.addEventListener('pageshow',e=>{if(e.persisted){hideIdentity();run(verify);}});
setInterval(()=>{if(session&&document.visibilityState==='visible')run(verify);},30000);
markMode('cloud');
try{const persistent=localStorage.getItem(SESSION);const legacy=persistent===null?sessionStorage.getItem(SESSION):null;const saved=JSON.parse(persistent||legacy||'null');if(saved&&typeof saved.access_token==='string'&&saved.access_token&&typeof saved.refresh_token==='string'&&saved.refresh_token&&Number.isFinite(saved.expires_at)){session=saved;if(legacy){localStorage.setItem(SESSION,legacy);sessionStorage.removeItem(SESSION);}}else if(persistent||legacy)clearSession();}catch{clearSession();persistenceOK=false;}
window.addEventListener('storage',e=>{if(e.key===SESSION||e.key===MODE||e.key===null){invalidated=true;hideIdentity();try{if(localStorage.getItem(MODE)==='demo'){location.replace('index.html');return;}}catch{}location.reload();}});
run(verify);
