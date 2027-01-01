(function(){
  const launcher=document.getElementById('ryadomAssistantLauncher');
  const panel=document.getElementById('ryadomAssistantWindow');
  const backdrop=document.getElementById('ryadomAssistantBackdrop');
  const close=document.getElementById('ryadomAssistantClose');
  const form=document.getElementById('ryadomAssistantForm');
  const input=document.getElementById('ryadomAssistantInput');
  const send=form?.querySelector('button[type="submit"]');
  const messages=document.getElementById('ryadomAssistantMessages');
  if(!launcher||!panel||!backdrop||!close||!form||!input||!messages||!send)return;
  let busy=false;
  let previousFocus=null;
  const hint=document.getElementById('ryadomAssistantHint');
  const dismissedKey='ryadomAssistantHintDismissedAt';
  const dayMs=24*60*60*1000;
  let hintTimer=null,hideHintTimer=null;
  let dismissedRecently=false;
  try{dismissedRecently=Date.now()-Number(localStorage.getItem(dismissedKey)||0)<dayMs;}catch(e){}
  function showLauncher(){launcher.classList.add('is-available');}
  function showHint(){
    if(!hint||dismissedRecently)return;
    hint.hidden=false;
    requestAnimationFrame(()=>hint.classList.add('is-visible'));
    showLauncher();
    hideHintTimer=window.setTimeout(()=>hideHint(),8000);
  }
  function hideHint(){
    if(!hint)return;
    hint.classList.remove('is-visible');
    window.setTimeout(()=>{hint.hidden=true;},250);
  }
  if(hint){
    if(dismissedRecently){showLauncher();}
    else{hintTimer=window.setTimeout(showHint,10000);}
    hint.addEventListener('click',()=>{hideHint();toggle(true);});
  }else{showLauncher();}
  function toggle(open){
    if(open){
      previousFocus=document.activeElement;
      panel.hidden=false;backdrop.hidden=false;
      requestAnimationFrame(()=>{panel.classList.add('is-open');backdrop.style.opacity='1';});
      document.body.classList.add('ryadom-assistant-open');
      panel.setAttribute('aria-hidden','false');
      launcher.setAttribute('aria-expanded','true');
      window.setTimeout(()=>{if(!panel.hidden)input.focus({preventScroll:true});},120);
    }else{
      panel.classList.remove('is-open');backdrop.style.opacity='0';
      dismissedRecently=true;
      try{localStorage.setItem(dismissedKey,String(Date.now()));}catch(e){}
      hideHint();
      showLauncher();
      panel.setAttribute('aria-hidden','true');
      launcher.setAttribute('aria-expanded','false');
      document.body.classList.remove('ryadom-assistant-open');
      window.setTimeout(()=>{if(panel.getAttribute('aria-hidden')==='true'){panel.hidden=true;backdrop.hidden=true;}},300);
      if(previousFocus&&typeof previousFocus.focus==='function')previousFocus.focus({preventScroll:true});
    }
  }
  launcher.addEventListener('click',()=>toggle(panel.hidden||panel.getAttribute('aria-hidden')==='true'));
  close.addEventListener('click',()=>toggle(false));
  backdrop.addEventListener('click',()=>toggle(false));
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&panel.getAttribute('aria-hidden')==='false')toggle(false);});
  function scrollMessages(){messages.scrollTop=messages.scrollHeight;}
  function add(text,who){const node=document.createElement('div');node.className='ryadom-assistant-msg'+(who==='user'?' user':'');node.textContent=text;messages.appendChild(node);scrollMessages();return node;}
  function answer(q){
    const t=q.toLowerCase();
    if(/мастер|услуг|сантех|электрик|ремонт/.test(t))return 'Чтобы найти специалиста, откройте раздел «Услуги и мастера» в каталоге. Там можно посмотреть предложения и контакты исполнителей.';
    if(/афиш|меропр|куда сход|выходн|дет[её]й|реб[её]нк|концерт|выставк/.test(t))return 'События и идеи для досуга собраны в разделе «Афиша». Выберите его в меню сайта, чтобы посмотреть доступные мероприятия.';
    if(/объявлен|продать|купить|разместить|добавить/.test(t))return 'Для публикации нажмите «Добавить» в нижнем меню, выберите подходящую категорию и заполните форму. Объявление появится после проверки.';
    if(/недвиж|квартир|дом|участ|аренд/.test(t))return 'Объекты недвижимости находятся в разделе «Недвижимость». Выберите тип объекта и просмотрите предложения.';
    if(/организац|магазин|кафе|адрес|телефон|рядом/.test(t))return 'Организации можно искать через «Каталог» и строку поиска на главной странице. Откройте карточку, чтобы посмотреть адрес и контакты.';
    if(/карта|как добрат|маршрут/.test(t))return 'Откройте раздел «Карта» в нижнем меню. На карте можно посмотреть расположение отмеченных мест.';
    if(/поддерж|администрац|ошибк|проблем/.test(t))return 'Опишите, что произошло, и я постараюсь подсказать, как решить вопрос.';
    return 'Я пока подсказываю по основным разделам сайта. Уточните, что ищете: мастера, организацию, недвижимость, объявление или мероприятие.';
  }
  const assistantEndpoint='https://abwqkyvlcdnbpaslghma.supabase.co/functions/v1/ryadom-assistant';
  const assistantPublicKey='sb_publishable_iHMlkBfEmPjGjJNIRctdxw_1u92gjfS';
  async function ask(q){
    const clean=String(q||'').trim();if(!clean||busy)return;
    busy=true;send.disabled=true;send.textContent='…';
    add(clean,'user');input.value='';
    const waiting=add('Подбираю ответ…','assistant');
    const controller=new AbortController();
    const timeout=window.setTimeout(()=>controller.abort(),20000);
    try{
      const response=await fetch(assistantEndpoint,{method:'POST',headers:{'Content-Type':'application/json','apikey':assistantPublicKey},body:JSON.stringify({question:clean}),signal:controller.signal});
      const data=await response.json();
      if(!response.ok||!data.answer)throw new Error(data.message||data.error||'Помощник пока не подключён');
      waiting.textContent=data.answer;
    }catch(error){
      waiting.textContent=error.name==='AbortError'?'Ответ задерживается. Попробуйте ещё раз или воспользуйтесь подсказками ниже.':answer(clean);
    }finally{
      window.clearTimeout(timeout);busy=false;send.disabled=false;send.textContent='➤';scrollMessages();
    }
  }
  form.addEventListener('submit',e=>{e.preventDefault();ask(input.value);});
  document.getElementById('ryadomAssistantQuick')?.addEventListener('click',e=>{const b=e.target.closest('button[data-question]');if(b)ask(b.dataset.question);});
  if(window.visualViewport){
    const adjustForKeyboard=()=>{if(panel.getAttribute('aria-hidden')==='false'&&window.innerWidth<700){panel.style.height=Math.max(280,window.visualViewport.height)+'px';}};
    window.visualViewport.addEventListener('resize',adjustForKeyboard);
    window.visualViewport.addEventListener('scroll',adjustForKeyboard);
    input.addEventListener('focus',adjustForKeyboard);
    input.addEventListener('blur',()=>{panel.style.height='';});
  }
})();
