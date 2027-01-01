/* Прямой переход с SEO-страниц сразу в каталог частных мастеров */
(function(){
  function openMasterCatalog(){
    if(window.location.hash !== '#services') return;
    if(typeof window.showCategory === 'function'){
      window.showCategory('Услуги и мастера');
      window.history.replaceState(null, '', window.location.pathname + window.location.search + '#catalog');
    }
  }
  if(document.readyState === 'loading'){
    document.addEventListener('DOMContentLoaded', function(){ setTimeout(openMasterCatalog, 0); }, {once:true});
  } else {
    setTimeout(openMasterCatalog, 0);
  }
})();
