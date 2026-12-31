const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {JSDOM}=require('jsdom');
const source=fs.readFileSync(path.join(__dirname,'../public/features/route-videos.js'),'utf8');
const flush=()=>new Promise(resolve=>setTimeout(resolve,40));
function setup({configured=true,allowRemember=true,loggedIn=true}={}) {
 const home='<main class="p page-scroll"><div class="grid cards-grid"><button class="home-card">Học</button><button class="home-card" id="speed-room-home-card">Phòng tốc độ</button><button class="home-card" id="ai-assistant-home-card">Trợ lý AI</button></div></main>';
 const login='<main class="login-page"><button class="primary">Einloggen</button></main>';
 const dom=new JSDOM('<div id="root"><div class="app-shell">'+(loggedIn?home:login)+'</div></div>',{url:'https://app.example/',runScripts:'outside-only'});
 const w=dom.window;w.localStorage.setItem('ui_lang','vi');if(loggedIn)w.localStorage.setItem('token','student-token');
 const requests=[];
 w.fetch=async(url,opt)=>{
  const action=new URL(url).searchParams.get('action');
  const data=opt.body?JSON.parse(opt.body):null;requests.push({action,data,credentials:opt.credentials,auth:opt.headers.Authorization});
  let response={ok:true};
  if(action==='categories'){response.accountId=41;response.categories=[{id:1,name:'Tuv',count:1,configured,allowRemember}];}
  else if(action==='unlock'){if(configured&&data.password!=='test-password') return {ok:false,status:403,json:async()=>({ok:false,code:'WRONG_PASSWORD'})};response.token='test-grant';response.remember=configured&&allowRemember&&data.remember;}
  else if(action==='list')response.videos=[{id:2,title:'Video 1',duration:60,description:'Example'}];
  else if(action==='play')response.url='https://nguyenron.com/app-video.php?action=stream&ticket=fixture';
  return {ok:true,status:200,json:async()=>response};
 };
 w.HTMLElement.prototype.scrollIntoView=function(){};
 w.HTMLMediaElement.prototype.pause=function(){};
 w.HTMLMediaElement.prototype.load=function(){};
 w.eval(source);w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
 return {dom,w,requests,find:s=>w.document.querySelector(s),home,login};
}
test('only authenticated dashboard shows a single card after the existing cards, never login',async()=>{
 const {dom,w,find,home,login,requests}=setup({loggedIn:false});try{
  assert.equal(find('#rv-home-card'),null);assert.equal(requests.length,0);
  w.localStorage.setItem('token','student-token');find('.app-shell').innerHTML=home;await flush();
  assert.ok(find('#rv-home-card'));assert.equal(find('.cards-grid').lastElementChild.id,'rv-home-card');
  const later=w.document.createElement('button');later.className='home-card';later.textContent='New feature';find('.cards-grid').append(later);await flush();
  assert.equal(find('.cards-grid').lastElementChild.id,'rv-home-card');assert.equal(w.document.querySelectorAll('#rv-home-card').length,1);
  find('#rv-home-card').click();await flush();assert.ok(find('.app-shell>.rv-screen'));
  assert.equal(requests[0].auth,'Bearer student-token');assert.equal(requests[0].credentials,'omit');
  w.localStorage.removeItem('token');find('.app-shell').innerHTML=login;await flush();
  assert.equal(find('#rv-home-card'),null);assert.equal(find('.rv-screen'),null);
 }finally{dom.window.close()}
});
test('open category directly plays through account-bound API without password or persistent grant',async()=>{
 const {dom,w,find,requests}=setup({configured:false});try{
  find('#rv-home-card').click();await flush();assert.equal(find('.rv-lock').textContent,'🔓');
  find('.rv-category').click();await flush();
  assert.equal(find('.rv-dialog'),null);assert.equal(find('.rv-video-info strong').textContent,'Video 1');
  assert.deepEqual(requests.find(x=>x.action==='unlock').data,{category:1,password:'',remember:false});
  assert.equal(requests.find(x=>x.action==='list').data.token,'test-grant');
  assert.equal(w.localStorage.getItem('ron_route_grant_v2_41_1'),null);
  assert.equal(find('.rv-lock-button'),null);find('.rv-video-card').click();await flush();
  assert.match(find('video').src,/^https:\/\/nguyenron\.com\/app-video\.php\?action=stream/);
  assert.match(find('video').getAttribute('controlsList'),/nodownload/);
 }finally{dom.window.close()}
});
test('protected category requires correct password, remember is scoped to account and Lock clears it',async()=>{
 const {dom,w,find,requests}=setup();try{
  find('#rv-home-card').click();await flush();assert.equal(find('.rv-lock').textContent,'🔒');
  find('.rv-category').click();assert.ok(find('.rv-password'));assert.ok(find('.rv-remember input'));
  const submit=()=>find('.rv-dialog').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
  find('.rv-password').value='incorrect';submit();await flush();assert.match(find('.rv-dialog-error').textContent,/Mật khẩu không đúng/);
  assert.equal(requests.filter(x=>x.action==='list').length,0);
  find('.rv-password').value='test-password';find('.rv-remember input').checked=true;submit();await flush();
  assert.equal(find('.rv-video-info strong').textContent,'Video 1');
  assert.equal(w.localStorage.getItem('ron_route_grant_v2_41_1'),'test-grant');
  assert.ok(!JSON.stringify({...w.localStorage}).includes('test-password'));
  find('.rv-lock-button').click();await flush();assert.equal(w.localStorage.getItem('ron_route_grant_v2_41_1'),null);
 }finally{dom.window.close()}
});
test('admin may disable remembering; account change closes the video screen',async()=>{
 const {dom,w,find}=setup({allowRemember:false});try{
  find('#rv-home-card').click();await flush();find('.rv-category').click();
  assert.equal(find('.rv-remember input'),null);find('.rv-password').value='test-password';
  find('.rv-dialog').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));await flush();
  assert.equal(find('.rv-video-info strong').textContent,'Video 1');
  assert.equal(w.localStorage.getItem('ron_route_grant_v2_41_1'),null);
  w.localStorage.setItem('token','new-student-token');w.dispatchEvent(new w.Event('storage'));await flush();
  assert.equal(find('.rv-screen'),null);
 }finally{dom.window.close()}
});
