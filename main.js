const { app, BrowserWindow, ipcMain, screen, net, powerMonitor, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const http = require('http');
const os = require('os');
const crypto = require('crypto');
const { spawn,execFile } = require('child_process');
const {promisify}=require('node:util');
const runFile=promisify(execFile);
const TimerTools = require('./timer-tools');
const { leaveFullscreen, preserveSiblingBounds, isFullscreen, setPresentationFullscreen, applyContentSize, applyOutputLayer } = require('./window-tools');
const { waitForTunnelReady } = require('./tunnel-tools');
const OutputQuality = require('./output-quality');
const {livePlan} = require('./deck-output-plan');
const {buildType,createUpdater}=require('./app-updater');

const SMOKE = process.argv.includes('--smoke');
// UI tests must never overwrite the operator's saved rundown or preferences.
if (SMOKE) app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'protimer-smoke-')));
// token za daljinske komande (/cmd) — samo onaj ko ima ?t=token u linku može da kontroliše
const CMD_TOKEN = crypto.randomBytes(16).toString('hex');
const SERVER_INSTANCE = crypto.randomBytes(16).toString('hex');
// komande koje /cmd prihvata (isti skup koji kontroler ume da primeni)
const CMD_TYPES = ['start', 'reset', 'adjust', 'go', 'blackout', 'setDuration', 'mode', 'message', 'clearMessage', 'text', 'clearText', 'textOnly', 'secondaryRunning', 'secondaryReset', 'secondaryDuration', 'primaryRunning', 'bothRunning', 'bothReset'];

let controlWin = null;
let outputWin = null;
let lastState = null;
let deckHost = null;
let outputTransparent = false;   // da li je trenutni Ekran prozor providan
let outputFrameless = false;     // da li je bez okvira (providan ili grid)
let outputTargetId = null;       // na kom monitoru je Ekran
let outputPlacementVersion = 0;
let outputPlaced = false, outputReady = false, outputPlacing = null;
let outputRequestedPresentation = 'configured';
const secondaryOutput = require('./secondary-output')({
  BrowserWindow, screen, getState: () => lastState, controlDisplayId,
  getSibling: () => TimerTools.separateOutputs(lastState) ? {window:outputWin,revision:outputPlacementVersion} : null,
  changed: () => {
    if (controlWin && !controlWin.isDestroyed())
      controlWin.webContents.send('secondary-output-geometry', secondaryOutput.geometry());
    pushDisplays();
  }
});
const routed=require('./routed-outputs')({
  BrowserWindow,getDisplays:routingDisplays,getState:()=>lastState,
  occupied:()=>new Set([outputTargetId,outputDisplayId(),secondaryOutput.target(),secondaryOutput.geometry()?.displayId]),
  changed:pushDisplays
});
const getOutputQuality = OutputQuality.createQualityReader({ screen,
  getWindow: role => role === 'secondary' ? secondaryOutput.getWindow() : outputWin,
  getRevision: role => role === 'secondary' ? secondaryOutput.getRevision() : outputPlacementVersion
});

// ---------------- MREŽNI IZLAZ (OBS Browser Source / NDI most / confidence monitor) ----------------
let server = null;
let serverPort = 0;
const sseClients = new Set();
const pollWaiters = new Set();
const MAX_STREAM_CLIENTS = 150;
let stateVersion = 0;

function wireState(state) {
  return state ? { ...state, _serverNow: Date.now(), _version: stateVersion, _instance: SERVER_INSTANCE } : null;
}

function finishPoll(waiter, state) {
  if (!pollWaiters.has(waiter)) return;
  pollWaiters.delete(waiter);
  clearTimeout(waiter.timer);
  try { waiter.res.end(JSON.stringify({ version: stateVersion, state: wireState(state), serverNow: Date.now() })); }
  catch (e) {}
}

function pushPoll(state) {
  for (const waiter of [...pollWaiters]) finishPoll(waiter, state);
}

function lanAddresses() {
  const ifaces = os.networkInterfaces();
  const addresses = [];
  for (const name of Object.keys(ifaces)) {
    for (const i of ifaces[name]) {
      if ((i.family === 'IPv4' || i.family === 4) && !i.internal) {
        const virtual = /^(utun|tun|tap|tailscale|wg|docker|veth|vmnet|vbox|bridge|awdl|llw|zt)|vpn|virtual/i.test(name);
        const linkLocal = i.address.startsWith('169.254.');
        addresses.push({ name, ip: i.address, priority: (virtual ? 2 : 0) + (linkLocal ? 4 : 0) });
      }
    }
  }
  return addresses.sort((a, b) => a.priority - b.priority);
}
function lanIP() { return lanAddresses()[0]?.ip || '127.0.0.1'; }

function startServer(port, attempt = 0) {
  const outputHtml = () => {
    try { return fs.readFileSync(path.join(__dirname, 'output.html'), 'utf8'); }
    catch (e) { return '<h1>ProTimer</h1>'; }
  };

  const fileHtml = (name) => {
    try { return fs.readFileSync(path.join(__dirname, name), 'utf8'); }
    catch (e) { return '<h1>ProTimer</h1>'; }
  };

  server = http.createServer((req, res) => {
    const url = (req.url || '/').split('?')[0];

    if (url === '/timer-tools.js') {
      res.writeHead(200, { 'Content-Type': 'application/javascript', 'Cache-Control': 'no-store' });
      res.end(fs.readFileSync(path.join(__dirname, 'timer-tools.js')));
      return;
    }

    const digitAsset = /^\/fonts\/([a-z]+)\.woff2$/.exec(url)?.[1];
    if (url === '/fonts/digits.css' || (digitAsset && TimerTools.digitFont(digitAsset) !== 'default')) {
      const isFont = url.endsWith('.woff2');
      fs.readFile(path.join(__dirname, 'fonts', isFont ? digitAsset + '.woff2' : 'digits.css'), (error, data) => {
        if (error) { res.writeHead(404).end(); return; }
        res.writeHead(200, { 'Content-Type': isFont ? 'font/woff2' : 'text/css', 'Cache-Control': 'no-store' });
        res.end(data);
      });
      return;
    }

    // Authentication can be checked without issuing a command or exposing the token in state.
    if (url === '/control-status') {
      const ok = req.headers['x-pt-token'] === CMD_TOKEN;
      const ready = !!controlWin && !controlWin.isDestroyed() && !!lastState;
      res.writeHead(ok ? (ready ? 200 : 503) : 403, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ ok: ok && ready, error: !ok ? 'unauthorized' : !ready ? 'controller unavailable' : undefined, instance: SERVER_INSTANCE }));
      return;
    }

    if (url === '/' || url === '/output.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(outputHtml());
      return;
    }

    if (url === '/remote') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(fileHtml('remote.html'));
      return;
    }

    if (url === '/backstage') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(fileHtml('backstage.html'));
      return;
    }

    // Kratak RTT endpoint: browseri koriste sat host računara umesto sata telefona.
    if (url === '/time') {
      const body = JSON.stringify({ now: Date.now(), instance: SERVER_INSTANCE });
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'Access-Control-Allow-Origin': '*',
        'Content-Length': Buffer.byteLength(body)
      });
      res.end(body);
      return;
    }

    // Provera da tunnel ne baferuje završene odgovore (SSE nije uslov za javni viewer).
    if (url === '/transport-probe') {
      const qs = new URLSearchParams((req.url || '').split('?')[1] || '');
      if (qs.get('instance') !== SERVER_INSTANCE) {
        res.writeHead(404, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        res.end('{"ok":false}');
        return;
      }
      setTimeout(() => {
        if (res.destroyed) return;
        const body = JSON.stringify({ ok: true, instance: SERVER_INSTANCE });
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store, no-cache, must-revalidate, no-transform',
          'X-Accel-Buffering': 'no',
          'Content-Length': Buffer.byteLength(body)
        });
        res.end(body);
      }, 250);
      return;
    }

    // HTTPS tuneli ponekad baferuju SSE. Long-poll završava HTTP odgovor na svaku promenu,
    // pa javni viewer dobija pouzdan rezervni kanal bez stalnog agresivnog polling-a.
    if (url === '/poll' || url === '/control-poll') {
      if (url === '/control-poll' && (req.headers['x-pt-token'] !== CMD_TOKEN || !controlWin || controlWin.isDestroyed() || !lastState)) {
        const unauthorized = req.headers['x-pt-token'] !== CMD_TOKEN;
        res.writeHead(unauthorized ? 403 : 503, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({ error: unauthorized ? 'unauthorized' : 'controller unavailable' }));
        return;
      }
      const qs = new URLSearchParams((req.url || '').split('?')[1] || '');
      const sinceValue = qs.get('since');
      const since = sinceValue === null ? NaN : Number(sinceValue);
      const pollHeaders = {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store, no-cache, must-revalidate, no-transform',
        'Access-Control-Allow-Origin': '*',
        'X-Accel-Buffering': 'no'
      };
      if (!Number.isFinite(since) || since !== stateVersion || (url === '/control-poll' && qs.get('instance') !== SERVER_INSTANCE)) {
        res.writeHead(200, pollHeaders);
        res.end(JSON.stringify({ version: stateVersion, state: wireState(lastState), serverNow: Date.now() }));
        return;
      }
      if (pollWaiters.size + sseClients.size >= MAX_STREAM_CLIENTS) {
        res.writeHead(503, { ...pollHeaders, 'Retry-After': '1' });
        res.end('{"error":"too many viewers"}');
        return;
      }
      res.writeHead(200, pollHeaders);
      const waiter = { res, timer: null };
      pollWaiters.add(waiter);
      waiter.timer = setTimeout(() => finishPoll(waiter, null), url === '/control-poll' ? 8000 : 20000);
      const cleanup = () => { if (pollWaiters.delete(waiter)) clearTimeout(waiter.timer); };
      req.on('aborted', cleanup);
      res.on('close', cleanup);
      res.on('error', cleanup);
      return;
    }

    // komande sa daljinskog (telefon/tablet) i HTTP API (Stream Deck / Companion / cURL)
    // POST /cmd {type,value} ili GET /cmd?type=start&value=…&t=TOKEN
    if (url === '/cmd' && (req.method === 'POST' || req.method === 'GET')) {
      // token: samo onaj ko ima ispravan ?t= / x-pt-token sme da kontroliše
      const qs = new URLSearchParams(req.url.split('?')[1] || '');
      const token = req.headers['x-pt-token'] || qs.get('t');
      if (token !== CMD_TOKEN) {
        res.writeHead(403, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
        res.end('{"ok":false,"error":"unauthorized"}');
        return;
      }
      const dispatch = (cmd) => {
        const ok = cmd && CMD_TYPES.includes(cmd.type);
        const ready = !!controlWin && !controlWin.isDestroyed() && !!lastState;
        if (ok && ready) controlWin.webContents.send('remote-cmd', cmd);
        res.writeHead(!ok ? 400 : ready ? 200 : 503, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' });
        res.end(JSON.stringify({ ok: ok && ready, error: !ok ? 'unknown type' : !ready ? 'controller unavailable' : undefined }));
      };
      if (req.method === 'GET') {
        const v = qs.get('value');
        dispatch({ type: qs.get('type'), value: v === null ? undefined : (/^-?\d+$/.test(v) ? +v : v) });
        return;
      }
      let body = '';
      req.on('data', c => { body += c; if (body.length > 1e5) req.destroy(); });
      req.on('end', () => {
        let cmd = null;
        try { cmd = JSON.parse(body || '{}'); } catch (e) {}
        dispatch(cmd);
      });
      return;
    }

    if (url === '/events') {
      if (sseClients.size + pollWaiters.size >= MAX_STREAM_CLIENTS) {
        res.writeHead(503, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store', 'Retry-After': '1' });
        res.end('Too many viewers');
        return;
      }
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-store, no-cache, must-revalidate, no-transform',
        'Connection': 'keep-alive',
        'X-Accel-Buffering': 'no',
        'Access-Control-Allow-Origin': '*'
      });
      if (res.flushHeaders) res.flushHeaders();
      if (req.socket && req.socket.setNoDelay) req.socket.setNoDelay(true);
      res.write('retry: 1000\n\n');
      if (lastState) res.write('data: ' + JSON.stringify(wireState(lastState)) + '\n\n');
      sseClients.add(res);
      const ping = setInterval(() => { try { res.write(': ping\n\n'); } catch (e) {} }, 15000);
      let cleaned = false;
      const cleanup = () => {
        if (cleaned) return;
        cleaned = true;
        clearInterval(ping);
        sseClients.delete(res);
      };
      req.on('close', cleanup);
      res.on('error', cleanup);
      return;
    }

    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found');
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE' && attempt < 10) {
      startServer(port + 1, attempt + 1);
    } else {
      console.error('Server error:', err.message);
    }
  });

  server.headersTimeout = 10000;
  server.requestTimeout = 30000;

  server.listen(port, '0.0.0.0', () => {
    serverPort = port;
    pushNetworkInfo();
  });
}

function pushSSE(state) {
  const data = 'data: ' + JSON.stringify(wireState(state)) + '\n\n';
  for (const res of sseClients) { try { res.write(data); } catch (e) { sseClients.delete(res); } }
}

// ---------------- OSC ULAZ (QLab / Companion / TouchOSC / bilo koji OSC sender) ----------------
// UDP, adrese /protimer/<type> — isti skup komandi kao HTTP API. LAN-poverenje kao kod
// Ontime/QLab: OSC nema token (dokumentovano u SECURITY.md).
let oscSocket = null, oscPort = 0;
function parseOSC(buf) {
  // OSC 1.0: address (null-terminisan string, 4-byte poravnat), ',tipovi', argumenti
  const readStr = (off) => {
    const end = buf.indexOf(0, off);
    if (end < 0) return null;
    return { str: buf.toString('ascii', off, end), next: (end + 4) & ~3 };
  };
  const a = readStr(0);
  if (!a || a.str[0] !== '/') return null;
  let args = [], off = a.next;
  const t = readStr(off);
  if (t && t.str[0] === ',') {
    off = t.next;
    for (const tag of t.str.slice(1)) {
      if (tag === 'i') { args.push(buf.readInt32BE(off)); off += 4; }
      else if (tag === 'f') { args.push(Math.round(buf.readFloatBE(off))); off += 4; }
      else if (tag === 's') { const s = readStr(off); if (!s) break; args.push(s.str); off = s.next; }
      else break; // nepodržan tag (blob/…) — stani
    }
  }
  return { address: a.str, args };
}
function startOSC(port, attempt = 0) {
  const dgram = require('dgram');
  oscSocket = dgram.createSocket('udp4');
  oscSocket.on('error', (err) => {
    try { oscSocket.close(); } catch (e) {}
    if (err.code === 'EADDRINUSE' && attempt < 10) startOSC(port + 1, attempt + 1);
    else console.error('OSC error:', err.message);
  });
  oscSocket.on('message', (buf) => {
    try {
      const m = parseOSC(buf);
      if (!m) return;
      const type = m.address.replace(/^\/protimer\//, '');
      if (!CMD_TYPES.includes(type)) return;
      const cmd = { type, value: m.args.length ? m.args[0] : undefined };
      if (controlWin && !controlWin.isDestroyed()) controlWin.webContents.send('remote-cmd', cmd);
    } catch (e) {}
  });
  oscSocket.bind(port, '0.0.0.0', () => { oscPort = port; pushNetworkInfo(); });
}

function networkInfo() {
  return { ip: lanIP(), addresses: lanAddresses(), port: serverPort, running: !!serverPort,
    clients: sseClients.size + pollWaiters.size, token: CMD_TOKEN, oscPort };
}
function pushNetworkInfo() {
  if (controlWin && !controlWin.isDestroyed()) controlWin.webContents.send('network-info', networkInfo());
}
setInterval(pushNetworkInfo, 3000);

// ---------------- PROZORI ----------------
function protectSecondaryBounds(win, entering) {
  preserveSiblingBounds(win, entering, {screen, getSibling:()=>TimerTools.separateOutputs(lastState)
    ? {window:secondaryOutput.getWindow(),revision:secondaryOutput.getRevision()} : null});
}
function setOutputFullscreen(win, entering, simple = false) {
  if (!simple && !win.isSimpleFullScreen?.()) protectSecondaryBounds(win, entering);
  setPresentationFullscreen(win, entering, simple);
  setImmediate(()=>{
    if(win===outputWin&&!win.isDestroyed()) applyOutputLayer(win,lastState||{},{refresh:true});
    pushOutMode();
  });
}
function leaveOutputFullscreen(win) {
  protectSecondaryBounds(win, false);
  return leaveFullscreen(win);
}
function controlDisplayId() {
  if (!controlWin || controlWin.isDestroyed()) return screen.getPrimaryDisplay().id;
  return screen.getDisplayMatching(controlWin.getBounds()).id;
}
function outputDisplayId() {
  if (!outputWin || outputWin.isDestroyed()) return null;
  return screen.getDisplayMatching(outputWin.getBounds()).id;
}
function routingDisplays() {
  const controlId=controlDisplayId();
  return screen.getAllDisplays().map((display,i)=>({...display,label:display.label||`Monitor ${i+1}`,hasControl:display.id===controlId}));
}
function displayList() {
  const primaryId = screen.getPrimaryDisplay().id;
  const ctlId = controlDisplayId();
  const outId = outputDisplayId();
  const secondaryId=secondaryOutput.geometry()?.displayId;
  const matrix=new Map(routed.info().map(route=>[route.displayId,route]));
  return routingDisplays().map((d, i) => ({
    ...OutputQuality.displayInfo(d, i),
    id: d.id, label: d.label || `Monitor ${i + 1}`,
    width: d.bounds.width, height: d.bounds.height,
    primary: d.id === primaryId, hasControl: d.id === ctlId, hasOutput: d.id === outId,
    hasSecondaryOutput: d.id === secondaryId,
    routedOutput: matrix.get(d.id)||null
  }));
}
function broadcast(channel, payload) {
  [controlWin, outputWin].forEach(w => { if (w && !w.isDestroyed()) w.webContents.send(channel, payload); });
}
function pushDisplays() { broadcast('displays', displayList()); }
function pushOutputState() {
  if (controlWin && !controlWin.isDestroyed()) controlWin.webContents.send('output-state', !!outputWin);
  pushOutputGeometry();
}

function outputGeometry() {
  return OutputQuality.outputGeometry(outputWin, screen);
}
function pushOutputGeometry() {
  if (controlWin && !controlWin.isDestroyed()) controlWin.webContents.send('output-geometry', outputGeometry());
}

function createControlWindow() {
  controlWin = new BrowserWindow({
    width: 1120, height: 740, minWidth: 820, minHeight: 480,
    title: 'ProTimer — Kontrola', backgroundColor: '#0b0d11',
    // Control owns the live rundown, including while another app covers it.
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, backgroundThrottling: false }
  });
  controlWin.loadFile('controller.html');
  controlWin.on('closed', () => {
    controlWin = null;
    if (outputWin && !outputWin.isDestroyed()) outputWin.destroy();
    secondaryOutput.close();
    routed.close();
    app.quit();
  });
}

async function positionOutput(target, presentation = 'configured') {
  if (!outputWin || outputWin.isDestroyed() || routed.has(target.id)) return;
  // Re-sending the current full-screen view only changes its content. Avoid
  // exiting/re-entering macOS Spaces for every T1/BOTH/T2 press.
  if (presentation === 'fullscreen' && outputReady && outputPlaced && outputPlacing === null &&
      isFullscreen(outputWin) && screen.getDisplayMatching(outputWin.getBounds()).id === target.id) {
    outputTargetId = target.id; outputWin.show(); applyOutputLayer(outputWin,lastState||{},{refresh:true}); pushDisplays(); return;
  }
  const win = outputWin, revision = ++outputPlacementVersion;
  outputPlacing = revision;
  outputTargetId = target.id;
  if (!await leaveOutputFullscreen(win) || win !== outputWin || revision !== outputPlacementVersion) {
    if (outputPlacing === revision) outputPlacing = null;
    return;
  }
  // A monitor can change resolution during an asynchronous fullscreen exit.
  target = screen.getAllDisplays().find(display => display.id === target.id);
  if (!target) { if (outputPlacing === revision) outputPlacing = null; return; }
  const ctlId = controlDisplayId();
  const g = lastState || {};
  if (presentation === 'fullscreen') {
    outputWin.setBounds(target.bounds);
    setOutputFullscreen(outputWin, true, true);
  } else if (g.gridOn && g.gridSize) {
    // GRID: prozor = izabrana kockica N×N tog monitora (mali timer-prozor)
    outputWin.setBounds(OutputQuality.gridBounds(target, g));
  } else if (TimerTools.size(g.outputSize)) {
    outputWin.setBounds({ x: target.workArea.x, y: target.workArea.y, ...g.outputSize });
  } else if (presentation !== 'window' && target.id !== ctlId) {
    outputWin.setBounds(target.bounds);
    setOutputFullscreen(outputWin, true);
  } else {
    const b = target.workArea;
    const w = Math.min(900, Math.floor(b.width * 0.45));
    const h = Math.floor(w * 9 / 16);
    outputWin.setBounds({ x: b.x + b.width - w - 24, y: b.y + 48, width: w, height: h });
  }
  outputWin.show();
  applyOutputLayer(outputWin, lastState || {}, {refresh:true});
  outputPlaced = true;
  if (outputPlacing === revision) outputPlacing = null;
  pushDisplays(); pushOutMode();
}

function createOutputWindow(displayId, presentation = 'configured') {
  const displays = screen.getAllDisplays().filter(display=>!routed.has(display.id));
  if(routed.has(displayId)||!displays.length) return;
  const target = displays.find(d => d.id === displayId)
    || displays.find(d => d.id !== controlDisplayId()) || displays[0];
  outputTargetId = target.id;
  outputRequestedPresentation = presentation;

  if (outputWin && !outputWin.isDestroyed()) { if (outputReady) positionOutput(target, presentation); return; }

  const transparent = !!(lastState && lastState.transparent);
  const frameless = true;   // publika nikad ne vidi naslovnu traku / okvir operativnog prozora
  const forceOnTop = TimerTools.outputOnTop(lastState || {});
  outputTransparent = transparent;
  outputFrameless = frameless;

  outputWin = new BrowserWindow({
    width: 900, height: 506, minWidth: 80, minHeight: 60, show: false,
    title: 'ProTimer — Ekran',
    backgroundColor: transparent ? '#00000000' : '#000000',
    transparent: transparent,
    frame: false,
    hasShadow: false,
    movable: true,
    resizable: true,
    enableLargerThanScreen: true,
    alwaysOnTop: forceOnTop,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, backgroundThrottling: false }
  });
  const current = outputWin;
  outputPlaced = false; outputReady = false;
  applyOutputLayer(outputWin, lastState || {});
  outputWin.loadFile('output.html');
  if (SMOKE) outputWin.webContents.on('console-message', (e, l, m, ln) => console.log(`OUT_CONSOLE [${l}] ${m} (line ${ln})`));
  outputWin.webContents.on('did-finish-load', () => {
    if (outputWin !== current) return;
    if (lastState) outputWin.webContents.send('state', TimerTools.outputState(lastState));
    if (outputQrState) outputWin.webContents.send('audience-qr', outputQrState);
    pushDisplays(); pushOutMode();
  });
  const refreshOutputMode=()=>setImmediate(()=>{
    if(outputWin===current&&!current.isDestroyed()) applyOutputLayer(current,lastState||{},{refresh:true});
    pushOutMode();
  });
  outputWin.on('enter-full-screen', refreshOutputMode);
  outputWin.on('leave-full-screen', refreshOutputMode);
  outputWin.on('resize', pushOutputGeometry);
  const operatorMove = (_event, bounds) => {
    if (outputWin === current && outputPlaced && outputPlacing === null && current.isFocused() &&
        screen.getAllDisplays().some(display => display.id === outputTargetId)) {
      outputTargetId = screen.getDisplayMatching(bounds).id;
      ++outputPlacementVersion;
    }
  };
  // Electron emits will-move for manual movement on macOS/Windows only. AppKit
  // can also emit it for background Spaces changes, which must keep the target.
  outputWin.on('will-move', operatorMove);
  outputWin.on('move', () => {
    // Linux has no will-move event; retain tracking for a focused manual drag.
    if (process.platform === 'linux') operatorMove(null, current.getBounds());
    pushOutputGeometry();
  });
  outputWin.once('ready-to-show', () => {
    if (outputWin !== current) return;
    outputReady = true;
    const selected = screen.getAllDisplays().find(display => display.id === outputTargetId);
    if (selected) positionOutput(selected, outputRequestedPresentation);
  });
  outputWin.on('closed', () => {
    if (outputWin !== current) return;
    outputWin = null; outputTargetId = null; outputPlaced = false; outputReady = false; outputPlacing = null;
    ++outputPlacementVersion;
    outputQrState = null; pushOutputQrState(); pushOutputState(); pushDisplays();
  });
  pushOutputState();
}

// javi izlazu da li je u punom ekranu (da odluči: grid vs kompaktan prozor)
function pushOutMode() {
  if (outputWin && !outputWin.isDestroyed()) outputWin.webContents.send('win-fs', isFullscreen(outputWin));
  pushOutputGeometry();
}

// Electron ne može da uključi/isključi `transparent` naživo → presozdaj prozor
// na istom monitoru (createOutputWindow ga sam pozicionira/fullscreen-uje)
function recreateOutputForTransparency() {
  if (!outputWin || outputWin.isDestroyed()) return;
  const id = outputTargetId;
  outputWin.destroy();
  outputWin = null;
  createOutputWindow(id);
}

// ---------------- IPC ----------------
ipcMain.on('state', (e, s) => {
  if(e.sender!==controlWin?.webContents) return;
  const prev = lastState || {};
  const gridModeChanged = !!prev.gridOn !== !!s.gridOn;
  const gridPosChanged = (prev.gridSize !== s.gridSize) || (prev.gridCell !== s.gridCell);
  lastState = s;
  stateVersion++;
  if (outputWin && !outputWin.isDestroyed()) {
    if (!!s.transparent !== outputTransparent) {
      recreateOutputForTransparency();   // Electron transparent svojstvo zahteva novi prozor
    } else {
      applyOutputLayer(outputWin, s);
      outputWin.webContents.send('state', TimerTools.outputState(s));
      if (gridModeChanged || (gridPosChanged && s.gridOn)) {   // uklj/isklj ili druga kockica → presloži prozor
        const d = screen.getAllDisplays().find(x => x.id === outputTargetId) || screen.getPrimaryDisplay();
        positionOutput(d);
      }
    }
  }
  secondaryOutput.update(prev);
  routed.update(prev);
  pushSSE(s);
  pushPoll(s);
});
ipcMain.on('open-output', (e, displayId) => createOutputWindow(displayId || null));
ipcMain.on('send-to-display', (e, displayId) => {
  const d = screen.getAllDisplays().find(x => x.id === displayId);
  if (routed.has(displayId) || (TimerTools.separateOutputs(lastState) && !d)) return;
  if (!outputWin || outputWin.isDestroyed()) { createOutputWindow(d ? d.id : null); return; }
  if (d) positionOutput(d);
});
ipcMain.on('close-output', () => { if (outputWin && !outputWin.isDestroyed()) outputWin.close(); });
ipcMain.on('toggle-fullscreen', () => { if (outputWin && !outputWin.isDestroyed()) setOutputFullscreen(outputWin, !isFullscreen(outputWin)); });
ipcMain.on('exit-fullscreen', () => { if (outputWin && !outputWin.isDestroyed()) setOutputFullscreen(outputWin, false); });
ipcMain.handle('output-geometry', () => outputGeometry());
ipcMain.handle('output-quality', (e, role = 'primary') => {
  if (!controlWin || controlWin.isDestroyed() || e.sender !== controlWin.webContents ||
      e.senderFrame !== controlWin.webContents.mainFrame) return { ok: false, code: 'FORBIDDEN' };
  return getOutputQuality(role);
});
ipcMain.handle('resize-output', async (e, requested) => {
  if (!controlWin || e.sender !== controlWin.webContents) return { ok: false };
  if (requested?.role === 'secondary') return routed.has(requested.displayId)&&!secondaryOutput.getWindow()?{ok:false}:secondaryOutput.resize(requested);
  const size = TimerTools.size(requested);
  if (!size) return { ok: false, error: 'invalid size' };
  if (!outputWin || outputWin.isDestroyed()) createOutputWindow(requested.displayId || null);
  const win = outputWin;
  if (!outputReady) {
    const ready = await new Promise(resolve => {
      const finish = value => {
        win.removeListener('ready-to-show', onReady);
        win.removeListener('closed', onClosed);
        resolve(value);
      };
      const onReady = () => finish(true), onClosed = () => finish(false);
      win.once('ready-to-show', onReady);
      win.once('closed', onClosed);
    });
    if (!ready) return { ok: false };
  }
  // Transparency changes and unplugging can replace/close a window before its
  // first paint. The original request must never resize a replacement output.
  if (win !== outputWin || win.isDestroyed()) return { ok: false };
  const revision = ++outputPlacementVersion; // an explicit size wins over any older monitor/grid move
  // Windows sends will-move while restoring the window from fullscreen. That
  // is our placement, not an operator drag; otherwise it cancels this resize.
  outputPlacing = revision;
  try {
  const exited = await leaveOutputFullscreen(win);
  if (SMOKE) console.log('OUTPUT_RESIZE_TRANSITION',JSON.stringify({size,exited,same:win===outputWin,destroyed:win.isDestroyed(),revision,currentRevision:outputPlacementVersion,placing:outputPlacing,grid:lastState?.gridOn,fit:lastState?.fitWindow,fullscreen:!win.isDestroyed()&&isFullscreen(win),maximized:!win.isDestroyed()&&win.isMaximized?.()}));
  if (!exited || win !== outputWin || win.isDestroyed() || revision !== outputPlacementVersion) return { ok: false };
  if (lastState?.gridOn || lastState?.fitWindow) return { ok: false, error: 'automatic size enabled' };
  if (!outputPlaced) {
    // Applying a size can supersede the async ready-to-show placement. Finish
    // that original window's explicit opening on its still-connected target.
    const target = screen.getAllDisplays().find(display => display.id === outputTargetId);
    if (!target) return { ok: false };
    outputPlacing = revision;
    win.setBounds({ x: target.workArea.x, y: target.workArea.y, ...size });
    win.show();
    outputPlaced = true;
    if (outputPlacing === revision) outputPlacing = null;
    pushDisplays();
  }
  const sized = await applyContentSize(win,size,{valid:()=>win===outputWin && revision===outputPlacementVersion && !lastState?.gridOn && !lastState?.fitWindow});
  if (!sized) return {ok:false,error:'size not applied'};
  pushOutputGeometry();
  const actual = outputGeometry();
  if (SMOKE) console.log('OUTPUT_RESIZE_APPLIED',JSON.stringify({requested:size,actual,bounds:win.getBounds(),resizable:win.isResizable?.()}));
  return { ok: actual.width === size.width && actual.height === size.height, ...actual };
  } finally { if (outputPlacing === revision) outputPlacing = null; }
});
// kompaktan prozor: izlaz traži da visina prozora prati visinu tajmera (samo kad NIJE fullscreen)
ipcMain.on('fit-window', (e, h) => {
  if (!outputWin || outputWin.isDestroyed() || isFullscreen(outputWin)) return;
  if (e.sender !== outputWin.webContents) return;
  const want = Math.max(80, Math.min(Math.round(h) || 0, 2200));
  const [w, cur] = outputWin.getContentSize();
  if (Math.abs(cur - want) > 4) outputWin.setContentSize(w, want);
});
ipcMain.on('ctl-on-top', (e, flag) => { if (controlWin && !controlWin.isDestroyed()) controlWin.setAlwaysOnTop(!!flag, 'floating'); });
function fromControl(event){
  return event.sender===controlWin?.webContents&&event.senderFrame===controlWin?.webContents.mainFrame;
}
let updater;
function initializeUpdater(){
  return createUpdater({
  current:app.getVersion(),
  type:app.isPackaged&&!SMOKE?buildType(process.platform,process.arch,!!process.env.PORTABLE_EXECUTABLE_FILE):null,
  temp:app.getPath('temp'),
  canOpen:()=>!!lastState&&!lastState.running&&!(lastState.dualTimer&&lastState.secondary?.running)&&
    !(lastState.thirdTimer&&lastState.tertiary?.running)&&
    !outputWin&&!secondaryOutput.getWindow()&&!routed.info().length&&!tunnelUrl&&!tunnelStarting,
  openPackage:async(file,type)=>{
    // Preserve OS prompts for executables obtained over the Internet.
    if(type==='mac'){
      const time=Math.floor(Date.now()/1000).toString(16);
      await runFile('/usr/bin/xattr',['-w','com.apple.quarantine',`0081;${time};ProTimer;`,file]);
    }else{
      await fs.promises.writeFile(file+':Zone.Identifier','[ZoneTransfer]\r\nZoneId=3\r\n');
    }
    if(type==='portable'){shell.showItemInFolder(file);return '';}
    return shell.openPath(file);
  },
  progress:percent=>{
    if(controlWin&&!controlWin.isDestroyed())controlWin.webContents.send('app-update-progress',percent);
  }
  });
}
ipcMain.handle('open-installer-page', async event => {
  if (!fromControl(event)) return false;
  try {
    await shell.openExternal('https://srdjankotarlic.github.io/protimer/download/');
    return true;
  } catch {
    return false;
  }
});
ipcMain.handle('app-update',(event,action)=>fromControl(event)
  ?(updater??=initializeUpdater()).run(action):{ok:false,code:'CONTROL_ONLY'});
ipcMain.handle('routed-outputs-apply',(event,routes)=>fromControl(event)?routed.apply(routes):{ok:false,code:'CONTROL_ONLY'});
ipcMain.handle('routed-outputs-close',(event,id)=>{
  if(!fromControl(event)||!(id===null||Number.isSafeInteger(id))) return {ok:false};
  routed.close(id===null?null:[id]); return {ok:true};
});
ipcMain.handle('displays', () => displayList());
ipcMain.handle('output-open', () => !!outputWin);
ipcMain.handle('secondary-output-open', (e, displayId) => {
  if (!controlWin || e.sender !== controlWin.webContents) return { ok: false };
  return routed.has(displayId)?{ok:false,code:'ROUTED_OUTPUT_OPEN'}:secondaryOutput.open(displayId);
});
ipcMain.handle('secondary-output-geometry', () => secondaryOutput.geometry());
ipcMain.on('secondary-output-close', e => {
  if (controlWin && e.sender === controlWin.webContents) secondaryOutput.close();
});
ipcMain.on('secondary-output-fullscreen', e => {
  if (controlWin && e.sender === controlWin.webContents) secondaryOutput.toggleFullscreen();
});
ipcMain.handle('network-info', () => networkInfo());
ipcMain.handle('check-local-network', (e, ip) => {
  if (!controlWin || e.sender !== controlWin.webContents || !lanAddresses().some(a => a.ip === ip))
    return { ok: false, error: 'not a local interface' };
  return new Promise(resolve => {
    let settled = false;
    const finish = (ok) => { if (!settled) { settled = true; clearTimeout(timer); resolve({ok,ip,port:serverPort}); } };
    const req = http.get(`http://${ip}:${serverPort}/control-status`, {headers:{'x-pt-token':CMD_TOKEN}}, res => {
      let body = '';
      res.on('data', chunk => { body += chunk; if (body.length > 4096) req.destroy(); });
      res.on('end', () => { try { const data=JSON.parse(body); finish(res.statusCode===200&&data.ok&&data.instance===SERVER_INSTANCE); } catch (_) { finish(false); } });
      res.on('error', () => finish(false));
    });
    const timer = setTimeout(() => { req.destroy(); finish(false); }, 3000);
    req.on('error', () => finish(false));
  });
});

// ---------------- QR KOD + JAVNI LINK (tunel) ----------------
let tunnel = null, tunnelUrl = null, tunnelStarting = false, tunnelProvider = null;
let tunnelStartPromise = null, tunnelGeneration = 0, pendingTunnelProcess = null;
let outputQrState = null;

async function makeQrSvg(text) {
  try {
    const QRCode = require('qrcode');
    return await QRCode.toString(String(text || ''), {
      type: 'svg', margin: 1, color: { dark: '#0b0d11', light: '#ffffff' }
    });
  } catch (err) { return null; }
}
function pushOutputQrState() {
  if (controlWin && !controlWin.isDestroyed())
    controlWin.webContents.send('output-qr-state', outputQrState ? { url: outputQrState.url } : null);
}
ipcMain.handle('qr', async (e, text) => makeQrSvg(text));
ipcMain.handle('show-output-qr', async (e, payload) => {
  try {
    const raw = String(payload && payload.url || '');
    const parsed = new URL(raw);
    if (!['http:', 'https:'].includes(parsed.protocol) || /^\/(?:remote|cmd)(?:\/|$)/i.test(parsed.pathname)) return false;
    const svg = await makeQrSvg(parsed.toString()); if (!svg) return false;
    outputQrState = {
      url: parsed.toString(), svg,
      label: String(payload && payload.label || '').slice(0, 100),
      hint: String(payload && payload.hint || '').slice(0, 160)
    };
    const displayId = Number(payload && payload.displayId);
    const d = screen.getAllDisplays().find(x => x.id === displayId);
    if (!outputWin || outputWin.isDestroyed()) createOutputWindow(d ? d.id : null);
    else {
      if (d) positionOutput(d);
      outputWin.webContents.send('audience-qr', outputQrState);
    }
    pushOutputQrState();
    return true;
  } catch (_) { return false; }
});
ipcMain.on('hide-output-qr', () => {
  outputQrState = null;
  if (outputWin && !outputWin.isDestroyed()) outputWin.webContents.send('audience-qr', null);
  pushOutputQrState();
});

function pushShare() {
  if (controlWin && !controlWin.isDestroyed())
    controlWin.webContents.send('share-info', { url: tunnelUrl, starting: tunnelStarting, provider: tunnelProvider });
}

function executableFile(file) {
  try {
    if (!file || !fs.statSync(file).isFile()) return false;
    if (process.platform !== 'win32') fs.accessSync(file, fs.constants.X_OK);
    return true;
  } catch (e) { return false; }
}

function bundledCloudflared() {
  const name = process.platform === 'win32' ? 'cloudflared.exe' : 'cloudflared';
  if (app.isPackaged) {
    const bundled = path.join(process.resourcesPath, name);
    return executableFile(bundled) ? bundled : null;
  }
  const candidates = [path.join(__dirname, 'vendor',
    process.platform === 'win32' ? 'cloudflared-windows-amd64.exe' : 'cloudflared-darwin-arm64')];
  for (const dir of String(process.env.PATH || '').split(path.delimiter)) {
    if (dir) candidates.push(path.join(dir, name));
  }
  if (process.platform === 'darwin') candidates.push('/opt/homebrew/bin/cloudflared', '/usr/local/bin/cloudflared');
  return candidates.find(executableFile) || null;
}

// Cloudflare Quick Tunnel: bez naloga, nasumičan HTTPS URL. Release paketi nose zvanični,
// potpisani cloudflared binarni fajl; source build koristi lokalnu instalaciju ako postoji.
function startCloudflareTunnel(timeoutMs = 18000) {
  const binary = bundledCloudflared();
  if (!binary) return Promise.resolve(null);
  return new Promise((resolve) => {
    let settled = false, timer = null, output = '', configDir = null;
    let issuedUrl = null, connectionRegistered = false;
    let child = null, configCleaned = false;
    const cleanupConfig = () => {
      if (configCleaned) return;
      configCleaned = true;
      if (configDir) { try { fs.rmSync(configDir, { recursive: true, force: true }); } catch (e) {} }
    };
    const fail = () => {
      if (settled) return;
      console.warn('[share] Cloudflare startup failed: ' + (!issuedUrl ? 'no URL issued' : !connectionRegistered ? 'edge connection not registered' : 'process stopped'));
      settled = true;
      clearTimeout(timer);
      if (pendingTunnelProcess === child) pendingTunnelProcess = null;
      try { if (child && child.close) child.close(); } catch (e) {}
      cleanupConfig();
      resolve(null);
    };
    try {
      configDir = fs.mkdtempSync(path.join(app.getPath('temp'), 'protimer-cloudflared-'));
      const configPath = path.join(configDir, 'config.yml');
      fs.writeFileSync(configPath, 'loglevel: info\n', { mode: 0o600, flag: 'wx' });
      const childEnv = { ...process.env };
      for (const key of Object.keys(childEnv)) {
        if (/^TUNNEL_/i.test(key) || key === 'NO_TLS_VERIFY') delete childEnv[key];
      }
      child = spawn(binary, [
        'tunnel', '--config', configPath, '--url', `http://127.0.0.1:${serverPort}`,
        '--no-autoupdate', '--loglevel', 'info'
      ], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, env: childEnv });
      child.close = () => {
        if (child.exitCode !== null || child.signalCode !== null) return;
        try { child.kill(); } catch (e) {}
        const killTimer = setTimeout(() => {
          if (child.exitCode === null && child.signalCode === null) { try { child.kill('SIGKILL'); } catch (e) {} }
        }, 1500);
        if (killTimer.unref) killTimer.unref();
      };
      pendingTunnelProcess = child;
    } catch (e) { fail(); return; }
    const inspect = (chunk) => {
      output = (output + String(chunk || '')).slice(-16000);
      const match = output.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com\b/i);
      if (match) issuedUrl = match[0];
      if (/Registered tunnel connection/i.test(output)) connectionRegistered = true;
      // cloudflared objavi URL pre nego što edge veza i DNS ruta budu spremni. Čekanje na
      // registraciju sprečava prerani ENOTFOUND da ostane u Electron-ovom DNS cache-u.
      if (!issuedUrl || !connectionRegistered || settled) return;
      settled = true;
      clearTimeout(timer);
      if (pendingTunnelProcess === child) pendingTunnelProcess = null;
      child.url = issuedUrl;
      child.provider = 'cloudflare';
      resolve(child);
    };
    child.stdout.on('data', inspect);
    child.stderr.on('data', inspect);
    child.once('error', fail);
    child.once('close', () => { cleanupConfig(); if (!settled) fail(); });
    timer = setTimeout(fail, Math.max(1000, timeoutMs));
  });
}

async function startLocalTunnel(timeoutMs = 15000) {
  const localtunnel = require('localtunnel');
  return await new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => { settled = true; reject(new Error('fallback tunnel timeout')); }, Math.max(1000, timeoutMs));
    localtunnel({ port: serverPort }).then((fallback) => {
      if (settled) { closeTunnel(fallback); return; }
      settled = true; clearTimeout(timer);
      fallback.provider = 'localtunnel'; resolve(fallback);
    }).catch((error) => {
      if (settled) return;
      settled = true; clearTimeout(timer); reject(error);
    });
  });
}

function validTunnelURL(candidate) {
  try {
    const u = new URL(candidate && candidate.url);
    if (u.protocol !== 'https:' || u.username || u.password || u.port || u.pathname !== '/' || u.search || u.hash) return false;
    if (candidate.provider === 'cloudflare') return /^[a-z0-9-]+\.trycloudflare\.com$/i.test(u.hostname);
    if (candidate.provider === 'localtunnel') return /^[a-z0-9-]+\.loca\.lt$/i.test(u.hostname);
  } catch (e) {}
  return false;
}

function tunnelTimeOK(baseUrl, timeoutMs = 3500) {
  return probeTunnel(new URL('/time', baseUrl), timeoutMs, value =>
    value.instance === SERVER_INSTANCE && Number.isFinite(value.now) && Math.abs(Date.now() - value.now) < 60000);
}

function tunnelTransportOK(baseUrl, timeoutMs = 3500) {
  return probeTunnel(new URL(`/transport-probe?instance=${encodeURIComponent(SERVER_INSTANCE)}`, baseUrl), timeoutMs,
    value => value.ok === true && value.instance === SERVER_INSTANCE);
}

async function probeTunnel(url, timeoutMs, validate) {
  // Use the same Chromium networking stack as the remote/browser, including the
  // computer's proxy and DNS settings. Raw UDP DNS probes can be blocked on macOS
  // independently of web access and must not gate an otherwise usable HTTPS link.
  const aborter = new AbortController();
  const timer = setTimeout(() => aborter.abort(), timeoutMs);
  try {
    const response = await net.fetch(url.toString(), { signal: aborter.signal, cache: 'no-store', redirect: 'error',
      headers: { 'User-Agent': 'ProTimer tunnel check', 'bypass-tunnel-reminder': 'true' } });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    let body = '';
    const decoder = new TextDecoder();
    for await (const chunk of response.body) {
      body += decoder.decode(chunk, {stream:true});
      if (body.length > 4096) { aborter.abort(); return false; }
    }
    const value = JSON.parse(body + decoder.decode());
    return !!value && validate(value);
  } catch (error) { console.warn('[share] HTTPS probe: ' + (error.code || error.message)); return false; }
  finally { clearTimeout(timer); }
}

async function waitForTunnel(baseUrl, totalMs = 30000, generation = tunnelGeneration) {
  return waitForTunnelReady({ url: baseUrl, totalMs,
    isCurrent: () => generation === tunnelGeneration,
    probeTime: tunnelTimeOK, probeTransport: tunnelTransportOK });
}

function closeTunnel(candidate) {
  try { if (candidate && candidate.close) candidate.close(); } catch (e) {}
}

function observeTunnel(candidate, generation) {
  const failed = () => {
    if (generation !== tunnelGeneration || tunnel !== candidate) return;
    tunnelGeneration++;
    tunnel = null; tunnelUrl = null; tunnelProvider = null; tunnelStarting = false;
    pushShare();
  };
  candidate.on('close', failed);
  candidate.on('error', () => { closeTunnel(candidate); failed(); });
}

async function activateTunnel(candidate, generation, deadline) {
  if (!candidate || generation !== tunnelGeneration || !validTunnelURL(candidate)) {
    closeTunnel(candidate);
    return null;
  }
  tunnel = candidate;
  tunnelProvider = candidate.provider;
  const remaining = Math.max(0, deadline - Date.now());
  const healthy = remaining >= 1000 && await waitForTunnel(candidate.url, Math.min(30000, remaining), generation);
  if (generation !== tunnelGeneration || tunnel !== candidate) {
    closeTunnel(candidate);
    return null;
  }
  if (!healthy) {
    tunnel = null; tunnelProvider = null;
    closeTunnel(candidate);
    return null;
  }
  observeTunnel(candidate, generation);
  return candidate;
}

async function beginShare() {
  const generation = ++tunnelGeneration;
  const deadline = Date.now() + 90000;
  tunnelStarting = true; pushShare();
  try {
    let candidate = null;
    // Quick Tunnel ruta ponekad ostane neupotrebljiva iako je URL već izdat.
    // Probaj još jednu potpuno novu Cloudflare rutu pre sporijeg fallback provajdera.
    for (let attempt = 0; attempt < 2 && !candidate; attempt++) {
      if (generation !== tunnelGeneration) return { error: 'cancelled' };
      const remaining = deadline - Date.now();
      if (remaining < 1000) break;
      candidate = await startCloudflareTunnel(Math.min(18000, remaining));
      if (generation !== tunnelGeneration) { closeTunnel(candidate); return { error: 'cancelled' }; }
      candidate = await activateTunnel(candidate, generation, deadline);
    }
    if (!candidate && generation === tunnelGeneration && deadline - Date.now() >= 1000) {
      const fallback = await startLocalTunnel(Math.min(15000, deadline - Date.now()));
      if (generation !== tunnelGeneration) { closeTunnel(fallback); return { error: 'cancelled' }; }
      candidate = await activateTunnel(fallback, generation, deadline);
    }
    if (!candidate || generation !== tunnelGeneration || tunnel !== candidate) throw new Error('public link unavailable');
    tunnelUrl = candidate.url;
    tunnelStarting = false; pushShare();
    return { url: tunnelUrl, provider: tunnelProvider };
  } catch (err) {
    if (generation === tunnelGeneration) {
      closeTunnel(tunnel);
      tunnel = null; tunnelUrl = null; tunnelProvider = null; tunnelStarting = false; pushShare();
    }
    return { error: (err && err.message) || 'fail' };
  }
}

ipcMain.handle('share-start', () => {
  if (tunnel && tunnelUrl) return { url: tunnelUrl, provider: tunnelProvider };
  if (tunnelStartPromise) return tunnelStartPromise;
  const pending = beginShare();
  tunnelStartPromise = pending;
  pending.then(() => { if (tunnelStartPromise === pending) tunnelStartPromise = null; },
    () => { if (tunnelStartPromise === pending) tunnelStartPromise = null; });
  return pending;
});
ipcMain.handle('share-stop', () => {
  tunnelGeneration++;
  const current = tunnel;
  if (pendingTunnelProcess) { closeTunnel(pendingTunnelProcess); pendingTunnelProcess = null; }
  tunnelStartPromise = null;
  tunnel = null; tunnelUrl = null; tunnelProvider = null; tunnelStarting = false; pushShare();
  closeTunnel(current);
  return true;
});
ipcMain.handle('share-info', () => ({ url: tunnelUrl, starting: tunnelStarting, provider: tunnelProvider }));
app.on('before-quit', () => {
  updater?.stop();
  deckHost?.close();
  tunnelGeneration++;
  if (pendingTunnelProcess) { closeTunnel(pendingTunnelProcess); pendingTunnelProcess = null; }
  closeTunnel(tunnel);
  tunnel = null;
});

// ---------------- PROMO: snimanje demo kadrova izlaznog ekrana ----------------
function runPromo() {
  const demo = {
    mode:'countdown', running:false, durationMs:10000, remMs:10000, endAt:0, startAt:0, elapsedMs:0,
    yellowSec:5, redSec:2, overtime:true, useWarnColors:true, warnYellow:'#ffc23a', warnRed:'#ff4540', flashZero:true,
    bgColor:'#0b0d11', fgColor:'#ffffff', text:'', message:{ text:'', flash:false }, blackout:false,
    showProgress:true, transparent:false, lang:'en', showNowNext:true, currentCue:0,
    cues:[ { name:'Keynote — Dr. Maya Chen', durationMs:10000, note:'', color:'#3fb950' },
           { name:'Q&A Panel', durationMs:1200000, note:'', color:'#4493f8' } ]
  };
  const pw = new BrowserWindow({
    width:1280, height:720, show:true, frame:false, backgroundColor:'#0b0d11',
    webPreferences:{ preload: path.join(__dirname,'preload.js'), contextIsolation:true, nodeIntegration:false }
  });
  pw.loadFile('output.html');
  pw.webContents.on('did-finish-load', async () => {
    const dir='/tmp/promo';
    try { fs.rmSync(dir,{recursive:true,force:true}); } catch(e){}
    fs.mkdirSync(dir,{recursive:true});
    // potpuno sakrij overlay kontrole (#ui) za snimak — bulletproof
    await pw.webContents.executeJavaScript("var u=document.getElementById('ui'); if(u){u.style.display='none';} document.body.classList.add('idle');").catch(()=>{});
    await new Promise(r=>setTimeout(r,150));
    demo.running = true; demo.endAt = Date.now() + demo.durationMs;
    pw.webContents.send('state', demo);
    const total = 60, interval = 200;
    for (let i=0;i<total;i++){
      await new Promise(r=>setTimeout(r, interval));
      if (i===36){ demo.message = { text:'WRAP UP', flash:false }; pw.webContents.send('state', demo); }
      const img = await pw.webContents.capturePage();
      fs.writeFileSync(`${dir}/frame_${String(i).padStart(4,'0')}.png`, img.toPNG());
    }
    console.log('PROMO_DONE frames=' + total);
    app.exit(0);
  });
  setTimeout(()=>{ console.error('PROMO_TIMEOUT'); app.exit(1); }, 30000);
}

// ---------------- START ----------------
app.whenReady().then(() => {
  if (process.argv.includes('--promo')) { runPromo(); return; }
  if (process.argv.includes('--banner')) {
    const bw = new BrowserWindow({ width:1200, height:630, useContentSize:true, frame:false, show:false, webPreferences:{ contextIsolation:true } });
    bw.loadFile('build/banner.html');
    bw.webContents.on('did-finish-load', async () => {
      await new Promise(r=>setTimeout(r,400));
      fs.writeFileSync('/tmp/og-banner.png', (await bw.webContents.capturePage()).toPNG());
      console.log('BANNER_DONE'); app.exit(0);
    });
    setTimeout(()=>{ console.error('BANNER_TIMEOUT'); app.exit(1); }, 15000);
    return;
  }
  startServer(7878);
  startOSC(7879);
  createControlWindow();
  powerMonitor.on('suspend', () => { if (controlWin && !controlWin.isDestroyed()) controlWin.webContents.send('clock-power', 'suspend'); });
  powerMonitor.on('resume', () => { if (controlWin && !controlWin.isDestroyed()) controlWin.webContents.send('clock-power', 'resume'); });
  deckHost = require('./deck-host')({ getControl: () => controlWin, smoke: SMOKE, outputCommand: async function outputCommand(payload) {
    if (payload.action === 'live' || payload.action === 'liveCheck') {
      const plan = livePlan(lastState, payload, screen.getAllDisplays());
      if (!plan.ok) return plan;
      if (payload.action === 'liveCheck') return plan;
      // AppKit cannot safely start two native Spaces transitions concurrently.
      for (const output of plan.outputs) {
        const result = await outputCommand({...output,action:'open'});
        if (!result.ok) return result;
      }
      for (const role of plan.close) {
        const result = await outputCommand({role,action:'close'});
        if (!result.ok) return result;
      }
      return {ok:true,view:payload.view,outputs:plan.outputs};
    }
    const role = payload.role === 'secondary' ? 'secondary' : 'primary';
    if (!['open', 'close', 'toggle', 'fullscreen'].includes(payload.action)) return { ok: false, code: 'INVALID_OUTPUT_ACTION' };
    if (role === 'secondary' && !TimerTools.separateOutputs(lastState)) return { ok: false, code: 'SEPARATE_OUTPUT_REQUIRED', message: 'Enable two timers and separate outputs in Control first.' };
    const current = () => role === 'secondary' ? secondaryOutput.getWindow() : outputWin;
    const win = current(), exists = win && !win.isDestroyed();
    if (payload.action === 'close' || (payload.action === 'toggle' && exists)) {
      if (exists) { win.close(); const until=Date.now()+2500; while(!win.isDestroyed()&&Date.now()<until)await new Promise(r=>setTimeout(r,25)); }
      return { ok: !current() || current().isDestroyed() };
    }
    if (payload.action === 'fullscreen') {
      if (!exists) return { ok: false, code: 'OUTPUT_CLOSED', message: 'Open the output first.' };
      const wanted = !isFullscreen(win);
      if (role === 'secondary') secondaryOutput.toggleFullscreen(); else setOutputFullscreen(win, wanted);
      const until = Date.now() + 2500;
      while (!win.isDestroyed() && isFullscreen(win) !== wanted && Date.now() < until) await new Promise(r => setTimeout(r, 40));
      return { ok: !win.isDestroyed() && isFullscreen(win) === wanted };
    }
    const display = screen.getAllDisplays().find(d => d.id === payload.displayId);
    if (!display) return { ok: false, code: 'DISPLAY_NOT_CONNECTED', message: 'Select a connected display in Control.' };
    if (routed.has(display.id)) return {ok:false,code:'ROUTED_OUTPUT_OPEN',message:'Close the routed output on this display in Control first.'};
    if (role === 'secondary') secondaryOutput.open(display.id,payload.presentation); else createOutputWindow(display.id,payload.presentation);
    const settled = () => role === 'secondary' ? secondaryOutput.settled() : outputReady && outputPlaced && outputPlacing === null;
    const applied = () => {
      const opened = current();
      return !!opened && !opened.isDestroyed() && opened.isVisible() && settled() &&
        screen.getDisplayMatching(opened.getBounds()).id === display.id &&
        (payload.presentation !== 'fullscreen' || isFullscreen(opened)) &&
        (payload.presentation !== 'window' || !isFullscreen(opened));
    };
    const until = Date.now() + 7500;
    while (!applied() && Date.now() < until) await new Promise(r => setTimeout(r, 40));
    if (SMOKE && !applied()) {
      const opened=current();
      console.log('DECK_OUTPUT_DIAGNOSTIC',JSON.stringify({role,presentation:payload.presentation,target:display.id,visible:opened?.isVisible(),settled:settled(),bounds:opened?.getBounds(),actualDisplay:opened&&screen.getDisplayMatching(opened.getBounds()).id,fullscreen:opened?.isFullScreen(),ready:outputReady,placed:outputPlaced,placing:outputPlacing}));
    }
    return applied() ? {ok:true} : {ok:false,code:'OUTPUT_NOT_APPLIED',message:'The output did not confirm its selected screen and mode.'};
  } });

  // Live-safe startup: restored settings must never put a window on the audience
  // display. Only an explicit output action from Control may create that window.

  screen.on('display-added', (e, newDisplay) => {
    pushDisplays();
    if (!routed.has(newDisplay.id)&&!TimerTools.separateOutputs(lastState) && outputWin && !outputWin.isDestroyed()) positionOutput(newDisplay);
  });
  screen.on('display-removed', (e, removedDisplay) => {
    secondaryOutput.displaysChanged();
    routed.update();
    if (TimerTools.separateOutputs(lastState)) {
      if (outputWin && outputTargetId === removedDisplay.id) outputWin.close();
      pushDisplays();
      return;
    }
    pushDisplays();
    if (outputWin && !outputWin.isDestroyed() && screen.getAllDisplays().length === 1)
      positionOutput(screen.getAllDisplays()[0]);
  });
  screen.on('display-metrics-changed', (_event, display, metrics) => {
    if (outputPlaced) OutputQuality.reflowGridForDisplay({ win: outputWin, display, metrics,
      state: lastState, targetId: outputTargetId, placing: outputPlacing !== null,
      beforeMove: () => { ++outputPlacementVersion; } });
    secondaryOutput.displayMetricsChanged(display, metrics);
    routed.update();
    pushOutputGeometry();
    pushDisplays();
  });

  if (SMOKE) {
    const waitLoad = w => new Promise(res => {
      if (w && !w.webContents.isLoading()) return res();
      w.webContents.once('did-finish-load', res);
    });
    const waitOutput = () => new Promise(res => {
      const t = setInterval(() => { if (outputWin) { clearInterval(t); res(outputWin); } }, 50);
    });
    const waitWindowEvent = (win, event, timeout = 6000) => new Promise(res => {
      let timer = null, poll = null, seenEvent = false;
      const done = ok => {
        if (timer) clearTimeout(timer);
        if (poll) clearInterval(poll);
        win.removeListener(event, onEvent);
        res(ok);
      };
      // Native events can precede the BrowserWindow flag/resizability update.
      // Assert the completed transition, not the state inside the event turn.
      const probe = () => {
        if (win.isDestroyed()) { done(false); return; }
        const entering = event === 'enter-full-screen';
        if (seenEvent && win.isFullScreen() === entering && (entering || win.isResizable())) done(true);
      };
      const onEvent = () => { seenEvent = true; setImmediate(probe); };
      win.once(event, onEvent);
      poll = setInterval(probe, 25);
      timer = setTimeout(() => {
        console.log('SMOKE_FULLSCREEN_TIMEOUT', { event, seenEvent, destroyed:win.isDestroyed(),
          fullscreen:!win.isDestroyed()&&win.isFullScreen(),resizable:!win.isDestroyed()&&win.isResizable() });
        done(false);
      }, timeout);
    });
    (async () => {
      try {
        const smokeFailures = [];
        const check = (name, ok) => { if (!ok) smokeFailures.push(name); return !!ok; };
        await waitLoad(controlWin);
        if(process.argv.includes('--rundown-only')){
          await require('./scripts/smoke-rundown')({controlWin});
          console.log('SMOKE_OK'); app.exit(0); return;
        }
        if(process.argv.includes('--audience-routes-only')){
          await require('./scripts/smoke-audience-routes')({controlWin,screen});
          console.log('SMOKE_OK'); app.exit(0); return;
        }
        if(process.argv.includes('--audience-visibility-only')){
          await require('./scripts/smoke-audience-visibility')({controlWin,getOutput:()=>outputWin,getSecondary:secondaryOutput.getWindow,screen,serverPort});
          console.log('SMOKE_OK'); app.exit(0); return;
        }
        if(process.argv.includes('--timer-controls-only')){
          await require('./scripts/smoke-timer-controls')({controlWin,getOutput:()=>outputWin,screen,serverPort,token:CMD_TOKEN});
          console.log('SMOKE_OK'); app.exit(0); return;
        }
        if(process.argv.includes('--free-layout-only')){
          await require('./scripts/smoke-free-layout')({controlWin,getOutput:()=>outputWin,screen,serverPort});
          console.log('SMOKE_OK'); app.exit(0); return;
        }
        if(process.argv.includes('--overlay-only')){
          await require('./scripts/smoke-output-layer')({controlWin,getOutput:()=>outputWin,getSecondary:secondaryOutput.getWindow,screen});
          console.log('SMOKE_OK'); app.exit(0);return;
        }
        if(process.argv.includes('--quality-only')){
          await require('./scripts/smoke-output-quality')({controlWin,getOutput:()=>outputWin,getSecondary:secondaryOutput.getWindow,screen});
          console.log('SMOKE_OK'); app.exit(0);return;
        }
        if(process.argv.includes('--alerts-only')){
          await require('./scripts/smoke-alerts')({controlWin,getOutput:()=>outputWin,getSecondary:secondaryOutput.getWindow,displayId:screen.getPrimaryDisplay().id});
          app.exit(0);return;
        }
        if(process.argv.includes('--deck-only')){
          await require('./scripts/smoke-deck')({controlWin,deckHost,getOutput:()=>outputWin,getSecondary:secondaryOutput.getWindow});
          app.exit(0);return;
        }
        await require('./scripts/smoke-startup')({ app, BrowserWindow, screen, controlWin, getOutput: () => outputWin, waitLoad });
        const ow = await waitOutput();
        await waitLoad(ow);
        // opcioni jezik + demo rundown za snimke: --ui-lang=en --demo
        const langArg = (process.argv.find(a => a.startsWith('--ui-lang=')) || '').split('=')[1];
        const demo = process.argv.includes('--demo');
        if (langArg || demo) {
          const now = new Date(); const hhmm = String(now.getHours()).padStart(2,'0')+':'+String(now.getMinutes()).padStart(2,'0');
          const seed = demo ? `
            localStorage.setItem('pt_cues', JSON.stringify([
              {name:'Pre-show Countdown', durationMs:600000, note:'Music plays, holding slide', color:'#3fb950'},
              {name:'Welcome', durationMs:600000, note:'Emma Thompson', color:'#4493f8'},
              {name:'Session 1', durationMs:3000000, note:'Liam Carter, Sophia Patel', color:'#d9a441'},
              {name:'Lunch break', durationMs:3600000, note:'Lunch in the lobby', color:'#a371f7'}
            ]));
            var st=JSON.parse(localStorage.getItem('pt_settings')||'{}'); st.showStart='${hhmm}'; st.showNowNext=true; st.showProgress=true; localStorage.setItem('pt_settings', JSON.stringify(st));` : '';
          await controlWin.webContents.executeJavaScript(`localStorage.setItem('pt_lang','${langArg||'en'}'); ${seed} location.reload();`);
          await waitLoad(controlWin);
          if (demo) { await new Promise(r=>setTimeout(r,500)); await controlWin.webContents.executeJavaScript(`loadCue(0,false); startPause();`); }
        }
        await new Promise(r => setTimeout(r, 1800));
        fs.writeFileSync('/tmp/protimer_ctl.png', (await controlWin.webContents.capturePage()).toPNG());
        fs.writeFileSync('/tmp/protimer_out.png', (await ow.webContents.capturePage()).toPNG());
        // UI ugovor: uklonjene su samo tražene kontrole, a svi stari operaterski paneli ostaju.
        let uiContractOK=false, uiContractStr='?';
        try{
          uiContractStr=await controlWin.webContents.executeJavaScript(`(function(){
            var removed=['btnCueImport','btnCueExport','cueFile','btnTarget'].every(function(id){return !document.getElementById(id);});
            var kept=['preview','btnStart','btnReset','btnBlackout','durTrigger','chips','bgColor','fgColor','chkWarn','warnYellow','warnRed','chkTransparent','textInput','chkTextOnly','btnTextClear','chkGrid','gridSizes','gridSel','yellowInput','redInput','chkFlash','chkSound','chkOver','chkProg','msgInput','chkMsgFlash','btnMsgSend','btnMsgClear','cueList','cueName','cueDurationTrigger','cueNote','cueColors','chkAuto','chkNowNext','btnRundownStart','btnGo','showStartInput','displaySel','btnOpenOut','btnFs','btnCloseOut','chkFit','chkOnTop','netUrl','netRemote','netBackstage','netApi','btnShare'].every(function(id){var el=document.getElementById(id);return !!el&&el.isConnected;});
            var ids=Array.from(document.querySelectorAll('[id]')).map(function(el){return el.id;});
            var unique=(new Set(ids)).size===ids.length, grid=document.querySelectorAll('#gridSel .gc').length===S.gridSize*S.gridSize;
            var card=document.querySelector('.cuewrap').getBoundingClientRect(), start=document.getElementById('btnRundownStart').getBoundingClientRect();
            var prominent=start.width>card.width*.8&&start.height>=38;
            var sr=Object.keys(I18N.sr).sort(),en=Object.keys(I18N.en).sort();
            var refs=Array.from(document.querySelectorAll('[data-i18n],[data-i18n-html],[data-i18n-ph],[data-i18n-title]')).flatMap(function(el){return [el.dataset.i18n,el.dataset.i18nHtml,el.dataset.i18nPh,el.dataset.i18nTitle].filter(Boolean);});
            var i18n=JSON.stringify(sr)===JSON.stringify(en)&&refs.every(function(k){return k in I18N.sr&&k in I18N.en;});
            return JSON.stringify({removed:removed,kept:kept,unique:unique,grid:grid,prominent:prominent,i18n:i18n});
          })()`);
          const value=JSON.parse(uiContractStr); uiContractOK=Object.values(value).every(Boolean);
        }catch(e){uiContractStr='ERR '+e;}
        console.log('UI_CONTRACT_OK='+uiContractOK+' '+uiContractStr);
        check('UI_CONTRACT_OK',uiContractOK);
        const disclosure=await controlWin.webContents.executeJavaScript(`(()=>{
          const panels=['messagePanel','audienceRoutingPanel','outputLayoutPanel','zeroAlertsPanel','networkPanel'].map($);
          const folded=panels.every(panel=>panel?.tagName==='DETAILS'&&!panel.open);
          const live=['btnStart','btnOpenOut','btnRundownStart'].every(id=>$(id).checkVisibility());
          $('msgInput').focus();
          const hidden=document.activeElement!==$('msgInput');
          const layout=$('outputLayoutPanel');
          layout.firstElementChild.click();
          const toggled=layout.open&&!$('gridPanel').open&&$('outputWidth').checkVisibility();
          layout.firstElementChild.click();
          document.activeElement.blur();
          document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'m',bubbles:true,cancelable:true}));
          const focused=$('messagePanel').open&&document.activeElement===$('msgInput');
          $('msgInput').blur();$('messagePanel').open=false;
          document.querySelector('.main').scrollTop=0;
          return {folded,live,hidden,toggled,focused,closed:!layout.open};
        })()`);
        const disclosureOK=Object.values(disclosure).every(Boolean);
        console.log('CONTROL_DISCLOSURES_OK='+disclosureOK+' '+JSON.stringify(disclosure));
        check('CONTROL_DISCLOSURES_OK',disclosureOK);
        // Deklarisana minimalna širina kontrole ne sme da odseče topbar ili napravi horizontalni overflow.
        let controlResponsiveOK=false,controlResponsiveStr='?';
        try{
          const originalBounds=controlWin.getBounds(); controlWin.setSize(820,480); await new Promise(r=>setTimeout(r,350));
          controlResponsiveStr=await controlWin.webContents.executeJavaScript(`(function(){
            var top=document.querySelector('.topbar'),main=document.querySelector('.main'),target=document.querySelector('.target-control'),transport=document.querySelector('.transport');
            var visible=Array.from(top.children).filter(function(el){return getComputedStyle(el).display!=='none';});
            var clipped=visible.some(function(el){var r=el.getBoundingClientRect();return r.left<-1||r.right>innerWidth+1;});
            var tr=target.getBoundingClientRect(),label=target.querySelector('.lbl').getBoundingClientRect(),input=target.querySelector('input').getBoundingClientRect();
            var transportRect=transport.getBoundingClientRect(),transportClipped=Array.from(transport.children).some(function(el){var r=el.getBoundingClientRect();return r.left<transportRect.left-1||r.right>transportRect.right+1;});
            return JSON.stringify({innerWidth:innerWidth,topHeight:Math.round(top.getBoundingClientRect().height),clipped:clipped,
              mainOverflow:main.scrollWidth>main.clientWidth+1,
              transportClipped:transportClipped,
              targetTogether:Math.abs((label.top+label.height/2)-(input.top+input.height/2))<3&&tr.right<=innerWidth+1});
          })()`);
          fs.writeFileSync('/tmp/protimer_ctl_min.png', (await controlWin.webContents.capturePage()).toPNG());
          const value=JSON.parse(controlResponsiveStr);
          controlResponsiveOK=value.innerWidth>=800&&!value.clipped&&!value.mainOverflow&&!value.transportClipped&&value.targetTogether;
          controlWin.setBounds(originalBounds); await new Promise(r=>setTimeout(r,200));
        }catch(e){controlResponsiveStr='ERR '+e;}
        console.log('CONTROL_RESPONSIVE_OK='+controlResponsiveOK+' '+controlResponsiveStr);
        check('CONTROL_RESPONSIVE_OK',controlResponsiveOK);
        // snimak backstage stranice (učita živi /backstage preko servera)
        if (demo) {
          const bw = new BrowserWindow({ width:1280, height:720, show:false, backgroundColor:'#0a0c10',
            webPreferences:{ contextIsolation:true } });
          await bw.loadURL(`http://127.0.0.1:${serverPort}/backstage`);
          await new Promise(r=>setTimeout(r,1600));
          fs.writeFileSync('/tmp/protimer_backstage.png', (await bw.webContents.capturePage()).toPNG());
          bw.destroy();
        }
        // test mrežnog izlaza: HTML stranica
        const got = await new Promise((resolve) => {
          http.get(`http://127.0.0.1:${serverPort}/`, r => {
            let d = ''; r.on('data', c => d += c); r.on('end', () => resolve(d.includes('ProTimer')));
          }).on('error', () => resolve(false));
        });
        console.log('SERVER_OK=' + got + ' PORT=' + serverPort);
        check('SERVER_OK', got);
        const timeProbe = await new Promise((resolve) => {
          const started = Date.now();
          http.get(`http://127.0.0.1:${serverPort}/time`, res => {
            let body=''; res.on('data',c=>body+=c); res.on('end',()=>{
              let parsed=null; try { parsed=JSON.parse(body); } catch (e) {}
              const received=Date.now();
              resolve({ status:res.statusCode, now:parsed&&parsed.now, instance:parsed&&parsed.instance,
                offset:parsed&&parsed.now-(started+received)/2 });
            });
          }).on('error',()=>resolve({status:0,now:null,offset:null}));
        });
        const timeOK = timeProbe.status===200 && Number.isFinite(timeProbe.now)
          && timeProbe.instance===SERVER_INSTANCE && Math.abs(timeProbe.offset)<1000;
        console.log('TIME_SYNC_ENDPOINT_OK=' + timeOK + ` offset=${timeProbe.offset}`);
        check('TIME_SYNC_ENDPOINT_OK', timeOK);
        const transportProbe=await new Promise(resolve=>{
          const started=Date.now();
          http.get(`http://127.0.0.1:${serverPort}/transport-probe?instance=${SERVER_INSTANCE}`,res=>{
            let body='';res.on('data',c=>body+=c);res.on('end',()=>{
              let value=null;try{value=JSON.parse(body);}catch(e){}
              resolve({status:res.statusCode,ms:Date.now()-started,value});
            });
          }).on('error',()=>resolve({status:0,ms:9999,value:null}));
        });
        const badTransportStatus=await new Promise(resolve=>{
          http.get(`http://127.0.0.1:${serverPort}/transport-probe?instance=wrong`,res=>{res.resume();resolve(res.statusCode);})
            .on('error',()=>resolve(0));
        });
        const transportProbeOK=transportProbe.status===200&&transportProbe.value&&transportProbe.value.ok===true
          &&transportProbe.value.instance===SERVER_INSTANCE&&transportProbe.ms>=200&&transportProbe.ms<1500&&badTransportStatus===404;
        console.log('TRANSPORT_PROBE_OK='+transportProbeOK+` ms=${transportProbe.ms} bad=${badTransportStatus}`);
        check('TRANSPORT_PROBE_OK',transportProbeOK);
        // test SSE: da li /events isporučuje trenutno stanje (lanac kontroler→main→OBS)
        const readState = () => new Promise((resolve) => {
          const r = http.get(`http://127.0.0.1:${serverPort}/events`, res => {
            let buf = '';
            res.on('data', c => {
              buf += c;
              const m = buf.match(/data: (\{.*\})/);
              if (m) { r.destroy(); try { resolve(JSON.parse(m[1])); } catch (e) { resolve(null); } }
            });
          });
          r.on('error', () => resolve(null));
          setTimeout(() => { r.destroy(); resolve(null); }, 3000);
        });
        const probeSSE = () => new Promise((resolve) => {
          const started=Date.now();
          const r=http.get(`http://127.0.0.1:${serverPort}/events`,res=>{
            let buf='';
            res.on('data',c=>{
              buf+=c;
              const m=buf.match(/data: (\{.*\})/);
              if(m){
                r.destroy();
                let state=null; try{ state=JSON.parse(m[1]); }catch(e){}
                resolve({state,headers:res.headers,initialMs:Date.now()-started});
              }
            });
          });
          r.on('error',()=>resolve({state:null,headers:{},initialMs:9999}));
          setTimeout(()=>{r.destroy();resolve({state:null,headers:{},initialMs:9999});},3000);
        });
        const postCmd = (obj) => new Promise((resolve) => {
          const data = JSON.stringify(obj);
          const r = http.request(`http://127.0.0.1:${serverPort}/cmd`,
            { method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data), 'x-pt-token': CMD_TOKEN } },
            res => { let d=''; res.on('data',c=>d+=c); res.on('end',()=>resolve(d)); });
          r.on('error', () => resolve(null)); r.write(data); r.end();
        });
        const readPoll = (since, timeoutMs=3000) => new Promise((resolve) => {
          let settled=false, timer=null;
          const done=value=>{ if(settled)return; settled=true; clearTimeout(timer); resolve(value); };
          const r=http.get(`http://127.0.0.1:${serverPort}/poll?since=${encodeURIComponent(since)}`,res=>{
            let body=''; res.on('data',c=>body+=c); res.on('end',()=>{
              let value=null; try{ value=JSON.parse(body); }catch(e){}
              done(value);
            });
          });
          r.on('error',()=>done(null));
          timer=setTimeout(()=>{ r.destroy(); done(null); },timeoutMs);
        });
        const sseProbe = await probeSSE();
        const sse = sseProbe.state;
        const sseOK = !!(sse && sse.mode === 'countdown' && sse.durationMs > 0);
        const cacheHeader=String(sseProbe.headers['cache-control']||'');
        const sseHeadersOK = /text\/event-stream/.test(String(sseProbe.headers['content-type']||''))
          && cacheHeader.includes('no-transform') && sseProbe.headers['x-accel-buffering']==='no'
          && sseProbe.initialMs<1000;
        console.log('SSE_OK=' + sseOK + ' SSE_MODE=' + (sse && sse.mode));
        console.log('SSE_HEADERS_OK=' + sseHeadersOK + ` initialMs=${sseProbe.initialMs}`);
        check('SSE_OK', sseOK); check('SSE_HEADERS_OK', sseHeadersOK);

        // HTTPS fallback: zahtev mora ostati otvoren i završiti se čim se stanje promeni.
        const pollInitial=await readPoll(-1);
        const pollStarted=Date.now();
        const pollChangedPromise=readPoll(pollInitial&&pollInitial.version,3000);
        await new Promise(r=>setTimeout(r,100));
        await postCmd({ type: 'setDuration', value: 300000 });
        const pollChanged=await pollChangedPromise;
        const pollMs=Date.now()-pollStarted;
        const longPollOK=!!(pollInitial&&pollChanged&&pollChanged.version>pollInitial.version
          &&pollChanged.state&&pollChanged.state.durationMs===300000&&pollMs<2000);
        console.log('LONG_POLL_OK='+longPollOK+` ms=${pollMs} version=${pollInitial&&pollInitial.version}→${pollChanged&&pollChanged.version}`);
        check('LONG_POLL_OK',longPollOK);

        // test daljinskog: /remote stranica + POST komanda menja stanje
        const remotePage = await new Promise((resolve) => {
          http.get(`http://127.0.0.1:${serverPort}/remote`, r => { let d=''; r.on('data',c=>d+=c); r.on('end',()=>resolve(d.includes('Daljinski'))); }).on('error',()=>resolve(false));
        });
        await new Promise(r => setTimeout(r, 400));
        const after = await readState();
        const remoteCmdOK=!!(after&&after.durationMs===300000);
        console.log('REMOTE_PAGE_OK=' + remotePage + ' REMOTE_CMD_OK=' + remoteCmdOK);
        check('REMOTE_PAGE_OK',remotePage); check('REMOTE_CMD_OK',remoteCmdOK);
        // bezbednost: /cmd BEZ tokena mora biti odbijen (403)
        const noTokStatus = await new Promise((resolve) => {
          const data = JSON.stringify({ type: 'reset' });
          const r = http.request(`http://127.0.0.1:${serverPort}/cmd`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } }, res => resolve(res.statusCode));
          r.on('error', () => resolve(0)); r.write(data); r.end();
        });
        console.log('CMD_TOKEN_GUARD_OK=' + (noTokStatus === 403));
        check('CMD_TOKEN_GUARD_OK',noTokStatus===403);
        // HTTP GET API (Stream Deck / Companion): GET /cmd?type=…&t=token menja stanje
        const getStatus = (u) => new Promise((resolve) => {
          http.get(`http://127.0.0.1:${serverPort}${u}`, r => { r.resume(); resolve(r.statusCode); }).on('error', () => resolve(0));
        });
        const gOK = await getStatus(`/cmd?type=setDuration&value=240000&t=${CMD_TOKEN}`);
        await new Promise(r => setTimeout(r, 400));
        const afterGet = await readState();
        const gNoTok = await getStatus(`/cmd?type=reset`);
        const gBadType = await getStatus(`/cmd?type=hakuj&t=${CMD_TOKEN}`);
        const httpGetOK=!!(gOK===200&&afterGet&&afterGet.durationMs===240000&&gNoTok===403&&gBadType===400);
        console.log('HTTP_GET_API_OK=' + httpGetOK
          + ` status=${gOK} dur=${afterGet && afterGet.durationMs} noTok=${gNoTok} badType=${gBadType}`);
        check('HTTP_GET_API_OK',httpGetOK);
        // OSC: pošalji /protimer/setDuration 180000 (int32) na UDP oscPort → stanje se menja
        const oscBuf = (() => {
          const pad = (s) => { const b = Buffer.from(s + '\0'); return Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4)]); };
          const arg = Buffer.alloc(4); arg.writeInt32BE(180000);
          return Buffer.concat([pad('/protimer/setDuration'), pad(',i'), arg]);
        })();
        await new Promise((resolve) => {
          const s = require('dgram').createSocket('udp4');
          s.send(oscBuf, oscPort, '127.0.0.1', () => { s.close(); resolve(); });
        });
        await new Promise(r => setTimeout(r, 400));
        const afterOsc = await readState();
        const oscOK=!!(afterOsc&&afterOsc.durationMs===180000);
        console.log('OSC_OK=' + oscOK + ` port=${oscPort} dur=${afterOsc&&afterOsc.durationMs}`);
        check('OSC_OK',oscOK);
        const backstagePage = await new Promise((resolve) => {
          http.get(`http://127.0.0.1:${serverPort}/backstage`, r => { let d=''; r.on('data',c=>d+=c); r.on('end',()=>resolve(d.includes('Backstage'))); }).on('error',()=>resolve(false));
        });
        const rundownStateOK=!!(after&&Array.isArray(after.cues));
        console.log('BACKSTAGE_PAGE_OK=' + backstagePage + ' RUNDOWN_IN_STATE=' + rundownStateOK);
        check('BACKSTAGE_PAGE_OK',backstagePage); check('RUNDOWN_IN_STATE',rundownStateOK);
        // test providnosti: uključi → Ekran prozor se presozdaje providan bez pada
        await controlWin.webContents.executeJavaScript(`document.getElementById('chkTransparent').checked=true; document.getElementById('chkTransparent').dispatchEvent(new Event('change'));`);
        await new Promise(r => setTimeout(r, 1100));
        let cornerAlpha = -1;
        try {
          const img = await outputWin.webContents.capturePage();
          const bmp = img.toBitmap(); const sz = img.getSize();
          // sredina-levo: pozadina, dalje od gornje #ui trake i centriranog tajmera
          cornerAlpha = bmp[(Math.floor(sz.height * 0.5) * sz.width + 6) * 4 + 3];
        } catch (e) {}
        const transparentOK=!!outputWin&&!outputWin.isDestroyed()&&outputTransparent===true&&cornerAlpha<10;
        console.log('TRANSPARENT_RECREATE_OK=' + transparentOK + ' CORNER_ALPHA=' + cornerAlpha);
        check('TRANSPARENT_RECREATE_OK',transparentOK);
        // isključi providnost → ponovo neproziran (alfa 255)
        await controlWin.webContents.executeJavaScript(`document.getElementById('chkTransparent').checked=false; document.getElementById('chkTransparent').dispatchEvent(new Event('change'));`);
        await new Promise(r => setTimeout(r, 1100));
        let offAlpha = -1;
        try { const img = await outputWin.webContents.capturePage(); const bmp = img.toBitmap(); const sz = img.getSize(); offAlpha = bmp[(8 * sz.width + 8) * 4 + 3]; } catch (e) {}
        const opaqueOK=outputTransparent===false&&offAlpha===255;
        console.log('OPAQUE_AGAIN_OK=' + opaqueOK + ' OFF_ALPHA=' + offAlpha);
        check('OPAQUE_AGAIN_OK',opaqueOK);
        // QR generator radi i spakovan je
        let qrOK = false;
        try { const svg = await controlWin.webContents.executeJavaScript("window.pt.qr('http://192.168.1.50:7878')"); qrOK = typeof svg === 'string' && svg.includes('<svg'); } catch (e) {}
        console.log('QR_OK=' + qrOK);
        check('QR_OK',qrOK);
        // kompaktan prozor: u PROZORU (ne fullscreen) → prozor se skupi na visinu tajmera
        await controlWin.webContents.executeJavaScript("var grid=document.getElementById('chkGrid'); if(grid.checked){grid.checked=false;grid.dispatchEvent(new Event('change'));} var fit=document.getElementById('chkFit');fit.checked=false;fit.dispatchEvent(new Event('change'));");
        await new Promise(r => setTimeout(r, 700));
        await controlWin.webContents.executeJavaScript("window.pt.exitFullscreen()");
        await new Promise(r => setTimeout(r, 500));
        let fitH0 = 9999, fitH1 = 9999;
        // Use a fixed windowed size so the check is independent of the CI runner's display width.
        try { outputWin.setContentSize(640,506); } catch(e) {}
        await new Promise(r => setTimeout(r, 150));
        try { fitH0 = outputWin.getContentSize()[1]; } catch (e) {}
        await controlWin.webContents.executeJavaScript("document.getElementById('chkFit').checked=true; document.getElementById('chkFit').dispatchEvent(new Event('change'));");
        // macOS can throttle the interval in an occluded output. Paint the real
        // received state explicitly and wait for its asynchronous fit-window IPC.
        for(let i=0;i<40;i++){
          await outputWin.webContents.executeJavaScript('if(S&&S.fitWindow)render();');
          await new Promise(r=>setTimeout(r,50));
          if(outputWin.getContentSize()[1]<fitH0-20)break;
        }
        try { fitH1 = outputWin.getContentSize()[1]; } catch (e) {}
        const fitOK=fitH1<fitH0-20&&fitH1>60;
        console.log('FIT_OK=' + fitOK + ' FIT_H=' + fitH0 + '→' + fitH1);
        check('FIT_OK',fitOK);

        // Izlaz je bez okvira, pomera se/skalira mišem u prozoru, a fullscreen se pali samo iz Kontrole.
        let outputControlsOK=false,outputControlsStr='?';
        try{
          await controlWin.webContents.executeJavaScript("var fit=document.getElementById('chkFit');fit.checked=false;fit.dispatchEvent(new Event('change'));window.pt.exitFullscreen();");
          await new Promise(r=>setTimeout(r,450));
          const windowed=await outputWin.webContents.executeJavaScript(`(function(){var s=document.getElementById('stage');return {body:document.body.classList.contains('windowed'),drag:getComputedStyle(s).webkitAppRegion};})()`);
          const resizableBefore=outputWin.isResizable();
          await outputWin.webContents.executeJavaScript("document.dispatchEvent(new MouseEvent('dblclick',{bubbles:true}))");
          await new Promise(r=>setTimeout(r,250));
          const dblClickStayedWindowed=!outputWin.isFullScreen();
          const enterEvent=waitWindowEvent(outputWin,'enter-full-screen');
          await controlWin.webContents.executeJavaScript("document.getElementById('btnFs').click()");
          const entered=(await enterEvent)&&outputWin.isFullScreen();
          const leaveEvent=waitWindowEvent(outputWin,'leave-full-screen');
          await controlWin.webContents.executeJavaScript("document.getElementById('btnFs').click()");
          const exited=(await leaveEvent)&&!outputWin.isFullScreen();
          const resizableAfter=outputWin.isResizable();
          outputControlsOK=outputFrameless===true&&outputWin.isMovable()&&resizableBefore&&resizableAfter&&windowed.body&&windowed.drag==='drag'&&dblClickStayedWindowed&&entered&&exited;
          outputControlsStr=JSON.stringify({frameless:outputFrameless,movable:outputWin.isMovable(),resizableBefore,resizableAfter,windowed,dblClickStayedWindowed,entered,exited});
        }catch(e){outputControlsStr='ERR '+e;}
        console.log('OUTPUT_CONTROLS_OK='+outputControlsOK+' '+outputControlsStr);
        check('OUTPUT_CONTROLS_OK',outputControlsOK);

        // Bezbedni viewer QR može na izlaz; remote/control URL sa tokenom main proces odbija.
        let audienceQrOK=false,audienceQrStr='?';
        try{
          const viewerUrl=`http://127.0.0.1:${serverPort}/`;
          const shown=await controlWin.webContents.executeJavaScript(`window.pt.showOutputQr({url:${JSON.stringify(`http://127.0.0.1:${serverPort}/`)},label:'Skenirajte za tajmer',hint:'Otvorite kameru',displayId:Number(document.getElementById('displaySel').value)||null})`);
          await new Promise(r=>setTimeout(r,350));
          const visible=await outputWin.webContents.executeJavaScript(`(function(){var q=document.getElementById('audienceQr');return {display:getComputedStyle(q).display,svg:!!q.querySelector('svg'),url:document.getElementById('audienceQrUrl').textContent,label:document.getElementById('audienceQrLabel').textContent};})()`);
          const remoteRejected=await controlWin.webContents.executeJavaScript(`window.pt.showOutputQr({url:${JSON.stringify(`http://127.0.0.1:${serverPort}/remote?t=${CMD_TOKEN}`)},label:'unsafe',hint:'unsafe'})`)===false;
          await controlWin.webContents.executeJavaScript("document.getElementById('btnHideOutputQr').click()");
          await new Promise(r=>setTimeout(r,200));
          const hidden=await outputWin.webContents.executeJavaScript("getComputedStyle(document.getElementById('audienceQr')).display==='none'");
          audienceQrOK=shown===true&&visible.display==='flex'&&visible.svg&&visible.url===viewerUrl&&visible.label==='Skenirajte za tajmer'&&remoteRejected&&hidden&&outputQrState===null;
          audienceQrStr=JSON.stringify({shown,visible,remoteRejected,hidden});
        }catch(e){audienceQrStr='ERR '+e;}
        console.log('AUDIENCE_QR_OK='+audienceQrOK+' '+audienceQrStr);
        check('AUDIENCE_QR_OK',audienceQrOK);
        // GRID: uključi grid 3×3, kockica 0 (gore-levo) → PROZOR = ta kockica monitora
        await controlWin.webContents.executeJavaScript("S.text=''; S.textOnly=false; S.message={text:'',flash:false}; lastKey=''; render(); document.getElementById('chkFit').checked=false; document.getElementById('chkFit').dispatchEvent(new Event('change')); var g=document.getElementById('chkGrid'); g.checked=false; g.dispatchEvent(new Event('change')); g.checked=true; g.dispatchEvent(new Event('change')); document.querySelector('#gridSizes button[data-gs=\"3\"]').click(); document.querySelectorAll('#gridSel .gc')[0].click();");
        await new Promise(r => setTimeout(r, 800));
        let gridWinOK = false, gbStr = '?';
        try {
          const d = screen.getAllDisplays().find(x => x.id === outputTargetId) || screen.getPrimaryDisplay();
          const gb = outputWin.getBounds();
          const expW = Math.floor(d.bounds.width / 3), expH = Math.floor(d.bounds.height / 3);
          const drag = await outputWin.webContents.executeJavaScript(`(function(){var s=document.getElementById('stage');return {body:document.body.classList.contains('windowed'),region:getComputedStyle(s).webkitAppRegion};})()`);
          // ključno: prozor je VELIČINE kockice i nije fullscreen (tačan x/y zavisi od rasporeda monitora)
          gridWinOK = Math.abs(gb.width - expW) < 8 && Math.abs(gb.height - expH) < 8 && !outputWin.isFullScreen() && !drag.body && drag.region!=='drag';
          gbStr = `${gb.width}x${gb.height}@${gb.x},${gb.y} (cell≈${expW}x${expH}) frameless=${outputFrameless} drag=${drag.region||'none'}`;
        } catch (e) {}
        console.log('GRID_WIN_OK=' + gridWinOK + ' ' + gbStr);
        check('GRID_WIN_OK',gridWinOK);
        // GRID ne sme da umanji/pomeri pregled u Kontroli: operateru vreme mora
        // ostati veliko i centrirano, dok je pravi izlaz i dalje u kockici iznad.
        let controllerPreviewOK = false, controllerPreviewStr = '?';
        try {
          controllerPreviewStr = await controlWin.webContents.executeJavaScript(`(function(){
            var p=document.getElementById('preview').getBoundingClientRect();
            var s=document.getElementById('pvStage').getBoundingClientRect();
            var t=document.getElementById('pvTime').getBoundingClientRect();
            var full=Math.abs(s.left-p.left)<4&&Math.abs(s.top-p.top)<4&&Math.abs(s.width-p.width)<4&&Math.abs(s.height-p.height)<4;
            var centered=Math.abs((t.left+t.width/2)-(s.left+s.width/2))<4&&Math.abs((t.top+t.height/2)-(s.top+s.height/2))<4;
            var large=t.height>s.height*.35;
            return JSON.stringify({full:full,centered:centered,large:large,preview:Math.round(p.width)+'x'+Math.round(p.height),timer:Math.round(t.width)+'x'+Math.round(t.height)});
          })()`);
          const preview = JSON.parse(controllerPreviewStr);
          controllerPreviewOK = preview.full && preview.centered && preview.large;
        } catch (e) { controllerPreviewStr = 'ERR ' + e; }
        console.log('CONTROLLER_PREVIEW_OK=' + controllerPreviewOK + ' ' + controllerPreviewStr);
        check('CONTROLLER_PREVIEW_OK',controllerPreviewOK);
        // REGRESIJA: biranje veličine grida NE sme da pokvari mod tajmera.
        // (Grid dugmad su u .tabs kontejneru — ranije su greškom zvala setMode(undefined),
        //  pa je START ostavljao endAt=0 → prikaz ogromnog negativnog vremena.)
        let startOK = false, gridStartStr = '?';
        try {
          await controlWin.webContents.executeJavaScript(`setDuration(530000); document.querySelector('#gridSizes button[data-gs=\"5\"]').click(); startPause();`);
          await new Promise(r => setTimeout(r, 500));
          gridStartStr = await controlWin.webContents.executeJavaScript(`(function(){var now=Date.now();return JSON.stringify({mode:S.mode,running:S.running,rem:S.endAt-now,text:calc(now).text});})()`);
          const s = JSON.parse(gridStartStr);
          startOK = s.mode === 'countdown' && s.running === true && s.rem > 0 && s.rem < 540000;
        } catch (e) { gridStartStr = 'ERR ' + e; }
        console.log('GRID_START_OK=' + startOK + ' ' + gridStartStr);
        check('GRID_START_OK',startOK);

        // Izabrani monitor mora ostati zapamćen i posle presozdavanja izlaznog prozora.
        const expectedTarget=screen.getPrimaryDisplay().id;
        outputTargetId='stale-target'; positionOutput(screen.getPrimaryDisplay());
        const outputTargetOK=outputTargetId===expectedTarget;
        console.log('OUTPUT_TARGET_OK='+outputTargetOK+' target='+outputTargetId);
        check('OUTPUT_TARGET_OK',outputTargetOK);

        // Jedan HH:MM:SS picker mora nezavisno da postavi glavni tajmer i trajanje nove rundown stavke.
        let durationPickerOK=false,durationPickerStr='?';
        try{
          durationPickerStr=await controlWin.webContents.executeJavaScript(`(function(){
            cancelAutoAdvance(); cues=[]; currentCue=-1; S.running=false; renderCues();
            document.getElementById('durTrigger').click();
            document.getElementById('durationHours').value='01'; document.getElementById('durationMinutes').value='02'; document.getElementById('durationSeconds').value='03';
            document.getElementById('durationPickerConfirm').click();
            var main={duration:S.durationMs,remaining:S.remMs,current:currentCue,label:document.getElementById('durTriggerValue').textContent};
            document.getElementById('cueDurationTrigger').click();
            document.getElementById('durationHours').value='00'; document.getElementById('durationMinutes').value='02'; document.getElementById('durationSeconds').value='03';
            document.getElementById('durationPickerConfirm').click();
            document.getElementById('cueName').value='Picker cue'; document.getElementById('btnCueAdd').click();
            return JSON.stringify({main:main,cue:cues[0],liveDuration:S.durationMs,cueLabel:document.getElementById('cueDurationValue').textContent,pickerHidden:document.getElementById('durationPopover').hidden});
          })()`);
          const value=JSON.parse(durationPickerStr);
          durationPickerOK=value.main.duration===3723000&&value.main.remaining===3723000&&value.main.current===-1&&value.main.label==='01:02:03'
            &&value.cue&&value.cue.durationMs===123000&&value.liveDuration===3723000&&value.cueLabel==='00:02:03'&&value.pickerHidden===true;
        }catch(e){durationPickerStr='ERR '+e;}
        console.log('DURATION_PICKER_OK='+durationPickerOK+' '+durationPickerStr);
        check('DURATION_PICKER_OK',durationPickerOK);

        // Start from idle begins with the first item; pause/resume is covered below.
        let rundownStartOK=false,rundownStartStr='?';
        try{
          rundownStartStr=await controlWin.webContents.executeJavaScript(`(function(){
            cancelAutoAdvance(); autoNext=false;
            cues=[{name:'Prva',durationMs:90000,note:'',color:''},{name:'Druga',durationMs:120000,note:'',color:''}];
            currentCue=-1; setDuration(120000); renderCues(); document.getElementById('btnRundownStart').click();
            var rem=S.endAt-Date.now();
            return JSON.stringify({currentCue:currentCue,name:cues[currentCue]&&cues[currentCue].name,running:S.running,duration:S.durationMs,rem:rem,disabled:document.getElementById('btnRundownStart').disabled});
          })()`);
          const value=JSON.parse(rundownStartStr);
          rundownStartOK=value.currentCue===0&&value.name==='Prva'&&value.running===true&&value.duration===90000&&value.rem>88000&&value.rem<=90000&&value.disabled===false;
        }catch(e){rundownStartStr='ERR '+e;}
        console.log('RUNDOWN_START_OK='+rundownStartOK+' '+rundownStartStr);
        check('RUNDOWN_START_OK',rundownStartOK);

        // Dugačak rundown mora da zadrži punu visinu svake stavke i da skroluje listu,
        // umesto da sabija redove dok se vremena i dugmad ne preklope.
        let rundownScrollOK=false,rundownScrollStr='?';
        try{
          rundownScrollStr=await controlWin.webContents.executeJavaScript(`(async function(){
            cancelAutoAdvance(); currentCue=-1; S.running=false;
            cues=Array.from({length:14},function(_,i){return {name:'Stavka '+(i+1),durationMs:(i+1)*60000,note:'',color:''};});
            renderCues(); await new Promise(function(resolve){requestAnimationFrame(resolve);});
            var list=document.getElementById('cueList'),rows=Array.from(list.querySelectorAll('.cue'));
            var heights=rows.map(function(row){return Math.round(row.getBoundingClientRect().height*10)/10;});
            list.scrollTop=list.scrollHeight;
            return JSON.stringify({rows:rows.length,clientHeight:list.clientHeight,scrollHeight:list.scrollHeight,scrollTop:list.scrollTop,
              overflowY:getComputedStyle(list).overflowY,minHeight:Math.min.apply(null,heights),maxHeight:Math.max.apply(null,heights)});
          })()`);
          const value=JSON.parse(rundownScrollStr);
          rundownScrollOK=value.rows===14&&value.scrollHeight>value.clientHeight&&value.scrollTop>0&&value.overflowY==='auto'
            &&value.minHeight>=43&&value.maxHeight-value.minHeight<1;
        }catch(e){rundownScrollStr='ERR '+e;}
        console.log('RUNDOWN_SCROLL_OK='+rundownScrollOK+' '+rundownScrollStr);
        check('RUNDOWN_SCROLL_OK',rundownScrollOK);

        // „Kraj u” se armira bez malog Start dugmeta, a veliki START računa tačan završetak u trenutku pokretanja.
        let endTargetOK=false,endTargetStr='?';
        try{
          endTargetStr=await controlWin.webContents.executeJavaScript(`(function(){
            reset(); var base=new Date(Date.now()+120000),value=String(base.getHours()).padStart(2,'0')+':'+String(base.getMinutes()).padStart(2,'0');
            var input=document.getElementById('targetInput'); input.value=value; input.dispatchEvent(new Event('change',{bubbles:true}));
            var armedBefore=targetArmed&&!S.running&&input.classList.contains('armed'); document.getElementById('btnStart').click();
            var expected=new Date(); var p=value.split(':').map(Number); expected.setHours(p[0],p[1],0,0); if(expected.getTime()<=Date.now())expected.setDate(expected.getDate()+1);
            var result={armedBefore:armedBefore,running:S.running,armedAfter:targetArmed,delta:Math.abs(S.endAt-expected.getTime()),smallStart:!!document.getElementById('btnTarget')}; reset(); return JSON.stringify(result);
          })()`);
          const value=JSON.parse(endTargetStr);
          endTargetOK=value.armedBefore===true&&value.running===true&&value.armedAfter===false&&value.delta<1000&&value.smallStart===false;
        }catch(e){endTargetStr='ERR '+e;}
        console.log('END_TARGET_OK='+endTargetOK+' '+endTargetStr);
        check('END_TARGET_OK',endTargetOK);

        // Brisanje cue-a pre aktivnog čuva isti cue; strelice u SELECT-u ne diraju trajanje.
        let cueDeleteOK=false,selectKeyOK=false,cueDeleteStr='?';
        try{
          cueDeleteStr=await controlWin.webContents.executeJavaScript(`(function(){
            cancelAutoAdvance(); autoNext=false;
            cues=[{name:'A',durationMs:60000,note:'',color:''},{name:'B',durationMs:120000,note:'',color:''},{name:'C',durationMs:180000,note:'',color:''}];
            currentCue=1; S.running=false; S.remMs=120000; renderCues();
            selectedCue=cues[0]; renderCues(); document.getElementById('btnCueDelete').click();
            var before=S.remMs,sel=document.getElementById('displaySel');
            sel.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true}));
            return JSON.stringify({currentCue:currentCue,name:cues[currentCue]&&cues[currentCue].name,before:before,after:S.remMs});
          })()`);
          const value=JSON.parse(cueDeleteStr);
          cueDeleteOK=value.currentCue===0&&value.name==='B'; selectKeyOK=value.before===value.after;
        }catch(e){cueDeleteStr='ERR '+e;}
        console.log('CUE_DELETE_INDEX_OK='+cueDeleteOK+' '+cueDeleteStr);
        console.log('SELECT_KEY_OK='+selectKeyOK);
        check('CUE_DELETE_INDEX_OK',cueDeleteOK); check('SELECT_KEY_OK',selectKeyOK);

        // Ručni GO u 800 ms prozoru mora da otkaže zakazani auto-advance.
        let autoAdvanceOK=false,autoAdvanceStr='?';
        try{
          await controlWin.webContents.executeJavaScript(`(function(){
            cues=[{name:'A',durationMs:100,note:'',color:''},{name:'B',durationMs:60000,note:'',color:''},{name:'C',durationMs:60000,note:'',color:''}];
            currentCue=0; autoNext=true; setDuration(100); startPause(); renderCues();
          })()`);
          await new Promise(r=>setTimeout(r,250));
          await controlWin.webContents.executeJavaScript('go()');
          await new Promise(r=>setTimeout(r,950));
          autoAdvanceStr=await controlWin.webContents.executeJavaScript(`JSON.stringify({currentCue:currentCue,running:S.running,name:cues[currentCue]&&cues[currentCue].name})`);
          const value=JSON.parse(autoAdvanceStr); autoAdvanceOK=value.currentCue===1&&value.running===true&&value.name==='B';
          await controlWin.webContents.executeJavaScript(`autoNext=false; cancelAutoAdvance(); reset();`);
        }catch(e){autoAdvanceStr='ERR '+e;}
        console.log('AUTO_ADVANCE_CANCEL_OK='+autoAdvanceOK+' '+autoAdvanceStr);
        check('AUTO_ADVANCE_CANCEL_OK',autoAdvanceOK);

        // Viewer sa satom pomerenim +30 s mora da se uskladi sa satom hosta preko /time.
        let clockSyncOK=false,clockSyncStr='?';
        const clockWin=new BrowserWindow({show:false,webPreferences:{contextIsolation:true}});
        try{
          await clockWin.loadURL(`http://127.0.0.1:${serverPort}/`);
          await new Promise(r=>setTimeout(r,250));
          clockSyncStr=await clockWin.webContents.executeJavaScript(`(async function(){
            window.__realNow=Date.now.bind(Date); Date.now=()=>window.__realNow()+30000;
            clockSynced=false; clockSyncing=false; await syncClock(3);
            return JSON.stringify({offset:clockOffsetMs,correction:hostNow()-window.__realNow()});
          })()`);
          const value=JSON.parse(clockSyncStr);
          clockSyncOK=value.offset<-28500&&value.offset>-31500&&Math.abs(value.correction)<1500;
        }catch(e){clockSyncStr='ERR '+e;}
        clockWin.destroy();
        console.log('VIEWER_CLOCK_SYNC_OK='+clockSyncOK+' '+clockSyncStr);
        check('VIEWER_CLOCK_SYNC_OK',clockSyncOK);

        // Otvoren viewer mora odmah da prihvati nižu verziju nakon restarta servera (nova instanca).
        let instanceResetOK=true,instanceResetStr=[];
        const instanceWin=new BrowserWindow({show:false,webPreferences:{contextIsolation:true}});
        try{
          for(const route of ['/','/remote','/backstage']){
            await instanceWin.loadURL(`http://127.0.0.1:${serverPort}${route}`);
            await new Promise(r=>setTimeout(r,200));
            const value=await instanceWin.webContents.executeJavaScript(`(function(){
              var current=S||{}; lastStateVersion=99; lastServerInstance='old-instance';
              var accepted=applyState(Object.assign({},current,{_version:1,_instance:'new-instance'}));
              return {accepted:accepted,version:lastStateVersion,instance:lastServerInstance};
            })()`);
            instanceResetStr.push(route+':'+JSON.stringify(value));
            instanceResetOK=instanceResetOK&&value.accepted===true&&value.version===1&&value.instance==='new-instance';
          }
        }catch(e){instanceResetOK=false;instanceResetStr.push('ERR '+e);}
        instanceWin.destroy();
        console.log('VIEWER_INSTANCE_RESET_OK='+instanceResetOK+' '+instanceResetStr.join(' '));
        check('VIEWER_INSTANCE_RESET_OK',instanceResetOK);

        // Backstage sa 100 cue-ova ne sme ponovo da gradi rundown dok samo tajmer teče.
        let backstagePerfOK=false,backstagePerfStr='?';
        // Smoke-only fixture: hidden CI windows must not throttle the live clock being measured.
        const perfWin=new BrowserWindow({width:390,height:844,show:false,webPreferences:{contextIsolation:true,backgroundThrottling:false}});
        try{
          await controlWin.webContents.executeJavaScript(`(function(){
            cues=Array.from({length:100},(_,i)=>({name:'Cue '+(i+1),durationMs:60000,note:'N '+i,color:i%2?'#4493f8':''}));
            currentCue=20; S.showStart='10:00'; autoNext=false; setDuration(30000,false,true); renderCues();
          })()`);
          await perfWin.loadURL(`http://127.0.0.1:${serverPort}/backstage`);
          const readyDeadline=Date.now()+5000;
          while(!await perfWin.webContents.executeJavaScript(`!!(S&&S.running&&S.durationMs===30000&&document.querySelectorAll('#sched .ev').length===100)`)){
            if(Date.now()>=readyDeadline)throw new Error('Backstage performance fixture did not receive its running clock');
            await new Promise(r=>setTimeout(r,50));
          }
          await perfWin.webContents.executeJavaScript(`window.__schedMutations=0;window.__timerBefore=document.getElementById('nowTimer').textContent;
            window.__schedObserver=new MutationObserver(m=>window.__schedMutations+=m.length);
            window.__schedObserver.observe(document.getElementById('sched'),{subtree:true,childList:true,characterData:true,attributes:true});`);
          const sampleDeadline=Date.now()+3500;
          do{
            await new Promise(r=>setTimeout(r,100));
          }while(Date.now()<sampleDeadline&&!await perfWin.webContents.executeJavaScript(`window.__timerBefore!==document.getElementById('nowTimer').textContent`));
          backstagePerfStr=await perfWin.webContents.executeJavaScript(`JSON.stringify({mutations:window.__schedMutations,count:document.querySelectorAll('#sched .ev').length,before:window.__timerBefore,after:document.getElementById('nowTimer').textContent})`);
          const value=JSON.parse(backstagePerfStr);
          backstagePerfOK=value.mutations===0&&value.count===100&&value.before!==value.after;
        }catch(e){backstagePerfStr='ERR '+e;}
        perfWin.destroy();
        console.log('BACKSTAGE_PERF_OK='+backstagePerfOK+' '+backstagePerfStr);
        check('BACKSTAGE_PERF_OK',backstagePerfOK);

        // CSV/TSV uvoz rundown-a: zaglavlje se preskače, "," ";" i TAB rade, navodnici čuvaju zarez
        let csvOK = false, csvStr = '?';
        try {
          csvStr = await controlWin.webContents.executeJavaScript(`JSON.stringify(parseRundownCSV(
            'name,duration,note\\nWelcome,10:00,"Emma, host"\\nSession;25:00;Liam\\nPanel;15:00;"Emma, host"\\nLunch\\t1:00:00\\tlobby\\nbad row,,x\\n'))`);
          const rows = JSON.parse(csvStr);
          csvOK = rows.length === 4 && rows[0].durationMs === 600000 && rows[0].note === 'Emma, host'
            && rows[1].durationMs === 1500000 && rows[2].note === 'Emma, host' && rows[3].durationMs === 3600000;
        } catch (e) { csvStr = 'ERR ' + e; }
        console.log('CSV_OK=' + csvOK + (csvOK ? '' : ' ' + csvStr));
        check('CSV_OK',csvOK);
        await require('./scripts/smoke-layout')({ controlWin, getOutput:()=>outputWin, serverPort, token:CMD_TOKEN, check, tunnelTimeOK, tunnelTransportOK });
        await require('./scripts/smoke-separate-outputs')({ controlWin, getOutput:()=>outputWin, getSecondary:secondaryOutput.getWindow, screen });
        await require('./scripts/smoke-rundown')({ controlWin });
        await require('./scripts/smoke-network-ui')();
        await require('./scripts/smoke-deck')({controlWin,deckHost,getOutput:()=>outputWin,getSecondary:secondaryOutput.getWindow});
        await require('./scripts/smoke-alerts')({controlWin,getOutput:()=>outputWin,getSecondary:secondaryOutput.getWindow,displayId:screen.getPrimaryDisplay().id});
        await require('./scripts/smoke-output-quality')({controlWin,getOutput:()=>outputWin,getSecondary:secondaryOutput.getWindow,screen});
        await require('./scripts/smoke-output-layer')({controlWin,getOutput:()=>outputWin,getSecondary:secondaryOutput.getWindow,screen});
        await require('./scripts/smoke-timer-controls')({controlWin,getOutput:()=>outputWin,screen,serverPort,token:CMD_TOKEN});
        await require('./scripts/smoke-free-layout')({controlWin,getOutput:()=>outputWin,screen,serverPort});
        await require('./scripts/smoke-audience-visibility')({controlWin,getOutput:()=>outputWin,getSecondary:secondaryOutput.getWindow,screen,serverPort});
        await require('./scripts/smoke-audience-routes')({controlWin,screen});
        if(smokeFailures.length) throw new Error('Failed checks: '+smokeFailures.join(', '));
        console.log('SMOKE_OK');
        app.exit(0);
      } catch (err) { console.error('SMOKE_FAIL', err); app.exit(1); }
    })();
    setTimeout(() => { console.error('SMOKE_TIMEOUT'); app.exit(1); }, process.env.PROTIMER_TEST_ONLINE === '1' ? 180000 : 90000);
  }
});

app.on('window-all-closed', () => app.quit());
