// Используется только публичный publishable key. Не добавляйте сюда service_role/secret key.
const SUPABASE_URL = 'https://abwqkyvlcdnbpaslghma.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_iHMlkBfEmPjGjJNIRctdxw_1u92gjfS';
const ryadomAuthClient = window.supabase?.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
let ryadomUserSession = null;
let pendingAddAuth = false;
let pendingAddStart = false;
let pendingAddCategory = ''; // Категория, выбранная до авторизации
let passwordRecoveryMode = false;
const userAuthForm = document.getElementById('userAuthForm');
const userAuthStatus = document.getElementById('userAuthStatus');
const userSignInButton = document.getElementById('userSignInButton');
const userSignUpButton = document.getElementById('userSignUpButton');
const userSignOutButton = document.getElementById('userSignOutButton');
let ryadomProfileRole = null;

const ownerDashboard = document.getElementById('ownerDashboard');
const ownerMaxRegisterWebhookButton=document.getElementById('ownerMaxRegisterWebhookButton');
if(ownerMaxRegisterWebhookButton){
  ownerMaxRegisterWebhookButton.addEventListener('click',async()=>{
    const status=document.getElementById('ownerMaxWebhookStatus');
    if(!ryadomUserSession?.access_token){if(status)status.textContent='Сначала войдите в аккаунт.';return;}
    ownerMaxRegisterWebhookButton.disabled=true;
    ownerMaxRegisterWebhookButton.textContent='Подключаем…';
    if(status){status.style.display='block';status.textContent='Регистрируем защищённый webhook в MAX…';}
    try{
      const response=await fetch(SUPABASE_URL+'/functions/v1/max-webhook-register',{
        method:'POST',
        headers:{apikey:SUPABASE_PUBLISHABLE_KEY,Authorization:'Bearer '+ryadomUserSession.access_token,'Content-Type':'application/json'},
        body:'{}'
      });
      const result=await response.json().catch(()=>({}));
      if(!response.ok||!result.success)throw new Error(result.error||'MAX не подтвердил подключение.');
      if(status)status.textContent='Приём событий MAX активирован. Можно подключать аккаунты владельцев.';
    }catch(error){if(status)status.textContent=error.message||'Не удалось активировать webhook.';}
    finally{ownerMaxRegisterWebhookButton.disabled=false;ownerMaxRegisterWebhookButton.textContent='Повторно активировать приём событий MAX';}
  });
}
const ownerMaxConnectButton = document.getElementById('ownerMaxConnectButton');
if(ownerMaxConnectButton){
  ownerMaxConnectButton.addEventListener('click', async ()=>{
    const status=document.getElementById('ownerMaxConnectStatus');
    if(!ryadomUserSession?.access_token){
      if(status) status.textContent='Сначала войдите в аккаунт РЯДОМ.';
      return;
    }
    const popup=window.open('about:blank','_blank');
    ownerMaxConnectButton.disabled=true;
    ownerMaxConnectButton.textContent='Создаём ссылку…';
    if(status) status.textContent='Готовим безопасное подключение к MAX…';
    try{
      const response=await fetch(SUPABASE_URL+'/functions/v1/max-link-start',{
        method:'POST',
        headers:{apikey:SUPABASE_PUBLISHABLE_KEY,Authorization:'Bearer '+ryadomUserSession.access_token,'Content-Type':'application/json'},
        body:'{}'
      });
      const result=await response.json().catch(()=>({}));
      if(!response.ok || !result.url) throw new Error(result.error||'Не удалось создать ссылку.');
      if(popup) popup.location.href=result.url;
      else window.location.href=result.url;
      if(status) status.textContent='В MAX нажмите «Начать». Ссылка действует 10 минут.';
    }catch(error){
      if(popup) popup.close();
      if(status) status.textContent=error.message||'Ошибка подключения. Попробуйте ещё раз.';
    }finally{
      ownerMaxConnectButton.disabled=false;
      ownerMaxConnectButton.innerHTML='Подключить MAX <span aria-hidden="true">↗</span>';
    }
  });
}
async function loadOwnerDashboard(){
  if(!ryadomUserSession?.user || !ryadomUserSession?.access_token) {
    if(ownerDashboard) ownerDashboard.style.display='none';
    return;
  }
  const token=ryadomUserSession.access_token;
  const status=document.getElementById('ownerDashboardStatus');
  try{
    const profileResponse=await fetch(SUPABASE_URL+'/rest/v1/profiles?select=role,display_name,phone&id=eq.'+encodeURIComponent(ryadomUserSession.user.id),{headers:{apikey:SUPABASE_PUBLISHABLE_KEY,Authorization:'Bearer '+token,'Accept-Profile':'public'}});
    if(!profileResponse.ok) throw new Error('Не удалось загрузить профиль: HTTP '+profileResponse.status);
    const profiles=await profileResponse.json();
    const profile=profiles[0];
    ryadomProfileRole=profile?.role||'user';
    const isOwner=['owner','admin'].includes(ryadomProfileRole);
    if(ownerDashboard) ownerDashboard.style.display=isOwner?'block':'none';
    const maxBotPanel=document.getElementById('ownerMaxBotConnect');if(maxBotPanel)maxBotPanel.style.display=isOwner?'block':'none';if(ownerMaxRegisterWebhookButton){ownerMaxRegisterWebhookButton.style.display=ryadomProfileRole==='admin'?'block':'none';}
    if(!isOwner) return;
    if(status) status.textContent='Загружаем ваши объекты…';
    const ownersResponse=await fetch(SUPABASE_URL+'/rest/v1/ad_owners?select=ad_id'+(ryadomProfileRole==='admin'?'':'&owner_id=eq.'+encodeURIComponent(ryadomUserSession.user.id)),{headers:{apikey:SUPABASE_PUBLISHABLE_KEY,Authorization:'Bearer '+token,'Accept-Profile':'public'}});
    if(!ownersResponse.ok) throw new Error('Не удалось загрузить привязки объектов: HTTP '+ownersResponse.status);
    const links=await ownersResponse.json();
    const ids=links.map(x=>Number(x.ad_id)).filter(Number.isFinite);
    const listings=document.getElementById('ownerListings');
    if(!ids.length){
      if(listings) listings.innerHTML='<p class="note">Пока к вашему аккаунту не привязаны объекты. Их может назначить администрация после проверки объявления.</p>';
      document.getElementById('ownerBookingRequests').innerHTML='<p class="note">Нет объектов — заявок пока нет.</p>';
      if(status) status.textContent='Объектов в кабинете: 0';
      return;
    }
    const inFilter='in.('+ids.join(',')+')';
    const adsResponse=await fetch(SUPABASE_URL+'/rest/v1/ads?select=id,title,category,price,address,is_active,moderation_status&id=in.('+ids.join(',')+')',{headers:{apikey:SUPABASE_PUBLISHABLE_KEY,Authorization:'Bearer '+token,'Accept-Profile':'public'}});
    if(!adsResponse.ok) throw new Error('Не удалось загрузить объекты: HTTP '+adsResponse.status);
    const ads=await adsResponse.json();
    if(listings) listings.innerHTML=ads.length?ads.map(ad=>'<article class="admin-item"><strong>'+esc(ad.title||'Без названия')+'</strong><p>'+esc(ad.category||'')+' · '+esc(ad.price||'Цена не указана')+'</p><p>'+esc(ad.address||'Адрес не указан')+'</p><p class="note">'+(ad.is_active?'Опубликовано':esc(ad.moderation_status||'На проверке'))+'</p></article>').join(''):'<p class="note">Объявления не найдены.</p>';
    if(status) status.textContent='Ваших объектов: '+ads.length;
  }catch(error){if(status)status.textContent=error.message||'Не удалось загрузить кабинет владельца.';}
}

function openMyAdEditor(id,details){
  let modal=document.getElementById('myAdEditModal');
  if(!modal){
    modal=document.createElement('div');
    modal.id='myAdEditModal';
    modal.className='modal-overlay';
    modal.innerHTML='<section class="panel" role="dialog" aria-modal="true" aria-labelledby="myAdEditTitle" style="width:min(100%,520px);max-height:88vh;overflow:auto;margin:auto"><div style="display:flex;align-items:center;justify-content:space-between;gap:12px"><h2 id="myAdEditTitle" style="margin:0">Редактировать объявление</h2><button type="button" class="secondary" id="myAdEditClose" aria-label="Закрыть">✕</button></div><form id="myAdEditForm" style="display:grid;gap:12px;margin-top:16px"><label>Название<input id="myAdEditName" name="title" type="text" minlength="4" maxlength="120" required style="width:100%;margin-top:6px"></label><label>Описание<textarea id="myAdEditDescription" name="description" rows="5" maxlength="5000" style="width:100%;margin-top:6px;resize:vertical"></textarea></label><label>Цена<input id="myAdEditPrice" name="price" type="text" maxlength="80" style="width:100%;margin-top:6px"></label><div><strong>Фотографии объявления</strong><div id="myAdEditPhotos" style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:9px 0"></div><label>Добавить фотографии<input id="myAdEditPhotoInput" type="file" accept="image/jpeg,image/png,image/webp" multiple style="display:block;width:100%;margin-top:6px"></label><small id="myAdEditPhotoHint" class="note">Существующие фотографии сохранятся. Можно добавить ещё, всего до 10. JPG, PNG или WebP, до 5 МБ каждая.</small></div><p class="note" style="margin:0">После сохранения объявление снова поступит на проверку модератору.</p><p id="myAdEditStatus" class="note" aria-live="polite"></p><div class="button-row"><button type="submit" class="primary" id="myAdEditSave">Сохранить изменения</button><button type="button" class="secondary" id="myAdEditCancel">Отмена</button></div></form></section>';
    document.body.appendChild(modal);
    const close=()=>{modal.style.display='none';};
    modal.addEventListener('click',e=>{if(e.target===modal)close();});
    modal.querySelector('#myAdEditClose').addEventListener('click',close);
    modal.querySelector('#myAdEditCancel').addEventListener('click',close);
    modal.querySelector('#myAdEditPhotoInput').addEventListener('change',()=>{
      const files=Array.from(modal.querySelector('#myAdEditPhotoInput').files||[]);
      const hint=modal.querySelector('#myAdEditPhotoHint');
      const current=Array.isArray(modal._existingPhotoUrls)?modal._existingPhotoUrls.length:0;
      if(current+files.length>10){hint.textContent='Всего может быть не более 10 фотографий. Выбрано лишнее — уменьшите количество.';return;}
      const invalid=files.find(file=>!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5*1024*1024);
      if(invalid){hint.textContent='Подходят JPG, PNG или WebP размером до 5 МБ каждый.';return;}
      hint.textContent=files.length?'Добавлено новых фотографий: '+files.length+'. Старые фото сохранятся.':'Можно добавить фотографии, всего до 10.';
    });
    modal.querySelector('#myAdEditForm').addEventListener('submit',async e=>{
      e.preventDefault();
      const save=modal.querySelector('#myAdEditSave'),status=modal.querySelector('#myAdEditStatus');
      const title=modal.querySelector('#myAdEditName').value.trim();
      const description=modal.querySelector('#myAdEditDescription').value.trim();
      const price=modal.querySelector('#myAdEditPrice').value.trim();
      const files=Array.from(modal.querySelector('#myAdEditPhotoInput').files||[]);
      const existing=Array.isArray(modal._existingPhotoUrls)?modal._existingPhotoUrls:[];
      if(title.length<4){status.textContent='Название должно содержать не менее 4 символов.';return;}
      if(existing.length+files.length>10){status.textContent='Всего можно разместить не более 10 фотографий.';return;}
      const invalid=files.find(file=>!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5*1024*1024);
      if(invalid){status.textContent='Проверьте формат и размер новых фотографий: JPG, PNG или WebP, до 5 МБ.';return;}
      if(!ryadomUserSession?.user?.id||!ryadomUserSession?.access_token){status.textContent='Сессия завершена. Войдите снова.';return;}
      save.disabled=true;status.textContent='Сохраняем изменения…';
      try{
        const added=[];
        for(let index=0;index<files.length;index++){
          const file=files[index];
          const ext=file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg';
          const isRealty=/недвиж/i.test(String(modal.dataset.category||''));
          let uploadPhoto=file;
          if(isRealty){
            if(typeof inspectRealtyPhoto==='function'){const note=await inspectRealtyPhoto(file);if(note)status.textContent='Проверка фото: '+note;}
            if(typeof addRyadomWatermark==='function')uploadPhoto=await addRyadomWatermark(file);
          }
          const filePath='users/'+ryadomUserSession.user.id+'/ads/'+Date.now()+'-edit-'+index+'-'+Math.random().toString(36).slice(2)+'.'+ext;
          const upload=await fetch(SUPABASE_URL+'/storage/v1/object/ad-photos/'+filePath,{method:'POST',headers:{apikey:SUPABASE_PUBLISHABLE_KEY,Authorization:'Bearer '+ryadomUserSession.access_token,'Content-Type':file.type,'x-upsert':'false'},body:uploadPhoto});
          if(!upload.ok)throw new Error('Не удалось загрузить фото «'+file.name+'»: '+await upload.text());
          added.push(SUPABASE_URL+'/storage/v1/object/public/ad-photos/'+filePath);
        }
        const allPhotos=existing.concat(added);
        const response=await fetch(TABLE_URL+'?id=eq.'+encodeURIComponent(modal.dataset.adId)+'&user_id=eq.'+encodeURIComponent(ryadomUserSession.user.id),{method:'PATCH',headers:{apikey:SUPABASE_PUBLISHABLE_KEY,Authorization:'Bearer '+ryadomUserSession.access_token,'Content-Type':'application/json',Prefer:'return=minimal'},body:JSON.stringify({title,description:description||null,price:price||null,image_url:allPhotos[0]||null,image_urls:allPhotos})});
        if(!response.ok)throw new Error('Фото загружены, но не удалось сохранить объявление: '+await response.text());
        status.textContent='Сохранено. Объявление отправлено на повторную модерацию.';
        await loadMyAds();
        setTimeout(close,900);
      }catch(error){status.textContent=error.message||'Ошибка сохранения.';}
      finally{save.disabled=false;}
    });
  }
  modal.dataset.adId=id;
  modal.dataset.category=details.category||'';
  modal.querySelector('#myAdEditName').value=details.title||'';
  modal.querySelector('#myAdEditDescription').value=details.description||'';
  modal.querySelector('#myAdEditPrice').value=details.price||'';
  const existing=Array.isArray(details.image_urls)?details.image_urls.filter(url=>/^https?:\/\//i.test(String(url))):(details.image_url? [details.image_url]:[]);
  modal._existingPhotoUrls=existing.slice(0,10);
  const gallery=modal.querySelector('#myAdEditPhotos');
  gallery.innerHTML='';
  if(modal._existingPhotoUrls.length){
    modal._existingPhotoUrls.forEach((url,index)=>{const img=document.createElement('img');img.src=url;img.alt='Фото объявления '+(index+1);img.style.cssText='width:100%;height:90px;object-fit:cover;border-radius:9px';gallery.appendChild(img);});
  }else{gallery.textContent='Фотографии пока не добавлены.';}
  modal.querySelector('#myAdEditPhotoInput').value='';
  modal.querySelector('#myAdEditPhotoHint').textContent='Существующие фотографии сохранятся. Можно добавить ещё '+(10-modal._existingPhotoUrls.length)+', всего до 10.';
  modal.querySelector('#myAdEditStatus').textContent='';
  modal.style.display='flex';
}
async function loadMyAds(){
  const status=document.getElementById('myAdsStatus');
  const list=document.getElementById('myAdsList');
  if(!status||!list) return;
  if(!ryadomUserSession?.user?.id||!ryadomUserSession?.access_token){
    status.textContent='Войдите в аккаунт, чтобы видеть свои объявления.';
    list.innerHTML='';
    return;
  }
  status.textContent='Загружаем ваши объявления…';
  try{
    const url=TABLE_URL+'?select=id,title,category,subcategory,price,created_at,is_active,moderation_status,review_note&user_id=eq.'+encodeURIComponent(ryadomUserSession.user.id)+'&order=created_at.desc';
    const response=await fetch(url,{headers:{apikey:SUPABASE_PUBLISHABLE_KEY,Authorization:'Bearer '+ryadomUserSession.access_token,'Accept-Profile':'public'}});
    if(!response.ok) throw new Error('HTTP '+response.status+': '+await response.text());
    const ads=await response.json();
    const statusNames={pending:'На проверке',approved:'Опубликовано',rejected:'Отклонено'};
    const statusColors={pending:'#8a6a22',approved:'#28734d',rejected:'#b34242'};
    list.innerHTML=ads.length?ads.map(ad=>{
      const state=ad.moderation_status|| (ad.is_active?'approved':'pending');
      const label=statusNames[state]||'На модерации';
      return '<article class="admin-item" data-my-ad="'+ad.id+'" style="margin-top:10px"><strong>'+esc(ad.title||'Без названия')+'</strong><p>'+esc(ad.category||'')+(ad.subcategory?' · '+esc(ad.subcategory):'')+' · '+esc(ad.price||'Цена не указана')+'</p><p style="font-weight:800;color:'+statusColors[state]+'">Статус: '+label+'</p>'+(ad.review_note?'<p class="note">Комментарий: '+esc(ad.review_note)+'</p>':'')+'<p class="note">Добавлено: '+new Date(ad.created_at).toLocaleDateString('ru-RU')+'</p><div class="button-row"><button type="button" class="secondary" data-my-ad-edit="'+ad.id+'">Редактировать</button><button type="button" class="secondary" data-my-ad-delete="'+ad.id+'">Удалить</button></div></article>';
    }).join(''):'<p class="note">У вас пока нет объявлений. Нажмите «Добавить объявление», чтобы разместить первое.</p>';
    status.textContent='Всего объявлений: '+ads.length;
  }catch(error){
    status.textContent='Не удалось загрузить объявления: '+(error.message||'ошибка запроса');
  }
}
document.getElementById('refreshMyAdsButton')?.addEventListener('click',loadMyAds);
document.getElementById('myAdsList')?.addEventListener('click',async event=>{
  const edit=event.target.closest('[data-my-ad-edit]');
  const remove=event.target.closest('[data-my-ad-delete]');
  const button=edit||remove;
  if(!button||!ryadomUserSession?.access_token) return;
  const id=button.dataset.myAdEdit||button.dataset.myAdDelete;
  const card=button.closest('[data-my-ad]');
  if(!id||!card) return;
  button.disabled=true;
  try{
    if(remove){
      if(!confirm('Удалить это объявление? Восстановить его будет нельзя.')){button.disabled=false;return;}
      const response=await fetch(TABLE_URL+'?id=eq.'+encodeURIComponent(id)+'&user_id=eq.'+encodeURIComponent(ryadomUserSession.user.id),{method:'DELETE',headers:{apikey:SUPABASE_PUBLISHABLE_KEY,Authorization:'Bearer '+ryadomUserSession.access_token,Prefer:'return=minimal'}});
      if(!response.ok) throw new Error('Не удалось удалить объявление: '+await response.text());
      await loadMyAds();
      return;
    }
    const detailResponse=await fetch(TABLE_URL+'?select=title,description,price,category,image_url,image_urls&id=eq.'+encodeURIComponent(id)+'&user_id=eq.'+encodeURIComponent(ryadomUserSession.user.id),{headers:{apikey:SUPABASE_PUBLISHABLE_KEY,Authorization:'Bearer '+ryadomUserSession.access_token,'Accept-Profile':'public'}});
    if(!detailResponse.ok) throw new Error('Не удалось загрузить объявление: '+await detailResponse.text());
    const details=(await detailResponse.json())[0];
    if(!details) throw new Error('Объявление не найдено.');
    openMyAdEditor(id,details);
    button.disabled=false;
    return;
  }catch(error){alert(error.message||'Не удалось выполнить действие.');button.disabled=false;}
});
function renderUserAuth(session){
  ryadomUserSession = session || null;
  ryadomProfileRole=null;
  setTimeout(loadOwnerDashboard,0);
  setTimeout(loadMyAds,0);
  const panel = document.getElementById('userAuthPanel');
  const profileName = document.querySelector('.profile-name');
  const profileStatus = document.querySelector('.profile-status');
  const profileIntro = document.querySelector('.profile-intro');
  if(!panel || !userAuthStatus) return;
  if(ryadomUserSession?.user){
    const email = ryadomUserSession.user.email || 'Пользователь';
    userAuthStatus.textContent = 'Вы вошли как ' + email + '. Фотографии можно загружать к объявлениям.';
    if(userAuthForm) userAuthForm.style.display = 'none';
    if(userSignOutButton) userSignOutButton.style.display = 'inline-block';
    if(infoNotificationsEnabled)infoNotificationsEnabled.disabled=false;
    if(profileName) profileName.textContent = email;
    if(profileStatus) profileStatus.textContent = 'Аккаунт подтверждён';
    if(profileIntro) profileIntro.textContent = 'Вы вошли в аккаунт РЯДОМ. Теперь можно размещать объявления и управлять ими.';
    if(pendingAddStart){
      pendingAddStart=false;
      const requestedCategory=pendingAddCategory;
      pendingAddCategory='';
      openAdd(requestedCategory);
      const notice=document.getElementById('addAuthReturnNotice');
      if(notice){notice.style.display='block';notice.textContent='Вы вошли в аккаунт. Выбранный раздел сохранён — заполните форму и отправьте объявление на проверку.';}
      setTimeout(()=>document.getElementById('addForm')?.scrollIntoView({behavior:'smooth',block:'start'}),120);
    }
    if(pendingAddAuth){
      pendingAddAuth=false;
      navigate('add',document.querySelector('[data-view="add"]'));
      const notice=document.getElementById('addAuthReturnNotice');
      if(notice){notice.style.display='block';notice.textContent='Вы вошли в аккаунт. Ваша заполненная форма сохранена — проверьте её и отправьте объявление.';}
      setTimeout(()=>document.getElementById('addForm')?.scrollIntoView({behavior:'smooth',block:'start'}),120);
    }
  } else {
    userAuthStatus.textContent = 'Войдите или зарегистрируйтесь, чтобы загружать фотографии к объявлениям.';
    if(userAuthForm) userAuthForm.style.display = 'grid';
    if(userSignOutButton) userSignOutButton.style.display = 'none';
    if(infoNotificationsEnabled){infoNotificationsEnabled.checked=false;infoNotificationsEnabled.disabled=true;}
    if(infoPreferenceStatus)infoPreferenceStatus.textContent='Войдите в аккаунт, чтобы настроить подписку. По умолчанию она выключена.';
    if(profileName) profileName.textContent = 'Гость';
    if(profileStatus) profileStatus.textContent = 'Без регистрации';
    if(profileIntro) profileIntro.textContent = 'Сейчас вы просматриваете «РЯДОМ» без входа в аккаунт. Основные разделы сервиса доступны для знакомства.';
  }
}
if(ryadomAuthClient){
  ryadomAuthClient.auth.onAuthStateChange((event,session)=>{
    setTimeout(loadUserSupport,0);
    if(event==='PASSWORD_RECOVERY'){
      passwordRecoveryMode = true;
      renderUserAuth(session);
      if(userAuthForm) userAuthForm.style.display='none';
      const resetForm=document.getElementById('userPasswordResetForm');
      if(resetForm) resetForm.style.display='grid';
      userAuthStatus.textContent='Ссылка подтверждена. Введите новый пароль и нажмите «Сохранить новый пароль».';
      return;
    }
    renderUserAuth(session);
  });
  ryadomAuthClient.auth.getSession().then(({data,error})=>{
    setTimeout(loadUserSupport,0);
    if(error) userAuthStatus.textContent = 'Не удалось проверить вход: ' + error.message;
    if(!passwordRecoveryMode) renderUserAuth(data?.session || null);
  });
} else if(userAuthStatus){
  userAuthStatus.textContent = 'Не удалось загрузить модуль авторизации. Обновите страницу и попробуйте снова.';
}
userAuthForm?.addEventListener('submit',async event=>{
  event.preventDefault();
  if(!ryadomAuthClient){userAuthStatus.textContent='Авторизация временно недоступна.';return;}
  const email=document.getElementById('userAuthEmail').value.trim();
  const password=document.getElementById('userAuthPassword').value;
  userAuthStatus.textContent='Выполняем вход…';
  userSignInButton.disabled=true;
  userSignUpButton.disabled=true;
  try{
    const {data,error}=await ryadomAuthClient.auth.signInWithPassword({email,password});
    if(error) throw error;
    renderUserAuth(data.session);
  }catch(error){userAuthStatus.textContent=error.message || 'Не удалось войти.';}
  finally{userSignInButton.disabled=false;userSignUpButton.disabled=false;}
});
userSignUpButton?.addEventListener('click',async()=>{
  if(!ryadomAuthClient){userAuthStatus.textContent='Авторизация временно недоступна.';return;}
  const email=document.getElementById('userAuthEmail').value.trim();
  const password=document.getElementById('userAuthPassword').value;
  if(!email || password.length<8){userAuthStatus.textContent='Укажите email и пароль не короче 8 символов.';return;}
  userAuthStatus.textContent='Создаём аккаунт…';
  userSignInButton.disabled=true;
  userSignUpButton.disabled=true;
  try{
    const {data,error}=await ryadomAuthClient.auth.signUp({email,password,options:{emailRedirectTo:'https://ryadomonline.ru/'}});
    if(error) throw error;
    if(data.session) renderUserAuth(data.session);
    else userAuthStatus.textContent='Аккаунт создан. Проверьте почту, подтвердите email по ссылке, затем вернитесь на сайт и войдите.';
  }catch(error){userAuthStatus.textContent=error.message || 'Не удалось создать аккаунт.';}
  finally{userSignInButton.disabled=false;userSignUpButton.disabled=false;}
});
const userResetRequestButton=document.getElementById('userResetRequestButton');
const userPasswordResetForm=document.getElementById('userPasswordResetForm');
userResetRequestButton?.addEventListener('click',async()=>{
  if(!ryadomAuthClient){userAuthStatus.textContent='Авторизация временно недоступна.';return;}
  const email=document.getElementById('userAuthEmail').value.trim();
  if(!email){userAuthStatus.textContent='Сначала укажите email в поле выше.';document.getElementById('userAuthEmail').focus();return;}
  userResetRequestButton.disabled=true;
  userAuthStatus.textContent='Отправляем письмо для восстановления пароля…';
  try{
    const {error}=await ryadomAuthClient.auth.resetPasswordForEmail(email,{redirectTo:'https://ryadomonline.ru/'});
    if(error) throw error;
    userAuthStatus.textContent='Если аккаунт с таким email существует, письмо для восстановления отправлено. Проверьте входящие и папку «Спам».';
  }catch(error){userAuthStatus.textContent=error.message||'Не удалось отправить письмо.';}
  finally{userResetRequestButton.disabled=false;}
});
userPasswordResetForm?.addEventListener('submit',async event=>{
  event.preventDefault();
  if(!ryadomAuthClient)return;
  const password=document.getElementById('userNewPassword').value;
  if(password.length<8){userAuthStatus.textContent='Пароль должен содержать не менее 8 символов.';return;}
  const submit=userPasswordResetForm.querySelector('button[type="submit"]');
  submit.disabled=true;
  userAuthStatus.textContent='Сохраняем новый пароль…';
  try{
    const {data:sessionData,error:sessionError}=await ryadomAuthClient.auth.getSession();
    if(sessionError) throw sessionError;
    if(!sessionData?.session){
      throw new Error('Ссылка восстановления не активна или устарела. Запросите новое письмо и откройте самую свежую ссылку.');
    }
    const {data,error}=await ryadomAuthClient.auth.updateUser({password});
    if(error) throw error;
    passwordRecoveryMode=false;
    userPasswordResetForm.style.display='none';
    document.getElementById('userNewPassword').value='';
    userAuthStatus.textContent='Пароль успешно изменён. Теперь можно войти в аккаунт.';
    renderUserAuth(data?.user ? (await ryadomAuthClient.auth.getSession()).data.session : sessionData.session);
  }catch(error){userAuthStatus.textContent=error.message||'Не удалось изменить пароль.';}
  finally{submit.disabled=false;}
});
userSignOutButton?.addEventListener('click',async()=>{
  if(!ryadomAuthClient)return;
  userAuthStatus.textContent='Выходим…';
  const {error}=await ryadomAuthClient.auth.signOut();
  if(error) userAuthStatus.textContent='Не удалось выйти: '+error.message;
  else renderUserAuth(null);
});

/* Обращения и уведомления пользователя */
const supportForm=document.getElementById('supportForm');
const supportStatus=document.getElementById('supportStatus');
const supportThreads=document.getElementById('supportThreads');
const userNotifications=document.getElementById('userNotifications');
const infoNotificationsEnabled=document.getElementById('infoNotificationsEnabled');
const infoPreferenceStatus=document.getElementById('infoPreferenceStatus');
const supportCategoryNames={site_issue:'Проблема на сайте',ad:'Объявление',real_estate:'Недвижимость',suggestion:'Предложение',other:'Другое'};
async function loadUserSupport(){
  if(!ryadomAuthClient||!ryadomUserSession?.user){
    if(supportThreads)supportThreads.innerHTML='<p class="note">Войдите в аккаунт, чтобы пользоваться обращениями.</p>';
    if(userNotifications)userNotifications.innerHTML='<p class="note">Войдите в аккаунт, чтобы видеть уведомления.</p>';
    if(infoNotificationsEnabled){infoNotificationsEnabled.checked=false;infoNotificationsEnabled.disabled=true;}
    if(infoPreferenceStatus)infoPreferenceStatus.textContent='Войдите в аккаунт, чтобы настроить подписку. По умолчанию она выключена.';
    return;
  }
  if(supportThreads)supportThreads.innerHTML='<p class="note">Загружаем обращения…</p>';
  if(userNotifications)userNotifications.innerHTML='<p class="note">Загружаем уведомления…</p>';
  try{
    const uid=ryadomUserSession.user.id;
    const {data:threads,error:threadError}=await ryadomAuthClient.from('support_threads').select('id,subject,category,status,created_at,updated_at').eq('user_id',uid).order('updated_at',{ascending:false});
    if(threadError)throw threadError;
    if(supportThreads){
      if(!threads?.length)supportThreads.innerHTML='<p class="note">Пока обращений нет.</p>';
      else{
        const blocks=[];
        for(const t of threads){
          const {data:messages,error:messageError}=await ryadomAuthClient.from('support_messages').select('id,sender_id,body,created_at').eq('thread_id',t.id).order('created_at',{ascending:true});
          if(messageError)throw messageError;
          blocks.push('<article class="admin-item" style="margin-top:10px"><strong>'+esc(t.subject)+'</strong><p class="note">'+esc(supportCategoryNames[t.category]||'Другое')+' · '+(t.status==='closed'?'Закрыто':t.status==='in_progress'?'В работе':'Открыто')+'</p>'+
            (messages||[]).map(m=>'<div style="padding:9px;margin:7px 0;border-radius:10px;background:'+(m.sender_id===uid?'#f1edfb':'#eef7f5')+'"><small><b>'+(m.sender_id===uid?'Вы':'Администрация')+'</b> · '+esc(new Date(m.created_at).toLocaleString('ru-RU'))+'</small><p style="white-space:pre-wrap;margin:5px 0">'+esc(m.body)+'</p></div>').join('')+
            (t.status!=='closed'?'<form class="support-reply-form" data-thread-id="'+esc(t.id)+'" style="display:grid;gap:7px;margin-top:8px"><textarea name="body" maxlength="5000" required rows="2" placeholder="Ваш ответ"></textarea><button class="secondary" type="submit">Отправить ответ</button></form>':'')+'</article>');
        }
        supportThreads.innerHTML=blocks.join('');
      }
    }
    const {data:notices,error:noticeError}=await ryadomAuthClient.from('user_notifications').select('id,notification_type,title,body,read_at,created_at').eq('user_id',uid).order('created_at',{ascending:false}).limit(30);
    if(noticeError)throw noticeError;
    if(userNotifications)userNotifications.innerHTML=notices?.length?notices.map(n=>'<article style="padding:10px 0;border-bottom:1px solid #eeeaf4"><b>'+esc(n.title)+'</b><p style="margin:5px 0;white-space:pre-wrap">'+esc(n.body)+'</p><small class="note">'+esc(new Date(n.created_at).toLocaleString('ru-RU'))+(n.read_at?' · Прочитано':' · Новое')+'</small>'+(n.read_at?'':' <button class="secondary notification-read" type="button" data-notification-id="'+esc(n.id)+'">Прочитано</button>')+'</article>').join(''):'<p class="note">Новых уведомлений пока нет.</p>';
    const {data:preference,error:preferenceError}=await ryadomAuthClient.from('user_notification_preferences').select('info_enabled').eq('user_id',uid).maybeSingle();
    if(preferenceError)throw preferenceError;
    if(infoNotificationsEnabled){infoNotificationsEnabled.checked=!!preference?.info_enabled;infoNotificationsEnabled.disabled=false;}
    if(infoPreferenceStatus)infoPreferenceStatus.textContent=preference?.info_enabled?'Подписка включена. Её можно отключить в любой момент.':'Подписка выключена. Включите её, если хотите получать новости и обновления.';
  }catch(error){
    if(supportStatus)supportStatus.textContent='Не удалось загрузить данные: '+(error.message||error);
  }
}
supportForm?.addEventListener('submit',async event=>{
  event.preventDefault();
  if(!ryadomUserSession?.user){supportStatus.textContent='Сначала войдите в аккаунт.';return;}
  const button=document.getElementById('supportSubmit');button.disabled=true;supportStatus.textContent='Отправляем обращение…';
  try{
    const {data:thread,error:threadError}=await ryadomAuthClient.from('support_threads').insert({user_id:ryadomUserSession.user.id,subject:document.getElementById('supportSubject').value.trim(),category:document.getElementById('supportCategory').value}).select('id').single();
    if(threadError)throw threadError;
    const {error:messageError}=await ryadomAuthClient.from('support_messages').insert({thread_id:thread.id,sender_id:ryadomUserSession.user.id,body:document.getElementById('supportBody').value.trim()});
    if(messageError)throw messageError;
    supportForm.reset();supportStatus.textContent='Обращение отправлено. Ответ появится в этом разделе.';await loadUserSupport();
  }catch(error){supportStatus.textContent='Не удалось отправить обращение: '+(error.message||error);}
  finally{button.disabled=false;}
});
supportThreads?.addEventListener('submit',async event=>{
  const form=event.target.closest('.support-reply-form');if(!form)return;event.preventDefault();
  const button=form.querySelector('button');button.disabled=true;
  try{
    const {error}=await ryadomAuthClient.from('support_messages').insert({thread_id:form.dataset.threadId,sender_id:ryadomUserSession.user.id,body:form.elements.body.value.trim()});
    if(error)throw error;await loadUserSupport();
  }catch(error){supportStatus.textContent='Не удалось отправить ответ: '+(error.message||error);button.disabled=false;}
});
infoNotificationsEnabled?.addEventListener('change',async()=>{
  if(!ryadomUserSession?.user){infoNotificationsEnabled.checked=false;infoPreferenceStatus.textContent='Сначала войдите в аккаунт.';return;}
  infoNotificationsEnabled.disabled=true;
  const enabled=infoNotificationsEnabled.checked;
  try{
    const {error}=await ryadomAuthClient.from('user_notification_preferences').upsert({user_id:ryadomUserSession.user.id,info_enabled:enabled,updated_at:new Date().toISOString()},{onConflict:'user_id'});
    if(error)throw error;
    if(infoPreferenceStatus)infoPreferenceStatus.textContent=enabled?'Подписка включена. Её можно отключить в любой момент.':'Подписка отключена.';
  }catch(error){
    infoNotificationsEnabled.checked=!enabled;
    if(infoPreferenceStatus)infoPreferenceStatus.textContent='Не удалось сохранить настройку: '+error.message;
  }finally{infoNotificationsEnabled.disabled=false;}
});
userNotifications?.addEventListener('click',async event=>{
  const button=event.target.closest('.notification-read');if(!button)return;button.disabled=true;
  try{
    const {error}=await ryadomAuthClient.from('user_notifications').update({read_at:new Date().toISOString()}).eq('id',button.dataset.notificationId).eq('user_id',ryadomUserSession.user.id);
    if(error)throw error;await loadUserSupport();
  }catch(error){button.disabled=false;if(supportStatus)supportStatus.textContent='Не удалось отметить уведомление: '+error.message;}
});
const TABLE_URL = `${SUPABASE_URL}/rest/v1/ads`;
  const PLACES_URL = `${SUPABASE_URL}/rest/v1/places`;
const samples = []; // Демонстрационные объявления отключены: показываем только реальные публикации.
let liveItems = [];
let livePlaces = [];
let loadedPlaceType = '';
let currentCategory = 'Все объявления';

function toggleNotifications(force){
  const panel=document.getElementById('notificationPanel');
  const button=document.getElementById('notificationBell');
  if(!panel||!button) return;
  const open=typeof force==='boolean'?force:panel.hidden;
  panel.hidden=!open;
  button.setAttribute('aria-expanded',String(open));
}
document.addEventListener('click',event=>{
  const panel=document.getElementById('notificationPanel');
  const button=document.getElementById('notificationBell');
  if(panel&&!panel.hidden&&!panel.contains(event.target)&&!button?.contains(event.target)) toggleNotifications(false);
});
function esc(value){
  return String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function websiteLink(value, label='Сайт организации'){
  if(!value) return '';
  try{
    const url = new URL(String(value).trim());
    if(!['http:','https:'].includes(url.protocol)) return '';
    return `<p><a href="${esc(url.href)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a></p>`;
  }catch(error){
    return '';
  }
}
const FAVORITES_KEY = 'ryadom_favorites_v1';
function readFavorites(){
  try { const value=JSON.parse(localStorage.getItem(FAVORITES_KEY)||'[]'); return Array.isArray(value)?value:[]; }
  catch(error){ return []; }
}
function isFavorite(id){ return readFavorites().includes(String(id)); }
function toggleFavorite(id, event){
  if(event){ event.preventDefault(); event.stopPropagation(); }
  const key=String(id), saved=readFavorites();
  const next=saved.includes(key)?saved.filter(x=>x!==key):[...saved,key];
  try { localStorage.setItem(FAVORITES_KEY,JSON.stringify(next)); }
  catch(error){ alert('Не удалось сохранить избранное на этом устройстве.'); return; }
  document.querySelectorAll('.favorite-toggle[data-favorite-id]').forEach(button=>{
    if(button.dataset.favoriteId===key){
      const active=next.includes(key);
      button.classList.toggle('is-saved',active);
      button.setAttribute('aria-pressed',String(active));
      button.setAttribute('aria-label',active?'Убрать из избранного':'Добавить в избранное');
      button.textContent=active?'♥':'♡';
    }
  });
  if(document.getElementById('favorites')?.classList.contains('active')) renderFavorites();
}
function renderFavorites(){
  const target=document.getElementById('favoriteListings');
  if(!target) return;
  const ids=readFavorites();
  const items=allItems().filter(item=>ids.includes(String(item.id)));
  target.innerHTML=items.length?items.map(card).join(''):'<div class="favorite-empty"><span>♡</span><b>Пока ничего не сохранено</b>Нажмите на сердечко в объявлении, чтобы добавить его сюда.</div>';
  bindAdCards(target);
}
function card(x){
  const itemId = String(x.id || '');
  const category = x.cat || x.category || 'Объявление';
  const value = String(category).toLowerCase();
  const isRealty = /недвиж|аренд/.test(value);
  const isService = /услуг|мастер/.test(value);
  const kind = isRealty ? 'realty' : isService ? 'service' : 'notice';
  // В карточках используем только фотографии, загруженные автором объявления.
  const photos = Array.isArray(x.image_urls) ? x.image_urls.filter(Boolean) : [];
  const cardPhoto = x.image_url || photos[0] || '';
  const photo = cardPhoto
    ? `<img class="ad-photo" src="${esc(cardPhoto)}" alt="${esc(x.title)}" loading="lazy" decoding="async">`
    : `<div class="ad-photo-placeholder"><span>${isRealty ? '⌂' : isService ? '⚒' : '▧'}</span><small>Фото не добавлено</small></div>`;
  const specs = isRealty && (x.property_type || x.deal_type || x.rooms || x.area)
    ? `<div class="realty-specs">${x.property_type ? `<span>🏠 ${esc(x.property_type)}</span>` : ''}${x.deal_type ? `<span>${x.deal_type === 'Долгосрочная аренда' ? '🔑 Долгосрочная аренда' : '🏠 Продажа'}</span>` : ''}${x.rooms ? `<span>▦ ${esc(x.rooms)} комн.</span>` : ''}${x.area ? `<span>▱ ${esc(String(x.area).replace('.',','))} м²</span>` : ''}${x.seller_type ? `<span>${x.seller_type === 'Агентство' ? '🏢 Агентство' : '👤 Собственник'}</span>` : ''}</div>`
    : '';
  const description = !isRealty ? `<p>${esc(x.desc || x.description || '')}</p>` : '';
  const address = x.address || x.city || 'Подольск';
  return `<article class="premium-card ad-card ad-photo-card ad-${kind}" data-ad-id="${esc(itemId)}" tabindex="0" role="button" aria-label="Подробнее: ${esc(x.title)}">
    <button type="button" class="favorite-toggle${isFavorite(itemId)?' is-saved':''}" data-favorite-id="${esc(itemId)}" aria-label="${isFavorite(itemId)?'Убрать из избранного':'Добавить в избранное'}" aria-pressed="${isFavorite(itemId)}" onclick="toggleFavorite('${esc(itemId)}',event)">${isFavorite(itemId)?'♥':'♡'}</button>
    ${photo}
    <div class="premium-content">
      <div class="premium-kicker">${esc(category)} · 📍 ${esc(x.city || 'Подольск')}</div>
      <div class="ad-photo-price">${esc(x.price || 'Цена не указана')}</div>
      <h3>${esc(x.title)}</h3>
      ${specs}
      ${description}
      <p class="premium-address">⌖ ${esc(address)}</p>
      <span class="premium-more">Подробнее <b>→</b></span>
    </div>
  </article>`;
}
function bindAdCards(root){
  if(!root) return;
  root.querySelectorAll('.ad-card .ad-photo').forEach(photo=>{
    photo.addEventListener('error',()=>{
      const fallback=document.createElement('div');
      fallback.className='ad-photo-placeholder';
      fallback.innerHTML='<span aria-hidden="true">▧</span><small>Фото не загрузилось</small>';
      photo.replaceWith(fallback);
    },{once:true});
  });
  root.querySelectorAll('.ad-card[data-ad-id]').forEach(cardElement=>{
    if(cardElement.dataset.bound === 'true') return;
    cardElement.dataset.bound = 'true';
    cardElement.addEventListener('click',()=>openAd(cardElement.dataset.adId));
    cardElement.addEventListener('keydown',event=>{
      if(event.key==='Enter' || event.key===' '){
        event.preventDefault();
        openAd(cardElement.dataset.adId);
      }
    });
  });
}
function allItems(){ return [...samples, ...liveItems]; }
function renderHome(){
  const items = allItems().slice(0,3);
  const section = document.getElementById('homeLatestSection');
  const list = document.getElementById('homeListings');
  if(section) section.style.display = items.length ? '' : 'none';
  if(list){ list.innerHTML = items.map(card).join(''); bindAdCards(list); }
}
function normalizePlaceFilter(value){
  return String(value||'').normalize('NFKC').replace(/[\\s\\u00a0]+/g,' ').trim().toLocaleLowerCase('ru');
}
function canonicalPlaceCategory(value){
  const v=normalizePlaceFilter(value);
  if(!v) return 'Другое';
  if(/автосервис|автоцентр|автомастер/.test(v)) return 'Автосервис';
  if(/детск.*товар|товар.*дет/.test(v)) return 'Детские товары';
  // Сначала медицина: «детская поликлиника» не должна попадать в детские центры.
  if(/мед|больниц|поликлиник|стомат|врач|клиник/.test(v)) return 'Медицина';
  if(/дет|игров|детск.*отдых/.test(v)) return 'Детские центры';
  if(/кафе|кофейн|ресторан|пекарн/.test(v)) return 'Кафе и кофейни';
  // Развлекательные площадки отделяем от спортивных секций.
  if(/развлеч/.test(v)) return 'Развлечения';
  if(/спорт|фитнес/.test(v)) return 'Спорт и отдых';
  if(/красот|салон/.test(v)) return 'Салоны красоты';
  if(/торгов|магазин|тц/.test(v)) return 'Магазины и торговые центры';
  return 'Другое';
}
function applyPlaceSearch(){
  const query=normalizePlaceFilter(document.getElementById('search')?.value);
  const city=normalizePlaceFilter(document.getElementById('placesCityFilter')?.value);
  const category=normalizePlaceFilter(document.getElementById('placesCategoryFilter')?.value);
  const cards=[...document.querySelectorAll('#placesListings .place-card')];
  let visible=0;
  cards.forEach(card=>{
    const haystack=normalizePlaceFilter(card.dataset.search||card.textContent);
    const cardCity=normalizePlaceFilter(card.dataset.city||card.querySelector('.premium-kicker')?.textContent);
    const cardCategory=normalizePlaceFilter(card.dataset.category||card.querySelector('.place-category-tag')?.textContent);
    const cityMatch=!city || cardCity.includes(city);
    const categoryMatch=!category || cardCategory===category;
    const match=(!query || haystack.includes(query)) && cityMatch && categoryMatch;
    card.hidden=!match;
    if(match) visible++;
  });
  const list=document.getElementById('placesListings');
  if(list){
    let note=list.querySelector('.place-search-empty');
    const hasFilter=Boolean(query||city||category);
    if(hasFilter && cards.length && visible===0){
      if(!note){note=document.createElement('p');note.className='empty place-search-empty';list.appendChild(note);}
      note.textContent='Ничего не найдено. Попробуйте изменить фильтры.';
    }else if(note) note.remove();
  }
}
function renderCatalog(){
  const q = (document.getElementById('search').value || '').trim().toLowerCase();
  const categories = ['Все объявления','Услуги и мастера','Объявления','Продажа недвижимости','Афиша'];
  const minValue = Number(document.getElementById('filterPriceMin')?.value || 0);
  const maxRaw = document.getElementById('filterPriceMax')?.value || '';
  const maxValue = maxRaw === '' ? Infinity : Number(maxRaw);
  const sort = document.getElementById('filterSort')?.value || 'newest';
  const realtyFilters = {
    propertyType: document.getElementById('filterPropertyType')?.value || '',
    sellerType: document.getElementById('filterSellerType')?.value || '',
    dealType: document.getElementById('filterDealType')?.value || '',
    rooms: document.getElementById('filterRooms')?.value || '',
    areaMin: document.getElementById('filterAreaMin')?.value || '',
    areaMax: document.getElementById('filterAreaMax')?.value || ''
  };
  const isRealtyCatalog = ['Продажа недвижимости','Недвижимость'].includes(currentCategory);
  const areaMin = realtyFilters.areaMin === '' ? 0 : Number(realtyFilters.areaMin);
  const areaMax = realtyFilters.areaMax === '' ? Infinity : Number(realtyFilters.areaMax);
  const priceNumber = item => {
    const raw = String(item.price || '').replace(/\\s/g,'').replace(/,/g,'.');
    const match = raw.match(/\\d+(?:\\.\\d+)?/);
    return match ? Number(match[0]) : null;
  };
  let items = liveItems;
  if(currentCategory !== 'Все объявления') items = items.filter(x => { const cat=x.cat || x.category; if(currentCategory === 'Продажа недвижимости') return cat === 'Продажа недвижимости' || (cat === 'Недвижимость' && x.deal_type === 'Продажа'); return cat === currentCategory; });
  if(q) items = items.filter(x => `${x.title} ${x.desc || x.description || ''} ${x.cat || x.category || ''} ${x.address || ''}`.toLowerCase().includes(q));
  if(minValue > 0) items = items.filter(x => { const p=priceNumber(x); return p !== null && p >= minValue; });
  if(maxValue !== Infinity && maxValue >= 0) items = items.filter(x => { const p=priceNumber(x); return p !== null && p <= maxValue; });
  if(isRealtyCatalog){
    if(realtyFilters.propertyType) items = items.filter(x => x.property_type === realtyFilters.propertyType);
    if(realtyFilters.sellerType && currentCategory === 'Продажа недвижимости') items = items.filter(x => (x.seller_type || 'Собственник') === realtyFilters.sellerType);
    if(currentCategory === 'Продажа недвижимости') items = items.filter(x => !x.deal_type || ['Продажа','Долгосрочная аренда'].includes(x.deal_type));
    if(realtyFilters.dealType) items = items.filter(x => x.deal_type === realtyFilters.dealType);
    if(realtyFilters.rooms){
      const wantedRooms = Number(realtyFilters.rooms);
      items = items.filter(x => Number.isFinite(Number(x.rooms)) && (wantedRooms === 4 ? Number(x.rooms) >= 4 : Number(x.rooms) === wantedRooms));
    }
    if(areaMin > 0) items = items.filter(x => Number.isFinite(Number(x.area)) && Number(x.area) >= areaMin);
    if(areaMax !== Infinity && areaMax >= 0) items = items.filter(x => Number.isFinite(Number(x.area)) && Number(x.area) <= areaMax);
  }
  items = [...items].sort((a,b) => {
    if(sort === 'priceAsc' || sort === 'priceDesc'){
      const pa=priceNumber(a), pb=priceNumber(b);
      if(pa === null && pb === null) return 0;
      if(pa === null) return 1;
      if(pb === null) return -1;
      return sort === 'priceAsc' ? pa-pb : pb-pa;
    }
    return String(b.created_at || '').localeCompare(String(a.created_at || ''));
  });
  const realtyFilterPanel = document.getElementById('realtyCatalogFilters');
  if(realtyFilterPanel) realtyFilterPanel.style.display = isRealtyCatalog ? 'grid' : 'none';
  const sellerFilter=document.getElementById('filterSellerTypeWrap');
  if(sellerFilter) sellerFilter.style.display=currentCategory==='Продажа недвижимости'?'':'none';
  const priceMinLabel=document.querySelector('label:has(#filterPriceMin)');
  const priceMaxLabel=document.querySelector('label:has(#filterPriceMax)');
  const isSaleCatalog = currentCategory === 'Продажа недвижимости';
  const isServiceCatalog = currentCategory === 'Услуги и мастера';
  const isGoodsCatalog = currentCategory === 'Объявления';
  const isSpecificCatalog = isSaleCatalog || isServiceCatalog || isGoodsCatalog;
  const catalogSection = document.getElementById('catalog');
  if(catalogSection){
    catalogSection.classList.toggle('category-mode',isSpecificCatalog);
    catalogSection.classList.toggle('realty-mode',isSaleCatalog);
    catalogSection.classList.toggle('sale-mode',isSaleCatalog);
    catalogSection.classList.toggle('service-mode',isServiceCatalog);
  }

  const postAction=document.getElementById('catalogPostAction');
  const postActionTitle=document.getElementById('catalogPostActionTitle');
  const postActionDescription=document.getElementById('catalogPostActionDescription');
  const postActionButton=document.getElementById('catalogPostActionButton');
  const postActionConfig={
    'Услуги и мастера':['Предложите свою услугу','Расскажите о своей работе жителям города','Услуги и мастера','＋ Разместить услугу'],
    'Объявления':['Есть что продать или отдать?','Добавьте товар или вещь в каталог','Объявления','＋ Подать объявление'],
    'Продажа недвижимости':['Хотите продать или сдать объект?','Добавьте квартиру, дом или участок','Продажа недвижимости','＋ Разместить объект']
  };
  const postConfig=postActionConfig[currentCategory];
  if(postAction) postAction.style.display=postConfig?'flex':'none';
  if(postConfig){
    if(postActionTitle) postActionTitle.textContent=postConfig[0];
    if(postActionDescription) postActionDescription.textContent=postConfig[1];
    if(postActionButton){postActionButton.textContent=postConfig[3];postActionButton.setAttribute('onclick',"openAdd('"+postConfig[2]+"')");}
  }
  const catalogTools = document.querySelector('#catalog .catalog-tools');
  if(catalogTools) catalogTools.style.display = isServiceCatalog ? 'none' : '';
  const toolsHeading = document.getElementById('catalogToolsHeading');
  if(toolsHeading) toolsHeading.textContent = isSaleCatalog ? 'Объекты недвижимости' : isServiceCatalog ? 'Услуги и специалисты' : isGoodsCatalog ? 'Товары и вещи' : 'Подобрать рядом';
  const addTitle = document.getElementById('catalogAddTitle');
  const addDescription = document.getElementById('catalogAddDescription');
  const addCta = document.getElementById('catalogAddCta');
  const cta = isSaleCatalog
    ? ['Разместить объект недвижимости','Продать квартиру, дом, участок или коммерческий объект',"openAdd('Продажа недвижимости')",'Добавить объект недвижимости']
    : isServiceCatalog
    ? ['Разместить услугу','Предложить свою работу или найти клиентов',"openAdd('Услуги и мастера')",'Добавить услугу']
    : isGoodsCatalog
    ? ['Разместить объявление','Продать, купить или отдать ненужную вещь',"openAdd('Объявления')",'Добавить объявление']
    : ['Разместить объявление','Предложить услугу, найти клиента или продать вещь','openAdd()','Добавить объявление или услугу'];
  if(addTitle) addTitle.textContent=cta[0];
  if(addDescription) addDescription.textContent=cta[1];
  if(addCta){addCta.setAttribute('aria-label',cta[3]);addCta.setAttribute('onclick',cta[2]);}
  const filters = document.getElementById('catalogFilters');
  if(filters) filters.innerHTML = categories.map(cat => `<button type="button" class="catalog-filter${cat === 'Услуги и мастера' ? ' catalog-filter-service' : ''}${currentCategory === cat ? ' active' : ''}" aria-pressed="${currentCategory === cat}" onclick="setCatalogCategory('${cat}')">${cat === 'Услуги и мастера' ? '🛠️ ' : ''}${cat}</button>`).join('');
  const count = document.getElementById('catalogCount');
  const placePanel = document.getElementById('placesPanel');
  const showPlaces = currentCategory === 'Услуги и мастера' || currentCategory === 'Все объявления';
  if(placePanel) placePanel.style.display = showPlaces ? '' : 'none';
  const totalCount = items.length;
  if(count) count.textContent = `${totalCount} ${totalCount === 1 ? 'объявление' : totalCount > 1 && totalCount < 5 ? 'объявления' : 'объявлений'}`;
  document.getElementById('catalogListings').innerHTML = items.length
    ? items.map(card).join('')
    : (currentCategory === 'Услуги и мастера' && livePlaces.length ? '' : `<div class="catalog-empty"><div class="catalog-empty-icon" aria-hidden="true">🔎</div><strong>${q || currentCategory !== 'Все объявления' ? 'Ничего не нашлось' : 'Пока нет опубликованных объявлений'}</strong><p>${q ? 'Попробуйте изменить запрос или выбрать другой раздел.' : 'Новые объявления появятся здесь после проверки модератором.'}</p></div>`);
  bindAdCards(document.getElementById('catalogListings'));
  applyPlaceSearch();

  // Не показываем пустое состояние объявлений, если по запросу найдены мастера.
  const visibleMasters = showPlaces
    ? document.querySelectorAll('#placesListings .place-card:not([hidden])').length
    : 0;
  const listings = document.getElementById('catalogListings');
  const emptyState = listings?.querySelector('.catalog-empty');
  if (visibleMasters > 0) {
    emptyState?.remove();
  } else if (!items.length && showPlaces && !emptyState) {
    listings.innerHTML = '<div class="catalog-empty"><div class="catalog-empty-icon">🔎</div><strong>' +
      (q ? 'Ничего не нашлось' : 'Пока нет опубликованных объявлений') +
      '</strong><p>' + (q ? 'Попробуйте изменить запрос или выбрать другой раздел.' : 'Новые объявления появятся здесь после проверки модератором.') + '</p></div>';
  }
}
function resetCatalogFilters(){
  const min=document.getElementById('filterPriceMin');
  const max=document.getElementById('filterPriceMax');
  const sort=document.getElementById('filterSort');
  if(min) min.value='';
  if(max) max.value='';
  if(sort) sort.value='newest';
  ['filterPropertyType','filterSellerType','filterDealType','filterRooms','filterAreaMin','filterAreaMax'].forEach(id => {
    const field=document.getElementById(id);
    if(field) field.value='';
  });
  document.getElementById('search').value='';
  currentCategory='Все объявления';
  document.getElementById('catalogTitle').textContent='Каталог';
  renderCatalog();
}
function setCatalogCategory(category){
  currentCategory = category;
  document.getElementById('catalogTitle').textContent = category === 'Все объявления' ? 'Каталог' : category;
  renderCatalog();
}
function navigate(id, btn){
  const target = document.getElementById(id);
  if(!target) return;
  const previousView = document.querySelector('.view.active')?.id;
  // На карте верхний поисковый баннер главной не нужен.
  document.querySelector('header')?.classList.toggle('map-view-header-hidden', id === 'map');
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  target.classList.add('active');
  document.querySelectorAll('.bottom-nav button').forEach(b => { b.classList.remove('active'); b.removeAttribute('aria-current'); });
  const activeButton = btn || document.querySelector(`.bottom-nav [data-view="${id}"]`);
  if(activeButton){ activeButton.classList.add('active'); activeButton.setAttribute('aria-current','page'); }
  if(id === 'catalog'){
    const panel=document.getElementById('placesPanel');
    const listings=document.getElementById('catalogListings');
    if(panel && listings && panel.parentElement!==document.getElementById('catalog')) listings.before(panel);
    // В каталоге «Услуги и мастера» всегда показываем частных специалистов,
    // даже если до этого пользователь открывал каталог организаций.
    if(loadedPlaceType !== 'private_master') loadPlaces('private_master');
    renderCatalog();
  }
  if(id === 'organizations'){
    const panel=document.getElementById('placesPanel');
    const host=document.getElementById('organizationsPanelHost');
    if(panel && host && panel.parentElement!==host) host.appendChild(panel);
    if(loadedPlaceType !== 'company') loadPlaces('company');
    else applyPlaceSearch();
  }
  if(id === 'favorites') renderFavorites();
if(id === 'map') {
  initMap();
  setTimeout(() => window.ryadomMap?.invalidateSize(), 300);
}
  if(id !== previousView) window.ryadomTrackPageView?.(id);
}
  function showCategory(cat){
  if(cat === 'Афиша'){
    document.getElementById('search').value = '';
    navigate('events');
    loadEvents();
    return;
  }
  currentCategory = cat;
  document.getElementById('search').value = '';
  document.getElementById('catalogTitle').textContent = cat;
  navigate('catalog', document.querySelector('[data-view="catalog"]'));
}
function searchItems(){
  currentCategory = 'Все объявления';
  document.getElementById('catalogTitle').textContent = 'Результаты поиска';
  navigate('catalog', document.querySelector('[data-view="catalog"]'));
}
function openAdd(cat){
  // Сначала показываем форму всем посетителям. Авторизация потребуется только при отправке.
  window.ryadomTrackGoal?.('ad_form_open');
  pendingAddStart=false;
  pendingAddCategory=cat || '';
  navigate('add', document.querySelector('[data-view="add"]'));
  const categorySelect=document.getElementById('category');
  const availableCategories=['Услуги и мастера','Объявления','Продажа недвижимости','Афиша'];
  if(categorySelect){
    categorySelect.innerHTML=(cat && availableCategories.includes(cat))
      ? '<option value="'+cat+'">'+cat+'</option>'
      : availableCategories.map(value=>'<option value="'+value+'">'+value+'</option>').join('');
    categorySelect.value=cat && availableCategories.includes(cat) ? cat : 'Услуги и мастера';
  }
  updateRealtyPhotoRules();
  const price=document.getElementById('price');
  if(price) price.placeholder='Например, укажите цену';
}
async function loadEvents(){
  const list=document.getElementById('eventsListings');
  if(!list) return;
  list.innerHTML='<div class="empty">Загружаем афишу...</div>';
  try{
    const response=await fetch('./events.json?updated='+Date.now(),{cache:'no-store'});
    if(!response.ok) throw new Error('HTTP '+response.status);
    const events=await response.json();
    const today=new Date(); today.setHours(0,0,0,0);
    const officialEventHosts=['pkmuseum.ru','dk1m.ru','dkmol.ru','dklepse.ru','dubrovici.ru','podolskofficial.ru','xn--d1agdgw.xn--p1ai','kapitoliy.ru'];
    const isPublishableEvent=e=>{
      if(!e || e.approved!==true || e.cancelled===true || !e.title || !e.date || !e.time || !e.venue || !e.address || !e.price || !e.description || !e.source) return false;
      if(!/^\d{4}-\d{2}-\d{2}$/.test(e.date) || Number.isNaN(new Date(e.date+'T00:00:00').getTime()) || new Date(e.date+'T00:00:00')<today) return false;
      if(!/^\d{1,2}:\d{2}(\s*(и|-)\s*\d{1,2}:\d{2})?$/.test(String(e.time).trim())) return false;
      try{
        const url=new URL(e.source);
        const host=url.hostname.toLowerCase().replace(/^www\./,'');
        return url.protocol==='https:' && officialEventHosts.some(domain=>host===domain || host.endsWith('.'+domain));
      }catch(_){return false;}
    };
    const valid=(Array.isArray(events)?events:[]).filter(isPublishableEvent).sort((a,b)=>{
      const dateOrder=a.date.localeCompare(b.date);
      if(dateOrder) return dateOrder;
      const minutes=value=>{
        const match=String(value).match(/^(\d{1,2}):(\d{2})/);
        return match?Number(match[1])*60+Number(match[2]):0;
      };
      return minutes(a.time)-minutes(b.time);
    });
    if(!valid.length){
      list.innerHTML='<div class="catalog-empty"><div class="catalog-empty-icon" aria-hidden="true">🎟️</div><strong>Скоро здесь появятся события</strong><p>Афиша обновляется после проверки организаторов и первоисточников. Неподтверждённые мероприятия не публикуются.</p></div>';
      return;
    }
    list.innerHTML=valid.map(e=>{
      const date=new Date(e.date+'T00:00:00').toLocaleDateString('ru-RU',{day:'numeric',month:'long',year:'numeric'});
      const source=e.source?'<a class="event-source-link" href="'+esc(e.source)+'" target="_blank" rel="noopener noreferrer">Подробнее у организатора ↗</a>':'';
      const mapQuery=[e.venue,e.address,'Подольск'].filter(Boolean).join(', ');
      const mapLink=mapQuery?'<a class="event-map-link" href="https://yandex.ru/maps/?text='+encodeURIComponent(mapQuery)+'" target="_blank" rel="noopener noreferrer">📍 Показать на карте</a>':'';
      const titleText=String(e.title||'').toLowerCase();
      const visual=/театр|спектакл|представлен|сказк|дед мороз|снегуроч/.test(titleText)?'🎭':/мастер-класс|бисер|вяз|рисован|лепк|творч|поделк/.test(titleText)?'🎨':/концерт|музык|песн|оркестр/.test(titleText)?'🎵':/выставк|музей|экскурс|истори|археолог/.test(titleText)?'🏛️':/спорт|ледов|катан|соревн/.test(titleText)?'⛸️':/кино|мульт/.test(titleText)?'🎬':'🎄';
      return '<article class="event-card"><div class="event-visual" aria-hidden="true">'+visual+'</div><div class="event-content"><div class="event-topline"><span class="event-date">📅 '+date+(e.time?' · '+esc(e.time):'')+'</span><span class="event-price">'+esc(e.price||'Условия уточняйте')+'</span></div><h3>'+esc(e.title)+'</h3><div class="event-meta">'+(e.venue?'<span>📍 '+esc(e.venue)+'</span>':'')+(e.address?'<span>⌖ '+esc(e.address)+'</span>':'')+'</div>'+(e.description?'<p class="event-description">'+esc(e.description)+'</p>':'')+'<div class="event-actions">'+mapLink+source+'</div></div></article>';
    }).join('');
  }catch(error){
    console.error('Ошибка загрузки афиши:',error);
    list.innerHTML='<div class="empty">Не удалось загрузить афишу. Попробуйте позже.</div>';
  }
}
function openHomeEvents(){
  navigate('events');
  loadEvents();
}
async function loadAds(){
  try{
    const response = await fetch(`${TABLE_URL}?select=id,title,description,category,city,price,address,image_url,image_urls,latitude,longitude,property_type,deal_type,rooms,area,seller_type,created_at&is_active=eq.true&order=created_at.desc`, {
      headers:{apikey:SUPABASE_PUBLISHABLE_KEY,'Accept-Profile':'public'}
    });
    if(!response.ok) throw new Error(`Supabase ответил HTTP ${response.status}: ${await response.text()}`);
    const rows = await response.json();
   liveItems = rows.map(x => ({
  id: x.id,
  cat: x.category,
  category: x.category,
  title: x.title,
  desc: x.description,
  city: x.city || 'Подольск',
  price: x.price || 'Цена не указана',
  address: x.address,
  latitude: x.latitude,
  longitude: x.longitude,
  created_at: x.created_at,
  image_url: x.image_url,
  image_urls: x.image_urls || [],
  property_type: x.property_type || '',
  deal_type: x.deal_type || '',
  rooms: x.rooms,
  area: x.area,
  seller_type: x.seller_type || '',
  icon: '📌'
}));
      
    renderHome();
    if(document.getElementById('catalog').classList.contains('active')) renderCatalog();
    if(document.getElementById('favorites')?.classList.contains('active')) renderFavorites();
  }catch(error){
    console.error('Ошибка загрузки объявлений:', error);
    const list = document.getElementById('catalogListings');
    if(list && document.getElementById('catalog').classList.contains('active')){
      list.innerHTML = '<div class="empty">Не удалось загрузить объявления из базы. Проверь подключение Supabase и структуру таблицы ads.</div>';
    }
  }
}

async function loadHomeOrganizations(){
  const section=document.getElementById('homeOrganizationsSection');
  const list=document.getElementById('homeOrganizationsListings');
  if(!section || !list) return;
  try{
    const response=await fetch(
      `${PLACES_URL}?select=id,name,description,category,city,image_url,provider_type&provider_type=eq.company&is_active=eq.true&order=created_at.desc&limit=3`,
      {headers:{apikey:SUPABASE_PUBLISHABLE_KEY,'Accept-Profile':'public'}}
    );
    if(!response.ok) throw new Error('Не удалось загрузить организации');
    const companies=await response.json();
    section.setAttribute('aria-busy','false');
    if(!companies.length){section.hidden=true;return;}
    list.removeAttribute('aria-hidden');
    list.innerHTML=companies.map(company=>`
      <button class="home-organization-card" type="button" onclick="navigate('organizations')">
        ${company.image_url && /^(https?:\/\/)/i.test(String(company.image_url)) ? `<img src="${esc(company.image_url)}" alt="" loading="lazy">` : '<span class="home-organization-icon" aria-hidden="true">⌂</span>'}
        <span class="home-organization-copy"><strong>${esc(company.name || 'Организация')}</strong><small>${esc([company.category,company.city].filter(Boolean).join(' · ') || 'Подольск и Климовск')}</small></span>
        <span class="home-organization-arrow" aria-hidden="true">›</span>
      </button>`).join('');
    section.hidden=false;
  }catch(error){
    section.hidden=true;
    section.setAttribute('aria-busy','false');
    console.error('Не удалось загрузить организации на главной:',error);
  }
}

let homeMastersFadeTimer=null;
function startHomeMastersFade(){
  const list=document.getElementById('homeMastersListings');
  if(!list) return;
  if(homeMastersFadeTimer){clearInterval(homeMastersFadeTimer);homeMastersFadeTimer=null;}
  const cards=[...list.querySelectorAll('.home-master-fade-card')];
  if(cards.length<2 || window.matchMedia('(prefers-reduced-motion: reduce), (max-width: 768px), (pointer: coarse)').matches) return;
  let active=0;
  homeMastersFadeTimer=setInterval(()=>{
    if(document.hidden || !document.getElementById('home')?.classList.contains('active')) return;
    cards[active].classList.remove('is-active');
    cards[active].setAttribute('aria-hidden','true');
    active=(active+1)%cards.length;
    cards[active].classList.add('is-active');
    cards[active].setAttribute('aria-hidden','false');
  },5000);
}
async function loadHomeMasters(){
  const section=document.getElementById('homeMastersSection');
  const list=document.getElementById('homeMastersListings');
  if(!section || !list) return;
  try{
    const response=await fetch(
      `${PLACES_URL}?select=id,name,description,category,city,image_url,provider_type&provider_type=eq.private_master&is_active=eq.true&order=created_at.desc&limit=3`,
      {headers:{apikey:SUPABASE_PUBLISHABLE_KEY,'Accept-Profile':'public'}}
    );
    if(!response.ok) throw new Error('Не удалось загрузить мастеров');
    const masters=await response.json();
    section.setAttribute('aria-busy','false');
    if(!masters.length){section.hidden=true;return;}
    list.removeAttribute('aria-hidden');
    list.innerHTML=masters.map((master,index)=>`
      <button class="home-organization-card home-master-fade-card${index===0?' is-active':''}" type="button" aria-hidden="${index!==0}" onclick="showCategory('Услуги и мастера')">
        ${master.image_url && /^(https?:\/\/)/i.test(String(master.image_url)) ? `<img src="${esc(master.image_url)}" alt="" loading="lazy">` : '<span class="home-organization-icon" aria-hidden="true">⚒</span>'}
        <span class="home-organization-copy"><strong>${esc(master.name || 'Частный мастер')}</strong><small>${esc([master.category,master.city].filter(Boolean).join(' · ') || 'Услуги и мастера')}</small></span>
        <span class="home-organization-arrow" aria-hidden="true">›</span>
      </button>`).join('');
    section.hidden=false;
    startHomeMastersFade();
  }catch(error){
    section.hidden=true;
    section.setAttribute('aria-busy','false');
    console.error('Не удалось загрузить мастеров на главной:',error);
  }
}

async function loadPlaces(providerType='private_master'){
  const list = document.getElementById('placesListings');
  if(!list) return;

  list.innerHTML = `<div class="empty">Загрузка ${providerType === 'private_master' ? 'частных мастеров' : 'организаций'}...</div>`;

  try{
    const response = await fetch(
      `${PLACES_URL}?select=id,name,description,category,city,address,website,image_url,provider_type&provider_type=eq.${encodeURIComponent(providerType)}&is_active=eq.true&order=created_at.desc`,
      {
        headers:{
          apikey: SUPABASE_PUBLISHABLE_KEY,
          'Accept-Profile':'public'
        }
      }
    );

    if(!response.ok) throw new Error(await response.text());

    const places = await response.json();
    livePlaces = places;
    loadedPlaceType = providerType;
    const panelTitle=document.querySelector('#placesPanel>h2');
    const panelDescription=document.querySelector('#placesPanel>p');
    if(panelTitle) panelTitle.textContent=providerType === 'private_master' ? 'Частные мастера' : 'Организации города';
    if(panelDescription) panelDescription.textContent=providerType === 'private_master' ? 'Специалисты Подольска и Климовска для дома, ремонта и других задач.' : 'Компании и организации Подольска и Климовска. Выберите организацию, чтобы посмотреть информацию и контакты.';
    const mastersBanner=document.getElementById('privateMastersBanner');
    if(mastersBanner) mastersBanner.hidden=providerType !== 'private_master';
    if(panelTitle) panelTitle.hidden=providerType === 'private_master';
    if(panelDescription) panelDescription.hidden=providerType === 'private_master';

    const categorySelect=document.getElementById('placesCategoryFilter');
    if(categorySelect){
      const selectedCategory=categorySelect.value;
      const categories=[...new Set(places.map(p=>canonicalPlaceCategory(p.category)))].sort((a,b)=>a.localeCompare(b,'ru'));
      categorySelect.innerHTML='<option value="">Все категории</option>'+categories.map(c=>'<option value="'+esc(c)+'">'+esc(c)+'</option>').join('');
      if(categories.includes(selectedCategory)) categorySelect.value=selectedCategory;
    }
    const placesCount=document.getElementById('placesCount');
    if(placesCount) placesCount.textContent=providerType === 'private_master' ? `В каталоге: ${places.length} ${places.length === 1 ? 'частный мастер' : places.length > 1 && places.length < 5 ? 'частных мастера' : 'частных мастеров'}` : `В каталоге организаций: ${places.length}`;
    if(!places.length){
      list.innerHTML = providerType === 'private_master' ? '<div class="empty">Пока нет частных мастеров. Они появятся здесь после проверки.</div>' : '<div class="empty">Пока нет опубликованных организаций. Они появятся здесь после проверки.</div>';
      return;
    }

  const placeIcon = category => {
    const value = String(category || '').toLowerCase();
    if(/мед|здоров|стомат|врач|клиник/.test(value)) return '✚';
    if(/дет|образ|школ|сад|разв/.test(value)) return '✿';
    if(/еда|кафе|ресторан|достав/.test(value)) return '☕';
    if(/ремонт|мастер|стро|услуг/.test(value)) return '⚒';
    if(/спорт|фитнес/.test(value)) return '↗';
    if(/красот|салон/.test(value)) return '✧';
    return '⌂';
  };
  list.innerHTML = places.map(p => `
  <article class="premium-card place-card ${p.provider_type === 'private_master' ? 'place-card-master' : ''}"
       data-place-id="${esc(p.id)}"
       data-type="${esc(p.provider_type || 'company')}"
       data-city="${esc(p.city || 'Подольск')}"
       data-category="${esc(canonicalPlaceCategory(p.category))}"
       data-search="${esc([p.name,p.description,p.category,p.city,p.address,p.website].filter(Boolean).join(' '))}"
       role="button"
       tabindex="0"
       aria-label="${p.provider_type === 'private_master' ? 'Профиль частного мастера' : 'Подробнее об организации'}: ${esc(p.name || '')}">
    ${p.image_url && /^(https?:\/\/)/i.test(String(p.image_url)) ? `<img class="place-photo" src="${esc(p.image_url)}" alt="${esc(p.name || (p.provider_type === 'private_master' ? 'Фото мастера' : 'Фото организации'))}" loading="lazy">` : `<div class="premium-visual place-visual"><span aria-hidden="true">${placeIcon(p.category)}</span><small>${esc(p.category || (p.provider_type === 'private_master' ? 'Услуги мастера' : 'Организация'))}</small></div>`}
    <div class="premium-content">
      <div class="premium-kicker">📍 ${esc(p.city || 'Подольск')}</div>
      <h3>${esc(p.name || (p.provider_type === 'private_master' ? 'Частный мастер' : 'Организация'))}</h3>
      <div class="place-provider-type">${p.provider_type === 'private_master' ? 'Частный мастер' : 'Компания'}</div>
      ${p.provider_type === 'private_master' ? '<div class="master-availability"><span class="master-availability-dot" aria-hidden="true"></span>Принимает заявки</div>' : ''}
      <div class="place-category-tag">${esc(p.category || 'Категория не указана')}</div>
      ${p.provider_type === 'private_master' ? (() => {
        const category = String(p.category || '').toLowerCase().replace(/ё/g,'е');
        const servicePages = [
          [/кондиционер|сплит.?систем|климат/.test(category), '/podolsk/ustanovka-kondicionerov/'],
          [/сантех|смесител|протеч|батаре|отоплен/.test(category), '/podolsk/santehnik/'],
          [/электрик|электромонтаж|электропровод/.test(category), '/podolsk/elektrik/'],
          [/стиральн/.test(category), '/podolsk/remont-stiralnyh-mashin/'],
          [/посудомоеч/.test(category), '/podolsk/ustanovka-posudomoechnoy-mashiny/'],
          [/газов.*колон|колон.*газов/.test(category), '/podolsk/remont-gazovyh-kolonok/'],
          [/телевизор/.test(category), '/podolsk/remont-televizorov/'],
          [/плиточник|укладка плитк/.test(category), '/podolsk/plitochnik/'],
          [/сборк.*мебел|мебел.*сборк/.test(category), '/podolsk/sborka-mebeli/'],
          [/двер/.test(category), '/podolsk/ustanovka-mezhkomnatnyh-dverey/'],
          [/холодильник/.test(category), '/podolsk/remont-holodilnikov/'],
          [/микроволнов/.test(category), '/podolsk/remont-mikrovolnovok/'],
          [/реставрац.*мебел/.test(category), '/podolsk/restavraciya-mebeli/'],
          [/мастер на час|универсал/.test(category), '/podolsk/master-na-chas/']
        ];
        const page = servicePages.find(([matches]) => matches)?.[1];
        return page ? `<a class="master-service-link" href="${page}" onclick="event.stopPropagation()" style="display:inline-flex;align-items:center;margin:5px 0 8px;padding:7px 10px;border-radius:10px;background:#f1edfb;color:#6045aa;font-size:12px;font-weight:750;text-decoration:none">Подробнее об услуге →</a>` : '';
      })() : ''}
      ${p.description ? `<p class="place-description">${esc(p.description)}</p>` : ''}
      ${p.address ? `<p class="premium-address">⌖ ${esc(p.address)}</p>` : ''}
      ${p.provider_type === 'private_master' ? '<div class="master-card-note"><span>☎</span> Номер телефона доступен в карточке мастера.</div>' : ''}
      <div class="premium-bottom">
        <span class="premium-contact">${p.provider_type === 'private_master' ? '☎ Откройте карточку, чтобы увидеть телефон' : p.website ? '↗ Есть сайт' : 'Контакты в профиле'}</span>
        <span class="premium-more">${p.provider_type === 'private_master' ? 'Профиль мастера' : 'Подробнее'} <b>→</b></span>
      </div>
    </div>
  </article>
`).join('');
  // Если фотография организации недоступна, показываем фирменную заглушку вместо битого изображения.
  list.querySelectorAll('.place-card .place-photo').forEach(photo => {
    photo.addEventListener('error', () => {
      const fallback = document.createElement('div');
      fallback.className = 'premium-visual place-visual';
      fallback.innerHTML = '<span aria-hidden="true">' + placeIcon(photo.alt) + '</span><small>Фото организации</small>';
      photo.replaceWith(fallback);
    }, { once:true });
  });

  applyPlaceSearch();
  if(document.getElementById('catalog')?.classList.contains('active')) renderCatalog();

list.querySelectorAll('.place-card').forEach(card => {
  card.setAttribute('aria-haspopup','dialog');
  card.addEventListener('click', event => {
    if (event.target.closest('a') || document.querySelector('.place-modal')) return;
    const p = places.find(x => String(x.id) === card.dataset.placeId);
    if (!p) return;
    const previousOverflow = document.body.style.overflow;
    const modal = document.createElement('div');
    modal.className = 'place-modal';
    modal.setAttribute('role','presentation');
    modal.innerHTML = `
      <section class="place-dialog" role="dialog" aria-modal="true" aria-labelledby="placeDialogTitle" tabindex="-1">
        <div class="place-dialog-head">
          <div>
            <div class="place-dialog-category">${esc(p.category || 'Организация')}</div>
            <h2 id="placeDialogTitle">${esc(p.name || '')}</h2>
          </div>
          <button type="button" class="place-dialog-close" aria-label="Закрыть окно">×</button>
        </div>
        ${p.image_url && /^(https?:\/\/)/i.test(String(p.image_url)) ? `<img class="place-dialog-photo" src="${esc(p.image_url)}" alt="${esc(p.name || 'Фото организации')}" loading="lazy">` : ''}
        <div class="place-dialog-details">
          ${p.city ? `<p class="place-detail"><span aria-hidden="true">📍</span><span><small>Город</small>${esc(p.city)}</span></p>` : ''}
          ${p.address ? `<p class="place-detail"><span aria-hidden="true">⌖</span><span><small>Адрес</small>${esc(p.address)}</span></p>` : ''}
          <p class="place-detail place-phone-access"><span aria-hidden="true">☎</span><span><small>Телефон</small><button type="button" class="place-reveal-phone" style="border:0;background:none;color:#6d4bd1;font:inherit;font-weight:750;padding:4px 0;cursor:pointer">Показать телефон</button><span class="place-phone-result" aria-live="polite"></span></span></p>
        </div>
        ${p.description ? `<div class="place-dialog-description">${esc(p.description)}</div>` : ''}
        <div class="place-dialog-actions">
          
          ${p.address ? `<a class="place-dialog-action place-dialog-route" href="https://yandex.ru/maps/?text=${encodeURIComponent([p.address,p.city].filter(Boolean).join(', '))}" target="_blank" rel="noopener noreferrer">⌖ Построить маршрут</a>` : ''}
        </div>
        ${websiteLink(p.website, p.provider_type === 'private_master' ? 'Связаться с мастером' : 'Сайт организации')}
                ${!p.city && !p.address && !p.phone && !p.description && !p.website ? '<p>Подробная информация пока не добавлена.</p>' : ''}
      </section>
    `;
    const dialog = modal.querySelector('.place-dialog');
    const dialogPhoto = dialog.querySelector('.place-dialog-photo');
    if(dialogPhoto){
      dialogPhoto.addEventListener('error', () => dialogPhoto.remove(), { once:true });
    }
    const revealPhoneButton = modal.querySelector('.place-reveal-phone');
    revealPhoneButton?.addEventListener('click', async () => {
      const result = modal.querySelector('.place-phone-result');
      revealPhoneButton.disabled=true;
      if(result) result.textContent=' Загружаем номер…';
      let phoneRevealed = false;
      try{
        const response=await fetch(SUPABASE_URL+'/rest/v1/rpc/get_place_phone',{
          method:'POST',
          headers:{apikey:SUPABASE_PUBLISHABLE_KEY,Authorization:'Bearer '+(ryadomUserSession?.access_token || SUPABASE_PUBLISHABLE_KEY),'Content-Type':'application/json','Content-Profile':'public'},
          body:JSON.stringify({p_place_id:p.id})
        });
        if(!response.ok) throw new Error(await response.text());
        const phone=await response.json();
        if(!phone){if(result) result.textContent=' Номер пока не указан.';return;}
        const link=document.createElement('a');
        link.href='tel:'+String(phone).replace(/[^0-9+*#,;]/g,'');
        link.textContent=phone;
        link.style.cssText='display:inline-block;margin-top:4px;color:#6d4bd1;font-weight:800;text-decoration:none';
        if(result){result.textContent=' ';result.appendChild(link);}
        const call=document.createElement('a');
        call.className='place-dialog-action';
        call.href=link.href;
        call.textContent='☎ Позвонить';
        modal.querySelector('.place-dialog-actions')?.prepend(call);
        phoneRevealed = true;
        revealPhoneButton.textContent='Номер показан';
      }catch(error){
        if(result) result.textContent=' Не удалось получить номер. Попробуйте позже.';
        console.error('Не удалось получить телефон мастера:',error);
      }finally{revealPhoneButton.disabled=phoneRevealed;}
    });
    const closeButton = modal.querySelector('.place-dialog-close');
    const closeModal = () => {
      document.removeEventListener('keydown', onModalKeydown);
      modal.remove();
      document.body.style.overflow = previousOverflow;
      card.focus();
    };
    const onModalKeydown = event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeModal();
        return;
      }
      if (event.key === 'Tab') {
        const focusable = [...dialog.querySelectorAll('a[href],button:not([disabled]),[tabindex]:not([tabindex="-1"])')];
        if (!focusable.length) {
          event.preventDefault();
          dialog.focus();
          return;
        }
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.body.appendChild(modal);
    document.body.style.overflow = 'hidden';
    closeButton.addEventListener('click', closeModal);
    modal.addEventListener('click', event => {
      if (event.target === modal) closeModal();
    });
    document.addEventListener('keydown', onModalKeydown);
    closeButton.focus();
  });
  card.addEventListener('keydown', event => {
    if (event.target.closest('a')) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      card.click();
    }
  });
});
  }catch(error){
    console.error('Ошибка загрузки организаций:', error);
    list.innerHTML = '<div class="empty">Не удалось загрузить организации.</div>';
  }
}
async function addRyadomWatermark(file){
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width; canvas.height = bitmap.height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(bitmap,0,0);
  const scale = Math.max(1, canvas.width / 900);
  const fontSize = Math.max(22, Math.round(30 * scale));
  const pad = Math.round(18 * scale);
  const label = '📍 РЯДОМ';
  ctx.font = '800 ' + fontSize + 'px Arial, sans-serif';
  const textWidth = ctx.measureText(label).width;
  const boxW = textWidth + pad * 2, boxH = fontSize + pad * 1.4;
  const x = canvas.width - boxW - Math.round(18 * scale);
  const y = canvas.height - boxH - Math.round(18 * scale);
  ctx.fillStyle = 'rgba(5,73,137,.78)';
  const radius = Math.round(12 * scale);
  ctx.beginPath(); ctx.roundRect(x,y,boxW,boxH,radius); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle'; ctx.fillText(label,x+pad,y+boxH/2);
  bitmap.close();
  const type = ['image/jpeg','image/png','image/webp'].includes(file.type) ? file.type : 'image/jpeg';
  const blob = await new Promise(resolve => canvas.toBlob(resolve,type,.90));
  if(!blob) throw new Error('Не удалось подготовить фотографию с логотипом.');
  return new File([blob],file.name,{type,lastModified:Date.now()});
}
async function inspectRealtyPhoto(file){
  // Проверка служебных метаданных исходника ДО нанесения водяного знака.
  // Наличие EXIF не доказывает подлинность, а отсутствие не доказывает скачивание.
  let cameraMetadata = false;
  try {
    const bytes = new Uint8Array(await file.slice(0, Math.min(file.size, 2 * 1024 * 1024)).arrayBuffer());
    if(file.type === 'image/jpeg' && bytes[0] === 0xFF && bytes[1] === 0xD8){
      let p = 2;
      while(p + 4 < bytes.length && bytes[p] === 0xFF){
        const marker = bytes[p + 1];
        if(marker === 0xDA || marker === 0xD9) break;
        const length = (bytes[p + 2] << 8) | bytes[p + 3];
        if(length < 2 || p + 2 + length > bytes.length) break;
        if(marker === 0xE1 && String.fromCharCode(...bytes.slice(p + 4, p + 10)) === 'Exif\\0\\0'){
          cameraMetadata = true; break;
        }
        p += 2 + length;
      }
    } else if(file.type === 'image/png'){
      let p = 8;
      while(p + 12 < bytes.length){
        const length = (bytes[p] * 0x1000000) + (bytes[p+1] << 16) + (bytes[p+2] << 8) + bytes[p+3];
        const type = String.fromCharCode(...bytes.slice(p+4,p+8));
        if(type === 'eXIf'){ cameraMetadata = true; break; }
        if(!length || p + 12 + length > bytes.length) break;
        p += 12 + length;
      }
    }
  } catch(error) {
    console.warn('Не удалось прочитать метаданные фото:', error);
  }
  let dimensions = 'размеры не определены';
  try {
    const bitmap = await createImageBitmap(file);
    dimensions = bitmap.width + '×' + bitmap.height + ' px';
    bitmap.close();
  } catch(error) {}
  return cameraMetadata
    ? 'Метаданные камеры обнаружены (' + dimensions + '). Это не подтверждает подлинность — проверить вручную.'
    : 'Метаданные камеры не найдены (' + dimensions + '). Фото отправлено на обязательную ручную проверку.';
}
const listingSubcategories = {
  'Объявления':['Детские товары','Одежда и обувь','Мебель','Электроника','Для дома и дачи','Авто и запчасти','Животные','Отдам даром','Ищу / куплю','Другое'],
  'Услуги и мастера':['Ремонт и строительство','Электрика и сантехника','Красота и уход','Здоровье и массаж','Обучение и занятия','Детские услуги','Автоуслуги','Уборка и помощь по дому','Фото и мероприятия','Другое'],
  'Афиша':['Детям','Мастер-классы','Концерты и спектакли','Выставки и музеи','Спорт и активный отдых','Городские праздники','Другое']
};
function updateSubcategoryOptions(){
  const section=document.getElementById('category')?.value || '';
  const field=document.getElementById('subcategoryField');
  const select=document.getElementById('subcategory');
  if(!field || !select) return;
  const options=listingSubcategories[section] || [];
  field.style.display=options.length?'grid':'none';
  select.required=options.length>0;
  select.innerHTML=options.length
    ? '<option value="">Выберите категорию</option>'+options.map(x=>'<option value="'+x.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;')+'">'+x+'</option>').join('')
    : '<option value="">Не требуется</option>';
}
function updateRealtyPhotoRules(){
  const selectedCategory=document.getElementById('category').value;
  updateSubcategoryOptions();
  const isRealty=['Продажа недвижимости','Недвижимость'].includes(selectedCategory);
  const isSale=selectedCategory==='Продажа недвижимости';
  const saleFields=document.getElementById('saleExtraFields');
  if(saleFields) saleFields.style.display=isSale?'grid':'none';
  const rules = document.getElementById('realtyPhotoRules');
  const fields = document.getElementById('realtyFields');
  if(rules) rules.style.display = isRealty ? 'block' : 'none';
  if(fields) fields.style.display = isRealty ? 'grid' : 'none';
  const propertyType=document.getElementById('propertyType');
  if(propertyType) propertyType.required=isRealty;
  const confirm = document.getElementById('photoOwnerConfirmed');
  if(confirm && !isRealty) confirm.checked = false;
}

// Предварительная автоматическая проверка качества объявления.
// Она не заменяет серверную защиту и ручную модерацию.
function validateAdBeforeSubmit(){
  const category = document.getElementById('category').value.trim();
  const title = document.getElementById('title').value.trim();
  const description = document.getElementById('description').value.trim();
  const contact = document.getElementById('contact').value.trim();
  const allowedCategories = ['Услуги и мастера','Объявления','Продажа недвижимости','Недвижимость','Афиша'];
  if(!allowedCategories.includes(category)) return 'Выберите раздел из списка.';
  if(listingSubcategories[category] && !document.getElementById('subcategory')?.value) return 'Выберите категорию объявления.';
  if(title.length < 4) return 'Заголовок слишком короткий: укажите не менее 4 символов.';
  if(['Продажа недвижимости','Недвижимость'].includes(category) && !document.getElementById('propertyType')?.value) return 'Выберите тип объекта недвижимости.';
  if(description.length < 10) return 'Добавьте описание подробнее — не менее 10 символов.';
  if(title.length > 65 || description.length > 400) return 'Проверьте длину заголовка и описания.';
  if(!contact) return 'Укажите телефон или имя в мессенджере.';
  const digits = contact.replace(/\D/g,'');
  const handle = /^@[a-zа-я0-9_.-]{3,32}$/i.test(contact);
  const phone = digits.length >= 7 && digits.length <= 15 && /^[+\d\s().-]+$/.test(contact);
  if(!phone && !handle) return 'Проверьте контакт: укажите телефон или имя пользователя с @.';
  if(['Продажа недвижимости','Недвижимость'].includes(category)){
    const roomsField = document.getElementById('propertyRooms');
    const areaField = document.getElementById('propertyArea');
    const roomsRaw = roomsField?.value.trim() || '';
    const areaRaw = areaField?.value.trim() || '';
    if(roomsRaw !== ''){
      const rooms = Number(roomsRaw);
      if(!Number.isInteger(rooms) || rooms < 0 || rooms > 50) return 'Количество комнат должно быть целым числом от 0 до 50.';
    }
    if(areaRaw !== ''){
      const area = Number(areaRaw);
      if(!Number.isFinite(area) || area <= 0 || area > 100000) return 'Площадь должна быть больше 0 и не превышать 100 000 м².';
    }
  }
  const combined = title + ' ' + description;
  const links = combined.match(/https?:\/\/|www\./gi) || [];
  if(links.length > 2) return 'В объявлении слишком много ссылок. Оставьте только необходимые.';
  if(/(.)\1{7,}/u.test(title) || /([!?.,])\1{5,}/u.test(description)) return 'Похоже на набор повторяющихся символов. Исправьте текст.';
  if(title.toLocaleLowerCase().replace(/[^a-zа-я0-9]/gi,'') === description.toLocaleLowerCase().replace(/[^a-zа-я0-9]/gi,'')) return 'Заголовок и описание не должны полностью повторять друг друга.';
  return '';
}
  let confirmedAdAddress = '';
  let adAddressPreviewMap = null;
  document.getElementById('addForm').addEventListener('submit', async event => {
  event.preventDefault();
 const validationError = validateAdBeforeSubmit();
 if(validationError){ alert(validationError); return; }
 const address = document.getElementById('address').value.trim();
 const selectedCategoryForGeo = document.getElementById('category').value;
 const isRealtyForGeo = ['Продажа недвижимости','Недвижимость'].includes(selectedCategoryForGeo);
 if (isRealtyForGeo && !address) { alert('Для объявления о недвижимости укажите точный адрес дома.'); document.getElementById('address').focus(); return; }
const city = document.getElementById('city')?.value || 'Подольск';
let latitude = null;
let longitude = null;

if (address) {
    try {
        // Ищем номер дома в конце адреса либо после явного маркера «дом/д.».
        // Так улицы с цифрами в названии не путаются с номером дома.
        const houseMatch =
            address.match(/(?:^|[,\s])(?:дом|д\.?)\s*(\d+[а-яa-z]?(?:\/\d+)?)\s*$/i) ||
            address.match(/(?:^|[,\s])(\d+[а-яa-z]?(?:\/\d+)?)\s*$/i);

        if (!houseMatch) {
            throw new Error('Укажите номер дома в конце адреса или после слова «дом»');
        }

        const houseNumber = houseMatch[1].toLowerCase().replace(/\s/g, '');
        const wantedHouse = houseNumber;

        const params = new URLSearchParams({
            format: 'jsonv2',
            addressdetails: '1',
            limit: '10',
            countrycodes: 'ru',
          q: `${address}, ${city}, Московская область, Россия`,
});

  
        const response = await fetch(
            `https://nominatim.openstreetmap.org/search?${params}`
        );

        if (!response.ok) {
            throw new Error('Ошибка поиска адреса');
        }

        const results = await response.json();
console.log('Результаты поиска адреса:', results);
  const normalizeStreet = value =>
  String(value || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[.,]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(улица|ул\.?|проспект|пр-т|переулок|пер\.?|шоссе)\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim();

const streetQuery = normalizeStreet(
  address
    .replace(houseMatch[0], '')
    .replace(new RegExp(city, 'i'), '')
    .replace(/^[,\s]+|[,\s]+$/g, '')
);

const matchesExactAddress = item => {
  const foundHouse = String(item.address?.house_number || '')
    .toLowerCase()
    .replace(/\s/g, '');
  const foundStreet = normalizeStreet(
    item.address?.road ||
    item.address?.pedestrian ||
    item.address?.residential ||
    ''
  );
  const foundLocalities = [
    item.address?.city,
    item.address?.town,
    item.address?.village,
    item.address?.municipality,
    item.address?.city_district,
    item.address?.county
  ].filter(Boolean).map(value => normalizeStreet(value));
  const wantedCity = normalizeStreet(city);
  const cityMatches = foundLocalities.some(value =>
    value === wantedCity || value.includes(wantedCity)
  );
  return foundHouse === wantedHouse &&
    foundStreet && streetQuery &&
    foundStreet === streetQuery &&
    cityMatches;
};
let exactResult = results.find(matchesExactAddress);

// If Nominatim has no exact house match, try Photon as a second source.
// Coordinates are accepted only when house, street and locality all match.
if (!exactResult) {
  const photonParams = new URLSearchParams({
    q: `${address}, ${city}, Московская область, Россия`,
    limit: '10',
    lang: 'ru'
  });
  const photonResponse = await fetch(`https://photon.komoot.io/api/?${photonParams}`, {
    headers: { Accept: 'application/json' }
  });
  if (photonResponse.ok) {
    const photonData = await photonResponse.json();
    const fallbackResults = (photonData.features || []).map(feature => {
      const props = feature.properties || {};
      const coords = feature.geometry?.coordinates || [];
      return {
        lat: coords[1],
        lon: coords[0],
        address: {
          house_number: props.housenumber,
          road: props.street,
          city: props.city || props.locality,
          town: props.town,
          village: props.village,
          municipality: props.municipality,
          city_district: props.district,
          county: props.county
        }
      };
    });
    exactResult = fallbackResults.find(matchesExactAddress);
  }
}
        if (!exactResult) {
            throw new Error('Точный адрес дома не найден');
        }

        latitude = Number(exactResult.lat);
        longitude = Number(exactResult.lon);
        if (confirmedAdAddress !== address) {
          const preview = document.getElementById('adAddressMapConfirm');
          const mapNode = document.getElementById('adAddressPreviewMap');
          preview.hidden = false;
          document.getElementById('adAddressMapText').textContent = `Найден адрес: ${city}, ${address}. Убедитесь, что метка стоит у нужного дома.`;
          if (adAddressPreviewMap) { adAddressPreviewMap.remove(); adAddressPreviewMap = null; }
          if (window.L && mapNode) {
            adAddressPreviewMap = L.map(mapNode, { zoomControl: true, attributionControl: false }).setView([latitude, longitude], 17);
            L.tileLayer('https://tiles.api-maps.yandex.ru/v1/tiles/?x={x}&y={y}&z={z}&lang=ru_RU&l=map&projection=web_mercator&apikey=3e29a31e-897b-4a52-b230-8f8028e1dbf8', { maxZoom: 19, attribution: '© Яндекс' }).addTo(adAddressPreviewMap);
            L.marker([latitude, longitude]).addTo(adAddressPreviewMap);
            setTimeout(() => adAddressPreviewMap && adAddressPreviewMap.invalidateSize(), 100);
          } else {
            mapNode.textContent = 'Карта недоступна. Откройте адрес на карте и проверьте его.';
          }
          document.getElementById('confirmAdAddress').onclick = () => {
            confirmedAdAddress = address;
            preview.hidden = true;
            document.getElementById('addForm').requestSubmit();
          };
          document.getElementById('editAdAddress').onclick = () => {
            confirmedAdAddress = '';
            preview.hidden = true;
            document.getElementById('address').focus();
          };
          return;
        }

   } catch (error) {
  // Геокодирование необязательно: сохраняем адрес текстом и публикуем без метки.
  // Координаты остаются null, если точное совпадение не найдено.
  console.warn('Не удалось определить координаты адреса; объявление будет без метки:', error);
  latitude = null;
  longitude = null;
}

  }
  if(!ryadomUserSession?.user?.id || !ryadomUserSession?.access_token){
    pendingAddAuth=true;
    if(userAuthStatus) userAuthStatus.textContent='Для отправки объявления войдите или зарегистрируйтесь. Заполненная форма и выбранные фотографии сохранятся — после входа вы вернётесь к отправке.';
    navigate('profile',document.querySelector('[data-view="profile"]'));
    return;
  }
  const button = document.getElementById('submitButton');
  button.disabled = true;
  button.textContent = 'Отправляем…';
  try{
  let imageUrl = null;
  let imageUrls = [];
  const selectedPhotos = Array.from(document.getElementById('adPhoto')?.files || []);
  const selectedCategory = document.getElementById('category').value;
  const isRealty=['Продажа недвижимости','Недвижимость'].includes(selectedCategory);
  const photoCategory=['Услуги и мастера','Объявления','Продажа недвижимости','Недвижимость','Афиша'].includes(selectedCategory);
  const isSale=selectedCategory==='Продажа недвижимости';
  const photoOwnerConfirmed = !!document.getElementById('photoOwnerConfirmed')?.checked;
  let photoCheckNote = null;
  if(selectedPhotos.length > 10) throw new Error('Можно загрузить не более 10 фотографий.');
  if(isRealty && !selectedPhotos.length) throw new Error('Для недвижимости добавьте хотя бы одну актуальную фотографию объекта.');
  if(isRealty && !photoOwnerConfirmed) throw new Error('Подтвердите, что фотографии актуальны и относятся к этому объекту.');
  if(selectedPhotos.length && !photoCategory) throw new Error('Фотографии доступны для всех разделов объявлений.');
  if(selectedPhotos.length){
    for(const photo of selectedPhotos){
      if(!['image/jpeg','image/png','image/webp'].includes(photo.type)) throw new Error('Можно загрузить только JPG, PNG или WebP.');
      if(photo.size > 5 * 1024 * 1024) throw new Error('Каждая фотография должна быть не больше 5 МБ.');
    }
    if(!ryadomAuthClient || !ryadomUserSession?.user?.id || !ryadomUserSession?.access_token) throw new Error('Чтобы загрузить фотографии, войдите в аккаунт через раздел «Профиль». Текстовое объявление можно отправить без фото.');
    for(let index=0; index<selectedPhotos.length; index++){
      const selectedPhoto = selectedPhotos[index];
      const ext = selectedPhoto.type === 'image/png' ? 'png' : selectedPhoto.type === 'image/webp' ? 'webp' : 'jpg';
      if(isRealty){ const note = await inspectRealtyPhoto(selectedPhoto); if(note) photoCheckNote = [photoCheckNote,note].filter(Boolean).join(' | '); }
      const uploadPhoto = isRealty ? await addRyadomWatermark(selectedPhoto) : selectedPhoto;
      const filePath = `users/${ryadomUserSession.user.id}/ads/${Date.now()}-${index}-${Math.random().toString(36).slice(2)}.${ext}`;
      const upload = await fetch(`${SUPABASE_URL}/storage/v1/object/ad-photos/${filePath}`, {method:'POST',headers:{apikey:SUPABASE_PUBLISHABLE_KEY,Authorization:'Bearer '+ryadomUserSession.access_token,'Content-Type':selectedPhoto.type,'x-upsert':'false'},body:uploadPhoto});
      if(!upload.ok) throw new Error('Не удалось загрузить фото «'+selectedPhoto.name+'»: '+await upload.text());
      imageUrls.push(`${SUPABASE_URL}/storage/v1/object/public/ad-photos/${filePath}`);
    }
    imageUrl = imageUrls[0] || null;
  }
  const payload = {
    user_id:ryadomUserSession.user.id,
    category:document.getElementById('category').value === 'Продажа недвижимости' ? 'Недвижимость' : document.getElementById('category').value,
    subcategory:document.getElementById('subcategory')?.value || null,
    title:document.getElementById('title').value.trim(),
    description:document.getElementById('description').value.trim(),
    price:document.getElementById('price').value.trim() || 'Не указана',

address:document.getElementById('address').value.trim(),
    latitude: latitude,
longitude: longitude,
contact:document.getElementById('contact').value.trim(),
    
    city:city,
    image_url:imageUrl,
    image_urls:imageUrls,
    photo_owner_confirmed:isRealty ? photoOwnerConfirmed : false,
    photo_check_note:isRealty ? photoCheckNote : null,
    property_type:isRealty ? (document.getElementById('propertyType').value || null) : null,
    deal_type:isRealty ? (document.getElementById('realtyDealType')?.value || 'Продажа') : null,
    rooms:isRealty && document.getElementById('propertyRooms').value !== '' ? Number(document.getElementById('propertyRooms').value) : null,
    area:isRealty && document.getElementById('propertyArea').value !== '' ? Number(document.getElementById('propertyArea').value) : null,
    seller_type:isSale ? (document.getElementById('sellerType')?.value || 'Собственник') : null,
    is_active:false
  };
    const response = await fetch(TABLE_URL, {
      method:'POST',
      headers:{
        apikey:SUPABASE_PUBLISHABLE_KEY,
        Authorization:'Bearer '+ryadomUserSession.access_token,
        'Content-Profile':'public',
        'Content-Type':'application/json',
        Prefer:'return=minimal'
      },
      body:JSON.stringify(payload)
    });
    if(!response.ok){
      const detail = await response.text();
      throw new Error(`HTTP ${response.status}: ${detail}`);
    }
    event.target.reset();
    window.ryadomTrackGoal?.('ad_submit_success');
    alert('Объявление принято и отправлено на модерацию. Его статус можно посмотреть в разделе «Мои объявления».');
    loadMyAds();
    navigate('home', document.querySelector('[data-view="home"]'));
  }catch(error){
    console.error('Не удалось отправить объявление:', error);
    alert('Не удалось отправить объявление. Ошибка: ' + error.message);
  }finally{
    button.disabled = false;
    button.textContent = 'Отправить на модерацию';
  }
});
const categorySelect = document.getElementById('category');
const photoField = document.getElementById('photoField');
function updatePhotoField(){
  if(photoField) photoField.style.display = 'block';
}
categorySelect?.addEventListener('change', () => { updatePhotoField(); updateSubcategoryOptions(); updateRealtyPhotoRules(); });
updateSubcategoryOptions();
const photoInput = document.getElementById('adPhoto');
const photoSelection = document.getElementById('photoSelection');
const photoPreview = document.getElementById('photoPreview');
photoInput?.addEventListener('change', () => {
  const files = Array.from(photoInput.files || []);
  const previews = document.getElementById('photoPreviews');
  if(files.length > 10){ alert('Можно выбрать не более 10 фотографий.'); photoInput.value=''; if(previews) previews.innerHTML=''; return; }
  const invalid=files.find(file=>!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5*1024*1024);
  if(invalid){ alert(!['image/jpeg','image/png','image/webp'].includes(invalid.type)?'Выберите фото в формате JPG, PNG или WebP.':'Размер каждого фото не должен превышать 5 МБ.'); photoInput.value=''; if(previews) previews.innerHTML=''; return; }
  photoSelection.textContent=files.length?'Выбрано фотографий: '+files.length+' из 10':'Можно выбрать до 10 разных фотографий.';
  if(previews){ previews.innerHTML=''; files.forEach((file,index)=>{ const img=document.createElement('img'); img.src=URL.createObjectURL(file); img.alt='Фотография '+(index+1); img.style.cssText='width:100%;height:100px;object-fit:cover;border-radius:10px;background:#f1f5f9'; previews.appendChild(img); }); }
});
updatePhotoField();
updateRealtyPhotoRules();

renderHome();

// Поиск работает и по нажатию Enter на мобильной и компьютерной клавиатуре.
const searchInput = document.getElementById('search');
if (searchInput) {
  searchInput.addEventListener('input', () => {
    const catalog=document.getElementById('catalog');
    if (!catalog?.classList.contains('active')) {
      currentCategory='Все объявления';
      document.getElementById('catalogTitle').textContent='Результаты поиска';
      navigate('catalog', document.querySelector('[data-view="catalog"]'));
    } else {
      currentCategory='Все объявления';
      document.getElementById('catalogTitle').textContent=searchInput.value.trim()?'Результаты поиска':'Каталог';
      renderCatalog();
    }
  });
  searchInput.addEventListener('keydown', event => {
    if (event.key === 'Enter') {
      event.preventDefault();
      searchItems();
    }
  });
}

  function initMap(){
  const mapSection=document.getElementById('map');
  if(!mapSection) return;
  if(window.ryadomMap){
    window.ryadomMap.invalidateSize();
    return;
  }
  if(!window.L){
    if(window.ryadomMapLoading) return;
    window.ryadomMapLoading=true;
    const css=document.createElement('link');
    css.rel='stylesheet';
    css.href='https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
    document.head.appendChild(css);
    const js=document.createElement('script');
    js.src='https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
    js.onload=()=>{window.ryadomMapLoading=false;initMap();};
    js.onerror=()=>{window.ryadomMapLoading=false;const box=document.getElementById('mapBox');if(box)box.innerHTML='<div style="padding:18px">Не удалось загрузить карту. Обновите страницу.</div>';};
    document.head.appendChild(js);
    return;
  }

  // Кластеризация подключается отдельно; если библиотека недоступна, карта продолжает работать.
  if(!window.L.markerClusterGroup && !window.ryadomClusterLoading && !window.ryadomClusterFailed){
    window.ryadomClusterLoading=true;
    const clusterCss=document.createElement('link');
    clusterCss.rel='stylesheet';
    clusterCss.href='https://unpkg.com/leaflet.markercluster@1.5.3/dist/MarkerCluster.css';
    document.head.appendChild(clusterCss);
    const clusterDefault=document.createElement('link');
    clusterDefault.rel='stylesheet';
    clusterDefault.href='https://unpkg.com/leaflet.markercluster@1.5.3/dist/MarkerCluster.Default.css';
    document.head.appendChild(clusterDefault);
    const clusterJs=document.createElement('script');
    clusterJs.src='https://unpkg.com/leaflet.markercluster@1.5.3/dist/leaflet.markercluster.js';
    clusterJs.onload=()=>{window.ryadomClusterLoading=false;initMap();};
    clusterJs.onerror=()=>{window.ryadomClusterLoading=false;window.ryadomClusterFailed=true;initMap();};
    document.head.appendChild(clusterJs);
    return;
  }

  const mapTitle=mapSection.querySelector('h2');
  if(mapTitle) mapTitle.textContent='Карта города';
  const caption=mapSection.querySelector('.map-caption');
  if(caption) caption.textContent='Организации и опубликованные объявления рядом с вами.';
  let controls=document.getElementById('mapControls');
  if(!controls){
    controls=document.createElement('div');
    controls.id='mapControls';
    controls.className='map-controls-compact';
    controls.innerHTML='<div class="map-legend"><span>🟣 Организации</span><span>🔵 Объявления</span></div>';
    mapSection.insertBefore(controls,document.getElementById('mapBox'));
  }

  window.ryadomMap=L.map('mapBox').setView([55.431,37.545],13);
  window.ryadomMap.attributionControl.setPrefix(false);
  L.tileLayer('https://tiles.api-maps.yandex.ru/v1/tiles/?x={x}&y={y}&z={z}&lang=ru_RU&l=map&projection=web_mercator&apikey=3e29a31e-897b-4a52-b230-8f8028e1dbf8',{attribution:'© Яндекс'}).addTo(window.ryadomMap);

  const mapStatus=document.getElementById('mapStatus');
  const makeGroup=()=>window.L.markerClusterGroup?L.markerClusterGroup({showCoverageOnHover:false,spiderfyOnMaxZoom:true,disableClusteringAtZoom:16,maxClusterRadius:48}):L.layerGroup();
  const orgLayer=makeGroup(), adLayer=makeGroup();
  orgLayer.addTo(window.ryadomMap); adLayer.addTo(window.ryadomMap);
  let allPlaces=[], allAds=[], activeCity='Подольск', nearbyCenter=null;
  const validPoint=item=>{
    const lat=Number(item.latitude),lon=Number(item.longitude);
    return Number.isFinite(lat)&&Number.isFinite(lon)&&Math.abs(lat)<=90&&Math.abs(lon)<=180&&!(lat===0&&lon===0);
  };
  const cityMatches=(item,city)=>{
    const value=String(item.city||'').toLowerCase();
    if(city==='Климовск') return value.includes('климовск');
    return value.includes('подольск')||!value.includes('климовск');
  };
  const popupNode=(tag,txt,className)=>{
    const node=document.createElement(tag);node.textContent=txt||'';if(className)node.className=className;return node;
  };
  const refreshMap=()=>{
    orgLayer.clearLayers();adLayer.clearLayers();
    const visiblePlaces=allPlaces.filter(p=>validPoint(p)&&cityMatches(p,activeCity));
    const visibleAds=allAds.filter(a=>validPoint(a)&&cityMatches(a,activeCity));
    visiblePlaces.forEach(place=>{
      const marker=L.circleMarker([Number(place.latitude),Number(place.longitude)],{radius:8,color:'#fff',weight:2,fillColor:'#704bd1',fillOpacity:1});
      const popup=document.createElement('div');popup.style.minWidth='190px';
      if(place.image_url&&/^https?:\/\//i.test(String(place.image_url))){const img=document.createElement('img');img.src=place.image_url;img.alt=place.name||'Фото организации';img.style.cssText='width:100%;max-height:110px;object-fit:cover;border-radius:8px;margin-bottom:7px';popup.appendChild(img);}
      popup.appendChild(popupNode('b',place.name||'Организация'));
      if(place.category)popup.appendChild(popupNode('p',place.category));
      if(place.address)popup.appendChild(popupNode('p','⌖ '+place.address));
      if(place.provider_type==='private_master'){popup.appendChild(popupNode('p','🔒 Телефон доступен после входа в аккаунт.'));}
      const detail=document.createElement('button');detail.type='button';detail.textContent='Открыть карточку';detail.style.cssText='margin-top:7px;padding:8px 11px;border:0;border-radius:9px;background:#704bd1;color:#fff;font-weight:700';
      detail.addEventListener('click',async()=>{
        window.ryadomMap.closePopup();
        navigate('catalog',document.querySelector('[data-view="catalog"]'));
        await loadPlaces();
        const card=document.querySelector('.place-card[data-place-id="'+CSS.escape(String(place.id))+'"]');
        if(card){card.scrollIntoView({behavior:'smooth',block:'center'});card.click();}
        else if(mapStatus)mapStatus.textContent='Карточка организации не найдена в каталоге.';
      });
      popup.appendChild(detail);marker.bindPopup(popup);orgLayer.addLayer(marker);
    });
    visibleAds.forEach(ad=>{
      const marker=L.circleMarker([Number(ad.latitude),Number(ad.longitude)],{radius:7,color:'#fff',weight:2,fillColor:'#2585d8',fillOpacity:1});
      const popup=document.createElement('div');popup.appendChild(popupNode('b',ad.title||'Объявление'));
      if(ad.price)popup.appendChild(popupNode('p',ad.price));
      if(ad.address)popup.appendChild(popupNode('p','⌖ '+ad.address));
      const open=document.createElement('button');open.type='button';open.textContent='Открыть объявление';open.style.cssText='padding:8px 10px;border:0;border-radius:8px;background:#2585d8;color:#fff;font-weight:700';
      open.addEventListener('click',()=>{window.ryadomMap.closePopup();const known=allItems().find(x=>String(x.id)===String(ad.id));if(!known)liveItems.push({...ad,cat:ad.category,desc:ad.description,price:ad.price||'Цена не указана'});openAd(ad.id);});
      popup.appendChild(open);marker.bindPopup(popup);adLayer.addLayer(marker);
    });
    if(mapStatus)mapStatus.textContent='Организаций на карте: '+visiblePlaces.length+'. Объявлений: '+visibleAds.length+'.';
    controls.querySelectorAll('[data-map-city]').forEach(button=>{const selected=button.dataset.mapCity===activeCity;button.className=selected?'primary':'secondary';});
  };

  if(mapStatus)mapStatus.textContent='Загружаем организации и объявления…';
  Promise.all([
    fetch(PLACES_URL+'?select=id,name,description,category,city,address,website,image_url,latitude,longitude&is_active=eq.true',{headers:{apikey:SUPABASE_PUBLISHABLE_KEY,'Accept-Profile':'public'}}).then(r=>{if(!r.ok)throw new Error('places HTTP '+r.status);return r.json();}),
    fetch(TABLE_URL+'?select=id,title,description,category,price,address,city,latitude,longitude&is_active=eq.true&latitude=not.is.null&longitude=not.is.null',{headers:{apikey:SUPABASE_PUBLISHABLE_KEY,'Accept-Profile':'public'}}).then(r=>{if(!r.ok)throw new Error('ads HTTP '+r.status);return r.json();})
  ]).then(([places,ads])=>{allPlaces=Array.isArray(places)?places:[];allAds=Array.isArray(ads)?ads:[];refreshMap();})
   .catch(error=>{console.error('Ошибка карты:',error);if(mapStatus)mapStatus.textContent='Не удалось загрузить данные карты. Проверьте подключение и обновите страницу.';});


}
  function openAd(id) {
  const ad = allItems().find(x => String(x.id) === String(id));
  if (!ad) return;

  const old = document.getElementById('adDetails');
  if (old) old.remove();

  const modal = document.createElement('div');
  modal.id = 'adDetails';
  modal.className = 'ad-modal';
  modal.innerHTML = `
    <section class="ad-dialog" role="dialog" aria-modal="true" aria-labelledby="adDialogTitle">
      <div class="ad-dialog-head">
        <div>
          <div class="ad-dialog-category">${esc(ad.category || ad.cat || 'Объявление')}</div>
          <h2 id="adDialogTitle">${esc(ad.title || 'Объявление')}</h2>
        </div>
        <button type="button" class="ad-dialog-close" aria-label="Закрыть окно">×</button>
      </div>
      ${(Array.isArray(ad.image_urls) && ad.image_urls.length ? ad.image_urls : (ad.image_url ? [ad.image_url] : [])).filter(url => /^(https?:\/\/)/i.test(String(url))).map((url,index) => `<img class="ad-dialog-photo" src="${esc(url)}" alt="${esc(ad.title || "Listing photo")} — фото ${index+1}" loading="lazy">`).join("")}
      <p class="ad-dialog-price">${esc(ad.price || 'Цена не указана')}</p>
      ${(ad.description || ad.desc) ? `<p>${esc(ad.description || ad.desc)}</p>` : ''}
      <div class="ad-dialog-meta">
        ${/недвиж/.test(String(ad.category || ad.cat || '').toLowerCase()) && (ad.property_type || ad.deal_type || ad.rooms || ad.area) ? `<div class="realty-specs realty-dialog-specs">${ad.property_type ? `<span>🏠 ${esc(ad.property_type)}</span>` : ''}${ad.deal_type ? `<span>↔ ${esc(ad.deal_type)}</span>` : ''}${ad.rooms ? `<span>▦ ${esc(ad.rooms)} комн.</span>` : ''}${ad.area ? `<span>▱ ${esc(String(ad.area).replace('.',','))} м²</span>` : ''}</div>` : ''}
        <p>📍 ${esc(ad.city || 'Подольск')}</p>
        ${ad.address ? `<p>⌖ ${esc(ad.address)}</p>` : ''}
      </div>
}
      <div class="ad-dialog-contact"><button type="button" class="show-ad-contact">Показать телефон / контакт</button><div class="ad-contact-result" aria-live="polite"></div></div>
    </section>
  `;

  const closeButton = modal.querySelector('.ad-dialog-close');
  const returnFocus = document.activeElement;
  const closeModal = () => {
    document.removeEventListener('keydown', onAdModalKeydown);
    modal.remove();
    if(returnFocus && typeof returnFocus.focus === 'function') returnFocus.focus();
  };
  const onAdModalKeydown = event => {
    if (event.key === 'Escape') closeModal();
  };
  document.body.appendChild(modal);
  closeButton.addEventListener('click', closeModal);
  modal.addEventListener('click', event => {
    if (event.target === modal) closeModal();
  });
  document.addEventListener('keydown', onAdModalKeydown);
  const showContactButton = modal.querySelector('.show-ad-contact');
  const contactResult = modal.querySelector('.ad-contact-result');
  showContactButton.addEventListener('click', async () => {
    showContactButton.disabled = true;
    showContactButton.textContent = 'Загружаем…';
    contactResult.textContent = '';
    try {
      const response = await fetch(`${SUPABASE_URL}/functions/v1/reveal-ad-contact`, {
        method: 'POST',
        headers: {
          apikey: SUPABASE_PUBLISHABLE_KEY,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ id: String(ad.id) })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Не удалось получить контакт');
      const contact = String(data.contact || '').trim();
      if (!contact) throw new Error('Контакт не указан');
      const link = document.createElement('a');
      link.textContent = contact;
      link.href = /^\+?[\d\s()\-]+$/.test(contact) ? 'tel:' + contact.replace(/[^+\d]/g, '') : '#';
      if (link.href === '#') link.removeAttribute('href');
      link.className = 'ad-contact-value';
      contactResult.replaceChildren(link);
      showContactButton.textContent = 'Контакт показан';
    } catch (error) {
      contactResult.textContent = error.message || 'Ошибка загрузки контакта';
      showContactButton.disabled = false;
      showContactButton.textContent = 'Попробовать ещё раз';
    }
  });
  closeButton.focus();
}
  // Каталог мастеров загружается при первом открытии каталога, а не при старте главной.
  loadHomeOrganizations();
  loadHomeMasters();

  loadAds();
