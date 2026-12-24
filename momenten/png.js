const maxBytes=3*1024*1024
const signature=[137,80,78,71,13,10,26,10]
const allowedDepths={0:[1,2,4,8,16],2:[8,16],3:[1,2,4,8],4:[8,16],6:[8,16]}
const invalid=()=>{throw Error('Dit is geen geldige PNG.')}
export function pngSize(bytes){
 if(bytes.byteLength>maxBytes)throw Error('Kies een PNG van maximaal 3 MiB.')
 if(bytes.length<45||!signature.every((v,i)=>bytes[i]===v))invalid()
 const data=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
 const width=data.getUint32(16),height=data.getUint32(20)
 if(!width||!height||width*height>20000000||Math.max(width,height)>8192)throw Error('Gebruik een PNG van maximaal 8192 pixels per zijde en 20 megapixel.')
 let images=0
 for(let offset=8;offset+12<=bytes.length;){
   const length=data.getUint32(offset),end=offset+12+length
   if(end>bytes.length)invalid()
   const type=String.fromCharCode(...bytes.slice(offset+4,offset+8))
   if((offset===8)!==(type==='IHDR'))invalid()
   if(type==='IHDR'&&(length!==13||!allowedDepths[bytes[25]]?.includes(bytes[24])||bytes[26]!==0||bytes[27]!==0||bytes[28]>1))invalid()
   if(type==='acTL')throw Error('Kies een stilstaande PNG voor de prijs.')
   if(type==='IDAT')images+=length
   if(type==='IEND'&&length===0&&images&&end===bytes.length)return {width,height}
   if(type==='IEND')invalid()
   offset=end
 }
 invalid()
}
export async function decodePrize(file){
 if(file.size>maxBytes)throw Error('Kies een PNG van maximaal 3 MiB.')
 const {width,height}=pngSize(new Uint8Array(await file.arrayBuffer()))
 const bitmap=await createImageBitmap(file,{imageOrientation:'none'})
 try{
   if(bitmap.width!==width||bitmap.height!==height)invalid()
   const ratio=Math.min(1,1100/Math.max(width,height)),canvas=document.createElement('canvas')
   canvas.width=Math.max(1,Math.round(width*ratio))
   canvas.height=Math.max(1,Math.round(height*ratio))
   const ctx=canvas.getContext('2d',{alpha:true})
   if(!ctx)throw Error('De afbeelding kan niet worden voorbereid.')
   ctx.drawImage(bitmap,0,0,canvas.width,canvas.height)
   return canvas.toDataURL('image/png')
 }finally{bitmap.close()}
}
