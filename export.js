'use strict'
// Offline receipt. All identifiers stay strings, including leading zeroes.
function pickWorkbook(j){
 const columns=['№ строки','P/N','Наименование','S/N (серия)','Ячейка','Склад','Владелец','Количество к списанию','Оформлено в 1С']
 const text=x=>String(x??'')
 const rows=j.items.map((i,n)=>[n+1,text(i.pn),text(i.name),text(i.sn),text(i.loc),text(i.wh),text(i.owner),i.amount,i.done?'Да':'Нет'])
 const day=new Date(j.start).toLocaleDateString('ru-RU')
 const heading='Ведомость отбора № '+j.num+'   •   '+day+(j.m?'   •   М-11 '+j.m:'')
 if([heading,...rows.flat()].some(x=>text(x).length>32767))throw Error('Текст превышает предел ячейки Excel.')
 const sheet=XLSX.utils.aoa_to_sheet([[heading],columns,...rows])
 sheet['!merges']=[XLSX.utils.decode_range('A1:I1')]
 const widths=columns.map((name,k)=>rows.reduce((w,r)=>Math.min([12,28,44,28,18,22,32,24,20][k],Math.max(w,text(r[k]).length+3)),name.length+3))
 sheet['!cols']=widths.map(wch=>({wch}))
 sheet['!rows']=[{hpt:Math.max(30,18*Math.ceil(heading.length/100))},{hpt:30},...rows.map(r=>({hpt:Math.min(409,Math.max(22,...r.map((x,k)=>17*text(x).split('\n').reduce((a,s)=>a+Math.max(1,Math.ceil(s.length/(widths[k]-3))),0))))}))]
 sheet['!margins']={left:.25,right:.25,top:.45,bottom:.45,header:.2,footer:.2}
 const book=XLSX.utils.book_new()
 XLSX.utils.book_append_sheet(book,sheet,'Отбор')
 book.Workbook={Names:[{Name:'_xlnm.Print_Titles',Sheet:0,Ref:"'Отбор'!$1:$2"}]}
 const files=fflate.unzipSync(new Uint8Array(XLSX.write(book,{type:'array',bookType:'xlsx',bookSST:true})))
 const xml=(key,edit)=>{files[key]=fflate.strToU8(edit(fflate.strFromU8(files[key])))}
 // SheetJS CE does not serialize pageSetup. Add standard OOXML print properties.
 xml('xl/styles.xml',s=>s.replace(/<fonts count="1">/, '<fonts count="2">').replace('</fonts>','<font><b/><sz val="12"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>')
 .replace('<fills count="2">','<fills count="4">').replace('</fills>',['FF123451','FF076F64'].map(rgb=>'<fill><patternFill patternType="solid"><fgColor rgb="'+rgb+'"/><bgColor indexed="64"/></patternFill></fill>').join('')+'</fills>')
 .replace('<cellXfs count="1">','<cellXfs count="4">').replace('</cellXfs>',[2,3,0].map(f=>'<xf numFmtId="0" fontId="'+(f?1:0)+'" fillId="'+f+'" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>').join('')+'</cellXfs>'))
 xml('xl/worksheets/sheet1.xml',s=>s.replace(/<sheetPr[^>]*\/>/,'').replace(/<dimension /,'<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension ')
 .replace(/<c r="([A-I])(\d+)"/g,(m,c,n)=>m+' s="'+Math.min(+n,3)+'"')
 .replace('</worksheet>','<pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>'))
 const bytes=fflate.zipSync(files,{level:5})
 let str=''
 for(let i=0;i<bytes.length;i+=8192)str+=String.fromCharCode(...bytes.subarray(i,i+8192))
 return btoa(str)
}
function exportPick(j,mode){
 try{
 const data=pickWorkbook(j)
 const ok=native?Host.spreadsheet(data,mode):sendWeb(data,mode,'xlsx')
 if(ok===false)throw Error('Не удалось передать файл')
 }catch(e){alert('Ошибка Excel · '+e.message)}
}
function pickActions(j){
 if(j.end&&j.status!=='Завершён')return ''
 return btn('Экспорт в Excel',()=>{
 const el=$('xlsxOptions');el.hidden=!el.hidden
 })+'<div id=xlsxOptions hidden>'+row(btn('Сохранить XLSX',()=>exportPick(j,'save')),btn('Поделиться XLSX',()=>exportPick(j,'share')))+'</div>'
}
function manual(j,next){
 catalog(false,s=>{
 if(j)return amount(j,s,next)
 const again=()=>manual(null,next)
 page('Выберите отбор',again,()=>card(info(full(s)))+
 field('m','Номер М-11 для нового отбора · необязательно')+
 go('＋ Новый отбор',()=>{const a={id:uid(),num:lastNumber()+1,m:val('m'),start:now(),items:[]};amount(a,s,()=>db.jobs.includes(a)?review(a):again())})+
 active().map(a=>btn('Отбор № '+a.num+' · М-11 '+esc(a.m||'—'),()=>amount(a,s,()=>review(a)))).join(''))
 },next)
}
