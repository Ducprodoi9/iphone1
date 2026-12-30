const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {JSDOM}=require('jsdom');
const source=fs.readFileSync(path.join(__dirname,'../public/features/route-videos.js'),'utf8');
const flush=()=>new Promise(resolve=>setTimeout(resolve,35));
function setup(allowRemember=true) {
 const dom=new JSDOM('<div id="root"><main class="login-page"><button class="primary">Einloggen</button></main></div>',{url:'https://app.example/',runScripts:'outside-only'});
 const w=dom.window; w.localStorage.setItem('ui_lang','vi');
 const requests=[];
 w.fetch=async(url,opt)=>{
  const action=new URL(url).searchParams.get('action');
  const data=opt.body?JSON.parse(opt.body):null; requests.push({action,data,credentials:opt.credentials});
  let response={ok:true};
  if(action==='categories')response.categories=[{id:1,name:'Tuv',count:1,configured:true,allowRemember}];
  else if(action==='unlock'){if(data.password==='incorrect')return {ok:false,json:async()=>({ok:false,code:'WRONG_PASSWORD'})}; response.token='test-grant'; response.remember=allowRemember&&data.remember;}
  else if(action==='list')response.videos=[{id:2,title:'Video 1',duration:60,description:'Example'}];
  return {ok:true,json:async()=>response};
 };
 w.eval(source); w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
 return {dom,w,requests,find:s=>w.document.querySelector(s)};
}
test('route catalogue is reachable without learning account, password unlock stores a grant not the password', async()=>{
 const {dom,w,requests,find}=setup();try{
  assert.ok(find('.rv-login-button'));
  find('.rv-login-button').click(); await flush();
  assert.equal(requests[0].action,'categories'); assert.equal(requests[0].credentials,'omit');
  find('.rv-category').click(); assert.ok(find('.rv-password')); assert.ok(find('.rv-remember input'));
  find('.rv-password').value='test-password'; find('.rv-remember input').checked=true;
  find('.rv-dialog').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true})); await flush(); await flush();
  assert.equal(find('.rv-video-info strong').textContent,'Video 1');
  assert.equal(w.localStorage.getItem('ron_route_grant_1'),'test-grant');
  assert.ok(!JSON.stringify({...w.localStorage}).includes('test-password'));
  assert.equal(requests.find(x=>x.action==='list').data.token,'test-grant');
  find('.rv-lock-button').click(); await flush();
  assert.equal(w.localStorage.getItem('ron_route_grant_1'),null);
 }finally{dom.window.close()}
});
test('admin may disallow remembering and a wrong password shows an error',async()=>{
 const {dom,w,find,requests}=setup(false);try{
  find('.rv-login-button').click();await flush();find('.rv-category').click();
  assert.equal(find('.rv-remember input'),null);
  find('.rv-password').value='incorrect';find('.rv-dialog').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
  await flush();assert.match(find('.rv-dialog-error').textContent,/Mật khẩu không đúng/);
  assert.equal(requests.filter(x=>x.action==='list').length,0);
  assert.equal(w.localStorage.getItem('ron_route_grant_1'),null);
 }finally{dom.window.close()}
});
