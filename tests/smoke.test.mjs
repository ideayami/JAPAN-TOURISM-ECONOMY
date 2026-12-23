import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
const index = JSON.parse(readFileSync(new URL('../public/data/index.json', import.meta.url), 'utf8'));
const loadParts = (names) => names.flatMap((name) =>
  JSON.parse(readFileSync(new URL(`../public/data/${name}`, import.meta.url), 'utf8')).indicators);
const data = { meta: index.meta, regions: index.regions,
  annual: loadParts(index.files.annual), monthly: loadParts(index.files.monthly) };

test('未確認と未取得の表示がある', () => {
  assert.match(main, /未確認/);
  assert.match(main, /未取得/);
});
test('公的情報源リンクがある', () => {
  assert.match(main, /kankocho/);
  assert.match(main, /jnto\.go\.jp/);
  assert.match(main, /dashboard\.e-stat\.go\.jp/);
});
test('公開サイトにGit情報がない', () => {
  assert.doesNotMatch(main, /github/i);
});
test('実データが組み込まれている', () => {
  assert.ok(data.meta.totalRecords >= 10000, `件数が少なすぎます: ${data.meta.totalRecords}`);
  assert.ok(data.annual.length >= 40);
  assert.ok(data.annual.some((ind) => ind.code === '1001010201000010010'), '航空輸送人員がない');
  assert.ok(data.annual.some((ind) => ind.code === '0701020301000210140'), '生活関連サービス業・娯楽業の従業者数がない');
  assert.ok(data.monthly.length >= 2);
  assert.equal(data.regions.length, 48);
  assert.match(data.meta.license, /PDL1\.0/);
  assert.match(data.meta.source, /統計ダッシュボード/);
  const total = data.annual.find((ind) => ind.code === '1003010201000010000');
  assert.ok(total, '延べ宿泊者数（総数）がない');
  const national = total.series['0'].filter((v) => v !== null);
  assert.ok(national.length >= 15);
  assert.ok(national[national.length - 1] > 100000000);
});
test('出典・取得日・利用条件の表示がある', () => {
  assert.match(main, /出典/);
  assert.match(main, /取得日/);
  assert.match(main, /利用条件/);
  assert.match(main, /暫定/);
});
test('指数・マップ・需要見通しページがある', () => {
  assert.match(main, /観光経済力指数/);
  assert.match(main, /全国観光経済マップ/);
  assert.match(main, /単純推計/);
  assert.match(main, /公式指標ではなく/);
  assert.match(main, /分析不能/);
});

test('全国シェアと出典付きCSVがある', () => {
  assert.match(main, /全国シェア（算出）/);
  assert.match(main, /ランキングを出典付きCSVで保存/);
  assert.match(main, /ランキングの根拠は、対象期間の公表値の降順/);
  assert.ok(data.meta.fetchedAt >= '2026-12-21');
});

test('都道府県比較・イベント分析・関連連携がある', () => {
  assert.match(main, /都道府県比較（公表値）/);
  assert.match(main, /比較表を出典付きCSVで保存/);
  assert.match(main, /イベント経済分析（前提入力型・試算）/);
  assert.match(main, /経済波及効果（二次波及・付加価値誘発・雇用誘発）：分析不能/);
  assert.match(main, /japan-travel-map-eny\.pages\.dev/);
  assert.match(main, /japan-future-lab\.pages\.dev/);
});

test('分布・集中度／外国人比率／収録状況がある', () => {
  assert.match(main, /分布・集中度分析（算出・参考）/);
  assert.match(main, /集中度HHI/);
  assert.match(main, /外国人宿泊比率（算出・参考）/);
  assert.match(main, /人泊ベース/);
  assert.match(main, /収録状況・データ鮮度/);
  assert.match(main, /都道府県カバー/);
  // 外国人比率の算出材料（総数・外国人の同一年）が実データにある
  const total = data.annual.find((ind) => ind.code === '1003010201000010000');
  const foreign = data.annual.find((ind) => ind.code === '1003010201000110000');
  assert.ok(total && foreign);
  const common = total.times.filter((t) => foreign.times.includes(t));
  assert.ok(common.length >= 10);
});
