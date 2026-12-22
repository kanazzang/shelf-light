const $ = (id) => document.getElementById(id);
const SAY = { uncalled: '안 불림', unread: '글자를 못 읽음', outside: '물어본 적 없는 종류' };
const MAX_EDGE = 1900;
let image, data, current = -1, lights = [], raf = 0;

$('photo').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  await run(async () => {
    const shot = await shrink(file);
    const res = await fetch('/api/shelf', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(shot.body), signal: AbortSignal.timeout(120_000) });
    return { image: shot.canvas, data: await read(res) };
  });
});
$('demo').addEventListener('click', () => run(async () => {
  const img = new Image();
  img.src = '/demo-shelf.svg';
  await img.decode();
  return { image: img, data: await read(await fetch('/api/demo')) };
}));
$('again').addEventListener('click', () => { $('result').hidden = true; $('start').hidden = false; scrollTo(0, 0); });
$('next').addEventListener('click', () => pick());
$('took').addEventListener('click', () => {
  const p = data.products[current];
  const log = [{ name: full(p), day: new Date().toLocaleDateString('ko-KR') }, ...readLog()].slice(0, 100);
  try { localStorage.setItem('took', JSON.stringify(log)); } catch { /* 저장 공간을 못 쓰면 이번 화면에만 보인다 */ }
  $('took').textContent = '적어 뒀습니다'; $('took').disabled = true;
  showLog(log);
});
$('shelf').addEventListener('click', (e) => {
  const c = $('shelf'), k = data.width / c.clientWidth;
  const x = e.offsetX * k, y = e.offsetY * k;
  const i = data.products.findIndex((p) => x >= p.x1 && x <= p.x2 && y >= p.y1 && y <= p.y2);
  if (i >= 0) show(i);
});

async function run(work) {
  $('start').hidden = true; $('result').hidden = true;
  $('status').hidden = false; $('status').textContent = '포장 글자를 읽고 있습니다.';
  const slow = setTimeout(() => { $('status').textContent = '제품이 많아 조금 더 걸립니다. 그대로 두세요.'; }, 8000);
  try {
    ({ image, data } = await work());
    if (!data.products.length) throw new Error('제품을 찾지 못했습니다. 진열대에 조금 더 가까이에서 찍어 주세요.');
    $('status').hidden = true;
    render();
  } catch (e) {
    $('status').textContent = e.name === 'TimeoutError' ? '시간이 너무 오래 걸려 멈췄습니다. 다시 찍어 주세요.' : e instanceof TypeError ? '연결이 끊겼습니다. 다시 찍어 주세요.' : e.message;
    $('start').hidden = false;
  } finally { clearTimeout(slow); }
}
async function read(res) {
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.message ?? '잠시 뒤 다시 찍어 주세요.');
  return body;
}
async function shrink(file) {
  let bmp;
  try { bmp = await createImageBitmap(file); } catch { throw new Error('이 사진 형식은 열 수 없습니다. JPG로 다시 올려 주세요.'); }
  const k = Math.min(1, MAX_EDGE / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * k); canvas.height = Math.round(bmp.height * k);
  canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
  const base64 = canvas.toDataURL('image/jpeg', 0.86).split(',')[1];
  return { canvas, body: { base64, width: canvas.width, height: canvas.height } };
}
const full = (p) => [p.name, p.variant].filter(Boolean).join(' ');

function render() {
  $('result').hidden = false; $('partial').hidden = !data.partial;
  $('shelf').width = data.width; $('shelf').height = data.height;
  const by = (s) => data.products.filter((p) => p.status === s);
  const judged = by('called').length + by('uncalled').length;
  $('count').textContent = `이 진열대에서 읽은 ${judged}종 가운데 AI가 부른 것은 ${by('called').length}종, 부르지 않은 것은 ${by('uncalled').length}종입니다.`;
  $('all').replaceChildren(...data.products.map((p) => row(full(p), p.status === 'called' ? `답변 ${p.count}편에 나옴` : SAY[p.status], p.status === 'uncalled', p.questions[0])));
  const link = Object.assign(document.createElement('a'), { href: 'https://www.genrank.com/ko-kr/c/products-food', textContent: 'GenRank.com', style: 'color:inherit' });
  $('source').replaceChildren('출처: ', link, data.partial ? `, ${data.weekStart} 주 상위 이름 일부` : `, ${data.weekStart} 주 측정. AI 6곳이 과자·초콜릿·라면·음료 질문 ${data.questionCount}개에 답한 글 ${data.answerCount}편과 대조했습니다. 맛이나 품질 순위가 아닙니다.`);
  current = -1; lightUp(); pick(); showLog(readLog());
}
function row(a, b, lit, question) {
  const li = document.createElement('li'); li.classList.toggle('lit', Boolean(lit));
  li.append(...[a, b].map((t) => Object.assign(document.createElement('span'), { textContent: t })));
  if (question && !data.partial) {
    const a2 = Object.assign(document.createElement('a'), { href: `https://www.genrank.com/ko-kr/q/${encodeURIComponent(question.slug)}`, textContent: li.lastChild.textContent, title: question.text });
    li.lastChild.replaceChildren(a2);
  }
  return li;
}
function pick() {
  const lit = data.products.map((p, i) => i).filter((i) => data.products[i].status === 'uncalled');
  if (!lit.length) { $('tag-top').textContent = '이 진열대에는'; $('tag-name').textContent = '불 켜진 칸이 없습니다'; $('tag-why').textContent = '옆 진열대를 찍어 보세요.'; $('took').disabled = $('next').disabled = true; return; }
  const rest = lit.length > 1 ? lit.filter((i) => i !== current) : lit;
  $('next').disabled = lit.length < 2;
  show(rest[Math.floor(Math.random() * rest.length)]);
}
function show(i) {
  current = i;
  const p = data.products[i];
  $('tag-top').textContent = p.status === 'uncalled' ? '오늘은 이 칸' : p.kind;
  $('tag-name').textContent = full(p);
  $('tag-why').textContent = {
    uncalled: data.partial ? '시험 자료의 이름 목록에 없습니다.' : `AI 답변 ${data.answerCount}편 어디에서도 추천하지 않았습니다.${p.links ? ` 쇼핑 링크 제목에만 ${p.links}번 나옵니다.` : ''}`,
    called: `AI가 이미 불렀습니다. ${data.partial ? '시험 자료의 이름 목록에 있습니다.' : `답변 ${p.count}편에 나옵니다.`}`,
    unread: '포장 글자를 확신할 수 없어 불을 켜지 않았습니다.',
    outside: 'AI에게 물어본 질문이 없는 종류라 판정하지 않았습니다.',
  }[p.status];
  $('took').disabled = false; $('took').textContent = '이걸로 집었어요';
  draw();
}
function lightUp() {
  cancelAnimationFrame(raf);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const order = data.products.map((p, i) => i).filter((i) => data.products[i].status === 'uncalled');
  const t0 = performance.now() + 500;
  const step = (now) => {
    lights = data.products.map((p, i) => { const n = order.indexOf(i); return n < 0 ? 0 : still ? 1 : Math.min(Math.max((now - t0 - n * 260) / 220, 0), 1); });
    draw();
    if (order.some((i) => lights[i] < 1)) raf = requestAnimationFrame(step);
  };
  step(performance.now());
}
function draw() {
  const g = $('shelf').getContext('2d'), w = data.width, h = data.height;
  g.globalAlpha = 1; g.drawImage(image, 0, 0, w, h);
  g.fillStyle = 'rgba(12,14,17,.8)'; g.fillRect(0, 0, w, h);
  data.products.forEach((p, i) => {
    const bw = p.x2 - p.x1, bh = p.y2 - p.y1;
    if (lights[i]) {
      g.save(); g.globalAlpha = lights[i]; g.beginPath(); g.rect(p.x1, p.y1, bw, bh); g.clip();
      g.drawImage(image, 0, 0, w, h); g.restore();
    }
    if (i === current) { g.strokeStyle = '#ffd91a'; g.lineWidth = Math.max(4, w / 150); g.strokeRect(p.x1, p.y1, bw, bh); }
  });
}
function readLog() { try { return JSON.parse(localStorage.getItem('took')) ?? []; } catch { return []; } }
function showLog(log) { $('log').hidden = !log.length; $('log-list').replaceChildren(...log.map((x) => row(x.name, x.day))); }
