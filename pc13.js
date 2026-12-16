window.PC13=(()=>{
const el=(tag,text,cls)=>{let n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n}
const btn=(label,fn)=>{const b=el('button',label,'btn alt');b.type='button';b.onclick=fn;return b}
const fmt=x=>Number(x).toLocaleString('da-DK',{maximumFractionDigits:2})
const date=x=>x.split('-').reverse().join('.')
const labels={m5:'5 m · sek.',m10:'10 m · sek.',m30:'30 m · sek.',fly20:'Flyvende 20 m · sek.',arrow:'Arrowhead · sek.',cmj:'CMJ · cm',ir2:'Yo-Yo IR2 · m'}
async function metrics(box,call,p){
 box.replaceChildren(el('p','Henter målinger…'))
 try{
 const data=await call('pc13_metrics',{p_player:p})
 box.replaceChildren(el('h3','Mine testresultater'))
 for(const [k,l] of Object.entries(labels)){
 const rows=data.tests.filter(r=>Number.isFinite(r.vals[k]))
 if(!rows.length)continue
 const d=el('details'),best=(['ir2','cmj'].includes(k)?Math.max:Math.min)(...rows.map(r=>r.vals[k]))
 d.append(el('summary',l+' · '+fmt(rows[0].vals[k])+'  ›'),el('p','Bedste resultat · '+fmt(best)))
 for(const r of rows)d.append(el('div',date(r.day)+' · '+fmt(r.vals[k])))
 box.append(d)
 }
 if(!data.tests.length)box.append(el('p','Ingen testresultater registreret endnu.'))
 const latest=data.gps.slice(0,5)
 box.append(el('h3','Min belastning'))
 if(!latest.length){box.append(el('p','Ingen GPS-pas med beregnet belastning endnu.'));return}
 box.append(el('strong',fmt(latest.reduce((n,r)=>n+r.score,0)/latest.length)+' · Load-indeks'),el('p','Gennemsnit af de seneste '+latest.length+' gyldige GPS-pas. 100 svarer til holdets gennemsnit i det enkelte pas.'))
 for(const r of data.gps){
 const d=el('details');d.append(el('summary',date(r.day)+' · '+fmt(r.score)),el('p','Distance '+fmt(r.distance)+' m · HSR '+fmt(r.hsr)+' m · Sprint '+fmt(r.sprint)+' m · Topfart '+fmt(r.speed)+' km/t'));box.append(d)
 }
 }catch{box.replaceChildren(el('p','Kunne ikke hente dine målinger. Prøv igen.'))}
}
function mailbox(box,call,team,roster,own){
 const staff=!!roster
 let player=own||null,seq=0,busy=false,req=null
 const menu=el('div',null,'pc13menu'),title=el('h3'),thread=el('div',null,'pc13thread'),input=el('textarea'),notice=el('p')
 input.maxLength=2000;input.rows=3;input.placeholder='Skriv en besked…'
 input.oninput=()=>req=null
 const send=btn('Send',async()=>{
 if(!input.value.trim()||busy)return
 if(staff&&!player&&!confirm('Send denne besked til hele '+team.name+'? Alle svar er private.'))return
 req??=crypto.randomUUID();busy=true;send.disabled=input.disabled=true
 const ok=await read({p_body:input.value.trim(),p_request:req})
 if(ok){input.value='';req=null}
 busy=false;send.disabled=input.disabled=false
 })
 const refresh=btn('Opdatér',()=>{if(!busy)read()})
 box.replaceChildren(menu,title,refresh,thread,input,send,notice)
 async function read(extra={}){
 const run=++seq,params={p_team:team.id,p_staff:staff,p_player:player}
 title.textContent=staff?(player?'Privat · '+roster.find(r=>r.id===player).name:'Hele holdet · '+team.name+' ('+roster.length+')'):'Min træner · svar er private'
 send.textContent=staff&&!player?'Send til hele holdet':'Send privat'
 notice.textContent='Henter…'
 try{
 const data=await call('pc13_messages',{...params,...extra})
 if(seq!==run||!box.isConnected)return
 menu.replaceChildren()
 if(staff)for(const r of [{id:null,name:'Hele holdet'},...roster]){
 const b=btn(r.name+(data.unread[r.id]?' · '+data.unread[r.id]:''),()=>{
 if(busy||player===r.id||input.value&&!confirm('Kassér kladden og skift samtale?'))return
 player=r.id;input.value='';req=null;thread.replaceChildren();read()
 });b.setAttribute('aria-pressed',String(player===r.id));menu.append(b)}
 thread.replaceChildren()
 let last=''
 for(const x of data.items){
 if(!player&&last===x.sent+'|'+x.body)continue
 last=x.sent+'|'+x.body
 const mine=staff!==x.from_player
 const item=el('article',null,mine?'mine':'theirs')
 item.append(el('small',(x.broadcast?'Holdbesked':mine?'Dig':staff?'Spiller':'Træner')+' · '+new Date(x.sent).toLocaleString('da-DK')+(mine&&player&&x.seen?' · Læst':'')),el('div',x.body))
 thread.append(item)}
 if(!thread.children.length)thread.append(el('p','Ingen beskeder endnu.'))
 thread.scrollTop=thread.scrollHeight
 notice.textContent=extra.p_request?(data.sent?'Sendt til '+data.sent+' modtager(e)':'Ingen nye kopier sendt'):''
 if(player&&data.items.some(x=>x.from_player===staff&&!x.seen)&&!document.hidden)call('pc13_messages',{...params,p_seen:data.items.at(-1).id}).catch(()=>{})
 return true
 }catch{if(run===seq)notice.textContent='Kunne ikke bekræfte beskederne. Opdatér og kontrollér forbindelsen.'}
 }
 read()
}
async function absence(box,call,r,action='read',row=null,reason=null){
 box.replaceChildren(el('p',row?'Gemmer…':'Henter holdets pas…'))
 try{
 const res=await call('pc318_roll',{p_team:r.team_id,p_player:r.player_id,p_day:row?.day||new Date().toISOString().slice(0,10),p_sid:row?.sid||null,p_rev:row?.rev??null,p_action:action,p_data:{reason}})
 box.replaceChildren(el('h3','Mine holdtræninger'),btn('Opdatér',()=>absence(box,call,r)))
 const rows=res.rows.filter(x=>x.day>=res.today||x.items)
 if(!rows.length)box.append(el('p','Træneren har endnu ikke åbnet nogen pas for afbud.'))
 for(const x of rows){
 const a=el('article'),v=x.items,menu=el('div',null,'pc13menu')
 const show=s=>({Undskyldt:'Anden grund',Fraværende:'Udeblevet'})[s]||s
 a.append(el('strong',date(x.day)+' · '+x.title+' · '+x.mins+' min'))
 if(v?.status==='pending'){
 a.append(el('p','Afventer trænerens bekræftelse · '+show(v.reason)))
 if(x.day>=res.today)menu.append(btn('Træk afbud tilbage',()=>absence(box,call,r,'withdraw',x)))
 }else if(v)a.append(el('p',(v.confirmed?'Afbud bekræftet · ':'')+(v.status==='Undskyldt'?'Meldt afbud':show(v.status))+(v.mins?' · '+v.mins+' min':'')))
 else if(x.day>=res.today)menu.append(btn('Meld afbud',()=>{
 menu.replaceChildren(el('small','Vælg grund. Træneren kan se dit valg.'))
 for(const s of ['Syg','Skadet','Undskyldt'])menu.append(btn(show(s),()=>menu.replaceChildren(btn('Send afbud · '+show(s),()=>absence(box,call,r,'request',x,s)),btn('Annullér',()=>absence(box,call,r)))))
 }))
 a.append(menu);box.append(a)
 }
 }catch{box.replaceChildren(el('p','Kunne ikke bekræfte ændringen. Hent passet igen for at se din status.'),btn('Hent igen',()=>absence(box,call,r)))}
}
function player(root,identities,call){
 root.replaceChildren()
 for(const r of identities){
 const nav=el('div',null,'pc13menu'),box=el('div')
 function open(fn){if(box.querySelector('textarea')?.value&&!confirm('Kassér kladden?'))return;const child=el('div');box.replaceChildren(child);fn(child)}
 const chat=btn('Beskeder',()=>{chat.textContent='Beskeder';open(child=>mailbox(child,call,{id:r.team_id},null,r.player_id))})
 nav.append(btn('Min udvikling',()=>open(child=>metrics(child,call,r.player_id))),chat,btn("Fremmøde og afbud",()=>open(child=>absence(child,call,r))),btn('Luk',()=>open(()=>{})))
 if(identities.length>1)root.append(el('h3',r.team_name))
 root.append(nav,box)
 call('pc13_messages',{p_team:r.team_id,p_player:r.player_id}).then(d=>{if(d.unread[r.player_id]&&!box.children.length)chat.textContent='Beskeder · '+d.unread[r.player_id]}).catch(()=>{})
 }
}
async function coach(){
 const box=document.getElementById('pc13staff');if(!box)return
 try{
 const {team,players}=await ElasticoCloudRoster.matchRoster(state.team,AbortSignal.timeout(15000))
 if(!players.length)throw Error()
 mailbox(box,ElasticoCloudRoster.pc13,{id:players[0].teamId,name:team},players)
 }catch{box.textContent='Vælg et cloudhold med aktive spillere.'}
}
return {player,coach}
})()
