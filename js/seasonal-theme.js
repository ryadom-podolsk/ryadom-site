/* Тема выбирается автоматически по местной календарной дате устройства */
(function(){
  const themes=[
    {id:'new-year',name:'С Новым годом!',icon:'🎄',from:'12-25',to:'01-08',a:'#6848c7',b:'#8b70df',bg:'#eaf7f4',border:'#cce9e2',text:'#28776e',caption:'Пусть новый год принесёт тёплые встречи и добрые события.'},
    {id:'defender',name:'С 23 февраля!',icon:'⭐',from:'02-20',to:'02-24',a:'#315b79',b:'#548c82',bg:'#edf5f2',border:'#d2e5df',text:'#386e61',caption:'Идеи событий и встреч для всей семьи.'},
    {id:'women',name:'С 8 Марта!',icon:'🌷',from:'03-05',to:'03-09',a:'#a94d83',b:'#d77ca1',bg:'#fff0f5',border:'#f4d5e2',text:'#a34872',caption:'Весна, улыбки и красивые поводы провести время вместе.'},
    {id:'cosmonautics',name:'С Днём космонавтики!',icon:'🚀',from:'04-10',to:'04-13',a:'#273c83',b:'#6554bb',bg:'#eef0ff',border:'#d9dcfa',text:'#4e55a0',caption:'Открываем новые места и впечатления.'},
    {id:'may-day',name:'С праздником весны и труда!',icon:'🌼',from:'04-29',to:'05-02',a:'#4b8b68',b:'#8ebd72',bg:'#f0f8ed',border:'#d8ebcf',text:'#4d7b45',caption:'Больше прогулок, встреч и весенних событий.'},
    {id:'victory',name:'С Днём Победы!',icon:'🌹',from:'05-07',to:'05-10',a:'#8b3c3c',b:'#c17a51',bg:'#fff3ee',border:'#f0d7ca',text:'#96513e',caption:'Помним историю и чтим подвиг поколения победителей.'},
    {id:'russia',name:'С Днём России!',icon:'🇷🇺',from:'06-10',to:'06-13',a:'#4774b5',b:'#d36e75',bg:'#eef4ff',border:'#d8e3f5',text:'#45699b',caption:'Открываем родной город и проводим время вместе.'},
    {id:'knowledge',name:'С Днём знаний!',icon:'📚',from:'08-30',to:'09-02',a:'#4f61a5',b:'#8b6bd1',bg:'#f1effb',border:'#e0d9f3',text:'#6653a3',caption:'Новый учебный год — новые открытия.'},
    {id:'unity',name:'С Днём народного единства!',icon:'🤝',from:'11-02',to:'11-05',a:'#a65b3e',b:'#d39a55',bg:'#fff5eb',border:'#f0dfc9',text:'#95603c',caption:'Праздники объединяют семьи и соседей.'}
  ];
  const now=new Date(),md=String(now.getMonth()+1).padStart(2,'0')+'-'+String(now.getDate()).padStart(2,'0');
  const theme=themes.find(t=>t.from<=t.to?(md>=t.from&&md<=t.to):(md>=t.from||md<=t.to));
  if(!theme)return;
  const root=document.documentElement;
  root.style.setProperty('--holiday-a',theme.a);root.style.setProperty('--holiday-b',theme.b);
  root.style.setProperty('--holiday-bg',theme.bg);root.style.setProperty('--holiday-border',theme.border);root.style.setProperty('--holiday-text',theme.text);
  document.body.classList.add('holiday-mode');
  if(theme.id==='new-year'){
    /* Сезонная цветовая тема остаётся, декоративный снег отключён. */
    document.body.classList.add('new-year-mode');
  }
  const section=document.querySelector('#events .section-head');
  if(section&&!document.getElementById('holidayBanner')){
    const banner=document.createElement('div');banner.id='holidayBanner';banner.className='holiday-banner';
    banner.innerHTML='<span class="holiday-banner-icon" aria-hidden="true">'+theme.icon+'</span><span><strong>'+theme.name+'</strong><small>'+theme.caption+'</small></span>';
    section.insertAdjacentElement('afterend',banner);
  }
})();

/* Закрытая модерация владельца */
let ryadomAdminToken = null;
const RYADOM_ADMIN_UID = '180183e1-3d6d-440b-bdc8-19f3a5144f69';
const adminLoginForm = document.getElementById('adminLoginForm');
const adminStatus = document.getElementById('adminStatus');
const adminQueue = document.getElementById('adminQueue');
async function loadAdminQueue(){
  if(!ryadomAdminToken) return;
  adminStatus.textContent='Загружаем заявки…';
  try{
    const response=await fetch(`${TABLE_URL}?select=id,user_id,title,description,category,subcategory,price,address,city,contact,image_url,image_urls,property_type,deal_type,rooms,area,seller_type,created_at,photo_owner_confirmed,photo_check_note,review_note,moderation_status&is_active=eq.false&moderation_status=eq.pending&order=created_at.asc`,{headers:{apikey:SUPABASE_PUBLISHABLE_KEY,Authorization:'Bearer '+ryadomAdminToken,'Accept-Profile':'public'}});
    if(!response.ok) throw new Error('Не удалось получить заявки: HTTP '+response.status);
    const rows=await response.json();
    adminStatus.textContent='Заявок на проверку: '+rows.length;
    adminQueue.innerHTML=rows.length?rows.map(x=>`<article class="admin-item" data-admin-id="${esc(x.id)}"><strong>${esc(x.title||'Без названия')}</strong><p>${esc(x.category||'')} · ${esc(x.subcategory||'')} · ${esc(x.price||'Цена не указана')}</p><p>Город: ${esc(x.city||'не указан')} · Адрес: ${esc(x.address||'не указан')}</p><p>Контакт автора: ${esc(x.contact||'не указан')}</p><p>${esc(x.description||'Описание не заполнено')}</p>${/недвиж/.test(String(x.category||'').toLowerCase()) && (x.property_type||x.deal_type||x.rooms||x.area) ? `<p>🏠 ${[x.property_type,x.deal_type,x.rooms ? (x.rooms+' комн.') : '',x.area ? (String(x.area).replace('.',',')+' м²') : '',x.seller_type].filter(Boolean).map(esc).join(' · ')}</p>` : ''}${(Array.isArray(x.image_urls)&&x.image_urls.length?x.image_urls:(x.image_url?[x.image_url]:[])).length?`<div class="admin-gallery">${(Array.isArray(x.image_urls)&&x.image_urls.length?x.image_urls:(x.image_url?[x.image_url]:[])).map((url,i)=>`<img src="${esc(url)}" alt="Фото объявления ${i+1}" loading="lazy">`).join('')}</div>`:'<p>Фотография не приложена</p>'}<p class="note">${x.photo_owner_confirmed?'☑ Автор подтвердил актуальность фото':'Фото без подтверждения'}<br>${x.photo_check_note?esc(x.photo_check_note):'Автоматическая проверка фото не проводилась'} · ${esc(x.created_at||'')}</p><div class="admin-actions"><button class="primary" type="button" data-admin-action="approve">Одобрить и опубликовать</button><button class="admin-reject" type="button" data-admin-action="reject">Отклонить</button></div></article>`).join(''):'<p class="note">Новых заявок пока нет.</p>';
  }catch(e){adminStatus.textContent=e.message;}
}
adminLoginForm?.addEventListener('submit',async e=>{
  e.preventDefault();adminStatus.textContent='Проверяем вход…';
  try{
    const response=await fetch(SUPABASE_URL+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:SUPABASE_PUBLISHABLE_KEY,'Content-Type':'application/json'},body:JSON.stringify({email:document.getElementById('adminEmail').value.trim(),password:document.getElementById('adminPassword').value})});
    const data=await response.json();
    if(!response.ok) throw new Error(data.msg||data.message||'Не удалось войти');
    if(data.user?.id!==RYADOM_ADMIN_UID) throw new Error('У этой учётной записи нет прав владельца.');
    ryadomAdminToken=data.access_token;
    adminLoginForm.style.display='none';
    adminStatus.textContent='Вы вошли как владелец сайта.';
    await loadAdminQueue();
    await loadAdminSupport();
  }catch(err){ryadomAdminToken=null;adminStatus.textContent=err.message;}
});
/* Очередь обращений и ответы владельца */
const adminSupportQueue=document.getElementById('adminSupportQueue');
const adminSupportFilter=document.getElementById('adminSupportFilter');
async function adminApi(path,options={}){
  const response=await fetch(SUPABASE_URL+'/rest/v1/'+path,{...options,headers:{apikey:SUPABASE_PUBLISHABLE_KEY,Authorization:'Bearer '+ryadomAdminToken,'Content-Type':'application/json','Accept-Profile':'public','Content-Profile':'public',...(options.headers||{})}});
  const body=await response.text();
  if(!response.ok)throw new Error('HTTP '+response.status+': '+body);
  return body?JSON.parse(body):[];
}
async function loadAdminSupport(){
  if(!ryadomAdminToken||!adminSupportQueue)return;
  adminSupportQueue.innerHTML='<p class="note">Загружаем обращения…</p>';
  try{
    const status=adminSupportFilter?.value||'open';
    const query='support_threads?select=id,user_id,subject,category,status,created_at,updated_at&'+(status==='all'?'':'status=eq.'+encodeURIComponent(status)+'&')+'order=created_at.desc&limit=100';
    const threads=await adminApi(query);
    if(!threads.length){adminSupportQueue.innerHTML='<p class="note">Обращений в этой категории нет.</p>';return;}
    const html=[];
    for(const thread of threads){
      const messages=await adminApi('support_messages?select=id,sender_id,body,created_at&thread_id=eq.'+encodeURIComponent(thread.id)+'&order=created_at.asc');
      html.push('<article class="admin-item" data-support-thread="'+esc(thread.id)+'"><strong>'+esc(thread.subject)+'</strong><p class="note">'+esc(supportCategoryNames[thread.category]||'Другое')+' · '+esc(thread.status)+' · Пользователь: '+esc(thread.user_id)+'</p>'+
        (messages||[]).map(m=>'<div style="padding:9px;margin:7px 0;border-radius:10px;background:'+(m.sender_id===RYADOM_ADMIN_UID?'#eef7f5':'#f1edfb')+'"><small><b>'+(m.sender_id===RYADOM_ADMIN_UID?'Администрация':'Пользователь')+'</b> · '+esc(new Date(m.created_at).toLocaleString('ru-RU'))+'</small><p style="white-space:pre-wrap;margin:5px 0">'+esc(m.body)+'</p></div>').join('')+
        (thread.status!=='closed'?'<form class="admin-support-reply" style="display:grid;gap:8px;margin-top:9px"><textarea name="body" rows="3" maxlength="5000" required placeholder="Ответ пользователю"></textarea><div class="admin-actions"><button class="primary" type="submit">Отправить ответ</button><button class="secondary" type="button" data-support-close>Закрыть обращение</button></div></form>':'<button class="secondary" type="button" data-support-reopen>Открыть снова</button>')+'</article>');
    }
    adminSupportQueue.innerHTML=html.join('');
  }catch(error){adminSupportQueue.innerHTML='<p class="note">Не удалось загрузить обращения: '+esc(error.message)+'</p>';}
}
document.getElementById('adminSupportRefresh')?.addEventListener('click',loadAdminSupport);
adminSupportFilter?.addEventListener('change',loadAdminSupport);
adminSupportQueue?.addEventListener('submit',async event=>{
  const form=event.target.closest('.admin-support-reply');if(!form)return;event.preventDefault();
  const article=form.closest('[data-support-thread]'),id=article?.dataset.supportThread,button=form.querySelector('button[type="submit"]');
  if(!id)return;button.disabled=true;
  try{
    const body=form.elements.body.value.trim();
    const thread=await adminApi('support_threads?select=user_id&id=eq.'+encodeURIComponent(id));
    if(!thread.length)throw new Error('Обращение не найдено.');
    await adminApi('support_messages',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({thread_id:id,sender_id:RYADOM_ADMIN_UID,body})});
    form.elements.body.value='';
    adminStatus.textContent='Ответ отправлен.';
    try{
      await adminApi('user_notifications',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({user_id:thread[0].user_id,notification_type:'support',title:'Ответ администрации',body:'В вашем обращении появился ответ.',related_thread_id:id})});
    }catch(notificationError){
      adminStatus.textContent='Ответ отправлен. Уведомление не создано: '+notificationError.message;
    }
    await loadAdminSupport();
  }catch(error){
    adminStatus.textContent='Не удалось отправить ответ: '+error.message;
    button.disabled=false;
  }
});
adminSupportQueue?.addEventListener('click',async event=>{
  const close=event.target.closest('[data-support-close]'),reopen=event.target.closest('[data-support-reopen]');
  if(!close&&!reopen)return;
  const article=event.target.closest('[data-support-thread]'),id=article?.dataset.supportThread;if(!id)return;
  const status=close?'closed':'open';
  try{await adminApi('support_threads?id=eq.'+encodeURIComponent(id),{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({status})});await loadAdminSupport();}
  catch(error){adminStatus.textContent='Не удалось изменить статус: '+error.message;}
});
adminQueue?.addEventListener('click',async e=>{
  const btn=e.target.closest('button[data-admin-action]');
  if(!btn||!ryadomAdminToken)return;
  const item=btn.closest('[data-admin-id]');const id=item?.dataset.adminId;
  if(!id)return;
  const action=btn.dataset.adminAction;
  if(action==='reject'){
    let panel=item.querySelector('.admin-reject-panel');
    if(!panel){
      panel=document.createElement('div');
      panel.className='admin-reject-panel';
      panel.style.cssText='display:grid;gap:8px;margin-top:12px;padding:12px;border:1px solid #ead8d8;border-radius:12px;background:#fff8f8';
      panel.innerHTML='<label style="font-weight:700">Причина отказа<textarea class="admin-reject-reason" rows="3" maxlength="500" minlength="5" required placeholder="Например: добавьте реальные фотографии и уточните адрес" style="width:100%;box-sizing:border-box;margin-top:6px"></textarea></label><small class="note">Автор увидит этот комментарий в личном кабинете. Не менее 5 символов, максимум 500.</small><div class="admin-actions"><button type="button" class="admin-reject-confirm">Подтвердить отказ</button><button type="button" class="secondary admin-reject-cancel">Отмена</button></div>';
      item.querySelector('.admin-actions')?.insertAdjacentElement('afterend',panel);
      panel.querySelector('.admin-reject-cancel').addEventListener('click',()=>panel.remove());
      panel.querySelector('.admin-reject-confirm').addEventListener('click',async()=>{
        const reason=panel.querySelector('.admin-reject-reason').value.trim();
        if(reason.length<5||reason.length>500){adminStatus.textContent='Причина должна содержать от 5 до 500 символов.';return;}
        await submitModerationDecision(item,id,false,reason,panel.querySelector('.admin-reject-confirm'));
      });
    }
    panel.querySelector('textarea')?.focus();
    return;
  }
  if(action==='approve'){
    if(!confirm('Опубликовать объявление? Оно станет доступно всем посетителям.'))return;
    await submitModerationDecision(item,id,true,null,btn);
  }
});
async function submitModerationDecision(item,id,approved,reviewNote,btn){
  if(!ryadomAdminToken||!item)return;
  btn.disabled=true;
  adminStatus.textContent=approved?'Публикуем объявление…':'Сохраняем причину отказа…';
  try{
    const response=await fetch(`${TABLE_URL}?id=eq.${encodeURIComponent(id)}&is_active=eq.false&moderation_status=eq.pending`,{method:'PATCH',headers:{apikey:SUPABASE_PUBLISHABLE_KEY,Authorization:'Bearer '+ryadomAdminToken,'Content-Profile':'public','Content-Type':'application/json',Prefer:'return=representation'},body:JSON.stringify({is_active:approved,moderation_status:approved?'approved':'rejected',review_note:approved?null:reviewNote})});
    if(!response.ok)throw new Error('Не удалось сохранить решение: HTTP '+response.status+' '+await response.text());
    const changed=await response.json();
    if(!changed.length)throw new Error('Заявка уже обработана или у аккаунта нет прав на изменение.');
    item.remove();
    let noticeMessage=approved?'Ваше объявление «'+(changed[0].title||'')+'» прошло модерацию и опубликовано.':'Ваше объявление «'+(changed[0].title||'')+'» отклонено. Причина: '+reviewNote;
    try{
      if(!changed[0].user_id)throw new Error('В заявке не указан автор.');
      await adminApi('user_notifications',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({user_id:changed[0].user_id,notification_type:'moderation',title:approved?'Объявление опубликовано':'Нужно исправить объявление',body:noticeMessage})});
      adminStatus.textContent=approved?'Объявление опубликовано. Автору отправлено уведомление.':'Объявление отклонено. Автору отправлена причина отказа.';
    }catch(notificationError){
      adminStatus.textContent=(approved?'Объявление опубликовано.':'Решение по объявлению сохранено.')+' Но уведомление автору не создано: '+notificationError.message;
    }
    if(!adminQueue.querySelector('.admin-item'))adminQueue.innerHTML='<p class="note">Новых заявок на проверку нет.</p>';
  }catch(err){adminStatus.textContent=err.message;btn.disabled=false;}
}
