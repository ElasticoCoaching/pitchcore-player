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
if(!tokenHash){
 document.getElementById('link-help').hidden=false;
 status.textContent='Åbn det personlige invitationslink fra din mail. Hvis du allerede har valgt en kode, kan du logge ind nedenfor.';
}else{
 form.hidden=false;
 if(authFlow==='recovery')document.querySelector('h1').textContent='Vælg ny adgangskode';
}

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
 if(busy||(!tokenHash&&!verifiedSession))return;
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
  if(!verifiedSession){
   verifiedSession=cloudSession(await auth('/auth/v1/verify','POST',{token_hash:tokenHash,type:authFlow}));
   tokenHash=null;
  }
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
   location.replace('cloud.html');
  }catch{
   status.textContent='Adgangskoden er gemt. Åbn almindeligt login nedenfor.';
  }
 }catch(error){
  if(!verifiedSession||[401,403].includes(error.httpStatus))document.getElementById('link-help').hidden=false;
  if(!verifiedSession&&[400,401,403,422].includes(error.httpStatus)){
   tokenHash=null;
   password.value='';
   repeat.value='';
   form.hidden=true;
   status.textContent=error.code==='otp_expired'?'Linket er udløbet, ugyldigt eller allerede brugt. Åbn det nyeste link fra din mail. Virker det ikke, så bestil et nyt nedenfor. (L01)':'Linket kunne ikke bekræftes. Åbn den nyeste mail, og kontakt træneren, hvis fejlen fortsætter. (L02)';
  }else if(verifiedSession&&[401,403].includes(error.httpStatus)){
   verifiedSession=null;
   form.hidden=true;
   password.value='';
   repeat.value='';
   status.textContent='Linket blev godkendt, men adgangskoden kunne ikke gemmes. Bestil et nyt link nedenfor. (L03)';
  }else if(verifiedSession&&error.code==='weak_password'){
   status.textContent='Vælg en stærkere adgangskode, og prøv igen.';
  }else{
   status.textContent='Kunne ikke bekræfte ændringen. Prøv igen, eller prøv almindeligt login.';
  }
 }finally{
  busy=false;
  submit.disabled=saved||(!tokenHash&&!verifiedSession);
 }
});
