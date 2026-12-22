import { existsSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { buildIndex, judge } from './match.js';
import { buildCatalog, homeSection, listPage, productPage, sitemap } from './pages.js';
import { cleanProducts, readShelf, ShelfReadError } from './shelf.js';

const at = (p) => new URL(p, import.meta.url);
const json = (p) => JSON.parse(readFileSync(at(p), 'utf8'));
const source = existsSync(at('../data/answers.json')) ? '../data/answers.json' : '../data/sample.json';
const index = buildIndex(json(source));
const demo = json('../data/demo-shelf.json');
const SITE = (process.env.SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL && `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`) || `http://localhost:${process.env.PORT ?? 4173}`).replace(/\/$/, '');
// 시험 자료로는 제품별 판정을 만들지 않는다
const catalog = index.partial ? [] : buildCatalog(json('../data/products.json'), index);
const HTML = 'text/html; charset=utf-8';

const DAILY = Number(process.env.DAILY_PHOTO_LIMIT ?? 200);
const PER_IP_10MIN = 6;
let day = '', used = 0;
const recent = new Map();

const files = {
  '/app.js': ['../public/app.js', 'text/javascript; charset=utf-8'],
  '/style.css': ['../public/style.css', 'text/css; charset=utf-8'],
};

function result(products, width, height) {
  return {
    width, height,
    weekStart: index.weekStart, partial: index.partial,
    questionCount: index.questionCount, answerCount: index.answers.length,
    products: products.map(({ color, ...p }) => ({ ...p, ...judge(p, index) })),
  };
}

function demoSvg() {
  const packs = demo.products.map((p) => {
    const w = p.x2 - p.x1, h = p.y2 - p.y1, label = p.sure ? p.name : '';
    return `<rect x="${p.x1}" y="${p.y1}" width="${w}" height="${h}" rx="10" fill="${p.color}"/><rect x="${p.x1 + 14}" y="${p.y1 + h * 0.3}" width="${w - 28}" height="${h * 0.3}" fill="#fff8e6"/><text x="${p.x1 + w / 2}" y="${p.y1 + h * 0.49}" font-size="38" font-weight="800" text-anchor="middle" fill="#1b1b1b" font-family="Malgun Gothic, Apple SD Gothic Neo, sans-serif">${label}</text>`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900" viewBox="0 0 1200 900"><rect width="1200" height="900" fill="#cfd2cc"/><rect y="400" width="1200" height="70" fill="#f2f2ec"/><rect y="810" width="1200" height="70" fill="#f2f2ec"/>${packs}</svg>`;
}

function safeDecode(s) { try { return decodeURIComponent(s).normalize('NFC'); } catch { return null; } }

async function readJson(req, limit) {
  const chunks = []; let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > limit) throw Object.assign(new Error('too large'), { status: 413 });
    chunks.push(c);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw Object.assign(new Error('bad json'), { status: 400 }); }
}

// x-forwarded-for는 Vercel이 채워 줄 때만 믿는다
const clientIp = (req) => (process.env.VERCEL && req.headers['x-forwarded-for']?.split(',')[0].trim()) || req.socket?.remoteAddress || 'unknown';

// 서버가 여러 대로 늘면 대수만큼 느슨해진다. 마지막 안전장치는 Claude Console의 월 사용 한도다.
function overLimit(ip) {
  const now = Date.now(), today = new Date().toISOString().slice(0, 10);
  if (today !== day) { day = today; used = 0; recent.clear(); }
  const times = (recent.get(ip) ?? []).filter((t) => now - t < 600_000);
  if (used >= DAILY || times.length >= PER_IP_10MIN) return true;
  used += 1; recent.set(ip, [...times, now]);
  return false;
}

const send = (res, status, body, type = 'application/json; charset=utf-8') => {
  const cache = status === 200 && !type.startsWith('application/json') ? 'public, max-age=0, s-maxage=3600' : 'no-store';
  res.writeHead(status, { 'content-type': type, 'x-content-type-options': 'nosniff', 'cache-control': cache });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
};

export const dataSource = source;

export async function handler(req, res) {
  const url = new URL(req.url, 'http://x');
  // Vercel에서는 vercel.json이 원래 주소를 __path로 넘긴다
  const pathname = url.searchParams.get('__path') ?? url.pathname;
  try {
    if (req.method === 'GET' && pathname === '/') {
      const page = (await readFile(at('../web/index.html'), 'utf8')).replaceAll('{{SITE}}', SITE);
      return send(res, 200, page.replace('<!--week-->', () => (catalog.length ? homeSection(catalog, index) : '')), HTML);
    }
    if (req.method === 'GET' && catalog.length) {
      if (pathname === '/p') return send(res, 200, listPage(catalog, index, SITE), HTML);
      if (pathname === '/sitemap.xml') return send(res, 200, sitemap(catalog, index, SITE), 'application/xml; charset=utf-8');
      const name = /^\/(?:p|cards)\/([^/]+?)(?:\.png)?$/.exec(pathname)?.[1];
      const wanted = name && safeDecode(name);
      const product = catalog.find((p) => p.name === wanted);
      if (pathname.startsWith('/p/') && product) return send(res, 200, productPage(product, catalog, index, SITE), HTML);
      if (pathname.startsWith('/cards/') && (product || wanted === 'index')) {
        // 파일 이름 자체가 %EB.. 꼴이라, URL이 한 번 풀어도 남도록 두 번 감싼다
        const png = await readFile(at(`../web/cards/${encodeURIComponent(encodeURIComponent(wanted))}.png`)).catch(() => null);
        if (png) return send(res, 200, png, 'image/png');
      }
    }
    if (req.method === 'GET' && pathname === '/week.json') return send(res, 200, { weekStart: index.partial ? null : index.weekStart });
    if (req.method === 'GET' && pathname === '/robots.txt') return send(res, 200, `User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ${SITE}/sitemap.xml\n`, 'text/plain; charset=utf-8');
    if (req.method === 'GET' && files[pathname]) return send(res, 200, await readFile(at(files[pathname][0])), files[pathname][1]);
    if (req.method === 'GET' && pathname === '/demo-shelf.svg') return send(res, 200, demoSvg(), 'image/svg+xml');
    if (req.method === 'GET' && pathname === '/api/demo') return send(res, 200, result(cleanProducts(demo.products, demo.width, demo.height), demo.width, demo.height));
    if (req.method === 'POST' && pathname === '/api/shelf') {
      const { base64, width, height } = await readJson(req, 4_400_000);
      const okSize = [width, height].every((n) => Number.isInteger(n) && n >= 200 && n <= 1900);
      if (!okSize || typeof base64 !== 'string' || !base64.startsWith('/9j/')) return send(res, 400, { message: '사진을 읽지 못했습니다. 다시 찍어 주세요.' });
      if (overLimit(clientIp(req))) return send(res, 429, { message: '지금은 사진을 더 읽을 수 없습니다. 잠시 뒤 다시 찍어 주세요.' });
      return send(res, 200, result(await readShelf({ base64, width, height }), width, height));
    }
    return send(res, 404, { message: '없는 주소입니다.' });
  } catch (e) {
    if (e.status === 413) return send(res, 413, { message: '사진이 너무 큽니다.' });
    if (e.status === 400 && e.message === 'bad json') return send(res, 400, { message: '요청을 읽지 못했습니다.' });
    console.error(e.name, e.message);
    return e instanceof ShelfReadError
      ? send(res, 502, { message: '사진 속 이름을 읽지 못했습니다. 조금 더 가까이에서 다시 찍어 주세요.' })
      : send(res, 503, { message: '사진 읽는 기능이 지금 멈춰 있습니다. 사진 문제가 아니니 잠시 뒤 다시 해 주세요.' });
  }
}
