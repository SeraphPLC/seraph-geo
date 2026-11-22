'use strict';
/* Cosmetic preference only. Never modifies GIS feature styling or external requests. */
(()=>{
 const KEY='seraph-geo-web-desktop-skin-v1';
 const applied=()=>{try{return localStorage.getItem(KEY)==='green'?'green':'blue'}catch{return 'blue'}};
 const set=choice=>{
   const desired=choice==='green'?'green':'blue';
   const el=document.getElementById('seraphUiSkin');
   if(el)el.disabled=desired==='green';
   const control=document.getElementById('seraphSkinSelect');
   if(control)control.value=desired;
   document.documentElement.dataset.seraphSkin=desired;
   try{localStorage.setItem(KEY,desired)}catch{}
 };
 document.addEventListener('DOMContentLoaded',()=>{
   const box=document.getElementById('seraphSkinSelect');
   set(applied());
   box?.addEventListener('change',()=>set(box.value));
 });
})();
