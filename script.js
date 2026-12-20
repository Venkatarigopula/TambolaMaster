'use strict';
const $ = id => document.getElementById(id);
const all = Array.from({length:90}, (_,i) => i+1);
const key = 'tambola-master-v1';
const native = window.Capacitor?.isNativePlatform?.();
const tts = native && window.Capacitor.Plugins.CallerSpeech;
const synth = window.speechSynthesis;
let historyList = [], mode = 'ready', timer, watchdog, generation = 0;
let speaking = false, held = false, voices = [], preferred = '';
const packs = [
  ['af_heart','Heart · Female (US)'],
  ['bf_emma','Emma · Female (UK)'],
  ['am_michael','Michael · Male (US)'],
  ['bm_george','George · Male (UK)']
].map(([id,name])=>({id,name,voiceURI:'offline:'+id}));
let player = null;
function stopRecording(){
  if(!player) return;
  player.onended=player.onerror=null;
  player.pause();
  player.removeAttribute('src');
  player.load();
  player=null;
}
for (const n of [1,2,3,4,5,6,7,8,9,10,12,15,20,30,45,60])
  $('interval').add(new Option(n+' sec',n,false,n===5));
const cells = all.map(n => {
  const cell = document.createElement('div');
  cell.textContent = n;
  $('grid').append(cell);
  return cell;
});
function storageWarning() { $('save').textContent = 'Game storage unavailable. Keep this window open.'; }
try {
  const data = JSON.parse(localStorage.getItem(key));
  if (data) {
    const list = data.calls;
    if (Array.isArray(list) && new Set(list).size===list.length && list.every(n=>all.includes(n))) {
      historyList = list;
      if (list.length && data.auto) mode='paused';
    }
    for (const id of ['rate','interval','volume']) {
      const original = $(id).value;
      $(id).value = data[id] ?? original;
      if (!$(id).value) $(id).value = original;
    }
    preferred = data.voice || '';
  }
} catch { storageWarning(); }
function save() {
  try {
    localStorage.setItem(key,JSON.stringify({calls:historyList,auto:mode!=='ready',
      voice:preferred,rate:$('rate').value,volume:$('volume').value,interval:$('interval').value}));
  } catch { storageWarning(); }
}
function render() {
  const n = historyList.length, last = historyList.at(-1);
  if (n===90) mode='ready';
  $('status').textContent = n===90?'Complete':mode==='running'?'Calling':mode==='paused'?'Paused':n?'Manual':'Ready';
  $('status').className = mode==='running'?'live':'';
  $('auto').textContent = {ready:'▶ Start',running:'Ⅱ Pause',paused:'▶ Resume'}[mode];
  $('auto').disabled = $('next').disabled = n===90;
  $('repeat').disabled = !n;
  $('number').textContent = last ?? '–';
  $('count').textContent=n;
  $('left').textContent=90-n;
  $('progress').value=n;
  cells.forEach((el,i)=>el.className = i+1===last?'called latest':historyList.includes(i+1)?'called':'');
  $('recent').replaceChildren(...Array.from({length:5},(_,i)=>{
    const el=document.createElement('span');
    el.textContent=historyList[n-i-1] ?? '–';
    if (!i && n) el.className='latest';
    return el;
  }));
}
function schedule() {
  clearTimeout(timer);
  if (mode==='running' && !speaking && !held && historyList.length<90)
    timer=setTimeout(()=>{ if(mode==='running') draw(); }, Number($('interval').value)*1000);
}
function voiceUI(message) {
  $('speech').textContent=message;
  $('hold').textContent=held?'Resume voice':'Pause voice';
  $('hold').disabled=$('stop').disabled=!speaking && !held;
}
function loadVoices(list) {
  const local=list.filter(v=>v.localService!==false);
  local.sort((a,b)=>Number(/^en/i.test(b.lang))-Number(/^en/i.test(a.lang)));
  const gender=v=>/female|zira|samantha|hazel|heera|susan/i.test(v.name)?1:/\bmale\b|david|mark|daniel|ravi/i.test(v.name)?2:0;
  const device=[...new Set([local[0],local.find(v=>gender(v)===1),local.find(v=>gender(v)===2),...local].filter(Boolean))].slice(0,3);
  voices=[...packs,...device];
  $('voice').replaceChildren();
  for(const [label,items] of [['Built-in · Offline',packs],['Device voices',device]]){
    if(!items.length) continue;
    const group=document.createElement('optgroup');
    group.label=label;
    for(const v of items) group.append(new Option(v.id?v.name:v.name+' ('+v.lang+')',v.voiceURI||v.name));
    $('voice').append(group);
  }
  if (voices.some(v=>(v.voiceURI||v.name)===preferred)) $('voice').value=preferred;
  if (!speaking && !held) voiceUI('');
}
function cancelSpeech() {
  generation++;
  clearTimeout(watchdog);
  if (player) stopRecording();
  else if (speaking) {
    try { if (tts) tts.stop().catch(()=>{}); else synth.cancel(); } catch {}
  }
  speaking=held=false;
}
function callPhrase(n) {
  const small = ['zero','one','two','three','four','five','six','seven','eight','nine',
    'ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen'];
  const tens = ['','','twenty','thirty','forty','fifty','sixty','seventy','eighty','ninety'];
  if (n < 10) return small[n];
  const first = Math.floor(n / 10), last = n % 10;
  const full = n < 20 ? small[n] : tens[first] + (last ? '-' + small[last] : '');
  return [small[first], small[last], full].join(', ');
}
function announce(fallback=false,number=historyList.at(-1)) {
  clearTimeout(timer);
  cancelSpeech();
  const token=generation;
  const v=fallback ? packs[0] : voices[$('voice').selectedIndex];
  const volume=Number($('volume').value)/100;
  if (!v || !volume) {
    voiceUI(!volume?'Muted':'No local voice available');
    schedule();
    return;
  }
  speaking=true;
  voiceUI('Speaking…');
  function finish(error=false) {
    if (token!==generation || !speaking) return;
    if(error && !packs.includes(v)){
      preferred=packs[0].voiceURI;
      $('voice').value=preferred;
      save();
      announce(true,number);
      return;
    }
    if (error) cancelSpeech();
    else { clearTimeout(watchdog); stopRecording(); speaking=false; generation++; }
    voiceUI(error?'Playback failed · tap Repeat':'');
    schedule();
  }
  watchdog=setTimeout(()=>finish(true),12000);
  const text=callPhrase(number), rate=Number($('rate').value);
  try {
    if(packs.includes(v)){
      player=new Audio();
      player.volume=volume;
      player.preservesPitch=true;
      player.onended=()=>finish();
      player.onerror=()=>finish(true);
      player.src='assets/audio/'+v.id+'/'+number+'.mp3';
      player.defaultPlaybackRate=player.playbackRate=rate;
      player.play().catch(()=>finish(true));
    }
    else if (tts) tts.say({text,rate,volume,name:v.name}).then(()=>finish(),()=>finish(true));
    else {
      const u=new SpeechSynthesisUtterance(text);
      Object.assign(u,{voice:v,lang:v.lang,volume,rate});
      u.onend=()=>finish();
      u.onerror=()=>finish(true);
      synth.speak(u);
    }
  } catch { finish(true); }
}
function draw() {
  const pool=all.filter(n=>!historyList.includes(n));
  if (!pool.length) return;
  historyList.push(pool[Math.floor(Math.random()*pool.length)]);
  render(); save(); announce();
}
$('auto').onclick=()=>{
  if (mode==='ready') { mode='running'; draw(); return; }
  mode=mode==='running'?'paused':'running';
  render(); save(); schedule();
};
$('next').onclick=draw;
$('repeat').onclick=()=>announce();
$('preview').onclick=()=>announce(false,historyList.at(-1) ?? 76);
$('hold').onclick=()=>{
  if (held) return announce(false,historyList.at(-1) ?? 76);
  // Short utterances restart on resume, including on devices without TTS pause.
  cancelSpeech(); held=true; voiceUI('Voice paused');
};
$('stop').onclick=()=>{ cancelSpeech(); voiceUI('Voice stopped'); schedule(); };
function resetGame(){
  if (!confirm('Restart the game and clear all called numbers?')) return false;
  mode='ready'; clearTimeout(timer); cancelSpeech(); historyList=[];
  voiceUI(''); render(); save();
  return true;
}
$('reset').onclick=resetGame;
const artwork=document.querySelector('.poster img');
artwork.onerror=()=>artwork.parentElement.classList.add('fallback');
if(artwork.complete && !artwork.naturalWidth) artwork.onerror();
function showMenu(){
  if(mode==='running') mode='paused';
  clearTimeout(timer); cancelSpeech(); voiceUI(''); save(); render();
  document.body.classList.add('at-home');
}
function enterGame(){
  document.body.classList.remove('at-home');
  scrollTo(0,0);
  if(!historyList.length) $('auto').click();
  else if(mode==='paused') $('auto').click();
}
$('play').onclick=enterGame;
$('fresh').onclick=()=>{ if(resetGame()) enterGame(); };
$('menu').onclick=showMenu;
function notice(text){
  $('message').textContent=text;
  $('notice').showModal();
}
$('ads').onclick=()=>notice('Tambola Master is already ad-free. No purchase is needed.');
$('quit').onclick=async()=>{
  if(!confirm('Quit Tambola Master? Your game is saved.')) return;
  showMenu();
  if(native){
    try { await tts.quit(); return; } catch {}
  } else if(window.opener) window.close();
  notice('Game saved. You can close this window now.');
};
$('interval').onchange=()=>{save();schedule();};
$('voice').onchange=()=>{preferred=$('voice').value;save();};
$('rate').onchange=save;
$('volume').oninput=()=>{ $('level').textContent=$('volume').value+'%';if(player) player.volume=Number($('volume').value)/100;save(); };
$('level').textContent=$('volume').value+'%';
render();
loadVoices([]);
if (tts) tts.voices().then(result=>loadVoices(result.list)).catch(()=>loadVoices([]));
else if (synth) {
  const refresh=()=>loadVoices(synth.getVoices());
  synth.onvoiceschanged=refresh;
  try { refresh(); } catch { loadVoices([]); }
}
$('full').hidden=!document.fullscreenEnabled;
const compact=matchMedia('(max-width:740px), (max-height:500px) and (max-width:960px)');
const sound=document.querySelector('.sound');
const timing=$('interval').parentElement;
function arrangeControls(){
  if (compact.matches) {
    $('panel').prepend(sound,timing);
  } else {
    $('panel').close();
    document.querySelector('main').append(sound);
    document.querySelector('.caller').append(timing);
  }
}
compact.addEventListener('change',arrangeControls);
arrangeControls();
$('settings').onclick=()=>$('panel').showModal();
$('full').onclick=async()=>{
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch { $('full').hidden=true; }
};
if (native) $('offline').textContent='On device';
else if ('serviceWorker' in navigator && location.protocol!=='file:') {
  navigator.serviceWorker.register('./service-worker.js').then(()=>navigator.serviceWorker.ready)
    .then(()=>$('offline').textContent='Offline ready')
    .catch(()=>$('offline').textContent='Cache unavailable');
}
