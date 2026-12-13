(() => {
  'use strict';
  const layers = [
    ['rain','Window rain','Fine drops on glass'],['rumble','Distant rumble','Weather beyond the room'],
    ['hum','Low room hum','The building breathing'],['warmth','Vinyl / tape warmth','Soft analog texture'],
    ['wind','Wind draught','Air moving through gaps'],['water','Soft water lap','A slow edge of water'],
    ['rhythm','Clock / train rhythm','A gentle repeating pulse'],['chime','Muted chime / murmur','A note in the distance']
  ];
  const presets = [
    {name:'Rainy Ferry Waiting Room',sub:'2:14 AM · Coastline, somewhere',note:'A light on across the water',mix:[72,35,34,22,18,38,12,10]},
    {name:'Quiet Greenhouse During Light Hail',sub:'4:27 PM · Glass & leaves',note:'Glass roof, soft weather',mix:[55,22,18,10,35,20,0,15]},
    {name:'Empty Laundromat at Midnight',sub:'12:03 AM · Last cycle',note:'One machine still turning',mix:[12,12,68,31,8,0,46,15]},
    {name:'Old Wooden Library Reading Room',sub:'6:41 PM · Before closing',note:'Paper, timber, time',mix:[25,12,31,55,18,0,36,13]},
    {name:'Night Train Sleeper Corridor',sub:'3:18 AM · Somewhere north',note:'A moving room',mix:[18,59,48,22,36,0,65,16]},
    {name:'Harbour Foghorn & Rain',sub:'5:06 AM · Low tide',note:'The coast before dawn',mix:[60,58,14,9,47,63,0,27]}
  ];
  const $ = id => document.getElementById(id);
  const state = {name:presets[0].name,sub:presets[0].sub,mix:[...presets[0].mix],preset:0,timer:0,endsAt:0,playing:false,muted:false};
  let ctx, master, nodes=[], chimeInterval, dropletInterval, timerInterval, stopTimeout;
  const grid=$('preset-grid'), sliders=$('sliders');
  presets.forEach((p,i)=>{const b=document.createElement('button');b.type='button';b.className='preset';b.dataset.index=i;b.innerHTML=`<span class="number">0${i+1} / ROOM</span><strong>${p.name}</strong><small>${p.note} →</small>`;b.addEventListener('click',()=>selectPreset(i));grid.appendChild(b)});
  layers.forEach(([key,label,desc],i)=>{const box=document.createElement('div');box.className='slider-card';box.innerHTML=`<div class="slider-top"><label for="layer-${key}">${label}</label><output id="out-${key}" for="layer-${key}"></output></div><input id="layer-${key}" type="range" min="0" max="100" step="1" aria-label="${label} level"><small>${desc}</small>`;sliders.appendChild(box);box.querySelector('input').addEventListener('input',e=>{state.mix[i]=Number(e.target.value);state.preset=-1;render();updateGains(1.5)})});
  function render(){
    $('room-name').value=state.name;$('char-count').textContent=`${state.name.length} / 48`;
    $('scene-title').textContent=state.name||'Your unnamed room';$('scene-sub').textContent=state.sub;
    layers.forEach(([key],i)=>{$(`layer-${key}`).value=state.mix[i];$(`out-${key}`).textContent=`${state.mix[i]}%`});
    [...grid.children].forEach((b,i)=>{b.classList.toggle('active',i===state.preset);b.setAttribute('aria-pressed',String(i===state.preset))});
    $('timer').value=String(state.timer);
    $('mute').textContent=state.muted?'Unmute all':'Mute all';$('mute').setAttribute('aria-pressed',String(state.muted));
    $('play-text').textContent=state.playing?'Leave this room':'Enter this room';$('play-icon').textContent=state.playing?'Ⅱ':'▶';
    document.body.classList.toggle('playing',state.playing);
  }
  function selectPreset(i){const p=presets[i];state.name=p.name;state.sub=p.sub;state.mix=[...p.mix];state.preset=i;render();updateGains(1.5);$('audio-status').textContent=`${p.name} is ready. ${state.playing?'Now playing.':'Press play to listen.'}`}
  $('room-name').addEventListener('input',e=>{state.name=e.target.value.slice(0,48);state.sub='A room of your making';state.preset=-1;render()});
  function makeNoise(color){const length=ctx.sampleRate*3;const buffer=ctx.createBuffer(1,length,ctx.sampleRate),d=buffer.getChannelData(0);let brown=0,p0=0,p1=0,p2=0;for(let i=0;i<length;i++){const w=Math.random()*2-1;if(color==='brown'){brown=(brown+0.02*w)/1.02;d[i]=brown*3.5}else if(color==='pink'){p0=.99886*p0+w*.0555179;p1=.99332*p1+w*.0750759;p2=.969*p2+w*.153852;d[i]=(p0+p1+p2+w*.18)*.13}else d[i]=w*.5}const source=ctx.createBufferSource();source.buffer=buffer;source.loop=true;source.start();return source}
  function gainFor(i){return Math.pow(state.mix[i]/100,1.65)*[.34,.3,.13,.12,.24,.25,.13,.17][i]}
  function connectSource(source,i,filterType,freq,pan=0){const filter=ctx.createBiquadFilter();filter.type=filterType;filter.frequency.value=freq;const g=ctx.createGain();g.gain.value=gainFor(i);const stereo=ctx.createStereoPanner();stereo.pan.value=pan;source.connect(filter).connect(g).connect(stereo).connect(master);nodes[i]={gain:g,source,filter,stereo};return g}
  function lfo(target,param,rate,depth,base){const o=ctx.createOscillator(),g=ctx.createGain();o.frequency.value=rate;g.gain.value=depth;target[param].value=base;o.connect(g).connect(target[param]);o.start();return {oscillator:o,depth:g}}
  function droplet(layer, hail=false){
    if(!ctx||!state.playing||state.mix[layer]===0)return;
    const now=ctx.currentTime, o=ctx.createOscillator(),g=ctx.createGain(),p=ctx.createStereoPanner(),f=ctx.createBiquadFilter();
    const base=hail?850+Math.random()*800:360+Math.random()*580;
    o.type='sine';o.frequency.setValueAtTime(base,now);o.frequency.exponentialRampToValueAtTime(base*(hail?.55:.35),now+(hail?.14:.24));
    f.type='lowpass';f.frequency.value=hail?2700:1500;p.pan.value=Math.random()*1.5-.75;
    g.gain.setValueAtTime(.0001,now);g.gain.exponentialRampToValueAtTime(Math.max(.0002,gainFor(layer)*(hail?.17:.12)),now+.006);
    g.gain.exponentialRampToValueAtTime(.0001,now+(hail?.28:.39));
    o.connect(f).connect(g).connect(p).connect(master);o.start(now);o.stop(now+.42);
  }
  function buildAudio(){ctx=new (window.AudioContext||window.webkitAudioContext)();master=ctx.createGain();master.gain.value=0;
    const room=ctx.createBiquadFilter();room.type='lowpass';room.frequency.value=6900;room.Q.value=.7;
    const soft=ctx.createWaveShaper();const curve=new Float32Array(4096);for(let i=0;i<curve.length;i++){const x=i/2048-1;curve[i]=Math.tanh(x*1.25)/Math.tanh(1.25)}soft.curve=curve;soft.oversample='2x';
    master.connect(room).connect(soft).connect(ctx.destination);
    connectSource(makeNoise('pink'),0,'lowpass',2200,-.18);
    connectSource(makeNoise('brown'),1,'lowpass',130,-.25);
    const hum=ctx.createOscillator();hum.type='sine';hum.frequency.value=62;hum.start();connectSource(hum,2,'lowpass',110,0);
    connectSource(makeNoise('pink'),3,'bandpass',900,.15);
    connectSource(makeNoise('brown'),4,'bandpass',500,.35);
    connectSource(makeNoise('pink'),5,'lowpass',480,-.32);
    const rhythm=ctx.createOscillator();rhythm.type='sine';rhythm.frequency.value=95;rhythm.start();const rg=connectSource(rhythm,6,'lowpass',125,.22);nodes[6].pulse=lfo(rg,'gain',1.45,0,0);
    connectSource(makeNoise('pink'),7,'bandpass',620,.3);
    // Independent slow motion prevents the looped noise buffers from feeling static.
    lfo(nodes[4].filter,'frequency',.047,130,460);lfo(nodes[4].filter,'frequency',.071,85,460);
    lfo(nodes[1].filter,'frequency',.023,35,135);lfo(nodes[5].filter,'frequency',.063,95,480);
    lfo(nodes[4].gain,'gain',.031,.02,gainFor(4));lfo(nodes[1].gain,'gain',.019,.01,gainFor(1));
    // Quiet harmonic tape body, following the warmth level without becoming a melody.
    [110,220].forEach((hz,j)=>{const o=ctx.createOscillator(),g=ctx.createGain();o.type='sine';o.frequency.value=hz;g.gain.value=j?.004:.008;o.connect(g).connect(master);o.start()});
    dropletInterval=setInterval(()=>{droplet(0,state.preset===1);if(Math.random()<.38)droplet(0,state.preset===1)},310);
    chimeInterval=setInterval(()=>{if(!state.playing||state.mix[7]===0)return;const now=ctx.currentTime;const o=ctx.createOscillator(),g=ctx.createGain(),p=ctx.createStereoPanner();o.type='sine';o.frequency.setValueAtTime([440,523,659,392][Math.floor(Math.random()*4)],now);g.gain.setValueAtTime(.0001,now);g.gain.exponentialRampToValueAtTime(Math.max(.0002,gainFor(7)*.18),now+.04);g.gain.exponentialRampToValueAtTime(.0001,now+2.6);p.pan.value=(Math.random()-.5)*.8;o.connect(g).connect(p).connect(master);o.start(now);o.stop(now+2.7)},5100);
    updateGains();
  }
  function updateGains(seconds=.25){if(!ctx)return;nodes.forEach((n,i)=>{if(!n)return;const level=gainFor(i);n.gain.gain.setTargetAtTime(i===6?level/2:level,ctx.currentTime,seconds/3);if(n.pulse)n.pulse.depth.gain.setTargetAtTime(level/2,ctx.currentTime,seconds/3)})}
  async function togglePlay(){try{if(!ctx)buildAudio();clearTimeout(stopTimeout);if(state.playing){state.playing=false;master.gain.cancelScheduledValues(ctx.currentTime);master.gain.setValueAtTime(master.gain.value,ctx.currentTime);master.gain.linearRampToValueAtTime(0,ctx.currentTime+1.5);stopTimeout=setTimeout(()=>{if(!state.playing)ctx.suspend()},1550);clearInterval(timerInterval);state.endsAt=0;$('timer-status').textContent=state.timer?`${state.timer}-minute timer restarts when you play.`:'Your room plays until you stop it.';$('audio-status').textContent='Fading out. Your room is ready when you are.'}else{await ctx.resume();master.gain.cancelScheduledValues(ctx.currentTime);master.gain.setValueAtTime(master.gain.value,ctx.currentTime);master.gain.linearRampToValueAtTime(state.muted?0:.78,ctx.currentTime+1.5);state.playing=true;$('audio-status').textContent=`Playing ${state.name||'your room'}.`;if(state.timer)startTimer()}render()}catch(e){$('audio-status').textContent='Audio could not start here. Try a current browser with Web Audio support.'}}
  $('play').addEventListener('click',togglePlay);
  $('mute').addEventListener('click',()=>{state.muted=!state.muted;if(master&&ctx)master.gain.setTargetAtTime(state.muted?0:.78,ctx.currentTime,.5);render();$('audio-status').textContent=state.muted?'All sound muted.':'Sound unmuted.'});
  function startTimer(){clearInterval(timerInterval);if(!state.timer){state.endsAt=0;$('timer-status').textContent='Your room plays until you stop it.';return}state.endsAt=Date.now()+state.timer*60000;timerInterval=setInterval(tickTimer,1000);tickTimer()}
  function tickTimer(){if(!state.endsAt)return;const left=state.endsAt-Date.now();if(left<=0){clearInterval(timerInterval);state.endsAt=0;if(ctx&&state.playing){state.playing=false;master.gain.setTargetAtTime(0,ctx.currentTime,.5);setTimeout(()=>{if(!state.playing)ctx.suspend()},1600);render()}$('timer-status').textContent='Timer finished. Your room is quiet.';return}if(left<30000&&master&&ctx&&!state.muted)master.gain.setTargetAtTime(.78*Math.max(0,left/30000),ctx.currentTime,.5);$('timer-status').textContent=`${Math.ceil(left/60000)} minute${left>60000?'s':''} remaining · gentle fade during the last 30 seconds`}
  $('timer').addEventListener('change',e=>{state.timer=Number(e.target.value);if(master&&ctx&&!state.muted)master.gain.setTargetAtTime(.78,ctx.currentTime,.2);if(state.playing)startTimer();else $('timer-status').textContent=state.timer?`${state.timer}-minute timer starts when you play.`:'Your room plays until you stop it.'});
  function encodeRoom(){const data=JSON.stringify({v:1,n:state.name,m:state.mix});const bytes=new TextEncoder().encode(data);let str='';bytes.forEach(b=>str+=String.fromCharCode(b));return btoa(str).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')}
  function decodeRoom(raw){
    if(!/^[A-Za-z0-9_-]{1,2048}$/.test(raw))throw Error('invalid code');
    const str=atob(raw.replace(/-/g,'+').replace(/_/g,'/'));
    const bytes=Uint8Array.from(str,c=>c.charCodeAt(0));
    const data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
    if(data.v!==1||typeof data.n!=='string'||data.n.length>48||!Array.isArray(data.m)||data.m.length!==8||!data.m.every(x=>Number.isInteger(x)&&x>=0&&x<=100))throw Error('invalid room');
    return data;
  }
  function applyRoom(data){state.name=data.n;state.mix=[...data.m];state.sub='A room someone shared';state.preset=-1;render();updateGains();$('audio-status').textContent='Shared room restored. Press play to listen.'}
  function restoreRoom(){if(!location.hash.startsWith('#room='))return;try{applyRoom(decodeRoom(location.hash.slice(6)))}catch(e){$('audio-status').textContent='That room bookmark could not be opened. You can still choose a room below.'}}
  $('share').addEventListener('click',async()=>{
    const payload=encodeRoom();location.hash=`room=${payload}`;
    const local=location.protocol==='file:';const url=new URL(location.href);url.protocol='https:';url.search='';url.hash=`room=${payload}`;const value=local?`SR1:${payload}`:url.toString();
    if(local)$('room-code').value=value;
    try{await navigator.clipboard.writeText(value);$('share').textContent=local?'Code copied ✓':'Link copied ✓';$('code-status').textContent=local?'Room Code copied. Paste it into another copy of this app.':'Room link copied. Anyone with it can see the room name.'}
    catch(e){$('room-code').value=value;$('room-code').focus();$('room-code').select();$('share').textContent=local?'Code shown below ✓':'Link shown below ✓';$('code-status').textContent='Copy the selected value to share this room.'}
    setTimeout(()=>$('share').textContent='Copy room link ↗',3000);
  });
  $('open-code').addEventListener('click',()=>{
    try{const code=$('room-code').value.trim();if(!/^SR1[:-]/.test(code))throw Error('invalid prefix');const payload=code.slice(4);const data=decodeRoom(payload);location.hash=`room=${payload}`;applyRoom(data);$('code-status').textContent='Room opened. Its name and all eight mix levels are ready.'}
    catch(e){$('code-status').textContent='That room code could not be opened. Check that you copied the whole SR1: code.'}
  });
  window.addEventListener('hashchange',restoreRoom);
  $('back-top').addEventListener('click',e=>{e.preventDefault();window.scrollTo({top:0,behavior:'smooth'})});
  render();restoreRoom();
})();
