'use strict';
const ROOT='https://rtmypqeunxsibtgxiuuc.supabase.co';
const API='sb_publishable_bJG4XMwNAcekbQ1VilMemw_bAKSgkuX';
const SESSION='pitchcore-cloud-session-v04-dev';
const $=id=>document.getElementById(id);
let session=null,busy=false;
const status=t=>{$('status').textContent=t};
function hideIdentity(){$('identity').hidden=true;$('profiles').replaceChildren();}
function showLogin(t){hideIdentity();$('login').hidden=false;$('logout').hidden=!session;status(t);}
function clearSession(){session=null;try{sessionStorage.removeItem(SESSION)}catch{}hideIdentity();$('password').value='';}
function storeSession(s){if(typeof s?.access_token!=='string'||!s.access_token||typeof s.refresh_token!=='string'||!s.refresh_token||!Number.isFinite(s.expires_in)||s.expires_in<=0)throw Error('Ugyldig session');session={access_token:s.access_token,refresh_token:s.refresh_token,expires_at:Date.now()+s.expires_in*1000};try{sessionStorage.setItem(SESSION,JSON.stringify(session))}catch{/* memory-only fallback */}}
async function request(path,body,token){const headers={apikey:API,'Content-Type':'application/json'};if(token)headers.Authorization='Bearer '+token;const r=await fetch(ROOT+path,{method:'POST',headers,body:JSON.stringify(body),cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(15000)});if(!r.ok){const e=Error('Serverafvisning');e.status=r.status;throw e;}return r.status===204?null:await r.json();}
async function refreshToken(){const s=await request('/auth/v1/token?grant_type=refresh_token',{refresh_token:session.refresh_token});storeSession(s);}
const uuid=s=>typeof s==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
function validateRows(rows){if(!Array.isArray(rows)||!rows.every(r=>r&&uuid(r.player_id)&&uuid(r.club_id)&&uuid(r.team_id)&&[r.player_name,r.club_name,r.team_name].every(v=>typeof v==='string'&&v.trim())&&(r.position===null||typeof r.position==='string')&&(r.shirt_number===null||Number.isInteger(r.shirt_number)))||new Set(rows.map(r=>r.club_id)).size!==rows.length)throw Error('Ugyldigt identitetssvar');return rows;}
function showRows(rows){hideIdentity();for(const r of rows){const card=document.createElement('article');card.className='card';const name=document.createElement('h2');name.textContent=r.player_name;const club=document.createElement('p');club.textContent=r.club_name+' · '+r.team_name;const detail=document.createElement('p');detail.className='muted';detail.textContent=[r.position,r.shirt_number===null?null:'#'+r.shirt_number].filter(Boolean).join(' · ');card.append(name,club,detail);$('profiles').append(card);}$('login').hidden=true;$('logout').hidden=false;$('identity').hidden=false;status('Adgang verificeret på serveren.');}
async function revoke(){const old=session;clearSession();if(!old)return true;try{await request('/auth/v1/logout?scope=local',{},old.access_token);return true}catch{return false}}
async function verify(){hideIdentity();if(!session){showLogin('Log ind med din testkonto.');return;}status('Kontrollerer adgang…');try{if(Date.now()+60000>=session.expires_at)await refreshToken();let rows;try{rows=await request('/rest/v1/rpc/pitchcore_get_my_player_identity',{},session.access_token)}catch(e){if(e.status!==401)throw e;await refreshToken();rows=await request('/rest/v1/rpc/pitchcore_get_my_player_identity',{},session.access_token)}rows=validateRows(rows);if(!rows.length){await revoke();showLogin('Ingen aktiv spilleradgang.');return;}if(document.visibilityState==='hidden'){hideIdentity();return;}showRows(rows);}catch(e){await revoke();showLogin('Adgang kunne ikke verificeres. Log ind igen. Kontrollér forbindelse og databasefunktion.');}}
async function run(fn){if(busy)return;busy=true;for(const b of document.querySelectorAll('button'))b.disabled=true;try{await fn()}finally{busy=false;for(const b of document.querySelectorAll('button'))b.disabled=false;}}
$('login').addEventListener('submit',e=>{e.preventDefault();run(async()=>{const email=$('email').value.trim(),password=$('password').value;$('password').value='';clearSession();status('Logger ind…');try{storeSession(await request('/auth/v1/token?grant_type=password',{email,password}));await verify()}catch{clearSession();showLogin('Login mislykkedes. Kontrollér oplysninger og forbindelse.');}})});
$('refresh').addEventListener('click',()=>run(verify));
$('logout').addEventListener('click',()=>run(async()=>{const ok=await revoke();showLogin(ok?'Du er logget ud.':'Lokal session fjernet. Serverens logud kunne ikke bekræftes.');}));
$('local').addEventListener('click',()=>run(async()=>{const ok=await revoke();if(!ok){showLogin('Lokal session fjernet. Serverens logud kunne ikke bekræftes. Tryk tilbage igen.');return;}location.replace('index.html');}));
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')hideIdentity();else if(session)run(verify);});
window.addEventListener('pagehide',hideIdentity);window.addEventListener('pageshow',e=>{if(e.persisted){hideIdentity();run(verify);}});
setInterval(()=>{if(session&&document.visibilityState==='visible')run(verify);},30000);
try{const saved=JSON.parse(sessionStorage.getItem(SESSION)||'null');if(saved&&typeof saved.access_token==='string'&&typeof saved.refresh_token==='string'&&Number.isFinite(saved.expires_at))session=saved;}catch{clearSession();}
run(verify);
