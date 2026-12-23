import './style.css';

const app = document.querySelector<HTMLDivElement>('#app');
if (!app) throw new Error('#app が見つかりません');

const PREFECTURES = ['北海道','青森県','岩手県','宮城県','秋田県','山形県','福島県','茨城県','栃木県','群馬県','埼玉県','千葉県','東京都','神奈川県','新潟県','富山県','石川県','福井県','山梨県','長野県','岐阜県','静岡県','愛知県','三重県','滋賀県','京都府','大阪府','兵庫県','奈良県','和歌山県','鳥取県','島根県','岡山県','広島県','山口県','徳島県','香川県','愛媛県','高知県','福岡県','佐賀県','長崎県','熊本県','大分県','宮崎県','鹿児島県','沖縄県'];

const SOURCES = [
  { name: '統計ダッシュボード（e-Stat）', url: 'https://dashboard.e-stat.go.jp/', note: '観光分野の全指標と宿泊・飲食サービス業の産業指標をAPIで取得し、このサイトに組み込み済み', status: '組み込み済み（公共データ利用規約PDL1.0、出典表示）' },
  { name: '観光庁', url: 'https://www.mlit.go.jp/kankocho/', note: '旅行・観光消費動向調査、インバウンド消費動向調査、宿泊旅行統計調査', status: '公式情報で確認済み（2025年確報・速報の主要値をトップと各分析ページに掲載。確認日2026-12-20）' },
  { name: '日本政府観光局（JNTO）', url: 'https://www.jnto.go.jp/', note: '訪日外国人統計（訪日外客数）', status: '公式情報で確認済み（2025年訪日外国人旅行者数を掲載。確認日2026-12-20）。国籍・月別の詳細データは出典明記が必須でデータベースの無断配布が禁じられているため、本サイトには転載せず公式ページへ案内' },
  { name: 'e-Stat', url: 'https://www.e-stat.go.jp/', note: '人口・産業・雇用統計', status: '統計ダッシュボード経由で組み込み済み' },
  { name: '総務省統計局', url: 'https://www.stat.go.jp/', note: '地域経済・事業所統計', status: '統計ダッシュボード経由で組み込み済み（経済センサス等）' },
];

interface Indicator {
  code: string; name: string; unit: string; stat: string; group: string;
  cycle: string; note: string; times: string[];
  series: Record<string, Array<number | null>>;
  provisional: Record<string, number[]>;
}
interface Dataset {
  meta: { title: string; fetchedAt: string; source: string; sourceUrl: string;
    license: string; licenseUrl: string; credit: string; processing: string;
    kind: string; totalRecords: number };
  regions: string[]; annual: Indicator[]; monthly: Indicator[];
}
interface Bookmark { title: string; kind: string; note: string }

let datasetPromise: Promise<Dataset> | null = null;
function loadData(): Promise<Dataset> {
  if (!datasetPromise) {
    const base = `${import.meta.env.BASE_URL}data/`;
    const fetchJson = async <T>(name: string): Promise<T> => {
      const res = await fetch(base + name);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json() as Promise<T>;
    };
    datasetPromise = (async () => {
      const index = await fetchJson<{ meta: Dataset['meta']; regions: string[];
        files: { annual: string[]; monthly: string[] } }>('index.json');
      const loadParts = async (names: string[]): Promise<Indicator[]> => {
        const parts = await Promise.all(names.map((name) =>
          fetchJson<{ indicators: Indicator[] }>(name)));
        return parts.flatMap((part) => part.indicators);
      };
      const [annual, monthly] = await Promise.all([
        loadParts(index.files.annual), loadParts(index.files.monthly)]);
      return { meta: index.meta, regions: index.regions, annual, monthly };
    })();
  }
  return datasetPromise;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function fmt(value: number | null | undefined): string {
  if (value === null || value === undefined) return '未取得';
  return value.toLocaleString('ja-JP', { maximumFractionDigits: 2 });
}

function changeText(current: number | null | undefined, previous: number | null | undefined): string {
  if (current === null || current === undefined || previous === null || previous === undefined || previous === 0) return '—';
  const pct = ((current - previous) / Math.abs(previous)) * 100;
  return `${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%`;
}


function downloadCsv(filename: string, rows: string[][]): void {
  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const csv = '\uFEFF' + rows.map((r) => r.map(esc).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}
function shareText(value: number | null | undefined, national: number | null | undefined, unit: string): string {
  if (value === null || value === undefined || !national || unit.includes('%') || unit.includes('％')) return '—';
  return `${((value / national) * 100).toFixed(2)}%`;
}

function isProvisional(ind: Indicator, regionIdx: number, timeIdx: number): boolean {
  return (ind.provisional[String(regionIdx)] ?? []).includes(timeIdx);
}

function latestValue(ind: Indicator, regionIdx: number): { time: string; value: number; provisional: boolean } | null {
  const values = ind.series[String(regionIdx)] ?? [];
  for (let i = values.length - 1; i >= 0; i -= 1) {
    const value = values[i];
    if (value !== null && value !== undefined) {
      return { time: ind.times[i] ?? '', value, provisional: isProvisional(ind, regionIdx, i) };
    }
  }
  return null;
}

app.innerHTML = `
  <header class="site-header">
    <div class="site-header-inner">
      <a class="site-logo" href="#/">JAPAN TOURISM ECONOMY</a>
      <nav class="site-nav" aria-label="メインナビゲーション">
        <a href="#/">トップ</a>
        <a href="#/data">実データ</a>
        <a href="#/consumption">観光消費</a>
        <a href="#/lodging">宿泊需要</a>
        <a href="#/industries">観光産業</a>
        <a href="#/inbound">インバウンド</a>
        <a href="#/rankings">ランキング</a>
        <a href="#/index">観光経済力指数</a>
        <a href="#/map">全国マップ</a>
        <a href="#/forecast">需要見通し</a>
        <a href="#/compare">都道府県比較</a>
        <a href="#/distribution">分布・集中度</a>
        <a href="#/foreign-share">外国人宿泊比率</a>
        <a href="#/catalog">収録状況</a>
        <a href="#/event">イベント経済分析</a>
        <a href="#/regions">地域別</a>
        <a href="#/bookmarks">ブックマーク</a>
        <a href="#/ai">AI観光経済相談</a>
        <a href="#/sources">データソース</a>
        <a href="#/about">運用方針</a>
      </nav>
    </div>
  </header>
  <main id="page-root" class="site-main"></main>
  <footer class="site-footer">
    <p>JAPAN TOURISM ECONOMY — 全国観光経済・地域経済分析プラットフォーム</p>
    <p>出典：統計ダッシュボード（https://dashboard.e-stat.go.jp/）のデータを加工して作成。公共データ利用規約（第1.0版）PDL1.0に基づき出典を表示しています。</p>
    <p>このサービスは、統計ダッシュボードのAPI機能を使用していますが、サービスの内容は国によって保証されたものではありません。</p>
    <p>開発・運用は完全無料です。</p>
  </footer>`;
const rootElement = app.querySelector<HTMLElement>('#page-root');
if (!rootElement) throw new Error('#page-root が見つかりません');
const root: HTMLElement = rootElement;

function notice(): HTMLElement {
  return el('p', 'lead', '出典のない数値を生成しません。実測値・推計値・予測値を区別し、データがない場合は未取得と表示します。経済波及効果は観光庁が公式ページで算出結果を公表していることを確認済みです（数値は画像形式のため未転記）。');
}

function sourceBox(data: Dataset, ind: Indicator): HTMLElement {
  const box = el('div', 'card notice');
  const first = ind.times[0] ?? '未確認';
  const last = ind.times[ind.times.length - 1] ?? '未確認';
  box.append(
    el('h3', '', '出典・利用条件'),
    el('p', '', `出典：${data.meta.source}（原統計：${ind.stat}）`),
    el('p', '', `対象期間：${first}〜${last}（${ind.cycle}次）／取得日：${data.meta.fetchedAt}`),
    el('p', '', `利用条件：${data.meta.license}`),
    el('p', '', `区分：${data.meta.kind}`),
    el('p', '', data.meta.processing),
  );
  if (ind.note) box.append(el('p', 'meta', `注記：${ind.note}`));
  const link = el('a', 'button secondary', '出典ページを開く');
  link.href = data.meta.sourceUrl; link.target = '_blank'; link.rel = 'noopener noreferrer';
  const license = el('a', 'button secondary', '利用条件を開く');
  license.href = data.meta.licenseUrl; license.target = '_blank'; license.rel = 'noopener noreferrer';
  const row = el('div', 'row');
  row.append(link, license);
  box.append(row);
  return box;
}

function loadBookmarks(): Bookmark[] {
  try {
    const parsed = JSON.parse(localStorage.getItem('japan-tourism-economy:bookmarks') ?? '[]') as Bookmark[];
    return Array.isArray(parsed) ? parsed : [];
  } catch { return []; }
}


const OFFICIAL_CARDS = [
  { title: '日本人国内旅行消費額（2026年7～9月期・1次速報）', body: '8兆4,354億円（前年同期比4.3%増、7～9月期として過去最高）。宿泊旅行7兆716億円、日帰り旅行1兆3,639億円。日本人国内延べ旅行者数は1億6,046万人（前年同期比0.5%減）、1人1回当たり旅行支出は52,569円（前年同期比4.9%増）。速報値のため今後改定される場合があります。', source: '観光庁「旅行・観光消費動向調査 2026年7-9月期（1次速報）」（2026年11月18日公表）', url: 'https://www.mlit.go.jp/kankocho/content/002046303.pdf' },
  { title: '訪日外国人旅行消費額（2026年7～9月期・1次速報）', body: '2兆2,076億円（2025年同期比3.2%増）。訪日外国人（一般客）1人当たり旅行支出は23万4千円（2025年同期比6.1%増）。1次速報値のため今後改定される場合があります。', source: '観光庁「インバウンド消費動向調査 2026年7～9月期 1次速報」（2026年10月21日公表・更新）', url: 'https://www.mlit.go.jp/kankocho/tokei_hakusyo/gaikokujinshohidoko.html' },
  { title: '日本人国内旅行消費額（2025年・確報）', body: '26兆7,845億円（2019年比22.1%増、前年比6.5%増）。うち宿泊旅行21兆7,211億円、日帰り旅行5兆634億円。', source: '観光庁「旅行・観光消費動向調査 2025年年間値（確報）」（2026年4月30日更新）', url: 'https://www.mlit.go.jp/kankocho/topics02_00028.html' },
  { title: '訪日外国人旅行消費額（2025年・速報）', body: '9兆4,559億円（前年比16.4%増、暦年として過去最高）。1人当たり旅行支出（全目的）は22.9万円。消費額上位は中国・台湾・米国・韓国・香港。', source: '観光庁「インバウンド消費動向調査2025年暦年（速報）」（2026年1月21日更新）', url: 'https://www.mlit.go.jp/kankocho/news02_00071.html' },
  { title: '訪日外国人旅行者数（2025年）', body: '4,268万人。出国日本人数は1,473万人。', source: '観光庁「訪日外国人旅行者数・出国日本人数」（出典：JNTO「訪日外客数」、2026年1月21日更新）', url: 'https://www.mlit.go.jp/kankocho/tokei_hakusyo/shutsunyukokushasu.html' },
  { title: '経済波及効果', body: '観光庁が日本人・訪日外国人の旅行消費による経済波及効果を算出して公式ページで公表しています。数値は画像形式で公表されているため、本サイトへの転記は未確認として残し、公式ページで確認してください。', source: '観光庁「経済波及効果」（2026年9月2日更新）', url: 'https://www.mlit.go.jp/kankocho/tokei_hakusyo/keizaihakyukoka.html' },
];

function officialCards(): HTMLElement {
  const wrap = el('section', '');
  wrap.append(el('h2', '', '公式情報で確認した観光経済の主要値'));
  const grid = el('div', 'card-grid');
  for (const c of OFFICIAL_CARDS) {
    const card = el('article', 'card');
    const link = el('a', 'button secondary', '公式ページを開く');
    link.href = c.url; link.target = '_blank'; link.rel = 'noopener noreferrer';
    card.append(el('h3', '', c.title), el('p', '', c.body),
      el('p', 'meta', `出典：${c.source}`),
      el('p', 'meta', '確認日：2026-12-20／確認状態：公式情報で確認'), link);
    grid.append(card);
  }
  wrap.append(grid);
  return wrap;
}

function sourceCards(): HTMLElement {
  const grid = el('div', 'card-grid');
  for (const source of SOURCES) {
    const card = el('article', 'card');
    const link = el('a', 'button secondary', '公式ページを開く');
    link.href = source.url; link.target = '_blank'; link.rel = 'noopener noreferrer';
    card.append(el('h3', '', source.name), el('p', '', source.note),
      el('p', 'meta', `取得状況：${source.status}`), link);
    grid.append(card);
  }
  return grid;
}

interface ExplorerPreset { dataset: 'annual' | 'monthly'; code?: string; group?: string }

function renderExplorer(title: string, lead: string, preset: ExplorerPreset): void {
  const page = el('section', '');
  page.append(el('h1', '', title), notice(), el('p', '', lead));
  const status = el('p', 'meta', '実データを読み込んでいます…');
  page.append(status);
  root.replaceChildren(page);

  loadData().then((data) => {
    status.remove();
    let datasetKind: 'annual' | 'monthly' = preset.dataset;
    let group = preset.group ?? 'すべて';
    let keyword = '';
    let indicatorCode = preset.code ?? '';
    let regionIdx = 0;
    let periodIdx = -1;

    const controls = el('div', 'card');
    const datasetSelect = el('select', 'input inline-input');
    datasetSelect.setAttribute('aria-label', '年次・月次');
    for (const [value, label] of [['annual', '年次データ'], ['monthly', '月次データ']] as const) {
      const opt = el('option', '', label); opt.value = value; datasetSelect.append(opt);
    }
    datasetSelect.value = datasetKind;
    const groupSelect = el('select', 'input inline-input');
    groupSelect.setAttribute('aria-label', '分野で絞り込み');
    const search = el('input', 'input');
    search.placeholder = '指標名で検索（例：外国人、稼働率、売上）';
    search.setAttribute('aria-label', '指標名で検索');
    const indicatorSelect = el('select', 'input');
    indicatorSelect.setAttribute('aria-label', '指標を選択');
    const regionSelect = el('select', 'input inline-input');
    regionSelect.setAttribute('aria-label', '地域を選択');
    data.regions.forEach((region, i) => {
      const opt = el('option', '', region); opt.value = String(i); regionSelect.append(opt);
    });
    const periodSelect = el('select', 'input inline-input');
    periodSelect.setAttribute('aria-label', 'ランキングの対象期間');
    const row1 = el('div', 'row'); row1.append(datasetSelect, groupSelect, search);
    const row2 = el('div', 'row'); row2.append(indicatorSelect);
    const row3 = el('div', 'row');
    row3.append(el('label', '', '時系列の地域：'), regionSelect, el('label', '', 'ランキング期間：'), periodSelect);
    controls.append(row1, row2, row3);

    const summary = el('p', 'meta');
    const rankingWrap = el('div', '');
    const seriesWrap = el('div', '');
    const sourceWrap = el('div', '');
    page.append(controls, summary, rankingWrap, seriesWrap, sourceWrap);

    const currentList = (): Indicator[] => (datasetKind === 'annual' ? data.annual : data.monthly);
    const filtered = (): Indicator[] => currentList().filter((ind) =>
      (group === 'すべて' || ind.group === group) && (!keyword || ind.name.includes(keyword)));
    const currentIndicator = (): Indicator | undefined =>
      filtered().find((ind) => ind.code === indicatorCode) ?? filtered()[0];

    const rebuildGroups = () => {
      const groups = ['すべて', ...new Set(currentList().map((ind) => ind.group))];
      if (!groups.includes(group)) group = 'すべて';
      groupSelect.replaceChildren(...groups.map((g) => {
        const opt = el('option', '', g); opt.value = g; return opt;
      }));
      groupSelect.value = group;
    };

    const rebuildIndicators = () => {
      const list = filtered();
      indicatorSelect.replaceChildren(...list.map((ind) => {
        const opt = el('option', '', `${ind.name}（${ind.unit}／${ind.stat}）`);
        opt.value = ind.code;
        return opt;
      }));
      const ind = currentIndicator();
      if (ind) { indicatorCode = ind.code; indicatorSelect.value = ind.code; }
    };

    const rebuildPeriods = (ind: Indicator) => {
      periodSelect.replaceChildren(...ind.times.map((time, i) => {
        const opt = el('option', '', time); opt.value = String(i); return opt;
      }).reverse());
      if (periodIdx < 0 || periodIdx >= ind.times.length) periodIdx = ind.times.length - 1;
      periodSelect.value = String(periodIdx);
    };

    const draw = () => {
      const ind = currentIndicator();
      rankingWrap.replaceChildren();
      seriesWrap.replaceChildren();
      sourceWrap.replaceChildren();
      if (!ind) {
        summary.textContent = '該当する指標がありません（未取得）。検索語や分野を変えてください。';
        return;
      }
      rebuildPeriods(ind);
      const period = ind.times[periodIdx] ?? '';
      summary.textContent = `指標：${ind.name}（単位：${ind.unit}）／分野：${ind.group}／原統計：${ind.stat}／収録期間：${ind.times[0] ?? ''}〜${ind.times[ind.times.length - 1] ?? ''}／全データ${data.meta.totalRecords.toLocaleString('ja-JP')}件（取得日 ${data.meta.fetchedAt}）`;

      // 都道府県ランキング表
      rankingWrap.append(el('h2', '', `都道府県ランキング（${period}）`));
      const table = el('table', 'data-table');
      const head = el('tr', '');
      for (const label of ['順位', '都道府県', `値（${ind.unit}）`, '全国シェア（算出）', '前期比（算出）', '区分']) head.append(el('th', '', label));
      table.append(head);
      const national = ind.series['0']?.[periodIdx];
      if (national !== null && national !== undefined) {
        const tr = el('tr', 'national-row');
        tr.append(el('td', '', '参考'), el('td', '', '全国'), el('td', '', fmt(national)),
          el('td', '', '100.00%'),
          el('td', '', changeText(national, ind.series['0']?.[periodIdx - 1])),
          el('td', '', isProvisional(ind, 0, periodIdx) ? '暫定' : '公表値'));
        table.append(tr);
      }
      const rows = data.regions.slice(1).map((region, i) => ({
        region, idx: i + 1, value: ind.series[String(i + 1)]?.[periodIdx] ?? null,
      })).sort((a, b) => (b.value ?? -Infinity) - (a.value ?? -Infinity));
      rows.forEach((rowData, rank) => {
        const tr = el('tr', '');
        tr.append(
          el('td', '', rowData.value === null ? '—' : String(rank + 1)),
          el('td', '', rowData.region),
          el('td', '', fmt(rowData.value)),
          el('td', '', shareText(rowData.value, national, ind.unit)),
          el('td', '', changeText(rowData.value, ind.series[String(rowData.idx)]?.[periodIdx - 1])),
          el('td', '', rowData.value === null ? '未取得' : (isProvisional(ind, rowData.idx, periodIdx) ? '暫定' : '公表値')),
        );
        table.append(tr);
      });
      const scroll1 = el('div', 'table-scroll'); scroll1.append(table);
      const csvBtn = el('button', 'button secondary', 'ランキングを出典付きCSVで保存');
      csvBtn.addEventListener('click', () => {
        const rows: string[][] = [
          ['指標', ind.name], ['単位', ind.unit], ['対象期間', period], ['原統計', ind.stat],
          ['出典', data.meta.source], ['取得日', data.meta.fetchedAt], ['利用条件', data.meta.license],
          ['注記', '全国シェア・前期比は公表値から算出した参考値。率（%）の指標では全国シェアを表示しない。'],
          [],
          ['順位', '都道府県', `値（${ind.unit}）`, '全国シェア（算出）', '前期比（算出）', '区分'],
        ];
        if (national !== null && national !== undefined) {
          rows.push(['参考', '全国', String(national), '100.00%',
            changeText(national, ind.series['0']?.[periodIdx - 1]),
            isProvisional(ind, 0, periodIdx) ? '暫定' : '公表値']);
        }
        const sorted = data.regions.slice(1).map((region, i) => ({
          region, idx: i + 1, value: ind.series[String(i + 1)]?.[periodIdx] ?? null,
        })).sort((a, b) => (b.value ?? -Infinity) - (a.value ?? -Infinity));
        sorted.forEach((r, rank) => rows.push([
          r.value === null ? '—' : String(rank + 1), r.region,
          r.value === null ? '未取得' : String(r.value),
          shareText(r.value, national, ind.unit),
          changeText(r.value, ind.series[String(r.idx)]?.[periodIdx - 1]),
          r.value === null ? '未取得' : (isProvisional(ind, r.idx, periodIdx) ? '暫定' : '公表値'),
        ]));
        downloadCsv(`tourism-ranking-${period}.csv`, rows);
      });
      rankingWrap.append(scroll1, el('p', 'meta', '全国シェアと前期比は公表値からこのサイトで算出した参考値です（率の指標では全国シェアは表示しません）。集計方法が変わった期間では単純比較に注意してください。ランキングの根拠は、対象期間の公表値の降順です。'), csvBtn);

      // 選択地域の時系列
      const regionName = data.regions[regionIdx] ?? '';
      seriesWrap.append(el('h2', '', `時系列（${regionName}）`));
      const sTable = el('table', 'data-table');
      const sHead = el('tr', '');
      for (const label of ['期間', `値（${ind.unit}）`, '前期比（算出）', '区分']) sHead.append(el('th', '', label));
      sTable.append(sHead);
      const values = ind.series[String(regionIdx)] ?? [];
      for (let i = ind.times.length - 1; i >= 0; i -= 1) {
        const value = values[i] ?? null;
        const tr = el('tr', '');
        tr.append(el('td', '', ind.times[i] ?? ''), el('td', '', fmt(value)),
          el('td', '', changeText(value, values[i - 1])),
          el('td', '', value === null ? '未取得' : (isProvisional(ind, regionIdx, i) ? '暫定' : '公表値')));
        sTable.append(tr);
      }
      const scroll2 = el('div', 'table-scroll'); scroll2.append(sTable);
      seriesWrap.append(scroll2);
      sourceWrap.append(sourceBox(data, ind));
    };

    datasetSelect.addEventListener('change', () => {
      datasetKind = datasetSelect.value === 'monthly' ? 'monthly' : 'annual';
      periodIdx = -1;
      rebuildGroups(); rebuildIndicators(); draw();
    });
    groupSelect.addEventListener('change', () => { group = groupSelect.value; periodIdx = -1; rebuildIndicators(); draw(); });
    search.addEventListener('input', () => { keyword = search.value.trim(); periodIdx = -1; rebuildIndicators(); draw(); });
    indicatorSelect.addEventListener('change', () => { indicatorCode = indicatorSelect.value; periodIdx = -1; draw(); });
    regionSelect.addEventListener('change', () => { regionIdx = Number(regionSelect.value); draw(); });
    periodSelect.addEventListener('change', () => { periodIdx = Number(periodSelect.value); draw(); });

    rebuildGroups();
    rebuildIndicators();
    draw();
  }).catch(() => {
    status.textContent = '実データの読み込みに失敗しました（未取得）。時間をおいて再読み込みしてください。';
  });
}

function renderHome(): void {
  const page = el('section', '');
  page.append(el('h1', '', '観光が地域経済に与える影響を、見える化する'), notice());
  const stats = el('div', 'card-grid');
  stats.append(el('p', 'meta', '実データを読み込んでいます…'));
  page.append(stats);
  loadData().then((data) => {
    stats.replaceChildren();
    const total = data.annual.find((ind) => ind.code === '1003010201000010000');
    const foreign = data.annual.find((ind) => ind.code === '1003010201000110000');
    const monthly = data.monthly.find((ind) => ind.code === '1003010201000010000');
    const cards: Array<[string, string]> = [
      [`${data.meta.totalRecords.toLocaleString('ja-JP')}件`, `収録した実データ（年次${data.annual.length}指標・月次${data.monthly.length}指標、取得日 ${data.meta.fetchedAt}）`],
    ];
    if (total) {
      const latest = latestValue(total, 0);
      if (latest) cards.push([`${fmt(latest.value)}人泊`, `延べ宿泊者数（総数）・全国（${latest.time}、観光庁「宿泊旅行統計調査」）`]);
    }
    if (foreign) {
      const latest = latestValue(foreign, 0);
      if (latest) cards.push([`${fmt(latest.value)}人泊`, `延べ宿泊者数（外国人）・全国（${latest.time}、同調査）`]);
    }
    if (monthly) {
      const latest = latestValue(monthly, 0);
      if (latest) cards.push([`${fmt(latest.value)}人泊`, `延べ宿泊者数（総数）・全国の最新月（${latest.time}${latest.provisional ? '・暫定' : ''}、同調査）`]);
    }
    for (const [value, label] of cards) {
      const card = el('article', 'card stat-card');
      card.append(el('p', 'stat-value', value), el('p', 'stat-label', label));
      stats.append(card);
    }
    const link = el('a', 'button', '実データを見る（検索・ランキング・時系列）');
    link.href = '#/data';
    page.insertBefore(link, grid);
  }).catch(() => {
    stats.replaceChildren(el('p', '', '実データの読み込みに失敗しました（未取得）。'));
  });
  const grid = el('div', 'card-grid');
  const cards: Array<[string, string, string]> = [
    ['実データ', '宿泊・観光産業の公表統計を検索・絞り込み', '#/data'],
    ['観光消費分析', '日本人国内旅行消費額26兆7,845億円（2025年確報）ほか公式確認値', '#/consumption'],
    ['宿泊需要分析', '延べ宿泊者数・客室稼働率の実データ', '#/lodging'],
    ['観光産業分析', '宿泊・飲食と生活関連・娯楽の事業所数・従業者数・売上金額、旅客輸送人員', '#/industries'],
    ['インバウンド分析', '外国人延べ宿泊者数（国籍別含む）の実データ', '#/inbound'],
    ['観光経済ランキング', '都道府県ランキング表', '#/rankings'],
    ['地域別観光経済情報', '47都道府県の最新値カード', '#/regions'],
    ['観光経済力指数', '宿泊需要・外国人宿泊・客室稼働率・客室数から算出した参考指数（公式指標ではありません）', '#/index'],
    ['全国観光経済マップ', '都道府県タイルマップで指標の分布を見る', '#/map'],
    ['需要見通し（参考推計）', '月次宿泊需要の前年同月比・季節性と単純推計（保証値ではありません）', '#/forecast'],
    ['都道府県比較', '2つの都道府県を全指標で並べて比較（公表値・出典付きCSV）', '#/compare'],
    ['分布・集中度分析', '指標ごとに都道府県分布（中央値・四分位）と上位集中度を算出（参考）', '#/distribution'],
    ['外国人宿泊比率', '延べ宿泊者数に占める外国人の割合を都道府県別に算出（人泊ベース）', '#/foreign-share'],
    ['収録状況・鮮度', '全指標の収録期間・最新期間・都道府県カバー数・暫定数を確認', '#/catalog'],
    ['イベント経済分析', '来場者数と1人当たり支出の前提を入力して直接支出を試算（波及効果は根拠なしでは分析不能）', '#/event'],
    ['ブックマーク', '地域・指標を保存（このブラウザ内）', '#/bookmarks'],
    ['AI観光経済相談', '分析の確認項目の整理補助', '#/ai'],
    ['データソース', '公的情報源と利用条件', '#/sources'],
    ['運用方針', '統計の扱いと無料運用', '#/about'],
  ];
  for (const [title, text, href] of cards) {
    const card = el('article', 'card');
    const link = el('a', 'button secondary', '開く');
    link.href = href;
    card.append(el('h3', '', title), el('p', '', text), link);
    grid.append(card);
  }
  page.append(officialCards(), grid);
  root.replaceChildren(page);
}

function renderRegions(): void {
  const page = el('section', '');
  page.append(el('h1', '', '地域別観光経済情報'), notice(),
    el('p', '', '各都道府県の延べ宿泊者数（総数・外国人）と客室稼働率の最新公表値を表示します。観光消費額をそのまま地域の利益や地域内に残る金額とみなしません。'));
  const search = el('input', 'input');
  search.placeholder = '都道府県名で検索';
  search.setAttribute('aria-label', '都道府県名で検索');
  const list = el('div', 'card-grid');
  const status = el('p', 'meta', '実データを読み込んでいます…');
  page.append(search, status, list);
  root.replaceChildren(page);
  loadData().then((data) => {
    status.remove();
    const total = data.annual.find((ind) => ind.code === '1003010201000010000');
    const foreign = data.annual.find((ind) => ind.code === '1003010201000110000');
    const occupancy = data.annual.find((ind) => ind.code === '1003010103000020020');
    const draw = () => {
      list.replaceChildren();
      PREFECTURES.forEach((pref, i) => {
        if (!pref.includes(search.value.trim())) return;
        const idx = i + 1;
        const card = el('article', 'card');
        card.append(el('h3', '', pref));
        const lines: Array<[string, Indicator | undefined]> = [
          ['延べ宿泊者数（総数）', total],
          ['延べ宿泊者数（外国人）', foreign],
          ['客室稼働率（従業者数10人以上の施設）', occupancy],
        ];
        for (const [label, ind] of lines) {
          const latest = ind ? latestValue(ind, idx) : null;
          card.append(el('p', '', latest && ind
            ? `${label}：${fmt(latest.value)}${ind.unit}（${latest.time}${latest.provisional ? '・暫定' : ''}）`
            : `${label}：未取得`));
        }
        card.append(el('p', 'meta', `出典：統計ダッシュボード（原統計：宿泊旅行統計調査）／取得日：${data.meta.fetchedAt}`));
        list.append(card);
      });
      if (!list.children.length) list.append(el('p', '', '該当する都道府県がありません。'));
    };
    search.addEventListener('input', draw);
    draw();
    if (total) page.append(sourceBox(data, total));
  }).catch(() => {
    status.textContent = '実データの読み込みに失敗しました（未取得）。';
  });
}

function renderBookmarks(): void {
  const page = el('section', '');
  page.append(el('h1', '', 'ブックマーク・調査メモ'), notice(),
    el('p', '', 'ブックマークはこのブラウザ内にのみ保存されます。'));
  const key = 'japan-tourism-economy:bookmarks';
  let items = loadBookmarks();
  const card = el('div', 'card');
  const draw = () => {
    card.replaceChildren();
    if (!items.length) card.append(el('p', '', 'ブックマークはまだありません。'));
    for (const item of items) {
      const row = el('div', 'row task-row');
      const del = el('button', 'button secondary', '削除');
      del.type = 'button';
      del.addEventListener('click', () => {
        if (!window.confirm(`「${item.title}」を削除しますか？`)) return;
        items = items.filter((x) => x !== item);
        localStorage.setItem(key, JSON.stringify(items));
        draw();
      });
      row.append(el('span', '', `${item.title}／種類：${item.kind}／メモ：${item.note || '未入力'}`), del);
      card.append(row);
    }
  };
  draw();
  const form = el('form', 'form');
  const title = el('input', 'input'); title.required = true; title.placeholder = '地域・指標の名称';
  const kind = el('select', 'input');
  for (const k of ['地域', '観光消費', '宿泊需要', '観光産業', 'インバウンド', 'その他']) {
    const opt = el('option', '', k); opt.value = k; kind.append(opt);
  }
  const note = el('input', 'input'); note.placeholder = 'メモ・公式URL';
  const add = el('button', 'button', '保存する'); add.type = 'submit';
  form.append(title, kind, note, add);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    items.unshift({ title: title.value.trim(), kind: kind.value, note: note.value.trim() });
    localStorage.setItem(key, JSON.stringify(items));
    draw();
    form.reset();
  });
  page.append(card, form);
  root.replaceChildren(page);
}

function renderAi(): void {
  const page = el('section', '');
  page.append(el('h1', '', 'AI観光経済相談'), notice(),
    el('p', '', 'AIは政策効果や事業成功を保証しません。予測には前提条件と信頼度を表示します。実データの確認は「実データ」ページの公表統計を使ってください。'));
  const form = el('form', 'form');
  const input = el('input', 'input');
  input.required = true;
  input.placeholder = '相談を入力（例：宿泊需要が増加している地域は？）';
  input.setAttribute('aria-label', '観光経済の相談');
  const button = el('button', 'button', '案内文を作成'); button.type = 'submit';
  const result = el('div', 'card');
  result.append(el('p', '', '相談を入力すると、確認項目の整理と、ブラウザ版AIへ貼り付けるための指示文を作成します。'));
  form.append(input, button);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const q = input.value.trim();
    result.replaceChildren(
      el('h3', '', '確認項目の整理（AI参考・未確認）'),
      el('p', '', `相談内容：${q}`),
      el('p', '', '確認すること：対象地域、対象期間、統計の出典と集計方法、実測・推計・予測の区分、国内・外国人区分、更新日。'),
      el('p', 'meta', '以下の指示文をブラウザ版AIに貼り付けると、分析の補助に使えます。出典のない数値を生成させないでください。'),
      el('p', '', `次の観光経済に関する相談について、確認項目と分析の整理だけを行ってください。出典のない数値を生成せず、データがない場合は分析不能と明示してください。相談：${q}`),
    );
  });
  page.append(form, result);
  root.replaceChildren(page);
}

const RELATED = [
  { name: 'JAPAN TRAVEL MAP', url: 'https://japan-travel-map-eny.pages.dev/', note: '日本全国の観光スポット・季節の見頃・旅行コース。観光経済の需要側（どこへ行くか）を補います。' },
  { name: 'JAPAN FUTURE LAB', url: 'https://japan-future-lab.pages.dev/', note: '日本全国の社会問題・地域課題・統計データの可視化。人口や地域課題と観光経済を合わせて見る入口です。' },
];
function relatedCards(): HTMLElement {
  const wrap = el('section', '');
  wrap.append(el('h2', '', '関連プラットフォーム連携'));
  const grid = el('div', 'card-grid');
  for (const r of RELATED) {
    const card = el('article', 'card');
    const link = el('a', 'button secondary', '開く');
    link.href = r.url; link.target = '_blank'; link.rel = 'noopener noreferrer';
    card.append(el('h3', '', r.name), el('p', '', r.note), link);
    grid.append(card);
  }
  wrap.append(grid);
  return wrap;
}

function renderSources(): void {
  const page = el('section', '');
  page.append(el('h1', '', 'データソース・更新状況'), notice(),
    el('p', '', '統計ダッシュボード（e-Stat）の観光分野の全指標と、宿泊業・飲食サービス業および生活関連サービス業・娯楽業の産業指標、JR・民鉄・航空・旅客船・バス・乗用車の旅客輸送人員を、公共データ利用規約（第1.0版）PDL1.0に基づき出典を表示して組み込んでいます。観光庁の旅行消費額（2025年年間値と2026年7～9月期1次速報）とJNTOの訪日外客数は公式ページで確認した主要値を出典付きで掲載しています。JNTOの国籍・月別詳細データはデータベースの無断配布が禁じられているため転載せず公式ページへ案内します。無断スクレイピングはしません。'),
    officialCards(), sourceCards(), relatedCards());
  root.replaceChildren(page);
}

function renderAbout(): void {
  const page = el('section', '');
  page.append(el('h1', '', '運用方針'),
    el('p', 'lead', '開発・運用は完全無料です。有料API・従量課金・自動アップグレード・自動チャージは禁止し、無料枠を超えた場合は処理を停止します。'),
    el('p', '', '企業の非公開売上や宿泊施設の非公開予約情報を収集しません。'),
    el('p', '', '需要予測は保証値ではなく推計として扱い、経済波及効果は観光庁公式ページ（2026年9月2日更新）で日本人・訪日外国人の旅行消費による波及効果を算出・公表していることを確認済みです。数値が画像形式のため本サイトへは未転記で、公式ページへのリンクをデータソースに掲載します。'),
    el('p', '', '組み込み済みデータは公表統計値です。宿泊旅行統計調査の数値は回収票に基づく推計を含み、速報・暫定の期間は「暫定」と表示します。前期比は公表値から算出した参考値として区別します。'));
  root.replaceChildren(page);
}

// ---- 観光経済力指数・全国マップ・需要見通し（2026-12-20追加） ----
// いずれも組み込み済みの公表統計から算出した参考値であり、公式指標・保証値ではない。
const TILE_POS: Record<string, [number, number]> = {
  '北海道':[13,0],'青森県':[13,1],'岩手県':[13,2],'宮城県':[13,3],'秋田県':[12,2],'山形県':[12,3],'福島県':[13,4],
  '茨城県':[13,5],'栃木県':[12,5],'群馬県':[11,5],'埼玉県':[12,6],'千葉県':[13,6],'東京都':[12,7],'神奈川県':[12,8],
  '新潟県':[11,4],'富山県':[10,4],'石川県':[9,4],'福井県':[9,5],'山梨県':[11,6],'長野県':[10,5],'岐阜県':[10,6],
  '静岡県':[11,7],'愛知県':[10,7],'三重県':[10,8],'滋賀県':[9,6],'京都府':[8,6],'大阪府':[8,7],'兵庫県':[7,6],
  '奈良県':[9,7],'和歌山県':[8,8],'鳥取県':[6,6],'島根県':[5,6],'岡山県':[6,7],'広島県':[5,7],'山口県':[4,7],
  '徳島県':[7,9],'香川県':[7,8],'愛媛県':[6,8],'高知県':[6,9],'福岡県':[3,7],'佐賀県':[2,7],'長崎県':[2,8],
  '熊本県':[3,8],'大分県':[4,8],'宮崎県':[4,9],'鹿児島県':[3,9],'沖縄県':[2,10],
};

function valueAt(ind: Indicator, regionIdx: number, time: string): number | null {
  const i = ind.times.indexOf(time);
  if (i < 0) return null;
  return ind.series[String(regionIdx)]?.[i] ?? null;
}

const INDEX_COMPONENTS: Array<{ code: string; label: string; log: boolean }> = [
  { code: '1003010201000010000', label: '延べ宿泊者数（総数）', log: true },
  { code: '1003010201000110000', label: '延べ宿泊者数（外国人）', log: true },
  { code: '1003010103000020020', label: '客室稼働率', log: false },
  { code: '1003010102000010010', label: '旅館営業施設客室数', log: true },
];

function renderIndex(): void {
  const page = el('section', '');
  page.append(el('h1', '', '観光経済力指数（参考算出）'), notice(),
    el('p', '', '公表統計4指標（延べ宿泊者数・総数／同・外国人／客室稼働率／旅館営業施設客室数）を同じ年でそろえ、各指標を都道府県の最小値=0・最大値=100として換算し（人数・客室数は大都市への集中を和らげるため対数換算）、単純平均した参考指数です。公式指標ではなく、観光消費額や地域に残る利益を表すものではありません。構成指標が欠ける都道府県は分析不能として除外します。'));
  const status = el('p', 'meta', '実データを読み込んでいます…');
  page.append(status);
  root.replaceChildren(page);
  loadData().then((data) => {
    status.remove();
    const inds = INDEX_COMPONENTS.map((c) => data.annual.find((ind) => ind.code === c.code));
    if (inds.some((ind) => !ind)) { page.append(el('p', '', '構成指標が未取得のため分析不能です。')); return; }
    const list = inds as Indicator[];
    const years = (list[0] as Indicator).times.filter((t) => list.every((ind) => ind.times.includes(t))).reverse();
    const yearSelect = el('select', 'input inline-input');
    yearSelect.setAttribute('aria-label', '指数の対象年');
    for (const y of years) { const o = el('option', '', y); o.value = y; yearSelect.append(o); }
    const controls = el('div', 'card'); const row = el('div', 'row');
    row.append(el('label', '', '対象年：'), yearSelect); controls.append(row);
    const wrap = el('div', '');
    page.append(controls, wrap);
    const draw = () => {
      wrap.replaceChildren();
      const year = yearSelect.value;
      const ranges = list.map((ind, ci) => {
        const vals = PREFECTURES.map((_, i) => valueAt(ind, i + 1, year)).filter((v): v is number => v !== null && v > 0)
          .map((v) => INDEX_COMPONENTS[ci]?.log ? Math.log10(v) : v);
        return vals.length ? { min: Math.min(...vals), max: Math.max(...vals) } : null;
      });
      const rows = PREFECTURES.map((pref, i) => {
        const scores: Array<number | null> = list.map((ind, ci) => {
          const v = valueAt(ind, i + 1, year); const range = ranges[ci];
          if (v === null || v <= 0 || !range || range.max <= range.min) return null;
          const x = INDEX_COMPONENTS[ci]?.log ? Math.log10(v) : v;
          return ((x - range.min) / (range.max - range.min)) * 100;
        });
        const index = scores.every((x) => x !== null)
          ? scores.reduce((a, b) => a + (b as number), 0) / scores.length : null;
        return { pref, scores, index };
      }).sort((a, b) => (b.index ?? -Infinity) - (a.index ?? -Infinity));
      wrap.append(el('h2', '', `指数ランキング（${year}・算出値）`));
      const table = el('table', 'data-table');
      const head = el('tr', '');
      for (const label of ['順位', '都道府県', '指数（算出）', ...INDEX_COMPONENTS.map((c) => `${c.label}スコア`)]) head.append(el('th', '', label));
      table.append(head);
      rows.forEach((r, rank) => {
        const tr = el('tr', '');
        tr.append(el('td', '', r.index === null ? '—' : String(rank + 1)), el('td', '', r.pref),
          el('td', '', r.index === null ? '分析不能' : r.index.toFixed(1)));
        for (const sc of r.scores) tr.append(el('td', '', sc === null ? '未取得' : sc.toFixed(1)));
        table.append(tr);
      });
      const scroll = el('div', 'table-scroll'); scroll.append(table);
      wrap.append(scroll, el('p', 'meta', `算出方法：各構成指標を最小値=0・最大値=100に換算（人数・客室数は対数換算）し単純平均。重み付けは行っていません。出典：統計ダッシュボード（原統計は各指標の出典欄参照）／取得日：${data.meta.fetchedAt}／区分：公表値からの算出（推計・参考）`));
      for (const ind of list) wrap.append(sourceBox(data, ind));
    };
    yearSelect.addEventListener('change', draw);
    draw();
  }).catch(() => { status.textContent = '実データの読み込みに失敗しました（未取得）。'; });
}

function renderMap(): void {
  const page = el('section', '');
  page.append(el('h1', '', '全国観光経済マップ（タイルマップ）'), notice(),
    el('p', '', '47都道府県を同じ大きさのタイルで並べた概略図です。面積・距離・正確な位置関係は表しません。色の濃さは選択した指標の値（対数換算で正規化）を表し、タイルを選ぶと値と順位を表示します。'));
  const status = el('p', 'meta', '実データを読み込んでいます…');
  page.append(status);
  root.replaceChildren(page);
  loadData().then((data) => {
    status.remove();
    const annual = data.annual;
    const indSelect = el('select', 'input');
    indSelect.setAttribute('aria-label', 'マップの指標');
    for (const ind of annual) { const o = el('option', '', `${ind.name}（${ind.unit}）`); o.value = ind.code; indSelect.append(o); }
    indSelect.value = '1003010201000010000';
    const yearSelect = el('select', 'input inline-input');
    yearSelect.setAttribute('aria-label', 'マップの対象期間');
    const controls = el('div', 'card');
    const row1 = el('div', 'row'); row1.append(indSelect);
    const row2 = el('div', 'row'); row2.append(el('label', '', '対象期間：'), yearSelect);
    controls.append(row1, row2);
    const detail = el('p', 'meta', 'タイルを選ぶと詳細を表示します。');
    const map = el('div', 'tile-map');
    map.setAttribute('role', 'group'); map.setAttribute('aria-label', '都道府県タイルマップ');
    const sourceWrap = el('div', '');
    page.append(controls, detail, map, sourceWrap);
    const current = (): Indicator => annual.find((ind) => ind.code === indSelect.value) ?? (annual[0] as Indicator);
    const rebuildYears = () => {
      const ind = current();
      yearSelect.replaceChildren(...[...ind.times].reverse().map((t) => { const o = el('option', '', t); o.value = t; return o; }));
    };
    const draw = () => {
      const ind = current(); const time = yearSelect.value;
      map.replaceChildren(); sourceWrap.replaceChildren();
      const vals = PREFECTURES.map((pref, i) => ({ pref, idx: i + 1, value: valueAt(ind, i + 1, time) }));
      const present = vals.filter((v) => v.value !== null && v.value > 0).map((v) => Math.log10(v.value as number));
      const min = present.length ? Math.min(...present) : 0;
      const max = present.length ? Math.max(...present) : 1;
      const ranked = [...vals].filter((v) => v.value !== null).sort((a, b) => (b.value as number) - (a.value as number));
      for (const v of vals) {
        const [x, y] = TILE_POS[v.pref] ?? [0, 0];
        const tile = el('button', 'tile', v.pref.replace(/[都道府県]$/, ''));
        tile.type = 'button';
        tile.style.gridColumn = String(x); tile.style.gridRow = String(y + 1);
        if (v.value === null || v.value <= 0) {
          tile.classList.add('tile-missing');
          tile.title = `${v.pref}：未取得`;
        } else {
          const ratio = max > min ? (Math.log10(v.value) - min) / (max - min) : 0.5;
          tile.style.background = `hsl(217 80% ${88 - ratio * 48}%)`;
          tile.style.color = ratio > 0.55 ? '#fff' : '#17202a';
          tile.title = `${v.pref}：${fmt(v.value)}${ind.unit}`;
        }
        tile.addEventListener('click', () => {
          const rank = ranked.findIndex((r) => r.pref === v.pref);
          detail.textContent = v.value === null
            ? `${v.pref}（${time}）：未取得のため分析不能`
            : `${v.pref}（${time}）：${fmt(v.value)}${ind.unit}／47都道府県中${rank + 1}位（公表値）`;
        });
        map.append(tile);
      }
      sourceWrap.append(el('p', 'meta', `指標：${ind.name}（${ind.unit}）／${time}／色は対数換算した値の相対的な大きさです。`), sourceBox(data, ind));
    };
    indSelect.addEventListener('change', () => { rebuildYears(); draw(); });
    yearSelect.addEventListener('change', draw);
    rebuildYears(); draw();
  }).catch(() => { status.textContent = '実データの読み込みに失敗しました（未取得）。'; });
}

function renderForecast(): void {
  const page = el('section', '');
  page.append(el('h1', '', '宿泊需要の見通し材料（参考推計）'), notice(),
    el('p', '', '月次の延べ宿泊者数から前年同月比と季節性を算出し、翌月分を「前年同月の公表値×直近6か月の前年同月比の平均」で単純推計します。イベント・天候・価格・政策の影響を含まないため、予測の保証値ではありません。直近月が暫定値の場合は改定で推計も変わります。'));
  const status = el('p', 'meta', '実データを読み込んでいます…');
  page.append(status);
  root.replaceChildren(page);
  loadData().then((data) => {
    status.remove();
    const kindSelect = el('select', 'input inline-input');
    kindSelect.setAttribute('aria-label', '総数・外国人の区分');
    for (const [v, label] of [['1003010201000010000', '延べ宿泊者数（総数）'], ['1003010201000110000', '延べ宿泊者数（外国人）']] as const) {
      const o = el('option', '', label); o.value = v; kindSelect.append(o);
    }
    const regionSelect = el('select', 'input inline-input');
    regionSelect.setAttribute('aria-label', '地域を選択');
    data.regions.forEach((region, i) => { const o = el('option', '', region); o.value = String(i); regionSelect.append(o); });
    const controls = el('div', 'card'); const row = el('div', 'row');
    row.append(el('label', '', '区分：'), kindSelect, el('label', '', '地域：'), regionSelect);
    controls.append(row);
    const wrap = el('div', '');
    page.append(controls, wrap);
    const draw = () => {
      wrap.replaceChildren();
      const ind = data.monthly.find((x) => x.code === kindSelect.value);
      const regionIdx = Number(regionSelect.value);
      if (!ind) { wrap.append(el('p', '', '月次データが未取得のため分析不能です。')); return; }
      const values = ind.series[String(regionIdx)] ?? [];
      let latest = -1;
      for (let i = values.length - 1; i >= 0; i -= 1) { if (values[i] !== null && values[i] !== undefined) { latest = i; break; } }
      if (latest < 18) { wrap.append(el('p', '', 'データが不足しているため分析不能です。')); return; }
      const yoy = (i: number): number | null => {
        const cur = values[i]; const prev = values[i - 12];
        if (cur === null || cur === undefined || prev === null || prev === undefined || prev === 0) return null;
        return ((cur - prev) / Math.abs(prev)) * 100;
      };
      const recentYoy = Array.from({ length: 6 }, (_, k) => yoy(latest - k)).filter((v): v is number => v !== null);
      const baseIdx = latest + 1 - 12;
      const base = values[baseIdx];
      const cards = el('div', 'card-grid');
      const addCard = (value: string, label: string) => {
        const card = el('article', 'card stat-card');
        card.append(el('p', 'stat-value', value), el('p', 'stat-label', label)); cards.append(card);
      };
      addCard(`${fmt(values[latest])}人泊`, `最新月 ${ind.times[latest]}${isProvisional(ind, regionIdx, latest) ? '（暫定）' : ''}・${data.regions[regionIdx]}`);
      const ly = yoy(latest);
      addCard(ly === null ? '分析不能' : `${ly >= 0 ? '+' : ''}${ly.toFixed(1)}%`, '最新月の前年同月比（算出）');
      if (recentYoy.length && base !== null && base !== undefined) {
        const avg = recentYoy.reduce((a, b) => a + b, 0) / recentYoy.length;
        const est = base * (1 + avg / 100);
        const lo = base * (1 + Math.min(...recentYoy) / 100);
        const hi = base * (1 + Math.max(...recentYoy) / 100);
        addCard(`約${fmt(Math.round(est))}人泊`, `翌月の単純推計（参考・保証なし。前年同月 ${ind.times[baseIdx]} の公表値に直近6か月の前年同月比平均 ${avg >= 0 ? '+' : ''}${avg.toFixed(1)}% を適用。直近6か月の最小〜最大で約${fmt(Math.round(lo))}〜${fmt(Math.round(hi))}人泊）`);
      } else {
        addCard('分析不能', '翌月の単純推計（前年同月または直近の前年同月比が未取得）');
      }
      wrap.append(cards);
      // 季節指数：直近5年（暫定月を除く）で月別平均÷全体平均
      wrap.append(el('h2', '', '季節指数（算出・参考）'));
      const monthVals: number[][] = Array.from({ length: 12 }, () => []);
      let usedYears = new Set<string>();
      for (let i = latest; i >= 0 && usedYears.size <= 5; i -= 1) {
        if (isProvisional(ind, regionIdx, i)) continue;
        const t = ind.times[i] ?? ''; const year = t.slice(0, 4); const month = Number(t.slice(5, 7));
        if (!year || month < 1 || month > 12) continue;
        if (!usedYears.has(year) && usedYears.size >= 5) break;
        usedYears.add(year);
        const v = values[i];
        if (v !== null && v !== undefined) monthVals[month - 1]?.push(v);
      }
      const all = monthVals.flat();
      if (all.length >= 24) {
        const overall = all.reduce((a, b) => a + b, 0) / all.length;
        const table = el('table', 'data-table');
        const head = el('tr', '');
        for (const label of ['月', '季節指数（全体平均=100）', '使った年数']) head.append(el('th', '', label));
        table.append(head);
        monthVals.forEach((vals, m) => {
          const tr = el('tr', '');
          const idx = vals.length ? (vals.reduce((a, b) => a + b, 0) / vals.length / overall) * 100 : null;
          tr.append(el('td', '', `${m + 1}月`), el('td', '', idx === null ? '未取得' : idx.toFixed(1)), el('td', '', String(vals.length)));
          table.append(tr);
        });
        const scroll = el('div', 'table-scroll'); scroll.append(table);
        wrap.append(scroll, el('p', 'meta', `対象年：${[...usedYears].sort().join('、')}（暫定月を除く直近5年）。感染症流行期など特殊な年を含む場合は季節性が歪むため、単年・短期の判断には使わないでください。`));
      } else {
        wrap.append(el('p', '', '季節指数はデータ不足のため分析不能です。'));
      }
      // 直近18か月の前年同月比
      wrap.append(el('h2', '', '直近18か月の推移（公表値と前年同月比）'));
      const table = el('table', 'data-table');
      const head = el('tr', '');
      for (const label of ['期間', '値（人泊）', '前年同月比（算出）', '区分']) head.append(el('th', '', label));
      table.append(head);
      for (let i = latest; i > latest - 18 && i >= 0; i -= 1) {
        const v = values[i] ?? null; const y = yoy(i);
        const tr = el('tr', '');
        tr.append(el('td', '', ind.times[i] ?? ''), el('td', '', fmt(v)),
          el('td', '', y === null ? '—' : `${y >= 0 ? '+' : ''}${y.toFixed(1)}%`),
          el('td', '', v === null ? '未取得' : (isProvisional(ind, regionIdx, i) ? '暫定' : '公表値')));
        table.append(tr);
      }
      const scroll = el('div', 'table-scroll'); scroll.append(table);
      wrap.append(scroll, sourceBox(data, ind));
    };
    kindSelect.addEventListener('change', draw);
    regionSelect.addEventListener('change', draw);
    draw();
  }).catch(() => { status.textContent = '実データの読み込みに失敗しました（未取得）。'; });
}


// ---- 都道府県比較・イベント経済分析（2026-12-22追加） ----
function renderCompare(): void {
  const page = el('section', '');
  page.append(el('h1', '', '都道府県比較（公表値）'), notice(),
    el('p', '', '2つの都道府県を選び、収録中の年次指標すべてについて、両県とも公表値がある最新の期間で並べて比較します。差と倍率は公表値からの算出（参考）です。指標ごとに最新期間が異なるため、期間欄を必ず確認してください。率（%）の指標では差をポイントで表示し、倍率は表示しません。'));
  const status = el('p', 'meta', '実データを読み込んでいます…');
  page.append(status);
  root.replaceChildren(page);
  loadData().then((data) => {
    status.remove();
    const mkSelect = (label: string, initial: string) => {
      const sel = el('select', 'input inline-input');
      sel.setAttribute('aria-label', label);
      PREFECTURES.forEach((pref, i) => { const o = el('option', '', pref); o.value = String(i + 1); sel.append(o); });
      sel.value = initial;
      return sel;
    };
    const selA = mkSelect('比較する都道府県A', '13'); // 東京都
    const selB = mkSelect('比較する都道府県B', '27'); // 大阪府
    const controls = el('div', 'card'); const row = el('div', 'row');
    row.append(el('label', '', '都道府県A：'), selA, el('label', '', '都道府県B：'), selB);
    controls.append(row);
    const wrap = el('div', '');
    page.append(controls, wrap);
    const draw = () => {
      wrap.replaceChildren();
      const aIdx = Number(selA.value); const bIdx = Number(selB.value);
      const aName = data.regions[aIdx] ?? ''; const bName = data.regions[bIdx] ?? '';
      if (aIdx === bIdx) { wrap.append(el('p', '', '同じ都道府県が選ばれています。異なる2県を選んでください。')); return; }
      const rows = data.annual.map((ind) => {
        let found: { time: string; a: number; b: number } | null = null;
        for (let i = ind.times.length - 1; i >= 0; i -= 1) {
          const a = ind.series[String(aIdx)]?.[i]; const b = ind.series[String(bIdx)]?.[i];
          if (a !== null && a !== undefined && b !== null && b !== undefined) { found = { time: ind.times[i] ?? '', a, b }; break; }
        }
        return { ind, found };
      });
      const usable = rows.filter((r) => r.found);
      wrap.append(el('h2', '', `${aName} と ${bName} の比較（比較可能な指標 ${usable.length}件／全${rows.length}件）`));
      const table = el('table', 'data-table');
      const head = el('tr', '');
      for (const label of ['指標', '期間', `${aName}`, `${bName}`, '差（A−B・算出）', '倍率 A/B（算出）']) head.append(el('th', '', label));
      table.append(head);
      for (const { ind, found } of rows) {
        const tr = el('tr', '');
        if (!found) {
          tr.append(el('td', '', `${ind.name}（${ind.unit}）`), el('td', '', '—'),
            el('td', '', '未取得'), el('td', '', '未取得'), el('td', '', '分析不能'), el('td', '', '分析不能'));
        } else {
          const isRate = ind.unit.includes('%') || ind.unit.includes('％');
          tr.append(el('td', '', `${ind.name}（${ind.unit}）`), el('td', '', found.time),
            el('td', '', fmt(found.a)), el('td', '', fmt(found.b)),
            el('td', '', `${fmt(Math.round((found.a - found.b) * 100) / 100)}${isRate ? 'ポイント' : ''}`),
            el('td', '', isRate || found.b === 0 ? '—' : `${(found.a / found.b).toFixed(2)}倍`));
        }
        table.append(tr);
      }
      const scroll = el('div', 'table-scroll'); scroll.append(table);
      const csvBtn = el('button', 'button secondary', '比較表を出典付きCSVで保存');
      csvBtn.addEventListener('click', () => {
        const csvRows: string[][] = [
          ['比較', `${aName} と ${bName}`], ['出典', data.meta.source], ['取得日', data.meta.fetchedAt],
          ['利用条件', data.meta.license],
          ['注記', '各指標で両県とも公表値がある最新の期間を使用。差・倍率は公表値からの算出（参考）。'],
          [], ['指標', '単位', '原統計', '期間', aName, bName, '差（A-B・算出）', '倍率A/B（算出）'],
        ];
        for (const { ind, found } of rows) {
          if (!found) { csvRows.push([ind.name, ind.unit, ind.stat, '', '未取得', '未取得', '分析不能', '分析不能']); continue; }
          const isRate = ind.unit.includes('%') || ind.unit.includes('％');
          csvRows.push([ind.name, ind.unit, ind.stat, found.time, String(found.a), String(found.b),
            String(Math.round((found.a - found.b) * 100) / 100),
            isRate || found.b === 0 ? '—' : (found.a / found.b).toFixed(2)]);
        }
        downloadCsv(`tourism-compare-${aName}-${bName}.csv`, csvRows);
      });
      wrap.append(scroll, el('p', 'meta', `出典：${data.meta.source}／取得日：${data.meta.fetchedAt}／区分：公表値と、その算出（差・倍率）。人口規模の違いを調整していないため、規模の大小と観光の強さは分けて読んでください。`), csvBtn);
    };
    selA.addEventListener('change', draw);
    selB.addEventListener('change', draw);
    draw();
  }).catch(() => { status.textContent = '実データの読み込みに失敗しました（未取得）。'; });
}

function renderEvent(): void {
  const page = el('section', '');
  page.append(el('h1', '', 'イベント経済分析（前提入力型・試算）'), notice(),
    el('p', '', 'イベントの直接支出は、来場者数と1人当たり支出という前提がなければ算出できません。このページでは前提を入力した場合だけ単純な掛け算で試算し、前提は利用者の入力値として明示します。産業連関表などの根拠なしに経済波及効果（二次波及・雇用誘発）を推計することは分析不能として表示し、数値を生成しません。観光庁が公表する経済波及効果は公式ページで確認してください。'));
  const card = el('div', 'card');
  const mkInput = (label: string, placeholder: string) => {
    const wrapEl = el('div', 'row');
    const input = el('input', 'input inline-input');
    input.type = 'number'; input.min = '0'; input.placeholder = placeholder;
    input.setAttribute('aria-label', label);
    wrapEl.append(el('label', '', label), input);
    card.append(wrapEl);
    return input;
  };
  const attendees = mkInput('来場者数（人・前提入力）', '未入力');
  const spend = mkInput('1人当たり支出（円・前提入力）', '未入力');
  const lodgingShare = mkInput('うち宿泊する割合（%・前提入力）', '未入力');
  const nights = mkInput('平均宿泊数（泊・前提入力）', '未入力');
  const result = el('div', '');
  const draw = () => {
    result.replaceChildren();
    const n = Number(attendees.value); const s = Number(spend.value);
    if (!attendees.value || !spend.value || !(n >= 0) || !(s >= 0)) {
      result.append(el('p', '', '来場者数と1人当たり支出が未入力のため、直接支出は分析不能です。前提を入力すると試算します（このサイトが前提値を推測することはありません）。'));
    } else {
      const direct = n * s;
      const grid = el('div', 'card-grid');
      const addCard = (value: string, label: string) => {
        const c = el('article', 'card stat-card');
        c.append(el('p', 'stat-value', value), el('p', 'stat-label', label)); grid.append(c);
      };
      addCard(`${fmt(direct)}円`, `直接支出の試算（来場者数 ${fmt(n)}人 × 1人当たり ${fmt(s)}円。前提は利用者入力・推計）`);
      addCard(`${fmt(Math.round(direct * 0.8))}〜${fmt(Math.round(direct * 1.2))}円`, '感度：来場者数が前提の±20%だった場合の直接支出の幅（試算）');
      const share = Number(lodgingShare.value); const stay = Number(nights.value);
      if (lodgingShare.value && nights.value && share >= 0 && share <= 100 && stay >= 0) {
        addCard(`約${fmt(Math.round(n * (share / 100) * stay))}人泊`, `宿泊需要の試算（来場者数 × 宿泊割合 ${share}% × 平均 ${stay}泊。前提は利用者入力・推計）`);
      } else {
        addCard('分析不能', '宿泊需要の試算（宿泊割合と平均宿泊数が未入力）');
      }
      result.append(grid);
    }
    result.append(el('p', 'meta', '経済波及効果（二次波及・付加価値誘発・雇用誘発）：分析不能。算出には地域産業連関表と支出内訳（宿泊・飲食・交通・物販の区分、地域内調達率）が必要で、本サイトはその根拠データを持っていません。観光庁「経済波及効果」の公式公表（データソースページにリンク）を確認してください。直接支出をそのまま地域の利益や地域内に残る金額とみなさないでください。'));
  };
  for (const input of [attendees, spend, lodgingShare, nights]) input.addEventListener('input', draw);
  draw();
  page.append(card, result);
  root.replaceChildren(page);
}


// ---- 分布・集中度／外国人宿泊比率／収録状況（2026-12-23追加） ----
// いずれも組み込み済みの公表統計からの算出（参考）であり、新規の外部取得はない。
function percentile(sorted: number[], q: number): number | null {
  if (!sorted.length) return null;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  const next = sorted[base + 1];
  return next === undefined ? (sorted[base] as number) : (sorted[base] as number) + rest * (next - (sorted[base] as number));
}

function renderDistribution(): void {
  const page = el('section', '');
  page.append(el('h1', '', '分布・集中度分析（算出・参考）'), notice(),
    el('p', '', '年次指標と期間を選ぶと、47都道府県の公表値の分布（中央値・四分位・最大／最小）と、上位都道府県への集中度を算出します。集中度の分母は47都道府県の公表値の合計であり、全国値とは丸めや未配分等で一致しない場合があります。率（%）の指標や負の値を含む指標では、シェアと集中度は分析不能として表示しません。'));
  const status = el('p', 'meta', '実データを読み込んでいます…');
  page.append(status);
  root.replaceChildren(page);
  loadData().then((data) => {
    status.remove();
    const indSelect = el('select', 'input');
    indSelect.setAttribute('aria-label', '分布を見る指標');
    for (const ind of data.annual) { const o = el('option', '', `${ind.name}（${ind.unit}／${ind.group}）`); o.value = ind.code; indSelect.append(o); }
    indSelect.value = '1003010201000010000';
    const periodSelect = el('select', 'input inline-input');
    periodSelect.setAttribute('aria-label', '分布の対象期間');
    const controls = el('div', 'card');
    const row1 = el('div', 'row'); row1.append(indSelect);
    const row2 = el('div', 'row'); row2.append(el('label', '', '対象期間：'), periodSelect);
    controls.append(row1, row2);
    const wrap = el('div', '');
    page.append(controls, wrap);
    const current = (): Indicator => data.annual.find((ind) => ind.code === indSelect.value) ?? (data.annual[0] as Indicator);
    const rebuildPeriods = () => {
      const ind = current();
      periodSelect.replaceChildren(...[...ind.times].reverse().map((t) => { const o = el('option', '', t); o.value = t; return o; }));
    };
    const draw = () => {
      wrap.replaceChildren();
      const ind = current(); const time = periodSelect.value;
      const vals = PREFECTURES.map((pref, i) => ({ pref, value: valueAt(ind, i + 1, time) }))
        .filter((v): v is { pref: string; value: number } => v.value !== null)
        .sort((a, b) => b.value - a.value);
      if (vals.length < 2) { wrap.append(el('p', '', '公表値のある都道府県が不足しているため分析不能です。')); return; }
      const sortedAsc = vals.map((v) => v.value).sort((a, b) => a - b);
      const median = percentile(sortedAsc, 0.5);
      const q1 = percentile(sortedAsc, 0.25);
      const q3 = percentile(sortedAsc, 0.75);
      const max = vals[0] as { pref: string; value: number };
      const min = vals[vals.length - 1] as { pref: string; value: number };
      const isRate = ind.unit.includes('%') || ind.unit.includes('％');
      const canShare = !isRate && vals.every((v) => v.value >= 0);
      const sum = vals.reduce((a, v) => a + v.value, 0);
      const topShare = (n: number) => canShare && sum > 0
        ? `${((vals.slice(0, n).reduce((a, v) => a + v.value, 0) / sum) * 100).toFixed(1)}%` : '分析不能';
      const hhi = canShare && sum > 0
        ? Math.round(vals.reduce((a, v) => a + ((v.value / sum) * 100) ** 2, 0)) : null;
      const cards = el('div', 'card-grid');
      const addCard = (value: string, label: string) => {
        const c = el('article', 'card stat-card');
        c.append(el('p', 'stat-value', value), el('p', 'stat-label', label)); cards.append(c);
      };
      addCard(`${vals.length}県`, `公表値のある都道府県数（${time}・全47都道府県中）`);
      addCard(median === null ? '分析不能' : `${fmt(Math.round(median * 100) / 100)}${ind.unit}`, '中央値（算出）');
      addCard(q1 === null || q3 === null ? '分析不能' : `${fmt(Math.round(q1 * 100) / 100)}〜${fmt(Math.round(q3 * 100) / 100)}${ind.unit}`, '第1四分位〜第3四分位（算出）');
      addCard(min.value > 0 ? `${(max.value / min.value).toFixed(1)}倍` : '分析不能', `最大（${max.pref} ${fmt(max.value)}${ind.unit}）／最小（${min.pref} ${fmt(min.value)}${ind.unit}）の倍率（算出）`);
      addCard(topShare(5), '上位5都道府県のシェア（分母は47都道府県合計・算出）');
      addCard(topShare(10), '上位10都道府県のシェア（同上・算出）');
      addCard(hhi === null ? '分析不能' : fmt(hhi), '集中度HHI（各県シェア%の二乗和、理論上0〜10,000。公式の判定基準ではありません）');
      wrap.append(el('h2', '', `${ind.name}（${time}）の分布`), cards);
      const table = el('table', 'data-table');
      const head = el('tr', '');
      for (const label of ['順位', '都道府県', `値（${ind.unit}）`, '47都道府県合計に占めるシェア（算出）']) head.append(el('th', '', label));
      table.append(head);
      vals.forEach((v, rank) => {
        const tr = el('tr', '');
        tr.append(el('td', '', String(rank + 1)), el('td', '', v.pref), el('td', '', fmt(v.value)),
          el('td', '', canShare && sum > 0 ? `${((v.value / sum) * 100).toFixed(2)}%` : '分析不能'));
        table.append(tr);
      });
      const scroll = el('div', 'table-scroll'); scroll.append(table);
      const csvBtn = el('button', 'button secondary', '分布表を出典付きCSVで保存');
      csvBtn.addEventListener('click', () => {
        const rows: string[][] = [
          ['指標', ind.name], ['単位', ind.unit], ['対象期間', time], ['原統計', ind.stat],
          ['出典', data.meta.source], ['取得日', data.meta.fetchedAt], ['利用条件', data.meta.license],
          ['注記', '中央値・四分位・シェア・HHIは公表値からの算出（参考）。シェアの分母は47都道府県の公表値合計で、全国値とは一致しない場合がある。率の指標ではシェアは分析不能。'],
          [], ['順位', '都道府県', `値（${ind.unit}）`, 'シェア（算出）'],
          ...vals.map((v, rank) => [String(rank + 1), v.pref, String(v.value),
            canShare && sum > 0 ? `${((v.value / sum) * 100).toFixed(2)}%` : '分析不能']),
        ];
        downloadCsv(`tourism-distribution-${time}.csv`, rows);
      });
      wrap.append(scroll, el('p', 'meta', `出典：${data.meta.source}（原統計：${ind.stat}）／取得日：${data.meta.fetchedAt}／区分：公表値と、その算出（分布・集中度）。集中度が高いこと自体は良し悪しを表しません。`), csvBtn, sourceBox(data, ind));
    };
    indSelect.addEventListener('change', () => { rebuildPeriods(); draw(); });
    periodSelect.addEventListener('change', draw);
    rebuildPeriods(); draw();
  }).catch(() => { status.textContent = '実データの読み込みに失敗しました（未取得）。'; });
}

function renderForeignShare(): void {
  const page = el('section', '');
  page.append(el('h1', '', '外国人宿泊比率（算出・参考）'), notice(),
    el('p', '', '延べ宿泊者数（総数）に占める延べ宿泊者数（外国人）の割合を、同じ年の公表値から都道府県別に算出します。人泊ベースの割合であり、宿泊した人数の割合や観光消費額の割合ではありません。前年との差はポイントで表示します。'));
  const status = el('p', 'meta', '実データを読み込んでいます…');
  page.append(status);
  root.replaceChildren(page);
  loadData().then((data) => {
    status.remove();
    const total = data.annual.find((ind) => ind.code === '1003010201000010000');
    const foreign = data.annual.find((ind) => ind.code === '1003010201000110000');
    if (!total || !foreign) { page.append(el('p', '', '構成指標が未取得のため分析不能です。')); return; }
    const years = total.times.filter((t) => foreign.times.includes(t)).reverse();
    const yearSelect = el('select', 'input inline-input');
    yearSelect.setAttribute('aria-label', '外国人宿泊比率の対象年');
    for (const y of years) { const o = el('option', '', y); o.value = y; yearSelect.append(o); }
    const controls = el('div', 'card'); const row = el('div', 'row');
    row.append(el('label', '', '対象年：'), yearSelect); controls.append(row);
    const wrap = el('div', '');
    page.append(controls, wrap);
    const ratio = (regionIdx: number, time: string): number | null => {
      const t = valueAt(total, regionIdx, time);
      const f = valueAt(foreign, regionIdx, time);
      if (t === null || f === null || t <= 0) return null;
      return (f / t) * 100;
    };
    const draw = () => {
      wrap.replaceChildren();
      const year = yearSelect.value;
      const yearIdx = years.indexOf(year);
      const prevYear = years[yearIdx + 1] ?? '';
      const national = ratio(0, year);
      const rows = PREFECTURES.map((pref, i) => {
        const r = ratio(i + 1, year);
        const prev = prevYear ? ratio(i + 1, prevYear) : null;
        return { pref, ratio: r, diff: r !== null && prev !== null ? r - prev : null,
          totalVal: valueAt(total, i + 1, year), foreignVal: valueAt(foreign, i + 1, year) };
      }).sort((a, b) => (b.ratio ?? -Infinity) - (a.ratio ?? -Infinity));
      wrap.append(el('h2', '', `外国人宿泊比率ランキング（${year}・算出値）`),
        el('p', 'meta', national === null ? '全国の比率は未取得のため分析不能です。'
          : `全国：${national.toFixed(1)}%（延べ宿泊者数 総数 ${fmt(valueAt(total, 0, year))}人泊、うち外国人 ${fmt(valueAt(foreign, 0, year))}人泊、公表値からの算出）`));
      const table = el('table', 'data-table');
      const head = el('tr', '');
      for (const label of ['順位', '都道府県', '外国人宿泊比率（算出）', prevYear ? `前年差（${prevYear}比・ポイント）` : '前年差', '延べ宿泊者数・総数（人泊）', 'うち外国人（人泊）']) head.append(el('th', '', label));
      table.append(head);
      rows.forEach((r, rank) => {
        const tr = el('tr', '');
        tr.append(el('td', '', r.ratio === null ? '—' : String(rank + 1)), el('td', '', r.pref),
          el('td', '', r.ratio === null ? '分析不能' : `${r.ratio.toFixed(1)}%`),
          el('td', '', r.diff === null ? '—' : `${r.diff >= 0 ? '+' : ''}${r.diff.toFixed(1)}`),
          el('td', '', fmt(r.totalVal)), el('td', '', fmt(r.foreignVal)));
        table.append(tr);
      });
      const scroll = el('div', 'table-scroll'); scroll.append(table);
      const csvBtn = el('button', 'button secondary', '比率表を出典付きCSVで保存');
      csvBtn.addEventListener('click', () => {
        const csvRows: string[][] = [
          ['指標', '外国人宿泊比率（延べ宿泊者数・外国人 ÷ 同・総数）'], ['対象年', year],
          ['出典', data.meta.source], ['取得日', data.meta.fetchedAt], ['利用条件', data.meta.license],
          ['注記', '人泊ベースの算出（参考）。人数や観光消費額の割合ではない。'],
          [], ['順位', '都道府県', '外国人宿泊比率%（算出）', '前年差ポイント（算出）', '総数（人泊）', '外国人（人泊）'],
          ...rows.map((r, rank) => [r.ratio === null ? '—' : String(rank + 1), r.pref,
            r.ratio === null ? '分析不能' : r.ratio.toFixed(2),
            r.diff === null ? '—' : r.diff.toFixed(2),
            r.totalVal === null ? '未取得' : String(r.totalVal),
            r.foreignVal === null ? '未取得' : String(r.foreignVal)]),
        ];
        downloadCsv(`tourism-foreign-share-${year}.csv`, csvRows);
      });
      wrap.append(scroll, el('p', 'meta', `出典：${data.meta.source}（原統計：宿泊旅行統計調査）／取得日：${data.meta.fetchedAt}／区分：公表値からの算出（参考）。比率の高さは外国人需要の規模そのものではないため、総数・外国人数の実数と合わせて読んでください。`), csvBtn, sourceBox(data, total));
    };
    yearSelect.addEventListener('change', draw);
    draw();
  }).catch(() => { status.textContent = '実データの読み込みに失敗しました（未取得）。'; });
}

function renderCatalog(): void {
  const page = el('section', '');
  page.append(el('h1', '', '収録状況・データ鮮度'), notice(),
    el('p', '', '収録中の全指標について、収録期間・最新期間・最新期間に公表値のある都道府県数・暫定の地域数を表示します。指標によって最新期間が大きく異なるため、分析の前に鮮度を確認してください。古い指標は原統計の公表が止まっている場合があり、最新値として扱わないでください。'));
  const status = el('p', 'meta', '実データを読み込んでいます…');
  page.append(status);
  root.replaceChildren(page);
  loadData().then((data) => {
    status.remove();
    const search = el('input', 'input');
    search.placeholder = '指標名・分野・原統計で検索';
    search.setAttribute('aria-label', '収録指標を検索');
    const summary = el('p', 'meta');
    const wrap = el('div', '');
    page.append(search, summary, wrap);
    const all = [...data.annual.map((ind) => ({ ind, cycle: '年次' })),
      ...data.monthly.map((ind) => ({ ind, cycle: '月次' }))];
    const coverage = (ind: Indicator) => {
      const lastIdx = ind.times.length - 1;
      let prefCount = 0; let provisionalCount = 0;
      for (let i = 1; i <= 47; i += 1) {
        const v = ind.series[String(i)]?.[lastIdx];
        if (v !== null && v !== undefined) prefCount += 1;
        if (isProvisional(ind, i, lastIdx)) provisionalCount += 1;
      }
      const national = ind.series['0']?.[lastIdx];
      return { last: ind.times[lastIdx] ?? '未確認', prefCount, provisionalCount,
        national: national !== null && national !== undefined };
    };
    const draw = () => {
      wrap.replaceChildren();
      const kw = search.value.trim();
      const rows = all.filter(({ ind }) => !kw || ind.name.includes(kw) || ind.group.includes(kw) || ind.stat.includes(kw));
      summary.textContent = `全${all.length}指標（年次${data.annual.length}・月次${data.monthly.length}）中 ${rows.length}指標を表示／全データ${data.meta.totalRecords.toLocaleString('ja-JP')}件／取得日 ${data.meta.fetchedAt}／出典 ${data.meta.source}`;
      if (!rows.length) { wrap.append(el('p', '', '該当する指標がありません（未取得）。')); return; }
      const table = el('table', 'data-table');
      const head = el('tr', '');
      for (const label of ['指標', '分野', '周期', '単位', '原統計', '収録期間', '最新期間', '最新期間の都道府県カバー', '全国値', '暫定の地域数']) head.append(el('th', '', label));
      table.append(head);
      for (const { ind, cycle } of rows) {
        const c = coverage(ind);
        const tr = el('tr', '');
        tr.append(el('td', '', ind.name), el('td', '', ind.group), el('td', '', cycle), el('td', '', ind.unit),
          el('td', '', ind.stat), el('td', '', `${ind.times[0] ?? ''}〜${c.last}`), el('td', '', c.last),
          el('td', '', `${c.prefCount}／47`), el('td', '', c.national ? 'あり' : '未取得'),
          el('td', '', String(c.provisionalCount)));
        table.append(tr);
      }
      const scroll = el('div', 'table-scroll'); scroll.append(table);
      const csvBtn = el('button', 'button secondary', '収録状況を出典付きCSVで保存');
      csvBtn.addEventListener('click', () => {
        const csvRows: string[][] = [
          ['出典', data.meta.source], ['取得日', data.meta.fetchedAt], ['利用条件', data.meta.license],
          [], ['指標', '分野', '周期', '単位', '原統計', '収録開始', '最新期間', '最新期間の都道府県カバー数', '全国値', '暫定の地域数'],
          ...rows.map(({ ind, cycle }) => { const c = coverage(ind); return [ind.name, ind.group, cycle, ind.unit, ind.stat,
            ind.times[0] ?? '', c.last, String(c.prefCount), c.national ? 'あり' : '未取得', String(c.provisionalCount)]; }),
        ];
        downloadCsv('tourism-catalog.csv', csvRows);
      });
      wrap.append(scroll, csvBtn);
    };
    search.addEventListener('input', draw);
    draw();
  }).catch(() => { status.textContent = '実データの読み込みに失敗しました（未取得）。'; });
}


function route(): void {
  const hash = location.hash;
  if (hash.startsWith('#/data')) {
    renderExplorer('実データ（観光経済統計）',
      '統計ダッシュボード（e-Stat）から取得した公表統計です。年次・月次、分野、指標名で検索・絞り込みでき、都道府県ランキングと地域別時系列を表示します。',
      { dataset: 'annual', code: '1003010201000010000' });
  } else if (hash.startsWith('#/consumption')) {
    renderExplorer('観光消費分析',
      '公式確認値：2025年日本人国内旅行消費額26兆7,845億円（前年比6.5%増、宿泊21兆7,211億円・日帰り5兆634億円、観光庁「旅行・観光消費動向調査2025年年間値（確報）」2026年4月30日更新、確認日2026-12-20、確認状態：公式情報で確認）。以下は関連する実データとして、宿泊業・飲食サービス業の売上高・売上金額・純付加価値額・県内総生産額を表示します。',
      { dataset: 'annual', group: '観光産業（宿泊・飲食）', code: '0701040201000210130' });
  } else if (hash.startsWith('#/lodging')) {
    renderExplorer('宿泊需要分析',
      '延べ宿泊者数・実宿泊者数・客室稼働率などの公表統計です。公開されていない予約数や客室単価は推測しません。',
      { dataset: 'monthly', code: '1003010201000010000' });
  } else if (hash.startsWith('#/industries')) {
    renderExplorer('観光産業分析',
      '宿泊業・飲食サービス業の事業所数・従業者数・就業者数・売上金額・純付加価値額・県内総生産額の公表統計です。',
      { dataset: 'annual', group: '観光産業（宿泊・飲食）', code: '0701020301000210130' });
  } else if (hash.startsWith('#/inbound')) {
    renderExplorer('インバウンド経済分析',
      '公式確認値：2025年訪日外国人旅行者数4,268万人（出典：JNTO「訪日外客数」、観光庁ページ2026年1月21日更新）、2025年訪日外国人旅行消費額9兆4,559億円（速報、前年比16.4%増、1人当たり旅行支出22.9万円、観光庁「インバウンド消費動向調査」2026年1月21日更新）。確認日2026-12-20、確認状態：公式情報で確認。以下は外国人延べ宿泊者数（総数・韓国・中国・台湾・米国別）の公表統計です。',
      { dataset: 'monthly', code: '1003010201000110000' });
  } else if (hash.startsWith('#/rankings')) {
    renderExplorer('観光経済ランキング',
      '指標と期間を選ぶと、47都道府県のランキング表を表示します。データの年度・集計方法・地域範囲が異なる場合は、単純比較を避けてください。',
      { dataset: 'annual', code: '1003010201000010000' });
  }
  else if (hash.startsWith('#/index')) renderIndex();
  else if (hash.startsWith('#/map')) renderMap();
  else if (hash.startsWith('#/forecast')) renderForecast();
  else if (hash.startsWith('#/compare')) renderCompare();
  else if (hash.startsWith('#/distribution')) renderDistribution();
  else if (hash.startsWith('#/foreign-share')) renderForeignShare();
  else if (hash.startsWith('#/catalog')) renderCatalog();
  else if (hash.startsWith('#/event')) renderEvent();
  else if (hash.startsWith('#/regions')) renderRegions();
  else if (hash.startsWith('#/bookmarks')) renderBookmarks();
  else if (hash.startsWith('#/ai')) renderAi();
  else if (hash.startsWith('#/sources')) renderSources();
  else if (hash.startsWith('#/about')) renderAbout();
  else renderHome();
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', route);
route();
