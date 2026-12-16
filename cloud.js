'use strict';
(function(root){
  'use strict';
  const videoId=/^[A-Za-z0-9_-]{11}$/;
  const jpeg=/^\/9j\/[A-Za-z0-9+/]+={0,2}$/;
  const icons={
    image:'<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',
    video:'<circle cx="12" cy="12" r="9"/><path d="m10 8 6 4-6 4z"/>'
  };
  let active=null;

  async function load(item,read){
    const session=item.session.id;
    const exercises=new Set(item.groups.flatMap(group=>group.exercises.map(exercise=>exercise.id)));
    const rows=await read('training_exercise_media','exercise_id,session_id,youtube_id,has_image','session_id=eq.'+session+'&order=exercise_id');
    const map=new Map();
    for(const row of rows){
      if(row.session_id!==session||!exercises.has(row.exercise_id)||map.has(row.exercise_id)
         ||(row.youtube_id!==null&&!videoId.test(row.youtube_id))||typeof row.has_image!=='boolean'){
        throw Error('Ugyldige træningsmedier');
      }
      map.set(row.exercise_id,row);
    }
    return map;
  }

  function close(){
    if(!active)return;
    const state=active;
    active=null;
    state.dialog.close();
    state.dialog.remove();
  }

  function reconcile(results){
    if(!active)return;
    const exists=results.some(({items})=>items.some(item=>{
      if(item.assignment.id!==active.assignment)return false;
      const media=item.media?.get(active.exercise);
      return media&&(active.kind==='video'?media.youtube_id===active.youtube:media.has_image);
    }));
    if(!exists)close();
  }

  async function open(kind,name,assignment,media,read){
    close();
    const dialog=document.createElement('dialog');
    dialog.className='cloud-media-dialog card';
    const heading=document.createElement('strong');
    heading.textContent=name;
    const button=document.createElement('button');
    button.type='button';
    button.className='btn ghost';
    button.textContent='Luk';
    const content=document.createElement('div');
    content.className='cloud-media-content';
    dialog.append(heading,button,content);
    button.onclick=close;
    dialog.addEventListener('close',()=>{if(active?.dialog===dialog)close();});
    const state={dialog,assignment,exercise:media.exercise_id,kind,youtube:media.youtube_id};
    active=state;
    document.body.append(dialog);
    dialog.showModal();
    if(kind==='video'){
      const player=document.createElement('iframe');
      player.title='YouTube-video til '+name;
      player.src='https://www.youtube-nocookie.com/embed/'+media.youtube_id;
      player.referrerPolicy='strict-origin-when-cross-origin';
      player.allowFullscreen=true;
      const link=document.createElement('a');
      link.textContent='Åbn på YouTube';
      link.href='https://www.youtube.com/watch?v='+media.youtube_id;
      link.target='_blank';
      link.rel='noopener noreferrer';
      content.append(player,link);
      return;
    }
    content.textContent='Henter billede…';
    try{
      const rows=await read('training_exercise_media','exercise_id,image_base64','exercise_id=eq.'+media.exercise_id+'&order=exercise_id');
      const row=rows[0];
      if(rows.length!==1||row.exercise_id!==media.exercise_id||typeof row.image_base64!=='string'
         ||row.image_base64.length>349528||!jpeg.test(row.image_base64))throw Error();
      if(active!==state)return;
      const image=document.createElement('img');
      image.alt='Billede til '+name;
      image.src='data:image/jpeg;base64,'+row.image_base64;
      content.replaceChildren(image);
    }catch{
      if(active===state)content.textContent='Billedet kunne ikke hentes.';
    }
  }

  function render(row,exercise,assignment,media,read){
    if(!media)return;
    const kinds=[];
    if(media.has_image)kinds.push('image');
    if(media.youtube_id)kinds.push('video');
    for(const kind of kinds){
      const button=document.createElement('button');
      button.type='button';
      button.className='cloud-media-icon';
      button.setAttribute('aria-label',(kind==='image'?'Vis billede til ':'Vis video til ')+exercise.name);
      button.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[kind]+'</svg>';
      button.onclick=()=>open(kind,exercise.name,assignment,media,read);
      row.append(button);
    }
  }

  root.PitchCoreCloudMedia=Object.freeze({load,render,close,reconcile});
})(globalThis);

const ROOT='https://rtmypqeunxsibtgxiuuc.supabase.co';
const API='sb_publishable_bJG4XMwNAcekbQ1VilMemw_bAKSgkuX';
const SESSION='pitchcore-cloud-session-v04-dev';
const MODE='pitchcore-launch-mode-v04';
let persistenceOK=true;
function markMode(mode){try{localStorage.setItem(MODE,mode);return true;}catch{persistenceOK=false;return false;}}
const $=id=>document.getElementById(id);
let session=null,busy=false,invalidated=false;
const status=t=>{$('status').textContent=t};
function hideIdentity(keepMedia=false){$('pc13').replaceChildren();PitchCoreCheckin.close();if(keepMedia!==true)PitchCoreCloudMedia.close();$('identity').hidden=true;$('profiles').replaceChildren();$('training').replaceChildren();}
function showLogin(t){hideIdentity();$('login').hidden=false;$('logout').hidden=!session;$('retry').hidden=!session;status(t);}
function clearSession(){commentDrafts.clear();selectedTrainingDate=null;openTrainingPasses.clear();session=null;try{localStorage.removeItem(SESSION)}catch{persistenceOK=false;}try{sessionStorage.removeItem(SESSION)}catch{}hideIdentity();$('password').value='';}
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

const commentDrafts=new Map();
const commentKey=(assignment,exercise)=>assignment+'|'+exercise;

async function loadComments(item,token){
 const assignment=item.assignment.id;
 const rows=await readTraining('training_exercise_comments','assignment_id,exercise_id,comment_text',
  'assignment_id=eq.'+assignment+'&order=exercise_id',token);
 const ids=new Set(item.groups.flatMap(group=>group.exercises.map(exercise=>exercise.id)));
 const comments=new Map();
 for(const row of rows){
  if(row.assignment_id!==assignment||!ids.has(row.exercise_id)||comments.has(row.exercise_id)
   ||typeof row.comment_text!=='string'||row.comment_text.length>1000)throw Error('Ugyldig træningskommentar');
  comments.set(row.exercise_id,row.comment_text);
 }
 return comments;
}

function renderComment(card,assignment,exercise,comments){
 if(!uuid(assignment)||!uuid(exercise.id)||!comments)return;
 const key=commentKey(assignment,exercise.id);
 const state=commentDrafts.get(key)||{text:comments.get(exercise.id)||'',saved:comments.get(exercise.id)||''};
 state.comments=comments;
 const field=document.createElement('textarea');
 field.className='exercise-comment';
 field.rows=1;
 field.maxLength=1000;
 field.placeholder='Kommentar…';
 field.value=state.text;
 field.dataset.exerciseComment=key;
 field.setAttribute('aria-label','Kommentar til '+exercise.name);
 const message=document.createElement('span');
 message.className='muted exercise-comment-status';
 message.setAttribute('role','status');
 const retry=document.createElement('button');
 retry.type='button';
 retry.className='btn ghost';
 retry.textContent='Gem igen';
 function updateStatus(){
  retry.hidden=!state.error;
  message.textContent=state.error?'Kommentaren er ikke gemt.':
   state.text!==state.saved||state.saving?'Gemmer kommentar…':state.confirmed?'Gemt':'';
 }
 state.render=updateStatus;
 async function save(){
  clearTimeout(state.timer);
  if(commentDrafts.get(key)!==state||state.saving||!session||invalidated)return;
  if(state.text===state.saved&&!state.uncertain){
   state.error=false;commentDrafts.delete(key);state.render();
   return;
  }
  const value=state.text;
  const token=session.access_token;
  state.saving=true;
  state.error=false;
  state.render();
  try{
   const result=await request('/rest/v1/rpc/pitchcore_set_exercise_comment',{
    p_assignment_id:assignment,p_exercise_id:exercise.id,p_comment:value
   },token);
   if(result?.comment!==value)throw Error('Uventet gemmesvar');
   if(commentDrafts.get(key)!==state||invalidated)return;
   state.saved=value;
   state.uncertain=false;
   state.comments.set(exercise.id,value);
   state.confirmed=true;
  }catch{
   if(commentDrafts.get(key)!==state)return;
   state.error=true;
   state.uncertain=true;
  }finally{
   state.saving=false;
   state.render();
  }
  if(commentDrafts.get(key)!==state)return;
  if(!state.error&&state.text!==state.saved){state.timer=setTimeout(save,0);return;}
  if(!state.error)commentDrafts.delete(key);
 }
 field.addEventListener('input',()=>{
  state.text=field.value;
  state.error=false;
  commentDrafts.set(key,state);
  clearTimeout(state.timer);
  state.timer=setTimeout(save,650);
  updateStatus();
 });
 field.addEventListener('blur',save);
 retry.onclick=save;
 card.append(field,message,retry);
 updateStatus();
}

function focusedCommentKey(){
 return document.activeElement?.dataset.exerciseComment;
}

function containsComment(results,key){
 return results.some(({items})=>items.some(item=>item.groups.some(group=>group.exercises.some(
  exercise=>commentKey(item.assignment.id,exercise.id)===key
 ))));
}

const PitchCoreCheckin = (() => {
 const questions=[
  ['Søvnkvalitet','Meget dårlig','Meget god'],
  ['Energiniveau','Meget lavt','Meget højt'],
  ['Muskelømhed','Ingen','Meget øm'],
  ['Stressniveau','Intet','Meget højt'],
  ['Humør','Meget dårligt','Meget godt'],
  ['Træningsparathed','Meget lav','Meget høj'],
 ];
 const clock=new Intl.DateTimeFormat('sv-SE',{
  timeZone:'Europe/Copenhagen',year:'numeric',month:'2-digit',day:'2-digit'
 });
 const today=()=>clock.format(new Date());
 const validAnswers=answers=>Array.isArray(answers)&&answers.length===questions.length&&
  answers.every(n=>Number.isInteger(n)&&n>=1&&n<=10);
 let currentView;
 const active=()=>currentView?.identity;
 const retain=results=>currentView&&results.some(({identity,checkin})=>
  identity.club_id===currentView.identity.club_id&&identity.player_id===currentView.identity.player_id&&!checkin
 );
 function close(){
  currentView=null;
  $('checkin')?.replaceChildren();
 }
 function draw(results){
  close();
  const host=$('checkin');
  if(!host||!results.length)return;
  for(const entry of results){
   const {identity,items}=entry;
   const panel=document.createElement('section');
   panel.className='card daily-checkin';
   host.append(panel);
   const add=(parent,tag,text)=>{
    const node=document.createElement(tag);node.textContent=text;parent.append(node);return node;
   };
   const button=(parent,text,action)=>{
    const node=add(parent,'button',text);
    node.type='button';node.className='btn ghost';node.addEventListener('click',action);return node;
   };
   function showHome(){
    if(currentView?.panel===panel)currentView=null;
    panel.replaceChildren();
    add(panel,'h2',results.length>1?'I dag · '+identity.club_name:'I dag');
    if(entry.checkinUnavailable)add(panel,'p','Check-in kunne ikke hentes. Prøv at opdatere appen.');
    else if(entry.checkin?.date===today())add(panel,'p','Check-in registreret');
    else button(panel,'Start check-in',()=>{
     const form={answers:Array(questions.length).fill(null),step:0,saving:false,error:''};
     const previous=currentView;
     if(previous&&previous.panel!==panel)previous.cancel();
     currentView={form,panel,identity,cancel:showHome};
     showQuestion(form);
    });
    const planned=items.filter(({assignment,session:pass})=>(assignment.assigned_date||pass.planned_date)===today());
    if(planned.length)button(panel,'Se dagens træning · '+planned.length,()=>{
     selectedTrainingDate=today();showTraining(results);$('training').scrollIntoView?.({block:'start'});
    });
    else add(panel,'p','Ingen træning i dag');
   }
   function showQuestion(form){
    panel.replaceChildren();
    const [label,low,high]=questions[form.step];
    const heading=add(panel,'h2','Check-in · '+(form.step+1)+' af '+questions.length);
    heading.tabIndex=-1;
    add(panel,'h3',label);
    const scale=add(panel,'div','');scale.className='checkin-scale';
    for(let n=1;n<=10;n++){
     const choice=button(scale,String(n),()=>{
      form.answers[form.step]=n;
      for(const control of scale.children)control.setAttribute('aria-pressed',String(control===choice));
      next.disabled=false;
     });
     choice.setAttribute('aria-pressed',String(form.answers[form.step]===n));
    }
    const ends=add(panel,'p',low+' (1) · '+high+' (10)');ends.className='muted';
    const actions=add(panel,'div','');actions.className='actions';
    button(actions,form.step?'Tilbage':'Annullér',()=>{
     if(form.saving)return;
     if(!form.step){showHome();return;}
     form.step--;showQuestion(form);
    });
    const last=form.step===questions.length-1;
    const next=button(actions,last?'Send check-in':'Næste',async()=>{
     if(form.saving||currentView?.form!==form||form.answers[form.step]===null)return;
     if(!last){form.step++;showQuestion(form);return;}
     if(!session||!validAnswers(form.answers))return;
     form.saving=true;
     next.disabled=true;
     form.error='';
     message.textContent='Gemmer…';
     try{
      const answer=await request('/rest/v1/rpc/pitchcore_record_player_checkin',{
       p_club_id:identity.club_id,p_player_id:identity.player_id,p_answers:[...form.answers]
      },session.access_token);
      if(!validAnswers(answer?.answers)||!/^\d{4}-\d{2}-\d{2}$/.test(answer.date))throw Error();
      if(currentView?.form!==form)return;
      entry.checkin=answer;
      showHome();
     }catch{
      if(currentView?.form!==form)return;
      form.error='Check-in kunne ikke gemmes. Prøv igen.';
      message.textContent=form.error;
     }finally{form.saving=false;next.disabled=false;}
    });
    next.disabled=form.answers[form.step]===null;
    const message=add(panel,'p',form.error);message.setAttribute('role','status');
    heading.focus();
   }
   showHome();
  }
 }
 async function load(identity,token){
  const filter='club_id=eq.'+identity.club_id+'&player_id=eq.'+identity.player_id+
   '&checkin_date=eq.'+today()+'&order=checkin_date';
  const rows=await readTraining('player_daily_checkins','checkin_date,answers,club_id,player_id',filter,token);
  if(!rows.length)return null;
  const row=rows[0];
  if(rows.length!==1||row.club_id!==identity.club_id||row.player_id!==identity.player_id||
     !validAnswers(row.answers)||row.checkin_date!==today())throw Error('Ugyldig check-in');
  return {date:row.checkin_date,answers:row.answers};
 }
 return Object.freeze({draw,close,load,active,retain,today,validAnswers});
})();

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
     PitchCoreCloudMedia.render(titleRow,exercise,assignment.id,item.media?.get(exercise.id),
      (table,columns,filter)=>readTraining(table,columns,filter,session.access_token));
     const dose = formatTrainingDose(exercise);
     if(dose) add(card,'p',dose,'muted');
     if(exercise.instructions) add(card,'p',exercise.instructions);
     renderFeedback(card,assignment.id,exercise.id,item.feedback);
     renderComment(card,assignment.id,exercise,item.comments);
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
async function verify(keepFocused=false){const keep13=keepFocused&&$('pc13').querySelector('textarea,details');const focus=keepFocused&&focusedCommentKey();const checkin=keepFocused&&PitchCoreCheckin.active();if(!focus&&!checkin&&!keep13)hideIdentity(true);if(invalidated)return;if(!session){showLogin('Vælg første login, hvis du endnu ikke har gemt en kode.');return;}status('Kontrollerer adgang…');let stage='identity';try{if(Date.now()+60000>=session.expires_at)await refreshToken();let rows;try{rows=await request('/rest/v1/rpc/pitchcore_get_my_player_identity',{},session.access_token)}catch(e){if(e.status!==401)throw e;await refreshToken();rows=await request('/rest/v1/rpc/pitchcore_get_my_player_identity',{},session.access_token)}rows=validateRows(rows);if(invalidated)return;if(!rows.length){await revoke();showLogin('Ingen aktiv spilleradgang.');return;}if(invalidated||document.visibilityState==='hidden'){hideIdentity();return;}stage='training';const token=session.access_token;const results=await Promise.all(rows.map(async identity=>{
 const items=await PitchCoreAssignedTraining.load(identity,(t,c,f)=>readTraining(t,c,f,token));
 for(const item of items){
  item.feedback=await loadFeedback(item,token);
  item.comments=await loadComments(item,token);
  item.media=await PitchCoreCloudMedia.load(item,(t,c,f)=>readTraining(t,c,f,token));
 }
 const checkin=await PitchCoreCheckin.load(identity,token)
  .then(value=>({checkin:value}))
  .catch(error=>{
   if(error.status===401)throw error;
   return {checkinUnavailable:true};
  });
 return {identity,items,...checkin};
 }));if(invalidated||document.visibilityState==='hidden'||session?.access_token!==token){hideIdentity();return;}PitchCoreCloudMedia.reconcile(results);if(keep13&&$('pc13').dataset.ids===rows.map(r=>r.player_id).join()){status('Adgang verificeret på serveren.');return;}if((focus&&focusedCommentKey()===focus&&containsComment(results,focus))||(checkin&&PitchCoreCheckin.retain(results))){status('Adgang verificeret på serveren.');return;}showRows(rows);$('pc13').dataset.ids=rows.map(r=>r.player_id).join();PC13.player($('pc13'),rows,(name,body)=>request('/rest/v1/rpc/'+name,body,session.access_token));showTraining(results);PitchCoreCheckin.draw(results);}catch(e){if(invalidated)return;if(!e.status||e.status>=500||e.status===429){showLogin(stage==='training'?'Træningsdata kunne ikke hentes sikkert. Ingen profil eller træning vises. Tryk Prøv igen.':'Adgang kunne ikke verificeres. Ingen profil vises. Prøv igen, når forbindelsen virker.');}else{await revoke();showLogin('Adgang kunne ikke verificeres. Log ind igen.');}}}
async function run(fn){
 if(busy)return;
 busy=true;
 const buttons=[...document.querySelectorAll('button:not(:disabled)')];
 for(const button of buttons)button.disabled=true;
 try{await fn()}finally{
  busy=false;
  for(const button of buttons)button.disabled=false;
 }
}
$('login').addEventListener('submit',e=>{e.preventDefault();run(async()=>{const email=$('email').value.trim(),password=$('password').value;$('password').value='';clearSession();status('Logger ind…');try{storeSession(await request('/auth/v1/token?grant_type=password',{email,password}));await verify()}catch(err){if(invalidated)return;clearSession();showLogin(err.status===429?'For mange forsøg. Vent, før du prøver igen.':!err.status||err.status>=500?'Tjek forbindelsen og prøv igen om lidt.':'Kontrollér mailadresse og adgangskode. Har du aldrig gemt en kode, så vælg Første login ovenfor.');}})});
$('retry').addEventListener('click',()=>run(verify));
$('refresh').addEventListener('click',()=>run(verify));
$('logout').addEventListener('click',()=>run(async()=>{const ok=await revoke();showLogin(ok?'Du er logget ud.':'Logud kunne ikke bekræftes fuldt ud. Profilen er skjult.');}));
$('local').addEventListener('click',()=>run(async()=>{const ok=await revoke();if(!ok){showLogin('Logud kunne ikke bekræftes fuldt ud. Profilen er skjult. Tryk tilbage igen.');return;}if(!markMode('demo')){showLogin('Kunne ikke skifte startvisning. Kontrollér browserens lager.');return;}location.replace('index.html');}));
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')hideIdentity();else if(session)run(verify);});
window.addEventListener('pagehide',hideIdentity);window.addEventListener('pageshow',e=>{if(e.persisted){hideIdentity();run(verify);}});
setInterval(()=>{if(session&&document.visibilityState==='visible')run(()=>verify(true));},30000);
markMode('cloud');
try{const persistent=localStorage.getItem(SESSION);const legacy=persistent===null?sessionStorage.getItem(SESSION):null;const saved=JSON.parse(persistent||legacy||'null');if(saved&&typeof saved.access_token==='string'&&saved.access_token&&typeof saved.refresh_token==='string'&&saved.refresh_token&&Number.isFinite(saved.expires_at)){session=saved;if(legacy){localStorage.setItem(SESSION,legacy);sessionStorage.removeItem(SESSION);}}else if(persistent||legacy)clearSession();}catch{clearSession();persistenceOK=false;}
window.addEventListener('storage',e=>{if(e.key===SESSION||e.key===MODE||e.key===null){invalidated=true;hideIdentity();try{if(localStorage.getItem(MODE)==='demo'){location.replace('index.html');return;}}catch{}location.reload();}});
run(verify);

// Compare the loaded page and script locally, without additional network requests.
if(!document.title.includes('R3-018')){
 const reload=document.createElement('a');
 reload.href='cloud.html?v=r318';reload.className='start15';reload.id='update15';
 reload.textContent='Opdatér login til R3-018';document.getElementById('login').prepend(reload);
}
