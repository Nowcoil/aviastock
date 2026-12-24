'use strict'
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(x)
const encode=x=>btoa(unescape(encodeURIComponent(x)))
const pack=s=>'AV2:'+encode(JSON.stringify([s.id,s.pn,s.sn,s.wh,s.owner,s.name,s.loc,s.qty,s.day]))
const qrText=pack
function parsed(text){
 if(text.length>4096||!/^AV[12]:/.test(text))throw Error('Неизвестный формат QR')
 const old=text.startsWith('AV1:'),a=JSON.parse(decodeURIComponent(escape(atob(text.slice(4)))))
 if(!Array.isArray(a)||a.length!==(old?5:9))throw Error()
 const [id,pn,sn,wh,owner,name='',loc='',qty='',day='']=a
 if(!uuid(id)||![pn,sn,wh,owner,name,loc,day].every(v=>typeof v==='string'&&v===v.trim()&&!/[\x00-\x1f]/.test(v))||!pn||!sn||![basic,cons].includes(wh)||(wh===cons)!==!!owner||!old&&(!name||!loc||!Number.isSafeInteger(qty)||qty<0||!calendar(day)||day>today()))throw Error()
 return {id,pn:upper(pn),sn:upper(sn),wh,owner,name,loc:upper(loc),qty,day:day||today(),old}
}
const identity=s=>JSON.stringify([upper(s.pn),upper(s.sn),s.wh,upper(s.owner)])
const same=(s,t)=>identity(full(s))===identity(t)
let blocked=''
function identify(text,j,again){
 let t
 try{t=parsed(text)}catch{return alert('Не удалось проверить QR AviaStock. Используйте ручной поиск.'),again()}
 beep()
 const known=db.series.find(s=>s.id===t.id||s.aliases?.includes(t.id))
 function open(s){
  if(s.arch)return confirm('Серия в архиве. Открыть архив для восстановления?')?catalog(true,null,again,s.sn):again()
  return j?amount(j,s,again):edit(part(s.pid),s,home)
 }
 if(known){
  if(!same(known,t)&&!confirm('Конфликт UUID и реквизитов. Данные не изменены. Открыть карточку из каталога для проверки?'))return again()
  if(!same(known,t))return known.arch?catalog(true,null,again,known.sn):edit(part(known.pid),known,again)
  return open(known)
 }
 const duplicate=db.series.find(s=>same(s,t))
 function link(s){
  if(!same(s,t))return alert('P/N, серия, склад или владелец отличаются. Привязка отменена.')
  if(!confirm('Привязать QR к серии '+s.sn+' без изменения карточки?'))return
  ;(s.aliases??=[]).push(t.id);commit();open(s)
 }
 const p=db.parts.find(x=>x.pn===t.pn)
 page('Новая этикетка',again,()=>card(info(t)+(t.old?'Старая этикетка. Заполните недостающие поля.':'Снимок на момент печати. Проверьте данные.'))+
 (duplicate?card('Совпадение в каталоге'+(duplicate.arch?' · в архиве':'')+'<br>'+info(full(duplicate)))+go('Привязать QR к существующей серии',()=>link(duplicate))+btn('Открыть серию',()=>open(duplicate)):
 go('Проверить и добавить в каталог',()=>edit(p||t,null,again,false,t,j?s=>amount(j,s,again):null))+
 btn('Привязать к существующей серии',()=>catalog(false,link,again,t.sn)))+btn('Отмена',again))
}
const defaults=()=>({version:6,parts:[],series:[],jobs:[],owners:[],queue:{},cfg:{quick:[1,3,6,9,14],beep:true,theme:'Системная',w:95,h:64.25,m:5,g:10,v:10},days:7,since:now()})
function migrate(d){
 if(d.version===6)return validate(d)
 if(d.version===5)return assignCells(d)
 if(![1,2,3,4].includes(d.version))throw Error('Несовместимая версия')
 const x={...defaults(),parts:d.parts,series:d.series,jobs:d.jobs,owners:d.owners||[],queue:d.queue,lastNumber:d.lastNumber||0}
 x.cfg={...x.cfg,...d.cfg,v:d.cfg.g}
 if(d.sheet){
  const {x:cols,y:rows}=layout(false,x.cfg)
  if(d.sheet.start<cols*rows&&d.sheet.used.every(n=>n<cols*rows))x.sheet={...d.sheet,key:stockKey(x.cfg)}
 }
 for(const s of x.series){
  for(const k of ['archiveJob','archiveMove','zeroArchive','cut','archiveReason'])delete s[k]
 }
 for(const j of x.jobs)for(const k of ['seq','issueDay','revisions'])delete j[k]
 return assignCells(x)
}
function assignCells(d){
 const cells=new Map(d.parts.map(p=>[p.id,p.loc]))
 for(const s of d.series)s.loc=cells.get(s.pid)
 d.version=6
 return validate(d)
}
function validate(d){
 function ok(x,msg='Неверная структура копии'){if(!x)throw Error(msg)}
 ok(!d.manualIssues&&!d.transfers&&!d.counts);const ids=new Set(),keys=new Set(),pns=new Set(),parts=new Set(),series=new Map(),nums=new Set()
 function add(x){ok(uuid(x)&&!ids.has(x),'Повтор или ошибка UUID');ids.add(x)}
 const strings=(...a)=>a.every(x=>typeof x==='string')
 ok(!d.exported||Number.isFinite(Date.parse(d.exported)));const stamp=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))
 ok(d.version===6&&[d.parts,d.series,d.jobs,d.owners].every(Array.isArray)&&d.owners.every(x=>typeof x==='string')&&Number.isSafeInteger(d.days)&&d.days>=0&&stamp(d.since))
 for(const p of d.parts){add(p.id);ok(strings(p.pn,p.loc,p.name)&&p.pn&&p.name&&!pns.has(upper(p.pn)));parts.add(p.id);pns.add(upper(p.pn))}
 for(const s of d.series){
  add(s.id);ok(parts.has(s.pid)&&strings(s.loc,s.sn,s.wh,s.owner,s.day)&&[basic,cons,none].includes(s.wh)&&(s.wh!==basic||!s.owner)&&(s.qty===''||Number.isSafeInteger(s.qty)&&s.qty>=0)&&(!s.day||calendar(s.day)&&s.day<=today())&&(!s.arch||stamp(s.arch))&&!keys.has(key(s)),'Проверьте серию '+s.sn)
  keys.add(key(s));series.set(s.id,s);ok(!s.aliases||Array.isArray(s.aliases));for(const id of s.aliases||[])add(id)
 }
 for(const j of d.jobs){
  add(j.id);ok(Number.isSafeInteger(j.num)&&j.num>0&&!nums.has(j.num)&&stamp(j.start)&&(!j.end||stamp(j.end)&&['Завершён','Отменён','Частично отменён','Аннулирован'].includes(j.status))&&Array.isArray(j.items));nums.add(j.num)
  let used=new Set()
  for(const i of j.items){ok(series.has(i.id)&&series.get(i.id).pid===i.pid&&!used.has(i.id)&&Number.isSafeInteger(i.amount)&&i.amount>0&&typeof i.done==='boolean'&&strings(i.name,i.pn,i.sn,i.loc,i.wh,i.owner,i.day)&&(!i.day||calendar(i.day)));used.add(i.id)}
 }
 ok(d.queue&&typeof d.queue==='object'&&!Array.isArray(d.queue))
 for(const [id,n] of Object.entries(d.queue))ok(series.has(id)&&!series.get(id).arch&&Number.isSafeInteger(n)&&n>0&&n<=100)
 const c=d.cfg
 ok(['Системная','Тёмная','Светлая'].includes(c.theme)&&typeof c.beep==='boolean'&&Array.isArray(c.quick)&&c.quick.length===5&&c.quick.every(n=>Number.isSafeInteger(n)&&n>0)&&['w','h','g','v','m'].every(k=>Number.isFinite(c[k])&&c[k]>=('wh'.includes(k)?20:0)&&c[k]<=297))
 if(d.sheet){const {x,y}=layout(false,c);ok(d.sheet.key===stockKey(c)&&Number.isInteger(d.sheet.start)&&d.sheet.start>=0&&d.sheet.start<x*y&&Array.isArray(d.sheet.used)&&d.sheet.used.every(i=>Number.isInteger(i)&&i>=0&&i<x*y))}
 if(d.ticket)ok(uuid(d.ticket.id)&&stamp(d.ticket.at)&&Array.isArray(d.ticket.ids)&&d.ticket.ids.every(id=>d.queue[id]))
 ok(!d.lastNumber||Number.isSafeInteger(d.lastNumber)&&d.lastNumber>=0)
 return d
}

