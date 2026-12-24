'use strict'
const $=id=>document.getElementById(id), main=document.querySelector('main')
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;').replaceAll('>','&gt;')
const now=()=>new Date().toISOString(), today=()=>new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10)
const date=x=>x?x.split('-').reverse().join('.'):'—', time=x=>new Date(x).toLocaleString('ru')
const uid=()=>crypto.randomUUID(), upper=x=>String(x??'').trim().toUpperCase(), val=id=>$(id).value.trim()
const basic='Основной', cons='Давальческий', none='Не указан'
let db,emergency=true,partMap,serialMap
 function resetIndex(){partMap=null;serialMap=null}
 function part(id){if(!partMap||partMap.size!==db.parts.length)partMap=new Map(db.parts.map(p=>[p.id,p]));return partMap.get(id)}
 function series(id){if(!serialMap||serialMap.size!==db.series.length)serialMap=new Map(db.series.map(s=>[s.id,s]));return serialMap.get(id)}
 const active=()=>db.jobs.filter(j=>!j.end), full=s=>({...part(s.pid),...s})
const valid=(n,min=1)=>Number.isSafeInteger(+n)&&+n>=min&&String(n).trim()!==''
const ready=s=>!s.initialOnly&&s.loc&&s.sn&&[basic,cons].includes(s.wh)&&(s.wh===basic||s.owner)&&valid(s.qty,0)&&s.day
const key=s=>JSON.stringify([s.pid,s.sn,s.wh,upper(s.owner)])
function commit(restore=false){
 if(db.ticket&&db.ticket.ids.some(id=>!db.queue[id]))delete db.ticket
 if(emergency)throw Error('Запись заблокирована');let saved=false;try{saved=Host.save(JSON.stringify(db),restore)}catch{}if(!saved){alert('Ошибка сохранения. Проверьте свободное место.');location.reload();throw Error('Запись')}
}
let actions=[],back=()=>Host.leave(),stream,epoch=0
function bind(fn){return 'actions['+(actions.push(fn)-1)+']()'}
function btn(t,f,c=''){return '<button class="'+c+'" onclick="'+bind(f)+'">'+t+'</button>'}
const go=(t,f)=>btn(t,f,'go'), row=(...a)=>'<div class=row>'+a.join('')+'</div>'
const card=(t,h=false)=>'<section class="'+(h?'hit':'')+'">'+t+'</section>'
const field=(id,t,v='',type='text',attrs='')=>'<label>'+t+'<input id="'+id+'" type="'+type+'" step="any" value="'+esc(v)+'" '+attrs+'></label>'
const check=(id,t,v,f=()=>{})=>'<label><input type=checkbox id="'+id+'" '+(v?'checked':'')+' onchange="'+bind(f)+'"> '+t+'</label>'
const select=(id,t,a,v,f=()=>{})=>'<label>'+t+'<select id="'+id+'" onchange="'+bind(f)+'">'+a.map(x=>'<option '+(x===v?'selected':'')+'>'+esc(x)+'</option>').join('')+'</select></label>'
function page(title,prev,html){
 epoch++;stream?.getTracks().forEach(t=>t.stop());stream=null
 back=prev;actions=[]
 applyTheme()
 main.innerHTML='<h1>'+esc(title)+'</h1>'+html()
 scrollTo(0,0)
}
function home(){
 if(emergency)return
 const icons={
  catalog:'M3 5h18v4H3z M5 9v11h14V9 M10 13h4',
  add:'M12 3v18 M3 12h18',
  count:'M9 5H5v16h14V5h-4 M9 3h6v4H9z M8 13l3 3 5-6',
  move:'M3 7h17l-4-4 M21 17H4l4 4',
  print:'M6 9V3h12v6 M6 17H3V9h18v8h-3 M6 14h12v7H6z M17 11.5h1',
  picks:'M4 4h16v16H4z M7 9l1 1 2-3 M13 9h4 M7 15l1 1 2-3 M13 15h4',
  issues:'M14 3H5v18h14V8z M14 3v5h5 M9 14h6',
  log:'M4 5v5h5 M4 10a8.5 8.5 0 1 1 1 7 M12 7v5l3 2',
  settings:'M3 6h3m4 0h11 M3 12h11m4 0h3 M3 18h5m4 0h9 M10 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M18 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M12 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0'
 }
 const copies=Object.values(db.queue).reduce((a,b)=>a+b,0)
 function tile(icon,title,run,badge='',name=title){
  return '<button class="tile" aria-label="'+name+'" onclick="'+bind(run)+'"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+icons[icon]+'"/></svg><span>'+title+'</span>'+badge+'</button>'
 }
 page('AviaStock',()=>Host.leave(),()=>btn('Сканировать QR-код　→',()=>scan(),'hero')+
 '<div class="tiles operations">'+tile('add','Добавить запчасть',()=>edit())+tile('catalog','Номенклатура',()=>catalog())+
 tile('count','Отбор запчастей',()=>jobs(),'<small>Активных · '+active().length+'</small>')+
 tile('print','Печать этикеток',()=>queue(),'<span class="copies">'+copies+'</span>')+
 tile('picks','История отборов',()=>jobs(true))+tile('settings','Настройки',settings)+'</div><div id=notice></div>')
 notices()
}
function info(s){
 return '<b>'+esc(s.pn)+' · '+esc(s.loc)+'</b><br>'+esc(s.name)+'<hr>S/N　<b>'+esc(s.sn)+'</b><br>'+esc(s.wh+' '+s.owner)+'<small>Количество · '+esc(s.qty)+' · '+esc(date(s.day))+'</small>'
}
const compare=new Intl.Collator('ru',{numeric:true}).compare
function catalog(archive=false,pick=null,prev=home,query=''){
 const again=()=>catalog(archive,pick,prev,val('query'))

 const groups=new Map(),all=new Set()
 for(const s of db.series){
  all.add(s.pid)
  if(!!s.arch!==archive)continue
  const k=JSON.stringify([s.pid,s.loc])
  if(!groups.has(k))groups.set(k,{p:part(s.pid),loc:s.loc,list:[]})
  groups.get(k).list.push(s)
 }
 if(!archive&&!pick)for(const p of db.parts)if(!all.has(p.id))groups.set(p.id,{p,loc:p.loc,list:[]})
 const parts=[...groups.values()].sort((a,b)=>Number(!a.loc)-Number(!b.loc)||compare(a.loc,b.loc)||compare(a.p.pn,b.p.pn))
 page(archive?'Архив серий':'Номенклатура',prev,()=> (pick||archive?'':row(btn('＋ Серия',()=>edit()),btn('Импорт Excel',excel),btn('Архив',()=>catalog(true,null,()=>catalog()))))+
 field('query','P/N, название, серия, ячейка или владелец',query,'search')+'<div id=results></div>')
 const start=actions.length
 function render(limit=60){
  actions.length=start
  const raw=val('query'),q=upper(raw),reopen=()=>catalog(archive,pick,prev,raw)
  let html='',last,n=0
  for(const {p,loc,list} of parts){
   const match=s=>q&&(s.sn.includes(q)||upper(s.owner).includes(q))
   let found=list.some(match)
   if(!found&&![p.pn,p.name,loc].some(x=>upper(x).includes(q)))continue
   if(++n>limit){html+=btn('Показать ещё',()=>render(limit+60));break}
   if(last!==loc){last=loc;html+='<h2>'+esc(last||'Без ячейки')+'</h2>'}
   html+='<details '+(found||q?'open':'')+'><summary>'+esc(p.pn)+' · '+list.length+'<small>'+esc(p.name)+'</small></summary>'+
    (archive||pick?'':row(btn('Изменить',()=>edit(p,null,reopen,true)),btn('＋ Серия',()=>edit(p,null,reopen,false,{loc}))))+
    list.map(s=>card('<b>'+esc(s.sn)+'</b> · '+esc(s.loc||'Без ячейки')+'<br>'+esc(s.wh+' '+s.owner)+'<small>'+(s.initialOnly?'Выполните первый пересчёт':!ready(full(s))?'Заполните данные':s.qty+' шт. · '+date(s.day))+'</small>'+
     (archive?btn('Восстановить',()=>restoreSeries(s,reopen)):pick?go('Выбрать',()=>pick(s)):row(btn('Карточка',()=>edit(p,s,reopen)))),match(s))).join('')+'</details>'
  }
  $('results').innerHTML=html||'Нет записей'
 }
 $('query').oninput=()=>render();render()
}
function archiveSeries(s,job=null){delete s.archiveMove;delete s.zeroArchive;s.archiveJob=job;s.arch=s.updated=now();delete db.queue[s.id]}
function restoreSeries(s,next){if(confirm('Восстановить серию?')){delete s.archiveMove;delete s.archiveReason;delete s.zeroArchive;delete s.archiveJob;s.arch=null;s.updated=now();commit();next()}}
function enqueue(s){s=series(s.id);if(!s)return;if(eligible(s)&&ready(full(s)))db.queue[s.id]||=1;else delete db.queue[s.id]}
function suggestCell(p){
 if(!p?.id)return ''
 const cells=new Set(db.series.filter(s=>s.pid===p.id&&!s.arch).map(s=>s.loc))
 return cells.size===1?[...cells][0]:cells.size?'':db.series.some(s=>s.pid===p.id)?'':p.loc
}
function edit(p={},s=null,prev=home,only=false,seed={},accepted=null){
 const original=s||seed,id=s?.id||seed.id||uid()
 function read(){
  const pn=upper(val('pn')),name=val('name'),loc=only?p.loc:upper(val('loc'))
  const existing=db.parts.find(x=>x.pn===pn)
  if(!pn||!name||(!only&&!loc))return alert('Заполните P/N, наименование и ячейку')
  if((only||s)&&existing&&existing!==p)return alert('Этот P/N уже есть в каталоге')
  const base=only||s?p:existing
  let item={...base,id:base?.id||uid(),pn,name,loc:base?.loc??loc,created:base?.created||now(),updated:now()}
  if(only)return {item,base}
  const sn=upper(val('sn')),wh=val('wh'),owner=wh===cons?val('owner'):'',day=val('day')
  if((!calendar(day)||day>today()))return alert('Проверьте дату пересчёта')
  if(!sn||wh===none||wh===cons&&!owner||(!valid(val('qty'),0)||!day))return alert('Укажите серию, склад, владельца для давальческой серии, целое количество от нуля и дату')
  const rec={id,pid:item.id,loc,sn,wh,owner,qty:+val('qty'),day,initialOnly:false,created:s?.created||now(),updated:now()}
  const dup=db.series.find(x=>x.id!==id&&key(x)===key(rec))
  if(dup){
   if(confirm('Серия уже существует. Открыть?'))dup.arch?restoreSeries(dup,()=>edit(base,dup,prev)):edit(base,dup,prev)
   return
  }
  return {item,base,rec}
 }
 function save(next=false){
  let data=read();if(!data)return
  
  let {base,item,rec}=data
  let changed=base&&['pn','name'].some(k=>base[k]!==item[k])
  if((changed||s)&&!confirm((changed?'Изменения P/N или названия затронут все серии. ':'')+'Обновите этикетки. Сохранить?'))return
  if(base)Object.assign(base,item);else db.parts.push(item)
  if(rec){
   
   if(s)Object.assign(s,rec);else db.series.push(rec)
   if(rec.owner&&!db.owners.includes(rec.owner))db.owners.push(rec.owner)
   enqueue(rec)
  }
  if(changed)db.series.filter(x=>x.pid===item.id).forEach(enqueue)
  commit()
  if(accepted&&rec)return accepted(rec);if(next)edit(base||item,null,prev,false,{wh:rec.wh,owner:rec.owner,loc:rec.loc});else prev()
 }
 const hints=(name,arr)=>'<datalist id="'+name+'">'+[...new Set(arr)].map(x=>'<option value="'+esc(x)+'"></option>').join('')+'</datalist>'
 page(only?'Номенклатура':s?'Карточка серии':'Добавить запчасть',prev,()=>card(
 field('pn','P/N',p.pn,'text','list=parts')+hints('parts',db.parts.map(x=>x.pn))+field('name','Наименование',p.name)+(only?'':field('loc','Ячейка серии',original.loc??suggestCell(p),'text','list=cells')+hints('cells',db.series.map(x=>x.loc).filter(Boolean)))+
 (only?'':field('sn','Серия',original.sn)+select('wh','Склад',[basic,cons,none],original.wh||basic,toggle)+'<div id=ownerBox>'+field('owner','Владелец',original.owner,'text','list=owners')+hints('owners',db.owners)+'</div>'+(field('qty','Количество',original.qty,'number')+field('day','Дата пересчёта',original.day||today(),'date','max="'+today()+'"'))))+
 go(accepted?'Добавить в каталог и продолжить отбор':'Сохранить',()=>save())+(only?'':(accepted?btn('Только в каталог',()=>{accepted=null;save()}):btn('Сохранить и добавить следующую серию',()=>save(true)))+btn('Предпросмотр этикетки',()=>{let r=read();if(r)try{$('preview').replaceChildren(label({...r.item,...r.rec}));$('preview').scrollIntoView()}catch{alert('Увеличьте размер этикетки или сократите данные QR')}})+'<div id=preview></div>')+
 (s?btn('Повторить печать',()=>{if(!eligible(s)||!ready(full(s)))return alert('Заполните карточку');enqueue(s);commit();queue()})+btn('В архив',()=>{if(confirm('Переместить серию в архив?')){archiveSeries(s);commit();prev()}}):''))
 function toggle(){$('ownerBox').hidden=val('wh')!==cons}
 if(!only){
 toggle()
 $('owner').oninput=()=>{
 const q=upper(val('owner'))
 $('owners').innerHTML=db.owners.filter(o=>upper(o).includes(q)).map(o=>'<option value="'+esc(o)+'"></option>').join('')
 }
 }
 if(!only&&!s){
 let typed=!!seed.id
 $('loc').oninput=()=>{typed=true}
 $('pn').oninput=()=>{let x=db.parts.find(a=>a.pn===upper(val('pn')));if(x)$('name').value=x.name;if(!typed)$('loc').value=suggestCell(x)}
 }
}

function jobs(history=false){
 let limit=60
 page(history?'История отборов':'Активные отборы',home,()=>history?field('search','№ отбора, М-11, P/N или серия','','search')+'<div id=list></div>':field('m','Номер М-11 · необязательно')+go('＋ Новый отбор',()=>{
 let j={id:uid(),num:lastNumber()+1,m:val('m'),start:now(),items:[]}
 db.jobs.push(j);commit();scan(j)
 })+'<div id=list></div>')
 const start=actions.length
 function draw(){
  actions.length=start
  let q=history?upper(val('search')):''
  const matching=db.jobs.filter(j=>!!j.end===history&&[j.num,j.m,...j.items.flatMap(x=>[x.pn,x.sn])].some(v=>upper(v).includes(q))).sort((a,b)=>(b.end||b.start).localeCompare(a.end||a.start))
  $('list').innerHTML=matching.slice(0,limit).map(j=>card('<b>№ '+j.num+' · М-11 '+esc(j.m||'—')+'</b><small>'+time(j.start)+' · Серий '+j.items.length+'</small>'+(history?'<p>'+esc(j.status)+' · '+time(j.end)+'</p>':go('Продолжить сканирование',()=>scan(j)))+btn(history?'Открыть':'Оформление в 1С',()=>review(j))+(history?'':btn(j.items.length?'Отменить отбор':'Удалить пустой отбор',()=>finish(j,true))))).join('')+(matching.length>limit?btn('Показать ещё',()=>{limit+=60;draw()}):'')||'<p>Нет отборов</p>'
 }
 if(history)$('search').oninput=()=>{limit=60;draw()}
 draw()
}
function discardEmpty(j){
 if(j.end||j.items.length||!db.jobs.includes(j))return
 db.lastNumber=lastNumber()
 db.jobs=db.jobs.filter(x=>x!==j)
 commit()
}
function finish(j,cancel){
 if(j.end)return
 if(!j.items.length){discardEmpty(j);return jobs()}
 const n=j.items.filter(i=>!i.done).length
 if(!confirm(cancel?'Отменить отбор?':(n?'Без отметки об оформлении в 1С · '+n+'. ':'')+'Завершить отбор?'))return
 j.end=now();j.status=cancel?'Отменён':'Завершён';commit();jobs(true)
}
function review(j,prev=null){
 
 const again=()=>review(j),progress=()=>j.items.filter(x=>x.done).length+' из '+j.items.length+' серий оформлено'
 page('Отбор № '+j.num,prev||(()=>jobs(!!j.end)),()=>'<small>'+time(j.start)+'</small>'+
 (j.end?card(esc(j.status)+' · '+time(j.end)+' · М-11 '+esc(j.m)):field('m','М-11',j.m)+btn('К списку отборов',()=>jobs())+go('Сканировать',()=>scan(j))+btn('Найти вручную',()=>manual(j,again)))+
 (j.end?'':btn('Приостановить',()=>jobs()))+'<h2 id=progress>'+progress()+'</h2>'+j.items.map((i,n)=>card(info(i)+'<p><b>К выдаче · '+i.amount+'</b>'+'</p>'+
 (j.end?(i.done?'✓ Оформлено в 1С':j.status==='Частично отменён'?'Отменена':'Без отметки 1С'):check('done'+n,'Оформлено в 1С',i.done,()=>{
 i.done=$('done'+n).checked;commit();$('done'+n).closest('section').classList.toggle('hit',i.done);$('progress').textContent=progress()
 })+row(btn('Изменить',()=>amount(j,i,again,true)),btn('Удалить',()=>{if(confirm((i.done?'Подтвердите, что выдача этой позиции отменена в 1С. ':'')+(j.items.length===1?'Удалить последнюю строку и пустой отбор без записи в историю?':'Удалить строку?'))){j.items.splice(n,1);if(!j.items.length){discardEmpty(j);return jobs()}commit();again()}}))),i.done)).join('')+
 (j.end?'':!j.items.length?btn('Удалить пустой отбор',()=>finish(j,true)):go('Завершить отбор',()=>finish(j,false))+btn('Отменить отбор',()=>finish(j,true))))
 if(!j.end){$('m').oninput=()=>{j.m=val('m')};$('m').onchange=()=>{if(db.jobs.includes(j))commit()}}
}
function amount(j,s,next,editing=false){
 if(!editing&&!authorizeSeries(series(s.id)))return next()
 let old=j.items.find(i=>i.id===s.id),data=editing?s:full(s)
 function put(add){
  let n=+val('amount')+(add?old.amount:0)
  if(!valid(val('amount'))||!valid(n))return alert('Введите целое количество больше нуля')
  
  if(old?.done&&!confirm('Будет снята отметка оформления в 1С. Продолжить?'))return
  let item={...data,amount:n,done:false}
  if(old)Object.assign(old,item);else j.items.push(item)
  if(!db.jobs.includes(j))db.jobs.push(j)
  commit();next()
 }
 page('Отбор № '+j.num,next,()=>card(info(data))+(old?'Ранее отобрано · '+old.amount:'')+field('amount','К отбору',editing?old.amount:1,'number')+
 row(...db.cfg.quick.map(n=>btn(n,()=>$('amount').value=n)))+
 row(btn('−',()=>$('amount').value=Math.max(1,+val('amount')-1)),btn('+',()=>$('amount').value=+val('amount')+1))+
 
 (old&&!editing?row(go('Прибавить',()=>put(true)),btn('Заменить',()=>put(false))):go(editing?'Сохранить':'Добавить',()=>put(false)))+btn('Отмена',next))
}
function manual(j,next){catalog(false,s=>j?amount(j,s,next):edit(part(s.pid),s,home),next)}
let lastCodeTime=0,sound
function beep(){
 if(!db.cfg.beep)return
 try{sound||=new AudioContext();sound.resume();let o=sound.createOscillator();o.frequency.value=880;o.connect(sound.destination);o.start();o.stop(sound.currentTime+.09)}catch{}
}
async function scan(j){
 const again=()=>scan(j),prev=j?()=>review(j):home
 let torch=false
 page(j?'Сканирование · № '+j.num:'Сканировать QR-код',prev,()=>'<video id=cam autoplay muted playsinline></video><small id=msg>Наведите камеру на QR-код</small>'+
 row(btn('Фонарик',async()=>{try{await stream.getVideoTracks()[0].applyConstraints({advanced:[{torch:!torch}]});torch=!torch}catch{alert('Фонарик недоступен')}}),btn('Ручной поиск',()=>manual(j,again)))+
 (j?(j.items.length?go('Оформление в 1С · '+j.items.length,prev):btn('Удалить пустой отбор',()=>finish(j,true))):'')+btn('Перезапустить камеру',again))
 const token=epoch,v=$('cam'),c=document.createElement('canvas'),ctx=c.getContext('2d',{willReadFrequently:true})
 try{
 if(db.cfg.beep){try{sound||=new AudioContext();sound.resume()}catch{}}
 let media=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280}}})
 if(token!==epoch){media.getTracks().forEach(t=>t.stop());return}
 stream=media;v.srcObject=media;await v.play()
 function tick(){
 if(token!==epoch)return
 if(v.videoWidth){
 c.width=Math.min(900,v.videoWidth);c.height=c.width*v.videoHeight/v.videoWidth
 ctx.drawImage(v,0,0,c.width,c.height)
 const code=jsQR(ctx.getImageData(0,0,c.width,c.height).data,c.width,c.height,{inversionAttempts:'dontInvert'})
 if(code){
 if(blocked===code.data&&Date.now()-lastCodeTime<2500){setTimeout(tick,200);return}
 lastCodeTime=Date.now();blocked=code.data
 return identify(code.data,j,again)
 }else blocked=''
 }
 setTimeout(tick,180)
 }
 tick()
 }catch{if(token===epoch)$('msg').textContent='Камера недоступна. Проверьте разрешение камеры или используйте ручной поиск.'}
}

function label(s){
 let c=document.createElement('canvas'),g=c.getContext('2d',{alpha:false}),W=c.width=Math.round(db.cfg.w*12),H=c.height=Math.round(db.cfg.h*12)
 g.fillStyle='white';g.fillRect(0,0,W,H);g.fillStyle='black';g.lineWidth=3
 function box(text,x,y,w,h,size,bold=true){
 g.strokeRect(x,y,w,h)
 do{g.font=(bold?'bold ':'')+size+'px sans-serif';size--}while(g.measureText(text).width>w-30&&size>12)
 g.textBaseline='middle';g.fillText(text,x+15,y+h/2,w-30)
 }
 let t=H*.22,a=W*.68,b=H*.48,r=Math.min(H-b,W*.43),l=W-r
 box('P/N  '+s.pn,0,0,a,t,t*.55);box(s.loc,a,0,W-a,t,t*.6)
 box(s.name,0,t,W,H*.13,H*.077,false)
 box(s.wh+(s.owner?' · '+s.owner:''),0,H*.35,W,H*.13,H*.075)
 box('S/N  '+s.sn,0,b,l,H*.2,H*.098)
 box('QTY: '+s.qty,0,H*.68,l,H*.16,H*.107)
 box('Дата   '+date(s.day),0,H*.84,l,H*.16,H*.064,false)
 let qr=qrcode(0,'M');qr.addData(qrText(s));qr.make()
 let n=qr.getModuleCount(),z=Math.floor((r-6)/(n+8))
 if(z<4)throw Error('Модуль QR меньше 0,33 мм. Увеличьте размер этикетки или сократите реквизиты.')
 for(let i=0;i<n;i++)for(let j=0;j<n;j++)if(qr.isDark(i,j))g.fillRect(Math.round(l+(r-n*z)/2)+j*z,Math.round(b+(H-b-n*z)/2)+i*z,z,z)
 g.strokeRect(2,2,W-4,H-4);return c
}
function layout(single=false,c=db.cfg){
 let {w,h,m,g,v=g}=c
 if(single)return {W:w,H:h,x:1,y:1,m:0,g:0,v:0}
 return {W:210,H:297,x:Math.floor((210-2*m+g+1e-7)/(w+g)),y:Math.floor((297-2*m+v+1e-7)/(h+v)),m,g,v}
}
function pdf(ids,single){
 const plan=printLimits(ids,single)
 let {W,H,x,y,m,g,v}=plan.shape,{w,h}=db.cfg
 if(x<1||y<1)throw Error('Проверьте поля и размер этикетки')
 const opts={orientation:W>H?'l':'p',unit:'mm',format:[W,H],compress:true}
 let doc=new jspdf.jsPDF(opts),k=0,currentPage=0
 installMono(doc)
 for(let id of ids){
 let img=monochrome(label(full(series(id))))
 for(let i=0;i<db.queue[id];i++,k++){
 const {page,pos}=plan.at(k)
 if(page!==currentPage){doc.addPage(opts.format,opts.orientation);currentPage=page}
 doc.addImage(img,'MONO',m+pos%x*(w+g),m+Math.floor(pos/x)*(h+v),w,h,id,'NONE')
 }
 }
 return doc.output('datauristring').split(',')[1]
}
function queue(resume=null){
 let ids=Object.keys(db.queue),selected=new Set(resume?.ids||ids)
 let pick=()=>ids.filter(id=>selected.has(id))
 let refresh=()=>{},shown=0
 const signature=()=>checkTicket(pick(),val('format')!=='А4')
 function remove(ok){
 if(!selected.size)return alert('Выберите этикетки')
 let plan=null
 if(ok&&!db.ticket)return alert('Сначала сформируйте PDF. Очередь сохранена.')
 if(ok&&db.ticket.signature!==signature())return alert('Выбор или расположение изменились. Сформируйте PDF заново или верните прежние параметры.')
 if(ok&&val('format')==='А4'){
  try{plan=placements(pick());checkPlan(plan)}catch(e){return alert(e.message)}
 }
 const note=plan?' Экземпляров: '+plan.total+'. Занятые места будут отмечены на '+(plan.pages>1?'последнем':'текущем')+' листе.':''
 if(ok&&!confirm('Проверьте PDF '+db.ticket.id.slice(0,8)+' от '+time(db.ticket.at)+'\n'+ticketRows(db.ticket)+'\nВесь документ напечатан успешно?'))return
 if(confirm(ok?'Убрать напечатанные этикетки из очереди?'+note:'Удалить выбранные из очереди?')){
 if(plan)confirmSheet(plan)
 if(ok||pick().some(id=>db.ticket?.ids.includes(id)))delete db.ticket
 pick().forEach(id=>delete db.queue[id]);commit();queue()
 }}
 function output(mode){
 if(!selected.size)return alert('Выберите этикетки')
 try{
 const single=val('format')!=='А4',ids=pick(),plan=printLimits(ids,single)
 const ticket={id:uid(),at:now(),signature:signature(),single,ids,copies:ids.map(id=>db.queue[id]),cells:Array.from({length:plan.total},(_,k)=>plan.at(k))}
 const encoded=pdf(ids,single)
 if(Host.document)Host.document(ticket.id,plan.shape.W,plan.shape.H)
 if(Host.send(encoded,mode,true)===false)throw Error('Не удалось создать файл')
 db.ticket=ticket;commit();$('lastPDF').innerHTML=ticketLine()
 }catch(e){alert('Ошибка PDF · '+e)}
 }
 page('Очередь печати',home,()=>!ids.length?'Очередь пуста':select('format','Формат',['А4','По одной на странице'],resume?.single?'По одной на странице':'А4')+sheetWidget()+'<div id=lastPDF>'+ticketLine()+'</div>'+
 row(btn('Открыть PDF',()=>output('view')),btn('Сохранить PDF',()=>output('save')))+row(btn('Поделиться PDF',()=>output('share')),btn(native?'Печать':'Печать через PDF',()=>output('print')))+go('Подтвердить печать',()=>remove(true))+btn('Убрать выбранные',()=>remove(false))+
 check('all','Выбрать все',selected.size===ids.length,()=>{selected=$('all').checked?new Set(ids):new Set();for(let id of ids.slice(0,shown))$('c'+id).checked=$('all').checked;refresh()})+'<div id=queueItems></div><div id=loadMore></div>')
 function more(){
 const batch=ids.slice(shown,shown+60);shown+=batch.length
 $('queueItems').insertAdjacentHTML('beforeend',batch.map(id=>{let s=full(series(id));return card(check('c'+id,esc(s.pn+' · '+s.sn+' · '+s.loc+' · '+s.owner),selected.has(id),()=>{update(id);refresh();$('all').checked=selected.size===ids.length})+
 field('n'+id,'Экземпляров',db.queue[id],'number','onchange="'+bind(()=>{let n=val('n'+id);if(valid(n)&&+n<=100){db.queue[id]=+n;commit();refresh()}else{alert('От 1 до 100 экземпляров');$('n'+id).value=db.queue[id]}})+'"')+
 btn('Предпросмотр',()=>{try{const view=$('v'+id);if(view.firstChild)view.replaceChildren();else view.replaceChildren(label(s));view.previousElementSibling.setAttribute('aria-expanded',String(!!view.firstChild))}catch{alert('Увеличьте размер этикетки или сократите данные QR')}})+'<div id=v'+id+'></div>')}).join(''))
 $('loadMore').innerHTML=shown<ids.length?btn('Показать ещё · '+(ids.length-shown),more):''
 }
 if(ids.length){more();refresh=setupSheet(pick)}
 function update(id){if($('c'+id).checked)selected.add(id);else selected.delete(id)}
}
async function checksum(data){return btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(data)))))}
function settings(){
 let c=db.cfg
 function save(){
 let quick=c.quick.map((_,i)=>+val('q'+i))
 if(!quick.every(n=>valid(n)))return alert('Нужны пять положительных целых чисел')
 let cfg={quick,theme:c.theme,beep:$('beep').checked}
 for(let k of ['w','h','m','g','v']){
 let n=+val(k)
 if(!val(k)||!Number.isFinite(n)||n<('wh'.includes(k)?20:0)||n>297)return alert('Проверьте размеры и поля')
 cfg[k]=n
 }
 if(db.sheet&&stockKey(c)!==stockKey(cfg)){if(!confirm('Размеры или поля изменились. Сбросить разметку листа А4?'))return;delete db.sheet}
 db.cfg=cfg;commit();settings()
 }
 page('Настройки',home,()=>card(themeOptions()+check('beep','Звук сканирования',c.beep)+'Быстрые количества'+row(...c.quick.map((n,i)=>field('q'+i,'',n,'number'))))+
 card('<b>Печать · мм</b>'+row(field('w','Ширина',c.w,'number'),field('h','Высота',c.h,'number'))+row(field('m','Поля А4',c.m,'number'),field('g','По X',c.g,'number'),field('v','По Y',c.v,'number'))+'<div id=plan></div>')+
 go('Сохранить настройки',save)+backupUI())
  function plan(){
 let cfg={};for(let k of ['w','h','m','g','v'])cfg[k]=+val(k)
 let {x,y,W,H,m,g}=layout(false,cfg)
 if(!(x>0&&y>0&&x*y<=200&&m>=0&&g>=0&&cfg.w>=20&&cfg.h>=20))return $('plan').textContent='Проверьте размеры А4'
 let a=document.createElement('canvas');a.width=W;a.height=H;a.style.maxWidth='160px';let pen=a.getContext('2d');pen.fillStyle='#fff';pen.fillRect(0,0,W,H)
 for(let i=0;i<x*y;i++)pen.strokeRect(m+i%x*(cfg.w+g),m+Math.floor(i/x)*(cfg.h+cfg.v),cfg.w,cfg.h)
 $('plan').replaceChildren('А4 · '+x+' × '+y,a)
 }
 plan();for(let k of ['w','h','m','g','v'])$(k).oninput=plan
 $('restore').onchange=()=>readBackup($('restore').files[0])
}

const headings=['P/N','Наименование','Серия','Ячейка','Склад','Владелец','Количество','Дата пересчёта']
function readDay(v){
 if(!v)return ''
 let d=v.split(/[./-]/)
 if(d.length!==3)return ''
 if(d[0].length!==4)d.reverse()
 let iso=d.map(x=>x.padStart(2,'0')).join('-')
 return isNaN(Date.parse(iso))||new Date(iso).toISOString().slice(0,10)!==iso?'':iso
}
function prepare(rows,offset,cols){
 let byPN=new Map(db.parts.map(p=>[p.pn,p])),keys=new Set(db.series.map(key)),parts=[],records=[],notes=[],errors=0,dups=0,conflicts=0,total=0
 rows.slice(offset).forEach((row,i)=>{
 let fields=cols.map(c=>String(row[c]??'').trim())
 if(!fields.some(Boolean))return
 total++
 let [pn,name,sn,loc,wh,owner,qty,day]=fields
 pn=upper(pn);sn=upper(sn);loc=upper(loc)
 const note=t=>notes.push((offset+i+1)+' · '+t)
 let date=readDay(day)
 if(!pn||!name||sn&&qty!==''&&!valid(qty,0)||day&&(!calendar(date)||date>today())){errors++;return note('Пропуск · проверьте P/N, название, количество и дату')}
 let p=byPN.get(pn)
 if(!p){
 p={pn,name,loc,id:uid(),created:now(),updated:now()}
 parts.push(p);byPN.set(pn,p)
 }else{
 if(name!==p.name){conflicts++;note('Сохранено прежнее название · '+pn)}
 if(!sn){dups++;return note('P/N уже существует')}
 }
 if(!sn)return
 wh=[basic,cons].find(x=>upper(x)===upper(wh))||none
 let s={id:uid(),pid:p.id,loc,sn,wh,owner:wh===basic?'':owner,qty:qty===''?'':+qty,day:date,created:now(),updated:now()}
 if(keys.has(key(s))){dups++;return note('Дубликат серии')}
 if(!ready({...p,...s}))note('Заполните карточку серии')
 records.push(s);keys.add(key(s))
 })
 return {parts,records,notes,summary:'Строк · '+total+'<br>Новых позиций · '+parts.length+'<br>Новых серий · '+records.length+'<br>Дубликатов · '+dups+'<br>Ошибок · '+errors+'<br>Конфликтов · '+conflicts}
}
function applyImport(r){
 db.parts=db.parts.concat(r.parts);db.series=db.series.concat(r.records)
 db.owners=[...new Set(db.owners.concat(r.records.map(s=>s.owner).filter(Boolean)))]
 r.records.forEach(enqueue);commit()
}
function excel(){
 page('Импорт Excel',()=>catalog(),()=>field('book','Выберите XLSX или XLS','','file')+'<div id=map></div>')
 $('book').onchange=async()=>{
 try{
 const wb=XLSX.read(await $('book').files[0].arrayBuffer(),{cellDates:true})
 function mapping(){
 const sheet=wb.Sheets[wb.SheetNames[$('sheet').selectedIndex]]
 let rows=XLSX.utils.sheet_to_json(sheet,{header:1,range:0,raw:false,blankrows:true,dateNF:'yyyy-mm-dd'})
 let n=+val('header')
 if(!valid(n)||!rows[n-1])return $('cols').textContent='Укажите строку заголовков'
 const names=['—',...Array.from(rows[n-1],(x,i)=>XLSX.utils.encode_col(i)+' · '+(x||''))]
 $('cols').innerHTML=headings.map((h,i)=>select('col'+i,h,names,names[rows[n-1].findIndex(x=>upper(x)===upper(h))+1],()=>$('report').innerHTML='')).join('')+
 go('Проверить импорт',()=>{
 let cols=headings.map((_,i)=>$('col'+i).selectedIndex-1)
 if(cols[0]<0||cols[1]<0||new Set(cols.filter(x=>x>=0)).size!==cols.filter(x=>x>=0).length)return alert('Выберите разные колонки. P/N и наименование обязательны.')
 const r=prepare(rows,n,cols),report=card(r.summary)+r.notes.map(x=>'<p>'+esc(x)+'</p>').join('')
 $('report').innerHTML=go('Подтвердить импорт',()=>{if(r.records.some(s=>s.day&&s.day<today())&&!confirm('Количество указано на прошлую дату. Импортировать справочные сведения?'))return;applyImport(r);page('Импорт завершён',()=>catalog(),()=>btn('В каталог',()=>catalog())+report)})+report
 $('report').scrollIntoView()
 })+'<div id=report></div>'
 }
 $('map').innerHTML=select('sheet','Лист',wb.SheetNames,wb.SheetNames[0],mapping)+field('header','Строка заголовков',1,'number')+'<div id=cols></div>'
 $('header').oninput=mapping;mapping()
 }catch{alert('Не удалось прочитать книгу Excel')}
 }
}

