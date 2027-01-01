/* Установка PWA из постоянной кнопки нижней навигации */
(function(){
  const button=document.getElementById('homeInstallButton');
  if(!button) return;
  let deferredPrompt=null;
  const isIOS=/iphone|ipad|ipod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  const isStandalone=()=>window.matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
  const showInstallHelp=(message)=>window.alert(message);
  if(isStandalone()){
    button.querySelector('small').textContent='Установлено';
    button.disabled=true;
    button.setAttribute('aria-label','Приложение РЯДОМ уже установлено');
  }
  window.addEventListener('beforeinstallprompt',event=>{
    event.preventDefault();
    deferredPrompt=event;
    button.disabled=false;
  });
  window.addEventListener('appinstalled',()=>{
    deferredPrompt=null;
    button.querySelector('small').textContent='Установлено';
    button.disabled=true;
    button.setAttribute('aria-label','Приложение РЯДОМ уже установлено');
  });
  button.addEventListener('click',async()=>{
    if(isStandalone()) return;
    if(deferredPrompt){
      deferredPrompt.prompt();
      const choice=await deferredPrompt.userChoice;
      deferredPrompt=null;
      if(choice&&choice.outcome==='accepted') showInstallHelp('Началась установка РЯДОМ.');
      return;
    }
    if(isIOS){
      showInstallHelp('В Safari нажмите «Поделиться» (квадрат со стрелкой вверх), затем «На экран Домой» и «Добавить».');
    }else if(/android/i.test(navigator.userAgent)){
      showInstallHelp('Откройте меню браузера ⋮ и выберите «Установить приложение» или «Добавить на главный экран».');
    }else{
      showInstallHelp('Откройте меню браузера и выберите «Установить приложение» или «Создать ярлык».');
    }
  });
})();
