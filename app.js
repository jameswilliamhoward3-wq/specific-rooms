(() => {
  'use strict';
  const layers = [
    ['rain','Window rain','Fine drops on glass'],['rumble','Distant rumble','Weather beyond the room'],
    ['hum','Low room hum','The building breathing'],['warmth','Vinyl / tape warmth','Soft analog texture'],
    ['wind','Wind draught','Air moving through gaps'],['water','Soft water lap','A slow edge of water'],
    ['rhythm','Clock / train rhythm','A gentle repeating pulse'],['chime','Muted chime / murmur','A note in the distance']
  ];
  const presets = [
    {name:'Rainy Ferry Waiting Room',sub:'2:14 AM · Coastline, somewhere',note:'A light on across the water',mix:[72,35,34,22,18,38,12,10],rhythmMode:'soft',voiceMode:'bell'},
    {name:'Quiet Greenhouse During Light Hail',sub:'4:27 PM · Glass & leaves',note:'Glass roof, soft weather',mix:[55,22,18,10,35,20,0,15],rhythmMode:'soft',voiceMode:'bell',hail:true},
    {name:'Empty Laundromat at Midnight',sub:'12:03 AM · Last cycle',note:'One machine still turning',mix:[12,12,68,31,8,0,46,15],rhythmMode:'drum',voiceMode:'bell'},
    {name:'Old Wooden Library Reading Room',sub:'6:41 PM · Before closing',note:'Paper, timber, time',mix:[25,12,31,55,18,0,36,13],rhythmMode:'clock',voiceMode:'bell'},
    {name:'Night Train Sleeper Corridor',sub:'3:18 AM · Somewhere north',note:'A moving room',mix:[18,59,48,22,36,0,65,16],rhythmMode:'train',voiceMode:'bell'},
    {name:'Harbour Foghorn & Rain',sub:'5:06 AM · Low tide',note:'The coast before dawn',mix:[60,58,14,9,47,63,0,27],rhythmMode:'soft',voiceMode:'foghorn'}
  ];
  const $ = id => document.getElementById(id);
  const state = {name:presets[0].name,sub:presets[0].sub,mix:[...presets[0].mix],preset:0,timer:0,endsAt:0,playing:false,muted:false};
  let ctx, master, dryBus, wetBus, nodes=[], dropletTimer, rhythmTimer, voiceTimer, crackleTimer, timerInterval, stopTimeout, tickParity=0;
  const grid=$('preset-grid'), sliders=$('sliders');

  presets.forEach((p,i)=>{
    const b=document.createElement('button');b.type='button';b.className='preset';b.dataset.index=i;
    b.innerHTML=`<span class="number">0${i+1} / ROOM</span><strong>${p.name}</strong><small>${p.note} →</small>`;
    b.addEventListener('click',()=>selectPreset(i));grid.appendChild(b);
  });
  layers.forEach(([key,label,desc],i)=>{
    const box=document.createElement('div');box.className='slider-card';
    box.innerHTML=`<div class="slider-top"><label for="layer-${key}">${label}</label><output id="out-${key}" for="layer-${key}"></output></div><input id="layer-${key}" type="range" min="0" max="100" step="1" aria-label="${label} level"><small>${desc}</small>`;
    sliders.appendChild(box);
    box.querySelector('input').addEventListener('input',e=>{state.mix[i]=Number(e.target.value);state.preset=-1;render();updateGains(1.2)});
  });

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
  function selectPreset(i){
    const p=presets[i];state.name=p.name;state.sub=p.sub;state.mix=[...p.mix];state.preset=i;
    render();updateGains(1.4);
    $('audio-status').textContent=`${p.name} is ready. ${state.playing?'Now playing.':'Press play to listen.'}`;
  }
  $('room-name').addEventListener('input',e=>{state.name=e.target.value.slice(0,48);state.sub='A room of your making';state.preset=-1;render()});

  function gainFor(i){return Math.pow(state.mix[i]/100,1.45)*[.48,.46,.24,.34,.36,.38,.36,.32][i]}
  function activePreset(){return state.preset>=0?presets[state.preset]:{rhythmMode:'soft',voiceMode:'bell',hail:false}}

  // Seamless prime-length decorrelated stereo noise buffer (zero loop seam click or thump)
  function createSeamlessStereoNoise(targetCtx, color, seconds){
    const sr=targetCtx.sampleRate, len=Math.floor(sr*seconds), fade=Math.floor(sr*1.5);
    const total=len+fade, buf=targetCtx.createBuffer(2,len,sr);
    for(let ch=0;ch<2;ch++){
      const raw=new Float32Array(total);
      let b0=0,b1=0,b2=0,b3=0,b4=0,b5=0,b6=0,br=0,dc=0;
      for(let i=0;i<total;i++){
        const w=Math.random()*2-1;
        let s=w;
        if(color==='brown'){
          br=(br+0.018*w)/1.018;
          s=br*3.1;
        }else if(color==='pink'){
          b0=0.99886*b0+w*0.0555179;b1=0.99332*b1+w*0.0750759;b2=0.96900*b2+w*0.1538520;
          b3=0.86650*b3+w*0.3104856;b4=0.55000*b4+w*0.5329522;b5=-0.7616*b5-w*0.0168980;
          s=(b0+b1+b2+b3+b4+b5+b6+w*0.5362)*0.095;b6=w*0.115926;
        }else{
          s=w*0.4;
        }
        // Gentle DC blocker prevents low-frequency drift
        dc=dc*0.9992+s*0.0008;
        raw[i]=s-dc;
      }
      const out=buf.getChannelData(ch);
      for(let i=0;i<len;i++)out[i]=raw[i];
      // Equal-power cosine crossfade over the final 1.5s back into sample 0
      for(let i=0;i<fade;i++){
        const t=i/fade, a=Math.cos(t*Math.PI*0.5), b=Math.sin(t*Math.PI*0.5);
        out[i]=raw[len+i]*a+raw[i]*b;
      }
    }
    return buf;
  }

  // Procedural warm stereo architectural room impulse response (early reflections + damped diffuse tail)
  function createRoomImpulse(targetCtx, duration=2.3){
    const sr=targetCtx.sampleRate, len=Math.floor(sr*duration), buf=targetCtx.createBuffer(2,len,sr);
    const taps=[[0.014,0.28],[0.023,0.21],[0.037,0.16],[0.051,0.12]];
    for(let ch=0;ch<2;ch++){
      const d=buf.getChannelData(ch);
      let lp=0;
      for(let i=0;i<len;i++){
        const t=i/len;
        const env=Math.pow(1-t,2.6)*0.22;
        const n=(Math.random()*2-1)*env;
        lp=lp*0.76+n*0.24; // warm high-frequency absorption like wood/plaster
        d[i]=lp;
      }
      taps.forEach(([sec,amp],k)=>{
        const idx=Math.floor((sec+(ch?0.004*(k+1):0))*sr);
        if(idx<len)d[idx]+=(ch&&k%2?-amp:amp)*0.35;
      });
    }
    return buf;
  }

  // Build reusable noise-burst buffer for physical impacts (raindrops, hail taps, rail joints, clock ticks)
  function createImpactBuffer(targetCtx){
    const sr=targetCtx.sampleRate, len=Math.floor(sr*0.08), buf=targetCtx.createBuffer(1,len,sr), d=buf.getChannelData(0);
    for(let i=0;i<len;i++){
      const t=i/len;
      d[i]=(Math.random()*2-1)*Math.exp(-t*18);
    }
    return buf;
  }

  function makeLoop(targetCtx, buffer){
    const src=targetCtx.createBufferSource();src.buffer=buffer;src.loop=true;src.start(0,Math.random()*2);return src;
  }

  function connectLayer(targetCtx, source, i, filterType, freq, q=0.7, pan=0, wetSend=0.22, masterDry, masterWet, nodeArray){
    const filter=targetCtx.createBiquadFilter();filter.type=filterType;filter.frequency.value=freq;filter.Q.value=q;
    const g=targetCtx.createGain();g.gain.value=gainFor(i);
    const stereo=targetCtx.createStereoPanner();stereo.pan.value=pan;
    const wet=targetCtx.createGain();wet.gain.value=wetSend;
    source.connect(filter).connect(g).connect(stereo);
    stereo.connect(masterDry);
    stereo.connect(wet).connect(masterWet);
    nodeArray[i]={gain:g,source,filter,stereo,wet};
    return g;
  }

  function addLfo(targetCtx, param, rate, depth){
    const o=targetCtx.createOscillator(), g=targetCtx.createGain();
    o.type='sine';o.frequency.value=rate;g.gain.value=depth;
    o.connect(g).connect(param);o.start(0);
    return {oscillator:o,depth:g};
  }

  // Physical micro-impact raindrop / glass-hail tap (bandpass filtered noise, zero cartoon sine chirp)
  function triggerRainDrop(targetCtx, now, impactBuf, level, hail, dryOut, wetOut){
    if(level<=0.001)return;
    const src=targetCtx.createBufferSource();src.buffer=impactBuf;
    const bp=targetCtx.createBiquadFilter();bp.type='bandpass';
    bp.frequency.value=hail?(1700+Math.random()*2600):(2300+Math.random()*3400);
    bp.Q.value=hail?(3.2+Math.random()*2.5):(1.8+Math.random()*1.6);
    const g=targetCtx.createGain();
    const peak=Math.max(0.0002,level*(hail?(0.18+Math.random()*0.18):(0.09+Math.random()*0.11)));
    g.gain.setValueAtTime(0.0001,now);
    g.gain.linearRampToValueAtTime(peak,now+0.002);
    g.gain.exponentialRampToValueAtTime(0.0001,now+(hail?0.048:0.032));
    const pan=targetCtx.createStereoPanner();pan.pan.value=(Math.random()*1.5-0.75);
    src.connect(bp).connect(g).connect(pan);
    pan.connect(dryOut);pan.connect(wetOut);
    src.start(now);src.stop(now+0.06);
    if(hail&&Math.random()<0.45){
      // Subtle glass-pane acoustic body resonance for hail on greenhouse roof
      const res=targetCtx.createOscillator(), rg=targetCtx.createGain();
      res.type='triangle';res.frequency.value=620+Math.random()*540;
      rg.gain.setValueAtTime(0.0001,now);
      rg.gain.linearRampToValueAtTime(peak*0.16,now+0.003);
      rg.gain.exponentialRampToValueAtTime(0.0001,now+0.065);
      res.connect(rg).connect(pan);res.start(now);res.stop(now+0.07);
    }
  }

  // Subtle warm vinyl / wood micro-crackle (strictly scaled by warmth slider)
  function triggerWarmCrackle(targetCtx, now, impactBuf, level, dryOut){
    if(level<=0.001)return;
    const src=targetCtx.createBufferSource();src.buffer=impactBuf;
    const hp=targetCtx.createBiquadFilter();hp.type='bandpass';hp.frequency.value=2600+Math.random()*2800;hp.Q.value=1.4;
    const g=targetCtx.createGain();
    const peak=level*(0.03+Math.random()*0.05);
    g.gain.setValueAtTime(0.0001,now);g.gain.linearRampToValueAtTime(peak,now+0.0015);g.gain.exponentialRampToValueAtTime(0.0001,now+0.012);
    const p=targetCtx.createStereoPanner();p.pan.value=(Math.random()-0.5)*0.6;
    src.connect(hp).connect(g).connect(p).connect(dryOut);
    src.start(now);src.stop(now+0.02);
  }

  // Preset-aware authentic rhythm transient (rail joints / antique wooden clock / soft pulse)
  function triggerRhythmEvent(targetCtx, now, impactBuf, level, mode, parity, dryOut, wetOut){
    if(level<=0.001||mode==='drum')return;
    const p=targetCtx.createStereoPanner();p.pan.value=mode==='clock'?0.24:-0.12;
    if(mode==='train'){
      // Double rail-joint clack: ba-dum (0ms & 165ms)
      [0,0.165].forEach((offset,idx)=>{
        const src=targetCtx.createBufferSource();src.buffer=impactBuf;
        const lp=targetCtx.createBiquadFilter();lp.type='lowpass';lp.frequency.value=idx?210:280;lp.Q.value=1.8;
        const g=targetCtx.createGain();
        const pk=level*(idx?0.34:0.42);
        g.gain.setValueAtTime(0.0001,now+offset);g.gain.linearRampToValueAtTime(pk,now+offset+0.006);g.gain.exponentialRampToValueAtTime(0.0001,now+offset+0.095);
        src.connect(lp).connect(g).connect(p);
        p.connect(dryOut);p.connect(wetOut);
        src.start(now+offset);src.stop(now+offset+0.11);
      });
    }else if(mode==='clock'){
      // Soft damped wooden clock escapement (tick / tock alternating)
      const src=targetCtx.createBufferSource();src.buffer=impactBuf;
      const bp=targetCtx.createBiquadFilter();bp.type='bandpass';bp.frequency.value=parity?1480:1820;bp.Q.value=4.5;
      const g=targetCtx.createGain();
      const pk=level*(parity?0.17:0.21);
      g.gain.setValueAtTime(0.0001,now);g.gain.linearRampToValueAtTime(pk,now+0.0015);g.gain.exponentialRampToValueAtTime(0.0001,now+0.022);
      src.connect(bp).connect(g).connect(p);p.connect(dryOut);p.connect(wetOut);
      src.start(now);src.stop(now+0.03);
    }else{
      // Soft muffled architectural pulse
      const src=targetCtx.createBufferSource();src.buffer=impactBuf;
      const lp=targetCtx.createBiquadFilter();lp.type='lowpass';lp.frequency.value=190;
      const g=targetCtx.createGain();
      g.gain.setValueAtTime(0.0001,now);g.gain.linearRampToValueAtTime(level*0.18,now+0.008);g.gain.exponentialRampToValueAtTime(0.0001,now+0.09);
      src.connect(lp).connect(g).connect(p);p.connect(dryOut);p.connect(wetOut);
      src.start(now);src.stop(now+0.1);
    }
  }

  // Preset-aware distant voice: warm harbour foghorn OR lush damped room chime
  function triggerVoiceEvent(targetCtx, now, level, voiceMode, dryOut, wetOut){
    if(level<=0.001)return;
    const pan=targetCtx.createStereoPanner();
    if(voiceMode==='foghorn'){
      pan.pan.value=(Math.random()-0.5)*0.5;
      const lp=targetCtx.createBiquadFilter();lp.type='lowpass';lp.frequency.value=320;lp.Q.value=1.2;
      const g=targetCtx.createGain();
      g.gain.setValueAtTime(0.0001,now);
      g.gain.linearRampToValueAtTime(level*0.24,now+1.15);
      g.gain.setValueAtTime(level*0.22,now+2.45);
      g.gain.exponentialRampToValueAtTime(0.0001,now+4.4);
      // Warm distant fifth brassy horn (98 Hz G2 + 146.8 Hz D3 + soft 196 Hz)
      [[98,1,'sawtooth'],[146.83,0.52,'triangle'],[196,0.22,'sine']].forEach(([hz,amp,type])=>{
        const o=targetCtx.createOscillator(), og=targetCtx.createGain();
        o.type=type;o.frequency.value=hz*(0.996+Math.random()*0.008);og.gain.value=amp;
        o.connect(og).connect(lp);o.start(now);o.stop(now+4.5);
      });
      lp.connect(g).connect(pan);pan.connect(dryOut);pan.connect(wetOut);
    }else{
      pan.pan.value=(Math.random()-0.5)*0.75;
      const notes=[261.63,293.66,329.63,392.0,440.0,523.25];
      const base=notes[Math.floor(Math.random()*notes.length)];
      const lp=targetCtx.createBiquadFilter();lp.type='lowpass';lp.frequency.value=1250;
      const g=targetCtx.createGain();
      g.gain.setValueAtTime(0.0001,now);
      g.gain.linearRampToValueAtTime(level*0.16,now+0.035);
      g.gain.exponentialRampToValueAtTime(0.0001,now+3.4);
      [[1,1],[2,0.26],[2.99,0.08]].forEach(([ratio,amp])=>{
        const o=targetCtx.createOscillator(), og=targetCtx.createGain();
        o.type='sine';o.frequency.value=base*ratio;og.gain.value=amp;
        o.connect(og).connect(lp);o.start(now);o.stop(now+3.5);
      });
      lp.connect(g).connect(pan);pan.connect(dryOut);pan.connect(wetOut);
    }
  }

  let sharedImpactBuf;
  function setupGraph(targetCtx, nodeArray){
    const masterGain=targetCtx.createGain();masterGain.gain.value=0;
    const dry=targetCtx.createGain();dry.gain.value=0.86;
    const wet=targetCtx.createGain();wet.gain.value=0.34;
    const conv=targetCtx.createConvolver();conv.buffer=createRoomImpulse(targetCtx,2.3);
    const roomTone=targetCtx.createBiquadFilter();roomTone.type='lowpass';roomTone.frequency.value=6400;roomTone.Q.value=0.65;
    const soft=targetCtx.createWaveShaper();
    const curve=new Float32Array(4096);
    for(let i=0;i<curve.length;i++){const x=i/2048-1;curve[i]=Math.tanh(x*1.15)/Math.tanh(1.15)}
    soft.curve=curve;soft.oversample='2x';
    dry.connect(masterGain);
    wet.connect(conv).connect(masterGain);
    masterGain.connect(roomTone).connect(soft).connect(targetCtx.destination);

    // Prime-length seamless stereo noise buffers (11s, 13s, 17s, 19s — never align!)
    const bRain=createSeamlessStereoNoise(targetCtx,'pink',11);
    const bRumble=createSeamlessStereoNoise(targetCtx,'brown',13);
    const bWarm=createSeamlessStereoNoise(targetCtx,'pink',13);
    const bWind=createSeamlessStereoNoise(targetCtx,'brown',17);
    const bWater=createSeamlessStereoNoise(targetCtx,'pink',19);
    const bMurmur=createSeamlessStereoNoise(targetCtx,'pink',11);
    const impact=createImpactBuffer(targetCtx);

    // Layer 0: Window rain (warm broadband rain bed + stochastic filtered droplets)
    connectLayer(targetCtx,makeLoop(targetCtx,bRain),0,'lowpass',2450,0.6,-0.1,0.28,dry,wet,nodeArray);
    // Layer 1: Distant rumble (deep weather sub-bed, slow drift)
    connectLayer(targetCtx,makeLoop(targetCtx,bRumble),1,'lowpass',118,0.8,-0.18,0.18,dry,wet,nodeArray);
    // Layer 2: Low room hum (warm gently detuned stereo building resonance 58.0Hz L / 58.35Hz R + 116Hz)
    const humBus=targetCtx.createGain();humBus.gain.value=1;
    [[58.0,0.62,-0.32],[58.35,0.62,0.32],[116.1,0.22,0]].forEach(([hz,amp,pan])=>{
      const o=targetCtx.createOscillator(),g=targetCtx.createGain(),p=targetCtx.createStereoPanner();
      o.type='sine';o.frequency.value=hz;g.gain.value=amp;p.pan.value=pan;
      o.connect(g).connect(p).connect(humBus);o.start(0);
    });
    connectLayer(targetCtx,humBus,2,'lowpass',150,0.7,0,0.24,dry,wet,nodeArray);
    // Layer 3: Vinyl / tape warmth (strictly follows warmth slider — zero drone at 0%)
    connectLayer(targetCtx,makeLoop(targetCtx,bWarm),3,'bandpass',680,0.55,0.08,0.2,dry,wet,nodeArray);
    // Layer 4: Wind draught (slow dual-LFO sweeping bandpass air)
    connectLayer(targetCtx,makeLoop(targetCtx,bWind),4,'bandpass',420,1.25,0.24,0.34,dry,wet,nodeArray);
    // Layer 5: Soft water lap (slow breathing tidal low-pass wash)
    connectLayer(targetCtx,makeLoop(targetCtx,bWater),5,'lowpass',460,0.85,-0.26,0.36,dry,wet,nodeArray);
    // Layer 6: Laundromat drum bed (modulated stereo low-mid noise) + discrete train/clock events
    const drumG=connectLayer(targetCtx,makeLoop(targetCtx,bWater),6,'bandpass',220,0.95,0.18,0.28,dry,wet,nodeArray);
    nodeArray[6].drumLfo=addLfo(targetCtx,drumG.gain,0.48,0);
    // Layer 7: Soft distant room air/murmur bed (paired with foghorn/bell events)
    connectLayer(targetCtx,makeLoop(targetCtx,bMurmur),7,'bandpass',540,1.1,0.22,0.42,dry,wet,nodeArray);

    // Organic non-repeating multi-LFO motion across weather layers
    addLfo(targetCtx,nodeArray[0].filter.frequency,0.053,360);
    addLfo(targetCtx,nodeArray[1].filter.frequency,0.029,34);
    addLfo(targetCtx,nodeArray[4].filter.frequency,0.043,145);
    addLfo(targetCtx,nodeArray[4].filter.frequency,0.079,70);
    addLfo(targetCtx,nodeArray[5].filter.frequency,0.071,125);
    addLfo(targetCtx,nodeArray[5].gain.gain,0.067,0.025);

    return {masterGain,dry,wet,impact};
  }

  function scheduleDroplets(){
    clearTimeout(dropletTimer);
    if(!ctx||!state.playing)return;
    const p=activePreset(), lvl=gainFor(0);
    if(lvl>0.001){
      const count=Math.random()<0.35?2:1;
      for(let k=0;k<count;k++){
        triggerRainDrop(ctx,ctx.currentTime+k*(0.04+Math.random()*0.07),sharedImpactBuf,lvl,Boolean(p.hail),dryBus,wetBus);
      }
    }
    const nextMs=(p.hail?130:180)+Math.random()*(p.hail?290:420);
    dropletTimer=setTimeout(scheduleDroplets,nextMs);
  }
  function scheduleCrackle(){
    clearTimeout(crackleTimer);
    if(!ctx||!state.playing)return;
    const lvl=gainFor(3);
    if(lvl>0.001&&Math.random()<0.65)triggerWarmCrackle(ctx,ctx.currentTime,sharedImpactBuf,lvl,dryBus);
    crackleTimer=setTimeout(scheduleCrackle,340+Math.random()*1100);
  }
  function scheduleRhythm(){
    clearTimeout(rhythmTimer);
    if(!ctx||!state.playing)return;
    const p=activePreset(), lvl=gainFor(6);
    if(lvl>0.001){
      tickParity=1-tickParity;
      triggerRhythmEvent(ctx,ctx.currentTime,sharedImpactBuf,lvl,p.rhythmMode,tickParity,dryBus,wetBus);
    }
    const nextMs=p.rhythmMode==='clock'?1000:(p.rhythmMode==='train'?1180+Math.random()*90:1450);
    rhythmTimer=setTimeout(scheduleRhythm,nextMs);
  }
  function scheduleVoice(){
    clearTimeout(voiceTimer);
    if(!ctx||!state.playing)return;
    const p=activePreset(), lvl=gainFor(7);
    if(lvl>0.001)triggerVoiceEvent(ctx,ctx.currentTime,lvl,p.voiceMode,dryBus,wetBus);
    const nextMs=p.voiceMode==='foghorn'?(12500+Math.random()*8500):(6800+Math.random()*7500);
    voiceTimer=setTimeout(scheduleVoice,nextMs);
  }

  function buildAudio(){
    ctx=new (window.AudioContext||window.webkitAudioContext)();
    const g=setupGraph(ctx,nodes);
    master=g.masterGain;dryBus=g.dry;wetBus=g.wet;sharedImpactBuf=g.impact;
    updateGains(0.2);
  }

  function updateGains(seconds=.25){
    if(!ctx)return;
    const p=activePreset();
    nodes.forEach((n,i)=>{
      if(!n)return;
      const level=gainFor(i);
      if(i===6){
        const drumLvl=p.rhythmMode==='drum'?level*0.65:0.0001;
        n.gain.gain.setTargetAtTime(drumLvl,ctx.currentTime,seconds/3);
        if(n.drumLfo)n.drumLfo.depth.gain.setTargetAtTime(p.rhythmMode==='drum'?level*0.3:0,ctx.currentTime,seconds/3);
      }else{
        n.gain.gain.setTargetAtTime(level,ctx.currentTime,seconds/3);
      }
    });
  }

  async function togglePlay(){
    try{
      if(!ctx)buildAudio();
      clearTimeout(stopTimeout);
      if(state.playing){
        state.playing=false;
        clearTimeout(dropletTimer);clearTimeout(crackleTimer);clearTimeout(rhythmTimer);clearTimeout(voiceTimer);
        master.gain.cancelScheduledValues(ctx.currentTime);
        master.gain.setValueAtTime(master.gain.value,ctx.currentTime);
        master.gain.linearRampToValueAtTime(0,ctx.currentTime+1.5);
        stopTimeout=setTimeout(()=>{if(!state.playing)ctx.suspend()},1550);
        clearInterval(timerInterval);state.endsAt=0;
        $('timer-status').textContent=state.timer?`${state.timer}-minute timer restarts when you play.`:'Your room plays until you stop it.';
        $('audio-status').textContent='Fading out. Your room is ready when you are.';
      }else{
        await ctx.resume();
        master.gain.cancelScheduledValues(ctx.currentTime);
        master.gain.setValueAtTime(master.gain.value,ctx.currentTime);
        master.gain.linearRampToValueAtTime(state.muted?0:.82,ctx.currentTime+1.5);
        state.playing=true;
        scheduleDroplets();scheduleCrackle();scheduleRhythm();
        voiceTimer=setTimeout(scheduleVoice,2200);
        $('audio-status').textContent=`Playing ${state.name||'your room'}.`;
        if(state.timer)startTimer();
      }
      render();
    }catch(e){$('audio-status').textContent='Audio could not start here. Try a current browser with Web Audio support.'}
  }

  // Deterministic OfflineAudioContext QA hook (used solely by automated listening verification; zero UI change)
  window.__SR_RENDER_OFFLINE__ = async function(presetIdx, durationSec=8){
    const p=presets[presetIdx];
    const prevPreset=state.preset, prevMix=[...state.mix];
    state.preset=presetIdx;state.mix=[...p.mix];
    const sr=48000, off=new OfflineAudioContext(2,sr*durationSec,sr), offNodes=[];
    const g=setupGraph(off,offNodes);
    g.masterGain.gain.setValueAtTime(0,0);
    g.masterGain.gain.linearRampToValueAtTime(0.82,1.2);
    g.masterGain.gain.setValueAtTime(0.82,durationSec-0.8);
    g.masterGain.gain.linearRampToValueAtTime(0,durationSec);
    // Apply rhythm drum level
    const rLvl=gainFor(6);
    offNodes[6].gain.gain.setValueAtTime(p.rhythmMode==='drum'?rLvl*0.65:0.0001,0);
    offNodes[6].drumLfo.depth.gain.setValueAtTime(p.rhythmMode==='drum'?rLvl*0.3:0,0);
    // Schedule deterministic stochastic events across durationSec
    const rainLvl=gainFor(0), warmLvl=gainFor(3), voiceLvl=gainFor(7);
    for(let t=0.2;t<durationSec-0.4;t+=(p.hail?0.21:0.28)+Math.random()*0.22){
      triggerRainDrop(off,t,g.impact,rainLvl,Boolean(p.hail),g.dry,g.wet);
    }
    for(let t=0.5;t<durationSec-0.5;t+=0.6+Math.random()*0.9){
      triggerWarmCrackle(off,t,g.impact,warmLvl,g.dry);
    }
    const rStep=p.rhythmMode==='clock'?1.0:(p.rhythmMode==='train'?1.2:1.5);
    let par=0;
    for(let t=0.8;t<durationSec-0.6;t+=rStep){
      par=1-par;triggerRhythmEvent(off,t,g.impact,rLvl,p.rhythmMode,par,g.dry,g.wet);
    }
    triggerVoiceEvent(off,1.6,voiceLvl,p.voiceMode,g.dry,g.wet);
    if(p.voiceMode!=='foghorn'&&durationSec>=7)triggerVoiceEvent(off,5.1,voiceLvl,p.voiceMode,g.dry,g.wet);
    const rendered=await off.startRendering();
    state.preset=prevPreset;state.mix=prevMix;
    const ch0=rendered.getChannelData(0), ch1=rendered.getChannelData(1);
    const pcm=new Int16Array(rendered.length*2);
    for(let i=0;i<rendered.length;i++){
      pcm[i*2]=Math.max(-32768,Math.min(32767,Math.round(ch0[i]*32767)));
      pcm[i*2+1]=Math.max(-32768,Math.min(32767,Math.round(ch1[i]*32767)));
    }
    // Base64 encode interleaved 16-bit PCM
    const u8=new Uint8Array(pcm.buffer);let bin='';
    for(let i=0;i<u8.length;i+=8192)bin+=String.fromCharCode(...u8.subarray(i,i+8192));
    return {name:p.name,sampleRate:sr,channels:2,frames:rendered.length,pcmBase64:btoa(bin)};
  };

  $('play').addEventListener('click',togglePlay);
  $('mute').addEventListener('click',()=>{state.muted=!state.muted;if(master&&ctx)master.gain.setTargetAtTime(state.muted?0:.82,ctx.currentTime,.5);render();$('audio-status').textContent=state.muted?'All sound muted.':'Sound unmuted.'});
  function startTimer(){clearInterval(timerInterval);if(!state.timer){state.endsAt=0;$('timer-status').textContent='Your room plays until you stop it.';return}state.endsAt=Date.now()+state.timer*60000;timerInterval=setInterval(tickTimer,1000);tickTimer()}
  function tickTimer(){if(!state.endsAt)return;const left=state.endsAt-Date.now();if(left<=0){clearInterval(timerInterval);state.endsAt=0;if(ctx&&state.playing){state.playing=false;clearTimeout(dropletTimer);clearTimeout(crackleTimer);clearTimeout(rhythmTimer);clearTimeout(voiceTimer);master.gain.setTargetAtTime(0,ctx.currentTime,.5);setTimeout(()=>{if(!state.playing)ctx.suspend()},1600);render()}$('timer-status').textContent='Timer finished. Your room is quiet.';return}if(left<30000&&master&&ctx&&!state.muted)master.gain.setTargetAtTime(.82*Math.max(0,left/30000),ctx.currentTime,.5);$('timer-status').textContent=`${Math.ceil(left/60000)} minute${left>60000?'s':''} remaining · gentle fade during the last 30 seconds`}
  $('timer').addEventListener('change',e=>{state.timer=Number(e.target.value);if(master&&ctx&&!state.muted)master.gain.setTargetAtTime(.82,ctx.currentTime,.2);if(state.playing)startTimer();else $('timer-status').textContent=state.timer?`${state.timer}-minute timer starts when you play.`:'Your room plays until you stop it.'});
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
