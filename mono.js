// Pack the monochrome print raster once. Preserve line edges and the QR quiet zone.
function monochrome(canvas){
 const w=canvas.width,h=canvas.height,row=Math.ceil(w/8)
 const pixels=canvas.getContext('2d').getImageData(0,0,w,h).data
 const packed=new Uint8Array(row*h)
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  if(pixels[4*(w*y+x)]>=128)packed[y*row+(x>>3)]|=128>>(x&7)
 }
 canvas.width=canvas.height=1
 return fflate.zlibSync(packed,{level:4})
}
function installMono(doc){
 jspdf.jsPDF.API.processMONO=doc.processMONO=function(data,index,alias){
  let str=''
  for(let i=0;i<data.length;i+=16384)str+=String.fromCharCode(...data.subarray(i,i+16384))
  return {data:str,index,alias,width:Math.round(db.cfg.w*12),height:Math.round(db.cfg.h*12),colorSpace:'DeviceGray',bitsPerComponent:1,filter:'FlateDecode'}
 }
}
