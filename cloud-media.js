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
