function quickSearch(value){
 const input=document.getElementById('search');
 if(!input) return;
 input.value=value;
 searchItems();
}
