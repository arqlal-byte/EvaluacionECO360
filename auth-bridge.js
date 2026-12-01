/* ECO360 · Puente autenticado GitHub ↔ Apps Script.
   Solo el ID aleatorio de la solicitud viaja en la consulta GET.
   Contraseña y token exclusivamente en el cuerpo POST HTTPS. */
const ECO360_AUTH_BRIDGE=(()=>{
 'use strict';
 const endpoint='https://script.google.com/macros/s/AKfycbyYfau3oEdwrb4eoPjep-LbJijamSxF78QTVdj9jiNhP0DeMRJWCwb5zkKhMhMz8H7I/exec';
 const key='eco360:auth';
 function random(){
  if(!crypto || !crypto.getRandomValues)throw new Error('Se necesita HTTPS.');
  return Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('');
 }
 function poll(rid){
  return new Promise((resolve,reject)=>{
   const callback='eco360cb_'+random(),script=document.createElement('script');let closed=false;
   function done(err,value){if(closed)return;closed=true;clearTimeout(timer);script.remove();delete window[callback];err?reject(err):resolve(value)}
   const timer=setTimeout(()=>done(new Error('Tiempo de espera de conexión agotado.')),12000);
   window[callback]=r=>r&&r.ok?done(null,r.data):done(new Error(r&&r.error||'Respuesta inválida.'));
   script.onerror=()=>done(new Error('No se pudo conectar con Apps Script.'));
   const u=new URL(endpoint);
   Object.entries({eco360Api:'1',accion:'resultado',rid,callback}).forEach(([k,v])=>u.searchParams.set(k,v));
   script.referrerPolicy='no-referrer';script.src=u.href;document.head.appendChild(script);
  });
 }
 async function invoke(action,payload={},timeoutMs){
  const rid=random(),frame=document.createElement('iframe'),form=document.createElement('form');
  frame.hidden=true;frame.name='eco360_post_'+rid;frame.title='Solicitud segura';frame.referrerPolicy='no-referrer';
  form.hidden=true;form.method='POST';form.action=endpoint;form.target=frame.name;
  Object.entries({eco360Api:'1',accion:action,rid,payload:JSON.stringify(payload)}).forEach(([k,v])=>{
   const i=document.createElement('input');i.type='hidden';i.name=k;i.value=v;form.appendChild(i);
  });
  document.body.append(frame,form);
  const start=Date.now(),limit=timeoutMs||(action==='autenticar'?40000:action==='guardar'||action==='lider_guardar'?100000:65000);
  try{
   form.submit();await new Promise(r=>setTimeout(r,650));let errors=0;
   while(Date.now()-start<limit){
    try{
     const r=await poll(rid);
     if(!r||r.pendiente){await new Promise(ok=>setTimeout(ok,800));continue}
     if(r.ok!==true)throw Object.assign(new Error(r.error||'Operación no confirmada.'),{confirmed:true});
     return r;
    }catch(e){if(e.confirmed||++errors>=3)throw e;await new Promise(ok=>setTimeout(ok,900))}
   }
   throw new Error('El servidor no confirmó la operación. Revisa antes de repetir.');
  }finally{form.remove();frame.remove()}
 }
 function getSession(){
  try{const s=JSON.parse(sessionStorage.getItem(key)||'null');
   return s&&/^[a-f0-9]{64}$/i.test(s.token||'')&&/^\d{1,12}$/.test(s.nomina||'')&&
    ['lider','trabajador'].includes(s.modalidad)&&Date.now()-s.ts<7200000?s:null;
  }catch(_){return null}
 }
 function clearSession(){
  ['eco360:auth','eco360:nomina','eco360:ciclo','eco360:handoff:lider','eco360:handoff:trabajador','eco360:handoff:formulario'].forEach(k=>sessionStorage.removeItem(k));
 }
 function setSession(s){
  const n=String(s&&s.nomina||'').replace(/^0+(?=\d)/,''),c=String(s&&s.cicloId||'');
  if(!s||!/^[a-f0-9]{64}$/i.test(s.token||'')||!/^\d{1,12}$/.test(n)||!/^\d{4}$/.test(c)||
    !['lider','trabajador'].includes(s.modalidad))throw new Error('Sesión inválida.');
  const auth={token:s.token,nomina:n,cicloId:c,modalidad:s.modalidad,ts:Date.now()};
  sessionStorage.setItem(key,JSON.stringify(auth));
  sessionStorage.setItem('eco360:nomina',n);sessionStorage.setItem('eco360:ciclo',c);
  return auth;
 }
 function protectedCall(action,payload={}){
  const s=getSession();
  if(!s){clearSession();return Promise.reject(new Error('Sesión caducada. Ingresa nuevamente.'))}
  return invoke(action,Object.assign({},payload,{tokenAcceso360:s.token}));
 }
 function close(){
  const s=getSession();clearSession();
  return s?invoke('cerrar_sesion',{tokenAcceso360:s.token},20000).catch(()=>{}):Promise.resolve();
 }
 return Object.freeze({invoke,protectedCall,getSession,setSession,clearSession,close});
})();
