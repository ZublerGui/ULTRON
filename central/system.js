// Quadro "Computador" da Central: armazenamento, RAM, CPU, GPU e internet.
//
// Só roda enquanto a Central está aberta (start/stop). A cada 2 s manda um retrato:
// - CPU: os.cpus() (diferença entre duas leituras), RAM: os.totalmem/freemem;
// - armazenamento: fs.statfs no disco do Windows;
// - GPU NVIDIA: nvidia-smi em modo contínuo (-lms), barato e rápido. Sem NVIDIA,
//   só o nome da placa (o contador de GPU do Windows leva ~10 s por leitura);
// - internet: um PowerShell em laço lê os bytes das placas de rede físicas
//   ligadas (Get-NetAdapterStatistics); a velocidade é a diferença no tempo.
const { spawn, execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const PERIOD = 2000;
const POWERSHELL = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');

// Laço do PowerShell: uma linha JSON a cada 1,5 s (nomes das GPUs só na primeira).
const NET_SCRIPT = `
$ErrorActionPreference = 'SilentlyContinue'
$gpus = @(Get-CimInstance Win32_VideoController | ForEach-Object { $_.Name })
[Console]::Out.WriteLine((@{ gpus = $gpus } | ConvertTo-Json -Compress))
while ($true) {
  $up = @(Get-NetAdapter -Physical | Where-Object Status -eq 'Up')
  $rx = 0; $tx = 0
  foreach ($a in $up) { $s = Get-NetAdapterStatistics -Name $a.Name; $rx += [double]$s.ReceivedBytes; $tx += [double]$s.SentBytes }
  $first = $up | Select-Object -First 1
  [Console]::Out.WriteLine((@{ rx = $rx; tx = $tx; n = $up.Count; name = $first.Name; link = $first.LinkSpeed } | ConvertTo-Json -Compress))
  [Console]::Out.Flush()
  Start-Sleep -Milliseconds 1500
}`;

function cpuTimes() {
  return os.cpus().reduce((acc, c) => {
    const t = c.times;
    acc.idle += t.idle;
    acc.total += t.user + t.nice + t.sys + t.idle + t.irq;
    return acc;
  }, { idle: 0, total: 0 });
}

// "13th Gen Intel(R) Core(TM) i7-13620H" -> "i7-13620H"; "AMD Ryzen 7 7840HS ..." -> "Ryzen 7 7840HS"
function shortCpu(model) {
  const m = String(model || '').match(/\b(i[3579]-\w+|Ultra \d+ \w+|Ryzen \d+ \w+|Core \d+ \w+)/i);
  return m ? m[1] : String(model || '').replace(/\(R\)|\(TM\)|CPU|@.*$/gi, '').replace(/\s+/g, ' ').trim();
}

// Lê linhas de um processo filho e passa cada uma para onLine.
function lines(child, onLine) {
  let buf = '';
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (chunk) => {
    buf += chunk;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (line) onLine(line);
    }
  });
  child.on('error', () => {});
}

function createSystemMonitor(onData) {
  let timer = null;
  let children = [];
  let prevCpu = null;
  const cpuName = shortCpu((os.cpus()[0] || {}).model);
  const cores = os.cpus().length;
  const state = { gpuNames: [], gpu: null, net: null, netPrev: null, downSince: 0 };

  function startNvidia() {
    // Só se o nvidia-smi existir (placas NVIDIA). -lms: uma linha a cada PERIOD.
    execFile('nvidia-smi', ['-L'], { windowsHide: true, timeout: 4000 }, (err) => {
      if (err || !timer) return;
      const child = spawn('nvidia-smi', [
        '--query-gpu=name,utilization.gpu,memory.used,memory.total,temperature.gpu',
        '--format=csv,noheader,nounits', `--loop-ms=${PERIOD}`
      ], { windowsHide: true });
      children.push(child);
      lines(child, (line) => {
        const [name, util, used, total, temp] = line.split(',').map((s) => s.trim());
        if (!name || isNaN(+util)) return;
        state.gpu = { name, util: +util, memUsed: +used * 1048576, memTotal: +total * 1048576, temp: isNaN(+temp) ? null : +temp };
      });
    });
  }

  function startNet() {
    const child = spawn(POWERSHELL, ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', NET_SCRIPT], { windowsHide: true });
    children.push(child);
    lines(child, (line) => {
      let m;
      try { m = JSON.parse(line); } catch { return; }
      if (m.gpus) { state.gpuNames = [].concat(m.gpus).filter(Boolean); return; }
      const now = Date.now();
      const prev = state.netPrev;
      state.netPrev = { at: now, rx: m.rx, tx: m.tx };
      if (!m.n) { state.net = { online: false }; return; }
      // primeira leitura (ou placa trocada): já mostra a conexão; a velocidade vem na próxima
      if (!prev || m.rx < prev.rx || m.tx < prev.tx) { state.net = { online: true, name: m.name, link: m.link, down: null, up: null }; return; }
      const sec = (now - prev.at) / 1000;
      const down = (m.rx - prev.rx) / sec;
      const up = (m.tx - prev.tx) / sec;
      // "baixando": recebendo mais de 400 KB/s por pelo menos 4 s seguidos
      if (down > 400 * 1024) { if (!state.downSince) state.downSince = now; } else state.downSince = 0;
      state.net = { online: true, name: m.name, link: m.link, down, up, downloading: !!state.downSince && now - state.downSince >= 4000 };
    });
  }

  async function sample() {
    const cur = cpuTimes();
    let cpu = null;
    if (prevCpu) {
      const idle = cur.idle - prevCpu.idle;
      const total = cur.total - prevCpu.total;
      cpu = total > 0 ? Math.round(100 * (1 - idle / total)) : 0;
    }
    prevCpu = cur;

    let disk = null;
    const drive = (process.env.SystemDrive || 'C:') + '\\';
    try {
      const s = await fs.promises.statfs(drive);
      disk = { drive: drive.slice(0, 2), total: s.blocks * s.bsize, free: s.bavail * s.bsize };
    } catch { /* sem informação de disco */ }

    // sem NVIDIA: a placa dedicada (ou a única) só pelo nome
    const gpu = state.gpu || (state.gpuNames.length
      ? { name: state.gpuNames.find((n) => !/intel|microsoft basic/i.test(n)) || state.gpuNames[0], util: null }
      : null);

    onData({
      cpu, cpuName, cores,
      ram: { total: os.totalmem(), free: os.freemem() },
      disk,
      gpu,
      net: state.net
    });
  }

  function start() {
    if (timer) return;
    prevCpu = cpuTimes();
    timer = setInterval(sample, PERIOD);
    setTimeout(sample, 400);
    startNvidia();
    startNet();
  }

  function stop() {
    clearInterval(timer);
    timer = null;
    for (const c of children) { try { c.kill(); } catch {} }
    children = [];
    state.gpu = null;
    state.net = null;
    state.netPrev = null;
    state.downSince = 0;
  }

  return { start, stop };
}

module.exports = { createSystemMonitor, shortCpu };
