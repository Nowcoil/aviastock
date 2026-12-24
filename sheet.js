'use strict'
// Store only the physical sheet state. The preview and PDF share the same placement plan.
function stockKey(c=db.cfg){return [c.w,c.h,c.m,c.g,c.v].join('/')}
function sheetState(){
 const {x,y}=layout(),count=x*y
 const s=db.sheet
 const used=new Set(s?.key===stockKey()&&Array.isArray(s.used)?s.used.filter(k=>Number.isInteger(k)&&k>=0&&k<count):[])
 const start=s?.key===stockKey()&&Number.isInteger(s.start)&&s.start>=0&&s.start<count&&!used.has(s.start)?s.start:0
 return {used,start}
}
function rememberSheet(used,start){
 db.sheet={key:stockKey(),used:[...used],start}
}
function placements(ids,single=false){
 const shape=layout(single),{x,y}=shape
 if(x<1||y<1)throw Error('Этикетки не помещаются на листе. Проверьте размеры и поля.')
 const capacity=x*y
 const {used,start}=single?{used:new Set(),start:0}:sheetState()
 const free=Array.from({length:capacity},(_,i)=>i).filter(i=>i>=start&&!used.has(i))
 const total=ids.reduce((n,id)=>n+db.queue[id],0)
 const pages=total?1+Math.ceil(Math.max(0,total-free.length)/capacity):0
 function at(k){
  if(k<free.length)return {page:0,pos:free[k]}
  const rest=k-free.length
  return {page:1+Math.floor(rest/capacity),pos:rest%capacity}
 }
 const first=new Map()
 let k=0
 for(const id of ids){
  const end=Math.min(free.length,k+db.queue[id])
  while(k<end){first.set(free[k],{id,order:k+1});k++}
  if(k===free.length)break
 }
 return {shape,capacity,used,start,total,pages,at,first,free}
}
function checkPlan(plan){
 if(!plan.free.length)throw Error('Нет свободных мест. Нажмите «Новый лист» или исправьте разметку.')
}
function confirmSheet(plan){
 const {capacity,pages,total,at}=plan
 const used=pages===1?new Set(plan.used):new Set()
 const end=at(total-1).pos
 if(pages===1)for(const pos of plan.first.keys())used.add(pos)
 else for(let pos=0;pos<=end;pos++)used.add(pos)
 let start=0
 for(let i=1;i<=capacity;i++){
  const pos=(end+i)%capacity
  if(!used.has(pos)){start=pos;break}
 }
 rememberSheet(used,start)
}
function sheetWidget(){
 return '<section id="placement"><div class="sheetTitle"><b>Первый лист</b><button id="fresh">Новый лист</button></div>'+
 '<div class="row"><button id="startMode">Начало печати</button><button id="skipMode">Нет наклейки</button></div>'+
 '<small id="hint"></small><div class="paperBox"><div id="paper"></div></div>'+
 '<div id="paperStatus" aria-live="polite"></div></section>'
}
function setupSheet(selected){
 let editing=false
 function redraw(){
  $('placement').hidden=val('format')!=='А4'
  if($('placement').hidden)return
  $('startMode').className=editing?'':'go'
  $('skipMode').className=editing?'go':''
  $('hint').textContent=editing?'Нажмите на ячейку без наклейки. Повторное касание вернёт её в печать.':'Нажмите, где начать. Зелёные ячейки будут напечатаны, зачёркнутые пропускаются.'
  const paper=$('paper'),status=$('paperStatus')
  paper.replaceChildren()
  let plan
  try{plan=placements(selected())}catch(e){paper.hidden=true;status.textContent=e.message;return}
  const {shape:{x,y,W,H,m,g,v},capacity,first,total,pages,used,start,free}=plan
  const {w,h}=db.cfg
  paper.hidden=false
  paper.style.width=Math.max(240,Math.round(W/H*330))+'px'
  paper.style.maxWidth='max(100%, '+Math.ceil(44*W/w)+'px)'
  paper.style.minWidth=Math.ceil(44*Math.max(W/w,W/h))+'px'
  paper.style.aspectRatio=W+' / '+H
  for(let pos=0;pos<capacity;pos++){
   const button=document.createElement('button')
   const slot=first.get(pos),blocked=used.has(pos),item=slot&&series(slot.id)
   const pn=item&&part(item.pid).pn
   button.className='position '+(blocked?'absent':slot?'planned':'openSlot')+(free[0]===pos?' leading':'')
   button.dataset.slot=pos+1
   const left=m+(pos%x)*(w+g),top=m+Math.floor(pos/x)*(h+v)
   Object.assign(button.style,{left:left*100/W+'%',top:top*100/H+'%',width:w*100/W+'%',height:h*100/H+'%'})
   const desc=blocked?'Нет наклейки':item?pn+' · '+item.sn:'Свободно'
   button.setAttribute('aria-label','Ячейка '+(pos+1)+' · '+desc)
   button.title=desc
   button.innerHTML='<strong>'+(pos+1)+'</strong>'+(item&&x<=3&&y<=6?'<span>'+esc(pn)+'</span><span>'+esc(item.sn)+'</span>':'')
   button.onclick=()=>{
    let next=pos
    if(editing){
     if(blocked)used.delete(pos);else used.add(pos)
     next=start
     if(used.has(start)||!free.length){
      next=Array.from({length:capacity},(_,k)=>(start+k)%capacity).find(i=>!used.has(i))??0
     }
    }else if(blocked){
     alert('Здесь нет наклейки. Для исправления выберите режим «Нет наклейки» и нажмите на ячейку.');return
    }
    rememberSheet(used,next);commit();redraw()
   }
   paper.append(button)
  }
  status.innerHTML=!free.length?'<strong class="notice">Лист заполнен. Загрузите новый лист и нажмите «Новый лист».</strong>':
   '<b>Начало · № '+(free[0]+1)+'</b> · На листе '+first.size+' из '+total+
   (pages>1?'<p class="notice">Всего листов · '+pages+'. После первого положите чистые листы.</p>':'')+
   '<small>А4 · '+(W>H?'альбомная':'книжная')+' ориентация · '+x+' × '+y+' · масштаб 100%</small>'
 }
 $('startMode').onclick=()=>{editing=false;redraw()}
 $('skipMode').onclick=()=>{editing=true;redraw()}
 $('fresh').onclick=()=>{
  if((!sheetState().used.size&&!sheetState().start)||confirm('Сбросить отметки и начать с первой ячейки чистого листа?')){
   editing=false;rememberSheet([],0);commit();redraw()
  }
 }
 $('format').onchange=redraw
 redraw()
 return redraw
}
