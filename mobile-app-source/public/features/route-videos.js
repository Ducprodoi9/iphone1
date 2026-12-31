(function(){
  'use strict';
  const API='https://nguyenron.com/app-video.php', PREFIX='ron_route_grant_v2_';
  const w=window,d=document;
  const vi=()=>{try{return localStorage.getItem('ui_lang')==='vi'}catch(_){return true}};
  const t=(v,de)=>vi()?v:de;
  let panel=null, body=null, current=null, grant='', serial=0, modal=null;
  let busy=false, ownerToken='', ownerId=null;
  const accountToken=()=>{try{return localStorage.getItem('token')||''}catch(_){return ''}};
  const homeGrid=()=>d.querySelector('.app-shell .grid.cards-grid');
  const authenticated=()=>!!accountToken()&&!d.querySelector('.login-page');
  const node=(tag,cls,text)=>{let n=d.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=String(text);return n;};
  function button(label,cls,fn){const b=node('button',cls,label);b.type='button';b.addEventListener('click',fn);return b;}
  function saved(id){try{return localStorage.getItem(PREFIX+ownerId+'_'+id)||''}catch(_){return ''}}
  function save(id,token){try{if(token)localStorage.setItem(PREFIX+ownerId+'_'+id,token);else localStorage.removeItem(PREFIX+ownerId+'_'+id)}catch(_){}}
  function errorText(code){
    const m={
      LOGIN_REQUIRED:t('Vui lòng đăng nhập lại để xem video.','Bitte erneut anmelden, um Videos anzusehen.'),
      WRONG_PASSWORD:t('Mật khẩu không đúng. Vui lòng thử lại.','Falsches Passwort. Bitte erneut versuchen.'),
      RATE_LIMITED:t('Bạn đã thử quá nhiều lần. Thử lại sau 10 phút.','Zu viele Versuche. Bitte in 10 Minuten erneut versuchen.'),
      NOT_CONFIGURED:t('Danh mục chưa được quản trị viên đặt mật khẩu.','Für diese Kategorie wurde noch kein Passwort eingerichtet.'),
      LOCKED:t('Quyền xem đã hết hạn. Vui lòng nhập lại mật khẩu.','Der Zugriff ist abgelaufen. Bitte Passwort erneut eingeben.'),
      NOT_FOUND:t('Video không còn khả dụng.','Das Video ist nicht mehr verfügbar.'),
      NETWORK:t('Không kết nối được. Kiểm tra mạng rồi thử lại.','Keine Verbindung. Bitte Netzwerk prüfen und erneut versuchen.')
    };return m[code]||t('Chưa tải được video. Vui lòng thử lại.','Videos konnten nicht geladen werden. Bitte erneut versuchen.');
  }
  async function call(action,data){
    const auth=accountToken();if(!auth||auth!==ownerToken)throw {code:'LOGIN_REQUIRED'};
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
    try{
      const res=await fetch(API+'?action='+encodeURIComponent(action),{
        method:data?'POST':'GET',cache:'no-store',credentials:'omit',signal:controller.signal,
        headers:{'Authorization':'Bearer '+auth,'Accept':'application/json',...(data?{'Content-Type':'application/json'}:{})},
        ...(data?{body:JSON.stringify(data)}:{})
      });
      let v;try{v=await res.json()}catch(_){throw {code:'SERVER_ERROR'}}
      if(auth!==accountToken())throw {code:'LOGIN_REQUIRED'};
      if(!res.ok||!v.ok)throw {code:v.code||((res.status===401||res.status===403)?'LOGIN_REQUIRED':'SERVER_ERROR')};
      return v;
    }catch(e){throw {code:e.code||'NETWORK'}}finally{clearTimeout(timer)}
  }
  function stopVideo(){if(!body)return;body.querySelectorAll('video').forEach(v=>{try{v.pause();v.removeAttribute('src');v.load()}catch(_){}})}
  function clearModal(){if(modal){modal.remove();modal=null}}
  function close(){serial++;stopVideo();clearModal();if(panel)panel.remove();panel=null;body=null;grant='';current=null;busy=false;ownerId=null;ownerToken=''}
  function header(title,back,refresh){
    const row=node('header','rv-header'), left=button('‹','rv-back',back);
    left.setAttribute('aria-label',t('Quay lại','Zurück'));
    row.append(left,node('strong','rv-heading',title));
    const right=refresh?button('↻','rv-back',refresh):node('span','rv-back rv-empty');
    if(refresh)right.setAttribute('aria-label',t('Làm mới','Aktualisieren'));
    row.append(right);return row;
  }
  function setPage(title,back,refresh){
    stopVideo();clearModal();panel.replaceChildren();panel.append(header(title,back,refresh));body=node('main','rv-body');panel.append(body);return body;
  }
  function message(text,retry){
    const box=node('div','rv-message',text);
    if(retry)box.append(button(t('Thử lại','Erneut versuchen'),'rv-yellow',retry));return box;
  }
  async function categories(){
    if(!panel)return;
    current=null;grant='';busy=false;let id=++serial;
    const dest=setPage(t('Video đường thi','Prüfungsstrecken'),close,categories);
    dest.append(message(t('Đang tải danh mục…','Kategorien werden geladen…')));
    try{
      const r=await call('categories');if(!panel||id!==serial)return;
      if(!Number.isInteger(r.accountId)||r.accountId<1)throw {code:'LOGIN_REQUIRED'};
      ownerId=r.accountId;
      dest.replaceChildren(node('p','rv-subtitle',t('Chọn danh mục video','Videokategorie auswählen')));
      if(!r.categories.length)dest.append(message(t('Chưa có danh mục video.','Keine Videokategorien vorhanden.')));
      r.categories.forEach(c=>{
        const b=button('','rv-category',()=>selectCategory(c));
        const icon=node('span','rv-lock',c.configured?'🔒':'🔓'), info=node('div','rv-category-info');info.append(node('strong','',c.name),node('small','',c.count+' '+t('video','Videos')));
        if(c.description)info.append(node('small','rv-description',c.description));
        b.append(icon,info,node('span','rv-chevron','›'));dest.append(b);
      });
    }catch(e){if(panel&&id===serial)dest.replaceChildren(message(errorText(e.code),categories));}
  }
  async function selectCategory(c){
    if(busy||!panel)return;
    if(!c.configured){
      busy=true;const id=++serial;
      try{
        const r=await call('unlock',{category:c.id,password:'',remember:false});
        if(!panel||id!==serial)return;
        save(c.id,'');grant=r.token;current=c;busy=false;await showList(c);
      }catch(e){
        if(!panel||id!==serial)return;
        busy=false;
        if(e.code==='WRONG_PASSWORD'){passwordDialog({...c,configured:true});return}
        await categories();if(panel&&body)body.prepend(message(errorText(e.code)));
      }
      return;
    }
    const token=c.allowRemember?saved(c.id):'';
    if(!c.allowRemember)save(c.id,'');
    if(token){current=c;grant=token;await showList(c,true)}
    else passwordDialog(c);
  }
  function passwordDialog(c,initial='',blocked=false){
    if(!panel)return;
    clearModal();
    const shade=node('div','rv-shade');modal=shade;
    const dialog=node('form','rv-dialog');dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','true');dialog.setAttribute('aria-label',c.name);
    dialog.append(node('h2','',c.name));
    const error=node('div','rv-dialog-error',initial);error.setAttribute('role','alert');
    let field=null, remember=null, submit=null;
    if(!blocked){
      const label=node('label','',t('Mật khẩu danh mục','Kategoriepasswort'));label.htmlFor='rv-password';dialog.append(label);
      const row=node('div','rv-password-row');field=node('input','rv-password');field.id='rv-password';field.type='password';field.autocomplete='off';field.maxLength=72;field.required=true;field.placeholder=t('Nhập mật khẩu','Passwort eingeben');
      const eye=button(t('Hiện','Anzeigen'),'rv-eye',()=>{field.type=field.type==='password'?'text':'password';eye.textContent=field.type==='password'?t('Hiện','Anzeigen'):t('Ẩn','Ausblenden')});
      row.append(field,eye);dialog.append(row);
      if(c.allowRemember){const l=node('label','rv-remember');remember=node('input');remember.type='checkbox';l.append(remember,node('span','',t('Ghi nhớ trên thiết bị','Auf diesem Gerät merken')));dialog.append(l)}
      dialog.append(error);
      submit=node('button','rv-yellow',t('Mở danh mục','Kategorie öffnen'));submit.type='submit';dialog.append(submit);
      dialog.addEventListener('submit',async e=>{
        e.preventDefault();if(busy)return;busy=true;submit.disabled=true;error.textContent='';
        const id=++serial;
        try{
          const r=await call('unlock',{category:c.id,password:field.value,remember:!!remember?.checked});
          if(!panel||id!==serial||modal!==shade)return;
          field.value='';save(c.id,r.remember?r.token:'');grant=r.token;current=c;clearModal();busy=false;await showList(c);
        }catch(e){if(panel&&modal===shade&&id===serial){error.textContent=errorText(e.code);busy=false;submit.disabled=false}}
      });
    }else dialog.append(error);
    dialog.append(button(t('Hủy','Abbrechen'),'rv-cancel',()=>{serial++;busy=false;clearModal()}));
    shade.append(dialog);panel.append(shade);if(field)setTimeout(()=>field.focus(),50);
  }
  async function showList(c,remembered=false){
    if(!panel)return;current=c;const id=++serial;busy=true;
    const dest=setPage(c.name,categories,()=>showList(c));
    dest.append(message(t('Đang tải video…','Videos werden geladen…')));
    try{
      const r=await call('list',{token:grant});if(!panel||id!==serial)return;
      busy=false;dest.replaceChildren();let items=r.videos||[];
      const search=node('input','rv-search');search.type='search';search.placeholder=t('Tìm kiếm video…','Videos suchen…');
      const meta=node('div','rv-list-header');meta.append(search);if(c.configured)meta.append(button(t('Khóa','Sperren'),'rv-lock-button',()=>{save(c.id,'');grant='';categories()}));dest.append(meta);
      const player=node('section','rv-player-slot');dest.append(player);
      const list=node('div','rv-video-list');dest.append(list);
      function render(){
        list.replaceChildren();const q=search.value.trim().toLocaleLowerCase(), filtered=items.filter(v=>!q||(v.title+' '+(v.description||'')).toLocaleLowerCase().includes(q));
        if(!filtered.length)list.append(message(t('Không có video phù hợp.','Keine passenden Videos.')));
        for(const v of filtered){
          const b=button('','rv-video-card',()=>play(c,v,player));
          const thumbnail=node('div','rv-thumb');if(v.thumbnail){const im=node('img');im.src=v.thumbnail;im.alt='';im.loading='lazy';im.onerror=()=>im.remove();thumbnail.append(im)}
          thumbnail.append(node('span','rv-play','▶'));
          const info=node('div','rv-video-info');info.append(node('strong','',v.title));
          if(v.duration){let sec=Number(v.duration);info.append(node('small','',Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0')))}
          if(v.description)info.append(node('small','rv-description',v.description));
          b.append(thumbnail,info);list.append(b);
        }
      }
      search.addEventListener('input',render);render();
    }catch(e){if(!panel||id!==serial)return;busy=false;
      if(e.code==='LOCKED'){save(c.id,'');grant='';await categories();if(c.configured)passwordDialog(c,remembered?'':errorText(e.code))}
      else dest.replaceChildren(message(errorText(e.code),()=>showList(c)));
    }
  }
  async function play(c,v,slot){
    const id=++serial;stopVideo();slot.replaceChildren(message(t('Đang mở video…','Video wird geöffnet…')));
    try{
      const r=await call('play',{token:grant,video:v.id});
      if(!panel||id!==serial)return;
      // URL is a short-lived ticket, never a public source file.
      const url=new URL(r.url);
      if(url.origin!=='https://nguyenron.com'||url.pathname!=='/app-video.php')throw {code:'SERVER_ERROR'};
      const video=node('video','rv-player');video.controls=true;video.playsInline=true;video.preload='metadata';
      video.setAttribute('controlsList','nodownload noremoteplayback');video.setAttribute('disablePictureInPicture','');video.setAttribute('disableRemotePlayback','');
      video.addEventListener('contextmenu',e=>e.preventDefault());
      video.addEventListener('error',()=>{if(panel&&id===serial)slot.replaceChildren(message(t('Không thể phát video.','Video kann nicht abgespielt werden.'),()=>play(c,v,slot)))});
      if(v.thumbnail)video.poster=v.thumbnail;
      video.src=url.href;
      const name=node('h2','rv-player-title',v.title);
      slot.replaceChildren(video,name);if(v.description)slot.append(node('p','rv-player-description',v.description));
      slot.scrollIntoView({block:'start',behavior:'smooth'});
    }catch(e){if(!panel||id!==serial)return;
      if(e.code==='LOCKED'){save(c.id,'');grant='';await categories();if(c.configured)passwordDialog(c,errorText(e.code))}
      else slot.replaceChildren(message(errorText(e.code),()=>play(c,v,slot)));
    }
  }
  function open(){
    if(panel||!authenticated()||!homeGrid())return;
    ownerToken=accountToken();ownerId=null;
    panel=node('section','rv-screen');panel.setAttribute('aria-label',t('Kho video đường thi','Prüfungsstrecken'));
    const host=homeGrid().closest('.app-shell');
    host.append(panel);categories();
  }
  function inject(){
    if(panel&&(!panel.isConnected||!authenticated()||ownerToken!==accountToken()))close();
    const grid=homeGrid();
    const existing=d.getElementById('rv-home-card');
    if(!grid||!authenticated()){
      if(existing)existing.remove();
      return;
    }
    if(existing&&existing.parentElement!==grid)existing.remove();
    const card=grid.querySelector('#rv-home-card');
    if(card){
      if(grid.lastElementChild!==card)grid.append(card);
      return;
    }
    const b=button('','home-card rv-home-card',open);b.id='rv-home-card';
    b.append(node('span','rv-home-icon','▶'),node('b','',t('Video đường thi','Prüfungsstrecken')),node('small','',t('Xem video các tuyến đường thi','Videos der Prüfungsstrecken')));
    grid.append(b);
  }
  function start(){
    inject();
    new MutationObserver(inject).observe(d.getElementById('root')||d.body,{subtree:true,childList:true});
    w.addEventListener('storage',inject);w.addEventListener('focus',inject);
    w.addEventListener('pagehide',close);
  }
  if(d.readyState==='loading')d.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
