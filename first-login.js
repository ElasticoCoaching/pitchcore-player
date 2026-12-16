'use strict';

const ROOT='https://rtmypqeunxsibtgxiuuc.supabase.co';
const API='sb_publishable_bJG4XMwNAcekbQ1VilMemw_bAKSgkuX';
const CLOUD_SESSION='pitchcore-cloud-session-v04-dev';
const CLOUD_MODE='pitchcore-launch-mode-v04';
const form=document.getElementById('setup-form');
const submit=document.getElementById('submit-setup');
const password=document.getElementById('new-password');
const repeat=document.getElementById('repeat-password');
const status=document.getElementById('setup-status');

const inputToken=new URLSearchParams(location.hash.slice(1)).get('token_hash')||'';
const authFlow=new URLSearchParams(location.search).get('flow')==='recovery'?'recovery':'invite';
let tokenHash=/^[A-Za-z0-9._~-]{16,512}$/.test(inputToken)?inputToken:null;
let verifiedSession=null;
let busy=false;
if(location.hash)history.replaceState(null,'',location.pathname+location.search);

const help=document.getElementById('link-help'), gate=document.getElementById('verify-card');
const title=document.querySelector('h1'), checkLink=document.getElementById('check-link');
function requestNew(msg,heading='Bestil et nyt link'){
 title.textContent=heading;
 tokenHash=null;verifiedSession=null;gate.hidden=true;form.hidden=true;
 password.value='';repeat.value='';help.hidden=false;status.textContent=msg;
}
if(tokenHash){
 gate.hidden=false;
 title.textContent=authFlow==='recovery'?'Ny adgangskode':'Aktivér din konto';
}else{
 const start=new URLSearchParams(location.search).get('start');
 if(inputToken||!start)requestNew('Linket er ufuldstændigt. Åbn den nyeste mail, eller få et nyt link her. (L02)');
 else requestNew('Bestil linket, når du har adgang til din mail. Åbn den nyeste mail med det samme.',start==='reset'?'Glemt adgangskode':'Første login');
}
checkLink.onclick=async()=>{
 if(busy||!tokenHash)return;
 busy=true;checkLink.disabled=true;status.textContent='Kontrollerer linket…';
 try{
  verifiedSession=cloudSession(await auth('/auth/v1/verify','POST',{token_hash:tokenHash,type:authFlow}));
  tokenHash=null;gate.hidden=true;form.hidden=false;title.textContent='Vælg adgangskode';
  status.textContent='Linket er godkendt. Gem din kode nu.';password.focus();
 }catch(e){
  if(e.code==='otp_expired')requestNew('Linket er udløbet, brugt eller ugyldigt. Bestil et nyt her. (L01)');
  else if([400,401,403,422].includes(e.httpStatus))requestNew('Linket kunne ikke godkendes. Åbn den nyeste mail eller bestil et nyt link. (L02)');
  else status.textContent=e.httpStatus===429?'For mange forsøg. Vent lidt og prøv igen. (L04)':'Tjek forbindelsen og prøv igen. (L06)';
 }finally{busy=false;checkLink.disabled=false}
};
window.addEventListener('pageshow',e=>{if(e.persisted && (verifiedSession||!form.hidden))location.reload()});
async function auth(path,method,payload,token){
 const headers={apikey:API,'Content-Type':'application/json'};
 if(token)headers.Authorization='Bearer '+token;
 const response=await fetch(ROOT+path,{
  method,headers,body:JSON.stringify(payload),cache:'no-store',credentials:'omit',
  redirect:'error',signal:AbortSignal.timeout(15000)
 });
 if(!response.ok){
  const payload=await response.json().catch(()=>({}));
  const error=Error('Supabase afviste anmodningen');
  error.httpStatus=response.status;
  error.code=payload.error_code||payload.code;
  throw error;
 }
 return response.json();
}

function cloudSession(source){
 if(typeof source?.access_token!=='string'||!source.access_token||
    typeof source.refresh_token!=='string'||!source.refresh_token||
    !Number.isFinite(source.expires_in)||source.expires_in<=0)throw Error('Ugyldig session');
 return {access_token:source.access_token,refresh_token:source.refresh_token,expires_at:Date.now()+1000*source.expires_in};
}

form.addEventListener('submit',async event=>{
 event.preventDefault();
 if(busy||!verifiedSession)return;
 if(password.value!==repeat.value){
  status.textContent='De to adgangskoder er forskellige.';
  repeat.focus();
  return;
 }
 const value=password.value;
 if(value.length<12||value.length>128)return;
 busy=true;
 submit.disabled=true;
 status.textContent='Gemmer adgangskode…';
 let saved=false;
 try{
  await auth('/auth/v1/user','PUT',{password:value},verifiedSession.access_token);
  saved=true;
  const session=verifiedSession;
  verifiedSession=null;
  password.value='';
  repeat.value='';
  form.hidden=true;
  status.textContent='Adgangskoden er gemt.';
  try{
   localStorage.setItem(CLOUD_MODE,'cloud');
   localStorage.setItem(CLOUD_SESSION,JSON.stringify(session));
   sessionStorage.removeItem(CLOUD_SESSION);
   location.replace('cloud.html?v=r315');
  }catch{
   status.textContent='Adgangskoden er gemt. Åbn almindeligt login nedenfor.';
  }
 }catch(error){
  if([401,403].includes(error.httpStatus)){
   requestNew('Tiden løb ud, inden koden blev gemt. Bestil et nyt link. (L03)');
  }else if(error.code==='same_password'){
   status.textContent='Du har allerede denne kode. Log ind med den nedenfor, eller vælg en anden kode.';
  }else if(error.code==='weak_password'){
   status.textContent='Vælg en stærkere adgangskode og prøv igen.';
  }else if(error.httpStatus===429){
   status.textContent='For mange forsøg. Vent lidt og prøv igen. (L04)';
  }else{
   status.textContent='Vi kunne ikke bekræfte, om koden blev gemt. Tjek forbindelsen og prøv igen. (L06)';
  }
 }finally{busy=false;submit.disabled=saved||!verifiedSession}
});
