window.CrmUX=(()=>{
 const $=selector=>document.querySelector(selector);
 const searchIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>';
 const refreshIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M20 7v5h-5M4 17v-5h5M5.4 7a8 8 0 0 1 13.8-1L20 8M4 16l.8 2A8 8 0 0 0 18.6 17"/></svg>';
 // Desktop menu: full size (icons + labels) or a slim icon rail. Only this choice is remembered.
 const menuKey='crm.menu';
 function setMenu(collapsed,save){
  document.body.classList.toggle('crm-rail-collapsed',collapsed);
  const toggle=$('#rail-toggle');if(toggle){toggle.setAttribute('aria-expanded',String(!collapsed));toggle.querySelector('span').textContent=collapsed?'Expand menu':'Collapse menu';}
  if(save)try{localStorage.setItem(menuKey,collapsed?'collapsed':'expanded');}catch{}
 }
 let savedMenu=null;try{savedMenu=localStorage.getItem(menuKey);}catch{}
 setMenu(savedMenu==='collapsed',false);
 function closeNavigation(){document.body.classList.remove('crm-nav-open');$('#nav-toggle')?.setAttribute('aria-expanded','false');if($('#workspace>main'))$('#workspace>main').inert=false;}
 function toggleNavigation(){const open=document.body.classList.toggle('crm-nav-open');$('#nav-toggle')?.setAttribute('aria-expanded',String(open));if($('#workspace>main'))$('#workspace>main').inert=open;if(open)$('aside nav button.active')?.focus();}
 async function findUser(){if(document.querySelector('dialog[open]'))return;closeNavigation();await goWorkspace('players');$('#user-search')?.focus();$('#user-search')?.select();}
 function enhance(){
  const name=$('#current-name')?.textContent||'';if($('.account-initials'))$('.account-initials').textContent=name.trim().split(/\s+/).slice(0,2).map(word=>word.slice(0,1)).join('').toUpperCase()||'W';
  if($('.account-summary-name'))$('.account-summary-name').textContent=name;
  const role=$('#current-role');if(role&&$('.account-summary-role')&&role.textContent)$('.account-summary-role').textContent=window.CrmLocale?.original?CrmLocale.original(role):role.textContent;
  const search=$('#user-search');if(search&&!$('#clear-user-search')){
   const clear=document.createElement('button');clear.id='clear-user-search';clear.className='search-clear';clear.type='button';clear.textContent='×';clear.setAttribute('aria-label','Clear search');search.parentElement.append(clear);
   const update=()=>{clear.hidden=!search.value;};search.addEventListener('input',update);clear.onclick=()=>{search.value='';search.dispatchEvent(new Event('input',{bubbles:true}));search.focus();};update();
  }
  const shortcut=$('.quick-find kbd');if(shortcut)shortcut.textContent=/Mac|iPhone|iPad/.test(navigator.platform)?'⌘ K':'Ctrl K';
  if(search&&$('#clear-user-search'))$('#clear-user-search').hidden=!search.value;
 }
 document.addEventListener('click',event=>{
  if(event.target.closest('#nav-toggle'))toggleNavigation();
  if(event.target.closest('#rail-toggle'))setMenu(!document.body.classList.contains('crm-rail-collapsed'),true);
  if(event.target.closest('.nav-backdrop'))closeNavigation();
  if(event.target.closest('aside nav [data-view]'))closeNavigation();
  if(event.target.closest('[data-global-search]'))findUser().catch(message);
 });
 document.addEventListener('keydown',event=>{if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'&&!document.querySelector('dialog[open]')){event.preventDefault();findUser().catch(message);}if(document.body.classList.contains('crm-nav-open')){if(event.key==='Escape'){closeNavigation();$('#nav-toggle')?.focus();}if(event.key==='Tab'){const nodes=[...document.querySelectorAll('#crm-sidebar button:not([disabled]),#crm-sidebar a[href],#crm-sidebar select,#crm-sidebar summary')].filter(node=>node.getClientRects().length);if(nodes.length&&event.shiftKey&&document.activeElement===nodes[0]){event.preventDefault();nodes.at(-1).focus();}else if(nodes.length&&!event.shiftKey&&document.activeElement===nodes.at(-1)){event.preventDefault();nodes[0].focus();}}}});
 window.addEventListener('resize',()=>{if(innerWidth>900)closeNavigation();});
 const refresh=$('#refresh');if(refresh)refresh.innerHTML=refreshIcon+'<span>Refresh</span>';
 const search=$('[data-global-search]');if(search)search.innerHTML=searchIcon+'<span>Find a user</span><kbd data-no-translate>Ctrl K</kbd>';
 return {enhance,closeNavigation};
})();
