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
function hideIdentity(){$('identity').hidden=true;$('profiles').replaceChildren();$('training').replaceChildren();}
function showLogin(t){hideIdentity();$('login').hidden=false;$('logout').hidden=!session;$('retry').hidden=!session;status(t);}
function clearSession(){session=null;try{localStorage.removeItem(SESSION)}catch{persistenceOK=false;}try{sessionStorage.removeItem(SESSION)}catch{}hideIdentity();$('password').value='';}
function storeSession(s){if(invalidated)throw Error('Session ændret i anden fane');if(typeof s?.access_token!=='string'||!s.access_token||typeof s.refresh_token!=='string'||!s.refresh_token||!Number.isFinite(s.expires_in)||s.expires_in<=0)throw Error('Ugyldig session');session={access_token:s.access_token,refresh_token:s.refresh_token,expires_at:Date.now()+s.expires_in*1000};try{localStorage.setItem(SESSION,JSON.stringify(session));sessionStorage.removeItem(SESSION);}catch{persistenceOK=false;}}
async function request(path,body,token){const headers={apikey:API,'Content-Type':'application/json'};if(token)headers.Authorization='Bearer '+token;const r=await fetch(ROOT+path,{method:'POST',headers,body:JSON.stringify(body),cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(15000)});if(!r.ok){const e=Error('Serverafvisning');e.status=r.status;throw e;}return r.status===204?null:await r.json();}
async function refreshToken(){const old=session.refresh_token;const s=await request('/auth/v1/token?grant_type=refresh_token',{refresh_token:old});if(persistenceOK){let saved;try{saved=JSON.parse(localStorage.getItem(SESSION)||'null');}catch{persistenceOK=false;}if(persistenceOK&&saved?.refresh_token!==old){invalidated=true;hideIdentity();location.reload();throw Error('Session ændret i anden fane');}}storeSession(s);}
const uuid=s=>typeof s==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
function validateRows(rows){if(!Array.isArray(rows)||!rows.every(r=>r&&uuid(r.player_id)&&uuid(r.club_id)&&uuid(r.team_id)&&[r.player_name,r.club_name,r.team_name].every(v=>typeof v==='string'&&v.trim())&&(r.position===null||typeof r.position==='string')&&(r.shirt_number===null||Number.isInteger(r.shirt_number)))||new Set(rows.map(r=>r.club_id)).size!==rows.length){const e=Error('Ugyldigt identitetssvar');e.status=422;throw e;}return rows;}
function showRows(rows){hideIdentity();for(const r of rows){const card=document.createElement('article');card.className='card';const name=document.createElement('h2');name.textContent=r.player_name;const club=document.createElement('p');club.textContent=r.club_name+' · '+r.team_name;const detail=document.createElement('p');detail.className='muted';detail.textContent=[r.position,r.shirt_number===null?null:'#'+r.shirt_number].filter(Boolean).join(' · ');card.append(name,club,detail);$('profiles').append(card);}$('login').hidden=true;$('logout').hidden=false;$('identity').hidden=false;$('retry').hidden=true;status('Adgang verificeret på serveren.'+(!persistenceOK?' Sessionslagring er utilgængelig; login kan kræves igen.':''));}
async function readTraining(table,columns,filter,token){
 const all=[];
 for(let offset=0;offset<10000;offset+=100){
 const r=await fetch(ROOT+'/rest/v1/'+table+'?select='+columns+'&'+filter,{headers:{apikey:API,Authorization:'Bearer '+token,Range:`${offset}-${offset+99}`,'Range-Unit':'items'},cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!r.ok){const e=Error('Træningsdata afvist');e.status=r.status;throw e;}
 const data=await r.json();if(!Array.isArray(data)||data.length>100)throw Error('Ugyldigt træningssvar');all.push(...data);if(data.length<100)return all;
 }throw Error('For mange træningsdata');
}
function showTraining(results){
 const host=$('training');host.replaceChildren();
 const add=(parent,tag,value,cls)=>{const e=document.createElement(tag);e.textContent=value??'';if(cls)e.className=cls;parent.append(e);return e;};
 for(const {identity,items} of results){
 add(host,'h2','Fysisk træning · '+identity.club_name);
 if(!items.length)add(host,'p','Ingen publicerede fysiske træningspas.','muted');
 for(const item of items){const s=item.session,a=item.assignment;const card=add(host,'article','','card');add(card,'h2',s.title);add(card,'p',[a.assigned_date||s.planned_date||'Dato ikke angivet',s.planned_start,s.duration_minutes!=null?s.duration_minutes+' min.':null].filter(Boolean).join(' · '),'muted');if(s.description)add(card,'p',s.description);
 const group=(g,parent)=>{for(const e of g.exercises){add(parent,'h3',[e.label,e.name].filter(Boolean).join(' · '));add(parent,'p',[e.load_text,e.sets_text&&e.reps_text?e.sets_text+' × '+e.reps_text:e.sets_text||e.reps_text,e.dosage_text].filter(Boolean).join(' · '),'muted');if(e.instructions)add(parent,'p',e.instructions);}};
 for(const g of item.groups.filter(g=>g.segment_id===null))group(g,card);
 for(const seg of item.segments){add(card,'h3',seg.title);if(seg.description)add(card,'p',seg.description);for(const g of item.groups.filter(g=>g.segment_id===seg.id))group(g,card);}
 }
 }
}
async function revoke(){const old=session;clearSession();if(!old)return persistenceOK;try{await request('/auth/v1/logout?scope=local',{},old.access_token);return persistenceOK}catch{return false}}
async function verify(){hideIdentity();if(invalidated)return;if(!session){showLogin('Log ind med din testkonto.');return;}status('Kontrollerer adgang…');try{if(Date.now()+60000>=session.expires_at)await refreshToken();let rows;try{rows=await request('/rest/v1/rpc/pitchcore_get_my_player_identity',{},session.access_token)}catch(e){if(e.status!==401)throw e;await refreshToken();rows=await request('/rest/v1/rpc/pitchcore_get_my_player_identity',{},session.access_token)}rows=validateRows(rows);if(invalidated)return;if(!rows.length){await revoke();showLogin('Ingen aktiv spilleradgang.');return;}if(invalidated||document.visibilityState==='hidden'){hideIdentity();return;}const token=session.access_token;const results=await Promise.all(rows.map(async identity=>({identity,items:await PitchCoreAssignedTraining.load(identity,(t,c,f)=>readTraining(t,c,f,token))})));if(invalidated||document.visibilityState==='hidden'||session?.access_token!==token){hideIdentity();return;}showRows(rows);showTraining(results);}catch(e){if(invalidated)return;if(!e.status||e.status>=500||e.status===429){showLogin('Adgang kunne ikke verificeres. Ingen profil vises. Prøv igen, når forbindelsen virker.');}else{await revoke();showLogin('Adgang kunne ikke verificeres. Log ind igen.');}}}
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
