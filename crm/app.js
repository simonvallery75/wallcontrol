function contactCopy(value,label){return value?'<button type="button" class="wallet-id-copy contact-copy" data-copy-contact="'+esc(value)+'" data-copy-label="'+label+'" title="Copy '+label.toLowerCase()+'" aria-label="Copy '+label.toLowerCase()+'"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4V4h11v1"/></svg></button>':'';}
const userDisplayName=u=>(u.role==='player'&&!u.first_name&&!u.last_name&&/^Wallet [A-Z0-9]{6}$/i.test(u.name||''))?'Unnamed user':u.name;
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const assetAmount=v=>Number(v).toLocaleString(CrmLocale.locale,{maximumFractionDigits:8});
const dollars=v=>v===null||v===undefined?'—':Number(v).toLocaleString(CrmLocale.locale,{style:'currency',currency:'USD',maximumFractionDigits:2});
const date=v=>new Date(v).toLocaleString(CrmLocale.locale);
let mode='login',data,view='overview',adjustment,activeGroup=null,crmSessionGeneration=0,addressSelection={groupId:'',userId:'',asset:'eth'};
async function api(route,body){const session=crmSessionGeneration,r=await fetch('/api/'+route,{method:body?'POST':'GET',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});const value=await r.json();if(!r.ok){if(session===crmSessionGeneration&&(r.status===401||(r.status===403&&route.startsWith('dashboard'))))clearDashboard();throw Object.assign(Error(value.error),{status:r.status});}if(body&&['groups','admins','users/details','users/status','users/password','points','addresses','claims/assign','groups/remove','sender-defaults','send-requests/review','exchange-requests/review'].includes(route))invalidateDashboard();if(route==='groups/remove')dashboardCache.clear();return value;}
function authMode(next){mode=next;$('#name-label').hidden=mode!=='setup';$('#auth-title').textContent=mode==='setup'?'Create your owner account.':'Welcome back.';$('#auth-submit').textContent=mode==='setup'?'Create owner account':'Sign in';$('#auth-sub').textContent=mode==='setup'?'Set up the super admin who manages groups and admins.':'Sign in with your email and password.';}
$('#auth-form').onsubmit=async e=>{e.preventDefault();$('#auth-error').textContent='';$('#auth-submit').disabled=true;try{await api(mode,{name:$('#name').value,email:$('#email').value,password:$('#password').value});$('#password').value='';await start();}catch(e){$('#auth-error').textContent=e.message;}finally{$('#auth-submit').disabled=false;}};
const freshUserUi=()=>({query:'',filter:'all',selected:null,detail:false});
let renderedKey='',userUi=freshUserUi(),groupTab='Users';
// Session-only cache: nothing is persisted across sign-out or accounts.
const dashboardCache=new Map(),dashboardFlights=new Map(),appPresenceCache=new Map();
let dashboardGeneration=0,navigationSerial=0;
const dashboardTTL=600000;
const coreFields={groups:['groups','users'],admins:['groups','users'],claims:['groups','users'],players:['groups','users','wallets','senderDefaults'],addresses:['groups','users','addressSettings']};
const pageKey=(page=view,group=activeGroup)=>page+'|'+(group||'');
function invalidateDashboard(){dashboardGeneration++;for(const entry of dashboardCache.values())entry.time=0;}
function clearDashboard(){window.CrmUX?.closeNavigation();crmSessionGeneration++;dashboardGeneration++;navigationSerial++;dashboardCache.clear();dashboardFlights.clear();appPresenceCache.clear();data=null;closeUserPassword();document.querySelectorAll('dialog[open]').forEach(d=>d.close());$('#view').replaceChildren();$('#workspace').hidden=true;$('#auth').hidden=false;}
function cachedPage(page,group){
 const exact=dashboardCache.get(pageKey(page,group));if(exact)return exact;
 const needed=coreFields[page];if(!needed)return null;
 for(const [key,entry]of [...dashboardCache].reverse())if(key.split('|')[1]===(group||'')&&needed.every(f=>entry.payload.loadedFields?.includes(f)))return entry;
 return null;
}
function captureDirectory(){if(!$('#user-search'))return;userUi={query:$('#user-search').value||'',filter:document.querySelector('[data-user-filter].is-on')?.dataset.userFilter||'all',selected:userUi.selected,detail:!!document.querySelector('.user-split.show-profile')};}
function editingPage(){return !!document.querySelector('dialog[open]')||document.activeElement?.matches('input,select,textarea');}
function showDashboard(payload){
 reconcileAppPresence(payload);data=payload;$('#scope-label').toggleAttribute('data-no-translate',!activeGroup&&data.user.role!=='superadmin'&&!!data.groups[0]?.name);$('#auth').hidden=true;$('#workspace').hidden=false;$('#current-name').textContent=data.user.name;$('#current-role').textContent=data.user.role==='superadmin'?'Super admin':'Group admin';$('#groups-nav').hidden=data.user.role!=='superadmin';$('#admins-nav').hidden=data.user.role!=='superadmin';$('#scope-label').textContent=activeGroup?'GROUP WORKSPACE':data.user.role==='superadmin'?'ALL GROUPS':data.groups[0]?.name||'YOUR GROUP';render();
 if(data.pendingRequests)applyPendingNotifications(data.pendingRequests);else pollSendNotifications();
}
async function start(options={}){
 const navigation=options.navigation===true,page=view,group=activeGroup,key=pageKey(page,group),serial=++navigationSerial;
 if(key===renderedKey)captureDirectory();else{userUi=freshUserUi();groupTab='Users';}renderedKey=key;
 const cached=cachedPage(page,group);
 if(navigation&&cached)showDashboard(cached.payload);
 if(navigation&&cached&&Date.now()-cached.time<dashboardTTL)return;
 if(!cached&&navigation&&data){$('#page-title').textContent=({players:'Users',groups:'Groups',admins:'Admins',claims:'Claim users',addresses:'Address settings',requests:'Send & Exchange requests',activity:'Activity log',group:'Group',overview:'Overview'})[page];document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===page));$('#workspace').dataset.page=page;$('#view').innerHTML='<div class="crm-loading" role="status">Loading…</div>';}
 const generation=dashboardGeneration,flightKey=key+'|'+generation;
 let task=dashboardFlights.get(flightKey);
 if(!task){task=api('dashboard?view='+encodeURIComponent(page)+(group?'&groupId='+encodeURIComponent(group):''));dashboardFlights.set(flightKey,task);task.finally(()=>dashboardFlights.delete(flightKey)).catch(()=>{});}
 const refresh=async()=>{try{const payload=await task;if(generation!==dashboardGeneration)return;dashboardCache.set(key,{payload,time:Date.now()});if(serial!==navigationSerial||pageKey()!==key)return;
   if(navigation&&cached&&editingPage())return;
   if(key===renderedKey)captureDirectory();showDashboard(payload);
 }catch(e){if(serial===navigationSerial&&e.status!==401)message(cached?new Error('Could not refresh. Showing the last loaded data.'):e);if(!cached||options.throwRefreshError)throw e;}};
 // Cached navigation completes immediately; updates never hold up the click.
 if(navigation&&cached){refresh().catch(()=>{});return;}await refresh();
}
function patchUserDetails(user){
 const payloads=new Set([data,...[...dashboardCache.values()].map(c=>c.payload)]);
 for(const payload of payloads){if(!payload)continue;for(const u of payload.users)if(u.id===user.id)Object.assign(u,user);for(const w of payload.wallets)if(w.user_id===user.id)w.name=user.name;}
 const fresh=data.users.find(u=>u.id===user.id),row=document.querySelector('[data-user-row="'+CSS.escape(user.id)+'"]');
 if(fresh&&row){const template=document.createElement('template');template.innerHTML=renderUserRow(fresh);const next=template.content.firstElementChild;next.hidden=row.hidden;row.replaceWith(next);}
 if(fresh&&userUi.selected===user.id&&$('#user-profile'))selectUser(user.id,!!document.querySelector('.user-split.show-profile'));
 $('#user-search')?.dispatchEvent(new Event('input'));
}
function patchReviewedRequest(updated){
 for(const payload of new Set([data,...[...dashboardCache.values()].map(c=>c.payload)])){if(!payload)continue;const row=payload.ledger.find(l=>l.id===updated.id);if(row)Object.assign(row,updated);if(payload.pendingRequests)payload.pendingRequests=payload.pendingRequests.filter(r=>r.id!==updated.id);}
 const row=document.querySelector('[data-request-row="'+updated.id+'"]');
 if(row&&view==='requests'){const template=document.createElement('template');template.innerHTML=renderSendRequests();const next=template.content.querySelector('[data-request-row="'+updated.id+'"]');if(next){row.replaceWith(next);wireCommonActions();}}
 if(data.pendingRequests)applyPendingNotifications(data.pendingRequests);
}

$('#logout').onclick=async()=>{await api('logout',{});clearDashboard();location.href='/crm/';};
$('#refresh').onclick=async()=>{const button=$('#refresh'),label=button.querySelector('span');button.disabled=true;button.setAttribute('aria-busy','true');if(label)label.textContent='Refreshing…';try{await start();}catch(e){message(e);}finally{button.disabled=false;button.removeAttribute('aria-busy');if(label)label.textContent='Refresh';}};
let messageTimer;function message(e){$('#message').textContent=e.message||e;$('#message').classList.toggle('is-error',e instanceof Error);clearTimeout(messageTimer);messageTimer=setTimeout(()=>{$('#message').textContent='';},6500);}
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>goWorkspace(b.dataset.view));
const assetName=id=>data.assets?.find(a=>a.id===id)?.name||id.toUpperCase();
const groupName=id=>data.groups.find(g=>g.id===id)?.name||'Unassigned';
const empty=t=>`<div class="empty">${esc(t)}</div>`;
const panel=(title,content)=>`<section class="panel"><div class="panel-head"><h2>${title}</h2></div>${content}</section>`;
const table=(heads,rows)=>rows.length?`<div class="table-wrap"><table><thead><tr>${heads.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`:empty('Nothing here yet.');
function render(){document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===view||(view==='group'&&b.dataset.view==='groups')));const manageGroup=document.querySelector('.nav-group');if(manageGroup&&['claims','groups','admins','addresses','group'].includes(view))manageGroup.open=true;$('#page-title').textContent={requests:'Send & Exchange requests',overview:'Overview',players:'Users',admins:'Admins',claims:'Claim users',activity:'Activity log',groups:'Groups',addresses:'Address settings',group:data.groups[0]?.name||'Group'}[view];const players=data.users.filter(u=>u.role==='player');let html='';
 if(view==='requests')html=renderSendRequests();
 if(view==='overview')html=renderOverview(players);
 if(view==='groups'){html=panel('Create a group',`<form id="group-form" class="panel-body inline-form"><label>Group name<input name="name" required maxlength="80" placeholder="New group"></label><button class="primary">Create group</button></form>`)+panel('Groups',table(['Group','Admins','Users'],data.groups.map(g=>`<tr><td><button class="text-button" data-open-group="${g.id}">${esc(g.name)} →</button></td><td>${data.users.filter(u=>u.group_id===g.id&&u.role==='admin').length}</td><td>${players.filter(u=>u.group_id===g.id).length}</td></tr>`)))+panel('Create admin',data.groups.length?`<form id="admin-form" class="panel-body form-grid"><label>Group<select name="groupId" required>${data.groups.map(g=>`<option value="${g.id}">${esc(g.name)}</option>`).join('')}</select></label><label>Email address<input name="email" type="email" required autocomplete="off"></label><label>Password<input name="password" type="password" required minlength="10" maxlength="128" autocomplete="new-password"></label><p class="sub">This admin can manage only users and wallets in the selected group. Minimum 10 characters for the password.</p><button class="primary">Create admin</button><p id="admin-error" class="error" role="alert"></p></form>`:empty('Create a group first.'))+panel('Group admins',table(['Admin','Group','Status'],data.users.filter(u=>u.role==='admin').map(u=>`<tr><td>${esc(userDisplayName(u))}<small>${esc(u.wallet_id||u.email)}</small></td><td>${esc(groupName(u.group_id))}</td><td>${u.disabled?'Suspended':'Active'}</td></tr>`)));}
 if(view==='group'){html='<button class="secondary" id="back-groups">← All groups</button><p class="sub group-intro">Users, wallets and recorded activity for this group.</p><button class="secondary" id="group-addresses">Manage addresses</button>'+panel('Group admins',table(['Admin','Email','Status'],data.users.filter(u=>u.role==='admin').map(u=>`<tr><td>${esc(userDisplayName(u))}</td><td>${esc(u.email)}</td><td>${u.disabled?'Suspended':'Active'}</td></tr>`)));}
 if(view==='group')html+=renderAppPresence();
 if(view==='players'||view==='group')html+=renderUserDirectory(players);
 if(view==='admins'){html=panel('Create admin',data.groups.length?`<form id="admin-form" class="panel-body form-grid"><label>Group<select name="groupId" required>${data.groups.map(g=>`<option value="${g.id}">${esc(g.name)}</option>`).join('')}</select></label><label>Email address<input name="email" type="email" required autocomplete="off"></label><label>Password<input name="password" type="password" required minlength="10" maxlength="128" autocomplete="new-password"></label><p class="sub">This admin can manage only users and wallets in the selected group. Minimum 10 characters for the password.</p><button class="primary">Create admin</button><p id="admin-error" class="error" role="alert"></p></form>`:empty('Create a group first.'))+panel('Group admins',table(['Admin','Group','Status'],data.users.filter(u=>u.role==='admin').map(u=>`<tr><td>${esc(userDisplayName(u))}<small>${esc(u.wallet_id||u.email)}</small></td><td>${esc(groupName(u.group_id))}</td><td>${u.disabled?'Suspended':'Active'}</td></tr>`)));}
 if(view==='activity'||view==='group'){html+=panel('Transaction history',table(['When','Transaction ID','User','Admin','Change','After','Status','Sender address','USD at adjustment','Rate','Note'],data.ledger.map(l=>`<tr><td>${esc(date(l.created_at))}</td><td><span class="copyable-value"><span class="copyable-text" title="${esc(l.id)}">${esc(l.id)}</span>${contactCopy(l.id,'Transaction ID')}</span></td><td>${esc(l.name)}<small>${esc(l.asset.toUpperCase())}</small></td><td>${esc(l.actor_name)}</td><td>${l.delta>0?'+':''}${assetAmount(l.delta)}</td><td>${l.status==='pending'?'—':assetAmount(l.balance_after)}</td><td>${l.status==='awaiting_review'?'Awaiting approval':l.status==='declined'?'Declined':l.status==='pending'?'Processing':'Completed'}</td><td><span class="copyable-value"><span class="copyable-text" title="${esc(l.from_address||'')}">${esc(l.from_address||'—')}</span>${contactCopy(l.from_address,'Sender address')}</span></td><td>${dollars(l.usd_value)}</td><td>${dollars(l.quote_price)}</td><td>${esc(l.reason||'—')}</td></tr>`)))+panel('Account activity',table(['When','Who','Action','Target','Group'],data.audit.map(a=>`<tr><td>${esc(date(a.created_at))}</td><td>${esc(a.actor_name||'System')}</td><td>${esc(a.action.replaceAll('.',' '))}</td><td>${esc(a.target_name||'—')}</td><td>${esc(groupName(a.group_id))}</td></tr>`)));}
 if(view==='addresses')html=renderAddressSettings();
 if(view==='claims')html=renderClaims();
 $('#page-title').toggleAttribute('data-no-translate',view==='group');
 $('#workspace').dataset.page=view;
 $('#view').innerHTML=html;
 enhanceWorkspace();
 enhanceGroupRemoval();
 $('#group-addresses')?.addEventListener('click',()=>{addressSelection.groupId=activeGroup;view='addresses';render();});
 wireAddressSettings();
 wireClaims();
 document.querySelectorAll('[data-open-group]').forEach(b=>b.onclick=async()=>{try{activeGroup=b.dataset.openGroup;view='group';await start({navigation:true});window.scrollTo(0,0);}catch(e){activeGroup=null;view='groups';message(e);}});
 $('#back-groups')?.addEventListener('click',()=>{activeGroup=null;view='groups';start({navigation:true}).catch(message);});
 $('#group-form')?.addEventListener('submit',async e=>{e.preventDefault();try{await api('groups',Object.fromEntries(new FormData(e.target)));await start();message('Group created. Open Add admin to give someone access.');}catch(e){message(e);}});
 $('#admin-form')?.addEventListener('submit',async e=>{e.preventDefault();const form=e.target,button=form.querySelector('button');button.disabled=true;$('#admin-error').textContent='';try{await api('admins',Object.fromEntries(new FormData(form)));form.reset();await start();message('Admin created. They can sign in with the email and password you assigned.');}catch(e){$('#admin-error').textContent=e.message;}finally{button.disabled=false;}});
 wireCommonActions();
}
const accountStatusPending=new Set();
const accountStatusKey=userId=>JSON.stringify([crmSessionGeneration,userId]);
async function changeAccountStatus(button){
 const userId=button.dataset.status,disabled=button.dataset.disabled==='true',key=accountStatusKey(userId),session=crmSessionGeneration,owner=data?.user.id;
 if(!owner||accountStatusPending.has(key))return;
 const user=data.users.find(u=>u.id===userId);if(!user)return;
 const title=CrmLocale.t(disabled?'Disable this account?':'Enable this account?');
 const effect=CrmLocale.t(disabled?'This blocks access to the app and website until you enable the account again.':'This allows the user to sign in to the app and website again.');
 if(!window.confirm(title+'\n\n'+userDisplayName(user)+(user.wallet_id?' · '+user.wallet_id:'')+'\n\n'+effect))return;
 accountStatusPending.add(key);button.disabled=true;button.setAttribute('aria-busy','true');button.textContent=CrmLocale.t(disabled?'Disabling…':'Enabling…');let applied=false;
 const current=()=>session===crmSessionGeneration&&data?.user.id===owner;
 try{
  await api('users/status',{userId,disabled});if(!current())return;applied=true;
  for(const payload of new Set([data,...[...dashboardCache.values()].map(entry=>entry.payload)]))for(const user of payload?.users||[])if(user.id===userId)user.disabled=disabled?1:0;
  captureDirectory();render();await start({throwRefreshError:true});if(current())message(disabled?'Account disabled. App and website access is blocked.':'Account enabled. The user can sign in again.');
 }catch(error){if(current()){if(applied){captureDirectory();render();message(new Error(disabled?'Account disabled. Refresh to reload the latest account details.':'Account enabled. Refresh to reload the latest account details.'));}else message(error);}}
 finally{accountStatusPending.delete(key);if(current())document.querySelectorAll('[data-status]').forEach(b=>{if(b.dataset.status===userId){b.disabled=false;b.removeAttribute('aria-busy');b.textContent=CrmLocale.t(b.dataset.disabled==='true'?'Disable account':'Enable account');}});}
}
function wireCommonActions(){
 document.querySelectorAll('[data-copy-contact]').forEach(b=>b.onclick=async e=>{e.preventDefault();e.stopPropagation();try{await navigator.clipboard.writeText(b.dataset.copyContact);message(b.dataset.copyLabel+' copied.');}catch{message(new Error('Could not copy. Please select and copy the value.'));}});
 document.querySelectorAll('[data-copy-wallet-id]').forEach(b=>b.onclick=async e=>{e.preventDefault();e.stopPropagation();try{await navigator.clipboard.writeText(b.dataset.copyWalletId);message('Wallet ID copied.');}catch{message(new Error('Could not copy. Please select and copy the Wallet ID.'));}});
 document.querySelectorAll('[data-review-send]').forEach(b=>b.onclick=()=>openSendReview(b.dataset.reviewSend,b.dataset.decision));
 document.querySelectorAll('[data-edit-user]').forEach(b=>b.onclick=e=>{e.preventDefault();e.stopPropagation();openUserDetails(b.dataset.editUser);});
 document.querySelectorAll('[data-change-password]').forEach(b=>{b.disabled=passwordChangesPending.has(accountStatusKey(b.dataset.changePassword));b.onclick=()=>openUserPassword(b.dataset.changePassword);});
 document.querySelectorAll('[data-status]').forEach(b=>{b.disabled=accountStatusPending.has(accountStatusKey(b.dataset.status));b.onclick=()=>changeAccountStatus(b);});
 document.querySelectorAll('[data-credit]').forEach(b=>b.onclick=()=>openAdjustment(data.wallets.find(w=>w.id===b.dataset.credit)));

}

// Passwords live only in this form and the single submitted request, never in dashboard data.
const passwordChangesPending=new Set();
let userPasswordSelection=null;
function clearUserPassword(){
 if(!$('#user-password-dialog'))return;
 $('#user-password-form').reset();$('#user-password-error').textContent='';$('#user-password-account').textContent='';userPasswordSelection=null;
}
function closeUserPassword(){clearUserPassword();$('#user-password-dialog')?.close();}
function openUserPassword(id){
 const user=data?.users.find(u=>u.id===id&&u.role==='player');
 if(!user||!['admin','superadmin'].includes(data.user.role)||passwordChangesPending.has(accountStatusKey(id)))return;
 let dialog=$('#user-password-dialog');
 if(!dialog){
  dialog=document.createElement('dialog');dialog.id='user-password-dialog';dialog.setAttribute('aria-labelledby','user-password-title');
  dialog.innerHTML='<form id="user-password-form"><h2 id="user-password-title">Change password</h2><p id="user-password-account" class="sub" data-no-translate></p><p class="sub">Set a new password for this user’s app and website sign-in. Existing sessions will lose access. A disabled account stays blocked.</p><label>New password<input id="user-password-new" type="password" required minlength="10" maxlength="128" autocomplete="new-password" spellcheck="false"></label><label>Confirm new password<input id="user-password-confirm" type="password" required minlength="10" maxlength="128" autocomplete="new-password" spellcheck="false"></label><p class="sub">Use 10–128 characters.</p><p id="user-password-error" class="error" role="alert"></p><div class="actions"><button type="button" class="secondary" id="user-password-cancel">Cancel</button><button type="submit" class="primary" id="user-password-save">Change password</button></div></form>';
  document.body.append(dialog);
  $('#user-password-cancel').onclick=closeUserPassword;
  dialog.addEventListener('cancel',event=>{if(userPasswordSelection&&passwordChangesPending.has(userPasswordSelection.key))event.preventDefault();else clearUserPassword();});
  dialog.addEventListener('close',()=>{if(!dialog.open)clearUserPassword();});
  $('#user-password-form').onsubmit=submitUserPassword;
 }
 userPasswordSelection={id,key:accountStatusKey(id),session:crmSessionGeneration,owner:data.user.id};
 $('#user-password-form').reset();$('#user-password-error').textContent='';$('#user-password-account').textContent=userDisplayName(user)+(user.wallet_id?' · '+user.wallet_id:'');
 setPasswordFormBusy(false);dialog.showModal();$('#user-password-new').focus();
}
function setPasswordFormBusy(busy){
 for(const id of ['user-password-new','user-password-confirm','user-password-cancel','user-password-save'])$('#'+id).disabled=busy;
 $('#user-password-save').textContent=CrmLocale.t(busy?'Changing…':'Change password');$('#user-password-form').setAttribute('aria-busy',String(busy));
}
async function submitUserPassword(event){
 event.preventDefault();const context=userPasswordSelection;if(!context||passwordChangesPending.has(context.key))return;
 const password=$('#user-password-new').value;
 if(password.length<10||password.length>128){$('#user-password-error').textContent=CrmLocale.t('Use 10–128 characters.');$('#user-password-new').focus();return;}
 if(password!==$('#user-password-confirm').value){$('#user-password-error').textContent=CrmLocale.t('The passwords do not match.');$('#user-password-confirm').focus();return;}
 const current=()=>context.session===crmSessionGeneration&&data?.user.id===context.owner;
 passwordChangesPending.add(context.key);setPasswordFormBusy(true);$('#user-password-error').textContent='';
 try{
  await api('users/password',{userId:context.id,password});if(!current())return;
  if(userPasswordSelection===context)closeUserPassword();
  message('Password changed. The user must use the new password for app and website sign-in.');
 }catch(error){if(current()&&userPasswordSelection===context)$('#user-password-error').textContent=error.message;}
 finally{
  passwordChangesPending.delete(context.key);
  if(current()){
   if(userPasswordSelection===context)setPasswordFormBusy(false);
   document.querySelectorAll('[data-change-password]').forEach(b=>{if(b.dataset.changePassword===context.id)b.disabled=false;});
  }
 }
}

let activeQuote=null,editCurrency='ASSET',quoteTimer,quoteRequest=0,submitting=false;
function updateQuoteState(){const valid=activeQuote&&activeQuote.expiresAt>Date.now();$('#credit-submit').disabled=!valid||submitting;if(activeQuote&&!valid)$('#credit-rate').textContent='Quote expired. Refresh it to review the current conversion.';}
function convertAmount(){if(!activeQuote)return;try{if(editCurrency==='USD'){const value=$('#credit-usd').value.trim();$('#credit-delta').value=value?WalAmounts.format(WalAmounts.fromUsd(value,activeQuote.price)):'';}else{const value=$('#credit-delta').value.trim();$('#credit-usd').value=value?WalAmounts.toUsd(WalAmounts.toUnits(value),activeQuote.price):'';}$('#credit-error').textContent='';}catch(e){$('#credit-error').textContent=e.message;}}
async function refreshQuote(){const request=++quoteRequest;activeQuote=null;updateQuoteState();$('#credit-rate').textContent='Loading market quote…';try{const q=await api('quote?asset='+encodeURIComponent(adjustment.asset));if(request!==quoteRequest||!$('#credit-dialog').open)return;activeQuote=q;$('#credit-rate').textContent='1 '+adjustment.asset.toUpperCase()+' = '+dollars(q.price)+' · Updated '+date(q.updatedAt);convertAmount();updateQuoteState();}catch(e){if(request===quoteRequest){$('#credit-rate').textContent='Market quote unavailable';$('#credit-error').textContent=e.message;}}}
function openAdjustment(w){adjustment={walletId:w.id,asset:w.asset,groupId:w.group_id,requestKey:crypto.randomUUID()};$('#credit-form').reset();loadSenderDefault();$('#credit-error').textContent='';$('#credit-title').textContent='Add '+assetName(w.asset)+' · '+w.name;$('#credit-asset-label').textContent=assetName(w.asset)+' amount ('+w.asset.toUpperCase()+')';editCurrency='ASSET';activeQuote=null;submitting=false;$('#credit-dialog').showModal();clearInterval(quoteTimer);quoteTimer=setInterval(updateQuoteState,1000);refreshQuote();}
$('#credit-delta').oninput=()=>{editCurrency='ASSET';convertAmount();};$('#credit-usd').oninput=()=>{editCurrency='USD';convertAmount();};
$('#credit-refresh').onclick=refreshQuote;
$('#credit-cancel').onclick=()=>$('#credit-dialog').close();
$('#credit-dialog').addEventListener('close',()=>{clearInterval(quoteTimer);quoteRequest++;activeQuote=null;});
$('#credit-form').onsubmit=async e=>{e.preventDefault();if(submitting)return;if(!activeQuote||activeQuote.expiresAt<=Date.now()){updateQuoteState();return;}const amount=(editCurrency==='USD'?$('#credit-usd'):$('#credit-delta')).value.trim();submitting=true;updateQuoteState();try{await api('points',{walletId:adjustment.walletId,requestKey:adjustment.requestKey,amount,currency:editCurrency,quoteId:activeQuote.id,delayMinutes:Number($('#credit-delay').value),senderAddress:$('#credit-sender').value.trim()});$('#credit-dialog').close();await start();message(Number($('#credit-delay').value)>0?'Credit scheduled. The user will see Processing until it becomes available.':'Balance updated. The user will see the change on refresh.');}catch(e){$('#credit-error').textContent=e.message;}finally{submitting=false;updateQuoteState();}};
(async()=>{try{history.replaceState(null,'','/crm/');const status=await api('status');if(status.needsSetup){authMode('setup');return;}try{await start();}catch{authMode('login');}}catch(e){$('#auth-error').textContent=e.message;}})();

function renderAddressSettings(){
 if(!data.groups.length)return panel('Address settings',empty('Create a group first.'));
 if(!data.groups.some(g=>g.id===addressSelection.groupId))addressSelection.groupId=activeGroup||data.groups[0].id;
 const users=data.users.filter(u=>u.role==='player'&&u.group_id===addressSelection.groupId);
 if(!users.some(u=>u.id===addressSelection.userId))addressSelection.userId='';
 const settings=data.addressSettings.filter(s=>s.group_id===addressSelection.groupId);
 return panel('Default addresses & user overrides',`<p class="sub">Set an address for everyone in a group, or override it for one user. A user override takes priority. Resetting an override restores the group default; without a group default, the wallet uses its generated address.</p><form id="address-form" class="form-grid"><label>Group<select id="address-group">${data.groups.map(g=>`<option value="${g.id}" ${g.id===addressSelection.groupId?'selected':''}>${esc(g.name)}</option>`).join('')}</select></label><label>Apply to<select id="address-user"><option value="">Everyone in this group</option>${users.map(u=>`<option value="${u.id}" ${u.id===addressSelection.userId?'selected':''}>${esc(userDisplayName(u))} — ${esc(u.email)}</option>`).join('')}</select></label><label>Asset<select id="address-asset">${data.assets.map(a=>`<option value="${a.id}" ${a.id===addressSelection.asset?'selected':''}>${esc(a.name)} (${esc(a.symbol)})</option>`).join('')}</select></label><label>Address<input id="address-value" maxlength="200" autocomplete="off" placeholder="Enter an address"></label><p id="address-inheritance" class="sub"></p><div class="actions"><button class="primary" type="submit">Save address</button><button class="secondary" type="button" id="address-generate">Generate & save</button><button class="secondary" type="button" id="address-reset">Reset to default</button><button class="secondary" type="button" data-copy-input="address-value" data-copy-label="Wallet address">Copy address</button></div><p id="address-error" class="error" role="alert"></p></form>`)+panel('Configured addresses',table(['Asset','Applies to','Address','Updated'],settings.map(s=>`<tr><td>${esc(assetName(s.asset))}</td><td>${s.user_id?esc(users.find(u=>u.id===s.user_id)?.name||'User'):'Everyone in group'}</td><td class="address-cell">${esc(s.address)}${contactCopy(s.address,'Wallet address')}</td><td>${esc(date(s.updated_at))}</td></tr>`)));
}
function wireAddressSettings(){
 if(!$('#address-form'))return;
 const selection=()=>{addressSelection={groupId:$('#address-group').value,userId:$('#address-user').value,asset:$('#address-asset').value};};
 const selected=data.addressSettings.find(s=>s.group_id===addressSelection.groupId&&s.asset===addressSelection.asset&&(s.user_id||'')===addressSelection.userId);
 const inherited=data.addressSettings.find(s=>s.group_id===addressSelection.groupId&&s.asset===addressSelection.asset&&!s.user_id);
 $('#address-value').value=selected?.address||'';
 $('#address-inheritance').textContent=selected?'Currently using this saved address.':addressSelection.userId&&inherited?'Using group default: '+inherited.address:'Each wallet uses its own generated address.';
 for(const id of ['address-group','address-user','address-asset'])$('#'+id).onchange=()=>{selection();if(id==='address-group')addressSelection.userId='';render();};
 async function saveAddress(mode){selection();const buttons=[...$('#address-form').querySelectorAll('button')];buttons.forEach(b=>b.disabled=true);$('#address-error').textContent='';try{await api('addresses',{...addressSelection,mode,address:$('#address-value').value});await start();message(mode==='reset'?'Address setting removed. Default behavior restored.':'Address saved. Users will see it the next time they open Receive.');}catch(e){$('#address-error').textContent=e.message;}finally{buttons.forEach(b=>b.disabled=false);}}
 $('#address-form').onsubmit=e=>{e.preventDefault();saveAddress('manual');};$('#address-generate').onclick=()=>saveAddress('generate');$('#address-reset').onclick=()=>saveAddress('reset');
}

setInterval(()=>{if(!document.hidden&&data?.ledger.some(l=>l.status==='pending')&&['activity','group'].includes(view)&&!document.querySelector('dialog[open]')&&!document.activeElement?.matches('input,select,textarea'))start().catch(message);},600000);


function claimGroupSelect(){return data.user.role==='superadmin'?'<label>Assign to group<select id="claim-group" required><option value="">Choose a group</option>'+data.groups.map(g=>'<option value="'+esc(g.id)+'">'+esc(g.name)+'</option>').join('')+'</select></label>':'';}
function renderClaims(){return panel('Find a wallet',
 '<form id="claim-search" class="panel-body inline-form"><label>Complete Wallet ID<input id="claim-id" required maxlength="9" placeholder="AB-123321" autocomplete="off"></label><button class="primary">Search</button></form><p class="sub">Enter the complete Wallet ID shared by the user. Partial IDs do not return results.</p><div id="claim-result" class="panel-body"></div>')+
 (data.user.role==='superadmin'?panel('Unassigned users',table(['User','Wallet ID','Created','Status',''],data.users.filter(u=>u.role==='player'&&!u.group_id).map(u=>'<tr><td>'+esc(userDisplayName(u))+'</td><td>'+esc(u.wallet_id)+'</td><td>'+esc(date(u.created_at))+'</td><td>'+(u.disabled?'Suspended':u.recovery_confirmed?'Ready':'Setup incomplete')+'</td><td><button class="secondary" data-find-wallet="'+esc(u.wallet_id)+'">Assign</button></td></tr>'))):'');}
function wireClaims(){
 const form=$('#claim-search');if(!form)return;
 let selected=null;
 $('#claim-id').oninput=()=>{selected=null;$('#claim-result').replaceChildren();};
 form.onsubmit=async e=>{e.preventDefault();selected=null;const box=$('#claim-result'),button=form.querySelector('button');box.replaceChildren();button.disabled=true;
  try{const result=await api('claims/find',{walletId:$('#claim-id').value.trim()});selected=result.walletId;
   box.innerHTML='<h3>'+esc(result.name)+'</h3><p>'+esc(result.walletId)+'</p><p class="sub">'+(result.groupId?'Currently assigned to '+esc(groupName(result.groupId)):'Unassigned')+'</p>'+claimGroupSelect()+'<button class="primary" id="claim-confirm" '+(!result.ready?'disabled':'')+'>'+(result.groupId?'Move to group':'Claim')+'</button><p class="sub">'+(!result.ready?'The user must complete wallet setup and be active.':'')+'</p><p id="claim-error" class="error"></p>';
   $('#claim-confirm').onclick=async()=>{const claimButton=$('#claim-confirm');claimButton.disabled=true;try{await api('claims/assign',{walletId:selected,groupId:$('#claim-group')?.value});await start();message('User assigned to the group.');}catch(e){$('#claim-error').textContent=e.message;claimButton.disabled=false;}};
  }catch(e){box.textContent=e.message;}finally{button.disabled=false;}
 };
 document.querySelectorAll('[data-find-wallet]').forEach(button=>button.onclick=()=>{$('#claim-id').value=button.dataset.findWallet;form.requestSubmit();});
}

// Presentation helpers: all actions continue through the existing scoped API.
function uiIcon(name){const paths={requests:'M4 12h16M14 6l6 6-6 6',overview:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',players:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M17 4a4 4 0 0 1 0 8M22 21v-2a4 4 0 0 0-3-4',claims:'M12 8v8M8 12h8M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',groups:'M3 7h7l2-3h9v16H3z',admins:'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M2 21v-2a7 7 0 0 1 14 0v2M19 8v6M16 11h6',addresses:'M4 6h16v14H4zM4 10h16M15 14h2',activity:'M3 12h4l3-7 4 14 3-7h4',search:'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14M20 20l-4-4',mail:'M4 6h16v12H4zM4 7l8 6 8-6',phone:'M6 3h4l2 5-2.5 1.5a11 11 0 0 0 5 5L16 12l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 4 5a2 2 0 0 1 2-2',wallet:'M3 7h15a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 7l12-3v3M16 13h1'};return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+(paths[name]||paths.players)+'"/></svg>';}
const avatarTone=id=>{let h=0;for(const c of String(id||''))h=(h*31+c.charCodeAt(0))>>>0;return h%6;};
const userInitials=u=>String(u?.name||'W').trim().split(/\s+/).slice(0,2).map(w=>w.slice(0,1)).join('').toUpperCase()||'W';
const userBadge=u=>'<span class="user-avatar'+(avatarTone(u?.id)?' tone-'+avatarTone(u?.id):'')+'" aria-hidden="true" data-no-translate>'+esc(userInitials(u))+'</span>';
const copySvg='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4V4h11v1"/></svg>';
const userState=u=>u.disabled?'Suspended':u.recovery_confirmed?(u.group_id?'Active':'Unassigned'):'Setup pending';
const statePill=u=>'<span class="pill '+(u.disabled?'warning':!u.group_id?'neutral':'success')+'">'+userState(u)+'</span>';
// Presence travels with existing dashboard/notification responses. No heartbeat or extra poll.
const appPresenceScope=payload=>payload?.selectedGroup||(payload?.user.role==='admin'?(payload.user.groupId||payload.user.group_id):null)||null;
const appPresenceKey=payload=>JSON.stringify([payload.user.id,appPresenceScope(payload)]);
function validAppPresence(value){
 if(!value||value.windowMs!==300000||!Number.isSafeInteger(value.online)||value.online<0||!Number.isSafeInteger(value.observedAt)||value.observedAt<=0||!Array.isArray(value.versions))return null;
 const versions=[];let total=0;
 for(const row of value.versions){if(!row||!Number.isSafeInteger(row.count)||row.count<1||!(row.version===null||typeof row.version==='string')||!(row.platform===null||typeof row.platform==='string'))return null;total+=row.count;versions.push({version:row.version,platform:row.platform,count:row.count});}
 if(total!==value.online)return null;
 // Older servers may omit user details. Keep their summary usable without guessing identities.
 let users=null;
 if(Array.isArray(value.users)){
  const counts=new Map(versions.map(row=>[JSON.stringify([row.version,row.platform]),row.count]));
  let valid=true;const rows=[];
  for(const row of value.users){
   if(!row||typeof row.userId!=='string'||!row.userId||row.userId.length>128||!(row.walletId===null||(typeof row.walletId==='string'&&row.walletId.length<=128))||!Number.isSafeInteger(row.count)||row.count<1){valid=false;break;}
   const key=JSON.stringify([row.version,row.platform]),remaining=counts.get(key);
   if(remaining===undefined||row.count>remaining){valid=false;break;}
   counts.set(key,remaining-row.count);rows.push({userId:row.userId,walletId:row.walletId,version:row.version,platform:row.platform,count:row.count});
  }
  if(valid&&[...counts.values()].every(count=>count===0))users=rows;
 }
 return {online:value.online,windowMs:value.windowMs,observedAt:value.observedAt,versions,users};
}
function reconcileAppPresence(payload){
 const key=appPresenceKey(payload),incoming=validAppPresence(payload.appPresence),previous=appPresenceCache.get(key);
 if(incoming&&(!previous||incoming.observedAt>=previous.observedAt))appPresenceCache.set(key,incoming);
 payload.appPresence=appPresenceCache.get(key)||null;
}
function applyAppPresence(snapshot,owner,scope){
 if(!data||data.user.id!==owner||appPresenceScope(data)!==scope)return;
 const incoming=validAppPresence(snapshot);if(!incoming)return;
 const key=appPresenceKey(data),previous=appPresenceCache.get(key);if(previous&&incoming.observedAt<previous.observedAt)return;
 appPresenceCache.set(key,incoming);
 for(const payload of new Set([data,...[...dashboardCache.values()].map(entry=>entry.payload)]))if(payload?.user.id===owner&&appPresenceScope(payload)===scope)payload.appPresence=incoming;
 const panel=$('#app-presence');if(panel)panel.outerHTML=renderAppPresence();
}
function renderAppPresence(){
 const snapshot=validAppPresence(data?.appPresence),scope=appPresenceScope(data),scopeName=scope?data.groups.find(group=>group.id===scope)?.name:null;
 const scopeLabel=scope?'<span data-no-translate>'+esc(scopeName||CrmLocale.t('Your group'))+'</span>':'<span>All groups</span>';
 const heading='<div class="panel-head"><h2>Online apps</h2><span class="app-presence-scope">'+scopeLabel+'</span></div>';
 if(!snapshot)return '<section id="app-presence" class="panel app-presence">'+heading+'<div class="app-presence-summary"><strong class="app-presence-count">—</strong><div><p>App activity is not available yet.</p><small>Use Refresh to check again.</small></div></div></section>';
 const old=Date.now()-snapshot.observedAt>snapshot.windowMs;
 const rows=snapshot.versions.map(row=>'<div class="app-version-row"><span><strong '+(row.version?'data-no-translate':'')+'>'+esc(row.version||(row.platform==='web'?'Web wallet':'Unknown version'))+'</strong><small>'+esc(({win32:'Windows',linux:'Linux',darwin:'Mac',web:'Web'})[row.platform]||'Unknown platform')+'</small></span><b>'+row.count+'</b></div>').join('');
 const users=snapshot.users===null?'<p class="app-presence-empty">User IDs are not available for this snapshot. Use Refresh to check again.</p>':snapshot.users.length?table(['User ID','App version','Platform','Sessions'],snapshot.users.map(row=>'<tr><td data-no-translate><span class="app-presence-user-id">'+esc(row.walletId||row.userId)+'</span></td><td '+(row.version?'data-no-translate':'')+'>'+esc(row.version||(row.platform==='web'?'Web wallet':'Unknown version'))+'</td><td>'+esc(({win32:'Windows',linux:'Linux',darwin:'Mac',web:'Web'})[row.platform]||'Unknown platform')+'</td><td>'+row.count+'</td></tr>')):'';
 return '<section id="app-presence" class="panel app-presence">'+heading+'<div class="app-presence-summary"><strong class="app-presence-count">'+snapshot.online+'</strong><div><p>Online at last check</p><small>Desktop and web sessions active in the 5 minutes before this check.</small></div></div><div class="app-presence-versions">'+(rows||'<p class="app-presence-empty">No recently active sessions.</p>')+'</div>'+(users?'<div class="app-presence-users">'+users+'</div>':'')+'<div class="app-presence-footer"><span class="app-presence-snapshot '+(old?'is-stale':'')+'">'+(old?'Older snapshot':'Snapshot')+'</span><span>Checked</span> <time data-no-translate datetime="'+new Date(snapshot.observedAt).toISOString()+'">'+esc(date(snapshot.observedAt))+'</time><p>May have changed since this check. Use Refresh for a new snapshot.</p><small>Counts sign-in sessions, not unique computers. Older apps may not report a version.</small></div></section>';
}
function renderOverview(players){
 const superadmin=data.user.role==='superadmin',ledger=data.ledger||[],wallets=data.wallets||[];
 const pending=data.pendingCredits??ledger.filter(l=>l.status==='pending').length;
 const requests=Array.isArray(data.pendingRequests)?data.pendingRequests.length:ledger.filter(l=>l.status==='awaiting_review').length;
 const unassigned=players.filter(u=>!u.group_id).length;
 const hour=new Date().getHours(),greeting=hour<12?'Good morning':hour<18?'Good afternoon':'Good evening';
 const firstName=String(data.user.name||'').trim().split(/\s+/)[0]||'';
 const today=new Date().toLocaleDateString(CrmLocale.locale,{weekday:'long',day:'numeric',month:'long'});
 const chip=(target,tone,text)=>'<button type="button" class="hero-chip '+tone+'" data-go="'+target+'"><i aria-hidden="true"></i><span>'+text+'</span></button>';
 const chips=chip('requests',requests?'':'is-calm',requests?requests+' pending requests':'No requests waiting')+(superadmin?chip('claims',unassigned?'is-info':'is-calm',unassigned+' unassigned users'):'')+(pending?chip('activity','is-info',pending+' processing transfers'):'');
 const hero='<section class="panel hero-card"><span class="hero-date" data-no-translate>'+esc(today)+'</span><h1><span>'+greeting+'</span>'+(firstName?', <span data-no-translate>'+esc(firstName)+'</span>':'')+'</h1><div class="hero-chips">'+chips+'</div><div class="hero-actions"><button type="button" class="primary" data-go="players">Find a user</button><button type="button" class="secondary" data-go="claims">Claim a user</button></div></section>';
 // Per-asset totals of the wallets this payload already holds. Display only; no prices or extra requests.
 const totals=new Map();for(const w of wallets){const t=totals.get(w.asset)||{asset:w.asset,sum:0,count:0};t.sum+=Number(w.balance)||0;t.count++;totals.set(w.asset,t);}
 const assets=[...totals.values()].sort((a,b)=>b.count-a.count||b.sum-a.sum);
 const holdings='<section class="panel holdings"><div class="panel-head"><h2>Holdings</h2><span class="sub">'+wallets.length+' wallets</span></div>'+(assets.length?'<div class="holding-list">'+assets.map(t=>'<div class="holding"><span class="asset-token '+esc(t.asset)+'" aria-hidden="true">'+esc(t.asset.slice(0,1).toUpperCase())+'</span><span class="holding-name"><strong>'+esc(assetName(t.asset))+'</strong><small>'+t.count+' wallets</small></span><span class="holding-amount" data-no-translate>'+assetAmount(t.sum)+' <small>'+esc(t.asset.toUpperCase())+'</small></span></div>').join('')+'</div>':empty('Balances appear here once users create wallets.'))+'</section>';
 const kpi=(target,icon,value,label)=>'<button type="button" class="kpi" data-go="'+target+'"><span class="kpi-icon">'+uiIcon(icon)+'</span><span><strong>'+value+'</strong><small>'+label+'</small></span></button>';
 const kpis='<section class="panel kpi-strip">'+kpi('players','players',players.length,'Total users')+kpi('players','wallet',wallets.length,'Wallets')+(superadmin?kpi('groups','groups',data.groups.length,'Groups')+kpi('claims','claims',unassigned,'Unassigned users'):kpi('requests','requests',requests,'Requests')+kpi('activity','activity',pending,'Processing transfers'))+'</section>';
 const recent=panel('Recent users <button class="text-button" data-go="players">View all →</button>',players.length?'<div class="recent-users">'+players.slice(0,6).map(u=>'<button type="button" class="recent-user" data-open-user="'+esc(u.id)+'">'+userBadge(u)+'<span><strong>'+esc(userDisplayName(u))+'</strong><small data-no-translate>'+esc(u.wallet_id||u.email||'')+'</small></span>'+statePill(u)+'</button>').join('')+'</div>':'<div class="empty">Your first user starts here. Claim a Wallet ID to add them.<button class="text-button" data-go="claims">Claim a user →</button></div>');
 const tile=(target,icon,tone,title,sub,count)=>'<button type="button" class="quick-tile '+tone+'" data-go="'+target+'"><span class="quick-icon">'+uiIcon(icon)+'</span><strong>'+title+'</strong><small>'+sub+'</small>'+(count?'<span class="quick-count">'+count+'</span>':'')+'</button>';
 const quick=panel('Quick actions','<div class="quick-grid">'+tile('requests','requests','tone-amber','Review requests',requests?requests+' pending requests':'No requests waiting',requests)+tile('claims','claims','','Claim a user','Connect a wallet to your group')+tile('players','wallet','tone-sky','Manage balances','Find a user and choose their wallet')+tile('activity','activity','tone-teal','Activity log','Balance changes and account activity')+'</div>');
 const actionNames={'wallet.created':'Wallet created','account.created':'Account created','account.connected':'Device connected','exchange.requested':'Exchange requested','exchange.accepted':'Exchange accepted','exchange.declined':'Exchange declined','send.requested':'Send requested','send.accepted':'Send accepted','send.declined':'Send declined','group.created':'Group created','admin.created':'Admin created','user.updated':'User updated','user.details':'User details updated','points.adjusted':'Balance adjusted'};
 const tone=a=>/declined|disabled|removed/.test(a.action)?'tone-rose':/requested/.test(a.action)?'tone-amber':/created|accepted|connected/.test(a.action)?'tone-green':'';
 const icon=a=>uiIcon(/^(send|exchange)\./.test(a.action)?'requests':/^wallet\./.test(a.action)?'wallet':/^group\./.test(a.action)?'groups':/^admin\./.test(a.action)?'admins':/^points\./.test(a.action)?'activity':'players');
 const when=v=>{const d=new Date(v);return Number.isFinite(d.getTime())?d.toLocaleString(CrmLocale.locale,{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}):'—';};
 const activity=panel('Latest activity <button class="text-button" data-go="activity">View all →</button>',data.audit.length?'<div class="timeline">'+data.audit.slice(0,6).map(a=>'<div><span class="timeline-dot '+tone(a)+'" aria-hidden="true">'+icon(a)+'</span><p><strong>'+esc(actionNames[a.action]||a.action.replaceAll('.',' '))+'</strong><small data-no-translate title="'+esc((a.actor_name||'System')+' · '+(a.target_name||'Workspace'))+'">'+esc(a.actor_name||'System')+' · '+esc(a.target_name||'Workspace')+'</small></p><time data-no-translate title="'+esc(date(a.created_at))+'">'+esc(when(a.created_at))+'</time></div>').join('')+'</div>':empty('Activity will appear as you manage your workspace.'));
 const apps='<details class="panel app-activity"><summary><strong>App activity</strong><small>Check recently active sessions and app versions</small><span aria-hidden="true">⌄</span></summary>'+renderAppPresence()+'</details>';
 return '<div class="ov-hero"><div class="ov-hero-main">'+hero+kpis+'</div>'+holdings+'</div>'+'<div class="ov-grid"><div class="ov-main">'+recent+activity+'</div><div class="ov-side">'+quick+'</div></div>'+apps;
}
function userCreatedDate(value){
 const stamp=Number(value),created=new Date(stamp);
 if(!Number.isFinite(stamp)||stamp<=0||!Number.isFinite(created.getTime()))return '<small class="user-created"><span>Account created</span>: <span>Date unavailable</span></small>';
 return '<small class="user-created"><span>Account created</span>: <time data-no-translate datetime="'+created.toISOString()+'">'+esc(created.toLocaleString(CrmLocale.locale,{year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',timeZoneName:'short'}))+'</time></small>';
}
const userStateClass=u=>u.disabled?'is-suspended':!u.recovery_confirmed?'is-pending':!u.group_id?'is-unassigned':'';
function renderUserRow(u){
 const wallets=data.wallets.filter(w=>w.user_id===u.id).length;
 return '<button type="button" class="user-row" data-user-row="'+esc(u.id)+'" data-search="'+esc((u.name+' '+(u.wallet_id||'')+' '+(u.contact_email||u.email||'')+' '+(u.phone||'')).toLowerCase())+'" data-state="'+userState(u)+'" aria-pressed="false">'+userBadge(u)+'<span class="user-row-main"><strong>'+esc(userDisplayName(u))+'</strong><small data-no-translate>'+esc(u.wallet_id||u.contact_email||u.email||'—')+'</small></span><span class="user-row-meta"><span class="state-dot '+userStateClass(u)+'" aria-hidden="true"></span><span>'+wallets+' wallets</span></span></button>';
}
function renderUserDirectory(players){
 const states=['Active','Unassigned','Suspended','Setup pending'],counts=new Map(states.map(s=>[s,players.filter(u=>userState(u)===s).length]));
 const chips='<div class="filter-chips" role="group" aria-label="Filter users"><button type="button" class="filter-chip is-on" data-user-filter="all">All</button>'+states.filter(s=>counts.get(s)).map(s=>'<button type="button" class="filter-chip" data-user-filter="'+s+'">'+s+'<b data-no-translate>'+counts.get(s)+'</b></button>').join('')+'</div>';
 return '<section class="panel user-directory"><div class="panel-head"><h2>Users <span class="count-badge">'+players.length+'</span></h2></div><div class="user-split"><div class="user-list-pane"><div class="directory-tools"><label class="search-box">'+uiIcon('search')+'<input id="user-search" type="search" placeholder="Search name, Wallet ID, email or phone" aria-label="Search your users"></label>'+chips+'<span id="user-count">'+players.length+' users</span></div><div class="user-list" role="list">'+players.map(renderUserRow).join('')+'</div><div id="users-empty" class="empty" '+(players.length?'hidden':'')+'>No users found. Try another search or claim a wallet.</div></div><div class="user-profile-pane" id="user-profile" aria-live="polite"></div></div></section>';
}
function renderUserProfile(u){
 if(!u)return '<div class="empty">Select a user to see their wallets and account.</div>';
 const wallets=data.wallets.filter(w=>w.user_id===u.id),locked=!u.group_id,stamp=Number(u.created_at),created=new Date(stamp),validCreated=Number.isFinite(stamp)&&stamp>0&&Number.isFinite(created.getTime());
 const contact=(label,value,icon)=>'<div class="contact-item"><span class="contact-icon">'+uiIcon(icon)+'</span><span><small>'+label+'</small><strong'+(value?' data-no-translate':'')+'>'+esc(value||'Not provided')+'</strong>'+contactCopy(value,label)+'</span></div>';
 const wallet=w=>'<div class="wallet-card '+esc(w.asset)+'"><div class="wallet-top"><span class="asset-token '+esc(w.asset)+'" aria-hidden="true">'+esc(w.asset.slice(0,1).toUpperCase())+'</span><span><strong>'+esc(assetName(w.asset))+'</strong><small>'+esc(w.asset.toUpperCase())+'</small></span></div><div class="wallet-amount" data-no-translate>'+assetAmount(w.balance)+' <small>'+esc(w.asset.toUpperCase())+'</small></div><div class="wallet-actions"><button class="primary" data-credit="'+esc(w.id)+'" '+(locked?'disabled title="Assign this user to a group first"':'')+'>Adjust balance</button><button type="button" class="secondary" data-remove-balance="'+esc(w.id)+'" data-removal="hidden" '+(locked?'disabled':'')+'>Remove balance</button><button type="button" class="secondary" data-remove-balance="'+esc(w.id)+'" data-removal="noted" '+(locked?'disabled':'')+'>Remove with note</button></div><details class="wallet-address"><summary>Address</summary><span>'+esc(w.address)+contactCopy(w.address,'Wallet address')+'</span></details></div>';
 return '<article class="user-profile" data-user-card="'+esc(u.id)+'"><button type="button" class="secondary profile-back" data-profile-back>← All users</button>'+
  '<header class="profile-head">'+userBadge(u)+'<div class="profile-title"><h2>'+esc(userDisplayName(u))+'</h2><div class="profile-meta">'+statePill(u)+'<span>'+esc(groupName(u.group_id))+'</span>'+(u.wallet_id?'<span class="id-chip"><span data-no-translate>'+esc(u.wallet_id)+'</span><button type="button" class="wallet-id-copy" data-copy-wallet-id="'+esc(u.wallet_id)+'" title="Copy Wallet ID" aria-label="Copy Wallet ID '+esc(u.wallet_id)+'">'+copySvg+'</button></span>':'<span>Wallet ID: Not assigned</span>')+'</div></div><div class="profile-actions">'+(u.group_id?'<button type="button" class="secondary" data-edit-user="'+esc(u.id)+'" aria-label="Edit '+esc(userDisplayName(u))+'">Edit user details</button>':'')+'</div></header>'+
  '<div class="profile-body"><div class="profile-facts"><div class="fact"><small>Wallets</small><strong>'+wallets.length+'</strong></div><div class="fact"><small>Group</small><strong>'+esc(groupName(u.group_id))+'</strong></div><div class="fact"><small>Account created</small>'+(validCreated?'<strong data-no-translate title="'+esc(created.toLocaleString(CrmLocale.locale))+'">'+esc(created.toLocaleDateString(CrmLocale.locale,{year:'numeric',month:'short',day:'numeric'}))+'</strong>':'<strong>Date unavailable</strong>')+'</div></div>'+
  '<h3 class="section-title">WALLETS & BALANCES</h3>'+(wallets.length?'<div class="wallet-grid">'+wallets.map(wallet).join('')+'</div>':'<div class="wallet-empty">No wallets yet. The user can create one in the app.</div>')+
  '<h3 class="section-title">Contact</h3><div class="contact-grid">'+contact('Email',u.contact_email,'mail')+contact('Phone',u.phone,'phone')+'</div>'+
  '<div class="account-access"><div><strong>Account access</strong><p>Disabling blocks sign-in on the app and website.</p><small>'+(u.disabled?'Account disabled':'Account enabled')+'</small></div><div class="account-access-actions"><button type="button" class="secondary" data-change-password="'+esc(u.id)+'">Change password</button><button type="button" class="secondary account-access-toggle" data-status="'+esc(u.id)+'" data-disabled="'+!u.disabled+'">'+(u.disabled?'Enable account':'Disable account')+'</button></div></div></div></article>';
}
// Split view: the list stays put and only the profile pane is redrawn.
function selectUser(id,detail=false){
 const pane=$('#user-profile');if(!pane)return;
 userUi.selected=id||null;userUi.detail=!!(id&&detail);
 document.querySelectorAll('[data-user-row]').forEach(r=>{const on=r.dataset.userRow===id;r.classList.toggle('is-selected',on);r.setAttribute('aria-pressed',String(on));});
 pane.innerHTML=renderUserProfile(data.users.find(u=>u.id===id));
 $('.user-split')?.classList.toggle('show-profile',userUi.detail);
 pane.querySelector('[data-profile-back]')?.addEventListener('click',()=>{userUi.detail=false;$('.user-split')?.classList.remove('show-profile');document.querySelector('[data-user-row="'+CSS.escape(id)+'"]')?.focus();});
 wireCommonActions();
}
function wireUserDirectory(){
 const search=$('#user-search');if(!search)return;
 const visibleRows=()=>[...document.querySelectorAll('[data-user-row]')].filter(r=>!r.hidden);
 const filter=()=>{const q=search.value.trim().toLowerCase();let count=0;document.querySelectorAll('[data-user-row]').forEach(r=>{const show=r.dataset.search.includes(q)&&(userUi.filter==='all'||r.dataset.state===userUi.filter);r.hidden=!show;if(show)count++;});$('#user-count').textContent=count+' users';$('#users-empty').hidden=count>0;userUi.query=search.value;};
 search.oninput=filter;
 const setFilter=value=>{if(!document.querySelector('[data-user-filter="'+CSS.escape(value)+'"]'))value='all';userUi.filter=value;document.querySelectorAll('[data-user-filter]').forEach(c=>{const on=c.dataset.userFilter===value;c.classList.toggle('is-on',on);c.setAttribute('aria-pressed',String(on));});};
 document.querySelectorAll('[data-user-filter]').forEach(c=>c.onclick=()=>{setFilter(c.dataset.userFilter);filter();});
 const list=$('.user-list');
 list.onclick=e=>{const row=e.target.closest('[data-user-row]');if(row)selectUser(row.dataset.userRow,true);};
 list.onkeydown=e=>{if(e.key!=='ArrowDown'&&e.key!=='ArrowUp')return;const rows=visibleRows(),index=rows.indexOf(document.activeElement);if(index<0)return;e.preventDefault();const next=rows[index+(e.key==='ArrowDown'?1:-1)];if(next){next.focus();selectUser(next.dataset.userRow,false);}};
 search.value=userUi.query;setFilter(userUi.filter);filter();
 const rows=[...document.querySelectorAll('[data-user-row]')],keep=rows.some(r=>r.dataset.userRow===userUi.selected);
 selectUser(keep?userUi.selected:(visibleRows()[0]||rows[0])?.dataset.userRow,keep&&userUi.detail);
}
function goWorkspace(next){view=next;activeGroup=null;$('#message').textContent='';window.scrollTo({top:0,behavior:'auto'});return start({navigation:true}).catch(message);}
function enhanceWorkspace(){
 const descriptions={overview:'A clear picture of your workspace.',players:'Find a user, open their wallets, and manage balances.',claims:'Connect a wallet to a group with its complete Wallet ID.',groups:'Manage your groups and the people who run them.',admins:'Create an admin with an email and password. They can sign in immediately.',addresses:'Choose default addresses and individual overrides.',activity:'A record of balance changes and account activity.',group:'Manage this group’s users, admins and activity.'};
 $('#page-description').textContent=descriptions[view]||'';
 document.querySelectorAll('nav [data-view]').forEach(b=>{if(!b.querySelector('svg'))b.innerHTML=uiIcon(b.dataset.view)+'<span>'+CrmLocale.original(b)+'</span>';});
 $('#page-action').hidden=['claims','requests','activity','addresses','admins'].includes(view);$('#page-action').textContent=view==='groups'?'+ New group':'+ Claim user';$('#page-action').hidden||=view==='overview';$('#page-action').onclick=()=>{if(view==='groups'){const d=$('#group-form').closest('details');d.open=true;d.scrollIntoView({behavior:'smooth',block:'center'});$('#group-form input').focus();}else goWorkspace('claims');};
 document.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>goWorkspace(b.dataset.go));
 document.querySelectorAll('[data-open-user]').forEach(b=>b.onclick=async()=>{const id=b.dataset.openUser;view='players';activeGroup=null;await start({navigation:true});if(view!=='players'||!document.querySelector('[data-user-row="'+CSS.escape(id)+'"]'))return;userUi.filter='all';userUi.query='';$('#user-search').value='';document.querySelector('[data-user-filter="all"]')?.click();selectUser(id,true);document.querySelector('[data-user-row="'+CSS.escape(id)+'"]')?.scrollIntoView({block:'nearest'});});
 wireUserDirectory();
 if(view==='groups'){
  for(const [formId,title,description] of [['group-form','New group','Create a separate workspace for your users.'],['admin-form','Add admin','Give an admin access to one group.']]){
   const form=$('#'+formId);if(!form)continue;const section=form.closest('.panel'),details=document.createElement('details');details.className='panel form-disclosure';const summary=document.createElement('summary');summary.innerHTML='<span><strong>'+title+'</strong><small>'+description+'</small></span><b>＋</b>';details.append(summary);section.querySelector('.panel-head')?.remove();while(section.firstChild)details.append(section.firstChild);section.replaceWith(details);
  }
  const panels=Array.from($('#view').children),groupPanel=panels.find(p=>CrmLocale.original(p.querySelector('.panel-head h2'))==='Groups');
  if(groupPanel){groupPanel.querySelector('.table-wrap')?.remove();groupPanel.querySelector('.empty')?.remove();const grid=document.createElement('div');grid.className='group-grid';grid.innerHTML=data.groups.map(g=>'<button class="group-card" data-open-group="'+esc(g.id)+'"><span class="group-card-icon">'+uiIcon('groups')+'</span><strong>'+esc(g.name)+'</strong><small>'+data.users.filter(u=>u.group_id===g.id&&u.role==='player').length+' users · '+data.users.filter(u=>u.group_id===g.id&&u.role==='admin').length+' admins</small><span class="group-open">Open workspace →</span></button>').join('')||'<p class="empty">Create your first group to get started.</p>';groupPanel.append(grid);$('#view').prepend(groupPanel);}
 }
 if(view==='group'){
  const sections=Array.from($('#view').children).filter(e=>e.classList.contains('panel')&&!e.classList.contains('app-presence'));const tabs=document.createElement('div');tabs.className='group-tabs';tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','Group sections');
  const names=['Users','Admins','Activity'];names.forEach((name,index)=>{const button=document.createElement('button');button.textContent=name;button.dataset.tab=name;button.setAttribute('role','tab');const activate=()=>{groupTab=name;tabs.querySelectorAll('button').forEach(b=>b.setAttribute('aria-selected',String(b===button)));sections.forEach(section=>{const title=CrmLocale.original(section.querySelector('h2'));section.hidden=name==='Users'?!section.classList.contains('user-directory'):name==='Admins'?title!=='Group admins':!['Transaction history','Account activity'].includes(title);});};button.onclick=activate;tabs.append(button);});$('#view').insertBefore(tabs,sections[0]);Array.from(tabs.children).find(b=>b.dataset.tab===groupTab)?.click();
 }
 window.CrmUX?.enhance();
}


let groupRemoval=null,removalPreviewRequest=0;
function enhanceGroupRemoval(){
 if(data.user.role!=='superadmin')return;
 const buttons=group=>{const menu=document.createElement('details');menu.className='group-options';const summary=document.createElement('summary');summary.textContent='Manage group';menu.append(summary);const div=document.createElement('div');div.className='group-removal-actions';for(const [mode,label] of [['delete','Delete group'],['terminate','Terminate']]){const button=document.createElement('button');button.type='button';button.className=mode==='terminate'?'danger-link':'secondary';button.textContent=label;button.onclick=()=>openGroupRemoval(group.id,mode);div.append(button);}menu.append(div);return menu;};
 if(view==='groups')document.querySelectorAll('.group-card[data-open-group]').forEach(card=>{const group=data.groups.find(g=>g.id===card.dataset.openGroup),wrap=document.createElement('div');wrap.className='group-tile';card.replaceWith(wrap);wrap.append(card,buttons(group));});
 if(view==='group'&&activeGroup){const zone=document.createElement('section');zone.className='danger-zone';const description=document.createElement('p');description.textContent='Group removal · Super admin only';zone.append(description,buttons(data.groups[0]));$('#view').append(zone);}
}
async function openGroupRemoval(groupId,mode){
 const request=++removalPreviewRequest;groupRemoval=null;$('#remove-group-error').textContent='';$('#remove-group-name').value='';$('#remove-group-summary').replaceChildren();$('#remove-group-submit').disabled=true;$('#remove-group-label').hidden=mode!=='terminate';$('#remove-group-name').required=mode==='terminate';$('#remove-group-title').textContent=mode==='terminate'?'Terminate group':'Delete group';$('#remove-group-description').textContent='Loading the deletion summary…';$('#remove-group-submit').textContent=mode==='terminate'?'Terminate permanently':'Delete group';$('#remove-group-dialog').showModal();
 try{const preview=await api('groups/removal-preview',{groupId});if(request!==removalPreviewRequest||!$('#remove-group-dialog').open)return;groupRemoval={...preview,mode};$('#remove-group-title').textContent=(mode==='terminate'?'Terminate ':'Delete ')+preview.group.name;$('#remove-group-description').textContent=mode==='terminate'?'Permanently removes this group, its admins and users, wallets, balances, transactions, invitations and address settings. Members lose access immediately. This cannot be undone.':preview.canDelete?'Remove this empty group and its settings, invitations and activity. This cannot be undone.':'This group still has members. Move them first, or use Terminate to remove the group and everyone in it.';$('#remove-group-summary').innerHTML='<div class="removal-counts">'+Object.entries(preview.counts).map(([key,value])=>'<div><strong>'+value+'</strong>'+esc({admins:'Admins',users:'Users',wallets:'Wallets',transactions:'Transactions',pending:'Pending credits',invitations:'Invitations',addresses:'Address settings',activity:'Activity records'}[key])+'</div>').join('')+'</div>';$('#remove-group-name').placeholder=preview.group.name;updateGroupRemovalButton();}catch(e){$('#remove-group-description').textContent='Could not load group details.';$('#remove-group-error').textContent=e.message;}
}
function updateGroupRemovalButton(){const r=groupRemoval;$('#remove-group-submit').disabled=!r||(r.mode==='delete'?!r.canDelete:$('#remove-group-name').value!==r.group.name);}
$('#remove-group-name').oninput=updateGroupRemovalButton;
$('#remove-group-cancel').onclick=()=>$('#remove-group-dialog').close();
$('#remove-group-dialog').addEventListener('close',()=>{if(!$('#remove-group-dialog').open){groupRemoval=null;removalPreviewRequest++;}});
$('#remove-group-form').onsubmit=async e=>{e.preventDefault();const r=groupRemoval;if(!r||$('#remove-group-submit').disabled)return;$('#remove-group-submit').disabled=true;$('#remove-group-cancel').disabled=true;try{await api('groups/remove',{groupId:r.group.id,mode:r.mode,revision:r.revision,confirmName:r.mode==='terminate'?$('#remove-group-name').value:r.group.name});$('#remove-group-dialog').close();activeGroup=null;view='groups';await start();message(r.group.name+(r.mode==='terminate'?' and its members were permanently removed.':' was deleted.'));}catch(e){$('#remove-group-error').textContent=e.message;}finally{$('#remove-group-cancel').disabled=false;}};

function loadSenderDefault(){
 $('#sender-save').disabled=false;
 const saved=(data.senderDefaults||[]).find(d=>d.group_id===adjustment.groupId&&d.asset===adjustment.asset);
 $('#credit-sender').value=saved?.address||'';
 $('#sender-hint').textContent=saved?'Saved sender for '+groupName(adjustment.groupId)+' · '+assetName(adjustment.asset)+'. You can change it for this transaction.':'Save a sender for this group and asset to reuse it automatically.';
 $('#sender-clear').disabled=!saved;
}
$('#sender-random').onclick=async()=>{
 const context={...adjustment},button=$('#sender-random');button.disabled=true;
 try{
  const result=await api('sender-generate',{groupId:context.groupId,asset:context.asset});
  if(adjustment.requestKey!==context.requestKey||!$('#credit-dialog').open)return;
  $('#credit-sender').value=result.address;$('#credit-error').textContent='';
  $('#sender-hint').textContent='Random sender generated. Save as default to reuse it, or apply it only to this transaction.';
 }catch(e){if(adjustment.requestKey===context.requestKey)$('#credit-error').textContent=e.message;}
 finally{button.disabled=false;}
};
async function saveSenderDefault(clear){
 const address=clear?'':$('#credit-sender').value.trim();
 if(!clear&&!address){$('#credit-error').textContent='Enter or generate a sender address first.';return;}
 const context={...adjustment};$('#sender-save').disabled=true;$('#sender-clear').disabled=true;
 try{
  const result=await api('sender-defaults',{groupId:context.groupId,asset:context.asset,address});
  data.senderDefaults=(data.senderDefaults||[]).filter(d=>d.group_id!==context.groupId||d.asset!==context.asset);
  if(result.address)data.senderDefaults.push(result);
  if(adjustment.requestKey!==context.requestKey)return;
  $('#credit-error').textContent='';loadSenderDefault();$('#sender-hint').textContent=clear?'Default cleared. Future adjustments start with an empty sender.':'Default saved for '+groupName(context.groupId)+' · '+assetName(context.asset)+'.';
 }catch(e){if(adjustment.requestKey===context.requestKey)$('#credit-error').textContent=e.message;}
 finally{if(adjustment.requestKey===context.requestKey){$('#sender-save').disabled=false;$('#sender-clear').disabled=!(data.senderDefaults||[]).some(d=>d.group_id===context.groupId&&d.asset===context.asset);}}
}
$('#sender-save').onclick=()=>saveSenderDefault(false);
$('#sender-clear').onclick=()=>saveSenderDefault(true);

let editingUserId=null;
function openUserDetails(id){
 const user=data.users.find(u=>u.id===id);if(!user)return;editingUserId=id;
 $('#user-first').value=user.first_name||'';$('#user-last').value=user.last_name||'';$('#user-email').value=user.contact_email||'';$('#user-phone').value=user.phone||'';
 $('#user-details-wallet').textContent=user.wallet_id||user.name;$('#user-details-error').textContent='';$('#user-details-save').disabled=false;$('#user-details-dialog').showModal();
}
$('#user-details-cancel').onclick=()=>$('#user-details-dialog').close();
$('#user-details-form').onsubmit=async e=>{
 e.preventDefault();const id=editingUserId;$('#user-details-save').disabled=true;$('#user-details-error').textContent='';
 try{const result=await api('users/details',{userId:id,firstName:$('#user-first').value,lastName:$('#user-last').value,email:$('#user-email').value,phone:$('#user-phone').value});$('#user-details-dialog').close();if(result.user)patchUserDetails(result.user);else await start();message('User details saved.');}
 catch(e){$('#user-details-error').textContent=e.message;}finally{$('#user-details-save').disabled=false;}
};

// Input-copy controls read the current value, including unsaved edits.
document.addEventListener('click',async e=>{
 const button=e.target.closest('[data-copy-input]');if(!button)return;
 e.preventDefault();e.stopPropagation();const value=document.getElementById(button.dataset.copyInput)?.value.trim();
 if(!value){message('Enter or generate an address first.');return;}
 try{await navigator.clipboard.writeText(value);message(button.dataset.copyLabel+' copied.');}catch{message(new Error('Could not copy. Please select and copy the value.'));}
});

function renderSendRequests(){
 const rows=data.ledger.filter(l=>l.to_address||l.exchange?.side==='source').sort((a,b)=>(b.status==='awaiting_review')-(a.status==='awaiting_review')||b.created_at-a.created_at);
 const waiting=rows.filter(l=>l.status==='awaiting_review').length;
 return panel('Requests'+(waiting?' <span class="count-badge">'+waiting+' pending requests</span>':''),rows.length?'<div class="request-list">'+rows.map(renderRequestItem).join('')+'</div>':empty('Nothing here yet.'));
}
function renderRequestItem(l){
 const x=l.exchange,u=data.users.find(u=>u.id===l.user_id),waiting=l.status==='awaiting_review';
 const copyable=(value,label)=>'<span class="copyable-value"><span class="copyable-text" title="'+esc(value)+'">'+esc(value)+'</span>'+contactCopy(value,label)+'</span>';
 const details=x?'<span data-no-translate>'+assetAmount(x.received)+' '+esc(x.toAsset.toUpperCase())+'</span><small>Commission: '+(l.status==='declined'?'0 — refunded':assetAmount(x.fee)+' '+esc(x.fromAsset.toUpperCase())+' (0.5%)')+'</small><small>Rate: 1 '+esc(x.fromAsset.toUpperCase())+' = '+assetAmount(x.rate)+' '+esc(x.toAsset.toUpperCase())+'</small>':copyable(l.to_address,'Recipient address');
 const status=waiting?'<span class="pill warning">Awaiting approval</span><div class="request-actions"><button type="button" class="secondary" data-review-send="'+esc(l.id)+'" data-decision="decline">Decline</button><button type="button" class="primary" data-review-send="'+esc(l.id)+'" data-decision="accept">Accept</button></div>':'<span class="pill '+(l.status==='declined'?'rose':'success')+'">'+(l.status==='declined'?'Declined':'Accepted')+'</span><small>Reviewed '+esc(date(l.reviewed_at))+'</small>'+(l.decline_reason?'<small class="request-reason" data-no-translate>'+esc(l.decline_reason)+'</small>':'');
 return '<div class="request-item'+(waiting?' is-pending':'')+'" data-request-row="'+esc(l.id)+'">'+userBadge(u||{id:l.user_id,name:l.name})+'<div class="request-who"><strong data-no-translate>'+esc(l.name)+'</strong><span class="req-type'+(x?' is-exchange':'')+'">'+(x?'Exchange':'Send')+'</span><small data-no-translate>'+esc(u?.wallet_id||'')+'</small><small>'+esc(date(l.created_at))+'</small></div><div class="request-detail">'+details+'<small class="mono">'+copyable(l.id,'Transaction ID')+'</small></div><div class="request-amount"><strong data-no-translate>'+assetAmount(Math.abs(l.delta))+' '+esc(l.asset.toUpperCase())+'</strong>'+(x?'<small data-no-translate>→ '+esc(x.toAsset.toUpperCase())+'</small>':'')+'</div><div class="request-side">'+status+'</div></div>';
}
let reviewSendSelection;
function openSendReview(id,decision){
 const entry=data.ledger.find(l=>l.id===id);if(!entry)return;const x=entry.exchange;
 reviewSendSelection={id,decision,exchange:!!x};$('#send-review-title').textContent=(decision==='accept'?'Accept ':'Decline ')+(x?'exchange request':'send request');
 $('#send-review-summary').textContent=x?assetAmount(x.amount)+' '+x.fromAsset.toUpperCase()+' → '+assetAmount(x.received)+' '+x.toAsset.toUpperCase()+'. Commission: '+assetAmount(x.fee)+' '+x.fromAsset.toUpperCase()+' (0.5%).'+(decision==='decline'?' Full source amount will be refunded; no fee charged.':''):assetAmount(Math.abs(entry.delta))+' '+entry.asset.toUpperCase()+' → '+entry.to_address;
 $('#send-reason-label').hidden=decision!=='decline';$('#send-review-reason').value='';$('#send-review-error').textContent='';$('#send-review-dialog').showModal();
}

$('#send-review-cancel').onclick=()=>$('#send-review-dialog').close();
$('#send-review-form').onsubmit=async e=>{e.preventDefault();$('#send-review-submit').disabled=true;try{const result=await api(reviewSendSelection.exchange?'exchange-requests/review':'send-requests/review',{...reviewSendSelection,reason:$('#send-review-reason').value});$('#send-review-dialog').close();patchReviewedRequest(result);message('Request reviewed.');}catch(e){$('#send-review-error').textContent=e.message;}finally{$('#send-review-submit').disabled=false;}};
setInterval(()=>{if(!document.hidden&&data&&view==='requests'&&!document.querySelector('dialog[open]')&&!document.activeElement?.matches('input,select,textarea'))start().catch(message);},600000);

let sendNotificationOwner=null,seenSendRequests=new Set(),sendNotificationBusy=false;
async function pollSendNotifications(){
 if(document.hidden||!data||$('#workspace').hidden||sendNotificationBusy)return;
 sendNotificationBusy=true;const owner=data.user.id,session=crmSessionGeneration,group=activeGroup,scope=appPresenceScope(data),navigation=navigationSerial;
 try{const result=await api('send-notifications?include=app-presence'+(group?'&groupId='+encodeURIComponent(group):''));if(session!==crmSessionGeneration||data?.user.id!==owner||$('#workspace').hidden||group!==activeGroup||scope!==appPresenceScope(data)||navigation!==navigationSerial)return;
 const pending=Array.isArray(result)?result:result?.pendingRequests;
 if(Array.isArray(pending))applyPendingNotifications(pending);
 if(!Array.isArray(result))applyAppPresence(result?.appPresence,owner,scope);
 }catch(e){/* Keep the last known count during temporary connection failures. */}finally{sendNotificationBusy=false;}
}
function applyPendingNotifications(pending){const owner=data?.user.id;if(!owner)return;
 data.pendingRequests=pending;for(const entry of dashboardCache.values())entry.payload.pendingRequests=pending;
 const first=sendNotificationOwner!==owner;if(first){sendNotificationOwner=owner;seenSendRequests=new Set();}
 const fresh=pending.filter(r=>!seenSendRequests.has(r.id));for(const r of pending)seenSendRequests.add(r.id);
 const nav=document.querySelector('nav [data-view="requests"]');let badge=nav.querySelector('.request-count');if(!badge){badge=document.createElement('span');badge.className='request-count';nav.append(badge);}badge.textContent=pending.length;badge.hidden=!pending.length;nav.setAttribute('aria-label','Send & Exchange requests, '+pending.length+' pending');
 if(fresh.length){$('#send-notification-text').textContent=first?pending.length+' request'+(pending.length===1?'':'s')+' awaiting review':fresh.length+' new request'+(fresh.length===1?'':'s');$('#send-notification').hidden=false;}
 if(!pending.length)$('#send-notification').hidden=true;
}
$('#send-notification-close').onclick=()=>$('#send-notification').hidden=true;
$('#send-notification-open').onclick=()=>{$('#send-notification').hidden=true;view='requests';activeGroup=null;start({navigation:true}).catch(message);};
// Once a minute while the CRM is visible, so newly opened wallets and new requests
// show up quickly. The poll skips hidden tabs, so background tabs cost nothing.
const sendNotificationInterval=60000;
setInterval(pollSendNotifications,sendNotificationInterval);

