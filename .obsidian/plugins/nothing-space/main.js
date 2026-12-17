let execFile = null;
try { execFile = require('child_process').execFile; } catch (_) {}
/* Nothing Space · local edition. No network requests, dependencies or telemetry. */
const { Plugin, ItemView, Modal, Notice, FuzzySuggestModal, MarkdownRenderChild,
  PluginSettingTab, Setting, TFile, setIcon, parseYaml } = require('obsidian');

const HOME = 'nothing-space';
const NAV = 'nothing-space-nav';
const PULSE = 'nothing-space-pulse';
const DAY = '02_Log/Days/';
const WEEK = '02_Log/Week/';
const WHEEL_PATH = 'System/Practice/Колесо баланса.md';
const TRIGGERS_PATH = 'System/Practice/Триггеры прокрастинации.md';
const MO_TRIGGERS = ['Скучная', 'Бесплодность усилий', 'Сложная', 'Неструктурированная', 'Нет ценности', 'Нет награды внутри'];
const EXAMS_PATH = 'System/Practice/Пробники.md';
const ANCHOR_PATH = 'System/Practice/Якорь.md';
const BODY_PATH = 'System/Body/Measurements.md';
const FOCUS_SNAPSHOT_PATH = 'System/focus_snapshot.json';

function parseNum(v, fallback = 0) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : fallback;
  const m = String(v ?? '').replace(',', '.').match(/-?\d+(?:\.\d+)?/);
  if (!m) return fallback;
  const n = Number(m[0]);
  return Number.isFinite(n) ? n : fallback;
}

function parseBodyMeasurements(content) {
  const rows = [];
  for (const raw of String(content || '').split('\n')) {
    const line = raw.trim();
    if (!line.startsWith('|')) continue;
    const cells = line.slice(1, line.endsWith('|') ? -1 : undefined).split('|').map(s => s.trim());
    if (cells.length < 8 || !/^\d{4}-\d{2}-\d{2}$/.test(cells[0])) continue;
    const num = i => { const v = parseFloat(String(cells[i] || '').replace(',', '.')); return Number.isFinite(v) ? v : 0; };
    rows.push({ date: cells[0], weight: num(1), back: num(2), chest: num(3), waist: num(4), arm: num(5), thigh: num(6), calf: num(7) });
  }
  return rows.sort((a, b) => a.date.localeCompare(b.date));
}

function serializeBodyMeasurements(rows, today) {
  const sorted = [...rows].sort((a, b) => a.date.localeCompare(b.date));
  const f = v => (Number.isFinite(v) && v > 0 ? String(Math.round(v * 10) / 10) : '0');
  const lines = sorted.map(r => `| ${r.date} | ${f(r.weight)} | ${f(r.back)} | ${f(r.chest)} | ${f(r.waist)} | ${f(r.arm)} | ${f(r.thigh)} | ${f(r.calf)} |`);
  return `---\ncssclasses: [space-note]\ntype: body-measurements\nupdated: ${today}\n---\n# Замеры тела\n\n[[Dashboard|← SPACE]] · [[Фокус|Фокус]]\n\n| Дата | Вес | Спина | Грудь | Талия | Рука | Бедро | Голень |\n| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |\n${lines.join('\n')}\n`;
}

function parseEveningCheckout(content) {
  const pick = key => {
    const m = String(content || '').match(new RegExp(`\\*\\*${key}:\\*\\*\\s*(.*)`));
    return m ? m[1].trim() : '';
  };
  return { result: pick('Главный результат'), blocker: pick('Что мешало'), nextStep: pick('Первый шаг завтра') };
}
const EXAM_SUBJECTS = [
  { id: 'math', name: 'Математика', short: 'Матан', count: 19, maxPrimary: 32 },
  { id: 'rus', name: 'Русский', short: 'Русский', count: 27, maxPrimary: 50 },
  { id: 'inf', name: 'Информатика', short: 'Инфа', count: 27, maxPrimary: 29 }
];
const BUG_TAGS = ['Глитч', 'Формула', 'Метод', 'Не знаю', 'Сомнения ?'];
const DAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const DEFAULTS = { openOnStartup: true };
const LIBRARY_SPACES = [
  { title:'ЕГЭ / 300', path:'03_Knowledge/ЕГЭ/', icon:'graduation-cap', note:'Русский, математика, информатика' },
  { title:'English', path:'03_Knowledge/English/', icon:'languages', note:'Грамматика, ошибки, словарь' },
  { title:'Код & системы', path:'03_Knowledge/Программирование/', icon:'terminal', note:'Go, Django, проекты и практика' },
  { title:'Мышление', path:'03_Knowledge/Мышление и Продуктивность/', icon:'brain', note:'Конспекты и упражнения' },
  { title:'Спорт', path:'03_Knowledge/Спорт/', icon:'dumbbell', note:'Программа и прогрессия' },
  { title:'Жизнь & проекты', path:'01_Domains/', icon:'orbit', note:'Личные области и направления' }
];
const RULES_MAP = {
  7:['03_Knowledge/ЕГЭ/Русский/Номера/Задание 7 (формы слова)/Правила'],
  8:['03_Knowledge/ЕГЭ/Русский/Номера/!!! Задание 8 (синтаксические нормы)/Правила'],
  9:['03_Knowledge/ЕГЭ/Русский/Номера/Задание 9 (корни)/Правила'],
  10:['03_Knowledge/ЕГЭ/Русский/Номера/Задание 10 (приставки)/Правила'],
  11:['03_Knowledge/ЕГЭ/Русский/Номера/Задание 11 (Суффиксы)/Правила'],
  12:['03_Knowledge/ЕГЭ/Русский/Номера/Задание 12 (окончание главголов и суффиксы причастий)/Правила'],
  13:['03_Knowledge/ЕГЭ/Русский/Номера/Задание 13 (НЕ и НИ)/Правила'],
  15:['03_Knowledge/ЕГЭ/Русский/Номера/Задание 15 (Н и НН)/Правила'],
  16:['03_Knowledge/ЕГЭ/Русский/Номера/Задание 16 (ССП и однородные)/Правила'],
  17:['03_Knowledge/ЕГЭ/Русский/Номера/Задание 17 (прич и дееприч оборот)/Правила'],
  18:['03_Knowledge/ЕГЭ/Русский/Номера/Задание 18 (вводные слова и обращения)/Правила'],
  19:['03_Knowledge/ЕГЭ/Русский/Номера/Задание 19 (СПП)/Правила'],
  20:['03_Knowledge/ЕГЭ/Русский/Номера/Задание 20 (Сп с разными видами связей)/Правила'],
  22:['03_Knowledge/ЕГЭ/Русский/Номера/Задание 22 (средства выразительности)/Правила']
};
const VOCAB_MAP = {
  4:['03_Knowledge/ЕГЭ/Русский/00_Словник_Ударения'],
  5:['03_Knowledge/ЕГЭ/Русский/Номера/Задание 5 (паронимы)/Словник паронимов'],
  7:['03_Knowledge/ЕГЭ/Русский/Номера/Задание 7 (формы слова)/Ошибки квизы'],
  8:['03_Knowledge/ЕГЭ/Русский/Номера/!!! Задание 8 (синтаксические нормы)/Ошибки в квизах'],
  9:['03_Knowledge/ЕГЭ/Русский/Номера/Задание 9 (корни)/Словарь'],
  10:['03_Knowledge/ЕГЭ/Русский/Номера/Задание 10 (приставки)/Словарь','03_Knowledge/ЕГЭ/Русский/Номера/Задание 10 (приставки)/Ошибки квизы'],
  11:['03_Knowledge/ЕГЭ/Русский/Номера/Задание 11 (Суффиксы)/словарь'],
  13:['03_Knowledge/ЕГЭ/Русский/Номера/Задание 13 (НЕ и НИ)/Словарь'],
  15:['03_Knowledge/ЕГЭ/Русский/Номера/Задание 15 (Н и НН)/Словник']
};
const DOC_MAP = {
  16:'03_Knowledge/ЕГЭ/Русский/Номера/Задание 16 (ССП и однородные)/словник.md',
  17:'03_Knowledge/ЕГЭ/Русский/Номера/Задание 17 (прич и дееприч оборот)/Словник.md',
  18:'03_Knowledge/ЕГЭ/Русский/Номера/Задание 18 (вводные слова и обращения)/Словник.md',
  19:'03_Knowledge/ЕГЭ/Русский/Номера/Задание 19 (СПП)/Словник.md'
};
function sortVocab(items) {
  return [...items].sort((a,b)=>{
    if(a.done!==b.done)return Number(a.done)-Number(b.done);
    const fa=Number(a.text.match(/\[fails:: (\d+)\]/)?.[1]||0),fb=Number(b.text.match(/\[fails:: (\d+)\]/)?.[1]||0);
    if(fa!==fb)return fb-fa;
    const da=a.text.match(/🗓️(\d{4}-\d{2}-\d{2})/)?.[1]||'',db=b.text.match(/🗓️(\d{4}-\d{2}-\d{2})/)?.[1]||'';
    return da.localeCompare(db);
  });
}
function sampleVocab(items, limit = 10, today = dateKey()) {
  if (!items.length) return [];
  const scored = items.map(item => {
    const fails = Number(item.text.match(/\[fails:: (\d+)\]/)?.[1] || 0);
    const dateStr = item.text.match(/🗓️(\d{4}-\d{2}-\d{2})/)?.[1] || null;
    const days = daysSince(dateStr, today);
    const w = 1 + (item.done ? 0 : 4) + fails * 6 + Math.min(days, 30) * 0.25;
    const key = Math.pow(Math.max(1e-9, Math.random()), 1 / w);
    return { item, key };
  });
  scored.sort((a, b) => b.key - a.key);
  return scored.slice(0, limit).map(x => x.item);
}
const fmt = n => Number(n || 0).toLocaleString('ru-RU', { maximumFractionDigits: 1 });
const pad = n => String(n).padStart(2, '0');
function dateKey(d = new Date()) { return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`; }
function fromKey(s) { return new Date(`${s}T12:00:00`); }
function shift(s, n) { const d = fromKey(s); d.setDate(d.getDate()+n); return dateKey(d); }
function monday(s = dateKey()) { const d = fromKey(s); return shift(s, -((d.getDay()+6)%7)); }
function weekKey(s = dateKey()) {
  const a = fromKey(s), d = new Date(Date.UTC(a.getFullYear(), a.getMonth(), a.getDate()));
  d.setUTCDate(d.getUTCDate()+4-(d.getUTCDay()||7));
  const y = d.getUTCFullYear(), start = new Date(Date.UTC(y,0,1));
  return `${y}-W${pad(Math.ceil((((d-start)/86400000)+1)/7))}`;
}
function weekStart(key) {
  const m = /^(\d{4})-W(\d{2})$/.exec(key);
  if (!m) return monday();
  return shift(monday(`${m[1]}-01-04`), (Number(m[2])-1)*7);
}
function plain(s) {
  return String(s).replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2')
    .replace(/\[\[([^\]]+)\]\]/g, '$1').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*_`]/g, '').replace(/(?:^|\s)#(?:focus|q1)\b/g, '').trim();
}
function isEnglishTask(t) {
  return /^(?:🇬🇧\s*)?(?:английский|english)(?=$|[\s.,:;!?(])/i.test(t?.label || plain(t?.text || ''));
}
function frontmatter(text) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text);
  try { return match ? parseYaml(match[1]) || {} : {}; } catch (_) { return {}; }
}
function parseTasks(content, path) {
  const rows = content.split('\n'), result = [], headings = [];
  let fence = null, yaml = rows[0]?.trim() === '---', day = path.startsWith(DAY) ? path.slice(DAY.length,-3) : null;
  for (let i=0; i<rows.length; i++) {
    const row = rows[i].replace(/\r$/, '');
    if (yaml) { if (i>0 && row.trim() === '---') yaml = false; continue; }
    const f = /^\s*(`{3,}|~{3,})/.exec(row);
    if (f) { if (!fence) fence=f[1]; else if (f[1][0]===fence[0] && f[1].length>=fence.length) fence=null; continue; }
    if (fence) continue;
    const h = /^(#{1,6})\s+(.+)$/.exec(row);
    if (h) {
      while (headings.length && headings[headings.length-1].depth>=h[1].length) headings.pop();
      headings.push({ depth:h[1].length, title:h[2] });
      const dated = [...headings].reverse().map(x => x.title.match(/\d{4}-\d{2}-\d{2}/)?.[0]).find(Boolean);
      day = dated || (path.startsWith(DAY) ? path.slice(DAY.length,-3) : null);
      continue;
    }
    const m = /^(\s*(?:[-*+]|\d+[.)])\s+\[)([ xX/\-])\]\s+(.+)$/.exec(row);
    if (!m || !m[3].trim() || m[2]==='-') continue;
    const section = headings.map(h=>h.title).join(' / ');
    if (/спринт|чекаут|checkout/i.test(section)) continue;
    const text=m[3].trim();
    if (!plain(text)) continue;
    result.push({ path, row:i, raw:rows[i], text, label:plain(text), done:/x/i.test(m[2]),
      date:day, section, focus:/(?:^|\s)#(?:focus|q1)\b/.test(text), prefix:m[1] });
  }
  return result;
}
function setNumber(content, key, change) {
  const fm=frontmatter(content), current=Number(fm[key])||0, next=Math.round(change(current)*10000)/10000;
  if (!Number.isFinite(next)) throw new Error('Некорректное число');
  const block=/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(content);
  if (!block) return `---\n${key}: ${next}\n---\n${content}`;
  const re=new RegExp(`^${key}:[^\\r\\n]*`, 'm');
  const body=re.test(block[1]) ? block[1].replace(re,`${key}: ${next}`) : `${block[1]}\n${key}: ${next}`;
  return `---\n${body}\n---\n${content.slice(block[0].length)}`;
}
function appendSection(content, heading, text) {
  const lines=content.split('\n'), index=lines.findIndex(x=>x.trim()===heading);
  if (index<0) return `${content.trimEnd()}\n\n${heading}\n${text}\n`;
  const depth=/^#+/.exec(heading)[0].length;
  let end=index+1;
  while(end<lines.length && !new RegExp(`^#{1,${depth}}\\s`).test(lines[end])) end++;
  while(end>index+1 && !lines[end-1].trim()) end--;
  lines.splice(end,0,text);return lines.join('\n');
}
function dayContent(key) {
  const dow=DAYS[(fromKey(key).getDay()+6)%7], wk=weekKey(key);
  return `---\ntype: day\ncssclasses: [space-note]\ntags: [day]\nweek: "[[${WEEK}${wk}]]"\nwork_time: 0\nege_time: 0\ngym_weight: 0\ncns_status: ok\n---\n# ${dow} / ${key}\n\n[[Dashboard|← SPACE]] · [[${WEEK}${wk}|План недели]]\n\n## План из недели\n![[${WEEK}${wk}#${dow} — ${key}]]\n\n### 🎯 Оперативные задачи\n\n## Заметки\n\n## Вечерний чекаут · 30 секунд\n- **Главный результат:**\n- **Что мешало:**\n- **Первый шаг завтра:**\n`;
}
function weekContent(key) {
  const start=weekStart(key);
  return `---\ntype: week\ncssclasses: [space-note]\ntags: [week]\nrus_score:\nmath_score:\ninf_score:\n---\n# Неделя ${key.split('-W')[1]} / ${start} — ${shift(start,6)}\n\n[[Dashboard|← SPACE]]\n\n> [!focus] Главное на неделю\n> Один результат, который сделает эту неделю полезной.\n\n## Ритм недели\n\n\`\`\`dataview\nTABLE work_time AS "Код, ч", ege_time AS "Учёба, ч", gym_weight AS "Зал, кг"\nFROM "02_Log/Days"\nWHERE file.name >= "${start}" AND file.name <= "${shift(start,6)}"\nSORT file.name ASC\n\`\`\`\n\n## План по дням\n\n${DAYS.map((d,i)=>`#### ${d} — ${shift(start,i)}\n- [ ] Английский\n- [ ] Повторение русский\n\n`).join('')}## Итоги\n- **Получилось:**\n- **Изменить на следующей неделе:**\n`;
}
function scoreValues(value) {
  if(value===null||value===undefined||value===''||typeof value==='boolean')return [];
  const parts=Array.isArray(value)?value.flatMap(scoreValues):typeof value==='string'?value.split(/[,;]+/).map(s=>s.trim()).filter(Boolean):[value];
  return parts.map(Number).filter(n=>Number.isFinite(n)&&n>=0);
}
function isoDate(value) {
  if(!value)return null;
  if(typeof value==='string'){const match=value.match(/^\d{4}-\d{2}-\d{2}/);return match?.[0]||null;}
  if(value instanceof Date&&!Number.isNaN(value.valueOf()))return dateKey(value);
  if(typeof value.toISODate==='function')return value.toISODate();
  return null;
}
function daysSince(value,today=dateKey()) {const key=isoDate(value);return key?Math.max(0,Math.round((fromKey(today)-fromKey(key))/86400000)):9999;}
function vocabParts(text) {
  const clean=String(text).replace(/\[fails:: \d+\]/g,'').replace(/ 🗓️\d{4}-\d{2}-\d{2}/g,'').trim();
  const answer=clean.match(/<details>[\s\S]*?<\/summary>([\s\S]*?)<\/details>/i)?.[1]?.trim()||'Ответ спрятан в источнике';
  return {prompt:clean.replace(/<details>[\s\S]*?<\/details>/gi,'').replace(/\*\*/g,'').trim(),answer};
}
function renderInlineMd(el, text) {
  const tokens=[];
  let s=String(text||'').replace(/<br\s*\/?>/gi,'\n').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  s=s.replace(/`([^`\n]+)`/g,(_,c)=>{const i=tokens.length;tokens.push(`<code>${c}</code>`);return `\x00${i}\x00`;});
  s=s.replace(/\*\*([\s\S]+?)\*\*/g,'<strong>$1</strong>').replace(/(^|[^\w*])\*([^*\n]+)\*(?=[^\w*]|$)/g,'$1<em>$2</em>');
  s=s.replace(/\x00(\d+)\x00/g,(_,i)=>tokens[Number(i)]).replace(/\n/g,'<br>');
  el.innerHTML=s;
}
function quizLabel(text,index) { return String(text).match(/\(([^)]+)\)/)?.[1]||`КВИЗ #${index+1}`; }
function wheelZone(score) { return score<=5?'🔴':score===6?'🟡':'🟢'; }
function wheelBar(score) { const n=Math.max(0,Math.min(10,Math.round(score)));return '█'.repeat(n)+'░'.repeat(10-n); }
function parseWheel(content) {
  const sectors=[], blocks=String(content).split(/^###\s+/m).slice(1);
  for(const block of blocks){
    const lines=block.split('\n'), head=lines[0]?.trim()||'';
    const m=/^(?:\d+\.\s*)?(.+?)\s*[—·-]\s*`?(\d+(?:\.\d+)?)\s*\/\s*10`?\s*$/.exec(head);
    if(!m)continue;
    const body=lines.slice(1).join('\n');
    const get=key=>body.match(new RegExp(`^-\\s*\\*\\*${key}:\\*\\*\\s*(.+)$`,'m'))?.[1]?.trim()||'';
    sectors.push({name:m[1].trim(),score:Math.max(1,Math.min(10,Number(m[2]))),pain:get('Что не устраивает'),ideal:get('Критерий 10/10'),step:get('Ближайший шаг')});
  }
  return sectors;
}
function serializeWheel(content, sectors, today=dateKey()) {
  const [y,m,d]=today.split('-'), ruDate=`${d}.${m}.${y}`;
  let out=String(content);
  if(/^updated:\s*[^\r\n]*/m.test(out))out=out.replace(/^updated:\s*[^\r\n]*/m,`updated: ${today}`);
  const tableRows=sectors.map(s=>`| **${s.name}** | \`${s.score}/10\` | \`${wheelBar(s.score)}\` | ${wheelZone(s.score)} |`).join('\n');
  const tableBlock=`## Срез · ${ruDate}\n\n| Сектор | Оценка | Шкала | Зона |\n| :--- | :---: | :--- | :---: |\n${tableRows}`;
  if(/## Срез[^\n]*\n[\s\S]*?(?=\n---|\n## )/.test(out))out=out.replace(/## Срез[^\n]*\n[\s\S]*?(?=\n---|\n## )/,`${tableBlock}\n`);
  const detailBlocks=sectors.map((s,i)=>{
    const rows=[`- **Что не устраивает:** ${s.pain||'—'}`,`- **Критерий 10/10:** ${s.ideal||'—'}`];
    if(s.step)rows.push(`- **Ближайший шаг:** ${s.step}`);
    return `### ${i+1}. ${s.name} — \`${s.score}/10\`\n${rows.join('\n')}`;
  }).join('\n\n');
  if(/## Разбор по сферам\n[\s\S]*?(?=\n---|\n## История)/.test(out))out=out.replace(/## Разбор по сферам\n[\s\S]*?(?=\n---|\n## История)/,`## Разбор по сферам\n\n${detailBlocks}\n`);
  const histEntry=`- **${ruDate}:** ${sectors.map(s=>`${s.name} \`${s.score}\``).join(' · ')}`;
  if(/## История замеров\n/.test(out)){
    const lineRe=new RegExp(`^-\\s*\\*\\*${ruDate.replace(/\./g,'\\.')}:\\*\\*.*$`,'m');
    if(lineRe.test(out))out=out.replace(lineRe,histEntry);
    else out=out.replace(/## История замеров\n/,`## История замеров\n${histEntry}\n`);
  }
  return out;
}
function parseTriggers(content) {
  const items=[];
  for(const raw of String(content).split('\n')){
    const line=raw.trim();
    if(!line.startsWith('|')||/^\|[\s:-]+\|/.test(line)||/\|\s*Задача\s*\|/.test(line))continue;
    const cols=line.slice(1,-1).split('|').map(c=>c.trim());
    if(cols.length<3||!cols[0])continue;
    const task=cols[0].replace(/^\*\*(.+)\*\*$/,'$1').trim();
    const triggers=cols[1].split(',').map(x=>x.trim()).filter(Boolean);
    const contra=cols[2];
    if(task)items.push({task,triggers,contra});
  }
  return items;
}
function serializeTriggers(content, items, today=dateKey()) {
  let out=String(content);
  if(/^updated:\s*[^\r\n]*/m.test(out))out=out.replace(/^updated:\s*[^\r\n]*/m,`updated: ${today}`);
  const esc=s=>String(s||'').replace(/\|/g,'/').replace(/[\r\n]+/g,' ').trim();
  const rows=items.map(x=>`| **${esc(x.task)}** | ${esc((x.triggers||[]).join(', '))||'—'} | ${esc(x.contra)||'—'} |`).join('\n');
  const table=`## Разбор задач и контры\n\n| Задача | Триггеры | Контра (рабочий формат) |\n| :--- | :--- | :--- |\n${rows?rows+'\n':''}`;
  if(/## Разбор задач и контры[\s\S]*/.test(out))return out.replace(/## Разбор задач и контры[\s\S]*/,table);
  return `${out.trimEnd()}\n\n${table}`;
}
function parseExamNums(str) {
  if (!str || /^[—\-–\s]+$/.test(str)) return [];
  return [...new Set(String(str).split(/[,;\s]+/).map(x => Number(x.replace(/^№/, ''))).filter(n => Number.isInteger(n) && n > 0))].sort((a, b) => a - b);
}
function parseExams(content) {
  const subjects = { math: { bugs: [], history: [] }, rus: { bugs: [], history: [] }, inf: { bugs: [], history: [] } };
  let curSub = null, curSec = null;
  const rows = String(content || '').split('\n');
  for (let i = 0; i < rows.length; i++) {
    const raw = rows[i].replace(/\r$/, ''), line = raw.trim();
    if (!line) continue;
    const h2 = /^##\s+(.+)$/.exec(line);
    if (h2) {
      const t = h2[1].toLowerCase();
      curSub = EXAM_SUBJECTS.find(s => t.includes(s.name.toLowerCase()) || t.includes(s.short.toLowerCase()))?.id || null;
      curSec = null;
      continue;
    }
    const h3 = /^###\s+(.+)$/.exec(line);
    if (h3 && curSub) {
      const t = h3[1].toLowerCase();
      curSec = t.includes('ошиб') ? 'bugs' : t.includes('истор') ? 'history' : null;
      continue;
    }
    if (!curSub || !curSec) continue;
    if (curSec === 'bugs') {
      const bm = /^-\s+\[([ xX])\]\s+(?:№\s*(\d+)\s+)?(?:\[([^\]]+)\]\s*)?(.+)$/.exec(line);
      if (!bm) continue;
      let rest = bm[4].trim(), date = '', source = '';
      const dm = /^(.*?)\s*\((\d{4}-\d{2}-\d{2})\)\s*$/.exec(rest);
      if (dm) { rest = dm[1].trim(); date = dm[2]; }
      const sep = rest.lastIndexOf('·');
      if (sep > 0) { source = rest.slice(sep + 1).trim(); rest = rest.slice(0, sep).trim(); }
      subjects[curSub].bugs.push({
        id: `${curSub}:${i}`, row: i, subject: curSub, done: /x/i.test(bm[1]),
        num: bm[2] ? Number(bm[2]) : null, tag: bm[3]?.trim() || 'Метод',
        note: rest, source, date, raw
      });
    } else if (curSec === 'history') {
      const hm = /^-\s+\*\*(\d{4}-\d{2}-\d{2})\s*·\s*([^*]+)\*\*\s*\|\s*`?(\d+)\s*\/\s*(\d+)`?\s*\(`?(\d+)(?:\s*б\.?)?`?\)(.*)$/.exec(line);
      if (!hm) continue;
      const tail = hm[6] || '';
      const errors = parseExamNums(tail.match(/Ошибки:\s*`?([^|`\n]+)`?/i)?.[1]);
      const doubts = parseExamNums(tail.match(/Сомнения:\s*`?([^|`\n]+)`?/i)?.[1]);
      subjects[curSub].history.push({
        id: `${curSub}:h:${i}`, row: i, subject: curSub, date: hm[1], title: hm[2].trim(),
        primary: Number(hm[3]), maxPrimary: Number(hm[4]), score: Number(hm[5]),
        errors, doubts, raw
      });
    }
  }
  return subjects;
}
function parseAnchor(content, fm = {}) {
  const act = fm.active;
  if (act === false || String(act).toLowerCase() === 'false') return null;
  const items = [];
  for (const raw of String(content || '').replace(/^---\n[\s\S]*?\n---\n?/, '').split('\n')) {
    const m = /^[-*]\s+(?!\[[ xX]\])(.+)$/.exec(raw.trim());
    if (!m) continue;
    const body = m[1].trim();
    const bm = /^\*\*([^*]+)\*\*\s*[:—-]\s*(.+)$/.exec(body);
    items.push(bm ? { title: bm[1].trim(), text: bm[2].trim() } : { title: '', text: body.replace(/\*\*/g, '') });
  }
  if (!items.length) return null;
  return { label: String(fm.label || 'ANCHOR / ЯКОРЬ'), items: items.slice(0, 6) };
}
function serializeExams(subjects, today = dateKey()) {
  const wk = weekKey(today);
  const blocks = EXAM_SUBJECTS.map(sub => {
    const data = subjects[sub.id] || { bugs: [], history: [] };
    const bugLines = data.bugs.map(b => {
      const numPart = b.num ? `№${pad(b.num)} ` : '';
      const tagPart = `[${b.tag || 'Метод'}] `;
      const srcPart = b.source ? ` · ${b.source}` : '';
      const datePart = b.date ? ` (${b.date})` : '';
      return `- [${b.done ? 'x' : ' '}] ${numPart}${tagPart}${b.note || 'Без описания'}${srcPart}${datePart}`;
    });
    const histSorted = [...data.history].sort((a, b) => b.date.localeCompare(a.date));
    const histLines = histSorted.map(e => {
      const errStr = e.errors?.length ? e.errors.join(', ') : '—';
      const dbtStr = e.doubts?.length ? e.doubts.join(', ') : '—';
      return `- **${e.date} · ${e.title}** | \`${e.primary}/${e.maxPrimary}\` (\`${e.score} б.\`) | Ошибки: \`${errStr}\` | Сомнения: \`${dbtStr}\``;
    });
    return `## ${sub.name}\n\n### Ошибки и ремонт\n${bugLines.join('\n')}${bugLines.length ? '\n' : ''}\n### История пробников\n${histLines.join('\n')}${histLines.length ? '\n' : ''}`;
  });
  return `---\ncssclasses: [space-note]\ntype: exams-tracker\nupdated: ${today}\n---\n# Пробники и радар ошибок\n\n[[Dashboard|← SPACE]] · [[${WEEK}${wk}|План недели]]\n\n${blocks.join('\n')}`;
}
function computeExamMatrix(subjectMeta, subjectData) {
  const bugs = subjectData?.bugs || [], history = subjectData?.history || [];
  const sortedHistory = [...history].sort((a, b) => a.date.localeCompare(b.date));
  const maxNum = Math.max(subjectMeta.count, ...bugs.map(b => b.num || 0), ...sortedHistory.flatMap(e => [...e.errors, ...e.doubts]));
  const latest = sortedHistory.at(-1) || null;
  const prev = sortedHistory.length > 1 ? sortedHistory.at(-2) : null;
  const tiles = [];
  for (let n = 1; n <= maxNum; n++) {
    const numBugs = bugs.filter(b => b.num === n);
    const activeBugs = numBugs.filter(b => !b.done);
    const resolvedBugs = numBugs.filter(b => b.done);
    const histFails = sortedHistory.filter(e => e.errors.includes(n)).length;
    const standaloneFails = numBugs.filter(b => !sortedHistory.some(e => e.title === b.source && e.errors.includes(n))).length;
    const failCount = histFails + standaloneFails;
    const inLatestError = latest ? latest.errors.includes(n) : false;
    const inLatestDoubt = latest ? latest.doubts.includes(n) : false;
    let cleanStreak = 0;
    for (let i = sortedHistory.length - 1; i >= 0; i--) {
      if (sortedHistory[i].errors.includes(n) || sortedHistory[i].doubts.includes(n)) break;
      cleanStreak++;
    }
    let status = 'idle';
    if (activeBugs.length > 0 || inLatestError) status = 'bug';
    else if (inLatestDoubt) status = 'warn';
    else if (sortedHistory.length > 0 && (failCount > 0 || resolvedBugs.length > 0)) status = cleanStreak >= 3 ? 'ok' : 'recovered';
    else if (resolvedBugs.length > 0) status = 'warn';
    else if (sortedHistory.length > 0) status = 'ok';
    tiles.push({ num: n, status, failCount, activeCount: activeBugs.length, inLatestError, inLatestDoubt });
  }
  const activeCount = bugs.filter(b => !b.done).length;
  const glitchLatest = latest
    ? bugs.filter(b => b.tag === 'Глитч' && (b.source === latest.title || b.date === latest.date)).length
    : bugs.filter(b => !b.done && b.tag === 'Глитч').length;
  const bugTiles = tiles.filter(t => t.status === 'bug').length;
  const warnTiles = tiles.filter(t => t.status === 'warn').length;
  const cleanCount = tiles.filter(t => t.status === 'ok' || t.status === 'recovered').length;
  return { count: maxNum, tiles, latest, prev, sortedHistory, activeCount, glitchLatest, bugTiles, warnTiles, cleanCount };
}
function element(parent, tag, cls, text) {
  const el=document.createElement(tag);if(cls) el.className=cls;if(text!==undefined) el.textContent=String(text);parent.appendChild(el);return el;
}
function icon(parent,name,cls='ns-icon') { const el=element(parent,'span',cls);setIcon(el,name);return el; }
function button(parent,label,fn,cls='ns-button',glyph) {
  const el=element(parent,'button',cls);el.type='button';if(glyph) icon(el,glyph);element(el,'span','',label);
  el.addEventListener('click',()=>{Promise.resolve().then(()=>fn(el)).catch(report);});return el;
}
function report(err) { console.error('[Nothing Space]',err);new Notice(`SPACE: ${err.message||err}`); }
function label(parent,left,right) { const el=element(parent,'div','ns-label');element(el,'span','',left);if(right)element(el,'span','ns-muted',right);return el; }
function dayRemText() {
  const d = new Date(), mins = d.getHours() * 60 + d.getMinutes();
  const left = Math.max(0, 23 * 60 - mins);
  const pct = Math.min(100, Math.max(0, Math.round(((mins - 7 * 60) / (16 * 60)) * 100)));
  return left > 0 ? `DAY ${pct}% · ${Math.floor(left / 60)}H ${left % 60}M TO 23:00` : 'REST TIME · 23:00+';
}
function card(parent,cls='') { return element(parent,'section',`ns-card ${cls}`); }
function input(parent,placeholder,cls='ns-input') { const el=element(parent,'input',cls);el.type='text';el.placeholder=placeholder;el.setAttribute('aria-label',placeholder);return el; }
function linkButton(parent,text,path,plugin,cls='ns-text-link') { return button(parent,text,()=>plugin.open(path),cls,'arrow-up-right'); }

class NoteFinder extends FuzzySuggestModal {
  constructor(plugin) { super(plugin.app);this.plugin=plugin;this.setPlaceholder('Найти заметку, конспект или canvas…'); }
  getItems() { return this.app.vault.getFiles().filter(f=>['md','canvas','base'].includes(f.extension)&&!f.path.startsWith('System/Backups/')&&!f.path.startsWith('System/Nothing Space/backups/')&&!f.path.startsWith('Archive/')); }
  getItemText(f) { return `${f.basename}   ·   ${f.parent?.path||''}`; }
  onChooseItem(f,e) { this.plugin.open(f.path,!!(e?.ctrlKey||e?.metaKey)); }
}
class CaptureModal extends Modal {
  constructor(plugin,mode='note') { super(plugin.app);this.plugin=plugin;this.mode=mode; }
  onOpen() {
    this.modalEl.addClass('ns-modal');const c=this.contentEl;
    label(c,'QUICK CAPTURE','LOCAL / FIRST');element(c,'h2','ns-modal-title','Освободи голову.');
    const tabs=element(c,'div','ns-segment');
    const task=button(tabs,'Задача на сегодня',()=>select('task'),'ns-segment-button');
    const note=button(tabs,'Мысль во входящие',()=>select('note'),'ns-segment-button');
    const field=element(c,'textarea','ns-capture-text');field.rows=5;field.setAttribute('aria-label','Текст записи');
    const hint=element(c,'p','ns-muted');
    const select=mode=>{this.mode=mode;task.classList.toggle('is-active',mode==='task');note.classList.toggle('is-active',mode==='note');field.placeholder=mode==='task'?'Один конкретный следующий шаг…':'Идея, вопрос, ссылка — запиши как есть.';hint.textContent=mode==='task'?'В план недели на сегодня; если его нет — в дневную заметку.':'Отдельная заметка в 00_Inbox. Можно разобрать позже.';};select(this.mode);
    const footer=element(c,'div','ns-modal-footer');element(footer,'span','ns-kbd','Ctrl / ⌘ + Enter');
    const save=button(footer,'Сохранить',async()=>{
      if(!field.value.trim()) {field.focus();return;}save.disabled=true;
      try { if(this.mode==='task') await this.plugin.addTask(field.value);else await this.plugin.capture(field.value);this.close(); }
      finally {save.disabled=false;}
    },'ns-button ns-primary','arrow-up-right');
    field.addEventListener('keydown',e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();save.click();}});field.focus();
  }
  onClose() { this.contentEl.empty(); }
}
class WheelEditModal extends Modal {
  constructor(plugin,sectors,index=-1){super(plugin.app);this.plugin=plugin;this.sectors=sectors;this.index=index;}
  onOpen(){
    this.modalEl.addClass('ns-modal');const c=this.contentEl;
    const isNew=this.index<0,cur=isNew?{name:'',score:5,pain:'',ideal:'',step:''}:{...this.sectors[this.index]};
    label(c,'КОЛЕСО БАЛАНСА',isNew?'НОВЫЙ СЕКТОР':`СЕКТОР ${this.index+1}`);
    element(c,'h2','ns-modal-title',isNew?'Добавить сферу':cur.name);
    const nameLabel=element(c,'div','ns-field-label','Название сферы');
    const nameIn=input(c,'Например: ЗНТ, Учёба, Спорт…');nameIn.value=cur.name;
    let score=cur.score;
    element(c,'div','ns-field-label','Оценка (1–10)');
    const pills=element(c,'div','ns-score-pills');
    const pillBtns=[];
    for(let i=1;i<=10;i++){
      const b=button(pills,String(i),()=>{score=i;pillBtns.forEach((btn,idx)=>btn.classList.toggle('is-active',idx+1===score));},`ns-score-pill ${i===score?'is-active':''}`);
      pillBtns.push(b);
    }
    element(c,'div','ns-field-label','Что не устраивает');
    const painIn=element(c,'textarea','ns-capture-text ns-modal-area');painIn.rows=2;painIn.value=cur.pain;painIn.placeholder='Конкретные факты, без общих слов…';
    element(c,'div','ns-field-label','Критерий 10/10');
    const idealIn=element(c,'textarea','ns-capture-text ns-modal-area');idealIn.rows=2;idealIn.value=cur.ideal;idealIn.placeholder='Что должно быть в реальности на десятку…';
    element(c,'div','ns-field-label','Ближайший шаг (необязательно)');
    const stepIn=input(c,'Одно конкретное действие…');stepIn.value=cur.step||'';
    const footer=element(c,'div','ns-modal-footer');
    if(!isNew&&this.sectors.length>3){
      button(footer,'Удалить',async()=>{
        const next=this.sectors.filter((_,idx)=>idx!==this.index);
        await this.plugin.saveWheel(next);this.close();
      },'ns-button ns-danger-btn','trash-2');
    }else element(footer,'span','ns-kbd','Редактирование синхронизируется с Markdown');
    const save=button(footer,'Сохранить',async()=>{
      const name=nameIn.value.trim();if(!name){nameIn.focus();return;}
      save.disabled=true;
      try{
        const item={name,score,pain:painIn.value.trim(),ideal:idealIn.value.trim(),step:stepIn.value.trim()};
        const next=isNew?[...this.sectors,item]:this.sectors.map((s,idx)=>idx===this.index?item:s);
        await this.plugin.saveWheel(next);this.close();
      }finally{save.disabled=false;}
    },'ns-button ns-primary','check');
    nameIn.focus();
  }
  onClose(){this.contentEl.empty();}
}
class TriggerEditModal extends Modal {
  constructor(plugin,items,index=-1){super(plugin.app);this.plugin=plugin;this.items=items;this.index=index;}
  onOpen(){
    this.modalEl.addClass('ns-modal');const c=this.contentEl;
    const isNew=this.index<0,cur=isNew?{task:'',triggers:[],contra:''}:{...this.items[this.index],triggers:[...(this.items[this.index].triggers||[])]};
    label(c,'ТРИГГЕРЫ ПРОКРАСТИНАЦИИ',isNew?'НОВЫЙ РАЗБОР':`ЗАДАЧА ${this.index+1}`);
    element(c,'h2','ns-modal-title',isNew?'Разобрать задачу':cur.task);
    element(c,'div','ns-field-label','Задача');
    const taskIn=input(c,'Например: Веб 1–18 по планику на 4 часа…');taskIn.value=cur.task;
    element(c,'div','ns-field-label','Триггеры МО (выбери что бьёт)');
    const selected=new Set(cur.triggers);
    const pills=element(c,'div','ns-trigger-pills');
    MO_TRIGGERS.forEach(t=>{
      button(pills,t,()=>{if(selected.has(t))selected.delete(t);else selected.add(t);pills.querySelectorAll('.ns-trigger-pill').forEach((b,i)=>b.classList.toggle('is-active',selected.has(MO_TRIGGERS[i])));},`ns-trigger-pill ${selected.has(t)?'is-active':''}`);
    });
    element(c,'div','ns-field-label','Контра (рабочий формат)');
    const contraIn=element(c,'textarea','ns-capture-text ns-modal-area');contraIn.rows=3;contraIn.value=cur.contra;contraIn.placeholder='На сколько квантов/минут режем? В чём спарринг?';
    const footer=element(c,'div','ns-modal-footer');
    if(!isNew){
      button(footer,'Удалить',async()=>{
        const next=this.items.filter((_,idx)=>idx!==this.index);
        await this.plugin.saveTriggers(next);this.close();
      },'ns-button ns-danger-btn','trash-2');
    }else element(footer,'span','ns-kbd','Сохраняется в Триггеры прокрастинации.md');
    const save=button(footer,'Сохранить',async()=>{
      const task=taskIn.value.trim();if(!task){taskIn.focus();return;}
      save.disabled=true;
      try{
        const item={task,triggers:[...selected],contra:contraIn.value.trim()};
        const next=isNew?[...this.items,item]:this.items.map((x,idx)=>idx===this.index?item:x);
        await this.plugin.saveTriggers(next);this.close();
      }finally{save.disabled=false;}
    },'ns-button ns-primary','check');
    taskIn.focus();
  }
  onClose(){this.contentEl.empty();}
}
class ExamModal extends Modal {
  constructor(plugin, subjectId = 'math') { super(plugin.app); this.plugin = plugin; this.subjectId = subjectId; }
  onOpen() {
    this.modalEl.addClass('ns-modal ns-exam-modal');
    const c = this.contentEl;
    label(c, 'EXAMS / ERROR RADAR', 'НОВЫЙ ПРОБНИК');
    element(c, 'h2', 'ns-modal-title', 'Зафиксировать срез');

    let subjectId = this.subjectId;
    const selected = new Map(); // num -> { kind: 'error' | 'doubt', tag: string, note: string }
    const seg = element(c, 'div', 'ns-segment');
    const segBtns = new Map();

    const metaRow = element(c, 'div', 'ns-exam-modal-row');
    const titleWrap = element(metaRow, 'div', 'ns-exam-field');
    element(titleWrap, 'div', 'ns-field-label', 'Вариант / Источник');
    const titleIn = input(titleWrap, 'Напр: Школково №8 или ФИПИ');
    const dateWrap = element(metaRow, 'div', 'ns-exam-field ns-exam-field-sm');
    element(dateWrap, 'div', 'ns-field-label', 'Дата');
    const dateIn = element(dateWrap, 'input', 'ns-input'); dateIn.type = 'date'; dateIn.value = dateKey();

    const scoreRow = element(c, 'div', 'ns-exam-modal-row');
    const primWrap = element(scoreRow, 'div', 'ns-exam-field');
    const primLbl = element(primWrap, 'div', 'ns-field-label', 'Первичный балл');
    const primIn = element(primWrap, 'input', 'ns-input'); primIn.type = 'number'; primIn.min = '0'; primIn.placeholder = '0';
    const secWrap = element(scoreRow, 'div', 'ns-exam-field');
    element(secWrap, 'div', 'ns-field-label', 'Тестовый балл (0–100)');
    const secIn = element(secWrap, 'input', 'ns-input'); secIn.type = 'number'; secIn.min = '0'; secIn.max = '100'; secIn.placeholder = '0';

    element(c, 'div', 'ns-field-label', 'Нажми на номера сбоев (1 клик — ошибка, 2 клика — сомнение ?)');
    const numGrid = element(c, 'div', 'ns-exam-pick-grid');
    const detailWrap = element(c, 'div', 'ns-exam-pick-details');

    const renderDetails = () => {
      detailWrap.replaceChildren();
      const nums = [...selected.keys()].sort((a, b) => a - b);
      if (!nums.length) {
        element(detailWrap, 'p', 'ns-muted', 'Кликни по номерам выше, чтобы сразу указать тег причины.');
        return;
      }
      nums.forEach(n => {
        const entry = selected.get(n);
        const row = element(detailWrap, 'div', `ns-exam-pick-row is-${entry.kind}`);
        element(row, 'strong', 'ns-exam-pick-num', `№${pad(n)}`);
        const tagsBox = element(row, 'div', 'ns-exam-pick-tags');
        const tagList = entry.kind === 'doubt' ? ['Сомнения ?'] : ['Глитч', 'Формула', 'Метод', 'Не знаю'];
        tagList.forEach(tag => {
          button(tagsBox, tag, () => { entry.tag = tag; renderDetails(); }, `ns-tag-pill ${entry.tag === tag ? 'is-active' : ''}`);
        });
        const noteIn = input(row, entry.kind === 'doubt' ? 'В чем сомневался…' : 'Суть бага в 3 словах…', 'ns-input ns-exam-pick-note');
        noteIn.value = entry.note || '';
        noteIn.addEventListener('input', () => { entry.note = noteIn.value; });
      });
    };

    const renderGrid = () => {
      numGrid.replaceChildren();
      const sub = EXAM_SUBJECTS.find(s => s.id === subjectId) || EXAM_SUBJECTS[0];
      primLbl.textContent = `Первичный балл (из ${sub.maxPrimary})`;
      for (let n = 1; n <= sub.count; n++) {
        const st = selected.get(n);
        const cls = `ns-matrix-tile ${st ? (st.kind === 'error' ? 'is-bug' : 'is-warn') : 'is-idle'}`;
        const tile = button(numGrid, pad(n), () => {
          if (!selected.has(n)) selected.set(n, { kind: 'error', tag: 'Метод', note: '' });
          else if (selected.get(n).kind === 'error') selected.set(n, { kind: 'doubt', tag: 'Сомнения ?', note: selected.get(n).note || '' });
          else selected.delete(n);
          renderGrid();
          renderDetails();
        }, cls);
        if (st?.kind === 'doubt') element(tile, 'small', 'ns-tile-badge', '?');
      }
    };

    const switchSubject = id => {
      subjectId = id;
      selected.clear();
      segBtns.forEach((b, k) => b.classList.toggle('is-active', k === id));
      renderGrid();
      renderDetails();
    };
    EXAM_SUBJECTS.forEach(s => {
      segBtns.set(s.id, button(seg, s.name, () => switchSubject(s.id), `ns-segment-button ${s.id === subjectId ? 'is-active' : ''}`));
    });
    switchSubject(subjectId);

    const footer = element(c, 'div', 'ns-modal-footer');
    element(footer, 'span', 'ns-kbd', 'Запишется в System/Practice/Пробники.md');
    const save = button(footer, 'Сохранить срез', async () => {
      const sub = EXAM_SUBJECTS.find(s => s.id === subjectId) || EXAM_SUBJECTS[0];
      const title = titleIn.value.trim() || `Пробник ${dateIn.value || dateKey()}`;
      const primary = Number(primIn.value) || 0;
      const score = Number(secIn.value) || 0;
      const errors = [...selected.entries()].filter(([, v]) => v.kind === 'error').map(([k]) => k).sort((a, b) => a - b);
      const doubts = [...selected.entries()].filter(([, v]) => v.kind === 'doubt').map(([k]) => k).sort((a, b) => a - b);
      const bugs = [...selected.entries()].sort((a, b) => a[0] - b[0]).map(([num, v]) => ({
        num, tag: v.tag, note: v.note.trim() || (v.kind === 'doubt' ? 'Сомнение в решении (?)' : `Ошибка в №${pad(num)}`),
        source: title, date: dateIn.value || dateKey()
      }));
      save.disabled = true;
      try {
        await this.plugin.addExamRecord(subjectId, { date: dateIn.value || dateKey(), title, primary, maxPrimary: sub.maxPrimary, score, errors, doubts }, bugs);
        this.close();
      } finally { save.disabled = false; }
    }, 'ns-button ns-primary', 'check');
    titleIn.focus();
  }
  onClose() { this.contentEl.empty(); }
}
class SpaceView extends ItemView {
  constructor(leaf,plugin,type) { super(leaf);this.plugin=plugin;this.type=type; }
  getViewType() { return this.type; }
  getDisplayText() { return this.type===HOME?'SPACE':this.type===NAV?'Навигация':'Пульс'; }
  getIcon() { return this.type===HOME?'circle-dot':this.type===NAV?'panels-left-bottom':'activity'; }
  async onOpen() {
    this.contentEl.empty();this.contentEl.addClass('ns-view');
    this.ui=new SpaceUI(this.contentEl,this.plugin,this.type);this.plugin.interfaces.add(this.ui);await this.ui.refresh();
  }
  async onClose() { this.plugin.interfaces.delete(this.ui);this.ui?.destroy(); }
}
class InlineSpace extends MarkdownRenderChild {
  constructor(el,plugin,tab='overview') {super(el);this.plugin=plugin;this.tab=tab;}
  onload() {this.ui=new SpaceUI(this.containerEl,this.plugin,HOME);this.ui.tab=this.tab;this.plugin.interfaces.add(this.ui);this.ui.refresh().catch(report);}
  onunload() {this.plugin.interfaces.delete(this.ui);this.ui?.destroy();}
}

class SpaceUI {
  constructor(root,plugin,type) {
    this.root=root;this.p=plugin;this.type=type;this.tab='overview';this.dashMode='auto';this.bodyCompareDate=null;this.bodyPose='front';this.bodyGhost=true;this.taskFilter='today';this.generation=0;this.libraryQuery='';this.libraryMode='catalog';this.libraryFolder='';this.activeReviewNum=null;this.vocabState=new Map();this.examSubject='math';this.examFilterNum=null;this.examBugFilter='active';
    this.onFocusOut=()=>{
      window.clearTimeout(this.blurTimer);
      this.blurTimer=window.setTimeout(()=>{if(this.pendingRefresh&&!this.destroyed)this.refresh({background:true}).catch(report);},0);
    };
    root.addEventListener('focusout',this.onFocusOut);
  }
  destroy() {
    this.destroyed=true;this.generation++;
    window.clearTimeout(this.blurTimer);window.clearTimeout(this.enterTimer);
    this.root.removeEventListener('focusout',this.onFocusOut);
    this.focusCleanup?.();this.focusCleanup=null;
  }
  renderKey(d) {
    const pick=keys=>Object.fromEntries(keys.map(k=>[k,d[k]]));
    let visible;
    if(this.type===NAV)visible={inboxCount:d.inboxCount};
    else if(this.type===PULSE)visible={...pick(['today','weekEge','weekWork','weekEnglish','todayEnglishDone','inboxCount']),inbox:d.library.filter(f=>f.path.startsWith('00_Inbox/')).slice(0,2),days:Object.keys(d.activity).sort()};
    // Focus owns its data, polling and editing state. Vault events must not remount it.
    else if(this.tab==='focus')visible=null;
    else if(this.tab==='practice')visible=pick(['wheelPath','wheelSectors','practiceNotes']);
    else if(this.tab==='exams')visible=pick(['examsData']);
    else if(this.tab==='library')visible=pick(['library']);
    else if(this.tab==='body')visible={bodyRows:d.bodyRows,cmp:this.bodyCompareDate,pose:this.bodyPose,ghost:this.bodyGhost};
    else if(this.tab==='week')visible=pick(['today','weekTasks','weekEge','weekWork','weekEnglish','scores']);
    else visible={...pick(['today','todayFM','todayTasks','weekTasks','reviewItems','reviewDoneToday','allActiveBugs','activity','activeDays','anchor','inboxCount','focusRunning','eveningCheckout','bodyRows','recentGym','prevSameGym','weekGym','activeSubjectName']),mode:this.dashMode,recent:d.recent.slice(0,3),hour:new Date().getHours()};
    return JSON.stringify([this.type,this.tab,this.dashMode,this.bodyCompareDate,this.bodyPose,this.bodyGhost,this.taskFilter,this.libraryQuery,this.libraryMode,this.libraryFolder,this.activeReviewNum,this.examSubject,this.examFilterNum,this.examBugFilter,[...this.vocabState],visible],(_,v)=>v instanceof TFile?{path:v.path,mtime:v.stat.mtime,size:v.stat.size}:v);
  }
  async refresh({background=false,data=null,reuse=false}={}) {
    if(this.destroyed)return;
    const generation=++this.generation;
    data ||= (reuse && this.p.lastSnapshot) ? this.p.lastSnapshot : await this.p.snapshot();
    if(this.destroyed||generation!==this.generation)return;
    if(this.lastRenderKey===this.renderKey(data)){this.pendingRefresh=false;return;}
    const focus=this.root.contains(document.activeElement)?document.activeElement:null;
    if(background&&focus?.matches('input:not([type="checkbox"]):not([type="button"]):not([type="submit"]),textarea,select,[contenteditable="true"]')){this.pendingRefresh=true;return;}
    const field=focus?.dataset?.nsField, value=focus?.value, start=focus?.selectionStart, end=focus?.selectionEnd;
    const draft=this.root.querySelector('[data-ns-field="task"]')?.value;
    const root=this.root,route=`${this.type}:${this.tab}`,sameRoute=this.renderedRoute===route;
    const scroll=[];for(let el=root;el;el=el.parentElement)scroll.push([el,el.scrollTop,el.scrollLeft]);
    const details=sameRoute?[...root.querySelectorAll('details')].map(el=>el.open):[];
    const prompt=root.querySelector('.ns-vocab-prompt')?.textContent;
    const revealed=root.querySelector('.ns-vocab-answer')?.hidden===false;
    const staging=document.createElement('div'),previousCleanup=this.focusCleanup;
    this.focusCleanup=null;
    // Build off-screen; a failed render leaves the existing page intact.
    try {
      this.root=staging;
      if(this.type===NAV)this.navigation(data);else if(this.type===PULSE)this.pulse(data);else this.dashboard(data);
    } catch(err) {this.focusCleanup?.();this.focusCleanup=previousCleanup;throw err;}
    finally {this.root=root;}
    previousCleanup?.();
    window.clearTimeout(this.enterTimer);
    root.classList.add('ns-app');root.classList.toggle('ns-sidebar',this.type!==HOME);
    root.classList.toggle('ns-enter',!sameRoute);
    root.replaceChildren(...staging.childNodes);
    if(!sameRoute)this.enterTimer=window.setTimeout(()=>root.classList.remove('ns-enter'),620);
    root.querySelectorAll('details').forEach((el,i)=>{if(details[i]!==undefined)el.open=details[i];});
    if(sameRoute&&revealed&&prompt===root.querySelector('.ns-vocab-prompt')?.textContent){const answer=root.querySelector('.ns-vocab-answer');if(answer)answer.hidden=false;}
    if(draft){const task=this.root.querySelector('[data-ns-field="task"]');if(task)task.value=draft;}
    if(field) {const target=this.root.querySelector(`[data-ns-field="${field}"]`);if(target){target.value=value;target.focus({preventScroll:true});if(start!=null)target.setSelectionRange(start,end??start);}}
    for(const [el,top,left] of scroll){el.scrollTop=top;el.scrollLeft=left;}
    this.pendingRefresh=false;this.renderedRoute=route;this.lastRenderKey=this.renderKey(data);this.p.paintClock();
  }
  go(tab) {this.tab=tab;return this.refresh({reuse:true});}
  setMode(mode) {this.dashMode=mode;return this.refresh({reuse:true});}
  resolveMode(d) {
    if (this.dashMode !== 'auto') return { mode: this.dashMode, autoLabel: null };
    const now = new Date(), hr = now.getHours(), min = now.getMinutes(), dow = (now.getDay() + 6) % 7;
    if (d.focusRunning) {
      const sub = d.activeSubjectName ? d.activeSubjectName.toUpperCase() : 'ТАЙМЕР LIVE';
      return { mode: 'study', autoLabel: `УЧЁБА · ${sub}` };
    }
    const checkoutDone = Boolean(d.eveningCheckout?.result && d.eveningCheckout?.nextStep);
    if (hr >= 21 || (hr === 20 && min >= 30 && !checkoutDone)) return { mode: 'evening', autoLabel: 'ВЕЧЕР · ЧЕКАУТ' };
    const todayGym = (d.recentGym || []).find(x => x.date === d.today);
    const gymWeight = todayGym?.weight || parseNum(d.todayFM?.gym_weight);
    if ((gymWeight > 0 && hr < 21) || ([1, 3, 5].includes(dow) && hr >= 16 && hr < 21)) {
      return { mode: 'gym', autoLabel: gymWeight > 0 ? `ЗАЛ · ${Math.round(gymWeight).toLocaleString('ru-RU')} КГ` : 'ЗАЛ · ОКНО ТРЕНИРОВКИ' };
    }
    return { mode: 'study', autoLabel: 'УЧЁБА · 300 Б.' };
  }
  dashboard(d) {
    const shell=element(this.root,'div','ns-shell');
    const mast=element(shell,'header','ns-masthead');
    const brand=element(mast,'div','ns-brand');element(brand,'i','ns-led');element(brand,'span','','NOTHING / SPACE');
    const glyph=element(brand,'div',`ns-glyph ${d.focusRunning?'is-running':''}`);glyph.setAttribute('aria-hidden','true');glyph.title=d.focusRunning?'Таймер фокуса активен':'Nothing Space Glyph';for(let i=0;i<5;i++)element(glyph,'i',`ns-glyph-bar b-${i}`);
    const controls=element(mast,'div','ns-mast-controls');
    button(controls,'Найти заметку',()=>new NoteFinder(this.p).open(),'ns-search','search');
    button(controls,'Захватить',()=>new CaptureModal(this.p).open(),'ns-button ns-primary','plus');
    const tabs=element(shell,'nav','ns-main-tabs');tabs.setAttribute('aria-label','Разделы SPACE');
    [['overview','Обзор','01'],['week','Неделя','02'],['library','Библиотека','03'],['focus','Фокус','04'],['practice','Практика','05'],['exams','Пробники','06'],['body','Тело','07']].forEach(([tab,title,n])=>{
      const b=button(tabs,title,()=>this.go(tab),`ns-main-tab ${this.tab===tab?'is-active':''}`);element(b,'small','',n);b.setAttribute('aria-current',this.tab===tab?'page':'false');
    });
    const stamp=element(tabs,'span','ns-date-stamp',new Date().toLocaleDateString('ru-RU',{day:'numeric',month:'long',weekday:'short'}));
    if(this.tab==='overview')this.overview(shell,d);else if(this.tab==='week')this.week(shell,d);else if(this.tab==='focus')this.focus(shell,d);else if(this.tab==='practice')this.practice(shell,d);else if(this.tab==='exams')this.exams(shell,d);else if(this.tab==='body')this.body(shell,d);else this.library(shell,d);
    const footer=element(shell,'footer','ns-footer');element(footer,'span','','LESS NOISE. MORE MEANING.');
    button(footer,'Как это работает ↗',()=>this.p.open('System/Nothing Space/Начни здесь.md'),'ns-footer-link');
    element(footer,'span','','0xDeVoid / LOCAL EDITION');
  }
  overview(shell,d) {
    const { mode: activeMode, autoLabel } = this.resolveMode(d);
    const modeBar = element(shell, 'div', 'ns-mode-bar');
    const modeBtns = element(modeBar, 'div', 'ns-segment ns-mode-seg');
    [['auto','00 · Авто'],['study','01 · Учёба'],['gym','02 · Зал'],['evening','03 · Вечер']].forEach(([m, lbl]) => {
      button(modeBtns, lbl, () => this.setMode(m), `ns-segment-button ns-mode-btn ${this.dashMode === m ? 'is-active' : ''}`);
    });
    const modeStatus = element(modeBar, 'div', 'ns-mode-status');
    element(modeStatus, 'i', 'ns-live-dot');
    element(modeStatus, 'span', '', autoLabel ? `АВТО → ${autoLabel}` : `РУЧНОЙ · ${activeMode === 'study' ? 'УЧЁБА' : activeMode === 'gym' ? 'ЗАЛ' : 'ВЕЧЕР'}`);

    const hero=element(shell,'div','ns-hero-grid');
    const welcome=card(hero,'ns-hero');
    const hLab=label(welcome,'YOUR MIND, AT EASE.',dayRemText());
    hLab.lastElementChild?.classList.add('ns-day-rem');
    const heroH1=element(welcome,'h1','ns-hero-title','MAKE\nSPACE.');
    heroH1.title='Нажми на заголовок для смены девиза';
    const phrases = activeMode === 'gym'
      ? ['MAKE\nSPACE.', 'IRON\nFORM.', 'HEAVY\nDUTY.', 'PURE\nDRIVE.']
      : activeMode === 'evening'
      ? ['MAKE\nSPACE.', 'CLEAR\nMIND.', 'REST\nDEEP.', 'ZERO\nNOISE.']
      : ['MAKE\nSPACE.', 'NEXT\nHOLD.', 'ZERO\nNOISE.', '300\nPTS.'];
    let pIdx = 0, heroTimer = 0, heroAnim = false;
    const prevClean = this.focusCleanup;
    const dotGlyphs = ['░', '▒', '·', '+'];
    const runTypeCycle = () => {
      if (this.destroyed || !heroH1.isConnected || heroAnim) return;
      heroAnim = true;
      window.clearTimeout(heroTimer);
      const curText = heroH1.textContent || '';
      const nextText = phrases[(++pIdx) % phrases.length];
      let len = curText.length;
      const eraseStep = () => {
        if (this.destroyed || !heroH1.isConnected) { heroAnim = false; return; }
        if (len > 0) {
          len--;
          heroH1.textContent = curText.slice(0, len);
          heroTimer = window.setTimeout(eraseStep, 22);
        } else {
          let tLen = 0;
          const typeStep = () => {
            if (this.destroyed || !heroH1.isConnected) { heroAnim = false; return; }
            if (tLen < nextText.length) {
              const ch = nextText[tLen];
              tLen++;
              if (ch !== '\n' && ch !== ' ') {
                heroH1.textContent = nextText.slice(0, tLen - 1) + dotGlyphs[tLen % dotGlyphs.length];
                heroTimer = window.setTimeout(() => {
                  if (this.destroyed || !heroH1.isConnected) { heroAnim = false; return; }
                  heroH1.textContent = nextText.slice(0, tLen);
                  heroTimer = window.setTimeout(typeStep, 26);
                }, 22);
              } else {
                heroH1.textContent = nextText.slice(0, tLen);
                heroTimer = window.setTimeout(typeStep, 20);
              }
            } else {
              heroAnim = false;
              heroTimer = window.setTimeout(runTypeCycle, 6800);
            }
          };
          heroTimer = window.setTimeout(typeStep, 120);
        }
      };
      eraseStep();
    };
    heroTimer = window.setTimeout(runTypeCycle, 5500);
    // Cached cursor spotlight + orbit parallax + interactive radar ping
    let rafId = 0, cachedCards = null;
    const canHover = window.matchMedia?.('(hover: hover)')?.matches !== false;
    const onMove = ev => {
      if (rafId || !canHover) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        const rect = shell.getBoundingClientRect();
        const nx = ((ev.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
        const ny = ((ev.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
        orbit.style.setProperty('--ox', `${(nx * -12).toFixed(1)}px`);
        orbit.style.setProperty('--oy', `${(ny * -9).toFixed(1)}px`);
        cachedCards ||= [...shell.querySelectorAll('.ns-card:not(.ns-today)')];
        for (const el of cachedCards) {
          const r = el.getBoundingClientRect();
          el.style.setProperty('--mx', `${(ev.clientX - r.left).toFixed(0)}px`);
          el.style.setProperty('--my', `${(ev.clientY - r.top).toFixed(0)}px`);
        }
      });
    };
    const onHeroClick = ev => {
      if (ev.target.closest('button,a,input,select')) return;
      const ping = element(orbit, 'i', 'ns-orbit-ping');
      window.setTimeout(() => ping.remove(), 900);
      if (ev.target.closest('.ns-hero-title, .ns-orbit') || ev.detail >= 2) runTypeCycle();
    };
    if (canHover) shell.addEventListener('mousemove', onMove, { passive: true });
    welcome.addEventListener('click', onHeroClick);
    this.focusCleanup = () => {
      prevClean?.();
      window.clearTimeout(heroTimer);
      if (rafId) window.cancelAnimationFrame(rafId);
      if (canHover) shell.removeEventListener('mousemove', onMove);
      welcome.removeEventListener('click', onHeroClick);
    };
    const lower=element(welcome,'div','ns-hero-bottom');
    element(lower,'p','',`${new Date().getHours()<12?'Доброе утро':new Date().getHours()<18?'Добрый день':'Добрый вечер'}, Влад.\nВыбери главное. Остальное подождёт.`);
    button(lower,'Открыть день',()=>this.p.openDay(),'ns-button ns-hero-button','arrow-up-right');
    const orbit=element(welcome,'div','ns-orbit');orbit.setAttribute('aria-hidden','true');
    element(orbit,'i','ns-orbit-ticks');
    for(let i=0;i<4;i++){
      const ring=element(orbit,'div',`ns-orbit-ring ring-${i}`);
      element(ring,'b',`ns-orbit-dot dot-${i}`);
    }
    element(orbit,'i','ns-orbit-sub');

    const todayGym=(d.recentGym||[]).find(x=>x.date===d.today);
    const today=card(hero,'ns-today');label(today, d.focusRunning ? 'FOCUS TIMER · LIVE' : 'TODAY / В ФОКУСЕ', DAYS[(fromKey(d.today).getDay()+6)%7].toUpperCase());
    const done=d.todayTasks.filter(t=>t.done).length, total=d.todayTasks.length;
    const number=element(today,'div','ns-today-number');element(number,'strong','',pad(done));element(number,'span','',`/ ${pad(total)}`);
    element(today,'p','ns-today-caption',total?(done===total?'Всё намеченное сделано.':'закрыто задач на сегодня'):'Начни с одной задачи.');
    const track=element(today,'div','ns-progress');element(track,'i','').style.width=`${total?100*done/total:0}%`;
    const preview=d.todayTasks.find(t=>!t.done);
    element(today,'div','ns-next-label','СЛЕДУЮЩИЙ ШАГ');element(today,'div','ns-next-task',preview?preview.label:'Добавь то, что действительно важно.');
    const stats=element(today,'div','ns-today-stats');
    element(stats,'span','',`${fmt(parseNum(d.todayFM.ege_time))} ч · учёба`);
    element(stats,'span','',`${fmt(parseNum(d.todayFM.work_time))} ч · код`);
    if(todayGym?.weight>0)element(stats,'span','',`${(todayGym.weight/1000).toFixed(1)} т · зал`);

    if (d.inboxCount >= 3 && activeMode !== 'evening') {
      const trig = element(shell, 'div', 'ns-smart-trigger');
      const tl = element(trig, 'div', 'ns-smart-trigger-left');
      element(tl, 'i', 'ns-live-dot');
      element(tl, 'span', '', `INBOX · ${d.inboxCount} неразобранных заметок ждут в 00_Inbox`);
      button(trig, 'Разобрать ↗', () => { this.libraryMode='inbox'; this.libraryFolder='00_Inbox/'; return this.go('library'); }, 'ns-text-link');
    }

    this.anchorStrip(shell,d);

    // Same cohesive page, blocks reorder dynamically by active context
    if (activeMode === 'gym') {
      const gymGrid = element(shell, 'div', 'ns-work-grid');
      this.gymCard(gymGrid, d);
      this.bodyMiniCard(gymGrid, d);
      const studyGrid = element(shell, 'div', 'ns-work-grid');
      this.tasks(studyGrid, d);
      this.review(studyGrid, d);
    } else if (activeMode === 'evening') {
      const evGrid = element(shell, 'div', 'ns-work-grid');
      this.eveningCard(evGrid, d);
      this.inboxCard(evGrid, d);
      const studyGrid = element(shell, 'div', 'ns-work-grid');
      this.tasks(studyGrid, d);
      this.review(studyGrid, d);
    } else {
      const studyGrid = element(shell, 'div', 'ns-work-grid');
      this.tasks(studyGrid, d);
      this.review(studyGrid, d);
      if (Number(d.todayFM?.gym_weight) > 0 || (d.recentGym || []).length) {
        const ctxGrid = element(shell, 'div', 'ns-work-grid');
        this.gymCard(ctxGrid, d);
        this.bodyMiniCard(ctxGrid, d);
      }
    }

    const bottom=element(shell,'div','ns-bottom-grid');this.activity(bottom,d);this.launchpad(bottom,d);
    const recent=card(shell,'ns-recent');const h=label(recent,'CONTINUE / ПРОДОЛЖИТЬ');button(h,'Вся библиотека',()=>this.go('library'),'ns-text-link','arrow-up-right');
    const list=element(recent,'div','ns-recent-grid');
    d.recent.slice(0,3).forEach(f=>{
      const b=button(list,f.basename,()=>this.p.open(f.path),'ns-recent-item','file-text');element(b,'small','',f.parent?.path.replace('03_Knowledge/','')||'Заметки');
    });
    if(!d.recent.length)element(list,'p','ns-muted','Здесь появятся твои последние конспекты.');
  }
  gymCard(parent, d) {
    const c = card(parent, 'ns-tasks ns-gym-focus');
    const head = label(c, 'ЗАЛ И ТОННАЖ · LYFTA', d.weekGym?.count ? `${d.weekGym.count} ТРЕН. НА НЕДЕЛЕ` : undefined);
    button(head, 'Фокус ↗', () => this.go('focus'), 'ns-text-link');
    const w = parseNum(d.todayFM?.gym_weight);
    const cns = String(d.todayFM?.cns_status || 'ok').toUpperCase();
    const recent = d.recentGym || [];
    const last = recent.length ? recent[recent.length - 1] : null;
    const prev = (d.prevSameGym && last && d.prevSameGym.forDate === last.date)
      ? d.prevSameGym
      : (recent.length > 1 ? recent[recent.length - 2] : null);
    const lastW = (w > 0 && last?.date === d.today) ? last.weight : (w > 0 ? w : (last?.weight || 0));
    const diff = (last && prev) ? (lastW - prev.weight) : 0;
    const pctDiff = (last && prev && prev.weight > 0) ? Math.round((diff / prev.weight) * 1000) / 10 : 0;
    const fmtDur = ms => { if (!ms) return ''; const m = Math.round(ms / 60000); return `${Math.floor(m / 60)}ч ${pad(m % 60)}м`; };
    const fmtKg = kg => Math.round(kg).toLocaleString('ru-RU');

    const row = element(c, 'div', 'ns-gym-metrics');
    const m1 = element(row, 'div', 'ns-gym-metric');
    element(m1, 'strong', '', lastW > 0 ? `${fmtKg(lastW)} кг` : '—');
    const durTxt = last?.durationMs ? ` · ${fmtDur(last.durationMs)}` : '';
    const subTxt = last?.date === d.today
      ? `Сегодня${last.title ? ' · ' + last.title : ''}${durTxt}`
      : last
      ? `${last.date.slice(5).split('-').reverse().join('.')}${last.title ? ' · ' + last.title : ''}${durTxt}`
      : 'Нет записей';
    element(m1, 'span', '', subTxt);

    const m2 = element(row, 'div', 'ns-gym-metric');
    const dStr = prev ? `${diff >= 0 ? '+' : ''}${fmtKg(diff)} кг` : `ЦНС ${cns}`;
    const dValEl = element(m2, 'strong', prev ? (diff >= 0 ? 'is-pos' : 'is-neg') : '', dStr);
    if (prev && pctDiff !== 0) element(dValEl, 'small', 'ns-gym-pct', `${pctDiff > 0 ? '+' : ''}${pctDiff}%`);
    const prevDateRu = prev ? prev.date.slice(5).split('-').reverse().join('.') : '';
    const cmpTag = prev ? (prev.matchType === 'prev' ? `к ${prevDateRu}` : `к ${prevDateRu} (2 нед.)`) : 'Нет базы';
    const wkPart = d.weekGym?.tonnage ? ` · Нед: ${fmtKg(d.weekGym.tonnage)}` : '';
    element(m2, 'span', '', `${cmpTag}${wkPart} · ЦНС ${cns}`);
    if (prev) m2.title = `База сравнения: ${prev.date}${prev.title ? ' · ' + prev.title : ''} (${fmtKg(prev.weight)} кг)`;

    if (recent.length) {
      const bars = element(c, 'div', 'ns-gym-bars');
      const maxW = Math.max(...recent.map(x => x.weight), 1);
      recent.forEach((x, idx) => {
        const isLast = idx === recent.length - 1;
        const isCmp = Boolean(prev && x.date === prev.date);
        const col = element(bars, 'button', `ns-gym-bar-col ${isLast ? 'is-last' : ''}${isCmp ? ' is-compare' : ''}`);
        col.type = 'button';
        col.title = `${x.date}${x.title ? ' · ' + x.title : ''}: ${fmtKg(x.weight)} кг${x.durationMs ? ' (' + fmtDur(x.durationMs) + ')' : ''}`;
        col.addEventListener('click', () => this.p.openDay(x.date));
        element(col, 'span', 'ns-gym-bar-val', `${(x.weight / 1000).toFixed(1)}т`);
        const barWrap = element(col, 'div', 'ns-gym-bar-wrap');
        const fill = element(barWrap, 'i', 'ns-gym-bar-fill');
        fill.style.height = `${Math.max(16, Math.round((x.weight / maxW) * 100))}%`;
        element(col, 'small', '', x.date.slice(5).split('-').reverse().join('.'));
      });
    } else {
      element(c, 'p', 'ns-muted', 'После синхронизации Lyfta здесь появятся объёмы последних 6 тренировок.');
    }
  }
  bodyMiniCard(parent, d) {
    const c = card(parent, 'ns-review ns-body-mini');
    const head = label(c, 'ТЕЛО И ПРОПОРЦИИ');
    button(head, '07 Тело ↗', () => this.go('body'), 'ns-text-link');
    const rows = d.bodyRows || [];
    const cur = rows.length ? rows[rows.length - 1] : null;
    const prev = rows.length > 1 ? rows[rows.length - 2] : null;
    const flex = element(c, 'div', 'ns-body-mini-flex');
    const stageBtn = element(flex, 'button', 'ns-body-mini-stage');
    stageBtn.type = 'button';
    stageBtn.title = 'Открыть анатомический атлас 07 Тело';
    stageBtn.addEventListener('click', () => this.go('body'));
    const imgSrc = this.p.app.vault.adapter.getResourcePath(`${this.p.manifest.dir}/body_front.png`);
    const thumb = element(stageBtn, 'img', 'ns-body-mini-thumb');
    thumb.src = imgSrc; thumb.alt = 'Body';
    const right = element(flex, 'div', 'ns-body-mini-right');
    if (!cur) {
      element(right, 'p', 'ns-muted', 'Замеров ещё нет. Запиши стартовые параметры на вкладке «07 Тело».');
      button(right, 'Внести замер', () => this.go('body'), 'ns-button ns-primary', 'plus');
      return;
    }
    const vIdx = cur.waist > 0 ? (Math.round((cur.back / cur.waist) * 100) / 100).toFixed(2) : '—';
    const fmtD = (a, b, unit) => {
      if (!prev) return '';
      const diff = Math.round((a - b) * 10) / 10;
      return diff === 0 ? '±0' : (diff > 0 ? `+${diff}${unit}` : `${diff}${unit}`);
    };
    const list = element(right, 'div', 'ns-body-mini-list');
    [['Вес', cur.weight, prev?.weight, ' кг'], ['Спина', cur.back, prev?.back, ' см'], ['Грудь', cur.chest, prev?.chest, ' см'], ['Рука', cur.arm, prev?.arm, ' см'], ['Талия', cur.waist, prev?.waist, ' см']].forEach(([n, v, pv, u]) => {
      const r = element(list, 'div', 'ns-body-mini-row');
      element(r, 'span', '', n);
      element(r, 'strong', '', `${v}${u}`);
      if (prev) {
        const diff = Math.round((v - pv) * 10) / 10;
        const cls = diff === 0 ? '' : (n === 'Талия' ? (diff < 0 ? 'is-pos' : 'is-neg') : (diff > 0 ? 'is-pos' : 'is-neg'));
        element(r, 'small', cls, fmtD(v, pv, ''));
      }
    });
    const foot = element(right, 'div', 'ns-body-mini-foot');
    element(foot, 'span', 'ns-muted', `Замер: ${cur.date}`);
    element(foot, 'span', 'ns-body-vindex', `V-IDX ${vIdx}`);
  }
  eveningCard(parent, d) {
    const chk = d.eveningCheckout || { result: '', blocker: '', nextStep: '' };
    const filled = [chk.result, chk.blocker, chk.nextStep].filter(v => String(v || '').trim()).length;
    const c = card(parent, 'ns-tasks ns-evening-card');
    const head = label(c, '01 / ВЕЧЕРНИЙ ЧЕКАУТ · 30 СЕК', `${filled}/3 ЗАПОЛНЕНО`);
    button(head, 'Дневник ↗', () => this.p.openDay(), 'ns-text-link');
    const form = element(c, 'div', 'ns-evening-form');
    const mk = (lbl, val, ph, key) => {
      const g = element(form, 'label', 'ns-evening-field');
      element(g, 'span', '', lbl);
      const inp = element(g, 'input', 'ns-input');
      inp.type = 'text'; inp.value = val; inp.placeholder = ph; inp.dataset.nsField = key;
      return inp;
    };
    const rInp = mk('Главный результат дня', chk.result, 'Что реально сдвинулось сегодня?', 'ev-result');
    const bInp = mk('Что мешало / триггер', chk.blocker, 'Если был затуп или отвлечение...', 'ev-blocker');
    const nInp = mk('Первый шаг на завтра', chk.nextStep, 'Конкретное действие утром без раскачки', 'ev-next');
    const evFoot = element(form, 'div', 'ns-evening-foot');
    element(evFoot, 'span', 'ns-muted', `Сегодня: ${fmt(parseNum(d.todayFM?.ege_time))} ч учёбы · ${fmt(parseNum(d.todayFM?.work_time))} ч код`);
    button(evFoot, filled === 3 ? 'Обновить чекаут' : 'Сохранить в дневник', () => this.p.saveEveningCheckout({ result: rInp.value, blocker: bInp.value, nextStep: nInp.value }), 'ns-button ns-primary', 'check');
  }
  inboxCard(parent, d) {
    const c = card(parent, 'ns-review ns-inbox-card');
    const head = label(c, '02 / ВХОДЯЩИЕ (00_Inbox)', `${d.inboxCount} ШТ.`);
    button(head, 'Всё входящее ↗', () => { this.libraryMode = 'inbox'; this.libraryFolder = '00_Inbox/'; return this.go('library'); }, 'ns-text-link');
    const items = (d.library || []).filter(f => f.path.startsWith('00_Inbox/')).slice(0, 5);
    if (!items.length) {
      element(c, 'p', 'ns-muted', 'Входящие пусты. Голова разгружена.');
      return;
    }
    const list = element(c, 'div', 'ns-inbox-mini');
    items.forEach(f => {
      const b = button(list, f.basename.replace(/^\d{4}-\d{2}-\d{2}\s+\d{6}\s+—\s+/, ''), () => this.p.open(f.path), 'ns-recent-item', 'inbox');
      element(b, 'small', '', new Date(f.stat.mtime).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }));
    });
  }
  body(shell, d) {
    const rows = d.bodyRows || [];
    const cur = rows.length ? { ...rows[rows.length - 1] } : { date: d.today, weight: 72, back: 116, chest: 100, waist: 76, arm: 36, thigh: 55, calf: 37 };
    const cmpIdx = this.bodyCompareDate ? rows.findIndex(r => r.date === this.bodyCompareDate) : 0;
    const prev = rows.length > 1 ? rows[Math.max(0, cmpIdx >= 0 && cmpIdx < rows.length - 1 ? cmpIdx : 0)] : null;
    const isBack = this.bodyPose === 'back';

    const grid = element(shell, 'div', 'ns-body-grid');

    // Left: Anatomical muscle figure (front / back) with radial local muscle hypertrophy + ghost compare
    const visCard = card(grid, 'ns-body-vis');
    label(visCard, 'BODY / АНАТОМИЧЕСКИЙ АТЛАС', rows.length ? `ЗАМЕР: ${cur.date}` : 'БАЗОВАЯ МОДЕЛЬ');
    const visControls = element(visCard, 'div', 'ns-body-vis-bar');
    const posePills = element(visControls, 'div', 'ns-segment');
    [['front', 'Анфас'], ['back', 'Спина']].forEach(([p, lbl]) => {
      button(posePills, lbl, () => { this.bodyPose = p; return this.refresh({ reuse: true }); }, `ns-segment-button ${this.bodyPose === p ? 'is-active' : ''}`);
    });
    const rightCtrl = element(visControls, 'div', 'ns-body-vis-right');
    if (prev) {
      button(rightCtrl, this.bodyGhost ? 'Призрак: вкл' : 'Призрак: выкл', () => { this.bodyGhost = !this.bodyGhost; return this.refresh({ reuse: true }); }, `ns-segment-button ns-body-ghost-btn ${this.bodyGhost ? 'is-active' : ''}`);
      const sel = element(rightCtrl, 'select', 'ns-body-compare-sel');
      rows.slice(0, -1).forEach(r => {
        const opt = element(sel, 'option', '', `Было: ${r.date}`);
        opt.value = r.date;
        if (r.date === prev.date) opt.selected = true;
      });
      sel.addEventListener('change', () => { this.bodyCompareDate = sel.value; this.refresh({ reuse: true }); });
    }

    const svgWrap = element(visCard, 'div', 'ns-body-svg-wrap');
    const stage = element(svgWrap, 'div', 'ns-body-stage');
    const canvas = element(stage, 'canvas', 'ns-body-canvas');
    canvas.width = 600; canvas.height = 800;

    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '0 0 600 800');
    svg.setAttribute('class', 'ns-body-svg-overlay');

    const imgUrl = this.p.app.vault.adapter.getResourcePath(`${this.p.manifest.dir}/body_${this.bodyPose}.png`);
    let activeZone = null;

    const guideDefs = () => {
      const base = [
        { key: 'back', y: 196, px: isBack ? 218 : 210, py: 196, label: 'СПИНА', unit: 'см', side: 'L' },
        { key: 'chest', y: 232, px: 334, py: 232, label: 'ГРУДЬ', unit: 'см', side: 'R', hideBack: true },
        { key: 'arm', y: 274, px: isBack ? 198 : 190, py: 274, label: 'РУКА', unit: 'см', side: 'L' },
        { key: 'waist', y: 336, px: 342, py: 336, label: 'ТАЛИЯ', unit: 'см', side: 'R' },
        { key: 'thigh', y: 488, px: isBack ? 258 : 254, py: 488, label: 'БЕДРО', unit: 'см', side: 'L' },
        { key: 'calf', y: 626, px: 344, py: 626, label: 'ГОЛЕНЬ', unit: 'см', side: 'R' },
      ];
      return base.filter(g => !(isBack && g.hideBack));
    };

    const drawGuides = (m, hiKey = activeZone) => {
      svg.replaceChildren();
      const mkSvg = (tag, attrs, txt) => {
        const el = document.createElementNS(svgNS, tag);
        for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
        if (txt !== undefined) el.textContent = txt;
        svg.appendChild(el);
        return el;
      };
      guideDefs().forEach(g => {
        const val = m[g.key] ?? 0;
        const pVal = prev ? prev[g.key] : undefined;
        const dVal = (prev && pVal !== undefined) ? Math.round((val - pVal) * 10) / 10 : 0;
        const isHi = hiKey === g.key || hiKey === 'weight';
        const isDim = Boolean(hiKey && !isHi);
        const clsState = isHi ? 'is-active' : isDim ? 'is-dim' : '';
        const tx = g.side === 'L' ? 24 : 576;
        const anchor = g.side === 'L' ? 'start' : 'end';
        const lx1 = g.side === 'L' ? 24 : g.px + 8;
        const lx2 = g.side === 'L' ? g.px - 8 : 576;

        mkSvg('line', { x1: lx1, y1: g.y, x2: lx2, y2: g.y, class: `ns-body-guide ${clsState}` });
        if (isHi) mkSvg('circle', { cx: g.px, cy: g.py, r: 9, class: 'ns-body-halo' });
        mkSvg('circle', { cx: g.px, cy: g.py, r: isHi ? 4.2 : 2.8, class: `ns-body-pin ${dVal > 0 || isHi ? 'is-hot' : ''} ${clsState}` });
        const dTxt = prev && dVal !== 0 ? ` ${dVal > 0 ? '+' : ''}${dVal}` : '';
        mkSvg('text', { x: tx, y: g.y - 6, 'text-anchor': anchor, class: `ns-body-guide-txt ${clsState}` }, `${g.label} ${val}${dTxt}`);
      });
    };

    // Smooth hyperbolic tangent saturation prevents mesh foldover while keeping extreme values clearly distinct
    const sat = (val, base, range, maxAmp) => Math.tanh(((val || base) - base) / range) * maxAmp;

    const renderDeformed = (ctx, img, m, alpha = 1) => {
      const kBack = sat(m.back, 114, 24, 0.44);
      const kChest = sat(m.chest, 98, 18, 0.38);
      const kWaist = sat(m.waist, 76, 15, 0.36);
      const kArm = sat(m.arm, 35, 9, 0.48);
      const kThigh = sat(m.thigh, 55, 11, 0.42);
      const kCalf = sat(m.calf, 36, 7, 0.40);
      const kWeight = sat(m.weight, 72, 22, 0.10);

      const armShift = kBack * 16; // Push arm slightly outward as delts/lats widen so biceps stay clean
      const warps = isBack ? [
        // Traps & upper back thickness
        { cx: 266, cy: 174, rx: 38, ry: 34, bx: kBack * 0.24, by: kBack * 0.14, tx: -kBack * 6, ty: -kBack * 4 },
        { cx: 334, cy: 174, rx: 38, ry: 34, bx: kBack * 0.24, by: kBack * 0.14, tx: kBack * 6, ty: -kBack * 4 },
        // Rear & lateral delts
        { cx: 214, cy: 196, rx: 40, ry: 38, bx: kBack * 0.32 + kWeight * 0.25, by: kBack * 0.22, tx: -kBack * 14, ty: -kBack * 4 },
        { cx: 386, cy: 196, rx: 40, ry: 38, bx: kBack * 0.32 + kWeight * 0.25, by: kBack * 0.22, tx: kBack * 14, ty: -kBack * 4 },
        // Lats (V-taper)
        { cx: 248, cy: 254, rx: 46, ry: 56, bx: kBack * 0.36 + kChest * 0.16, by: kBack * 0.08, tx: -kBack * 16, ty: 0 },
        { cx: 352, cy: 254, rx: 46, ry: 56, bx: kBack * 0.36 + kChest * 0.16, by: kBack * 0.08, tx: kBack * 16, ty: 0 },
        // Waist / lower back
        { cx: 300, cy: 336, rx: 64, ry: 48, bx: kWaist * 0.42 + kWeight * 0.35, by: 0, tx: 0, ty: 0 },
        // Triceps / upper arms
        { cx: 198, cy: 268, rx: 28, ry: 46, bx: kArm * 0.42 + kWeight * 0.3, by: kArm * 0.08, tx: -armShift - kArm * 4, ty: 0 },
        { cx: 402, cy: 268, rx: 28, ry: 46, bx: kArm * 0.42 + kWeight * 0.3, by: kArm * 0.08, tx: armShift + kArm * 4, ty: 0 },
        // Forearms
        { cx: 180, cy: 348, rx: 26, ry: 44, bx: kArm * 0.26, by: 0, tx: -armShift * 0.85, ty: 0 },
        { cx: 420, cy: 348, rx: 26, ry: 44, bx: kArm * 0.26, by: 0, tx: armShift * 0.85, ty: 0 },
        // Hamstrings / glutes / thighs
        { cx: 258, cy: 488, rx: 38, ry: 76, bx: kThigh * 0.40 + kWeight * 0.35, by: 0, tx: -kThigh * 5, ty: 0 },
        { cx: 342, cy: 488, rx: 38, ry: 76, bx: kThigh * 0.40 + kWeight * 0.35, by: 0, tx: kThigh * 5, ty: 0 },
        // Calves
        { cx: 258, cy: 626, rx: 30, ry: 58, bx: kCalf * 0.38 + kWeight * 0.2, by: 0, tx: -kCalf * 3, ty: 0 },
        { cx: 342, cy: 626, rx: 30, ry: 58, bx: kCalf * 0.38 + kWeight * 0.2, by: 0, tx: kCalf * 3, ty: 0 },
      ] : [
        // Front / lateral delts
        { cx: 208, cy: 196, rx: 42, ry: 38, bx: kBack * 0.34 + kWeight * 0.25, by: kBack * 0.24, tx: -kBack * 15, ty: -kBack * 4 },
        { cx: 392, cy: 196, rx: 42, ry: 38, bx: kBack * 0.34 + kWeight * 0.25, by: kBack * 0.24, tx: kBack * 15, ty: -kBack * 4 },
        // Lats flare visible from front
        { cx: 244, cy: 266, rx: 40, ry: 48, bx: kBack * 0.30, by: 0, tx: -kBack * 14, ty: 0 },
        { cx: 356, cy: 266, rx: 40, ry: 48, bx: kBack * 0.30, by: 0, tx: kBack * 14, ty: 0 },
        // Pecs (chest)
        { cx: 266, cy: 232, rx: 42, ry: 34, bx: kChest * 0.34 + kWeight * 0.25, by: kChest * 0.28, tx: -kChest * 6, ty: kChest * 4 },
        { cx: 334, cy: 232, rx: 42, ry: 34, bx: kChest * 0.34 + kWeight * 0.25, by: kChest * 0.28, tx: kChest * 6, ty: kChest * 4 },
        // Waist & obliques
        { cx: 300, cy: 336, rx: 66, ry: 48, bx: kWaist * 0.42 + kWeight * 0.35, by: 0, tx: 0, ty: 0 },
        // Biceps
        { cx: 190, cy: 274, rx: 28, ry: 46, bx: kArm * 0.42 + kWeight * 0.3, by: kArm * 0.08, tx: -armShift - kArm * 5, ty: 0 },
        { cx: 410, cy: 274, rx: 28, ry: 46, bx: kArm * 0.42 + kWeight * 0.3, by: kArm * 0.08, tx: armShift + kArm * 5, ty: 0 },
        // Forearms
        { cx: 170, cy: 352, rx: 26, ry: 44, bx: kArm * 0.26, by: 0, tx: -armShift * 0.85, ty: 0 },
        { cx: 430, cy: 352, rx: 26, ry: 44, bx: kArm * 0.26, by: 0, tx: armShift * 0.85, ty: 0 },
        // Quads / thighs
        { cx: 254, cy: 488, rx: 38, ry: 78, bx: kThigh * 0.40 + kWeight * 0.35, by: 0, tx: -kThigh * 5, ty: 0 },
        { cx: 346, cy: 488, rx: 38, ry: 78, bx: kThigh * 0.40 + kWeight * 0.35, by: 0, tx: kThigh * 5, ty: 0 },
        // Calves
        { cx: 254, cy: 626, rx: 30, ry: 58, bx: kCalf * 0.38 + kWeight * 0.2, by: 0, tx: -kCalf * 3, ty: 0 },
        { cx: 346, cy: 626, rx: 30, ry: 58, bx: kCalf * 0.38 + kWeight * 0.2, by: 0, tx: kCalf * 3, ty: 0 },
      ];

      const cols = 30, rowsN = 40;
      const dx = 600 / cols, dy = 800 / rowsN;
      const pts = [];
      for (let r = 0; r <= rowsN; r++) {
        const row = [];
        for (let c = 0; c <= cols; c++) {
          const x = c * dx, y = r * dy;
          let ox = x, oy = y;
          for (const w of warps) {
            const nx = (x - w.cx) / w.rx, ny = (y - w.cy) / w.ry;
            const d2 = nx * nx + ny * ny;
            if (d2 < 1.0) {
              const falloff = Math.pow(1.0 - d2, 1.5);
              ox += (w.tx + nx * w.rx * w.bx) * falloff;
              oy += (w.ty + ny * w.ry * w.by) * falloff;
            }
          }
          row.push([x, y, ox, oy]);
        }
        pts.push(row);
      }

      const drawTri = (x0, y0, x1, y1, x2, y2, u0, v0, u1, v1, u2, v2) => {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.lineTo(x2, y2);
        ctx.closePath();
        ctx.clip();
        const denom = (u0 * (v1 - v2) + u1 * (v2 - v0) + u2 * (v0 - v1));
        if (Math.abs(denom) > 1e-4) {
          const a = (x0 * (v1 - v2) + x1 * (v2 - v0) + x2 * (v0 - v1)) / denom;
          const b = (y0 * (v1 - v2) + y1 * (v2 - v0) + y2 * (v0 - v1)) / denom;
          const c = (x0 * (u2 - u1) + x1 * (u0 - u2) + x2 * (u1 - u0)) / denom;
          const dT = (y0 * (u2 - u1) + y1 * (u0 - u2) + y2 * (u1 - u0)) / denom;
          const e = (x0 * (u1 * v2 - u2 * v1) + x1 * (u2 * v0 - u0 * v2) + x2 * (u0 * v1 - u1 * v0)) / denom;
          const f = (y0 * (u1 * v2 - u2 * v1) + y1 * (u2 * v0 - u0 * v2) + y2 * (u0 * v1 - u1 * v0)) / denom;
          ctx.transform(a, b, c, dT, e, f);
          const sx = Math.max(0, Math.floor(Math.min(u0, u1, u2) - 2));
          const sy = Math.max(0, Math.floor(Math.min(v0, v1, v2) - 2));
          const ex = Math.min(600, Math.ceil(Math.max(u0, u1, u2) + 2));
          const ey = Math.min(800, Math.ceil(Math.max(v0, v1, v2) + 2));
          if (ex > sx && ey > sy) ctx.drawImage(img, sx, sy, ex - sx, ey - sy, sx, sy, ex - sx, ey - sy);
        }
        ctx.restore();
      };

      ctx.save();
      ctx.globalAlpha = alpha;
      for (let r = 0; r < rowsN; r++) {
        for (let c = 0; c < cols; c++) {
          const p00 = pts[r][c], p10 = pts[r][c + 1], p01 = pts[r + 1][c], p11 = pts[r + 1][c + 1];
          drawTri(p00[2], p00[3], p10[2], p10[3], p11[2], p11[3], p00[0], p00[1], p10[0], p10[1], p11[0], p11[1]);
          drawTri(p00[2], p00[3], p11[2], p11[3], p01[2], p01[3], p00[0], p00[1], p11[0], p11[1], p01[0], p01[1]);
        }
      }
      ctx.restore();
    };

    const warpMuscleMesh = (img, m) => {
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, 600, 800);
      if (prev && this.bodyGhost) renderDeformed(ctx, img, prev, 0.22);
      renderDeformed(ctx, img, m, 1);
    };

    const imgObj = new window.Image();
    let loadedImg = null, warpRaf = 0;
    imgObj.onload = () => { loadedImg = imgObj; warpMuscleMesh(imgObj, liveState); };
    imgObj.src = imgUrl;
    drawGuides(cur);
    stage.appendChild(svg);

    const legend = element(visCard, 'div', 'ns-body-legend');
    const legCur = element(legend, 'span', 'ns-leg-cur', `● ВЕС: ${cur.weight} КГ · РУКА: ${cur.arm} СМ`);
    if (prev) element(legend, 'span', 'ns-leg-prev', `${this.bodyGhost ? 'ПРИЗРАК ' : ''}← ${prev.date}`);

    // Right: Proportions Telemetry + Delta + Weekly input form + Trend Sparkline
    const ctrlCard = card(grid, 'ns-body-ctrl');
    const cHead = label(ctrlCard, '01 / ЕЖЕНЕДЕЛЬНЫЕ ЗАМЕРЫ');
    button(cHead, 'Открыть таблицу ↗', () => this.p.open(BODY_PATH), 'ns-text-link');

    const indexRow = element(ctrlCard, 'div', 'ns-body-indexes');
    const idxV = element(indexRow, 'div', 'ns-body-idx');
    const vValEl = element(idxV, 'strong', '');
    element(idxV, 'span', '', 'V-индекс (Спина/Талия)');
    const idxSum = element(indexRow, 'div', 'ns-body-idx');
    const sumValEl = element(idxSum, 'strong', '');
    element(idxSum, 'span', '', 'Сумма верха (Пл+Гр+Р)');
    const idxW = element(indexRow, 'div', 'ns-body-idx');
    const wValEl = element(idxW, 'strong', '');
    element(idxW, 'span', '', 'Масса тела');

    const updateSummary = m => {
      const vNow = m.waist > 0 ? Math.round((m.back / m.waist) * 100) / 100 : 0;
      const vPrev = (prev && prev.waist > 0) ? Math.round((prev.back / prev.waist) * 100) / 100 : null;
      const vD = vPrev !== null ? Math.round((vNow - vPrev) * 100) / 100 : null;
      vValEl.replaceChildren();
      vValEl.append(document.createTextNode(vNow ? vNow.toFixed(2) : '—'));
      if (vD !== null && vD !== 0) element(vValEl, 'small', vD > 0 ? 'is-pos' : 'is-neg', `${vD > 0 ? '+' : ''}${vD.toFixed(2)}`);

      const sNow = Math.round(((m.back || 0) + (m.chest || 0) + (m.arm || 0)) * 10) / 10;
      const sPrev = prev ? Math.round(((prev.back || 0) + (prev.chest || 0) + (prev.arm || 0)) * 10) / 10 : null;
      const sD = sPrev !== null ? Math.round((sNow - sPrev) * 10) / 10 : null;
      sumValEl.replaceChildren();
      sumValEl.append(document.createTextNode(`${sNow} см`));
      if (sD !== null && sD !== 0) element(sumValEl, 'small', sD > 0 ? 'is-pos' : 'is-neg', `${sD > 0 ? '+' : ''}${sD}`);

      const wD = prev ? Math.round(((m.weight || 0) - prev.weight) * 10) / 10 : null;
      wValEl.replaceChildren();
      wValEl.append(document.createTextNode(`${m.weight || 0} кг`));
      if (wD !== null && wD !== 0) element(wValEl, 'small', wD > 0 ? 'is-pos' : 'is-neg', `${wD > 0 ? '+' : ''}${wD}`);

      legCur.textContent = `● ВЕС: ${m.weight} КГ · РУКА: ${m.arm} СМ`;
    };
    updateSummary(cur);

    const metrics = [
      ['weight', 'Вес', 'кг', cur.weight, prev?.weight],
      ['back', 'Плечи / Спина', 'см', cur.back, prev?.back],
      ['chest', 'Грудь', 'см', cur.chest, prev?.chest],
      ['waist', 'Талия', 'см', cur.waist, prev?.waist],
      ['arm', 'Рука (бицепс)', 'см', cur.arm, prev?.arm],
      ['thigh', 'Бедро', 'см', cur.thigh, prev?.thigh],
      ['calf', 'Голень', 'см', cur.calf, prev?.calf],
    ];

    const liveState = { ...cur };
    const form = element(ctrlCard, 'div', 'ns-body-form');
    const inputs = {};
    const deltaEls = {};
    metrics.forEach(([key, title, unit, val, pv]) => {
      const row = element(form, 'div', 'ns-body-row');
      const left = element(row, 'div', 'ns-body-row-lbl');
      element(left, 'span', '', title);
      if (prev && pv !== undefined) {
        const diff = Math.round((val - pv) * 10) / 10;
        const posUp = key !== 'waist';
        const cls = diff === 0 ? '' : ((diff > 0) === posUp ? 'is-up' : 'is-down');
        deltaEls[key] = element(left, 'small', `ns-body-delta ${cls}`, diff === 0 ? '±0' : `${diff > 0 ? '+' : ''}${diff} ${unit}`);
      }
      const box = element(row, 'div', 'ns-body-inp-wrap');
      const inp = element(box, 'input', 'ns-input ns-body-inp');
      inp.type = 'number'; inp.step = '0.1'; inp.value = String(val); inp.dataset.nsField = `body-${key}`;
      const setZone = z => { activeZone = z; drawGuides(liveState, z); };
      row.addEventListener('mouseenter', () => setZone(key));
      row.addEventListener('mouseleave', () => { if (document.activeElement !== inp) setZone(null); });
      inp.addEventListener('focus', () => setZone(key));
      inp.addEventListener('blur', () => setZone(null));
      inp.addEventListener('input', () => {
        for (const [k2, i2] of Object.entries(inputs)) {
          const v2 = parseFloat(String(i2.value).replace(',', '.'));
          if (Number.isFinite(v2)) liveState[k2] = v2;
        }
        if (prev && deltaEls[key] && pv !== undefined) {
          const d2 = Math.round((liveState[key] - pv) * 10) / 10;
          const posUp = key !== 'waist';
          deltaEls[key].className = `ns-body-delta ${d2 === 0 ? '' : ((d2 > 0) === posUp ? 'is-up' : 'is-down')}`;
          deltaEls[key].textContent = d2 === 0 ? '±0' : `${d2 > 0 ? '+' : ''}${d2} ${unit}`;
        }
        updateSummary(liveState);
        drawGuides(liveState, activeZone);
        if (loadedImg && !warpRaf) {
          warpRaf = window.requestAnimationFrame(() => { warpRaf = 0; warpMuscleMesh(loadedImg, liveState); });
        }
      });
      element(box, 'span', 'ns-body-unit', unit);
      inputs[key] = inp;
    });

    const acts = element(ctrlCard, 'div', 'ns-body-actions');
    if (rows.length >= 2) {
      const pts = rows.slice(-8), w = 360, h = 58, px = 8, py = 8;
      const ws = pts.map(p => p.weight), minW = Math.min(...ws) - 1, maxW = Math.max(...ws) + 1;
      const trendWrap = element(acts, 'div', 'ns-body-trend');
      const tSvg = document.createElementNS(svgNS, 'svg');
      tSvg.setAttribute('viewBox', `0 0 ${w} ${h}`);
      tSvg.setAttribute('class', 'ns-body-trend-svg');
      const gx = i => pts.length === 1 ? w / 2 : px + i * (w - px * 2) / (pts.length - 1);
      const gy = v => h - py - ((v - minW) / Math.max(0.5, maxW - minW)) * (h - py * 2);
      const ptsStr = pts.map((p, i) => `${gx(i)},${gy(p.weight)}`).join(' ');
      const lineLen = Math.ceil(pts.reduce((acc, p, idx) => idx ? acc + Math.hypot(gx(idx) - gx(idx - 1), gy(p.weight) - gy(pts[idx - 1].weight)) : 0, 0)) || 1;
      const poly = document.createElementNS(svgNS, 'polyline');
      poly.setAttribute('points', ptsStr);
      poly.setAttribute('class', 'ns-body-trend-line');
      poly.style.setProperty('--ns-len', String(lineLen));
      poly.setAttribute('fill', 'none'); poly.setAttribute('stroke', '#e50914'); poly.setAttribute('stroke-width', '1.8');
      tSvg.appendChild(poly);
      pts.forEach((p, i) => {
        const dot = document.createElementNS(svgNS, 'circle');
        dot.setAttribute('cx', gx(i)); dot.setAttribute('cy', gy(p.weight));
        dot.setAttribute('r', i === pts.length - 1 ? '3.5' : '2.2');
        dot.setAttribute('fill', i === pts.length - 1 ? '#e50914' : '#eae9e4');
        const tt = document.createElementNS(svgNS, 'title');
        tt.textContent = `${p.date}: ${p.weight} кг (рука ${p.arm} см, спина ${p.back} см)`;
        dot.appendChild(tt);
        tSvg.appendChild(dot);
      });
      trendWrap.appendChild(tSvg);
    } else {
      element(acts, 'span', 'ns-muted', 'Сохрани хотя бы 2 замера — появится кривая динамики.');
    }
    button(acts, 'Сохранить замер на сегодня', () => {
      const entry = { date: d.today };
      for (const [k, inp] of Object.entries(inputs)) {
        const num = parseFloat(String(inp.value).replace(',', '.'));
        entry[k] = Number.isFinite(num) ? num : 0;
      }
      return this.p.saveBodyMeasurement(entry);
    }, 'ns-button ns-primary', 'check');
  }
  anchorStrip(parent,d) {
    if(!d.anchor?.items?.length)return;
    const c=card(parent,'ns-anchor');
    const head=element(c,'div','ns-anchor-head');
    const title=element(head,'span','ns-anchor-title');
    element(title,'i','ns-anchor-dot');
    element(title,'span','',d.anchor.label);
    button(head,'Править ↗',()=>this.p.open(ANCHOR_PATH),'ns-text-link');
    const grid=element(c,'div','ns-anchor-grid');
    d.anchor.items.forEach(item=>{
      const box=element(grid,'div','ns-anchor-item');
      if(item.title)element(box,'strong','',item.title);
      element(box,'span','',item.text);
    });
  }
  tasks(parent,d) {
    const c=card(parent,'ns-tasks');const head=label(c,'01 / ОДИН ШАГ ЗА ДРУГИМ');button(head,'План ↗',()=>this.p.openWeek(),'ns-text-link');
    const activeBugs=d.allActiveBugs||[];
    const bugLabel=activeBugs.length?`Сбои · ${activeBugs.length}`:'Сбои';
    const tabs=element(c,'div','ns-segment');[['today','Сегодня'],['week','На неделе'],['review','Повторение'],['bugs',bugLabel]].forEach(([key,name])=>button(tabs,name,()=>{this.taskFilter=key;return this.refresh();},`ns-segment-button ${key===this.taskFilter?'is-active':''}`));
    if(this.taskFilter==='review'){this.reviewQueue(c,d);return;}
    if(this.taskFilter==='bugs'){this.bugQueue(c,d);return;}
    const tasks=this.taskFilter==='today'?d.todayTasks:this.taskFilter==='week'?d.weekTasks:d.focusTasks;
    const pending=tasks.filter(t=>!t.done),done=tasks.filter(t=>t.done);
    const list=element(c,'div','ns-task-list');
    if(!pending.length){const empty=element(list,'div','ns-empty');icon(empty,'check-check');element(empty,'strong','',tasks.length?'План выполнен.':'Здесь есть место для главного.');element(empty,'span','',tasks.length?'Можно выдохнуть или выбрать следующий шаг.':'Добавь задачу в строке ниже.');}
    pending.slice(0,9).forEach(t=>this.taskRow(list,t));
    if(pending.length>9)button(list,`Ещё ${pending.length-9} в плане недели ↗`,()=>this.p.openWeek(),'ns-text-link');
    if(done.length){const details=element(c,'details','ns-completed');element(details,'summary','',`Готово · ${done.length}`);done.forEach(t=>this.taskRow(details,t));}
    const form=element(c,'form','ns-task-form');
    const field=input(form,'Добавить задачу на сегодня…');field.dataset.nsField='task';
    const add=button(form,'',()=>{},'ns-add-task','plus');add.setAttribute('aria-label','Добавить задачу');add.type='submit';
    form.addEventListener('submit',async e=>{e.preventDefault();const value=field.value.trim();if(!value||add.disabled)return;add.disabled=true;field.value='';
      try {await this.p.addTask(value);this.taskFilter='today';await this.refresh();}catch(err){const current=this.root.querySelector('[data-ns-field="task"]');if(current&&!current.value)current.value=value;report(err);}finally{add.disabled=false;}});
  }
  taskRow(parent,t) {
    const row=element(parent,'div',`ns-task ${t.done?'is-done':''}`);
    const check=element(row,'input','ns-checkbox');check.type='checkbox';check.checked=t.done;check.setAttribute('aria-label',`Выполнено: ${t.label}`);
    check.addEventListener('change',async()=>{check.disabled=true;try{await this.p.toggleTask(t,check.checked);}catch(err){check.checked=t.done;report(err);}finally{check.disabled=false;}});
    const b=button(row,t.label,()=>this.p.open(t.path,false,t.row),'ns-task-title');b.title=`Открыть источник · ${t.path}`;
    const hint=t.date===dateKey()?'↗':t.date?.slice(5).split('-').reverse().join('.')||'↗';
    element(row,'span','ns-task-origin',hint);
  }
  bugQueue(parent,d) {
    const queue=element(parent,'div','ns-review-queue ns-bug-overview');
    const active=d.allActiveBugs||[];
    const bar=label(queue,`${active.length} АКТИВНЫХ СБОЕВ`,'ОЧЕРЕДЬ РЕМОНТА');
    const acts=element(bar,'div','ns-bug-bar-actions');
    button(acts,'+ Пробник',()=>new ExamModal(this.p,this.examSubject).open(),'ns-text-link','plus');
    button(acts,'Матрица 06 →',()=>this.go('exams'),'ns-text-link');
    if(!active.length){
      const empty=element(queue,'div','ns-empty');icon(empty,'check-check');
      element(empty,'strong','','Очередь сбоев чиста.');
      element(empty,'span','','Занеси новый пробник или переходи в «06 Пробники».');
      return;
    }
    const subShort=Object.fromEntries(EXAM_SUBJECTS.map(s=>[s.id,s.short]));
    active.slice(0,7).forEach(b=>{
      const row=element(queue,'div','ns-bug-row is-compact');
      const chk=element(row,'input','ns-checkbox');chk.type='checkbox';chk.checked=b.done;
      chk.addEventListener('change',async()=>{chk.disabled=true;try{await this.p.toggleExamBug(b,chk.checked);}catch(err){chk.checked=b.done;report(err);}finally{chk.disabled=false;}});
      element(row,'span','ns-bug-num',`${subShort[b.subject]||b.subject}·${b.num?`№${pad(b.num)}`:'—'}`);
      element(row,'span',`ns-bug-tag ${b.tag==='Глитч'?'is-glitch':''}`,b.tag);
      button(row,b.note,()=>{this.examSubject=b.subject;this.examFilterNum=b.num||null;return this.go('exams');},'ns-task-title');
    });
    if(active.length>7)button(queue,`Ещё ${active.length-7} в матрице 06 Пробники ↗`,()=>this.go('exams'),'ns-text-link');
  }
  reviewQueue(parent,d) {
    const queue=element(parent,'div','ns-review-queue');
    label(queue,`${d.reviewDoneToday} ИЗ ${d.reviewItems.length} ПОВТОРЕНО СЕГОДНЯ`,'РУССКИЙ / РОТАЦИЯ');
    if(!d.reviewItems.length){element(queue,'p','ns-empty','В очереди пока нет заданий с type: rus_schema.');return;}
    d.reviewItems.forEach(item=>{
      const row=element(queue,'div',`ns-review-row ${item.last_check===d.today?'is-done':''} ${item.num===this.activeReviewNum?'is-active':''}`);
      const dot=element(row,'i','ns-review-dot');
      const title=button(row,`№${item.num} · ${item.title}`,()=>{this.activeReviewNum=item.num;return this.refresh();},'ns-review-row-title');
      element(row,'span','ns-review-age',item.last_check===d.today?'сегодня':item.daysAgo===9999?'никогда':`${item.daysAgo} дн.`);
      if(item.quizTotal)element(row,'span','ns-review-quiz',`${item.quizOpen}/${item.quizTotal} квизов`);
    });
    button(queue,'План недели ↗',()=>this.p.openWeek(),'ns-text-link');
  }
  review(parent,d) {
    const c=card(parent,'ns-review');label(c,'02 / ПОВТОРЕНИЕ МАТЕРИАЛА',`${d.reviewDoneToday}/${d.reviewItems.length} СЕГОДНЯ`);
    const item=d.reviewItems.find(x=>x.num===this.activeReviewNum)||d.reviewItems.find(x=>x.last_check!==d.today)||d.reviewItems[0];
    if(!item){element(c,'div','ns-review-empty','Очередь чистая. Добавь в неделю следующий блок подготовки.');button(c,'Открыть план недели',()=>this.p.openWeek(),'ns-button','arrow-up-right');return;}
    this.activeReviewNum=item.num;
    element(c,'div','ns-review-kicker',`RUSSIAN / №${item.num}`);
    element(c,'h2','ns-review-title',item.title);
    element(c,'p','ns-review-age',item.last_check===d.today?'Повторено сегодня. Следующий круг можно оставить на завтра.':item.daysAgo===9999?'Ещё не повторялось.':'Последний вызов: '+item.daysAgo+' дн. назад.');
    const bar=element(c,'div','ns-review-progress');element(bar,'i','').style.width=`${d.reviewItems.length?100*d.reviewDoneToday/d.reviewItems.length:0}%`;
    const meta=element(c,'div','ns-review-meta');element(meta,'span','',`${item.quizOpen}/${item.quizTotal} квизов открыто`);element(meta,'span','',item.canvas?'есть схема':'схема не найдена');
    const actions=element(c,'div','ns-review-actions');
    button(actions,'Теория',()=>this.p.open(item.path),'ns-button ns-primary','book-open');
    if(item.canvas)button(actions,'Схема',()=>this.p.open(item.canvas),'ns-button','layout-dashboard');
    if(item.doc)button(actions,'Словник',()=>this.p.open(item.doc),'ns-button','file-text');
    const done=button(actions,item.last_check===d.today?'✓ Сегодня':'Повторил',async()=>{this.activeReviewNum=d.reviewItems.find(x=>x.num!==item.num&&x.last_check!==d.today)?.num||item.num;await this.p.markReview(item);},'ns-button ns-review-done','check');done.disabled=item.last_check===d.today;
    if(item.quizzes.length){const q=element(c,'div','ns-review-material');label(q,`🎯 КВИЗЫ (${item.quizOpen} ИЗ ${item.quizTotal})`,'ОТКРОЙ И ПРОЙДИ');const row=element(q,'div','ns-quiz-row');[...item.quizzes].sort((a,b)=>Number(a.done)-Number(b.done)).slice(0,6).forEach((quiz,i)=>button(row,`${quiz.done?'✓':'↗'} ${quizLabel(quiz.text,i)}`,()=>this.p.openQuiz(item,quiz),`ns-quiz-button ${quiz.done?'is-done':''}`));}
    const renderDeck=(cards,deckType,title,doneText,moreText)=>{if(!cards.length)return;const key=`${item.num}:${deckType}:${d.today}`,state=this.vocabState.get(key)||{index:0,batch:sampleVocab(cards,10,d.today)};this.vocabState.set(key,state);const v=element(c,'div','ns-vocab-material');label(v,title,`${Math.min(state.index,state.batch.length)} / ${state.batch.length}`);const progress=element(v,'div','ns-vocab-progress');element(progress,'i','').style.width=`${state.batch.length?100*Math.min(state.index,state.batch.length)/state.batch.length:0}%`;if(state.index>=state.batch.length){element(v,'p','ns-vocab-complete',doneText);button(v,moreText,()=>{this.vocabState.delete(key);return this.refresh();},'ns-button','shuffle');}else {const current=state.batch[state.index],parts=vocabParts(current.text),face=element(v,'div','ns-vocab-card'),promptEl=element(face,'strong','ns-vocab-prompt');renderInlineMd(promptEl,parts.prompt||current.label);const answer=element(face,'div','ns-vocab-answer');renderInlineMd(answer,parts.answer);answer.hidden=true;button(face,'◉ Показать ответ',()=>{answer.hidden=!answer.hidden;},'ns-vocab-reveal');const va=element(v,'div','ns-vocab-actions');button(va,'✓ ЗНАЮ',()=>this.p.processVocab(item,current,true,deckType),'ns-vocab-button ns-vocab-know');button(va,'✕ ОШИБСЯ',()=>this.p.processVocab(item,current,false,deckType),'ns-vocab-button ns-vocab-fail');}};
    renderDeck(item.rules,'rules',`📘 ТЕОРИЯ · ЗАДАНИЕ ${item.num}`,'Теория закрыта на этот круг. Красиво.','Ещё 10 правил');
    renderDeck(item.vocab,'vocab',`📖 ОШИБКИ И СЛОВНИК · ЗАДАНИЕ ${item.num}`,'Словник закрыт на этот круг. Красиво.','Ещё 10 слов');
    element(c,'p','ns-footnote','Одна тема за раз. Открой теорию, реши квиз и отметь повторение. Источник — конспекты 03_Knowledge.');
  }
  activity(parent,d) {
    const c=card(parent,'ns-activity');label(c,'03 / SMALL STEPS ADD UP','18 НЕДЕЛЬ');
    const summary=element(c,'div','ns-activity-summary');element(summary,'strong','',String(d.activeDays));element(summary,'span','','активных дней\nза последние 126 дней');
    const wrap=element(c,'div','ns-heatmap-wrap'),heat=element(wrap,'div','ns-heatmap');
    const end=d.today, start=shift(end,-125);
    for(let i=0;i<126;i++) {
      const key=shift(start,i),s=d.activity[key]||{done:0,hours:0,english:false,gym:0};
      const active=s.done+s.hours*2+Number(s.english)+Number(s.gym>0),level=active<=0?0:active<2?1:active<4?2:active<7?3:4;
      const cell=button(heat,'',()=>this.p.openDay(key),`ns-heat-cell level-${level}${key===end?' is-today':''}`);
      cell.title=`${key} · выполнено: ${s.done} · учёба и код: ${fmt(s.hours)} ч${s.english?' · English':''}${s.gym>0?' · тренировка':''}`;
      cell.setAttribute('aria-label',cell.title);
    }
    const legend=element(c,'div','ns-heat-legend');element(legend,'span','',fromKey(start).toLocaleDateString('ru-RU',{day:'numeric',month:'short'}));
    const levels=element(legend,'span','ns-legend-levels');element(levels,'span','','меньше');for(let i=0;i<5;i++)element(levels,'i',`level-${i}`);element(levels,'span','','больше');
    element(c,'p','ns-footnote','Выполненные задачи, часы учёбы и кода, English и тренировки. Нажми на день, чтобы открыть его.');
  }
  launchpad(parent,d) {
    const c=card(parent,'ns-launchpad');label(c,'04 / ТВОИ ПРОСТРАНСТВА');
    const rows=[['ЕГЭ / 300','Теория, практика, ошибки','graduation-cap','03_Knowledge/ЕГЭ/'],['English','Говорить, понимать, пробовать','languages','03_Knowledge/English/'],['Код & системы','Идеи становятся работающими','terminal','03_Knowledge/Программирование/']];
    rows.forEach(([title,sub,glyph,path],i)=>{const b=button(c,'',()=>this.showLibrary(path),'ns-space-row');element(b,'span','ns-space-number',pad(i+1));const text=element(b,'span','ns-space-text');element(text,'strong','',title);element(text,'small','',sub);icon(b,glyph);});
    const more=element(c,'div','ns-space-more');button(more,'Входящие',()=>this.showLibrary('00_Inbox/'),'ns-text-link','inbox');button(more,'Случайная заметка',()=>this.p.randomNote(),'ns-text-link','shuffle');
  }
  showLibrary(path='') {this.libraryFolder=path;this.libraryMode=path==='00_Inbox/'?'inbox':'catalog';this.tab='library';return this.refresh();}
  week(shell,d) {
    const header=element(shell,'div','ns-page-heading');element(header,'span','ns-eyebrow',`WEEK ${weekKey().split('-W')[1]} / ${new Date().getFullYear()}`);element(header,'h1','ns-page-title','Меньше планов.\nБольше сделанного.');
    const headActions=element(header,'div','ns-review-actions');
    button(headActions,'Редактировать план недели',()=>this.p.openWeek(),'ns-button','arrow-up-right');
    const dow=new Date().getDay();
    if(dow===0||dow===6){const nextWk=weekKey(shift(d.today,dow===0?1:2));button(headActions,`Следующая неделя (${nextWk})`,()=>this.p.openWeek(nextWk),'ns-button ns-primary','arrow-right');}
    const stats=element(shell,'div','ns-week-metrics');
    [[fmt(d.weekEge),'часов учёбы'],[fmt(d.weekWork),'часов кода'],[d.weekEnglish,'дней English'],[d.weekTasks.filter(t=>t.done).length,'закрытых задач']].forEach(([n,title])=>{const c=card(stats);element(c,'strong','ns-metric-number',String(n));element(c,'span','ns-muted',title);});
    this.trajectory(shell,d);
    const grid=element(shell,'div','ns-week-grid');const start=monday();
    DAYS.forEach((name,i)=>{const key=shift(start,i),tasks=d.weekTasks.filter(t=>t.date===key),c=card(grid,`ns-week-day ${key===d.today?'is-today':''}`);
      label(c,`${name.toUpperCase()} / ${key.slice(8)}`,key===d.today?'СЕГОДНЯ':`${tasks.filter(t=>t.done).length}/${tasks.length}`);
      if(!tasks.length)element(c,'p','ns-week-empty','Свободное пространство.');tasks.forEach(t=>this.taskRow(c,t));
      button(c,'Открыть день ↗',()=>this.p.openDay(key),'ns-text-link');});
  }
  trajectory(parent,d) {
    const c=card(parent,'ns-trajectory');label(c,'TRAJECTORY / ПРОБНИКИ','ЗАПИСИ ИЗ ПЛАНОВ НЕДЕЛЬ');
    const keys=[['rus_score','Русский','#f04e59'],['math_score','Математика','#e8e6df'],['inf_score','Информатика','#929cae']];
    if(!d.scores.length){element(c,'p','ns-score-empty','Здесь появится твоя траектория.');element(c,'p','ns-footnote','Заполни rus_score, math_score и inf_score в свойствах недельного плана. Можно записать одно число или список результатов.');return;}
    const summary=element(c,'div','ns-score-summary');
    for(const [key,name,color] of keys){
      const values=d.scores.filter(p=>p.values[key]!==undefined),last=values.at(-1),prev=values.at(-2);
      const b=button(summary,'',()=>last&&this.p.open(last.path),'ns-score-subject');b.disabled=!last;
      const title=element(b,'span','ns-score-name');element(title,'i','').style.background=color;element(title,'span','',name);
      element(b,'strong','',last?fmt(last.values[key]):'—');
      const delta=last&&prev?last.values[key]-prev.values[key]:null;
      element(b,'small','',last?`${last.week}${delta!==null?` · ${delta>0?'+':''}${fmt(delta)}`:''}`:'Нет записей');
      b.title=last?'Открыть источник результата':'В свойствах недели пока нет результата';
    }
    const points=d.scores.slice(-8),max=Math.max(100,...points.flatMap(p=>Object.values(p.values))),w=760,h=164,left=30,right=20,top=12,bottom=26;
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox',`0 0 ${w} ${h}`);svg.setAttribute('class','ns-score-chart');svg.setAttribute('role','img');svg.setAttribute('aria-label','Результаты пробников по последним восьми заполненным неделям');c.appendChild(svg);
    const node=(tag,attrs,text)=>{const e=document.createElementNS(svg.namespaceURI,tag);for(const [k,v]of Object.entries(attrs))e.setAttribute(k,String(v));if(text!==undefined)e.textContent=text;svg.appendChild(e);return e;};
    const x=i=>points.length===1?(w+left-right)/2:left+i*(w-left-right)/(points.length-1),y=value=>h-bottom-value/max*(h-top-bottom);
    for(const v of [0,max/2,max]){node('line',{x1:left,y1:y(v),x2:w-right,y2:y(v),class:'ns-chart-grid'});node('text',{x:0,y:y(v)+3,class:'ns-chart-label'},fmt(v));}
    points.forEach((p,i)=>node('text',{x:x(i),y:h-5,'text-anchor':'middle',class:'ns-chart-label'},p.week.slice(5)));
    for(const [key,name,color] of keys){
      const values=points.map((p,i)=>({p,i,value:p.values[key]})).filter(p=>p.value!==undefined);
      const len=Math.ceil(values.reduce((acc,p,idx)=>idx?acc+Math.hypot(x(p.i)-x(values[idx-1].i),y(p.value)-y(values[idx-1].value)):0,0))||1;
      node('polyline',{points:values.map(p=>`${x(p.i)},${y(p.value)}`).join(' '),stroke:color,'stroke-width':2,fill:'none','stroke-linejoin':'round','stroke-linecap':'round',class:'ns-score-line',style:`--ns-len:${len}`});
      values.forEach((p,idx)=>{const point=node('circle',{cx:x(p.i),cy:y(p.value),r:3.5,fill:color,stroke:'#191a1d','stroke-width':2,class:'ns-score-dot',style:`--d:${220+idx*35}ms`});const title=document.createElementNS(svg.namespaceURI,'title');title.textContent=`${name} · ${p.p.week}: ${fmt(p.value)}`;point.appendChild(title);});
    }
    element(c,'p','ns-footnote','Если в неделе несколько результатов, показано их среднее. Нажми на предмет, чтобы открыть последнюю запись.');
  }
  library(shell,d) {
    const header=element(shell,'div','ns-page-heading');element(header,'span','ns-eyebrow','LIBRARY / CONNECT THE DOTS');element(header,'h1','ns-page-title','Всё, что ты\nуже знаешь.');
    const search=input(header,'Фильтр по названию или папке…','ns-input ns-library-search');search.dataset.nsField='library';search.value=this.libraryQuery;
    const tabs=element(shell,'div','ns-library-tabs');
    [['catalog','Каталог'],['recent','Недавние'],['inbox','Входящие']].forEach(([key,title])=>button(tabs,title,()=>{this.libraryMode=key;this.libraryFolder=key==='inbox'?'00_Inbox/':'';return this.refresh();},`ns-chip ${this.libraryMode===key?'is-active':''}`));
    const body=element(shell,'div','ns-library-body');
    const files=d.library;
    const fileRow=(parent,f)=>{const b=button(parent,'',()=>this.p.open(f.path),'ns-library-item');icon(b,f.extension==='canvas'?'layout-dashboard':'file-text');const text=element(b,'span','ns-library-text');element(text,'strong','',f.basename);element(text,'small','',f.parent?.path||'');element(b,'span','ns-library-kind',f.extension.toUpperCase());icon(b,'arrow-up-right');};
    const renderFiles=(parent,items,caption)=>{label(parent,`${items.length} МАТЕРИАЛОВ`,caption);if(!items.length)element(parent,'p','ns-empty','Здесь пока тихо. Попробуй другой раздел.');items.slice(0,80).forEach(f=>fileRow(parent,f));if(items.length>80)element(parent,'p','ns-footnote','Показаны первые 80. Уточни фильтр, чтобы найти нужное.');};
    const folderCards=(parent,prefix)=>{
      const children=new Map();
      files.filter(f=>f.path.startsWith(prefix)).forEach(f=>{const rel=f.path.slice(prefix.length),slash=rel.indexOf('/');if(slash>0){const name=rel.slice(0,slash),child=`${prefix}${name}/`;if(!children.has(child))children.set(child,{name,path:child,count:0,latest:0});const x=children.get(child);x.count++;x.latest=Math.max(x.latest,f.stat.mtime||0);}});
      const wrap=element(parent,'div','ns-library-folders');for(const x of [...children.values()].sort((a,b)=>a.name.localeCompare(b.name,'ru'))){const b=button(wrap,'',()=>{this.libraryFolder=x.path;this.libraryMode='catalog';return this.refresh();},'ns-folder-card','folder');const text=element(b,'span','ns-folder-text');element(text,'strong','',x.name);element(text,'small','',`${x.count} материалов`);element(b,'span','ns-folder-arrow','↗');}return children;
    };
    const breadcrumb=(parent,prefix)=>{const bar=element(parent,'div','ns-breadcrumb');button(bar,'Каталог',()=>{this.libraryFolder='';return this.refresh();},'ns-breadcrumb-link','library');if(!prefix)return;let current='';for(const part of prefix.replace(/^03_Knowledge\//,'').replace(/^01_Domains\//,'').split('/').filter(Boolean)){current+=part+'/';const path=prefix.startsWith('03_Knowledge/')?`03_Knowledge/${current}`:`01_Domains/${current}`;button(bar,part,()=>{this.libraryFolder=path;return this.refresh();},'ns-breadcrumb-link','chevron-right');}};
    const render=()=>{
      body.replaceChildren();const q=this.libraryQuery.trim().toLowerCase();
      if(q){const hit=files.filter(f=>f.path.toLowerCase().includes(q));renderFiles(body,hit,'ПОИСК ПО ВСЕЙ БИБЛИОТЕКЕ');return;}
      if(this.libraryMode==='recent'){renderFiles(body,d.recent.slice(0,30),'ПОСЛЕДНИЕ МАТЕРИАЛЫ');return;}
      if(this.libraryMode==='inbox'){renderFiles(body,files.filter(f=>f.path.startsWith('00_Inbox/')),'ВХОДЯЩИЕ');return;}
      if(!this.libraryFolder){const grid=element(body,'div','ns-space-catalog');for(const space of LIBRARY_SPACES){const items=files.filter(f=>f.path.startsWith(space.path));const b=button(grid,'',()=>{this.libraryFolder=space.path;return this.refresh();},'ns-space-card',space.icon);const head=element(b,'div','ns-space-card-head');icon(head,space.icon);element(head,'span','ns-space-count',String(items.length));element(b,'strong','',space.title);element(b,'small','',space.note);element(b,'span','ns-space-card-arrow','Открыть ↗');}const inbox=files.filter(f=>f.path.startsWith('00_Inbox/'));const b=button(grid,'',()=>{this.libraryMode='inbox';this.libraryFolder='00_Inbox/';return this.refresh();},'ns-space-card ns-space-inbox','inbox');const head=element(b,'div','ns-space-card-head');icon(head,'inbox');element(head,'span','ns-space-count',String(inbox.length));element(b,'strong','', 'Входящие');element(b,'small','', 'Идеи, ссылки и необработанные заметки');element(b,'span','ns-space-card-arrow','Разобрать ↗');return;}
      breadcrumb(body,this.libraryFolder);const heading=element(body,'div','ns-library-branch-head');const pretty=this.libraryFolder.split('/').filter(Boolean).at(-1)||'Каталог';element(heading,'h2','',pretty);element(heading,'span','ns-muted',`${files.filter(f=>f.path.startsWith(this.libraryFolder)).length} внутри`);folderCards(body,this.libraryFolder);const direct=files.filter(f=>f.path.startsWith(this.libraryFolder)&&!f.path.slice(this.libraryFolder.length).includes('/'));if(direct.length){const list=element(body,'div','ns-library-list ns-library-direct');renderFiles(list,direct,'МАТЕРИАЛЫ ЭТОГО УРОВНЯ');}
    };
    search.addEventListener('input',()=>{this.libraryQuery=search.value;render();});render();
  }

  focus(shell, d) {
    const header = element(shell, 'div', 'ns-page-heading');
    element(header, 'span', 'ns-eyebrow', 'FOCUS / TIME & GYM');
    element(header, 'h1', 'ns-page-title', 'Твой ритм.\nТвоё время.');
    const mount = element(shell, 'div', 'ns-focus-mount');
    this.focusCleanup=this.mountFocus(mount);
  }
  mountFocus(parent) {
    const host = element(parent, 'div', 'focus-app');
    const el = (p, tag, cls, text) => element(p, tag, cls, text);
    const btn = (p, text, fn, cls = 'ns-button', glyph) => button(p, text, fn, cls, glyph);
    const fmt = ms => { let m = Math.floor(Math.max(0, ms) / 60000); return `${Math.floor(m / 60)}ч ${String(m % 60).padStart(2, '0')}м`; };
    const clock = ms => { let s = Math.floor(Math.max(0, ms) / 1000); return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map(v => String(v).padStart(2, '0')).join(':'); };
    const dateKeyLocal = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const shiftDate = (date, n) => { const d = new Date(date + 'T12:00:00'); d.setDate(d.getDate() + n); return dateKeyLocal(d); };
    const localDt = ms => { const d = new Date(ms); return `${dateKeyLocal(d)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
    const timeStr = ms => new Date(ms).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });

    let state = null, selected = null, span = 7, editing = false, busy = false, syncingGym = false, disposed = false;
    let liveLabel = null, liveTotal = null, liveGoalFill = null, loadedAt = 0, lastRenderKey = '';
    const canControl = Boolean(execFile);

    const totalFor = day => (state && day === state.currentDate ? state.liveTotals : (state?.history?.[day] || {}));
    const sumStudy = obj => Object.entries(obj || {}).reduce((a, [k, v]) => a + (k === 'gym' ? 0 : Number(v || 0)), 0);
    const sumGym = obj => Number(obj?.gym || 0);
    const sumAll = obj => Object.values(obj || {}).reduce((a, b) => a + Number(b || 0), 0);

    const api = (args) => new Promise((resolve, reject) => {
      if (!execFile) return reject(new Error('Таймер доступен только на ПК'));
      execFile('/home/devoid/.local/bin/study-timer', args, { encoding: 'utf8', timeout: 15000, maxBuffer: 8 * 1024 * 1024 }, (err, out, stderr) => {
        err ? reject(new Error(stderr || err.message)) : resolve(out);
      });
    });

    const syncLyfta = () => new Promise((resolve, reject) => {
      if (!execFile) return reject(new Error('Синхронизация Lyfta доступна только на ПК'));
      execFile('/home/devoid/.local/bin/lyfta-sync', ['--limit', '5'], { encoding: 'utf8', timeout: 25000, maxBuffer: 2 * 1024 * 1024 }, (err, out, stderr) => {
        err ? reject(new Error(stderr || err.message)) : resolve(out);
      });
    });

    const refresh = async (force = false) => {
      if (disposed || busy || editing) return;
      busy = true;
      try {
        const out = canControl
          ? await api(['dashboard'])
          : await this.p.app.vault.adapter.read('System/focus_snapshot.json');
        if(disposed)return;
        const nextState = JSON.parse(out);
        const key = JSON.stringify([nextState.revision, nextState.isRunning, nextState.activeSubjectId, nextState.currentDate, nextState.mode, nextState.pomoMinutes, nextState.sessions?.length, nextState.isRunning ? null : nextState.liveTotals]);
        state = nextState;
        loadedAt = Date.now();
        selected ||= state.currentDate;
        if (force || key !== lastRenderKey) {
          lastRenderKey = key;
          render();
        }
      } catch (e) {
        if(disposed)return;
        host.empty ? host.empty() : host.replaceChildren();
        const cardErr = el(host, 'section', 'ns-card');
        el(cardErr, 'p', 'focus-error', canControl
          ? ('Не удалось загрузить данные таймера: ' + e.message)
          : 'Снимок таймера System/focus_snapshot.json ещё не синхронизирован с ПК.');
        btn(cardErr, 'Повторить', () => refresh(true), 'ns-button', 'rotate-cw');
      } finally {
        busy = false;
      }
    };

    const act = async (args) => {
      try {
        await api(args);
        await refresh(true);
      } catch (e) {
        new Notice(e.message, 8000);
      }
    };

    const openEditor = (record) => {
      editing = true;
      const modal = new Modal(this.p.app);
      modal.modalEl.addClass('ns-modal');
      modal.titleEl.setText(record ? 'Редактировать занятие' : 'Добавить занятие');
      modal.contentEl.addClass('focus-editor');
      label(modal.contentEl, 'FOCUS / ЗАПИСЬ', record ? 'ИЗМЕНЕНИЕ' : 'НОВОЕ ЗАНЯТИЕ');

      const field = (lbl, type, val) => {
        const l = el(modal.contentEl, 'label', '', lbl);
        const i = el(l, 'input', 'ns-input');
        i.type = type;
        i.value = val;
        return i;
      };

      const subjectLabel = el(modal.contentEl, 'label', '', 'Предмет');
      const subject = el(subjectLabel, 'select', 'ns-input');
      (state.subjects || []).forEach(s => {
        const o = el(subject, 'option', '', s.name);
        o.value = s.id;
      });
      subject.value = record?.subject || (state.activeSubjectId !== 'gym' ? state.activeSubjectId : 'math');

      const kindLabel = el(modal.contentEl, 'label', '', 'Способ записи');
      const kind = el(kindLabel, 'select', 'ns-input');
      [['interval', 'Начало и конец'], ['duration', 'Только длительность']].forEach(([v, t]) => {
        const o = el(kind, 'option', '', t);
        o.value = v;
      });
      kind.value = record && !record.startedAt ? 'duration' : 'interval';

      const now = Date.now();
      const start = field('Начало', 'datetime-local', localDt(record?.startedAt || (selected === state.currentDate ? now - 3600000 : new Date(selected + 'T12:00:00').getTime())));
      const end = field('Конец', 'datetime-local', localDt(record?.endedAt || (selected === state.currentDate ? now : new Date(selected + 'T13:00:00').getTime())));
      const date = field('Учебный день', 'date', record?.date || selected);
      const minutes = field('Длительность, минут', 'number', String(Math.max(1, Math.round((record?.durationMs || 3600000) / 60000))));
      minutes.min = '1';
      minutes.max = '1440';
      const note = field('Заметка', 'text', record?.note || '');
      note.maxLength = 500;

      const toggleKind = () => {
        start.parentElement.hidden = end.parentElement.hidden = kind.value !== 'interval';
        date.parentElement.hidden = minutes.parentElement.hidden = kind.value === 'interval';
      };
      kind.onchange = toggleKind;
      toggleKind();

      el(modal.contentEl, 'p', 'ns-muted', 'Учебный день начинается в 05:00. Старые суммы сохранены без времени начала.');
      const msg = el(modal.contentEl, 'p', 'focus-error', '');

      const footer = el(modal.contentEl, 'div', 'ns-modal-footer');
      el(footer, 'span', 'ns-kbd', 'LOCAL / JSON');
      const save = btn(footer, 'Сохранить', async () => {
        save.disabled = true;
        try {
          const args = record ? ['edit-session', record.id] : ['add-session'];
          args.push('--subject', subject.value, '--note', note.value, '--revision', String(state.revision));
          if (kind.value === 'interval') args.push('--start', start.value, '--end', end.value);
          else args.push('--date', date.value, '--minutes', minutes.value);
          await api(args);
          selected = kind.value === 'duration' ? date.value : dateKeyLocal(new Date(new Date(start.value).getTime() - 5 * 3600000));
          modal.close();
          await refresh(true);
        } catch (e) {
          msg.textContent = e.message;
        } finally {
          save.disabled = false;
        }
      }, 'ns-button ns-primary', 'check');

      modal.onClose = () => { editing = false; };
      modal.open();
    };

    const render = () => {
      host.empty ? host.empty() : host.replaceChildren();
      if (!state) return;

      const subjects = state.subjects || [];
      const studySubjects = subjects.filter(s => s.id !== 'gym');
      const active = subjects.find(s => s.id === state.activeSubjectId) || {};
      const goalMs = Math.max(60000, (state.dailyGoalMinutes || 420) * 60000);
      const studyTodayMs = sumStudy(state.liveTotals);
      const isStudyRunning = Boolean(state.isRunning && state.activeSubjectId !== 'gym');

      // Period calculations
      const dates = Array.from({ length: span }, (_, i) => shiftDate(selected, i - span + 1));
      const studyTotals = dates.map(d => sumStudy(totalFor(d)));
      const gymTotals = dates.map(d => sumGym(totalFor(d)));
      const combinedStudy = studyTotals.reduce((a, b) => a + b, 0);
      const combinedGym = gymTotals.reduce((a, b) => a + b, 0);

      // 1. Nothing Hero Grid (Study Clock + Lyfta Gym Card)
      const heroGrid = el(host, 'div', 'ns-hero-grid focus-hero-grid');

      const heroCard = el(heroGrid, 'section', `ns-card ns-hero focus-hero ${state.isRunning ? 'is-running' : ''}`);
      heroCard.style.setProperty('--subject', active.color || '#e50914');
      label(heroCard, state.isRunning ? ('● В ФОКУСЕ · ' + (active.name || '').toUpperCase()) : '01 / СЕГОДНЯ · УЧЁБА И КОД', `ЦЕЛЬ ${fmt(goalMs)}`);
      el(heroCard, 'div', 'focus-clock', clock(state.isRunning ? state.elapsedMs : studyTodayMs));
      liveLabel = heroCard.querySelector('.focus-clock');

      const prog = el(heroCard, 'div', 'focus-goal-track');
      liveGoalFill = el(prog, 'i', '');
      liveGoalFill.style.width = `${Math.min(100, (studyTodayMs / goalMs) * 100)}%`;

      const heroBottom = el(heroCard, 'div', 'ns-hero-bottom');
      const pct = Math.min(999, Math.round((studyTodayMs / goalMs) * 100));
      liveTotal = el(heroBottom, 'p', '', state.isRunning
        ? `Текущая сессия идёт.\nВсего учёбы и кода сегодня: ${fmt(studyTodayMs)}`
        : `Прогресс к дневной норме: ${pct}% (${fmt(studyTodayMs)} из ${fmt(goalMs)}).\nТренировки в зале учитываются отдельно.`);
      const nextSid = state.activeSubjectId === 'gym' ? 'math' : (state.activeSubjectId || 'math');
      if (canControl) {
        btn(heroBottom, state.isRunning ? 'Завершить' : 'Продолжить', () => act(state.isRunning ? ['--quiet', 'stop'] : ['--quiet', 'start', nextSid]), state.isRunning ? 'ns-button ns-primary' : 'ns-button ns-hero-button', state.isRunning ? 'square' : 'play');
      } else {
        el(heroBottom, 'span', 'ns-muted', 'ТОЛЬКО ПРОСМОТР · С ПК');
      }

      const orbit = el(heroCard, 'div', 'ns-orbit');
      orbit.setAttribute('aria-hidden', 'true');
      el(orbit, 'i', 'ns-orbit-ticks');
      for (let i = 0; i < 4; i++) {
        const ring = el(orbit, 'div', `ns-orbit-ring ring-${i}`);
        el(ring, 'b', `ns-orbit-dot dot-${i}`);
      }
      el(orbit, 'i', 'ns-orbit-sub');

      // Right Warm Paper Card: Gym / Lyfta
      const gymCard = el(heroGrid, 'section', 'ns-card ns-today focus-gym-card');
      const gymSessions = (state.sessions || []).filter(r => r.subject === 'gym' && !r.deleted).sort((a, b) => (b.startedAt || 0) - (a.startedAt || 0));
      const latestGym = gymSessions[0] || null;
      label(gymCard, '02 / ЗАЛ · LYFTA', latestGym ? latestGym.date : 'НЕТ ДАННЫХ');

      const gymNum = el(gymCard, 'div', 'focus-gym-number');
      el(gymNum, 'strong', '', latestGym ? fmt(latestGym.durationMs) : '0ч 00м');
      el(gymNum, 'span', '', latestGym ? 'последняя' : '');

      const gymNote = latestGym ? (latestGym.note || 'Тренировка в зале') : 'Нажми синхронизацию, чтобы подтянуть данные из Lyfta.';
      el(gymCard, 'p', 'ns-today-caption', gymNote);

      const gymStats = el(gymCard, 'div', 'ns-today-stats focus-gym-footer');
      el(gymStats, 'span', '', `За ${span} дн: ${fmt(combinedGym)}`);
      if (canControl) {
        const syncBtn = btn(gymStats, syncingGym ? 'Синхронизация…' : 'Синхр. Lyfta', async () => {
          if (syncingGym) return;
          syncingGym = true;
          render();
          try {
            await syncLyfta();
            new Notice('Тренировки Lyfta синхронизированы');
            await refresh(true);
            await this.p.refresh();
          } catch (e) {
            new Notice('Ошибка Lyfta: ' + e.message, 8000);
          } finally {
            syncingGym = false;
            render();
          }
        }, 'ns-text-link focus-gym-sync', 'refresh-cw');
        syncBtn.disabled = syncingGym;
      }

      // 2. Study Subject Cards (4 cards cleanly styled like ns-card)
      const cards = el(host, 'div', 'focus-subjects');
      studySubjects.forEach(s => {
        const isCurrent = state.isRunning && state.activeSubjectId === s.id;
        const val = state.liveTotals?.[s.id] || 0;
        const cardEl = el(cards, canControl ? 'button' : 'div', `ns-card focus-subject ${isCurrent ? 'is-running' : ''}`);
        cardEl.style.setProperty('--subject', s.color);
        const top = el(cardEl, 'div', 'focus-subject-head');
        el(top, 'i', 'focus-subject-dot');
        el(top, 'span', '', s.name);
        el(cardEl, 'strong', '', fmt(val));
        const subGoalMs = Math.max(60000, (s.goalMinutes || 60) * 60000);
        const bar = el(cardEl, 'div', 'focus-subject-bar');
        el(bar, 'i', '').style.width = `${Math.min(100, (val / subGoalMs) * 100)}%`;
        const goalHrs = Math.round((s.goalMinutes || 60) / 60 * 10) / 10;
        el(cardEl, 'small', '', canControl ? (isCurrent ? '■ Пауза' : `▶ Начать · цель ${goalHrs}ч`) : `Цель ${goalHrs}ч`);
        if (canControl) cardEl.onclick = () => act(isCurrent ? ['--quiet', 'stop'] : ['--quiet', 'start', s.id]);
      });

      // 3. Toolbar: Date Stepper + Segmented Period Picker (ns-segment)
      const controls = el(host, 'div', 'focus-controls');
      const dateNav = el(controls, 'div', 'focus-date-nav');
      btn(dateNav, '‹', () => { selected = shiftDate(selected, -1); render(); }, 'ns-button focus-nav-btn');

      const dObj = new Date(selected + 'T12:00:00');
      const dFormatted = dObj.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', year: 'numeric', weekday: 'short' });
      const dateBadge = el(dateNav, 'label', 'focus-date-badge');
      el(dateBadge, 'span', 'focus-date-text', dFormatted);
      const picker = el(dateBadge, 'input', 'focus-date-input');
      picker.type = 'date';
      picker.value = selected;
      picker.max = state.currentDate;
      picker.onchange = () => { if (picker.value) { selected = picker.value; render(); } };

      const nextDay = btn(dateNav, '›', () => { if (selected < state.currentDate) { selected = shiftDate(selected, 1); render(); } }, 'ns-button focus-nav-btn');
      nextDay.disabled = selected >= state.currentDate;
      btn(dateNav, 'Сегодня', () => { selected = state.currentDate; render(); }, `ns-button focus-today-btn ${selected === state.currentDate ? 'is-active' : ''}`);

      const ranges = el(controls, 'div', 'ns-segment focus-ranges');
      [7, 30, 90].forEach(n => {
        btn(ranges, n + ' дней', () => { span = n; render(); }, `ns-segment-button ${span === n ? 'is-active' : ''}`);
      });

      // 4. Period Metrics Grid (exact .ns-week-metrics style)
      const metrics = el(host, 'div', 'ns-week-metrics focus-metrics');
      [
        [fmt(combinedStudy), 'учёба и код за период'],
        [fmt(combinedStudy / span), 'среднее в день (учёба)'],
        [fmt(Math.max(...studyTotals, 0)), 'лучший день (учёба)'],
        [`${studyTotals.filter(v => v > 0).length} / ${span}`, 'дней с фокусом']
      ].forEach(([val, lbl]) => {
        const c = el(metrics, 'section', 'ns-card');
        el(c, 'strong', 'ns-metric-number', val);
        el(c, 'span', 'ns-muted', lbl);
      });

      // 5. Rhythm Chart (.ns-card)
      const chartCard = el(host, 'section', 'ns-card focus-rhythm-card');
      label(chartCard, '03 / РИТМ ЗАНЯТИЙ', `ПО ПРЕДМЕТАМ И ЗАЛУ · ${span} ДН`);
      const chart = el(chartCard, 'div', 'focus-chart');
      const allTotals = dates.map((_, i) => studyTotals[i] + gymTotals[i]);
      const maxTotal = Math.max(goalMs, ...allTotals, 1);
      dates.forEach((d, i) => {
        const col = el(chart, 'button', `focus-day ${d === selected ? 'is-selected' : ''}`);
        const dayHint = `${d} · учёба: ${fmt(studyTotals[i])}${gymTotals[i] ? ' · зал: ' + fmt(gymTotals[i]) : ''}`;
        col.title = dayHint;
        col.onclick = () => { selected = d; render(); };
        const stack = el(col, 'div', 'focus-stack');
        stack.style.height = Math.max(3, (allTotals[i] / maxTotal) * 124) + 'px';
        subjects.forEach(s => {
          const v = totalFor(d)[s.id] || 0;
          if (!v) return;
          const bar = el(stack, 'div', '');
          bar.style.background = s.color;
          bar.style.flex = String(v);
        });
        if (span <= 30) el(col, 'small', '', d.slice(8));
      });

      const breakdown = el(chartCard, 'div', 'focus-breakdown');
      subjects.forEach(s => {
        const ms = dates.reduce((a, d) => a + (totalFor(d)[s.id] || 0), 0);
        const r = el(breakdown, 'div', 'focus-break-item');
        const left = el(r, 'span', 'focus-break-name');
        el(left, 'i', '').style.background = s.color;
        el(left, 'span', '', s.name);
        el(r, 'strong', '', fmt(ms));
      });

      // 6. Session Journal (.ns-card)
      const journal = el(host, 'section', 'ns-card focus-journal-card');
      const dayStudy = sumStudy(totalFor(selected));
      const dayGym = sumGym(totalFor(selected));
      const jHead = label(journal, `04 / ЖУРНАЛ · ${selected}`, `учёба ${fmt(dayStudy)}${dayGym ? ' · зал ' + fmt(dayGym) : ''}`);
      if (canControl) btn(jHead, 'Занятие', () => openEditor(null), 'ns-button ns-primary focus-add-btn', 'plus');

      const records = (state.sessions || []).filter(r => r.date === selected && !r.deleted).sort((a, b) => (b.startedAt || 0) - (a.startedAt || 0));
      if (state.isRunning && selected === state.currentDate) {
        el(journal, 'p', 'focus-live', '● ' + (active.name || 'Занятие') + ' · сессия активна. Чтобы изменить время, сначала заверши её.');
      }
      if (!records.length) {
        el(journal, 'p', 'ns-week-empty', 'За этот день пока нет завершённых сессий. Можно добавить вручную или синхронизировать Lyfta.');
      }
      records.forEach(r => {
        const s = subjects.find(sub => sub.id === r.subject);
        const row = el(journal, 'div', 'focus-session');
        const dot = el(row, 'i', 'focus-session-dot');
        dot.style.background = s?.color || '#eae9e4';
        const details = el(row, 'div', 'focus-session-info');
        const titleRow = el(details, 'div', 'focus-session-title');
        el(titleRow, 'strong', '', s?.name || r.subject);
        el(titleRow, 'span', 'focus-session-time', r.startedAt ? (timeStr(r.startedAt) + ' — ' + timeStr(r.endedAt)) : 'без времени начала');
        if (r.note) el(details, 'small', 'ns-muted', r.note);
        el(row, 'strong', 'focus-session-dur', fmt(r.durationMs));
        if (canControl) {
          const actions = el(row, 'div', 'focus-session-actions');
          btn(actions, 'Править', () => openEditor(r), 'ns-text-link');
          const remove = btn(actions, '×', () => {
            if (remove.dataset.confirm !== 'yes') {
              remove.dataset.confirm = 'yes';
              const sp = remove.querySelector('span');
              if (sp) sp.textContent = 'Удалить?'; else remove.textContent = 'Удалить?';
              return;
            }
            act(['delete-session', r.id, '--revision', String(state.revision)]);
          }, 'ns-text-link focus-del-btn');
          remove.title = 'Удалить с возможностью восстановления';
        }
      });

      const deleted = canControl ? (state.sessions || []).filter(r => r.date === selected && r.deleted) : [];
      if (deleted.length) {
        const bin = el(journal, 'details', 'ns-completed focus-bin');
        el(bin, 'summary', '', 'Удалённые · ' + deleted.length);
        deleted.forEach(r => {
          btn(bin, 'Восстановить ' + (subjects.find(s => s.id === r.subject)?.name || r.subject) + ' · ' + fmt(r.durationMs), () => act(['restore-session', r.id, '--revision', String(state.revision)]), 'ns-text-link');
        });
      }

      // 7. Footer
      const foot = el(host, 'div', 'focus-footer');
      el(foot, 'span', 'ns-muted', 'Локальное хранилище · учебный день начинается в 05:00');
      const footLinks = el(foot, 'div', 'focus-footer-links');
      btn(footLinks, 'Дневная заметка', () => this.p.open('02_Log/Days/' + selected + '.md'), 'ns-text-link', 'arrow-up-right');
      btn(footLinks, 'Обновить', () => refresh(true), 'ns-text-link', 'rotate-cw');
    };

    refresh(true);

    const ticker = window.setInterval(() => {
      if (!canControl || document.hidden || !host.isConnected || !host.offsetParent || !state || editing) return;
      if (state.isRunning && liveLabel) {
        const extra = Date.now() - loadedAt;
        let elapsed = state.elapsedMs + extra;
        if (state.mode === 'pomodoro') elapsed = Math.min(elapsed, state.pomoRemainingMs);
        liveLabel.textContent = clock(elapsed);
        const liveStudyTotal = sumStudy(state.liveTotals) + (state.activeSubjectId !== 'gym' ? (elapsed - state.elapsedMs) : 0);
        if (liveTotal) liveTotal.textContent = `Текущая сессия идёт.\nВсего учёбы и кода сегодня: ${fmt(liveStudyTotal)}`;
        if (liveGoalFill) {
          const goalMs = Math.max(60000, (state.dailyGoalMinutes || 420) * 60000);
          liveGoalFill.style.width = `${Math.min(100, (liveStudyTotal / goalMs) * 100)}%`;
        }
      }
    }, 1000);

    const poller = window.setInterval(() => {
      if (!document.hidden && host.isConnected && host.offsetParent && !editing && !syncingGym && !host.contains(document.activeElement)) refresh();
    }, 15000);

    return () => {
      disposed=true;
      window.clearInterval(ticker);
      window.clearInterval(poller);
    };
  }
  practice(shell, d) {
    const wheel=d.wheelSectors||[];
    const avg=wheel.length?(wheel.reduce((a,s)=>a+s.score,0)/wheel.length).toFixed(1):'0.0';
    const redCount=wheel.filter(s=>s.score<=5).length;
    const headCard=card(shell,'ns-practice-hero');
    const headRow=label(headCard,'05 / ПРАКТИКА МО КОВАЛЯ',`СРЕДНИЙ БАЛЛ ${avg} · КРАСНАЯ ЗОНА ${redCount}`);
    const headActions=element(headRow,'div','ns-practice-actions');
    button(headActions,'+ Сфера',()=>new WheelEditModal(this.p,wheel,-1).open(),'ns-button','plus');
    if(d.wheelPath)button(headActions,'Открыть файл ↗',()=>this.p.open(d.wheelPath),'ns-text-link');
    const body=element(headCard,'div','ns-wheel-layout');
    const svgBox=element(body,'div','ns-wheel-chart');
    if(wheel.length){
      const ns='http://www.w3.org/2000/svg', w=420, h=330, cx=210, cy=165, maxR=92;
      const svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox',`0 0 ${w} ${h}`);svg.classList.add('ns-wheel-svg');
      const mk=(tag,attrs)=>{const el=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));return el;};
      for(let r=2;r<=10;r+=2){
        svg.appendChild(mk('circle',{cx,cy,r:(maxR*r)/10,class:'ns-wheel-ring'}));
      }
      const n=wheel.length, pts=[];
      wheel.forEach((s,i)=>{
        const ang=-Math.PI/2+(2*Math.PI*i)/n;
        const x2=cx+Math.cos(ang)*maxR, y2=cy+Math.sin(ang)*maxR;
        svg.appendChild(mk('line',{x1:cx,y1:cy,x2:x2.toFixed(1),y2:y2.toFixed(1),class:'ns-wheel-axis'}));
        const vr=maxR*(s.score/10), px=cx+Math.cos(ang)*vr, py=cy+Math.sin(ang)*vr;
        pts.push([px,py,s]);
        const lx=cx+Math.cos(ang)*(maxR+20), ly=cy+Math.sin(ang)*(maxR+18);
        const anchor=Math.cos(ang)>0.25?'start':Math.cos(ang)<-0.25?'end':'middle';
        const shortName=s.name.replace(/\s*\([^)]*\)/g,'').trim();
        const txt=mk('text',{x:lx.toFixed(1),y:ly.toFixed(1),'text-anchor':anchor,'dominant-baseline':'middle',class:`ns-wheel-label ${s.score<=5?'is-red':''}`});
        txt.textContent=`${shortName} · ${s.score}`;
        svg.appendChild(txt);
      });
      svg.appendChild(mk('polygon',{points:pts.map(([x,y])=>`${x.toFixed(1)},${y.toFixed(1)}`).join(' '),class:'ns-wheel-poly'}));
      pts.forEach(([x,y,s],idx)=>{
        const dot=mk('circle',{cx:x.toFixed(1),cy:y.toFixed(1),r:s.score<=5?4.2:3.2,class:`ns-wheel-dot ${s.score<=5?'is-red':''}`});
        dot.addEventListener('click',()=>new WheelEditModal(this.p,wheel,idx).open());
        svg.appendChild(dot);
      });
      svgBox.appendChild(svg);
    }else{
      const empty=element(svgBox,'div','ns-empty');element(empty,'strong','','Колесо баланса пока не заполнено');element(empty,'span','','Создай файл или нажми «+ Сфера».');
    }
    const list=element(body,'div','ns-wheel-list');
    wheel.forEach((s,idx)=>{
      const row=element(list,'div',`ns-wheel-item ${s.score<=5?'is-red':s.score===6?'is-warn':'is-ok'}`);
      row.style.animationDelay=`${idx*30}ms`;
      const top=element(row,'div','ns-wheel-item-top');
      const title=element(top,'div','ns-wheel-item-title');
      element(title,'span','ns-wheel-zone',wheelZone(s.score));
      element(title,'strong','',s.name);
      const stepper=element(top,'div','ns-wheel-stepper');
      button(stepper,'−',()=>{if(s.score>1){const next=wheel.map((x,i)=>i===idx?{...x,score:x.score-1}:x);return this.p.saveWheel(next);}},'ns-step-btn');
      element(stepper,'span','ns-wheel-score',`${s.score}/10`);
      button(stepper,'+',()=>{if(s.score<10){const next=wheel.map((x,i)=>i===idx?{...x,score:x.score+1}:x);return this.p.saveWheel(next);}},'ns-step-btn');
      button(stepper,'',()=>new WheelEditModal(this.p,wheel,idx).open(),'ns-step-btn ns-edit-btn','pencil');
      const bar=element(row,'div','ns-wheel-bar');element(bar,'i','').style.width=`${s.score*10}%`;
      if(s.step)element(row,'p','ns-wheel-step',`→ ${s.step}`);
      if(s.pain||s.ideal){
        const det=element(row,'details','ns-wheel-more');
        element(det,'summary','','Минус и 10/10');
        if(s.pain)element(det,'p','ns-wheel-meta',`Минус: ${s.pain}`);
        if(s.ideal)element(det,'p','ns-wheel-meta ns-wheel-ideal',`10/10: ${s.ideal}`);
      }
    });

    const triggers=d.triggerItems||[];
    const trigCard=card(shell,'ns-practice-hub');
    const trigHead=label(trigCard,'ТРИГГЕРЫ ПРОКРАСТИНАЦИИ · КОНСТРУКТОР',`${triggers.length} РАЗБОР.`);
    const trigAct=element(trigHead,'div','ns-practice-actions');
    button(trigAct,'+ Разбор задачи',()=>new TriggerEditModal(this.p,triggers,-1).open(),'ns-button','plus');
    button(trigAct,'Открыть файл ↗',()=>this.p.open(TRIGGERS_PATH),'ns-text-link');
    const trigGrid=element(trigCard,'div','ns-trigger-grid');
    triggers.forEach((item,idx)=>{
      const box=element(trigGrid,'div','ns-trigger-card');
      box.style.animationDelay=`${idx*35}ms`;
      const top=element(box,'div','ns-wheel-item-top');
      element(top,'strong','ns-trigger-title',item.task);
      button(top,'',()=>new TriggerEditModal(this.p,triggers,idx).open(),'ns-step-btn ns-edit-btn','pencil');
      if(item.triggers?.length){
        const tags=element(box,'div','ns-trigger-tags');
        item.triggers.forEach(t=>element(tags,'span','ns-trigger-tag',t));
      }
      if(item.contra)element(box,'p','ns-trigger-contra',`→ ${item.contra}`);
    });
    if(!triggers.length)element(trigGrid,'p','ns-muted','Пока пусто — нажми «+ Разбор задачи», когда попадётся тяжёлый монолит.');

    const hub=card(shell,'ns-practice-hub');
    const hubHead=label(hub,'ВСЕ ЗАПОЛНЕННЫЕ УПРАЖНЕНИЯ МО',`${(d.practiceNotes||[]).length} МАТ.`);
    button(hubHead,'Кодекс МО (37 лекций) ↗',()=>this.p.open('03_Knowledge/Мышление и Продуктивность/README.md'),'ns-text-link');
    const grid=element(hub,'div','ns-practice-grid');
    (d.practiceNotes||[]).forEach((item,idx)=>{
      const b=button(grid,item.title,()=>this.p.open(item.path),'ns-practice-card','sparkles');
      b.style.animationDelay=`${idx*40}ms`;
      if(item.exercise)element(b,'small','',`${item.exercise}${item.updated?` · ${item.updated}`:''}`);
    });
    if(!(d.practiceNotes||[]).length)element(grid,'p','ns-muted','Здесь будут собираться все твои заполненные упражнения (type: mo-practice).');
  }
  exams(shell, d) {
    const subMeta = EXAM_SUBJECTS.find(s => s.id === this.examSubject) || EXAM_SUBJECTS[0];
    const examsData = d.examsData || { math: { bugs: [], history: [] }, rus: { bugs: [], history: [] }, inf: { bugs: [], history: [] } };
    const subData = examsData[subMeta.id] || { bugs: [], history: [] };
    const mx = computeExamMatrix(subMeta, subData);

    const header = element(shell, 'div', 'ns-page-heading ns-exam-heading');
    element(header, 'span', 'ns-eyebrow', 'EXAMS / ERROR RADAR');
    element(header, 'h1', 'ns-page-title', 'Меньше описок.\nБольше баллов.');
    const headBtns = element(header, 'div', 'ns-exam-head-actions');
    button(headBtns, 'Занести пробник', () => new ExamModal(this.p, subMeta.id).open(), 'ns-button ns-primary', 'plus');
    button(headBtns, 'Открыть Пробники.md ↗', () => this.p.open(EXAMS_PATH), 'ns-button', 'file-text');

    const subTabs = element(shell, 'div', 'ns-segment ns-exam-subjects');
    EXAM_SUBJECTS.forEach(s => {
      const cnt = (examsData[s.id]?.bugs || []).filter(b => !b.done).length;
      const lbl = cnt ? `${s.name} · ${cnt}` : s.name;
      button(subTabs, lbl, () => { this.examSubject = s.id; this.examFilterNum = null; return this.refresh(); }, `ns-segment-button ${s.id === subMeta.id ? 'is-active' : ''}`);
    });

    const stats = element(shell, 'div', 'ns-week-metrics');
    const delta = mx.latest && mx.prev ? mx.latest.score - mx.prev.score : null;
    const latestMain = mx.latest ? `${mx.latest.score} б.` : '—';
    const latestSub = mx.latest ? `${mx.latest.primary}/${mx.latest.maxPrimary}${delta !== null ? ` · ${delta > 0 ? '+' : ''}${delta} б.` : ''} · ${mx.latest.title}` : 'нет пробников';
    [
      [latestMain, latestSub],
      [String(mx.glitchLatest), 'сбоев [Глитч] в последнем'],
      [String(mx.bugTiles), `горящих номеров (багов: ${mx.activeCount})`],
      [`${mx.cleanCount}/${mx.count}`, `чистых номеров (под ?: ${mx.warnTiles})`]
    ].forEach(([val, lbl]) => {
      const c = card(stats);
      element(c, 'strong', 'ns-metric-number', val);
      element(c, 'span', 'ns-muted', lbl);
    });

    const matrixCard = card(shell, 'ns-exam-matrix-card');
    const mHead = label(matrixCard, `МАТРИЦА НОМЕРОВ · ${subMeta.name.toUpperCase()}`);
    const legend = element(mHead, 'div', 'ns-matrix-legend');
    [['bug', 'сбой'], ['warn', 'шаткий / ?'], ['recovered', 'закрыт'], ['ok', 'чисто']].forEach(([st, txt]) => {
      const it = element(legend, 'span', 'ns-legend-item');
      element(it, 'i', `ns-legend-dot is-${st}`);
      element(it, 'span', '', txt);
    });
    const grid = element(matrixCard, 'div', 'ns-matrix-grid');
    mx.tiles.forEach((tile, idx) => {
      const isSel = this.examFilterNum === tile.num;
      const b = button(grid, pad(tile.num), () => {
        this.examFilterNum = isSel ? null : tile.num;
        return this.refresh();
      }, `ns-matrix-tile is-${tile.status}${isSel ? ' is-selected' : ''}`);
      b.style.setProperty('--d', `${Math.min(idx, 27) * 9}ms`);
      b.title = `№${pad(tile.num)} · сбоев: ${tile.failCount} · активных: ${tile.activeCount}${tile.inLatestDoubt ? ' · сомнения ?' : ''}`;
      if (tile.failCount > 0) element(b, 'small', 'ns-tile-badge', tile.failCount > 1 ? `×${tile.failCount}` : '•');
      else if (tile.inLatestDoubt) element(b, 'small', 'ns-tile-badge', '?');
    });

    const bottomGrid = element(shell, 'div', 'ns-work-grid ns-exam-grid');
    const bugCard = card(bottomGrid, 'ns-exam-bugs-card');
    const bHead = label(bugCard, 'ОЧЕРЕДЬ РЕМОНТА И ЛОГ БАГОВ', this.examFilterNum ? `ФИЛЬТР: №${pad(this.examFilterNum)}` : `${subData.bugs.length} ЗАПИСЕЙ`);
    if (this.examFilterNum) button(bHead, `Сбросить №${pad(this.examFilterNum)} ×`, () => { this.examFilterNum = null; return this.refresh(); }, 'ns-text-link');

    const fSeg = element(bugCard, 'div', 'ns-segment');
    [['active', 'Активные'], ['done', 'Закрытые'], ['all', 'Все']].forEach(([k, name]) => {
      button(fSeg, name, () => { this.examBugFilter = k; return this.refresh(); }, `ns-segment-button ${this.examBugFilter === k ? 'is-active' : ''}`);
    });

    const quickForm = element(bugCard, 'form', 'ns-bug-quick-form');
    const numIn = element(quickForm, 'input', 'ns-input ns-bug-num-in');
    numIn.type = 'number'; numIn.min = '1'; numIn.max = '35'; numIn.placeholder = '№';
    if (this.examFilterNum) numIn.value = String(this.examFilterNum);
    const tagSel = element(quickForm, 'select', 'ns-input ns-bug-tag-sel');
    BUG_TAGS.forEach(t => { const o = element(tagSel, 'option', '', t); o.value = t; });
    tagSel.value = 'Метод';
    const noteIn = input(quickForm, 'Суть бага из практики…', 'ns-input ns-bug-note-in');
    const addBtn = button(quickForm, '', () => {}, 'ns-add-task', 'plus');
    addBtn.type = 'submit'; addBtn.setAttribute('aria-label', 'Добавить ошибку');
    quickForm.addEventListener('submit', async e => {
      e.preventDefault();
      const note = noteIn.value.trim();
      if (!note || addBtn.disabled) return;
      const numVal = Number(numIn.value);
      addBtn.disabled = true;
      try {
        await this.p.addExamBug(subMeta.id, {
          num: Number.isInteger(numVal) && numVal > 0 ? numVal : null,
          tag: tagSel.value,
          note,
          source: 'Практика',
          date: dateKey()
        });
      } finally { addBtn.disabled = false; }
    });

    const filteredBugs = subData.bugs.filter(b => {
      if (this.examBugFilter === 'active' && b.done) return false;
      if (this.examBugFilter === 'done' && !b.done) return false;
      if (this.examFilterNum && b.num !== this.examFilterNum) return false;
      return true;
    });
    const bugList = element(bugCard, 'div', 'ns-exam-bug-list');
    if (!filteredBugs.length) {
      const empty = element(bugList, 'div', 'ns-empty');
      icon(empty, 'check-check');
      element(empty, 'strong', '', this.examFilterNum ? `По №${pad(this.examFilterNum)} сбоев нет.` : 'Список пуст.');
      element(empty, 'span', '', 'Добавь одиночный сбой выше или занеси пробник.');
    }
    filteredBugs.forEach(b => {
      const row = element(bugList, 'div', `ns-bug-row ${b.done ? 'is-done' : ''}`);
      const chk = element(row, 'input', 'ns-checkbox'); chk.type = 'checkbox'; chk.checked = b.done;
      chk.addEventListener('change', async () => { chk.disabled = true; try { await this.p.toggleExamBug(b, chk.checked); } catch (err) { chk.checked = b.done; report(err); } finally { chk.disabled = false; } });
      if (b.num) button(row, `№${pad(b.num)}`, () => { this.examFilterNum = this.examFilterNum === b.num ? null : b.num; return this.refresh(); }, 'ns-bug-num');
      else element(row, 'span', 'ns-bug-num', '—');
      element(row, 'span', `ns-bug-tag ${b.tag === 'Глитч' ? 'is-glitch' : ''}`, b.tag);
      const body = element(row, 'div', 'ns-bug-body');
      element(body, 'span', 'ns-bug-text', b.note);
      if (b.source || b.date) element(body, 'small', 'ns-muted', [b.source, b.date].filter(Boolean).join(' · '));
      const del = button(row, '×', () => {
        if (del.dataset.confirm !== 'yes') {
          del.dataset.confirm = 'yes';
          const sp = del.querySelector('span'); if (sp) sp.textContent = 'Удалить?'; else del.textContent = 'Удалить?';
          return;
        }
        return this.p.deleteExamBug(b);
      }, 'ns-text-link focus-del-btn');
    });

    const histCard = card(bottomGrid, 'ns-exam-hist-card');
    label(histCard, 'ИСТОРИЯ ПРОБНИКОВ', `${mx.sortedHistory.length} СРЕЗОВ`);
    if (!mx.sortedHistory.length) {
      const empty = element(histCard, 'div', 'ns-empty');
      icon(empty, 'file-text');
      element(empty, 'strong', '', 'Пробников пока нет.');
      element(empty, 'span', '', 'Нажми «Занести пробник», чтобы начать трекать прогресс.');
    }
    const histList = element(histCard, 'div', 'ns-exam-hist-list');
    [...mx.sortedHistory].reverse().forEach(ex => {
      const item = element(histList, 'div', 'ns-exam-hist-item');
      const top = element(item, 'div', 'ns-exam-hist-top');
      const titleBox = element(top, 'div', 'ns-exam-hist-title');
      element(titleBox, 'strong', '', ex.title);
      element(titleBox, 'small', 'ns-muted', ex.date);
      const scoreBox = element(top, 'div', 'ns-exam-hist-score');
      element(scoreBox, 'strong', '', `${ex.score} б.`);
      element(scoreBox, 'small', 'ns-muted', `${ex.primary}/${ex.maxPrimary}`);
      const del = button(top, '×', () => {
        if (del.dataset.confirm !== 'yes') {
          del.dataset.confirm = 'yes';
          const sp = del.querySelector('span'); if (sp) sp.textContent = 'Удалить?'; else del.textContent = 'Удалить?';
          return;
        }
        return this.p.deleteExamRecord(ex);
      }, 'ns-text-link focus-del-btn');
      if (ex.errors.length || ex.doubts.length) {
        const pills = element(item, 'div', 'ns-exam-hist-pills');
        ex.errors.forEach(n => button(pills, `№${pad(n)}`, () => { this.examFilterNum = this.examFilterNum === n ? null : n; return this.refresh(); }, `ns-hist-pill is-bug ${this.examFilterNum === n ? 'is-selected' : ''}`));
        ex.doubts.forEach(n => button(pills, `№${pad(n)}?`, () => { this.examFilterNum = this.examFilterNum === n ? null : n; return this.refresh(); }, `ns-hist-pill is-warn ${this.examFilterNum === n ? 'is-selected' : ''}`));
      }
    });
  }
  navigation(d) {
    const c=element(this.root,'div','ns-nav-inner');
    const brand=element(c,'div','ns-side-brand');element(brand,'i','ns-led');element(brand,'span','','SPACE');element(brand,'small','','/ 01');
    element(c,'p','ns-nav-subtitle','A LITTLE ROOM TO THINK.');
    button(c,'Обзор',()=>this.p.activate(),'ns-nav-button ns-nav-home','circle-dot');
    button(c,'Сегодня',()=>this.p.openDay(),'ns-nav-button','sun');
    button(c,'Неделя',()=>this.p.activate('week'),'ns-nav-button','calendar-range');
    button(c,'Библиотека',()=>this.p.activate('library'),'ns-nav-button','library');
    button(c,'Фокус',()=>this.p.activate('focus'),'ns-nav-button','timer');
    button(c,'Практика',()=>this.p.activate('practice'),'ns-nav-button','compass');
    button(c,'Пробники',()=>this.p.activate('exams'),'ns-nav-button','crosshair');
    const inbox=button(c,'Входящие',()=>this.p.activate('library','00_Inbox/'),'ns-nav-inbox','inbox');element(inbox,'b','',String(d.inboxCount));
    button(c,'Поймать мысль',()=>new CaptureModal(this.p).open(),'ns-button ns-nav-capture','plus');
    const bottom=element(c,'div','ns-nav-bottom');element(bottom,'span','ns-small-dot');element(bottom,'span','','Твои данные. Твоё пространство.');
  }
  pulse(d) {
    const c=element(this.root,'div','ns-pulse-inner');label(c,'PULSE / ТВОЙ РИТМ');
    const time=element(c,'div','ns-pulse-clock');element(time,'span','ns-clock');element(time,'small','',new Date().toLocaleDateString('ru-RU',{weekday:'long',day:'numeric',month:'long'}));
    const cal=element(c,'div','ns-mini-calendar');
    const first=d.today.slice(0,8)+'01',offset=(fromKey(first).getDay()+6)%7;
    const monthLabel=element(cal,'div','ns-calendar-month',fromKey(d.today).toLocaleDateString('ru-RU',{month:'long',year:'numeric'}));
    const days=element(cal,'div','ns-calendar-grid');DAYS.forEach(n=>element(days,'span','ns-calendar-dow',n));
    const max=new Date(fromKey(d.today).getFullYear(),fromKey(d.today).getMonth()+1,0).getDate();
    for(let i=0;i<offset;i++)element(days,'span','');
    for(let i=1;i<=max;i++){const key=d.today.slice(0,8)+pad(i),exists=!!this.p.app.vault.getAbstractFileByPath(`${DAY}${key}.md`);
      const b=button(days,String(i),()=>this.p.openDay(key),`ns-calendar-day ${key===d.today?'is-today':''} ${exists?'has-note':''}`);b.title=`${key} · ${exists?'Открыть дневник':'Создать дневник'}`;}
    label(c,'ЭТА НЕДЕЛЯ',weekKey());
    [['graduation-cap','Учёба',`${fmt(d.weekEge)} ч`],['terminal','Код',`${fmt(d.weekWork)} ч`],['languages','English',`${d.weekEnglish} / 7`]].forEach(([glyph,title,value])=>{const row=element(c,'div','ns-pulse-stat');icon(row,glyph);element(row,'span','',title);element(row,'strong','',value);});
    const track=element(c,'div','ns-quick-track');label(track,'ЗАПИСАТЬ ЗА СЕГОДНЯ');
    button(track,'Учёба +30м',()=>this.p.track('ege_time',0.5),'ns-track-button','plus');
    button(track,'Код +30м',()=>this.p.track('work_time',0.5),'ns-track-button','plus');
    button(track,d.todayEnglishDone?'English · готово':'English · отметить',()=>this.p.english(),`ns-track-button ${d.todayEnglishDone?'is-active':''}`,'check');
    const inbox=element(c,'div','ns-inbox-widget');label(inbox,'INBOX / РАЗОБРАТЬ');
    const count=element(inbox,'div','ns-inbox-count');element(count,'strong','',pad(d.inboxCount));element(count,'span','','во входящих');
    d.library.filter(f=>f.path.startsWith('00_Inbox/')).slice(0,2).forEach(f=>button(inbox,f.basename,()=>this.p.open(f.path),'ns-inbox-note','file-text'));
    button(inbox,d.inboxCount?'Разобрать входящие':'Поймать мысль',()=>d.inboxCount?this.p.activate('library','00_Inbox/'):new CaptureModal(this.p).open(),'ns-button','arrow-up-right');
    button(c,'Открыть граф связей',()=>this.p.app.commands.executeCommandById('graph:open'),'ns-graph-link','git-fork');
  }
}

class SpaceSettings extends PluginSettingTab {
  constructor(app,plugin){super(app,plugin);this.p=plugin;}
  display(){const c=this.containerEl;c.empty();c.createEl('h2',{text:'Nothing Space'});
    new Setting(c).setName('Открывать SPACE при запуске').setDesc('Главный экран появится при открытии хранилища.').addToggle(t=>t.setValue(this.p.settings.openOnStartup).onChange(async value=>{this.p.settings.openOnStartup=value;await this.p.saveData(this.p.settings);}));
    new Setting(c).setName('Боковые панели').setDesc('Вернуть навигацию и пульс, если панели были закрыты.').addButton(b=>b.setButtonText('Показать').onClick(()=>this.p.showSidebars().catch(report)));
    new Setting(c).setName('Краткое руководство').addButton(b=>b.setButtonText('Открыть').onClick(()=>this.p.open('System/Nothing Space/Начни здесь.md')));
    c.createEl('p',{text:'SPACE работает локально. Задачи остаются в Markdown, время — в привычных свойствах ege_time и work_time. Отключение плагина не удаляет записи.'});
  }
}

class NothingSpace extends Plugin {
  async onload() {
    this.settings={...DEFAULTS,...await this.loadData()};
    const legacyKeys=['timer','duration','subject'];
    if(legacyKeys.some(key=>key in this.settings)){for(const key of legacyKeys)delete this.settings[key];await this.saveData(this.settings);}
    this.interfaces=new Set();this.cache=new Map();this.creating=new Map();this.refreshId=null;this.refreshGeneration=0;this.currentDay=dateKey();this.unloaded=false;
    this.registerView(HOME,leaf=>new SpaceView(leaf,this,HOME));this.registerView(NAV,leaf=>new SpaceView(leaf,this,NAV));this.registerView(PULSE,leaf=>new SpaceView(leaf,this,PULSE));
    this.registerMarkdownCodeBlockProcessor('nothing-space',(_,el,ctx)=>ctx.addChild(new InlineSpace(el,this,'overview')));
    this.registerMarkdownCodeBlockProcessor('nothing-space-focus',(_,el,ctx)=>ctx.addChild(new InlineSpace(el,this,'focus')));
    this.registerEvent(this.app.workspace.on('file-open',file=>{
      if(file?.basename==='Фокус'){
        const leaf=this.app.workspace.getMostRecentLeaf();
        if(leaf&&leaf.view?.file?.basename==='Фокус'){
          leaf.setViewState({type:HOME,active:true}).then(()=>{if(leaf.view?.ui)return leaf.view.ui.go('focus');}).catch(report);
        }else this.activate('focus').catch(report);
      }
    }));
    const commands=[
      ['open','Открыть SPACE',()=>this.activate(),[{modifiers:['Mod','Alt'],key:'Home'}]],
      ['capture','Быстрый захват',()=>new CaptureModal(this).open(),[{modifiers:['Mod','Shift'],key:' '}]],
      ['today','Открыть сегодняшний дневник',()=>this.openDay(),[{modifiers:['Mod','Alt'],key:'d'}]],
      ['week','Открыть план недели',()=>this.openWeek()],
      ['library','Открыть библиотеку',()=>this.activate('library')],
      ['focus','Открыть Фокус',()=>this.activate('focus'),[{modifiers:['Mod','Alt'],key:'f'}]],
      ['practice','Открыть Практику МО',()=>this.activate('practice')],
      ['exams','Открыть Пробники',()=>this.activate('exams')],
      ['random','Случайный конспект',()=>this.randomNote()],
      ['sidebars','Показать боковые панели',()=>this.showSidebars()]
    ];
    commands.forEach(([id,name,fn,hotkeys])=>this.addCommand({id,name,hotkeys,callback:()=>Promise.resolve().then(fn).catch(report)}));
    this.addRibbonIcon('circle-dot','Nothing Space',()=>this.activate().catch(report));
    this.addRibbonIcon('plus','SPACE · быстрый захват',()=>new CaptureModal(this).open());
    this.registerObsidianProtocolHandler('focus',()=>this.activate('focus'));
    this.registerObsidianProtocolHandler('nothing-space',(p)=>this.activate(p.tab||'focus'));
    this.addSettingTab(new SpaceSettings(this.app,this));
    for(const event of ['modify','create','delete','rename'])this.registerEvent(this.app.vault.on(event,(file,oldPath)=>{if(['md','canvas','base'].includes(file?.extension)||event==='rename'){this.cache.delete(file?.path);if(oldPath)this.cache.delete(oldPath);this.scheduleRefresh();}}));
    this.registerEvent(this.app.metadataCache.on('resolved',()=>this.scheduleRefresh()));
    this.registerInterval(window.setInterval(()=>{this.paintClock();if(this.currentDay!==dateKey()){this.currentDay=dateKey();this.scheduleRefresh();}},1000));
    this.register(()=>window.clearTimeout(this.refreshId));
    this.app.workspace.onLayoutReady(()=>{if(this.settings.openOnStartup)this.activate().catch(report);});
  }
  onunload(){this.unloaded=true;this.refreshGeneration++;window.clearTimeout(this.refreshId);for(const ui of this.interfaces)ui.destroy();this.interfaces.clear();}
  scheduleRefresh(){if(this.unloaded)return;window.clearTimeout(this.refreshId);this.refreshId=window.setTimeout(()=>this.refresh({background:true}).catch(report),350);}
  async refresh({background=false}={}){
    if(this.unloaded)return;
    window.clearTimeout(this.refreshId);
    const generation=++this.refreshGeneration;
    const data=await this.snapshot();
    if(this.unloaded||generation!==this.refreshGeneration)return;
    this.lastSnapshot=data;
    await Promise.all([...this.interfaces].map(ui=>ui.refresh({background,data})));
  }
  async snapshot() {
    const allFiles=this.app.vault.getFiles();
    const files=allFiles.filter(f=>f.extension==='md'),today=dateKey(),start=monday(today),end=shift(start,6);
    const canvasMap=new Map(),fileByPath=new Map();
    for(const f of allFiles){fileByPath.set(f.path,f);if(f.extension==='canvas')canvasMap.set(f.basename,f);}
    const source=files.filter(f=>!f.path.startsWith('Archive/')&&(!f.path.startsWith('System/')||f.path.startsWith('System/Practice/')||f.path===BODY_PATH)&&(
      f.path.startsWith(DAY)||f.path.startsWith(WEEK)||f.path===WHEEL_PATH||f.path===BODY_PATH||f.path.startsWith('System/Practice/')||f.path.startsWith('00_Inbox/')||f.path.startsWith('01_Domains/')||f.path.startsWith('03_Knowledge/ЕГЭ/Русский/Номера/')||f.path==='03_Knowledge/ЕГЭ/Русский/00_Словник_Ударения.md'||
      this.app.metadataCache.getFileCache?.(f)?.frontmatter?.type==='mo-practice'||
      this.app.metadataCache.getFileCache?.(f)?.tags?.some(t=>['#focus','#q1'].includes(t.tag))));
    const entries=await Promise.all(source.map(async f=>{
      const version=`${f.stat.mtime}:${f.stat.size}`,cached=this.cache.get(f.path);if(cached?.version===version)return cached;
      const content=await this.app.vault.cachedRead(f),fm=frontmatter(content),wheel=(f.path===WHEEL_PATH||fm.type==='mo-practice')?parseWheel(content):null;
      const triggers=f.path===TRIGGERS_PATH?parseTriggers(content):null;
      const exams=f.path===EXAMS_PATH?parseExams(content):null;
      const anchor=f.path===ANCHOR_PATH?parseAnchor(content,fm):null;
      const bodyRows=f.path===BODY_PATH?parseBodyMeasurements(content):null;
      const eveningCheckout=f.path===`${DAY}${today}.md`?parseEveningCheckout(content):null;
      const entry={version,file:f,fm,tasks:parseTasks(content,f.path),wheel,triggers,exams,anchor,bodyRows,eveningCheckout};this.cache.set(f.path,entry);return entry;
    }));
    const entryByPath=new Map();for(const e of entries)entryByPath.set(e.file.path,e);
    let focusRunning=false,activeSubjectName='',focusGymSessions=[];
    const focusSnap=fileByPath.get(FOCUS_SNAPSHOT_PATH);
    if(focusSnap){
      try{
        const snap=JSON.parse(await this.app.vault.cachedRead(focusSnap));
        focusRunning=Boolean(snap?.isRunning);
        if(focusRunning&&snap?.activeSubjectId){
          activeSubjectName=snap.subjects?.find(s=>s.id===snap.activeSubjectId)?.name||'';
        }
        focusGymSessions=(snap?.sessions||[]).filter(s=>s.subject==='gym'&&!s.deleted&&/^\d{4}-\d{2}-\d{2}$/.test(s.date||''));
      }catch(_){}
    }
    const tasks=entries.flatMap(e=>e.tasks),daily=entries.filter(e=>e.file.path.startsWith(DAY));
    const weekTasks=tasks.filter(t=>t.date>=start&&t.date<=end&&(t.path.startsWith(DAY)||t.path.startsWith(WEEK)));
    const focusTasks=tasks.filter(t=>t.focus&&(!t.date||t.date===today));
    const todayTasks=tasks.filter(t=>((t.date===today&&(t.path.startsWith(DAY)||t.path.startsWith(WEEK)))||focusTasks.includes(t)));
    const weekEngTasks=new Map();
    for(const t of tasks)if(t.path.startsWith(WEEK)&&t.date&&isEnglishTask(t))weekEngTasks.set(t.date,t);
    const activity={};const at=key=>(activity[key]||(activity[key]={done:0,hours:0,english:false,gym:0}));
    for(const t of tasks)if(t.date&&t.done)at(t.date).done++;
    for(const [key,t] of weekEngTasks)at(key).english=t.done;
    let weekEge=0,weekWork=0,weekEnglish=0,todayFM={};
    daily.forEach(({file,fm})=>{
      const key=file.basename;if(!/^\d{4}-\d{2}-\d{2}$/.test(key))return;
      const english=weekEngTasks.has(key)?weekEngTasks.get(key).done:(fm.english_done===true);
      Object.assign(at(key),{hours:parseNum(fm.ege_time)+parseNum(fm.work_time),english,gym:parseNum(fm.gym_weight)});
      if(key===today)todayFM=fm;
      if(key>=start&&key<=end){weekEge+=parseNum(fm.ege_time);weekWork+=parseNum(fm.work_time);}
    });
    for(let i=0;i<7;i++){const k=shift(start,i);if(activity[k]?.english)weekEnglish++;}
    const todayEnglishDone=Boolean(activity[today]?.english);
    const activeDays=Object.entries(activity).filter(([key,s])=>key>=shift(today,-125)&&key<=today&&(s.done>0||s.hours>0||s.english||s.gym>0)).length;
    const library=allFiles.filter(f=>['md','canvas','base'].includes(f.extension)&&(f.path.startsWith('03_Knowledge/')||f.path.startsWith('00_Inbox/')||f.path.startsWith('01_Domains/'))).sort((a,b)=>b.stat.mtime-a.stat.mtime||a.path.localeCompare(b.path));
    const candidates=library.filter(f=>f.path.startsWith('03_Knowledge/'));
    const opened=(this.app.workspace.getLastOpenFiles?.()||[]).map(path=>candidates.find(f=>f.path===path)).filter(Boolean);
    const recent=[...opened,...candidates.filter(f=>!opened.includes(f))];
    const reviewItems=(await Promise.all(entries.filter(e=>e.fm.type==='rus_schema'&&Number.isFinite(Number(e.fm.task_num))).map(async e=>{
      const num=Number(e.fm.task_num),last=isoDate(e.fm.last_check);
      const canvas=canvasMap.get(`Номер ${num}`);
      const quizzes=e.tasks.filter(t=>/https?:\/\//.test(t.text));
      const collect=map=>{const out=[];for(const base of (map[num]||[])){const entry=entryByPath.get(base)||entryByPath.get(`${base}.md`);if(entry)out.push(...entry.tasks);}return sortVocab(out);};
      const rules=collect(RULES_MAP),vocab=collect(VOCAB_MAP);
      const doc=DOC_MAP[num]?(fileByPath.get(DOC_MAP[num])?.path||null):null;
      return {num,title:e.fm.title||e.file.basename.replace(/^Задание\s*\d+\s*/,'').replace(/\.md$/,''),path:e.file.path,last_check:last,daysAgo:daysSince(last,today),canvas:canvas?.path||null,doc,quizzes,rules,vocab,quizTotal:quizzes.length,quizOpen:quizzes.filter(t=>!t.done).length};
    }))).sort((a,b)=>(a.last_check===today)-(b.last_check===today)||b.daysAgo-a.daysAgo||a.num-b.num);
    const reviewDoneToday=reviewItems.filter(x=>x.last_check===today).length;
    const scores=entries.filter(e=>e.file.path.startsWith(WEEK)).map(e=>{
      const values={};for(const key of ['rus_score','math_score','inf_score']){const nums=scoreValues(e.fm[key]);if(nums.length)values[key]=nums.reduce((a,b)=>a+b,0)/nums.length;}
      return {path:e.file.path,week:e.file.basename,values};
    }).filter(e=>Object.keys(e.values).length).sort((a,b)=>a.week.localeCompare(b.week));
    const wheelEntry=entryByPath.get(WHEEL_PATH)||entries.find(e=>e.fm.type==='mo-practice'&&e.wheel?.length);
    const triggersEntry=entryByPath.get(TRIGGERS_PATH);
    const examsEntry=entryByPath.get(EXAMS_PATH);
    const anchorEntry=entryByPath.get(ANCHOR_PATH);
    const bodyEntry=entryByPath.get(BODY_PATH);
    const todayEntry=entryByPath.get(`${DAY}${today}.md`);
    const examsData=examsEntry?.exams||{math:{bugs:[],history:[]},rus:{bugs:[],history:[]},inf:{bugs:[],history:[]}};
    const allActiveBugs=EXAM_SUBJECTS.flatMap(s=>(examsData[s.id]?.bugs||[]).filter(b=>!b.done));
    const gymMap=new Map();
    daily.forEach(({file,fm})=>{
      const date=file.basename, weight=parseNum(fm.gym_weight);
      if(/^\d{4}-\d{2}-\d{2}$/.test(date)&&weight>0){
        gymMap.set(date,{date,weight,cns:String(fm.cns_status||'ok'),title:'',durationMs:0});
      }
    });
    focusGymSessions.forEach(s=>{
      const note=String(s.note||'');
      const wMatch=note.match(/(\d[\d\s\u00a0]*)\s*кг/i);
      const parsedW=wMatch?Number(wMatch[1].replace(/\s+/g,'')):0;
      const cleanTitle=note.replace(/^Lyfta\s*[·|]\s*/i,'').replace(/\s*[·|]\s*\d[\d\s\u00a0]*\s*кг\s*$/i,'').trim();
      const prev=gymMap.get(s.date);
      gymMap.set(s.date,{
        date:s.date,
        weight:parsedW||prev?.weight||0,
        cns:prev?.cns||'ok',
        title:cleanTitle||prev?.title||'Тренировка',
        durationMs:Number(s.durationMs)||prev?.durationMs||0
      });
    });
    const allGym=[...gymMap.values()].filter(x=>x.weight>0).sort((a,b)=>a.date.localeCompare(b.date));
    const recentGym=allGym.slice(-6);
    const normGymTitle=t=>String(t||'').toLowerCase().replace(/\s+/g,' ').trim();
    const lastGym=allGym.at(-1)||null;
    let prevSameGym=null;
    if(lastGym&&allGym.length>1){
      const targetTitle=normGymTitle(lastGym.title), prior=allGym.slice(0,-1);
      if(targetTitle&&targetTitle!=='тренировка'){
        for(let i=prior.length-1;i>=0;i--){
          if(normGymTitle(prior[i].title)===targetTitle){prevSameGym={...prior[i],matchType:'split',forDate:lastGym.date};break;}
        }
      }
      if(!prevSameGym){
        let best=null, bestDiff=Infinity;
        for(const item of prior){
          const dd=daysSince(item.date,lastGym.date);
          if(dd>=10&&dd<=19&&Math.abs(dd-14)<bestDiff){best=item;bestDiff=Math.abs(dd-14);}
        }
        prevSameGym=best?{...best,matchType:'2w',forDate:lastGym.date}:{...prior[prior.length-1],matchType:'prev',forDate:lastGym.date};
      }
    }
    const weekGymList=allGym.filter(x=>x.date>=start&&x.date<=end);
    const weekGym={count:weekGymList.length,tonnage:weekGymList.reduce((a,b)=>a+b.weight,0),durationMs:weekGymList.reduce((a,b)=>a+(b.durationMs||0),0)};
    const practiceNotes=entries.filter(e=>e.fm.type==='mo-practice').map(e=>({
      path:e.file.path,title:e.file.basename,exercise:e.fm.exercise||'',updated:isoDate(e.fm.updated)||''
    })).sort((a,b)=>(b.updated||'').localeCompare(a.updated||'')||a.title.localeCompare(b.title));
    return {today,todayFM,todayEnglishDone,todayTasks,weekTasks,focusTasks,activity,activeDays,weekEge,weekWork,weekEnglish,library,recent,reviewItems,reviewDoneToday,scores,inboxCount:files.filter(f=>f.path.startsWith('00_Inbox/')).length,wheelPath:wheelEntry?.file?.path||WHEEL_PATH,wheelSectors:wheelEntry?.wheel||[],triggerItems:triggersEntry?.triggers||[],practiceNotes,examsData,allActiveBugs,anchor:anchorEntry?.anchor||null,bodyRows:bodyEntry?.bodyRows||[],eveningCheckout:todayEntry?.eveningCheckout||{result:'',blocker:'',nextStep:''},focusRunning,activeSubjectName,recentGym,prevSameGym,weekGym};
  }
  async activate(tab='overview',folder) {
    let leaf=this.app.workspace.getLeavesOfType(HOME)[0];
    if(!leaf){const current=this.app.workspace.getMostRecentLeaf();leaf=current?.view?.file?.path==='Dashboard.md'?current:this.app.workspace.getLeaf('tab');await leaf.setViewState({type:HOME,active:true});}
    this.app.workspace.revealLeaf(leaf);if(leaf.view.ui){leaf.view.ui.tab=tab;if(folder!==undefined){leaf.view.ui.libraryFolder=folder;leaf.view.ui.libraryMode=folder==='00_Inbox/'?'inbox':'catalog';}await leaf.view.ui.refresh();}
    return leaf;
  }
  async showSidebars(){
    for(const [type,side]of [[NAV,'left'],[PULSE,'right']]){let leaf=this.app.workspace.getLeavesOfType(type)[0];if(!leaf){leaf=side==='left'?this.app.workspace.getLeftLeaf(false):this.app.workspace.getRightLeaf(false);if(!leaf)continue;await leaf.setViewState({type,active:true});}this.app.workspace.revealLeaf(leaf);}
  }
  async open(path,newTab=false,line) {
    const file=this.app.vault.getAbstractFileByPath(path);if(!(file instanceof TFile))throw new Error(`Файл не найден: ${path}`);
    const existing=!newTab&&this.app.workspace.getLeavesOfType('markdown').find(l=>l.view?.file?.path===path);
    const current=this.app.workspace.getMostRecentLeaf();
    const leaf=existing||this.app.workspace.getLeaf(newTab||current?.view?.getViewType()===HOME?'tab':false);
    await leaf.openFile(file,{active:true,eState:line===undefined?undefined:{line}});this.app.workspace.revealLeaf(leaf);
  }
  async ensureFolder(path){let current='';for(const part of path.split('/').filter(Boolean)){current=current?`${current}/${part}`:part;if(!this.app.vault.getAbstractFileByPath(current)){try{await this.app.vault.createFolder(current);}catch(err){if(!this.app.vault.getAbstractFileByPath(current))throw err;}}}}
  async ensure(path,content){
    const existing=this.app.vault.getAbstractFileByPath(path);if(existing instanceof TFile)return existing;
    if(this.creating.has(path))return this.creating.get(path);
    const pending=(async()=>{await this.ensureFolder(path.split('/').slice(0,-1).join('/'));try{return await this.app.vault.create(path,content);}catch(err){const found=this.app.vault.getAbstractFileByPath(path);if(found instanceof TFile)return found;throw err;}})();
    this.creating.set(path,pending);try{return await pending;}finally{this.creating.delete(path);}
  }
  async ensureDay(key=dateKey()){return this.ensure(`${DAY}${key}.md`,dayContent(key));}
  async openDay(key=dateKey()){const f=await this.ensureDay(key);return this.open(f.path);}
  async openWeek(targetKey=weekKey()){const f=await this.ensure(`${WEEK}${targetKey}.md`,weekContent(targetKey));return this.open(f.path);}
  async addTask(value) {
    const text=value.replace(/[\r\n]+/g,' ').trim();if(!text)return;
    const key=dateKey(),week=this.app.vault.getAbstractFileByPath(`${WEEK}${weekKey(key)}.md`);let added=false;
    if(week instanceof TFile)await this.app.vault.process(week,content=>{
      const rows=content.split('\n'),i=rows.findIndex(row=>/^#{1,6}\s/.test(row)&&row.includes(key));if(i<0)return content;
      const heading=rows[i];added=true;return appendSection(content,heading,`- [ ] ${text}`);
    });
    if(!added){const f=await this.ensureDay(key);await this.app.vault.process(f,content=>appendSection(content,'### 🎯 Оперативные задачи',`- [ ] ${text}`));}
    await this.refresh();new Notice('Задача добавлена на сегодня');
  }
  async toggleTask(task,done) {
    const file=this.app.vault.getAbstractFileByPath(task.path);if(!(file instanceof TFile))throw new Error('Источник задачи не найден');
    await this.app.vault.process(file,content=>{
      const rows=content.split('\n');let i=task.row;
      if(rows[i]!==task.raw){const candidates=parseTasks(content,task.path).filter(t=>t.text===task.text&&t.section===task.section&&t.date===task.date);if(candidates.length!==1)throw new Error('План изменился. Обнови экран и повтори.');i=candidates[0].row;}
      rows[i]=rows[i].replace(/^(\s*(?:[-*+]|\d+[.)])\s+\[)[ xX/\-](\])/,(m,a,b)=>`${a}${done?'x':' '}${b}`);return rows.join('\n');
    });await this.refresh();
  }
  async capture(text) {
    const now=new Date(),title=plain(text.split('\n')[0]).replace(/[\\/:*?"<>|#\[\]]/g,' ').replace(/\s+/g,' ').trim().slice(0,64)||'Мысль';
    await this.ensureFolder('00_Inbox');const stem=`00_Inbox/${dateKey(now)} ${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())} — ${title}`;
    let path=`${stem}.md`,n=1;while(this.app.vault.getAbstractFileByPath(path))path=`${stem} (${n++}).md`;
    await this.app.vault.create(path,`---\ntype: inbox\ncreated: ${dateKey(now)}\ncssclasses: [space-note]\n---\n\n${text.trim()}\n`);await this.refresh();new Notice('Мысль сохранена во входящие');
  }
  async track(key,hours){if(!['ege_time','work_time'].includes(key))return;const f=await this.ensureDay();await this.app.vault.process(f,content=>setNumber(content,key,n=>n+hours));await this.refresh();new Notice('Записано 30 минут');}
  async english(){
    const today=dateKey(),wk=weekKey(today),weekPath=`${WEEK}${wk}.md`;
    const weekFile=await this.ensure(weekPath,weekContent(wk));
    let toggledDone=false;
    await this.app.vault.process(weekFile,content=>{
      const found=parseTasks(content,weekPath).find(t=>t.date===today&&isEnglishTask(t));
      if(found){
        const rows=content.split('\n');
        toggledDone=!found.done;
        rows[found.row]=rows[found.row].replace(/^(\s*(?:[-*+]|\d+[.)])\s+\[)[ xX/\-](\])/,(_,a,b)=>`${a}${toggledDone?'x':' '}${b}`);
        return rows.join('\n');
      }
      toggledDone=true;
      const rows=content.split('\n'),idx=rows.findIndex(r=>/^#{1,6}\s/.test(r)&&r.includes(today));
      if(idx>=0)return appendSection(content,rows[idx],'- [x] Английский');
      const dow=DAYS[(fromKey(today).getDay()+6)%7];
      return `${content.trimEnd()}\n\n#### ${dow} — ${today}\n- [x] Английский\n`;
    });
    await this.refresh();
    new Notice(toggledDone?'English отмечен в плане недели':'Отметка English снята');
  }
  async saveTriggers(items){
    const base=`---\ncssclasses: [space-note]\ntype: mo-practice\nexercise: "Л3. У2. Триггеры прокрастинации"\nupdated: ${dateKey()}\n---\n# Триггеры прокрастинации\n\n[[Dashboard|← SPACE]] · [[System/Practice/Колесо баланса|Колесо баланса]]\n\n## Разбор задач и контры\n\n| Задача | Триггеры | Контра (рабочий формат) |\n| :--- | :--- | :--- |\n`;
    const f=await this.ensure(TRIGGERS_PATH,base);
    await this.app.vault.process(f,content=>serializeTriggers(content,items,dateKey()));
    await this.refresh();
  }
  async saveWheel(sectors){
    const path=WHEEL_PATH;
    const base=`---\ncssclasses: [space-note]\ntype: mo-practice\nexercise: "Л1. У2. Колесо баланса"\nupdated: ${dateKey()}\n---\n# Колесо баланса\n\n[[Dashboard|← SPACE]] · [[Фокус|Фокус]] · [[03_Knowledge/Мышление и Продуктивность/README|Кодекс МО]]\n\n## Срез · ${dateKey()}\n\n## Разбор по сферам\n\n## История замеров\n`;
    const f=await this.ensure(path,base);
    await this.app.vault.process(f,content=>serializeWheel(content,sectors,dateKey()));
    await this.refresh();
  }
  async saveBodyMeasurement(entry){
    const today=dateKey();
    const base=serializeBodyMeasurements([],today);
    const f=await this.ensure(BODY_PATH,base);
    await this.app.vault.process(f,content=>{
      const rows=parseBodyMeasurements(content).filter(r=>r.date!==entry.date);
      rows.push(entry);
      return serializeBodyMeasurements(rows,today);
    });
    await this.refresh();
    new Notice(`Замер тела сохранён (${entry.date})`);
  }
  async saveEveningCheckout({result,blocker,nextStep}){
    const f=await this.ensureDay();
    await this.app.vault.process(f,content=>{
      const setField=(txt,key,val)=>{
        const re=new RegExp(`(-\\s*\\*\\*${key}:\\*\\*)[^\\n]*`);
        return re.test(txt)?txt.replace(re,`$1 ${val.trim()}`):`${txt.trimEnd()}\n- **${key}:** ${val.trim()}`;
      };
      let out=setField(content,'Главный результат',result||'');
      out=setField(out,'Что мешало',blocker||'');
      out=setField(out,'Первый шаг завтра',nextStep||'');
      return out;
    });
    await this.refresh();
    new Notice('Вечерний чекаут сохранён в дневник');
  }
  async mutateExams(fn){
    const empty=serializeExams({math:{bugs:[],history:[]},rus:{bugs:[],history:[]},inf:{bugs:[],history:[]}},dateKey());
    const f=await this.ensure(EXAMS_PATH,empty);
    await this.app.vault.process(f,content=>{
      const data=parseExams(content);
      fn(data);
      return serializeExams(data,dateKey());
    });
    await this.refresh();
  }
  async addExamRecord(subjectId,exam,bugs){
    await this.mutateExams(data=>{
      const s=data[subjectId]||(data[subjectId]={bugs:[],history:[]});
      s.history.unshift(exam);
      for(let i=bugs.length-1;i>=0;i--)s.bugs.unshift({...bugs[i],done:false});
    });
    new Notice(`Пробник сохранён · ${exam.score} б.`);
  }
  async addExamBug(subjectId,bug){
    await this.mutateExams(data=>{
      const s=data[subjectId]||(data[subjectId]={bugs:[],history:[]});
      s.bugs.unshift({...bug,done:false});
    });
    new Notice('Баг добавлен в очередь ремонта');
  }
  async toggleExamBug(bug,done){
    await this.mutateExams(data=>{
      const list=data[bug.subject]?.bugs||[];
      const target=list.find(b=>b.row===bug.row&&b.raw===bug.raw)||list.find(b=>b.num===bug.num&&b.note===bug.note&&b.tag===bug.tag);
      if(target)target.done=done;
    });
    new Notice(done?'Отмечено как отработанное':'Возвращено в очередь ремонта');
  }
  async deleteExamBug(bug){
    await this.mutateExams(data=>{
      const s=data[bug.subject];if(!s)return;
      const idx=s.bugs.findIndex(b=>b.row===bug.row&&b.raw===bug.raw);
      const fallback=idx>=0?idx:s.bugs.findIndex(b=>b.num===bug.num&&b.note===bug.note&&b.tag===bug.tag);
      if(fallback>=0)s.bugs.splice(fallback,1);
    });
    new Notice('Запись удалена');
  }
  async deleteExamRecord(exam){
    await this.mutateExams(data=>{
      const s=data[exam.subject];if(!s)return;
      const idx=s.history.findIndex(e=>e.row===exam.row&&e.raw===exam.raw);
      const fallback=idx>=0?idx:s.history.findIndex(e=>e.date===exam.date&&e.title===exam.title&&e.score===exam.score);
      if(fallback>=0)s.history.splice(fallback,1);
    });
    new Notice('Пробник удалён');
  }
  async markReview(item){const f=this.app.vault.getAbstractFileByPath(item.path);if(!(f instanceof TFile))throw new Error('Файл повторения не найден');await this.app.fileManager.processFrontMatter(f,fm=>{fm.last_check=dateKey();});await this.refresh();new Notice(`№${item.num} отмечено как повторённое`);}
  async openQuiz(item,quiz){const url=quiz.text.match(/https?:\/\/[^\s)]+/)?.[0];if(url)window.open(url,'_blank');if(quiz.done)return;const f=this.app.vault.getAbstractFileByPath(item.path);if(!(f instanceof TFile))return;await this.app.vault.process(f,content=>{const rows=content.split('\n');let i=quiz.row;if(rows[i]!==quiz.raw){const found=parseTasks(content,item.path).find(t=>t.text===quiz.text);if(!found)throw new Error('Квиз изменился. Обнови экран.');i=found.row;}rows[i]=rows[i].replace(/^(\s*(?:[-*+]|\d+[.)])\s+\[)[ xX\/\-](\])/, '$1x$2');return rows.join('\n');});await this.refresh();}
  async processVocab(item,task,success,deckType='vocab'){const f=this.app.vault.getAbstractFileByPath(task.path);if(!(f instanceof TFile))throw new Error('Словарь не найден');const today=dateKey();await this.app.vault.process(f,content=>{const rows=content.split('\n');let i=task.row;if(rows[i]!==task.raw){const found=parseTasks(content,task.path).find(t=>t.text===task.text);if(!found)throw new Error('Карточка изменилась. Обнови экран.');i=found.row;}const old=task.text,fails=Number(old.match(/\[fails:: (\d+)\]/)?.[1]||0),base=old.replace(/\[fails:: \d+\]/,'').replace(/ 🗓️\d{4}-\d{2}-\d{2}/,'').trim(),next=`${base} [fails:: ${success?fails:fails+1}] 🗓️${today}`;rows[i]=rows[i].replace(/^(\s*(?:[-*+]|\d+[.)])\s+\[)[ xX\/\-](\]\s+).*/,(_,a,b)=>`${a}${success?'x':' '}${b}${next}`);return rows.join('\n');});for(const ui of this.interfaces){const key=`${item.num}:${deckType}:${today}`,s=ui.vocabState?.get(key);if(s)s.index++;}await this.refresh();new Notice(success?'Карточка засчитана':'Отметил ошибку — вернём её позже');}
  randomNote(){const files=this.app.vault.getMarkdownFiles().filter(f=>f.path.startsWith('03_Knowledge/'));if(files.length)return this.open(files[Math.floor(Math.random()*files.length)].path);new Notice('В базе знаний пока нет заметок');}
  paintClock(){
    if(document.hidden)return;
    const text=new Date().toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});
    const rem=dayRemText();
    for(const ui of this.interfaces){
      ui.root.querySelectorAll('.ns-clock').forEach(el=>{if(el.textContent!==text)el.textContent=text;});
      ui.root.querySelectorAll('.ns-day-rem').forEach(el=>{if(el.textContent!==rem)el.textContent=rem;});
    }
  }
}
module.exports=NothingSpace;
module.exports._test={dateKey,shift,monday,weekKey,weekStart,parseTasks,isEnglishTask,setNumber,appendSection,dayContent,weekContent,frontmatter,scoreValues,isoDate,daysSince,vocabParts,sortVocab,sampleVocab,parseWheel,serializeWheel,parseTriggers,serializeTriggers,parseExamNums,parseExams,serializeExams,computeExamMatrix,EXAM_SUBJECTS,SpaceUI,CaptureModal,ExamModal};
