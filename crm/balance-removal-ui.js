(()=>{
 const dialog=document.createElement('dialog');dialog.id='balance-removal-dialog';
 dialog.innerHTML='<form id="balance-removal-form"><h2 id="balance-removal-title"></h2><p id="balance-removal-user" class="sub" data-no-translate></p><p id="balance-removal-description" class="sub"></p><label>Crypto amount<input id="balance-removal-amount" inputmode="decimal" autocomplete="off" maxlength="40" required></label><label><input id="balance-removal-all" type="checkbox"> Remove all available balance</label><p class="sub">Remove all uses the available balance when confirmed. Pending credits and amounts reserved for requests are not removed.</p><label id="balance-removal-note-label">Note shown in app history<textarea id="balance-removal-note" maxlength="240" rows="3"></textarea></label><p class="sub">This action is recorded in the CRM audit log.</p><p id="balance-removal-error" class="error" role="alert"></p><div class="actions"><button type="button" class="secondary" id="balance-removal-cancel">Cancel</button><button type="submit" class="primary" id="balance-removal-submit">Confirm removal</button></div></form>';
 document.body.append(dialog);
 const $=s=>dialog.querySelector(s);let context=null,pending=false;
 document.addEventListener('click',e=>{
  const b=e.target.closest('[data-remove-balance]');if(!b||b.disabled||pending)return;
  const wallet=data?.wallets.find(w=>w.id===b.dataset.removeBalance);if(!wallet)return;
  const user=data.users.find(u=>u.id===wallet.user_id);if(!user)return;
  context={wallet,mode:b.dataset.removal,owner:data.user.id,session:crmSessionGeneration,key:crypto.randomUUID(),body:null};
  $('#balance-removal-form').reset();$('#balance-removal-error').textContent='';$('#balance-removal-amount').disabled=false;$('#balance-removal-amount').required=true;
  $('#balance-removal-title').textContent=CrmLocale.t(context.mode==='hidden'?'Remove balance':'Remove with note');
  $('#balance-removal-user').textContent=(user.name||'')+' · '+(user.wallet_id||user.id)+' · '+wallet.asset.toUpperCase();
  $('#balance-removal-description').textContent=CrmLocale.t(context.mode==='hidden'?'The balance changes without an entry in app history.':'The amount and your note will appear in app history.');
  $('#balance-removal-note-label').hidden=context.mode==='hidden';$('#balance-removal-note').required=context.mode==='noted';
  dialog.showModal();$('#balance-removal-amount').focus();
 });
 $('#balance-removal-all').onchange=()=>{const all=$('#balance-removal-all').checked;$('#balance-removal-amount').disabled=all;$('#balance-removal-amount').required=!all;};
 $('#balance-removal-cancel').onclick=()=>{if(!pending)dialog.close();};
 dialog.addEventListener('cancel',e=>{if(pending)e.preventDefault();});
 dialog.addEventListener('close',()=>{context=null;$('#balance-removal-form').reset();});
 $('#balance-removal-form').onsubmit=async e=>{
  e.preventDefault();if(!context||pending)return;
  const c=context,current=()=>context===c&&crmSessionGeneration===c.session&&data?.user.id===c.owner;
  const all=$('#balance-removal-all').checked,amount=$('#balance-removal-amount').value.trim(),note=c.mode==='noted'?$('#balance-removal-note').value.trim():'';
  try{if(!all&&(!/^\d+(\.\d{1,8})?$/.test(amount)||WalAmounts.toUnits(amount)<=0n))throw Error(CrmLocale.t('Enter a positive crypto amount with up to 8 decimals'));if(c.mode==='noted'&&!note)throw Error(CrmLocale.t('Enter a note.'));}catch(error){$('#balance-removal-error').textContent=error.message;return;}
  const body={walletId:c.wallet.id,removal:c.mode,removeAll:all,amount:all?'':amount,note};
  const serialized=JSON.stringify(body);if(c.body&&c.body!==serialized)c.key=crypto.randomUUID();c.body=serialized;body.requestKey=c.key;
  if(!window.confirm(CrmLocale.t('Confirm removal')+'\n'+$('#balance-removal-user').textContent+'\n'+(all?CrmLocale.t('All available balance'):amount+' '+c.wallet.asset.toUpperCase())+'\n'+$('#balance-removal-description').textContent+(note?'\n'+note:'')))return;
  pending=true;dialog.querySelectorAll('input,textarea,button').forEach(el=>el.disabled=true);
  try{await api('points',body);if(!current())return;dialog.close();await start();if(crmSessionGeneration===c.session)message(CrmLocale.t('Balance removed.'));}
  catch(error){if(current())$('#balance-removal-error').textContent=error.message;}
  finally{pending=false;dialog.querySelectorAll('input,textarea,button').forEach(el=>el.disabled=false);$('#balance-removal-amount').disabled=$('#balance-removal-all').checked;}
 };
})();
