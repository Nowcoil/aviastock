'use strict'
const native=!!window.Host
let pending=Promise.resolve(),storage,version=0,failed=false,updateWorker,offline=''
function store(data,restore){
 return new Promise((resolve,reject)=>{
 const tx=storage.transaction('stock','readwrite'),s=tx.objectStore('stock')
 tx.oncomplete=()=>{version++;resolve(true)}
 tx.onabort=()=>reject(Error('Запись не выполнена. Проверьте место или закройте другие окна AviaStock.'))
 let r=s.get('version')
 r.onsuccess=()=>{
 if((r.result||0)!==version)return tx.abort()
 const prev=s.get(1)
 prev.onsuccess=()=>{if(prev.result)s.put(prev.result,restore?2:3);s.put(data,1);s.put(version+1,'version')}
 }
 })
}
function sendWeb(encoded,mode,pdf){
 const type=pdf?'application/pdf':'application/json'
 const file=new File([Uint8Array.from(atob(encoded),c=>c.charCodeAt(0))],'AviaStock_'+today()+'_'+Date.now()+(pdf?'.pdf':'.json'),{type})
 if(mode==='share'&&navigator.canShare?.({files:[file]})){navigator.share({files:[file]}).catch(e=>{if(e.name!=='AbortError')alert('Используйте сохранение в Файлы')});return true}
 const a=document.createElement('a');a.href=URL.createObjectURL(file)
 if(['print','view'].includes(mode)){a.target='_blank';if(mode==='print')void 0}
 else a.download=file.name
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),180000);return true
}
async function webDB(){
 window.Host={leave:()=>{},send:sendWeb,save:(data,restore)=>{
 pending=pending.then(()=>store(data,restore)).catch(e=>{failed=true;alert(e.message);location.reload();throw e})
 return true}}
 return new Promise((resolve,reject)=>{
 let r=indexedDB.open('aviastock',1)
 r.onupgradeneeded=()=>r.result.createObjectStore('stock')
 r.onerror=()=>reject(r.error)
 r.onsuccess=()=>{
 storage=r.result
 const s=storage.transaction('stock').objectStore('stock'),v=s.get('version'),a=s.get(1)
 a.onsuccess=()=>{version=v.result||0;resolve(a.result||'')}
 a.onerror=()=>reject(a.error)
 }
 })
}
async function envelope(data){return JSON.stringify({data,hash:await checksum(data)})}
let requested=false
async function backup(mode){
 try{
 validate(db);const data=JSON.stringify({format:'AviaStock',version:6,created:now(),stock:db})
 if(Host.send(encode(await envelope(data)),mode,false)===false)throw Error('Файл не создан')
 requested=true;settings()
 }catch(e){alert(e.message)}
}
function backupUI(){
 return (native&&Host.hasLegacy?.()?btn('Выгрузить архив до перехода на 2.0',async()=>Host.send(encode(await envelope(Host.load(4))),'save',false)):'')+card('<b>Резервное копирование</b><small>Последний подтверждённый экспорт · '+(db.exported?time(db.exported):'нет')+'<br>Позиций · '+db.parts.length+' · серий · '+db.series.length+' · отборов · '+db.jobs.length+'</small>'+
 btn('Сохранить файл',()=>backup('save'))+btn('Поделиться',()=>backup('share'))+
 (requested?go('Подтверждаю сохранение файла',()=>{if(confirm('Проверили файл вне приложения?')){requested=false;db.exported=now();delete db.snooze;commit();settings()}}):'')+
 field('restore','Восстановить из файла','','file')+field('days','Напоминать через дней · 0 отключает',db.days,'number')+
 btn('Сохранить период',()=>{if(!valid(val('days'),0)||+val('days')>3650)return alert('Укажите 0–3650 дней');db.days=+val('days');delete db.snooze;commit();settings()}))
}
async function readBackup(file){
 if(!file)return
 try{
 const {data,hash}=JSON.parse(await file.text())
 if(typeof data!=='string'||await checksum(data)!==hash)throw Error('Неверная контрольная сумма')
 const b=JSON.parse(data)
 if(b.format==='AviaStock'&&(![5,6].includes(b.version)||b.stock?.version!==b.version||!Number.isFinite(Date.parse(b.created))))throw Error('Несовместимая версия копии')
 if(b.format&&b.format!=='AviaStock')throw Error('Неизвестный формат');if(!b.format&&![1,2,3,4].includes(b.version))throw Error('Неизвестный формат')
 const d=b.format?migrate(b.stock):migrate(b)
 page('Восстановление',settings,()=>card('Позиций · '+d.parts.length+' · серий · '+d.series.length+' · отборов · '+d.jobs.length+'<p>Все текущие данные будут заменены. Сначала можно сохранить страховочную копию и заново выбрать файл.</p>')+
 btn('Сохранить текущие данные',()=>backup('save'))+go('Заменить данные',async()=>{
 if(!confirm('Заменить текущие данные без объединения?'))return
 try{await replaceStock(d)}catch(e){alert(e.message)}
 })+btn('Отмена',settings))
 }catch(e){alert('Копия отклонена. '+e.message)}
}
async function replaceStock(d){
 await pending
 const data=JSON.stringify(d)
 main.inert=true
 try{if(native?!Host.save(data,true):!await store(data,true))throw Error('Запись не выполнена')}finally{main.inert=false}
 requested=false;db=d;resetIndex();emergency=false;home()
}
function notices(){
 if(!$('notice'))return
 $('notice').innerHTML=(offline?card(esc(offline)):'')+(updateWorker?btn('Обновить приложение',async()=>{await pending;updateWorker.postMessage('activate')}):'')+
 (db.days&&Date.now()>Date.parse(db.exported||db.since)+db.days*86400000&&!(db.snooze>Date.now())?card('Пора сохранить резервную копию'+btn('Настройки',settings)+btn('Отложить на сутки',()=>{db.snooze=Date.now()+86400000;commit();home()})):'')
}
async function prepareOffline(){
 offline='Подготовка автономного режима. Пока не отключайте интернет.'
 try{
 const sw=navigator.serviceWorker,r=await sw.register('./sw.js')
 const offer=()=>{updateWorker=r.waiting;notices()}
 if(r.waiting)offer()
 r.onupdatefound=()=>{const w=r.installing;w.onstatechange=()=>{if(w.state==='installed'&&r.active)setTimeout(offer,200)}}
 sw.oncontrollerchange=()=>{if(updateWorker)location.reload()}
 await sw.ready;offline=''
 }catch{offline='Автономный режим не готов. Проверьте HTTPS и доступ к хранилищу.'}
 notices()
}
async function boot(){
 try{
 if(!native)prepareOffline()
 let raw=native?Host.load(1):await webDB()
 if(typeof raw!=='string')throw Error('Хранилище недоступно')
 db=defaults()
 if(raw){
 const src=JSON.parse(raw),d=migrate(src)
 if(src.version<5){
 page('Переход на AviaStock 2.0',()=>Host.leave(),()=>card('Сохраните полную базу 1.x с историей движений. В 2.0 останутся количества на дату пересчёта и списки отборов.')+
 go('Сохранить полную копию 1.x',async()=>{
 if(native&&Host.preserve&&!Host.preserve())return alert('Не удалось создать внутренний архив. Переход остановлен.');if(Host.send(encode(await envelope(raw)),'save',false)===false)return alert('Не удалось создать файл')
 $('continue').hidden=false
 })+'<div hidden id=continue>'+btn('Копия проверена · перейти на 2.0',async()=>{
 if(confirm('Вы проверили сохранённый файл? Перейти на справочный учёт?'))try{await replaceStock(d)}catch(e){alert(e.message)}
 })+'</div>')
 return
 }
 db=d
 }
 emergency=false;matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change',applyTheme);home()
 }catch(e){main.textContent='База не изменена. Ошибка открытия · '+e.message
 if(native&&Host.load(1)){const b=document.createElement('button');b.textContent='Выгрузить исходные данные';b.onclick=async()=>Host.send(encode(await envelope(Host.load(1))),'save',false);main.append(b)}}
}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&stream){stream.getTracks().forEach(t=>t.stop());epoch++;if($('msg'))$('msg').textContent='Камера остановлена. Нажмите «Перезапустить камеру».'}})
boot()

