'use strict'
function calendar(v){
 return typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&v.slice(0,4)!=='0000'&&readDay(v)===v
}
function eligible(s){
 return !!(s&&!s.arch&&s.loc?.trim()&&part(s.pid)?.pn?.trim()&&s.sn?.trim()&&
  (s.wh===basic&&!s.owner||s.wh===cons&&s.owner?.trim())&&
  valid(s.qty,0)&&calendar(s.day)&&s.day<=today())
}
function authorizeSeries(s){
 if(eligible(s))return true
 alert('Серия архивирована или не заполнена. Проверьте P/N, серию, склад, владельца и пересчёт в каталоге.')
 return false
}
'use strict'
function applyTheme(){
 const system=typeof Host.night==='function'?Host.night():matchMedia('(prefers-color-scheme: dark)').matches
 const dark=db.cfg.theme==='Тёмная'||db.cfg.theme==='Системная'&&system
 document.body.classList.toggle('dark',dark)
 document.documentElement.style.colorScheme=dark?'dark':'light'
 document.documentElement.style.background=dark?'#0b1728':'#eff3f8'
}
function changeTheme(theme){
 db.cfg.theme=theme
 commit()
 applyTheme()
 document.querySelectorAll('[data-theme]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.theme===theme)))
}
function themeOptions(){
 return '<b>Тема</b><div class="themes">'+['Системная','Светлая','Тёмная'].map(t=>
 '<button data-theme="'+t+'" aria-pressed="'+(db.cfg.theme===t)+'" onclick="'+bind(()=>changeTheme(t))+'">'+t+'</button>').join('')+'</div>'
}
function lastNumber(){
 return db.jobs.reduce((n,j)=>Math.max(n,j.num),Number(db.lastNumber||0))
}
function checkTicket(ids,single){
 const cells=single?null:sheetState()
 return JSON.stringify([single,stockKey(),cells?[cells.start,[...cells.used].sort((a,b)=>a-b)]:null,ids.map(id=>{
  const s=full(series(id))
  return [id,db.queue[id],s.pn,s.sn,s.name,s.loc,s.wh,s.owner,s.qty,s.day,s.updated]
 })])
}
function printLimits(ids,single){
 const plan=placements(ids,single)
 checkPlan(plan)
 if(!ids.length||ids.length>60||plan.total>200||plan.pages>100||db.cfg.w*db.cfg.h*ids.length>500000)
  throw Error('Уменьшите задание: до 60 серий, 200 экземпляров, 100 страниц и 0,5 м² разных этикеток.')
 for(const id of ids){
  const s=series(id)
  if(!s||s.arch||!ready(full(s))||!eligible(s)||!valid(db.queue[id])||db.queue[id]>100)throw Error('Проверьте серию и число экземпляров (1–100).')
 }
 return plan
}
function ticketLine(){
 const t=db.ticket
 return t?card('<b>PDF · '+esc(t.id.slice(0,8))+'</b><small>'+time(t.at)+' · '+(t.single?'По одной':'А4')+' · серий '+t.ids.length+'</small>'+btn('Выбрать состав этого PDF',()=>{
  if(t.ids.some(id=>!db.queue[id])||checkTicket(t.ids,t.single)!==t.signature)return alert('Состав, данные или разметка изменились. Сформируйте PDF повторно.')
  queue(t)
 })):''
}
function ticketRows(t){
 return t.ids.map(id=>{const s=full(series(id));return s.pn+' / '+s.sn+' × '+db.queue[id]}).join('\n')
}
