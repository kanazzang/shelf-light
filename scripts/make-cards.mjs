// 공유할 때 보이는 이미지(1200x630)를 제품마다 만든다. 자료를 새로 받은 뒤 한 번 돌린다.
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';
import { buildIndex } from '../lib/match.js';
import { buildCatalog } from '../lib/pages.js';

const at = (p) => new URL(p, import.meta.url);
const json = async (p) => JSON.parse(await readFile(at(p), 'utf8'));
const index = buildIndex(await json('../data/answers.json'));
const catalog = buildCatalog(await json('../data/products.json'), index);
const on = catalog.filter((p) => p.status === 'uncalled').length;

const card = (name, line, lit) => `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><rect width="1200" height="630" fill="#14171a"/>
<rect x="70" y="120" width="1060" height="330" fill="${lit ? '#ffd91a' : '#2b3135'}"/><rect y="450" width="1200" height="60" fill="#f1f0e8"/>
<g font-family="Pretendard" font-weight="800">
<text x="110" y="290" font-size="${name.length > 7 ? 104 : 140}" fill="${lit ? '#17191b' : '#f1f0e8'}">${name}</text>
<text x="114" y="395" font-size="44" fill="${lit ? '#17191b' : '#f1f0e8'}">${line}</text>
<text x="70" y="82" font-size="34" fill="#f1f0e8">불 켜진 칸</text>
<text x="70" y="575" font-size="28" fill="#9aa09f">${index.weekStart} 주, 출처 GenRank.com</text></g></svg>`;

await rm(at('../web/cards/'), { recursive: true, force: true });
await mkdir(at('../web/cards/'), { recursive: true });
const font = { fontFiles: [fileURLToPath(at('../assets/Pretendard-ExtraBold.otf'))], loadSystemFonts: false, defaultFontFamily: 'Pretendard' };
const save = (file, svg) => writeFile(fileURLToPath(at('../web/cards/')) + encodeURIComponent(file) + '.png', new Resvg(svg, { font }).render().asPng());
for (const p of catalog) await save(p.name, card(p.name, p.status === 'called' ? `이번 주 AI 답변 ${p.count}편이 불렀습니다` : '이번 주 AI가 한 번도 안 불렀습니다', p.status === 'uncalled'));
await save('index', card('불 켜진 칸', `과자와 라면 ${catalog.length}종 중 ${on}종은 AI가 안 불렀습니다`, true));
console.log(`이미지 ${catalog.length + 1}장, 안 불린 것 ${on}종`);
