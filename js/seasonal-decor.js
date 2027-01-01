(function(){
  const today=new Date();
  const year=today.getFullYear(), month=today.getMonth()+1, day=today.getDate();
  const dateKey=month*100+day;
  let theme=null;
  const inRange=(start,end)=>dateKey>=start&&dateKey<=end;
  if(month===12||(month===1&&day<=15)) theme={name:'new-year',icons:['❄','❄','❄'],label:'Новогоднее оформление'};
  else if(inRange(220,223)) theme={name:'defender',icons:['✦','🎖️','✦'],label:'Праздничное оформление ко Дню защитника Отечества'};
  else if(inRange(306,308)) theme={name:'spring',icons:['✿','🌷','✿'],label:'Весеннее оформление к 8 Марта'};
  else if(inRange(401,415)||inRange(420,505)) {
    // Православная Пасха: дата вычисляется для текущего года.
    const a=year%19,b=Math.floor(year/100),c=year%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3);
    const h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451);
    const easterMonth=Math.floor((h+l-7*m+114)/31),easterDay=((h+l-7*m+114)%31)+1;
    const easterDate=new Date(year,easterMonth-1,easterDay);
    const orthodoxOffset=Math.round((easterDate-new Date(year,easterMonth-1,easterDay))/86400000);
    const easterKey=easterMonth*100+easterDay;
    if(Math.abs((new Date(year,month-1,day)-new Date(year,easterMonth-1,easterDay))/86400000)<=7)
      theme={name:'easter',icons:['✿','🥚','✿'],label:'Пасхальное оформление'};
  }
  if(!theme&&inRange(508,509)) theme={name:'victory',icons:['✦','🎗️','✦'],label:'Памятное оформление ко Дню Победы'};
  if(!theme&&inRange(526,601)) theme={name:'children',icons:['☀️','🎈','✦'],label:'Праздничное оформление ко Дню защиты детей'};
  if(!theme&&inRange(825,901)) theme={name:'school',icons:['✦','📚','✦'],label:'Оформление ко Дню знаний'};
  if(!theme&&inRange(1001,1130)) theme={name:'autumn',icons:['🍂','✦','🍁'],label:'Осеннее оформление'};
  if(!theme)return;
  const header=document.querySelector('header');
  if(!header)return;
  const decor=document.createElement('div');
  decor.className='ryadom-seasonal-decor '+theme.name;
  decor.setAttribute('aria-hidden','true');
  decor.setAttribute('title',theme.label);
  decor.innerHTML=theme.icons.map(icon=>'<span>'+icon+'</span>').join('');
  header.appendChild(decor);
})();
