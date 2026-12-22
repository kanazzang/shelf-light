// 제품별 페이지. 첫 HTML에 결과가 모두 들어 있어 자바스크립트 없이도 읽힌다.
import { judge, groupQuestions } from './match.js';

const AI = {
  'anthropic/claude-haiku-5.5': 'Claude Haiku 5.5', 'google/gemini-3.5-flash-lite': 'Gemini 3.5 Flash-Lite', 'openai/gpt-6-luna': 'GPT-6 Luna',
  'serpapi/google-ai-overview': '구글 AI 개요', 'serpapi/naver-ai-mode': '네이버 AI탭', 'serpapi/naver-ai-overview': '네이버 AI 브리핑',
};
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const link = (slug) => `https://www.genrank.com/ko-kr/q/${encodeURIComponent(slug)}`;
export const productPath = (name) => `/p/${encodeURIComponent(name)}`;
// 받침에 맞는 조사
const josa = (word, a, b) => ((word.charCodeAt(word.length - 1) - 0xac00) % 28 > 0 ? a : b);

export function buildCatalog(list, index) {
  return Object.entries(list).flatMap(([kind, names]) => names.map((name) => ({ name, kind, ...judge({ name, kind, sure: true }, index) })));
}

function layout({ site, path, title, description, image, body }) {
  return `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(site + path)}">
<meta property="og:type" content="website"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(site + path)}"><meta property="og:image" content="${esc(site + image)}"><meta name="twitter:card" content="summary_large_image">
<link rel="stylesheet" href="/style.css"></head>
<body><header><a class="mark" href="/">불 켜진 칸</a></header><main>${body}</main></body></html>`;
}

const source = (index) => `<p class="fine">출처: <a href="https://www.genrank.com/ko-kr/c/products-food">GenRank.com</a>, ${esc(index.weekStart)} 주 측정. 답변 글과 이름을 글자로 대조한 결과이며 맛이나 품질 순위가 아닙니다.</p>`;

export const cardPath = (name) => `/cards/${encodeURIComponent(name)}.png`;

export function productPage(p, catalog, index, site) {
  const called = p.status === 'called', asked = groupQuestions(p.kind, index);
  const total = asked.reduce((n, q) => n + q.answers, 0);
  const lead = called
    ? `이번 주 AI 답변 ${p.count}편에 ${p.name}${josa(p.name, '이', '가')} 나왔습니다.`
    : `이번 주 어느 AI도 ${p.name}${josa(p.name, '을', '를')} 추천하지 않았습니다.`;
  const hitRows = p.questions.map((q) => `<li><a href="${link(q.slug)}">${esc(q.text)}</a><span>${q.models.map((m) => esc(AI[m] ?? m)).join(', ')}</span></li>`).join('');
  const askedRows = asked.map((q) => `<li><a href="${link(q.slug)}">${esc(q.text)}</a><span>${q.top ? `${esc(q.top.name)} (${q.answers}곳 중 ${q.top.count}곳)` : '여러 곳이 함께 부른 이름 없음'}</span></li>`).join('');
  const others = catalog.filter((x) => x.kind === p.kind && x.status === 'uncalled' && x.name !== p.name);
  const at = Math.max(0, catalog.indexOf(p)) % Math.max(1, others.length);
  const near = [...others.slice(at), ...others.slice(0, at)].slice(0, 6);
  return layout({
    site, path: productPath(p.name), image: cardPath(p.name),
    title: called ? `${p.name}, 이번 주 AI 답변 ${p.count}편이 불렀습니다` : `${p.name}, 이번 주 AI가 한 번도 안 불렀습니다`,
    description: `${lead} ${p.kind === '과자' ? '과자·초콜릿' : p.kind} 질문 ${asked.length}개에 답한 글 ${total}편을 확인했습니다. ${index.weekStart} 주, 출처 GenRank.com`,
    body: `<article class="sheet ${called ? 'off' : 'on'}"><p>${esc(p.kind)}</p><h1>${esc(p.name)}</h1><p>${esc(lead)}</p></article>
${called ? `<h2>${esc(p.name)}${josa(p.name, '을', '를')} 부른 질문</h2><ul class="stack">${hitRows}</ul>` : `<p class="say">${p.kind === '과자' ? '과자·초콜릿' : esc(p.kind)} 질문 ${asked.length}개, 답변 ${total}편을 찾아봤습니다.${p.links ? ` 쇼핑 링크 제목에만 ${p.links}번 나옵니다.` : ''}</p>
<h2>같은 질문에 AI가 부른 이름</h2><p class="fine">질문마다 가장 여러 곳이 부른 이름입니다.</p><ul>${askedRows}</ul>`}
${near.length ? `<h2>같은 진열대에서 불 켜진 것</h2><p class="names">${near.map((x) => `<a href="${productPath(x.name)}">${esc(x.name)}</a>`).join(' ')}</p>` : ''}
<a class="shoot" href="/">내 앞 진열대 찍기</a>${source(index)}`,
  });
}

export function listPage(catalog, index, site) {
  const part = (kind) => {
    const all = catalog.filter((p) => p.kind === kind), on = all.filter((p) => p.status === 'uncalled');
    const off = all.filter((p) => p.status === 'called').sort((a, b) => b.count - a.count);
    return `<h2>${esc(kind)} ${all.length}종 중 ${on.length}종에 불이 켜졌습니다</h2><p class="names">${on.map((p) => `<a href="${productPath(p.name)}">${esc(p.name)}</a>`).join(' ')}</p>
<ul>${off.map((p) => `<li><a href="${productPath(p.name)}">${esc(p.name)}</a><span>답변 ${p.count}편</span></li>`).join('')}</ul>`;
  };
  const on = catalog.filter((p) => p.status === 'uncalled').length;
  return layout({
    site, path: '/p', image: '/cards/index.png', title: `이번 주 AI가 안 부른 과자와 라면 ${on}종`,
    description: `우리가 고른 과자와 라면 ${catalog.length}종 중 ${on}종은 ${index.weekStart} 주 AI 답변에서 추천되지 않았습니다. 출처 GenRank.com`,
    body: `<h1 class="page">이번 주 AI가<br>안 부른 과자와 라면</h1><p class="say">마트에서 흔히 보는 ${catalog.length}종을 직접 골라 확인했습니다.</p>${[...new Set(catalog.map((p) => p.kind))].map(part).join('')}<a class="shoot" href="/">내 앞 진열대 찍기</a>${source(index)}`,
  });
}

export function homeSection(catalog, index) {
  const on = catalog.filter((p) => p.status === 'uncalled');
  return `<section id="week"><h2>이번 주 불 켜진 것</h2><p class="names">${on.slice(0, 12).map((p) => `<a href="${productPath(p.name)}">${esc(p.name)}</a>`).join(' ')}</p><p><a href="/p">${catalog.length}종 모두 보기</a></p>${source(index)}</section>`;
}
export function sitemap(catalog, index, site) {
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${['/', '/p', ...catalog.map((p) => productPath(p.name))].map((u) => `<url><loc>${esc(site + u)}</loc><lastmod>${esc(index.weekStart)}</lastmod></url>`).join('')}</urlset>`;
}
