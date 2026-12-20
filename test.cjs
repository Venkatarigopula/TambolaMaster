// Run with a local static server on port 8080. Uses a disposable Edge profile.
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const fs=require('node:fs');
const profile=fs.mkdtempSync(process.cwd()+'/.edge-');
const edge=spawn(process.env.EDGE_PATH||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  ['--headless=new','--no-first-run','--disable-background-networking','--user-data-dir='+profile,'--remote-debugging-port=0','about:blank'],{windowsHide:true});
const delay=ms=>new Promise(r=>setTimeout(r,ms));
let socket,seq=0;
async function until(fn){
  for(let i=0;i<300;i++){if(await fn())return;await delay(100);}
  throw Error('Timed out: '+fn);
}
async function run(){
  const file=profile+'/DevToolsActivePort';
  await until(()=>fs.existsSync(file));
  const port=fs.readFileSync(file,'utf8').split('\n')[0].trim();
  const pages=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
  socket=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);
  await new Promise(r=>socket.onopen=r);
  const pending=new Map(), errors=[];
  socket.onmessage=e=>{
    const m=JSON.parse(e.data);
    if(m.method==='Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.text);
    pending.get(m.id)?.(m);
    pending.delete(m.id);
  };
  function send(method,params={}){
    return new Promise((resolve,reject)=>{
      pending.set(++seq,m=>m.error?reject(Error(m.error.message)):resolve(m.result));
      socket.send(JSON.stringify({method,params,id:seq}));
    });
  }
  async function js(expression){
    const r=await send('Runtime.evaluate',{expression,returnByValue:true,userGesture:true,awaitPromise:true});
    if(r.exceptionDetails)throw Error(r.exceptionDetails.exception.description);
    return r.result.value;
  }
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Page.addScriptToEvaluateOnNewDocument',{source:`
    window.confirm=()=>true;
    Object.defineProperty(window,'speechSynthesis',{value:{
      getVoices:()=>localStorage.noDeviceVoices?[]:[{name:'Test',lang:'en-US',localService:true}],
      speak(u){window.current=u},cancel(){window.current=null}
    }});
    window.SpeechSynthesisUtterance=class{constructor(text){this.text=text}};
  `});
  await send('Page.navigate',{url:'http://127.0.0.1:8080/index.html'});
  await until(()=>js("document.getElementById('offline')?.textContent==='Offline ready'"));
  console.log('Service worker ready');
  assert.equal(await js("$('voice').value"),'offline:af_heart');
  await js("$('preview').click()");
  await until(()=>js("player && player.currentTime>0.05"));
  assert.ok(await js("player.src.endsWith('/76.mp3') && !historyList.length"));
  await js("$('stop').click()");
  await js("$('voice').value='Test';$('voice').onchange()");
  assert.ok(await js("document.querySelector('.poster img').naturalWidth>0"));
  await js("$('ads').click()");
  assert.ok(await js("$('notice').open && $('message').textContent.includes('ad-free')"));
  await js("$('notice').close();$('quit').click()");
  assert.ok(await js("$('notice').open"));
  await js("$('notice').close();$('play').click();$('menu').click()");
  assert.ok(await js("mode==='paused' && historyList.length===1"));
  await js("$('fresh').click()");
  assert.ok(await js("mode==='running' && historyList.length===1"));
  await js("$('reset').click()");
  for(const [width,height] of [[1280,900],[768,1024],[320,568],[844,390],[360,740],[390,844]]){
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<750||height<500});
    await delay(120);
    await js("$('menu').click()");
    assert.ok(await js("['play','fresh','ads','quit'].every(id=>{const r=$(id).getBoundingClientRect();return r.height>=44 && document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===$(id)})"));
    if(width===390) fs.writeFileSync('menu-preview.png',Buffer.from((await send('Page.captureScreenshot')).data,'base64'));
    await js("$('play').click();$('reset').click()");
    console.log(width,height,await js("[$('grid').getBoundingClientRect().bottom,$('auto').getBoundingClientRect().top,document.documentElement.scrollHeight]"));
    assert.ok(await js('document.documentElement.scrollWidth<=document.documentElement.clientWidth'));
    if(width<750||height<500){
      if(height>=568) assert.ok(await js("document.querySelector('.board').getBoundingClientRect().bottom<=document.querySelector('.actions').getBoundingClientRect().top"));
      assert.ok(await js("['auto','next','repeat','reset'].every(id=>$(id).offsetHeight>=48 && $(id).getBoundingClientRect().bottom<=innerHeight)"));
      assert.ok(await js("$('settings').click(); $('panel').open && $('interval').offsetWidth>0 && $('voice').offsetWidth>0"));
      await js("$('panel').close();scrollTo(0,document.documentElement.scrollHeight)");
      assert.ok(await js("$('grid').getBoundingClientRect().bottom <= $('auto').getBoundingClientRect().top"));
      await js("scrollTo(0,0)");
    }
  }
  const click=id=>js("document.getElementById('"+id+"').click()");
  const count=()=>js("+$('count').textContent");
  assert.deepEqual(await js("[7,10,11,19,40,76,90].map(callPhrase)"),
    ['seven','one, zero, ten','one, one, eleven','one, nine, nineteen','four, zero, forty','seven, six, seventy-six','nine, zero, ninety']);
  await js("const originalRandom=Math.random; Math.random=()=>75.5/90; $('next').click(); Math.random=originalRandom");
  assert.equal(await js('current.text'),'seven, six, seventy-six');
  assert.equal(await js("$('number').textContent"),'76');
  assert.equal(await js("getComputedStyle($('number')).color"),'rgb(48, 15, 8)');
  await delay(350);
  fs.writeFileSync('caller-preview.png',Buffer.from((await send('Page.captureScreenshot')).data,'base64'));
  await click('reset');
  await js("$('interval').value='1';$('rate').value='1.3'");
  await click('auto');assert.equal(await count(),1);
  assert.equal(await js('current.rate'),1.3);
  await delay(1200);assert.equal(await count(),1);
  await click('hold');assert.equal(await js('current'),null);
  await click('hold');await js('current.onend()');
  await until(async()=>await count()===2);
  await click('auto');await click('next');await click('stop');
  await delay(1200);assert.equal(await count(),3);
  await click('repeat');assert.equal(await js('current.text'),await js("callPhrase(+$('number').textContent)"));
  await js('current.onerror()');
  assert.ok(await js("player.src.includes('/af_heart/')"));
  await click('stop');await click('auto');
  await until(async()=>await count()===4);
  const saved=await js('historyList.slice()');
  await send('Network.enable');
  await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
  await js("window.oldPage=true;localStorage.noDeviceVoices='yes';$('voice').value='offline:bm_george';$('voice').onchange()");
  await send('Page.reload');
  await until(()=>js("!window.oldPage && document.querySelectorAll('.called').length===4"));
  await until(()=>js("document.querySelector('.poster img').naturalWidth>0"));
  assert.deepEqual(await js('historyList.slice()'),saved);
  assert.equal(await js('mode'),'paused');
  assert.equal(await js("$('voice').value"),'offline:bm_george');
  assert.equal(await js("$('voice').options.length"),4);
  const decoded=await js(`(async()=>{
    const ctx=new OfflineAudioContext(1,24000,24000);
    let count=0;
    for(const pack of packs){
      for(let n=1;n<=90;n++){
        const r=await fetch('assets/audio/'+pack.id+'/'+n+'.mp3');
        const clip=await ctx.decodeAudioData(await r.arrayBuffer());
        if(clip.duration<0.2 || clip.duration>7 || !clip.getChannelData(0).some(x=>x>0.1)) throw Error(r.url);
        count++;
      }
    }
    return count;
  })()`);
  assert.equal(decoded,360);
  for(const id of ['af_heart','am_michael','bf_emma','bm_george']){
    await js("$('voice').value='offline:"+id+"';$('voice').onchange();$('repeat').click()");
    await until(()=>js("player && player.currentTime>0.05"));
    assert.ok(await js("player.src.includes('/"+id+"/') && player.playbackRate===1.3"));
    await click('hold');assert.ok(await js("held && !player"));
    await click('hold');
    await until(()=>js("!speaking && !player"));
    assert.equal(await js("$('speech').textContent"),'');
  }
  console.log('PASS: 360 cached MP3s decoded, all four voices played offline without device voices');
  await click('auto');
  await js("for(let i=0;i<90;i++)$('next').click()");
  const list=await js('historyList.slice()');
  assert.deepEqual([...list].sort((a,b)=>a-b),Array.from({length:90},(_,i)=>i+1));
  assert.deepEqual(await js("Array.from($('recent').children,x=>+x.textContent)"),list.slice(-5).reverse());
  assert.equal(await js("document.querySelectorAll('.called').length"),90);
  assert.equal(await js("$('auto').disabled && $('next').disabled && mode==='ready'"),true);
  await click('reset');assert.equal(await count(),0);
  assert.equal(await js("document.querySelectorAll('.called,.latest').length"),0);
  assert.deepEqual(errors,[]);
  console.log('PASS: responsive layout, speech, timer, pause, resume, manual next, offline reload, restoration, all 90, latest five, completion and restart');
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{
  socket?.close();edge.kill();
});
