'use strict';
(()=>{
 const by=id=>document.getElementById(id);
 const btn=by('send-link'), out=by('link-result'), email=by('email');
 let waiting=false,until=0;
 const key='pc14-link-next';
 try{until=Math.min(Number(localStorage.getItem(key))||0,Date.now()+60000)}catch{}
 function tick(){
  const s=Math.ceil((until-Date.now())/1000);
  btn.disabled=waiting||s>0;
  btn.textContent=waiting?'Sender…':s>0?'Vent '+s+' sek.':'Send nyt loginlink';
  if(s>0)setTimeout(tick,1000);
 }
 tick();
 by('link-help').onsubmit=async event=>{
  event.preventDefault();
  if(waiting||Date.now()<until||!email.reportValidity())return;
  if(!navigator.onLine){out.textContent='Du er offline. Tjek forbindelsen og prøv igen.';return}
  waiting=true;tick();out.textContent='';
  try{
   const r=await fetch(ROOT+'/auth/v1/recover',{method:'POST',headers:{apikey:API,'Content-Type':'application/json'},body:JSON.stringify({email:email.value.trim()}),cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(15000)});
   if(r.ok||r.status===429){
    until=Date.now()+Math.max(60,Number(r.headers.get('Retry-After'))||0)*1000;
    try{localStorage.setItem(key,String(until))}catch{}
    out.textContent=r.ok?'Tjek din indbakke og spam. Hvis adressen har en konto, får du et link. Åbn kun den nyeste mail med det samme, også hvis den hedder Nulstil adgangskode. Mangler mailen stadig, så tjek adressen med træneren.':'Der er sendt for mange forespørgsler. Tjek den nyeste mail eller prøv senere. (L04)';
   }else out.textContent='Kunne ikke bestille link. Kontakt træneren. (L05)';
  }catch{out.textContent='Ingen bekræftelse. Tjek din mail og internetforbindelse, før du prøver igen. (L06)'}
  finally{waiting=false;tick()}
 };
 email.addEventListener('input',()=>out.textContent='');
})();
