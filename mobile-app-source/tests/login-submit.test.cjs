const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {JSDOM}=require('jsdom');
const flush=()=>new Promise(r=>setTimeout(r,40));
let bundle;
async function setup(t,loginResponse){
  const dom=new JSDOM('<div id="root"></div>',{url:'https://login.test',runScripts:'outside-only',pretendToBeVisual:true});
  t.after(()=>dom.window.close());const w=dom.window,requests=[];
  w.localStorage.setItem('device_id','isolated-login-fixture');w.localStorage.setItem('ui_lang','vi');w.AbortController=AbortController;
  w.fetch=async(url,options)=>{
    const endpoint=new URL(url).pathname.split('/').pop();requests.push({endpoint,options});
    const data=endpoint==='login.php'?await loginResponse():endpoint==='me.php'?{success:true,user:{name:'Fixture'}}:{success:true,stats:{}};
    return {ok:data.success!==false,status:data.success===false?401:200,json:async()=>data};
  };
  bundle ||= import('vite').then(({build})=>build({root:path.join(__dirname,'..'),configFile:false,logLevel:'silent',define:{'process.env.NODE_ENV':'"production"'},build:{write:false,minify:false,lib:{entry:path.join(__dirname,'../src/main.tsx'),formats:['iife'],name:'LoginTest'}}})).then(r=>r[0].output.find(x=>x.type==='chunk').code);
  w.eval(await bundle);await flush();
  const inputs=w.document.querySelectorAll('.login-page input');
  for(const [i,value] of ['fixture@example.invalid','fixture-password'].entries()){
    Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype,'value').set.call(inputs[i],value);
    inputs[i].dispatchEvent(new w.Event('input',{bubbles:true}));
  }
  await flush();return {w,doc:w.document,requests,button:w.document.querySelector('.login-page .primary')};
}

test('rapid login taps issue one request and keep the current attempt authoritative',async t=>{
  let finish;const c=await setup(t,()=>new Promise(r=>finish=r));
  c.button.click();c.button.click();await flush();
  assert.equal(c.requests.filter(r=>r.endpoint==='login.php').length,1);
  assert.equal(c.button.disabled,true);
  finish({success:true,token:'a'.repeat(64)});await flush();await flush();
  assert.equal(c.w.localStorage.getItem('token'),'a'.repeat(64));
  assert.ok(c.doc.querySelector('.home-card'));
});

test('credential failure releases login controls and allows one explicit retry',async t=>{
  let finish,count=0;const c=await setup(t,()=>++count===1?new Promise(r=>finish=r):{success:true,token:'b'.repeat(64)});
  c.button.click();await flush();assert.equal(c.button.disabled,true);
  finish({success:false,message:'Sai tài khoản hoặc mật khẩu'});await flush();
  assert.equal(c.button.disabled,false);assert.match(c.doc.querySelector('.error').textContent,/mật khẩu/);
  c.button.click();await flush();await flush();
  assert.equal(count,2);assert.equal(c.w.localStorage.getItem('token'),'b'.repeat(64));
});

test('malformed successful login response cannot create an invalid saved session',async t=>{
  const c=await setup(t,()=>({success:true}));c.button.click();await flush();await flush();
  assert.equal(c.w.localStorage.getItem('token'),null);
  assert.ok(c.doc.querySelector('.login-page'));
  assert.ok(c.doc.querySelector('.error'));
});
