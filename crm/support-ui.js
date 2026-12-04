// Shared support UI for the web wallet and CRM. Session-only state; no message caching.
(()=>{
 const desktop=!!window.wal?.wallet,crm=!!document.querySelector('#workspace'),host=document.querySelector(desktop?'#gate':crm?'#workspace':'.app');
 if(!host)return;
 let authExpired=false;
 const hostSignedIn=()=>desktop?host.classList.contains('hidden'):!host.hidden;
 const signedIn=()=>!authExpired&&!(desktop&&window.WalUpdateRequired)&&hostSignedIn();
 const tr=s=>crm?(window.CrmLocale?.t(s)||s):(window.ExodusLocale?.t(s)||s);
 const icon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M20 11.5a8 8 0 0 1-8 8H5l-4 3V12a10 10 0 1 1 19-.5Z" transform="translate(2 -1) scale(.9)"/><path d="M8 9h8M8 13h5"/></svg>';
 const entry=document.createElement('button');entry.type='button';entry.className=desktop?'top-ico support-entry support-desktop-entry':crm?'support-entry nav-link':'support-entry side-link';entry.dataset.supportOpen='';entry.innerHTML=icon+(desktop?'':'<span>Support</span>')+'<b class="support-badge" hidden></b>';entry.setAttribute('aria-label','Support');entry.title='Support';
 if(desktop){document.querySelector('.top-right').prepend(entry);const settings=document.createElement('button');settings.type='button';settings.dataset.supportOpen='';settings.className='support-settings-entry';settings.textContent='Support';document.querySelector('.settings-menu').append(settings);entry.hidden=!signedIn();}
 else if(crm)document.querySelector('#crm-sidebar [data-view="requests"]').after(entry);else document.querySelector('.sidebar').append(entry);
 if(!crm&&!desktop){const b=document.createElement('button');b.type='button';b.className='icon-button support-entry support-mobile-entry';b.dataset.supportOpen='';b.setAttribute('aria-label','Support');b.innerHTML=icon+'<b class="support-badge" hidden></b>';document.querySelector('.app main header').append(b);}
 const dialog=document.createElement('dialog');dialog.className='support-dialog '+(crm?'support-crm':'support-wallet');dialog.setAttribute('aria-labelledby','support-heading');
 dialog.innerHTML=`<div class="support-shell"><header class="support-top"><div><span class="support-eyebrow">${crm?'WORKSPACE':'HERE TO HELP'}</span><h2 id="support-heading">Support</h2></div><button type="button" class="support-close" aria-label="Close support">×</button></header><div class="support-content"><aside class="support-inbox" ${crm?'':'hidden'}><label class="support-search-label">Find a conversation<input type="search" class="support-search" placeholder="Search name or Wallet ID" maxlength="100"></label><p class="support-inbox-note">Conversations assigned to you</p><div class="support-threads"></div></aside><section class="support-conversation"><header class="support-person"><button type="button" class="support-back" aria-label="Back to conversations">‹</button><div><strong class="support-person-name" data-no-translate></strong><small class="support-person-detail"></small></div></header><div class="support-history"><button type="button" class="support-older" hidden>Load earlier messages</button><div class="support-empty"></div><div class="support-messages" role="log" aria-label="Messages" aria-live="polite" aria-relevant="additions"></div></div><button type="button" class="support-new" hidden>New messages ↓</button><div class="support-status" role="status"></div><button type="button" class="support-retry" hidden>Try again</button><div class="support-status support-idle" role="status" id="support-idle-hint" hidden>Message checks paused while you are away.</div><button type="button" class="support-retry support-resume" aria-describedby="support-idle-hint" hidden>Resume chat</button><form class="support-compose" hidden><label class="support-sr" for="support-message">Message</label><textarea id="support-message" rows="2" maxlength="4000" placeholder="Write a message…"></textarea><div class="support-compose-bottom"><small><span class="support-char">0</span> / 4000</small><button type="submit" class="support-send">Send message <span aria-hidden="true">↑</span></button></div></form></section></div></div>`;
 document.body.append(dialog);
 if(crm){const settings=document.createElement('details');settings.className='support-email-settings';settings.innerHTML='<summary>Support email</summary><form class="support-email-form"><label for="support-contact-email">Email address</label><input id="support-contact-email" type="email" maxlength="254" autocomplete="off" placeholder="support@example.com"><p>Shown only to users assigned to you. Leave empty to hide.</p><button type="submit">Save email</button><span class="support-email-feedback" role="status"></span></form>';dialog.querySelector('.support-inbox-note').after(settings);}
 else {const contact=document.createElement('a');contact.className='support-email';contact.hidden=true;contact.dataset.noTranslate='';contact.setAttribute('aria-label','Support email');dialog.querySelector('.support-person-detail').after(contact);if(desktop)contact.onclick=e=>{e.preventDefault();window.wal.openUrl(contact.href);};}
 const $=s=>dialog.querySelector(s),state={identity:null,overview:null,selected:null,rows:[],more:false,peer:0,version:0,fetching:false,sending:false,drafts:new Map(),request:null,listKey:'',messageKey:'',read:0,autoScroll:true};
 let pollBusy=false,returnFocus,emailDirty=false,emailSaving=false,sessionGeneration=0,emailRevision=0;
 // Local timers and incoming replies never extend the user's activity window.
 let overviewAt=-Infinity,messageAt=-Infinity,overviewFlight=null,desktopVisible=true,activityAt=-Infinity;
 let overviewFailures=0,messageFailures=0,overviewRetryAt=0,messageRetryAt=0;
 const OVERVIEW_MS=300000,INBOX_MS=60000,ACTIVE_MS=60000,IDLE_MS=300000,MESSAGES_MS=10000,IDLE_MESSAGES_MS=30000;
 const canPoll=()=>signedIn()&&document.visibilityState==='visible'&&desktopVisible&&navigator.onLine!==false;
 const threadOpen=()=>dialog.open&&state.selected&&(!crm||dialog.classList.contains('support-show-thread'));
 const idleFor=()=>Date.now()-activityAt;
 const messageInterval=()=>idleFor()>=IDLE_MS?Infinity:idleFor()>=ACTIVE_MS?IDLE_MESSAGES_MS:MESSAGES_MS;
 const retryDelay=failures=>Math.min(300000,30000*2**Math.min(failures-1,4));
 function resetMessageSchedule(){messageAt=-Infinity;messageFailures=0;messageRetryAt=0;}
 function updateIdleUI(){const paused=dialog.open&&idleFor()>=IDLE_MS;$('.support-idle').hidden=!paused;$('.support-resume').hidden=!paused;}
 function activity(refresh=true){
  if(!dialog.open||!canPoll())return;
  const wasIdle=idleFor()>=ACTIVE_MS;activityAt=Date.now();updateIdleUI();
  // Only the transition back from idle requests an immediate read. Further input shares it.
  if(refresh&&wasIdle){if(!state.fetching)messageAt=-Infinity;return tick();}
 }
 function contactEmail(email){if(crm)return;const link=$('.support-email'),value=typeof email==='string'&&email.includes('@')&&!/[\r\n]/.test(email)?email:'';link.hidden=!value;link.textContent=value;if(value)link.href='mailto:'+encodeURIComponent(value).replace('%40','@');else link.removeAttribute('href');}
 if(crm){$('#support-contact-email').oninput=()=>{emailDirty=true;emailRevision++;$('.support-email-feedback').textContent='';};$('.support-email-form').onsubmit=async e=>{e.preventDefault();if(emailSaving)return;const generation=sessionGeneration,input=$('#support-contact-email'),button=$('.support-email-form button');emailSaving=true;input.disabled=button.disabled=true;$('.support-email-feedback').textContent=tr('Saving…');try{const d=await api('support/settings',{email:input.value});if(generation!==sessionGeneration)return;input.value=d.supportEmail;emailDirty=false;emailRevision++;$('.support-email-feedback').textContent=tr('Support email saved.');}catch(e){if(generation===sessionGeneration)$('.support-email-feedback').textContent=e.message;}finally{if(generation===sessionGeneration){emailSaving=false;input.disabled=button.disabled=false;}}};}
 async function api(route,body){if(!desktop&&!crm&&window.WalAccount?.api)return window.WalAccount.api(route,body);if(desktop){try{const w=window.wal.wallet;if(route==='support')return await w.supportOverview();if(route.startsWith('support/messages?'))return await w.supportMessages(new URLSearchParams(route.split('?')[1]).get('before'));if(route==='support/send')return await w.supportSend({body:body.body,requestId:body.requestId});if(route==='support/read')return await w.supportRead(body.seq);throw Error('Unsupported support request');}catch(e){if(e.status===401&&!window.wal.onSessionExpired){authExpired=true;reset();document.dispatchEvent(new CustomEvent('wal:support-session-expired'));}throw e;}}const r=await fetch('/api/'+route,{method:body===undefined?'GET':'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(20000)});const d=await r.json();if(r.status===401){authExpired=true;reset();throw Error('Please sign in');}if(!r.ok)throw Object.assign(Error(d.error||'Could not load support'),{status:r.status});return d;}
 function status(text,error=false){$('.support-status').textContent=text;$('.support-status').classList.toggle('is-error',error);}
 function reset(){state.version++;sessionGeneration++;overviewAt=activityAt=-Infinity;resetMessageSchedule();overviewFailures=0;overviewRetryAt=0;overviewFlight=null;pollBusy=false;updateIdleUI();emailDirty=emailSaving=false;if(crm){$('.support-email-form').reset();$('#support-contact-email').disabled=false;$('.support-email-form button').disabled=false;$('.support-email-feedback').textContent='';}else contactEmail(null);state.identity=null;state.overview=null;state.selected=null;state.rows=[];state.drafts.clear();state.request=null;state.listKey='';state.messageKey='';state.fetching=false;state.sending=false;state.read=0;$('.support-messages').replaceChildren();$('.support-threads').replaceChildren();$('.support-compose').reset();if(dialog.open)dialog.close();document.querySelectorAll('.support-badge').forEach(e=>e.hidden=true);}
 document.addEventListener('wal:session-expired',()=>{authExpired=true;reset();});
 if(desktop)window.addEventListener('wal:update-required',reset);
 function badges(n){document.querySelectorAll('.support-badge').forEach(e=>{e.hidden=!n;e.textContent=n>99?'99+':String(n);});document.querySelectorAll('[data-support-open]').forEach(e=>e.setAttribute('aria-label',tr('Support')+(n?' · '+n+' '+tr('unread messages'):'')));}
 function empty(text){$('.support-empty').textContent=tr(text);}
 function showList(){dialog.classList.remove('support-show-thread');}
 function close(){if(dialog.open)dialog.close();returnFocus?.focus();}
 function fitPhone(){if(!window.visualViewport||!matchMedia('(max-width:650px)').matches){dialog.style.removeProperty('height');dialog.style.removeProperty('top');return;}dialog.style.height=window.visualViewport.height+'px';dialog.style.top=window.visualViewport.offsetTop+'px';}
 window.visualViewport?.addEventListener('resize',fitPhone);window.visualViewport?.addEventListener('scroll',fitPhone);
 dialog.addEventListener('close',()=>{document.body.classList.remove('support-modal-open');updateIdleUI();});
 $('.support-close').onclick=close;dialog.addEventListener('cancel',()=>{returnFocus?.focus();});
 $('.support-back').onclick=showList;
 $('.support-search').oninput=()=>renderList(true);
 $('.support-new').onclick=()=>{bottom();$('.support-new').hidden=true;};
 const history=$('.support-history');function bottom(){history.scrollTop=history.scrollHeight;}
 function renderList(force=false){
  if(!crm)return;const threads=state.overview?.threads||[],query=$('.support-search').value.toLowerCase(),key=JSON.stringify([threads,query,state.selected]);if(!force&&key===state.listKey)return;state.listKey=key;
  const list=$('.support-threads');list.replaceChildren();
  for(const t of threads.filter(t=>(t.name+' '+t.walletId).toLowerCase().includes(query))){
   const b=document.createElement('button');b.type='button';b.className='support-thread'+(state.selected===t.userId?' selected':'');b.setAttribute('aria-pressed',String(state.selected===t.userId));
   const avatar=document.createElement('span');avatar.className='support-avatar';avatar.textContent=(t.name||'U').slice(0,1).toUpperCase();avatar.dataset.noTranslate='';
   const info=document.createElement('span');info.className='support-thread-info';const name=document.createElement('strong');name.textContent=t.name||t.walletId;name.dataset.noTranslate='';const wid=document.createElement('small');wid.textContent=t.walletId;wid.dataset.noTranslate='';const preview=document.createElement('span');preview.className='support-preview';preview.textContent=t.assigned?(t.preview||tr('No messages yet')):tr('Needs a support admin');preview.dataset.noTranslate='';info.append(name,wid,preview);b.append(avatar,info);
   if(t.unread){const count=document.createElement('b');count.className='support-badge';count.textContent=t.unread;b.append(count);}
   b.onclick=()=>select(t.userId);list.append(b);
  }
  if(!list.children.length){const p=document.createElement('p');p.className='support-list-empty';p.textContent=tr(query?'No conversations found':'Your assigned users will appear here.');list.append(p);}
 }
 async function overview(){
  if(overviewFlight)return overviewFlight;
  const gen=sessionGeneration,emailVersion=emailRevision;overviewAt=Date.now();
  const task=(async()=>{const d=await api('support');if(gen!==sessionGeneration||!signedIn())return;state.overview=d;badges(d.unread||0);renderList();if(crm){if(emailVersion===emailRevision&&!emailDirty&&!emailSaving&&document.activeElement!==$('#support-contact-email'))$('#support-contact-email').value=d.supportEmail||'';}else contactEmail(d.available?d.agent?.email:null);
   if(dialog.open&&!crm&&(!d.available||state.selected!==d.userId)){if(d.available)await select(d.userId,false);else unavailable();}
   if(crm&&dialog.open&&state.selected&&!d.threads.some(t=>t.userId===state.selected)){state.version++;state.selected=null;resetMessageSchedule();state.rows=[];$('.support-messages').replaceChildren();$('.support-compose').hidden=true;$('.support-person-name').textContent='';empty('This conversation is no longer assigned to you.');}
  })();overviewFlight=task;
  try{await task;if(gen===sessionGeneration){overviewFailures=0;overviewRetryAt=0;}}
  catch(e){if(gen===sessionGeneration)overviewRetryAt=Date.now()+retryDelay(++overviewFailures);throw e;}
  finally{if(overviewFlight===task)overviewFlight=null;}
 }

 function unavailable(){contactEmail(null);state.selected=null;state.rows=[];$('.support-messages').replaceChildren();$('.support-compose').hidden=true;$('.support-person-name').textContent=tr('Your support');$('.support-person-detail').textContent='';empty('Support will be available once an agent is assigned.');status('');$('.support-older').hidden=true;}
 async function select(uid,userActivity=true){
  resetMessageSchedule();if(userActivity)activity(false);
  if(state.selected)state.drafts.set(state.selected,$('#support-message').value);
  state.version++;state.selected=uid;state.rows=[];state.read=0;state.more=false;state.messageKey='';state.fetching=false;state.sending=false;$('#support-message').disabled=false;state.request=null;$('.support-messages').replaceChildren();$('.support-older').hidden=true;$('.support-retry').hidden=true;$('.support-new').hidden=true;$('.support-compose').hidden=true;dialog.classList.add('support-show-thread');status('');empty('Loading messages…');
  $('#support-message').value=state.drafts.get(uid)||'';updateCount();renderList();
  const t=state.overview?.threads?.find(t=>t.userId===uid);$('.support-person-name').textContent=crm?(t?.name||t?.walletId||''):tr('Support Assistant');$('.support-person-detail').textContent=crm?(t?.walletId||''):tr('Your support specialist');
  if(crm&&t&&!t.assigned){empty('This user needs a support admin.');const b=document.createElement('button');b.type='button';b.className='support-assign';b.textContent=tr('Assign to me');$('.support-empty').append(document.createElement('br'),b);b.onclick=async()=>{b.disabled=true;const gen=state.version;try{await api('support/assign',{userId:uid});if(gen!==state.version)return;await overview();await select(uid);}catch(e){if(gen===state.version){status(e.message,true);b.disabled=false;}}};return;}
  if(canPoll()&&(userActivity||messageInterval()!==Infinity))await load(false,true);
 }
 function renderMessages(forceBottom=false){
  const key=JSON.stringify([state.rows,state.peer]);if(key===state.messageKey)return;state.messageKey=key;
  const nearBottom=history.scrollHeight-history.scrollTop-history.clientHeight<90;
  const list=$('.support-messages');list.replaceChildren();
  const outgoing=state.rows.filter(m=>crm?!m.fromUser:m.fromUser).at(-1);
  let day='';for(const m of state.rows){const date=new Date(m.createdAt),next=date.toLocaleDateString(document.documentElement.lang||'en');if(next!==day){const divider=document.createElement('div');divider.className='support-date';divider.textContent=next;list.append(divider);day=next;}
   const mine=crm?!m.fromUser:m.fromUser,row=document.createElement('article');row.className='support-message'+(mine?' mine':'');row.dataset.noTranslate='';
   const body=document.createElement('p');body.textContent=m.body;const meta=document.createElement('small');meta.textContent=date.toLocaleTimeString(document.documentElement.lang||'en',{hour:'2-digit',minute:'2-digit'})+(mine&&outgoing?.seq===m.seq?' · '+tr(m.seq<=state.peer?'Seen':'Sent'):'');row.append(body,meta);list.append(row);
  }
  empty(state.rows.length?'':'No messages yet. Start the conversation.');
  if(forceBottom||nearBottom)bottom();else $('.support-new').hidden=false;
 }
 async function load(older=false,first=false){
  if(state.fetching||!state.selected||!dialog.open)return;
  if(!older&&!first&&(!canPoll()||messageInterval()===Infinity||Date.now()<messageRetryAt||Date.now()-messageAt<messageInterval()))return;
  const gen=state.version,uid=state.selected,initial=first||!state.messageKey;state.fetching=true;if(!older)messageAt=Date.now();$('.support-older').disabled=true;
  try{const d=await api('support/messages?userId='+encodeURIComponent(uid)+(older?'&before='+state.rows[0]?.seq:''));if(gen!==state.version||!dialog.open)return;
   const oldHeight=history.scrollHeight,oldTop=history.scrollTop;state.rows=[...new Map([...state.rows,...d.messages].map(m=>[m.seq,m])).values()].sort((a,b)=>a.seq-b.seq);state.peer=d.peerRead;if(initial||older)state.more=d.hasMore;
   $('.support-older').hidden=!state.more;$('.support-compose').hidden=false;$('.support-retry').hidden=true;contactEmail(d.agent?.email);status('');renderMessages(initial);if(older)history.scrollTop=oldTop+history.scrollHeight-oldHeight;
   const last=d.messages.at(-1)?.seq;
   if(last>state.read&&canPoll()&&(!crm||dialog.classList.contains('support-show-thread'))){await api('support/read',{userId:uid,seq:last});if(gen!==state.version)return;state.read=last;if(overviewFlight)overviewAt=-Infinity;else if(Date.now()>=overviewRetryAt)await overview();}
   if(gen===state.version){messageFailures=0;messageRetryAt=0;}
  }catch(e){if(gen===state.version){messageRetryAt=Date.now()+retryDelay(++messageFailures);if(e.status===404||e.status===403){state.selected=null;overviewAt=-Infinity;$('.support-compose').hidden=true;state.rows=[];$('.support-messages').replaceChildren();empty('This conversation is unavailable.');}status(e.message,true);$('.support-retry').hidden=false;}}
  finally{if(gen===state.version){state.fetching=false;$('.support-older').disabled=false;}}
 }
 $('.support-older').onclick=()=>{activity(false);return load(true);};$('.support-retry').onclick=()=>{activity(false);return state.selected?load(false,true):overview();};
 $('.support-resume').onclick=()=>activity();
 // Observe scroll intent, not scroll events: rendering a reply also scrolls the history.
 const chatInput=e=>{if(e.target.closest('.support-close,.support-thread,.support-retry,.support-older,.support-send'))return;activity();};
 for(const event of ['click','input','keydown','wheel','touchstart','touchmove'])dialog.addEventListener(event,chatInput,{passive:true});
 dialog.addEventListener('pointerdown',chatInput,{passive:true});
 dialog.addEventListener('pointermove',e=>{if(e.buttons)activity();},{passive:true});
 function updateCount(){$('.support-char').textContent=$('#support-message').value.length;$('.support-send').disabled=state.sending||!$('#support-message').value.trim();}
 $('#support-message').oninput=()=>{state.request=null;updateCount();};
 $('#support-message').onkeydown=e=>{if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();$('.support-compose').requestSubmit();}};
 $('.support-compose').onsubmit=async e=>{
  e.preventDefault();const text=$('#support-message').value.trim();if(state.sending||!state.selected||!text||text.length>4000)return;activity(false);
  const gen=state.version,uid=state.selected,request=state.request?.body===text?state.request:{requestId:crypto.randomUUID(),body:text,userId:uid};state.request=request;state.sending=true;$('#support-message').disabled=true;updateCount();status(tr('Sending…'));
  try{const m=await api('support/send',request);if(gen!==state.version)return;state.rows=[...new Map([...state.rows,m].map(m=>[m.seq,m])).values()].sort((a,b)=>a.seq-b.seq);state.drafts.delete(uid);$('#support-message').value='';state.request=null;renderMessages(true);status('');await overview();}
  catch(e){if(gen===state.version)status(tr('Message not sent. Your text is saved here. ')+e.message,true);}
  finally{if(gen===state.version){state.sending=false;$('#support-message').disabled=false;updateCount();}}
 };
 async function open(){
  if(!signedIn())return;returnFocus=document.activeElement;
  if(!dialog.open)dialog.showModal();activity(false);document.body.classList.add('support-modal-open');fitPhone();if(crm)window.CrmUX?.closeNavigation();empty('Loading support…');status('');
  const before=state.selected,gen=sessionGeneration;
  try{await overview();if(gen!==sessionGeneration||!dialog.open||!canPoll())return;
   if(crm){if(state.selected)await load(false,true);else{empty('Choose a conversation to start.');$('.support-person-name').textContent=tr('Your inbox');}}
   else if(state.overview?.available){if(state.selected!==state.overview.userId)await select(state.overview.userId);else if(before===state.selected)await load(false,true);}else unavailable();
  }catch(e){if(gen===sessionGeneration){status(e.message,true);$('.support-retry').hidden=false;}}
 }
 document.addEventListener('click',e=>{if(e.target.closest('[data-support-open],#support-open'))open();});
 async function tick(){
  updateIdleUI();if(pollBusy||!canPoll())return;
  pollBusy=true;const gen=sessionGeneration;
  try{
   const interval=dialog.open&&crm&&!threadOpen()&&idleFor()<IDLE_MS?INBOX_MS:OVERVIEW_MS;
   if(Date.now()>=overviewRetryAt&&Date.now()-overviewAt>=interval){try{await overview();}catch(e){if(gen===sessionGeneration&&dialog.open)status(tr('Connection interrupted. Retrying…'),true);}}
   if(gen!==sessionGeneration||!canPoll())return;
   if(threadOpen())await load();
  }catch(e){if(gen===sessionGeneration&&dialog.open)status(tr('Connection interrupted. Retrying…'),true);}
  finally{if(gen===sessionGeneration)pollBusy=false;}
 }
 setInterval(tick,1000);
 let pageVisible=document.visibilityState==='visible',windowFocused=document.hasFocus();
 document.addEventListener('visibilitychange',()=>{const visible=document.visibilityState==='visible',returned=visible&&!pageVisible;pageVisible=visible;if(returned){activity();void tick();}});
 window.addEventListener('blur',()=>{windowFocused=false;});
 window.addEventListener('focus',()=>{const returned=!windowFocused;windowFocused=true;if(returned){activity();void tick();}});
 window.addEventListener('online',()=>{void tick();});
 if(desktop)window.wal.onVisible(visible=>{const returned=visible&&!desktopVisible;desktopVisible=visible;if(returned){activity();void tick();}});
 let wasSignedIn=hostSignedIn();
 new MutationObserver(()=>{const current=hostSignedIn();if(desktop)entry.hidden=!current;if(!current)reset();else{if(!wasSignedIn)authExpired=false;tick();}wasSignedIn=current;}).observe(host,{attributes:true,attributeFilter:[desktop?'class':'hidden']});

 window.WalSupport={open,reset};tick();
})();
