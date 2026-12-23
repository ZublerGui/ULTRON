// Estatísticas do GitHub pela API REST.
// Sem token: só repositórios públicos e 60 consultas por hora (o painel limita
// a 20 repositórios). Com token: inclui os privados e o limite sobe para 5000/h.
//
// O GitHub não sabe quantas horas você trabalhou. As horas são ESTIMADAS pelos
// horários dos commits (o método do git-hours): commits com menos de 2 h de
// intervalo somam o intervalo; o primeiro commit de cada sessão vale 30 min.
const { app, net } = require('electron');
const fs = require('fs');
const path = require('path');

const API = 'https://api.github.com';
const TTL = 30 * 60e3;              // reaproveita o resultado por 30 min
const FORCE_COOLDOWN = 60e3;        // "atualizar" no máximo uma vez por minuto
const SESSION_GAP = 2 * 3600e3;
const FIRST_COMMIT_H = 0.5;
const LANG_TOP = 6;
const PUBLIC_REPO_CAP = 20;

const cacheFile = () => path.join(app.getPath('userData'), 'github-cache.json');
let cache;            // { key, data } | null (undefined = ainda não lido do disco)
let inflight = null;  // { key, promise }

function readCache() {
  if (cache === undefined) {
    try { cache = JSON.parse(fs.readFileSync(cacheFile(), 'utf8')); } catch { cache = null; }
  }
  return cache;
}

function writeCache(key, data) {
  cache = { key, data };
  try { fs.writeFileSync(cacheFile(), JSON.stringify(cache)); } catch { /* cache é opcional */ }
}

function reset() {
  cache = null;
  try { fs.unlinkSync(cacheFile()); } catch { /* não existia */ }
}

const pad = (n) => String(n).padStart(2, '0');
const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// Domingo de 52 semanas atrás: o mesmo recorte do gráfico de contribuições do GitHub.
function yearStart() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - 364 - d.getDay());
  return d;
}

function client(token) {
  let remaining = Infinity;

  async function get(p) {
    const res = await net.fetch(API + p, {
      headers: {
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'ULTRON-bar',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      }
    });
    const rem = res.headers.get('x-ratelimit-remaining');
    if (rem !== null) remaining = Number(rem);

    if (res.status === 404) return null;
    if (res.status === 409 || res.status === 204) return [];   // repositório vazio
    if (res.status === 401) throw new Error('Token do GitHub inválido ou expirado');
    if (res.status === 403 || res.status === 429) {
      if (remaining === 0) {
        const reset = Number(res.headers.get('x-ratelimit-reset')) * 1000;
        const at = reset ? new Date(reset).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '';
        throw new Error(`Limite de consultas do GitHub atingido${at ? `, libera às ${at}` : ''}.` +
          (token ? '' : ' Um token nas configurações aumenta o limite.'));
      }
      throw new Error('O GitHub recusou o acesso (403). Confira as permissões do token.');
    }
    if (!res.ok) throw new Error(`GitHub respondeu ${res.status}`);
    return res.json();
  }

  return { get, low: () => remaining < 4 };
}

// Executa fn em até `size` itens por vez, mantendo a ordem do resultado.
async function pool(items, size, fn) {
  const out = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, worker));
  return out;
}

// O filtro ?author=<login> da API ignora commits feitos com o e-mail "noreply"
// do GitHub (<id>+<login>@users.noreply.github.com), então um repositório inteiro
// podia sumir do painel. Por isso a filtragem é feita aqui: vale o login ligado ao
// commit ou um dos e-mails noreply do usuário.
function isMine(c, profile) {
  const login = profile.login.toLowerCase();
  if (c.author?.login?.toLowerCase() === login) return true;
  const email = (c.commit?.author?.email || '').toLowerCase();
  return email === `${profile.id}+${login}@users.noreply.github.com` ||
    email === `${login}@users.noreply.github.com`;
}

async function repoCommits(gh, repo, profile, since) {
  const out = [];
  for (let page = 1; page <= 10; page++) {
    const list = await gh.get(`/repos/${repo.full_name}/commits` +
      `?since=${since.toISOString()}&per_page=100&page=${page}`);
    if (!Array.isArray(list)) break;
    for (const c of list) {
      if (!isMine(c, profile)) continue;
      const at = Date.parse(c.commit?.author?.date || c.commit?.committer?.date);
      if (Number.isFinite(at)) out.push({ sha: c.sha, at, repo: repo.name });
    }
    if (list.length < 100) break;
  }
  return out;
}

async function fetchStats(user, token) {
  const gh = client(token);

  // Com token do próprio usuário, /user enxerga também os repositórios privados.
  let profile = null;
  let own = false;
  if (token) {
    const me = await gh.get('/user');
    if (!me) throw new Error('Token do GitHub inválido');
    if (!user || me.login.toLowerCase() === user.toLowerCase()) { profile = me; own = true; }
  }
  if (!profile) {
    profile = await gh.get(`/users/${encodeURIComponent(user)}`);
    if (!profile) throw new Error(`Usuário "${user}" não encontrado no GitHub`);
  }
  const login = profile.login;

  const repos = [];
  for (let page = 1; page <= 5; page++) {
    const list = await gh.get(own
      ? `/user/repos?affiliation=owner&sort=pushed&per_page=100&page=${page}`
      : `/users/${encodeURIComponent(login)}/repos?type=owner&sort=pushed&per_page=100&page=${page}`);
    if (!Array.isArray(list)) break;
    repos.push(...list);
    if (list.length < 100) break;
  }

  const mine = repos.filter((r) => !r.fork);
  const withCode = mine.filter((r) => r.size > 0);
  const start = yearStart();
  const cap = token ? Infinity : PUBLIC_REPO_CAP;
  let partial = withCode.length > cap;

  // Uma falha num repositório não derruba o painel: marca como parcial e segue.
  const safe = (fallback, fn) => async (repo) => {
    if (!token && gh.low()) { partial = true; return fallback; }
    try { return await fn(repo); } catch { partial = true; return fallback; }
  };

  const langRepos = withCode.slice(0, cap);
  const activeRepos = withCode.filter((r) => Date.parse(r.pushed_at) >= +start).slice(0, cap);

  const langs = await pool(langRepos, 6, safe({}, async (r) => (await gh.get(`/repos/${r.full_name}/languages`)) || {}));
  const commitLists = await pool(activeRepos, 6, safe([], (r) => repoCommits(gh, r, profile, start)));

  /* ---- linguagens ---- */
  const bytes = {};
  for (const l of langs) for (const [name, b] of Object.entries(l)) bytes[name] = (bytes[name] || 0) + b;
  const sorted = Object.entries(bytes).sort((a, b) => b[1] - a[1]);
  const totalBytes = sorted.reduce((s, [, b]) => s + b, 0);
  const languages = sorted.slice(0, LANG_TOP).map(([name, b]) => ({ name, bytes: b, pct: (b / totalBytes) * 100 }));
  const rest = sorted.slice(LANG_TOP).reduce((s, [, b]) => s + b, 0);
  if (rest > 0) languages.push({ name: 'Outros', bytes: rest, pct: (rest / totalBytes) * 100, other: true });

  /* ---- commits → horas por dia ---- */
  const seen = new Set();
  const commits = [];
  for (const list of commitLists) {
    for (const c of list) {
      if (seen.has(c.sha) || c.at < +start) continue;
      seen.add(c.sha);
      commits.push(c);
    }
  }
  commits.sort((a, b) => a.at - b.at);

  const days = {};
  const hourOfDay = new Array(24).fill(0);
  const perRepo = {};
  let prev = -Infinity;
  for (const c of commits) {
    const d = new Date(c.at);
    const day = (days[dayKey(d)] ||= { c: 0, h: 0 });
    day.c++;
    day.h += c.at - prev < SESSION_GAP ? (c.at - prev) / 3600e3 : FIRST_COMMIT_H;
    prev = c.at;
    hourOfDay[d.getHours()]++;
    perRepo[c.repo] = (perRepo[c.repo] || 0) + 1;
  }

  const weekdayHours = new Array(7).fill(0);
  let hoursTotal = 0;
  let bestDay = null;
  for (const [key, v] of Object.entries(days)) {
    v.h = Math.round(Math.min(v.h, 16) * 10) / 10;
    hoursTotal += v.h;
    const [y, m, dd] = key.split('-').map(Number);
    weekdayHours[new Date(y, m - 1, dd).getDay()] += v.h;
    if (!bestDay || v.h > bestDay.h) bestDay = { date: key, h: v.h, c: v.c };
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  let longest = 0;
  let run = 0;
  for (const d = new Date(start); d <= today; d.setDate(d.getDate() + 1)) {
    if (days[dayKey(d)]) longest = Math.max(longest, ++run);
    else run = 0;
  }
  let current = 0;
  const cur = new Date(today);
  if (!days[dayKey(cur)]) cur.setDate(cur.getDate() - 1);   // hoje ainda pode ter commit
  while (days[dayKey(cur)]) { current++; cur.setDate(cur.getDate() - 1); }

  const repoInfo = Object.fromEntries(mine.map((r) => [r.name, r]));
  const topRepos = Object.entries(perRepo)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([name, n]) => ({
      name,
      commits: n,
      language: repoInfo[name]?.language || '',
      url: repoInfo[name]?.html_url || '',
      private: !!repoInfo[name]?.private
    }));

  return {
    login,
    name: profile.name || login,
    avatar: profile.avatar_url,
    url: profile.html_url,
    followers: profile.followers ?? 0,
    following: profile.following ?? 0,
    repoCount: mine.length,
    privateRepos: mine.filter((r) => r.private).length,
    stars: mine.reduce((s, r) => s + (r.stargazers_count || 0), 0),
    languages,
    start: dayKey(start),
    days,
    hourOfDay,
    weekdayHours: weekdayHours.map((h) => Math.round(h * 10) / 10),
    topRepos,
    totals: {
      commits: commits.length,
      hours: Math.round(hoursTotal),
      activeDays: Object.keys(days).length,
      currentStreak: current,
      longestStreak: longest,
      bestDay
    },
    withToken: !!token,
    partial,
    fetchedAt: Date.now()
  };
}

async function getStats(user, token, force) {
  // O "v2" descarta caches gravados antes da correção do filtro de autor.
  const key = `v2|${(user || '').toLowerCase()}|${token ? 'token' : 'public'}`;
  const c = readCache();
  const hit = c && c.key === key ? c.data : null;
  const age = hit ? Date.now() - hit.fetchedAt : Infinity;
  if (hit && (age < FORCE_COOLDOWN || (!force && age < TTL))) return hit;

  if (!inflight || inflight.key !== key) {
    const promise = fetchStats(user, token)
      .then((data) => { writeCache(key, data); return data; })
      .finally(() => { if (inflight && inflight.promise === promise) inflight = null; });
    inflight = { key, promise };
  }
  try {
    return await inflight.promise;
  } catch (err) {
    // Sem rede ou sem limite: mostra o último resultado bom, avisando.
    if (hit) return { ...hit, stale: true, error: err.message };
    throw err;
  }
}

module.exports = { getStats, reset };
