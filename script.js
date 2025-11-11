/* Lucen17 — Inflo Router Edition (Stable)
   Divisions are routers (no manual inputs)
   Gates host the 4 stock fields (Focus Hours, Wins, Blockers, Mood/Tone)
   Router supports Local / Global / Both / None
   Legacy-safe JS (var/functions) for older browsers
*/
(function(){
  // Core Keys & Helpers
  var CORE_PREFIX = 'lucen.core.';
  var memoryKey = CORE_PREFIX + 'memory';
  var apiKey    = CORE_PREFIX + 'api';
  var routeKey  = 'lucen.route';
  var gatesKey  = 'lucen.gates';
  var $  = function(s){ return document.querySelector(s); };
  var $$ = function(s){ return [].slice.call(document.querySelectorAll(s)); };
  function apiBase(){ return localStorage.getItem(apiKey) || ''; }
  function setApiBase(v){ localStorage.setItem(apiKey, v||''); }

  // Tabs
  var tabs = document.querySelectorAll('[data-tab]');
  var panels = document.querySelectorAll('.panel');
  for (var i=0;i<tabs.length;i++){
    tabs[i].addEventListener('click', function(){
      for (var j=0;j<tabs.length;j++) tabs[j].classList.remove('active');
      this.classList.add('active');
      var id = this.getAttribute('data-tab');
      for (var k=0;k<panels.length;k++) panels[k].classList.toggle('active', panels[k].id === id);
    });
  }

  // Packet + Config
  function mkPacket(partial){
    var base = { type:'reflection', text:'', tone:'Reflective', media:null,
      gate:null, division:null, subject:null, store:'Local', show:'None',
      origin:{deviceId:'lucen17-inflo'}, ts:Date.now() };
    for (var k in (partial||{})) base[k]=partial[k];
    return base;
  }
  function readCfg(division){
    var k = 'lucen.route.'+division;
    var saved = JSON.parse(localStorage.getItem(k) || '{}');
    return {
      outMode:   saved.outMode   || 'None',
      outTarget: saved.outTarget || 'None',
      inMode:    saved.inMode    || 'None',
      inSource:  saved.inSource  || 'None'
    };
  }
  function writeCfg(division, cfg){
    localStorage.setItem('lucen.route.'+division, JSON.stringify(cfg||{}));
  }

  // Storage
  function storeLocal(packet){
    var arr = JSON.parse(localStorage.getItem(memoryKey) || '[]');
    arr.push({ text:packet.text, tone:packet.tone, ts:packet.ts, gate:packet.gate, division:packet.division, subject:packet.subject, type:packet.type });
    if (arr.length > 5000) arr.splice(0, arr.length-5000);
    localStorage.setItem(memoryKey, JSON.stringify(arr));
  }
  function storeGlobal(packet){
    var base = apiBase(); if (!base) return Promise.resolve();
    return fetch(base.replace(/\/$/,'')+'/memory', { method:'POST', headers:{'Content-Type':'application/json'},
      body: JSON.stringify({ text:packet.text, tone:packet.tone, ts:packet.ts, deviceId:(packet.origin&&packet.origin.deviceId)||'web', division:packet.division, location:null })
    }).catch(function(){});
  }

  // Notify gate (in-page)
  function notifyGate(packet, gateKey){
    var card = document.querySelector('[data-gate="'+gateKey+'"]');
    if (!card) return;
    var list = card.querySelector('.list');
    if (!list) return;
    var div = document.createElement('div');
    div.className = 'itm';
    div.textContent = '['+ new Date(packet.ts).toLocaleTimeString() +'] '+ (packet.text||'(empty)');
    list.prepend(div);
  }

  // Flow / pulses
  var coreDot = $('#coreDot'), bubble=$('#signalBubble'), flowIdxEl=$('#flowIdx'), flowMeter=[];
  function pulseDot(el, cls){
    if (!el) return; el.classList.remove('out','in');
    if (cls==='out') el.classList.add('out');
    if (cls==='in')  el.classList.add('in');
    setTimeout(function(){ el.classList.remove('out','in'); }, 600);
  }
  function updateFlowIndex(){
    var cutoff = Date.now()-60000;
    flowMeter = flowMeter.filter(function(t){ return t>cutoff; });
    var pct = Math.max(0,Math.min(100,Math.round((flowMeter.length/30)*100)));
    flowIdxEl.textContent = (pct<10?'0':'')+pct+'%';
  }
  function tickFlow(){ flowMeter.push(Date.now()); updateFlowIndex(); }

  // Router
  function dispatchPacket(packet){
    if (packet.store==='Local' || packet.store==='Both') storeLocal(packet);
    if (packet.store==='Global' || packet.store==='Both') storeGlobal(packet);
    if (packet.show && packet.show!=='None') notifyGate(packet, packet.show);
    pulseDot(coreDot,'out'); tickFlow();
  }
  function acceptInbound(packet, division){
    var cfg = readCfg(division);
    if (cfg.inMode==='None') return;
    var allowScope = (cfg.inMode==='Both')
      || (cfg.inMode==='Local'  && packet.origin && packet.origin.deviceId==='lucen17-inflo')
      || (cfg.inMode==='Global' && (!packet.origin || packet.origin.deviceId!=='lucen17-inflo'));
    var allowSource = (cfg.inSource==='None')?false : (cfg.inSource==='Any')?true : (packet.gate===cfg.inSource);
    if (!allowScope || !allowSource) return;
    if (cfg.inMode==='Local' || cfg.inMode==='Both') storeLocal(packet);
    if (cfg.inMode==='Global' || cfg.inMode==='Both') storeGlobal(packet);
    pulseDot(coreDot,'in'); tickFlow();
  }

  // UI refs
  var ta=$('#lensInput'), logBtn=$('#logBtn'), divisionSelect=$('#divisionSelect');
  var apiInput=$('#apiBase'), saveApiBtn=$('#saveApi');
  var memoryMode=$('#memoryMode'), memoryList=$('#memoryList');
  var divisionsWrap=$('#divisionsWrap'), addGateBtn=$('#addGateBtn'), newGateName=$('#newGateName'), gateList=$('#gateList');

  // Lens
  function classifyTone(text){
    text=(text||'').toLowerCase();
    if (/\b(win|love|great|joy|flow|calm)\b/.test(text)) return 'Creative';
    if (/\b(block|stuck|tired|angry|sad)\b/.test(text))  return 'Reflective';
    return 'Directive';
  }
  function logReflection(){
    var text=(ta&&ta.value||'').trim(); if (!text){ alert('Enter something first.'); return; }
    var division=(divisionSelect&&divisionSelect.value)||'core';
    var tone=classifyTone(text);
    var cfg=readCfg(division);
    var pkt=mkPacket({ text:text, tone:tone, division:division,
      store: cfg.outMode||'None', show: cfg.outTarget||'None', gate: (cfg.outTarget&&cfg.outTarget!=='None')?cfg.outTarget:null,
      origin:{deviceId:'lucen17-inflo'} });
    dispatchPacket(pkt);
    var arr=JSON.parse(localStorage.getItem(memoryKey)||'[]');
    arr.push({text:text,tone:tone,ts:Date.now(),division:division});
    if (arr.length>5000) arr.splice(0,arr.length-5000);
    localStorage.setItem(memoryKey, JSON.stringify(arr));
    renderLocal();
    if (ta){ ta.value=''; ta.placeholder='+ Logged'; setTimeout(function(){ ta.placeholder='Type a reflection, note, or message…'; }, 1000); }
  }

  // Memory
  function renderLocal(){
    var mode=(localStorage.getItem('lucen.memory.mode')||'local');
    if (memoryMode) memoryMode.value=mode;
    if (mode==='local'){
      var items=JSON.parse(localStorage.getItem(memoryKey)||'[]').slice(-200).reverse();
      renderList(items);
    } else {
      var base=apiBase(); if (!base){ memoryList.innerHTML='<div class="muted">No backend set.</div>'; return; }
      fetch(base.replace(/\/$/,'')+'/memory?limit=200').then(function(r){return r.json();}).then(function(arr){
        renderList(arr.slice().reverse());
      }).catch(function(){ memoryList.innerHTML='<div class="muted">Backend unavailable.</div>'; });
    }
  }
  function renderList(items){
    if (!memoryList) return;
    memoryList.innerHTML = items.map(function(it){
      var t=new Date(it.ts||Date.now()).toLocaleString();
      return '<div class="itm">['+t+'] ('+(it.division||'core')+') '+(it.text||'')+'</div>';
    }).join('');
  }
  function refreshOnline(){
    var base=apiBase(); if (!base){ $('#signalBubble').classList.remove('online'); return; }
    fetch(base.replace(/\/$/,'')+'/health').then(function(r){
      if (r.ok) $('#signalBubble').classList.add('online'); else $('#signalBubble').classList.remove('online');
    }).catch(function(){ $('#signalBubble').classList.remove('online'); });
  }

  // Divisions UI
  var DIVISIONS=[
    {key:'core',name:'Core'},
    {key:'fieldOps',name:'Field Ops'},
    {key:'selfSustain',name:'Self Sustain'},
    {key:'mindRhythm',name:'Mind Rhythm'},
    {key:'educationFlow',name:'Education Flow'},
    {key:'creativeCore',name:'Creative Core'},
    {key:'socialWeave',name:'Social Weave'},
    {key:'financeOps',name:'Finance Ops'},
    {key:'systems',name:'Systems'}
  ];
  function readGates(){ return JSON.parse(localStorage.getItem(gatesKey)||'[]'); }
  function writeGates(a){ localStorage.setItem(gatesKey, JSON.stringify(a||[])); }
  function readDivisionGates(divKey){ var all=readGates(); return all.filter(function(g){return g.division===divKey;}).map(function(g){return g.name;}); }
  function addDivisionGate(divKey, name){
    var all=readGates();
    if (!all.some(function(g){return g.name===name && g.division===divKey;})){
      all.push({name:name, division:divKey, memory:[]}); writeGates(all);
    }
  }

  function optSel(current,val,label){ return '<option'+(current===val?' selected':'')+'>'+label+'</option>'; }

  function renderDivisions(){
    if (!divisionsWrap) return;
    var html = DIVISIONS.map(function(dv){
      var cfg=readCfg(dv.key);
      var gates=readDivisionGates(dv.key);
      var opts=['None'].concat(gates).map(function(g){ return '<option'+(cfg.outTarget===g?' selected':'')+'>'+g+'</option>';}).join('');
      return '<div class="division-card" data-division="'+dv.key+'">'
        + '<h3>'+dv.name+' <span class="dot-small">•</span></h3>'
        + '<div class="router"><label>Send to:</label>'
          + '<select class="outMode">'
            + optSel(cfg.outMode,'Local','Local')+optSel(cfg.outMode,'Global','Global')+optSel(cfg.outMode,'Both','Both')+optSel(cfg.outMode,'None','None')
          + '</select>'
          + '<select class="outTarget">'+opts+'</select>'
        + '</div>'
        + '<div class="router"><label>Receive from:</label>'
          + '<select class="inMode">'
            + optSel(cfg.inMode,'Local','Local')+optSel(cfg.inMode,'Global','Global')+optSel(cfg.inMode,'Both','Both')+optSel(cfg.inMode,'None','None')
          + '</select>'
          + '<select class="inSource">'+opts+'</select>'
        + '</div>'
        + '<div class="router"><label>Connected Gates:</label>'
          + '<select class="gateList">'+opts+'</select>'
          + '<input class="newGate" placeholder="Add gate…">'
          + '<button class="addGate">Add</button>'
        + '</div>'
      + '</div>';
    }).join('');
    divisionsWrap.innerHTML = html;

    $$('#divisionsWrap .division-card').forEach(function(card){
      var dv=card.getAttribute('data-division');
      var outMode=card.querySelector('.outMode');
      var outTarget=card.querySelector('.outTarget');
      var inMode=card.querySelector('.inMode');
      var inSource=card.querySelector('.inSource');
      var addBtn=card.querySelector('.addGate');
      var newGate=card.querySelector('.newGate');

      function save(){
        writeCfg(dv,{ outMode:outMode.value, outTarget:outTarget.value, inMode:inMode.value, inSource:inSource.value });
        renderGates();
      }
      outMode.addEventListener('change', save);
      outTarget.addEventListener('change', save);
      inMode.addEventListener('change', save);
      inSource.addEventListener('change', save);
      addBtn.addEventListener('click', function(){
        var name=(newGate.value||'').trim(); if (!name) return;
        addDivisionGate(dv,name); newGate.value=''; renderDivisions(); renderGates();
      });
    });
  }

  // Gates
  function renderGates(){
    if (!gateList) return;
    var all=readGates();
    if (!all.length){ gateList.innerHTML='<div class="muted">No gates yet. Add one above (e.g., "LearnLume:Maths").</div>'; return; }
    gateList.innerHTML = all.map(function(g){
      return '<div class="gate-card" data-gate="'+g.name+'">'
        + '<h3>'+g.name+' <span class="muted">/ '+g.division+'</span></h3>'
        + '<div class="gate-fields">'
          + '<input class="f-hours" placeholder="Focus Hours">'
          + '<input class="f-wins"  placeholder="Recent Wins">'
          + '<input class="f-block" placeholder="Blockers">'
          + '<input class="f-mood"  placeholder="Mood / Tone">'
        + '</div>'
        + '<div class="row"><button class="saveGate">Save</button></div>"
        + '<h4>Gate Stream</h4><div class="list"></div>'
      + '</div>';
    }).join('');

    $$('#gateList .gate-card').forEach(function(card){
      var name=card.getAttribute('data-gate');
      var divKey=card.querySelector('h3 .muted').textContent.replace('/','').trim();
      var btn=card.querySelector('.saveGate');
      btn.addEventListener('click', function(){
        var packet=mkPacket({
          text:'[Gate Save] '+name,
          tone:(card.querySelector('.f-mood').value||'').trim() || 'Reflective',
          division:divKey, show:name, gate:name, store:'Local',
          origin:{deviceId:'lucen17-inflo'}
        });
        dispatchPacket(packet);
      });
    });
  }

  // Memory mode
  if (memoryMode){
    memoryMode.value = localStorage.getItem('lucen.memory.mode') || 'local';
    memoryMode.addEventListener('change', function(){
      localStorage.setItem('lucen.memory.mode', memoryMode.value);
      renderLocal();
    });
  }

  // Events
  if (logBtn) logBtn.addEventListener('click', logReflection);
  if (saveApiBtn) saveApiBtn.addEventListener('click', function(){ setApiBase(apiInput&&apiInput.value||''); refreshOnline(); });
  if (addGateBtn) addGateBtn.addEventListener('click', function(){
    var nm=(newGateName&&newGateName.value||'').trim(); if (!nm) return;
    var dv=(divisionSelect&&divisionSelect.value)||'core';
    addDivisionGate(dv,nm); newGateName.value=''; renderDivisions(); renderGates();
  });

  // Startup
  function init(){
    if (apiInput) apiInput.value=apiBase();
    refreshOnline(); renderLocal(); renderDivisions(); renderGates(); updateFlowIndex(); setInterval(updateFlowIndex,5000);
  }
  init();

  // Inbound listener (optional)
  window.addEventListener('message', function(ev){
    var d=ev.data||{}; if (d.type!=='lucenReturn') return;
    var p=d.payload||{};
    var packet=mkPacket({
      text:p.text||'', tone:p.tone||'Reflective', division:p.division||'educationFlow',
      subject:p.subject||null, gate:p.gate||null, store:'Local', show:'None',
      origin:{deviceId:p.deviceId||'external'}, ts:p.ts||Date.now()
    });
    acceptInbound(packet, packet.division||'core');
  });
})();