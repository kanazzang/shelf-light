import test from 'node:test';
import assert from 'node:assert/strict';
import { buildIndex, judge, normalize } from '../lib/match.js';

const index = buildIndex({ weekStart: '2026-12-20', questions: [
  { slug: 'a', text: '감자칩 추천', answers: [{ text: '**포카칩** 어니언과 허니 버터칩이 인기입니다.', names: ['포카칩', '허니버터칩'] }] },
  { slug: 'b', text: '과자 추천', answers: [{ text: '포카칩, 새우깡', names: ['포카칩', '새우깡'] }, { text: '', names: ['콘', '칩스타'] }] },
] });
const p = (name, extra) => ({ name, kind: '과자', sure: true, ...extra });

test('띄어쓰기와 기호가 달라도 같은 이름', () => {
  assert.equal(normalize('허니 버터칩 (60g)'), normalize('허니버터칩'));
  assert.equal(judge(p('허니버터칩'), index).status, 'called');
});
test('나온 답변 수와 질문을 센다', () => {
  const r = judge(p('포카칩'), index);
  assert.equal(r.count, 2);
  assert.deepEqual(r.questions.map((q) => q.slug), ['a', 'b']);
});
test('답변에 없으면 안 불림', () => assert.equal(judge(p('맛동산'), index).status, 'uncalled'));
test('서로 다른 이름이 이어 붙어 맞지 않는다', () => assert.equal(judge(p('콘칩'), index).status, 'uncalled'));
test('짐작한 이름에는 불을 켜지 않는다', () => assert.equal(judge(p('맛동산', { sure: false }), index).status, 'unread'));
test('질문이 없는 종류는 판정하지 않는다', () => assert.equal(judge(p('치약', { kind: '기타' }), index).status, 'outside'));

const real = buildIndex({ questions: [
  { slug: 's', text: '과자', categories: ['products-food-snacks'], answers: [
    { text: '#### 꼬꼬스낵\n- [꼬꼬스낵 대용량 닭다리 벌크](https://shop.example/1)', names: ['꼬꼬스낵'] },
    { text: '- [오리온 포카칩 66g](https://shop.example/2)', names: ['포카칩'] }] },
  { slug: 'd', text: '도시락', categories: ['products-food-instant'], answers: [
    { text: '닭다리살을 써서 육즙이 풍부하고 후식으로 새우깡도 좋다', names: ['에드워드리 셰프 통닭다리 치킨도시락', '농심 새우깡'] }] },
] });
test('쇼핑 링크 제목과 도시락의 닭다리살은 추천이 아니다', () => {
  const r = judge(p('닭다리'), real);
  assert.equal(r.status, 'uncalled');
  assert.equal(r.links, 1);
});
test('링크로만 적혔어도 GenRank가 추천으로 뽑은 이름은 센다', () => assert.equal(judge(p('포카칩'), real).status, 'called'));
test('다른 종류의 질문에서도 추천 이름이면 센다', () => assert.equal(judge(p('새우깡'), real).status, 'called'));
