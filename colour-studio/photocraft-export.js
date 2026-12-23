/* PhotoCraft PSD export for Bina Colour Scheme Studio. */
(()=>{
'use strict';
const api=window.BinaColourPhotoCraftBridge,menu=document.getElementById('exportSubmenu');
if(!api||!menu)return;
function addButton(id,label){const b=document.createElement('button');b.type='button';b.className='btn';b.id=id;b.textContent=label;menu.append(b);return b;}
const one=addButton('exportPhotoCraftPsdBtn','▧ Export Project (PSD)');
const all=addButton('exportPhotoCraftAllBtn','▤ Export All Projects (ZIP)');
const safe=(s)=>String(s||'Projek').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^\w\- ]/g,'').trim().replace(/\s+/g,'_').slice(0,64)||'Projek';
const wait=()=>new Promise(r=>setTimeout(r,0));
const cv=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;};
const load=src=>new Promise((resolve,reject)=>{if(!src)return reject(Error('Foto tidak ditemui'));const i=new Image();i.onload=()=>resolve(i);i.onerror=()=>reject(Error('Foto atau mask gagal dibuka'));i.src=src;});
const promises={};
function library(key,url,valid){
 if(valid())return Promise.resolve();
 if(promises[key])return promises[key];
 promises[key]=new Promise((resolve,reject)=>{
   const s=document.createElement('script');s.src=url;s.async=true;
   s.onload=()=>valid()?resolve():reject(Error(key+' gagal dimuatkan'));
   s.onerror=()=>reject(Error('Sambungan ke '+key+' gagal. Semak internet.'));
   document.head.appendChild(s);
 }).catch(e=>{delete promises[key];throw e;});
 return promises[key];
}
const psdLib=()=>library('PSD','https://cdn.jsdelivr.net/npm/ag-psd@34.2.8/dist/bundle.js',()=>!!window.agPsd?.writePsd);
const zipLib=()=>library('ZIP','https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js',()=>!!window.JSZip);
function download(blob,name){const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),30000);}
function valid(p){return p&&p.app==='Bina Colour Scheme Studio'&&p.photo&&Array.isArray(p.areas)&&Array.isArray(p.schemes);}
function hex(color){return /^#[0-9a-fA-F]{6}$/.test(color||'')?color:'#E5DED2';}
function angles(p,s){
 const v=Array.isArray(p.views)&&p.views.length?p.views:[{id:'default',name:'Sudut 1',width:p.width,height:p.height,photo:p.photo,masks:Object.fromEntries(p.areas.map(a=>[a.id,a.mask]))}];
 return Array.isArray(s.viewIds)?v.filter(view=>s.viewIds.includes(view.id)):v;
}
function shade(photo,w,h){
 const c=cv(w,h),ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(photo,0,0);
 const data=ctx.getImageData(0,0,w,h),px=data.data;
 for(let i=0;i<px.length;i+=4){const lum=(.2126*px[i]+.7152*px[i+1]+.0722*px[i+2])/255;const v=Math.min(255,Math.round(255*(.56+.63*lum)));px[i]=v;px[i+1]=v;px[i+2]=v;px[i+3]=255;}
 ctx.putImageData(data,0,0);return c;
}
async function buildPsd(p,s,view){
 const srcW=Math.max(1,Math.round(Number(view.width||p.width)||1200));
 const srcH=Math.max(1,Math.round(Number(view.height||p.height)||760));
 const scale=Math.min(1,4096/Math.max(srcW,srcH));
 const w=Math.max(1,Math.round(srcW*scale)),h=Math.max(1,Math.round(srcH*scale));
 const image=await load(view.photo||p.photo);
 const photo=cv(w,h);photo.getContext('2d').drawImage(image,0,0,w,h);
 const light=shade(photo,w,h),preview=cv(w,h),ctx=preview.getContext('2d');
 ctx.drawImage(photo,0,0);const layers=[];
 const ids=new Set(Array.isArray(s.layerIds)?s.layerIds:p.areas.map(a=>a.id));
 for(const area of p.areas){
  if(!ids.has(area.id))continue;
  const mask=cv(w,h),m=mask.getContext('2d');
  const source=view.masks?.[area.id]||((view.id===p.activeViewId||view.id==='default')?area.mask:null);
  if(source)m.drawImage(await load(source),0,0,w,h);
  const material=view.materialRecolour?.[s.id]?.[area.id]||s.layerStyles?.[area.id]?.material||area.material||{};
  const hcolor=hex(s.colors?.[area.id]);
  const layer=api.renderMaterial(photo,light,mask,hcolor,material,w,h);
  const style=s.layerStyles?.[area.id]||{},vstyle=view.layerAppearance?.[s.id]?.[area.id]||{};
  const opacity=Math.max(0,Math.min(1,Number(vstyle.opacity??style.opacity??area.opacity??.95)||0));
  const hidden=(vstyle.visible??style.visible??area.visible??true)===false;
  const code=String(s.paletteRefs?.[area.id]?.code||'');
  layers.push({name:String(area.name||'Layer')+(code?' | '+code:'')+' | '+hcolor,canvas:layer,opacity,hidden});
  if(!hidden){ctx.globalAlpha=opacity;ctx.drawImage(layer,0,0);ctx.globalAlpha=1;}
 }
 const psd={width:w,height:h,canvas:preview,children:layers.reverse().concat([{name:'Original Photo (Background)',canvas:photo,opacity:1}])};
 return new Blob([window.agPsd.writePsd(psd,{noBackground:true,trimImageData:true})],{type:'application/octet-stream'});
}
async function busy(button,label,task){
 const before=button.textContent;one.disabled=all.disabled=true;button.textContent=label;menu.hidden=true;
 try{await task();}catch(e){console.error('PhotoCraft export:',e);alert('Export PhotoCraft gagal: '+(e?.message||e));}
 finally{one.disabled=all.disabled=false;button.textContent=before;}
}
one.addEventListener('click',()=>busy(one,'Menjana PSD…',async()=>{
 const p=api.currentProject();if(!valid(p))throw Error('Buka projek bergambar dahulu.');
 const s=p.schemes.find(v=>v.id===p.schemeId)||p.schemes[0];if(!s)throw Error('Option tiada.');
 const v=angles(p,s).find(v=>v.id===p.activeViewId)||angles(p,s)[0];if(!v)throw Error('Sudut gambar tiada.');
 await psdLib();await wait();
 const blob=await buildPsd(p,s,v);
 download(blob,safe(p.name)+'_'+safe(s.name)+'_'+safe(v.name)+'.psd');
}));
all.addEventListener('click',()=>busy(all,'Menyediakan ZIP…',async()=>{
 const current=api.currentProject(),byId=new Map();let locals=[];
 try{locals=await api.localProjects();}catch(e){console.warn('Projek lokal gagal dibaca:',e);}
 let web={signedIn:false,projects:[]};
 try{web=await api.cloudProjects();}catch(e){
  if(!confirm('Projek Save Web gagal diambil: '+e.message+'. Teruskan projek lokal sahaja?'))throw e;
 }
 for(const p of [...(web.projects||[]),...locals,current])if(valid(p))byId.set(String(p.id||p.name),p);
 const projects=[...byId.values()];if(!projects.length)throw Error('Tiada projek untuk export.');
 await Promise.all([psdLib(),zipLib()]);
 const zip=new window.JSZip(),manifest=[],fail=[];
 const total=projects.reduce((n,p)=>n+p.schemes.reduce((sum,s)=>sum+angles(p,s).length,0),0);
 let currentCount=0,projectCount=0;
 for(const p of projects){
  projectCount++;
  const dir=String(projectCount).padStart(2,'0')+'_'+safe(p.name);
  zip.file(dir+'/Bina_Colour_Scheme.bcsproj',JSON.stringify(p));
  let schemeCount=0;const entries=[];
  for(const s of p.schemes){
   schemeCount++;let viewCount=0;
   for(const v of angles(p,s)){
    viewCount++;currentCount++;
    all.textContent='PSD '+currentCount+'/'+total+'…';await wait();
    try{
     const blob=await buildPsd(p,s,v);
     const path=dir+'/PSD/'+String(schemeCount).padStart(2,'0')+'_'+safe(s.name)+'/'+String(viewCount).padStart(2,'0')+'_'+safe(v.name)+'.psd';
     zip.file(path,blob);entries.push(path);
    }catch(e){fail.push(String(p.name)+' / '+String(s.name)+' / '+String(v.name)+': '+e.message);}
   }
  }
  manifest.push({name:p.name,id:p.id,psd:entries});
 }
 if(fail.length)throw Error('Ada PSD yang gagal. '+fail.slice(0,3).join('; '));
 zip.file('manifest.json',JSON.stringify({date:new Date().toISOString(),projects:manifest},null,2));
 zip.file('README.txt','Bina Colour Scheme Studio -> PhotoCraft\nBuka PSD dengan PhotoCraft untuk edit setiap layer warna dan gambar asal.\nFail .bcsproj ialah backup boleh buka semula di Bina Studio.\nMask dan rupa layer disimpan sebagai pixel layer; efek automatik dan layout PDF A3 tidak dipindahkan sebagai fungsi asli PhotoCraft.\nGambar sangat besar dihadkan kepada 4096 piksel.\n'+(!web.signedIn?'Save Web tidak termasuk kerana pengguna belum log masuk Cloud.\n':''));
 all.textContent='Memampatkan ZIP…';
 const blob=await zip.generateAsync({type:'blob',compression:'DEFLATE',compressionOptions:{level:4}},meta=>{all.textContent='ZIP '+Math.round(meta.percent)+'%…';});
 download(blob,'Bina_Colour_Scheme_PhotoCraft_Projects.zip');
}));
})();