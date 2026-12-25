'use strict'
let writingFailed=false,restoring=false
function emergencyFile(data){
 try{
 if(native){
 if(Host.send(encode(data),'save',false)===false)throw Error()
 }else{
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([data],{type:'application/json'}))
 a.download='AviaStock-RAW-'+Date.now()+'.json'
 document.body.append(a);a.click();a.remove()
 setTimeout(()=>URL.revokeObjectURL(a.href),120000)
 }
 }catch{alert('Не удалось выгрузить файл. Проверьте свободное место.')}
}
function rescueButton(target,title,fn){
 const b=document.createElement('button');b.textContent=title;b.onclick=fn;target.append(b);return b
}
function writeProblem(reason){
 if(writingFailed)return
 writingFailed=true
 const cover=document.createElement('div')
 cover.style.cssText='position:fixed;inset:0;z-index:9999;background:#102542cc;display:grid;place-items:center;padding:16px;overflow:auto'
 const panel=document.createElement('section')
 panel.textContent='Изменения не сохранены. '+reason+' Данные остаются в памяти до закрытия. Повторите запись или сохраните копию.'
 const retry=rescueButton(panel,'Повторить сохранение',async()=>{
 retry.disabled=true
 try{
 const raw=JSON.stringify(db)
 if(native?!Host.save(raw,false):!await store(raw,false))throw Error()
 writingFailed=false;cover.remove();main.inert=false;home()
 }catch{alert('Запись не выполнена. Проверьте свободное место и другие открытые окна. Сохраните аварийную копию.')}
 finally{retry.disabled=false}
 })
 rescueButton(panel,'Сохранить аварийную копию',async()=>{
 const raw=JSON.stringify(db)
 try{
 const wrapped=await envelope(JSON.stringify({format:'AviaStock',version:6,created:now(),stock:db}))
 if(Host.send(encode(wrapped),'save',false)===false)throw Error()
 }catch{emergencyFile(raw)}
 })
 main.inert=true;cover.append(panel);document.body.append(cover);retry.focus()
}
function saveChanges(raw,restore){
 if(native){
 try{if(Host.save(raw,restore))return}catch{}
 writeProblem('Ошибка записи Android.')
 return
 }
 pending=pending.then(()=>writingFailed?false:store(raw,restore)).catch(e=>{writeProblem(e.message);return false})
}
async function safetyFile(){
 try{
 let raw
 if(native)raw=Host.load(2)
 else raw=await new Promise((ok,no)=>{
 const q=storage.transaction('stock').objectStore('stock').get(2)
 q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)
 })
 if(!raw)return alert('Нет предыдущего снимка')
 const stock=JSON.parse(raw)
 const data=stock.version>=5?JSON.stringify({format:'AviaStock',version:stock.version,created:now(),stock}):raw
 if(Host.send(encode(await envelope(data)),'save',false)===false)throw Error()
 }catch{alert('Страховочная копия недоступна')}
}
async function openFailure(e,raw){
 emergency=true;main.textContent='Ошибка открытия базы. Данные не очищены. '+e.message
 if(!native&&raw===undefined){
 try{
 raw=await new Promise((ok,no)=>{
 const req=indexedDB.open('aviastock')
 req.onupgradeneeded=()=>req.transaction.abort()
 req.onerror=()=>no(req.error)
 req.onsuccess=()=>{
 const source=req.result
 try{const q=source.transaction('stock').objectStore('stock').get(1)
 q.onerror=()=>no(q.error);q.onsuccess=()=>ok(q.result)}catch(e){no(e)}finally{source.close()}
 }
 })
 }catch{}
 }
 if(raw!=null&&!(native&&String(raw).startsWith('!'))){
 main.append(document.createElement('br'),'Сохраните исходные данные для восстановления. Это диагностический файл, он может быть повреждён.')
 rescueButton(main,'Выгрузить исходные данные',()=>emergencyFile(typeof raw==='string'?raw:JSON.stringify(raw)))
 }else if(native&&Host.diagnostic)rescueButton(main,'Сохранить диагностику',()=>Host.diagnostic())
 else main.append(' Хранилище недоступно для чтения. Не удаляйте приложение и данные сайта.')
}
