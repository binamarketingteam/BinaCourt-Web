/* BINA Colour Visualizer: publishing interface for the existing Colour Scheme Studio. */
(function(){
'use strict';
var B=window.BinaColourVisualizerBridge;if(!B)return;
var $=function(id){return document.getElementById(id)};
var TABLE='colour_visualizer_templates',BUCKET='colour-visualizer-public';
var customerUrl=new URL('./visualizer/',location.href).href;
var state={client:null,user:null,overlay:null,project:null,existing:null,items:[]};
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function notify(s){if(B.toast)B.toast(s);else alert(s)}
function fail(e){return e&&e.message?e.message:String(e)}
var link=document.createElement('link');link.rel='stylesheet';link.href='./customer-admin.css';document.head.appendChild(link);
function close(){if(state.overlay)state.overlay.hidden=true}
function dialog(content){
 if(!state.overlay){state.overlay=document.createElement('div');state.overlay.id='cvOverlay';document.body.appendChild(state.overlay)}
 state.overlay.hidden=false;state.overlay.innerHTML='<div id="cvPanel" role="dialog" aria-label="Customer Visualizer Manager" aria-modal="true">'+content+'</div>';
 state.overlay.onclick=function(e){if(e.target===state.overlay)close()};
 if($('cvClose'))$('cvClose').onclick=close;
}
document.addEventListener('keydown',function(e){if(e.key==='Escape'&&state.overlay&&!state.overlay.hidden)close()});
function toolbar(){
 var target=$('exportMenuWrap');if(!target)return;
 var wrap=document.createElement('div');wrap.className='export-menu';wrap.id='cvMenuWrap';
 wrap.innerHTML='<button type="button" class="btn outline-dark" id="cvMenuBtn">👁 CUSTOMER ▾</button>'+
 '<div class="export-submenu" id="cvMenuSub" hidden>'+
 '<button type="button" class="btn" id="cvStartPublish">↑ Publish Design Ini</button>'+
 '<button type="button" class="btn" id="cvStartManage">▦ Customer Visualizer Manager</button>'+
 '<button type="button" class="btn" id="cvOpenPage">↗ Paparan Customer</button></div>';
 target.parentElement.insertBefore(wrap,target);
 $('cvMenuBtn').onclick=function(e){e.stopPropagation();var sub=$('cvMenuSub');sub.hidden=!sub.hidden};
 document.addEventListener('pointerdown',function(e){if(!wrap.contains(e.target))$('cvMenuSub').hidden=true});
 $('cvStartPublish').onclick=function(){$('cvMenuSub').hidden=true;startPublish()};
 $('cvStartManage').onclick=function(){$('cvMenuSub').hidden=true;manager()};
 $('cvOpenPage').onclick=function(){$('cvMenuSub').hidden=true;window.open(customerUrl,'_blank','noopener')};
}
async function auth(){
 var c=await B.getCloudClient(),u=await B.currentCloudUser(c);
 if(!u){B.showLogin(c);notify('Sila Log Masuk Cloud, kemudian klik CUSTOMER → Publish semula.');return null}
 var a=await c.from('colour_visualizer_admins').select('user_id').eq('user_id',u.id).maybeSingle();
 if(a.error)throw a.error;
 if(!a.data){notify('Akaun ini belum mempunyai akses Customer Visualizer Manager.');return null}
 state.client=c;state.user=u;return {client:c,user:u};
}
async function existingFor(key){
 var r=await state.client.from(TABLE).select('id,title,category,is_published,storage_path,layers').eq('owner_id',state.user.id).eq('source_key',key).maybeSingle();
 if(r.error)throw r.error;return r.data||null;
}
async function startPublish(){
 try{
  var p=B.exportCurrent();
  if(!p.layers.length){notify('Option aktif belum mempunyai layer. Lukis layer dahulu.');return}
  if(!await auth())return;
  var ex=await existingFor(p.sourceKey);
  state.project=p;state.existing=ex;
  dialog('<div class="cv-head"><h2>Publish to Customer</h2><button id="cvClose">✕ Tutup</button></div>'+
   '<p>Hanya gambar aktif dan layer yang dipilih akan dipaparkan kepada pelanggan. Fail projek asal dan Option lain kekal peribadi.</p>'+
   '<label for="cvTitle">Nama template</label><input id="cvTitle" type="text" maxlength="160" value="'+esc(ex?ex.title:p.title)+'">'+
   '<label for="cvCategory">Jenis rumah</label><select id="cvCategory"><option value="exterior">Exterior</option><option value="interior">Interior</option></select>'+
   '<h3>Layer yang customer boleh tukar</h3><div id="cvLayerList">'+p.layers.map(function(l,i){
    return '<div class="cv-row"><input type="checkbox" data-layer="'+i+'" id="cvLayer'+i+'" '+((ex&&Array.isArray(ex.layers)?ex.layers.includes(l.name):l.visible)?'checked':'')+'><label for="cvLayer'+i+'">'+esc(l.name)+'</label><span class="cv-muted">'+esc(l.code||l.hex)+'</span></div>'
   }).join('')+'</div>'+
   '<div class="cv-row"><input type="checkbox" id="cvPublished" checked><label for="cvPublished">Published — customer terus boleh pilih rumah ini</label></div>'+
   '<p class="cv-muted">Buang tanda Published jika mahu simpan sebagai Draft dahulu.</p>'+
   '<div class="cv-actions"><button id="cvSavePublish" class="cv-primary">'+(ex?'↻ Update Template':'↑ Publish Template')+'</button><button id="cvViewCustomer">↗ Buka Customer</button></div>'+
   '<p id="cvStatus" role="status" aria-live="polite"></p>');
  $('cvCategory').value=ex?ex.category:p.category;$('cvPublished').checked=ex?ex.is_published:true;
  $('cvSavePublish').onclick=save; $('cvViewCustomer').onclick=function(){window.open(customerUrl,'_blank','noopener')};
 }catch(e){notify('Publish tidak dapat dibuka: '+fail(e))}
}
function makeThumb(src){
 return new Promise(function(resolve,reject){
  var img=new Image();img.onload=function(){try{var c=document.createElement('canvas');c.width=320;c.height=Math.max(100,Math.round(320*img.height/img.width));c.getContext('2d').drawImage(img,0,0,c.width,c.height);resolve(c.toDataURL('image/jpeg',.66))}catch(e){reject(e)}};
  img.onerror=function(){reject(Error('Gambar tidak dapat digunakan'))};img.src=src
 });
}
async function save(){
 var btn=$('cvSavePublish'),info=$('cvStatus'),p=state.project,ex=state.existing;
 var title=$('cvTitle').value.trim().slice(0,160);
 var category=$('cvCategory').value;
 var indices=Array.from(document.querySelectorAll('#cvLayerList [data-layer]:checked')).map(function(x){return Number(x.dataset.layer)});
 if(!title){info.textContent='Isi nama template dahulu.';return}
 if(!indices.length){info.textContent='Pilih sekurang-kurangnya satu layer.';return}
 btn.disabled=true;info.textContent='Menyediakan template dan mask…';
 try{
  var id=ex?ex.id:crypto.randomUUID(),path=state.user.id+'/'+id+'.json';
  var body={schemaVersion:1,width:p.width,height:p.height,photo:p.photo,palette:p.palette,layers:indices.map(function(i){return p.layers[i]})};
  var blob=new Blob([JSON.stringify(body)],{type:'application/json'});
  if(blob.size>29*1024*1024)throw Error('Saiz melebihi 29MB. Cuba foto rumah resolusi lebih kecil.');
  var thumb=await makeThumb(p.photo);
  info.textContent='Menyimpan template ke Cloud…';
  var up=await state.client.storage.from(BUCKET).upload(path,blob,{upsert:true,contentType:'application/json',cacheControl:'0'});
  if(up.error)throw up.error;
  var record={id:id,owner_id:state.user.id,source_key:p.sourceKey,title:title,category:category,storage_path:path,thumbnail:thumb,
   layers:indices.map(function(i){return p.layers[i].name}),is_published:$('cvPublished').checked,updated_at:new Date().toISOString()};
  var result=await state.client.from(TABLE).upsert(record,{onConflict:'owner_id,source_key'}).select('id').single();
  if(result.error)throw result.error;
  state.existing=record;
  info.textContent=record.is_published?'✓ Template published. Pelanggan boleh terus melihatnya.':'✓ Template disimpan sebagai Draft.';
  notify('Template "'+title+'" berjaya disimpan.');setTimeout(close,900);
 }catch(e){info.textContent='Gagal: '+fail(e)}finally{btn.disabled=false}
}
async function manager(){
 try{
  if(!await auth())return;
  dialog('<div class="cv-head"><h2>Customer Visualizer Manager</h2><button id="cvClose">✕ Tutup</button></div>'+
   '<p>Susun template, ubah nama, publish/unpublish dan salin link untuk QR. Pelanggan hanya nampak template Published.</p>'+
   '<div class="cv-actions"><button id="cvRefresh">↻ Refresh</button><button id="cvOpenCustomer">↗ Paparan Customer</button></div>'+
   '<div id="cvRows"><p>Memuatkan senarai rumah…</p></div>'+
   '<p class="cv-muted">Nak ubah kawasan warna? Buka projek asal, edit layer, kemudian Publish semula dari Option dan gambar yang berkenaan.</p>');
  $('cvRefresh').onclick=loadRows;$('cvOpenCustomer').onclick=function(){window.open(customerUrl,'_blank','noopener')};
  await loadRows();
 }catch(e){notify('Manager gagal: '+fail(e))}
}
async function loadRows(){
 var host=$('cvRows');if(!host)return;
 var r=await state.client.from(TABLE).select('id,title,category,is_published,thumbnail,storage_path,sort_order,updated_at,layers').eq('owner_id',state.user.id).order('sort_order',{ascending:true}).order('updated_at',{ascending:false});
 if(r.error){host.textContent='Gagal memuatkan: '+r.error.message;return}
 state.items=r.data||[];
 if(!state.items.length){host.innerHTML='<p>Belum ada rumah. Klik CUSTOMER → Publish Design Ini selepas menyiapkan layer.</p>';return}
 host.innerHTML=state.items.map(function(row,i){
  return '<div class="cv-card"><img alt="" src="'+esc(row.thumbnail||'')+'"><div class="cv-card-content"><strong>'+esc(row.title)+'</strong><small>'+
  (row.category==='interior'?'Interior':'Exterior')+' · '+(row.is_published?'✓ Published':'Draft')+' · '+(row.layers||[]).length+' layer</small>'+
  '<div class="cv-card-actions"><button data-act="toggle" data-id="'+row.id+'">'+(row.is_published?'Unpublish':'Publish')+'</button>'+
  '<button data-act="rename" data-id="'+row.id+'">Rename</button>'+
  '<button data-act="up" data-id="'+row.id+'" '+(i===0?'disabled':'')+'>↑</button>'+
  '<button data-act="down" data-id="'+row.id+'" '+(i===state.items.length-1?'disabled':'')+'>↓</button>'+
  '<button data-act="link" data-id="'+row.id+'" '+(!row.is_published?'disabled':'')+'>Link</button>'+
  '<button data-act="delete" class="cv-danger" data-id="'+row.id+'">Buang</button></div></div></div>';
 }).join('');
 host.querySelectorAll('[data-act]').forEach(function(b){b.onclick=function(){action(b.dataset.act,b.dataset.id)}});
}
async function action(type,id){
 var row=state.items.find(function(r){return r.id===id});if(!row)return;
 if(type==='link'){
  var url=customerUrl+'?template='+encodeURIComponent(id);
  if(navigator.clipboard){try{await navigator.clipboard.writeText(url);notify('Link untuk QR telah disalin.')}catch(_){prompt('Salin link rumah:',url)}}
  else prompt('Salin link rumah:',url);
  return;
 }
 if(type==='delete'&&!confirm('Buang template "'+row.title+'"? Tindakan ini tidak boleh diundur.'))return;
 try{
  var result=null;
  if(type==='toggle')result=await state.client.from(TABLE).update({is_published:!row.is_published,updated_at:new Date().toISOString()}).eq('id',id);
  if(type==='rename'){var title=prompt('Nama baharu rumah:',row.title);if(!title||!title.trim())return;result=await state.client.from(TABLE).update({title:title.trim().slice(0,160),updated_at:new Date().toISOString()}).eq('id',id)}
  if(type==='delete'){
   result=await state.client.from(TABLE).delete().eq('id',id);
   if(!result.error){var del=await state.client.storage.from(BUCKET).remove([row.storage_path]);if(del.error)notify('Rekod dibuang, fail storan perlu dibersihkan kemudian.')}
  }
  if(type==='up'||type==='down'){
   var list=state.items.slice(),idx=list.findIndex(function(v){return v.id===id}),target=idx+(type==='up'?-1:1);
   if(target<0||target>=list.length)return;
   var move=list.splice(idx,1)[0];list.splice(target,0,move);
   for(var k=0;k<list.length;k++){
    result=await state.client.from(TABLE).update({sort_order:k}).eq('id',list[k].id);
    if(result.error)throw result.error;
   }
  }
  if(result&&result.error)throw result.error;
  await loadRows();
 }catch(e){notify('Gagal kemas kini: '+fail(e))}
}
toolbar();
})();
