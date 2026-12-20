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
      for (const label of ['順位', '都道府県', `値（${ind.unit}）`, '前期比（算出）', '区分']) head.append(el('th', '', label));
      table.append(head);
      const national = ind.series['0']?.[periodIdx];
      if (national !== null && national !== undefined) {
        const tr = el('tr', 'national-row');
        tr.append(el('td', '', '参考'), el('td', '', '全国'), el('td', '', fmt(national)),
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
          el('td', '', changeText(rowData.value, ind.series[String(rowData.idx)]?.[periodIdx - 1])),
          el('td', '', rowData.value === null ? '未取得' : (isProvisional(ind, rowData.idx, periodIdx) ? '暫定' : '公表値')),
        );
        table.append(tr);
      });
      const scroll1 = el('div', 'table-scroll'); scroll1.append(table);
      rankingWrap.append(scroll1, el('p', 'meta', '前期比は公表値からこのサイトで算出した参考値です。集計方法が変わった期間では単純比較に注意してください。'));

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

function renderSources(): void {
  const page = el('section', '');
  page.append(el('h1', '', 'データソース・更新状況'), notice(),
    el('p', '', '統計ダッシュボード（e-Stat）の観光分野の全指標と、宿泊業・飲食サービス業および生活関連サービス業・娯楽業の産業指標、JR・民鉄・航空・旅客船・バス・乗用車の旅客輸送人員を、公共データ利用規約（第1.0版）PDL1.0に基づき出典を表示して組み込んでいます。観光庁の旅行消費額（2025年年間値と2026年7～9月期1次速報）とJNTOの訪日外客数は公式ページで確認した主要値を出典付きで掲載しています。JNTOの国籍・月別詳細データはデータベースの無断配布が禁じられているため転載せず公式ページへ案内します。無断スクレイピングはしません。'),
    officialCards(), sourceCards());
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
