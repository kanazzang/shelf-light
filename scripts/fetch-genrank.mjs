// GenRank.com에서 이번 주 답변 원문을 받아 data/answers.json 에 저장한다. 주 1회면 충분하다.
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';

const BASE = 'https://www.genrank.com/api/v2';
const CATEGORIES = ['products-food-snacks', 'products-food-chocolate', 'products-food-instant', 'products-food-softdrinks'];
const key = process.env.GENRANK_API_KEY;
const target = new URL('../data/answers.json', import.meta.url);
// 빌드 서버가 node_modules를 남겨 두면 다음 배포에서 다시 쓴다
const cache = new URL('../node_modules/.cache/shelf-light/answers.json', import.meta.url);
if (!key) { console.error('.env 파일에 GENRANK_API_KEY를 넣어 주세요.'); process.exit(1); }

async function get(path) {
  const res = await fetch(BASE + path, { headers: { Authorization: `Bearer ${key}` } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${res.status} ${body.code ?? ''} ${body.error ?? ''} (${path})`);
  return body;
}

const { runs } = await get('/runs?language=ko');
const latest = runs.filter((r) => r.status === 'completed').map((r) => r.week_start).sort().at(-1);
for (const file of [target, cache]) {
  const saved = await readFile(file, 'utf8').then(JSON.parse).catch(() => null);
  if (saved?.weekStart === latest && saved.questions.every((q) => q.categories)) {
    if (file !== target) await copyFile(file, target);
    console.log(`${latest} 주 자료가 이미 있어 다시 받지 않습니다.`);
    process.exit(0);
  }
}

const slugs = new Map();
for (const c of CATEGORIES) {
  const { questions } = await get(`/categories/${c}/questions?language=ko&limit=200`);
  for (const q of questions) if (q.status === 'active') slugs.set(q.slug, [...(slugs.get(q.slug) ?? []), c]);
  console.log(`${c}: 질문 ${questions.length}개`);
}

const all = [...slugs.keys()];
const questions = [];
let weekStart = null;
for (let i = 0; i < all.length; i += 50) {
  const { results } = await get(`/questions/results?language=ko&slugs=${all.slice(i, i + 50).map(encodeURIComponent).join(',')}`);
  for (const r of results) {
    const ok = r.responses.filter((x) => x.status === 'ok');
    weekStart ??= r.week_start ?? ok[0]?.week_start ?? null;
    questions.push({
      slug: r.question.slug,
      text: r.question.text,
      categories: slugs.get(r.question.slug),
      answers: ok.map((x) => ({ model: x.model_id, text: x.response_text, names: x.entities.map((e) => e.name) })),
    });
  }
}
const answers = questions.reduce((n, q) => n + q.answers.length, 0);
if (!answers) throw new Error('받은 답변이 없습니다. 저장하지 않았습니다.');
await writeFile(target, JSON.stringify({ weekStart, questions }));
await mkdir(new URL('.', cache), { recursive: true });
await copyFile(target, cache);
console.log(`저장: ${weekStart} 주, 질문 ${questions.length}개, 답변 ${answers}편`);
