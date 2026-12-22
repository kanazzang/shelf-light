// 진열대에서 읽은 이름이 AI 답변에 나왔는지 규칙으로 대조한다. 모델은 쓰지 않는다.
export const KINDS = ['과자', '초콜릿·사탕', '라면·간편식', '음료', '기타'];

export function normalize(text) {
  return String(text)
    .normalize('NFC')
    .toLowerCase()
    .replace(/\([^)]*\)/g, '')
    .replace(/쵸/g, '초')
    .replace(/죠/g, '조')
    .replace(/[^\p{L}\p{N}]/gu, '');
}

const GROUPS = {
  '과자': ['products-food-snacks', 'products-food-chocolate'],
  '초콜릿·사탕': ['products-food-snacks', 'products-food-chocolate'],
  '라면·간편식': ['products-food-instant'],
  '음료': ['products-food-softdrinks'],
};

// 쇼핑 링크 제목은 판매자가 붙인 검색어라 추천으로 세지 않는다
const LINK = /\[([^\]\n]*)\]\([^)\n]*\)/g;

// "에드워드리 셰프 통닭다리 치킨도시락"은 닭다리가 아니다: 이어진 단어 묶음이 통째로 같을 때만 참
function hasWords(name, key) {
  const words = name.split(/\s+/).map(normalize).filter(Boolean);
  return words.some((_, i) => {
    let joined = '';
    for (let j = i; j < words.length && joined.length < key.length; j++) joined += words[j];
    return joined === key;
  });
}

export function buildIndex(data) {
  const answers = [];
  for (const q of data.questions) {
    for (const a of q.answers) {
      answers.push({
        question: q.text,
        model: a.model,
        slug: q.slug,
        categories: q.categories ?? null,
        body: normalize((a.text ?? '').replace(LINK, ' ')),
        links: [...(a.text ?? '').matchAll(LINK)].map((m) => normalize(m[1])).join('|'),
        rawNames: a.names ?? [],
        // 이름 사이에 구분자를 둬서 두 이름이 이어 붙어 맞는 일을 막는다
        names: (a.names ?? []).map(normalize).join('|'),
      });
    }
  }
  return { answers, weekStart: data.weekStart, partial: Boolean(data.partial), questionCount: data.questions.length };
}

// 결과: called(불림) / uncalled(안 불림) / unread(글자를 확신 못 함) / outside(질문이 없는 종류)
export function judge(product, index) {
  if (product.kind === '기타') return { status: 'outside', count: 0, questions: [] };
  const key = normalize(product.name);
  if (!product.sure || key.length < 2) return { status: 'unread', count: 0, questions: [] };
  // 종류가 맞는 질문은 글 전체를, 다른 종류의 질문은 추천 이름에 통째로 있을 때만 본다
  const inGroup = (a) => !a.categories || a.categories.some((c) => GROUPS[product.kind]?.includes(c));
  const hits = index.answers.filter((a) => inGroup(a)
    ? a.body.includes(key) || a.names.includes(key)
    : a.rawNames.some((n) => hasWords(n, key)));
  const links = index.answers.filter((a) => inGroup(a) && !hits.includes(a) && a.links.includes(key)).length;
  const bySlug = new Map();
  for (const h of hits) {
    if (!bySlug.has(h.slug)) bySlug.set(h.slug, { slug: h.slug, text: h.question, models: [] });
    bySlug.get(h.slug).models.push(h.model);
  }
  const questions = [...bySlug.values()];
  return { status: hits.length ? 'called' : 'uncalled', count: hits.length, links, questions };
}

// 한 종류의 질문마다 가장 여러 AI가 부른 이름을 찾는다. 두 곳 이상이 부른 이름만 쓴다.
export function groupQuestions(kind, index) {
  const bySlug = new Map();
  for (const a of index.answers) {
    if (!a.categories?.some((c) => GROUPS[kind]?.includes(c))) continue;
    if (!bySlug.has(a.slug)) bySlug.set(a.slug, { slug: a.slug, text: a.question, answers: 0, names: new Map() });
    const q = bySlug.get(a.slug);
    q.answers += 1;
    for (const n of new Set(a.rawNames)) q.names.set(n, (q.names.get(n) ?? 0) + 1);
  }
  return [...bySlug.values()].map(({ names, ...q }) => {
    const [best] = [...names].sort((x, y) => y[1] - x[1]);
    return { ...q, top: best && best[1] > 1 ? { name: best[0], count: best[1] } : null };
  });
}
