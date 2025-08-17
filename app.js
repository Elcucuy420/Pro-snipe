// A.O.W.I Pro+ Precision Engine (offline)
(function(){
  const $ = (sel)=>document.querySelector(sel);
  const logs = $('#logs');
  const results = $('#results');
  const snap = $('#snapshot');
  const shots = $('#shots');

  // Simple, digits-only OCR (optional) via Tesseract if present
  async function tryOCR(files){
    if(!window.Tesseract || !files || files.length===0) return null;
    log('OCR started (digits only)...');
    try{
      const opts = { langPath: '', corePath: '', workerPath: '', logger: m=>{} };
      const out = [];
      for(const f of files){
        const img = await f.arrayBuffer();
        const blob = new Blob([img]);
        const url = URL.createObjectURL(blob);
        const res = await Tesseract.recognize(url, 'eng', { tessedit_char_whitelist: '0123456789.-', ...opts });
        out.push(res.data.text);
        URL.revokeObjectURL(url);
      }
      log('OCR complete.');
      return out.join(' ');
    }catch(e){
      log('OCR failed (optional): '+e.message);
      return null;
    }
  }

  function log(t){ logs.textContent = (logs.textContent? logs.textContent+'\n':'') + t; }

  function num(id, fallback=0){
    const v = parseFloat($(id).value.replace(',','.'));
    return isFinite(v)? v : fallback;
  }

  function val(id){ return $(id).value; }

  function toFixed(n){ return (Math.round(n*100)/100).toFixed(2); }

  function cost(spread, commission){ return Math.max(0, spread + commission); }

  // Sessions map and default directions (can tune per your playbook)
  const sessions = [
    { t:'00:00', name:'Asia Early', dir:'SHORT' },
    { t:'02:00', name:'Asia Mid', dir:'SHORT' },
    { t:'04:00', name:'Asia Late', dir:'SHORT' },
    { t:'06:00', name:'Pre-London', dir:'LONG' },
    { t:'08:05', name:'London Open', dir:'SHORT' },
    { t:'08:20', name:'London Open', dir:'SHORT' },
    { t:'11:00', name:'London Mid', dir:'SHORT' },
    { t:'12:50', name:'EU Lunch', dir:'LONG' },
    { t:'14:00', name:'US Pre-data', dir:'SHORT' },
    { t:'15:05', name:'US Data', dir:'SHORT' },
    { t:'15:20', name:'US Data', dir:'SHORT' },
    { t:'16:50', name:'London Close', dir:'LONG' },
    { t:'18:00', name:'US Mid', dir:'SHORT' },
    { t:'20:00', name:'US Late', dir:'SHORT' },
    { t:'22:50', name:'Asia Pre-open', dir:'LONG' },
    { t:'23:50', name:'Roll', dir:'LONG' }
  ];

  // Build 15m slices per anchor session (2 slices each by default)
  function buildWindows15(){
    const w = [];
    for(const s of sessions){
      const [hh,mm] = s.t.split(':').map(Number);
      // two 15-min windows per anchor; change count to 3 if needed
      for(let k=0;k<2;k++){
        const start = new Date(Date.UTC(2020,0,1,hh,mm + k*15)); // static date
        const end   = new Date(Date.UTC(2020,0,1,hh,mm + (k+1)*15));
        const tag = `${pad(hh)}:${pad(mm + k*15)}–${pad(hh)}:${pad(mm + (k+1)*15)}`;
        w.push({ label: tag, session: s.name, dir: s.dir });
      }
    }
    return w;
  }

  function buildWindows60(){
    return sessions.map(s => ({ label: s.t + ' → ' + s.name, session: s.name, dir: s.dir }));
  }

  function pad(m){
    const h = Math.floor(m/60)%24, mi = m%60;
    return String(h).padStart(2,'0') + ':' + String(mi).padStart(2,'0');
  }

  function modeFor(dir){ return (dir==='LONG' ? 'reversion' : 'breakout/continuation'); }

  function scoreFor(win, bias, atrM15, atrH1){
    let sc = 60;
    if((bias==='Short' && win.dir==='SHORT') || (bias==='Long' && win.dir==='LONG')) sc += 12;
    const r = atrM15 && atrH1 ? atrM15/atrH1 : 0.25;
    const dev = Math.abs(r - 0.25);
    sc -= Math.min(10, dev*40);
    if(win.dir==='SHORT') sc += 2; // tiny tilt to breakout in your examples
    return Math.max(40, Math.min(95, Math.round(sc)));
  }

  function calcSet(price, atrH1, atrM15, dir, spread, commission){
    const sgn = dir==='SHORT' ? +1 : -1; // short entries above anchor; long entries below
    const am  = atrM15 || (0.25*atrH1);
    const midEntry = price + sgn*(0.60*am);
    const entryLo  = midEntry - sgn*(0.15*am);
    const entryHi  = midEntry + sgn*(0.15*am);

    const tp1 = price - sgn*(0.35*am);
    const tp2 = price - sgn*(0.55*am);
    const tp3 = price - sgn*(0.80*am);
    const sl  = price + sgn*(1.60*am);

    const c = cost(spread, commission);
    const edge = Math.abs(tp1 - midEntry);
    if(edge <= c) return null;

    return {
      entry:[entryLo, entryHi],
      tp:[tp1,tp2,tp3],
      stop:sl
    };
  }

  function formatCard(win, pack, score){
    const dir = win.dir;
    const badge = dir==='LONG' ? 'long' : 'short';
    return `<article class="card">
      <div class="row">
        <div class="badge ${badge}">${dir==='LONG'?'LONG • BUY':'SHORT • SELL'}</div>
        <div class="pill">${win.label} → ${win.session}</div>
        <div class="pill">Score <span class="score">${score}</span></div>
      </div>
      <div class="kv">
        <div class="key">Entry</div><div class="val">${toFixed(pack.entry[0])} – ${toFixed(pack.entry[1])}</div>
        <div class="key">TP1</div><div class="val">${toFixed(pack.tp[0])}</div>
        <div class="key">TP2</div><div class="val">${toFixed(pack.tp[1])}</div>
        <div class="key">TP3</div><div class="val">${toFixed(pack.tp[2])}</div>
        <div class="key">Stop</div><div class="val">${toFixed(pack.stop)}</div>
      </div>
      <div class="mode">Mode: ${modeFor(dir)}</div>
    </article>`;
  }

  function formatTable(rows, labelCols){
    let h = '<div class="table"><table><thead><tr>';
    for(const c of labelCols) h += `<th>${c}</th>`;
    h += '<th>Action</th><th>Entry</th><th>TP1</th><th>TP2</th><th>TP3</th><th>Stop</th><th>Score</th></tr></thead><tbody>';
    for(const r of rows){
      h += `<tr>
      <td>${r.window}</td>
      <td>${r.session}</td>
      <td><span class="${r.dir==='LONG'?'badge long':'badge short'}">${r.dir}</span></td>
      <td class="num">${toFixed(r.entry[0])} – ${toFixed(r.entry[1])}</td>
      <td class="num">${toFixed(r.tp[0])}</td>
      <td class="num">${toFixed(r.tp[1])}</td>
      <td class="num">${toFixed(r.tp[2])}</td>
      <td class="num">${toFixed(r.stop)}</td>
      <td class="score">${r.score}</td>
      </tr>`;
    }
    h += '</tbody></table></div>';
    return h;
  }

  function run(){
    logs.textContent = 'Ready.';
    const price = num('#price');
    const atrH1 = num('#atrH1');
    const atrM15 = num('#atrM15', 0);
    const bias = val('#bias');
    const spread = num('#spread');
    const commission = num('#commission');
    const view = val('#view');

    if(!price || !atrH1){
      log('Provide valid Price & ATR(14) H1.');
      results.innerHTML = '';
      return;
    }

    const fromShots = shots.files?.length? `${shots.files.length} screenshot(s) attached (OCR optional).` : 'No screenshots attached.';
    snap.textContent = `From: Manual${shots.files?.length?'+Screenshots':''}  Anchor: ${price}  ATR(H1): ${atrH1}  ATR(M15): ${atrM15||'—'}  Posture: ${val('#posture')}  H1 Bias: ${bias}`;
    log(fromShots);

    const wins = (view.includes('15')) ? buildWindows15() : buildWindows60();
    const rows = [];
    const cards = [];

    for(const w of wins){
      const pack = calcSet(price, atrH1, atrM15, w.dir, spread, commission);
      if(!pack) continue;
      const sc = scoreFor(w, bias, atrM15||0.25*atrH1, atrH1);
      if(view.startsWith('cards')) cards.push(formatCard(w, pack, sc));
      rows.push({ window:w.label, session:w.session, dir:w.dir, entry:pack.entry, tp:pack.tp, stop:pack.stop, score:sc });
    }

    // remove near-duplicates (same dir and same session label) by keeping higher score
    const dedup = new Map();
    for(const r of rows){
      const key = r.window+'|'+r.dir;
      if(!dedup.has(key) || dedup.get(key).score < r.score) dedup.set(key, r);
    }
    const finalRows = Array.from(dedup.values());

    if(view==='table15' || view==='table60'){
      results.innerHTML = formatTable(finalRows, view==='table15'? ['Window','Session'] : ['Window','Session']);
    }else{
      // if card view, rebuild card html from finalRows
      const html = finalRows.map(r=>{
        const w = { label:r.window, session:r.session, dir:r.dir };
        const pack = { entry:r.entry, tp:r.tp, stop:r.stop };
        return formatCard(w, pack, r.score);
      }).join('');
      results.innerHTML = html || '<div class="logs">No qualifying windows (TP1 ≤ cost or invalid inputs).</div>';
    }
  }

  $('#analyze').addEventListener('click', run);
  $('#clear').addEventListener('click', ()=>{
    for(const id of ['#price','#atrH1','#atrM15','#spread','#commission']) $(id).value='';
    results.innerHTML=''; snap.textContent='No run yet'; logs.textContent='Ready.';
  });
})();