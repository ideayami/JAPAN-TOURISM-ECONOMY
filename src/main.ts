import './style.css';

const app = document.querySelector<HTMLDivElement>('#app');
if (!app) throw new Error('#app が見つかりません');

const PREFECTURES = ['北海道','青森県','岩手県','宮城県','秋田県','山形県','福島県','茨城県','栃木県','群馬県','埼玉県','千葉県','東京都','神奈川県','新潟県','富山県','石川県','福井県','山梨県','長野県','岐阜県','静岡県','愛知県','三重県','滋賀県','京都府','大阪府','兵庫県','奈良県','和歌山県','鳥取県','島根県','岡山県','広島県','山口県','徳島県','香川県','愛媛県','高知県','福岡県','佐賀県','長崎県','熊本県','大分県','宮崎県','鹿児島県','沖縄県'];
const CONSUMPTION = ['宿泊費','飲食費','交通費','買い物','娯楽・レジャー','文化体験','観光施設利用'];
const LODGING = ['ホテル','旅館','ビジネスホテル','リゾートホテル','民宿','ゲストハウス','キャンプ場'];
const INDUSTRIES = ['宿泊業','飲食業','旅行業','観光施設','レジャー産業','交通事業','観光バス','タクシー','レンタカー','土産物・小売'];
const INBOUND = ['国・地域別訪日旅行者','国籍別宿泊者数','地域別訪問傾向','国・地域別旅行消費','消費カテゴリー','滞在期間','インバウンド依存度'];
const RANKINGS = ['観光消費額','観光客数','1人当たり観光消費額','宿泊者数','外国人宿泊者数','観光産業規模','観光関連雇用','観光需要成長率'];

const SOURCES = [
  { name: '観光庁', url: 'https://www.mlit.go.jp/kankocho/', note: '旅行・観光消費・宿泊旅行統計' },
  { name: '日本政府観光局（JNTO）', url: 'https://www.jnto.go.jp/', note: '訪日外国人統計' },
  { name: 'e-Stat', url: 'https://www.e-stat.go.jp/', note: '人口・産業・雇用統計' },
  { name: '総務省統計局', url: 'https://www.stat.go.jp/', note: '地域経済・事業所統計' },
];

interface Bookmark { title: string; kind: string; note: string }

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

app.innerHTML = `
  <header class="site-header">
    <div class="site-header-inner">
      <a class="site-logo" href="#/">JAPAN TOURISM ECONOMY</a>
      <nav class="site-nav" aria-label="メインナビゲーション">
        <a href="#/">トップ</a>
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
    <p>開発・運用は完全無料です。出典・更新日時を表示します。</p>
  </footer>`;
const rootElement = app.querySelector<HTMLElement>('#page-root');
if (!rootElement) throw new Error('#page-root が見つかりません');
const root: HTMLElement = rootElement;

function notice(): HTMLElement {
  return el('p', 'lead', '出典のない数値を生成しません。実測値・推計値・予測値を区別し、データがない場合は分析不能と表示します。経済波及効果は根拠がある場合に限って推計します。');
}

function loadBookmarks(): Bookmark[] {
  try {
    const parsed = JSON.parse(localStorage.getItem('japan-tourism-economy:bookmarks') ?? '[]') as Bookmark[];
    return Array.isArray(parsed) ? parsed : [];
  } catch { return []; }
}

function sourceCards(): HTMLElement {
  const grid = el('div', 'card-grid');
  for (const source of SOURCES) {
    const card = el('article', 'card');
    const link = el('a', 'button secondary', '公式ページを開く');
    link.href = source.url; link.target = '_blank'; link.rel = 'noopener noreferrer';
    card.append(el('h3', '', source.name), el('p', '', source.note), el('p', 'meta', '取得状況：公式ページへのリンク（自動取得は利用条件確認後に段階実装）'), link);
    grid.append(card);
  }
  return grid;
}

function renderHome(): void {
  const page = el('section', '');
  page.append(el('h1', '', '観光が地域経済に与える影響を、見える化する'), notice());
  const grid = el('div', 'card-grid');
  const cards: Array<[string, string, string]> = [
    ['観光消費分析', '消費カテゴリーと1人当たり消費', '#/consumption'],
    ['宿泊需要分析', '宿泊者数と季節変動', '#/lodging'],
    ['観光産業分析', '事業者数・雇用・産業規模', '#/industries'],
    ['インバウンド分析', '訪日旅行者と消費動向', '#/inbound'],
    ['観光経済ランキング', '地域比較の指標', '#/rankings'],
    ['地域別観光経済情報', '47都道府県の観光経済', '#/regions'],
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
  page.append(grid);
  root.replaceChildren(page);
}

function categorySearch(title: string, lead: string, items: string[], placeholder: string): void {
  const page = el('section', '');
  page.append(el('h1', '', title), notice(), el('p', '', lead));
  const search = el('input', 'input');
  search.placeholder = placeholder;
  search.setAttribute('aria-label', placeholder);
  const list = el('div', 'card-grid');
  const sources = sourceCards();
  const draw = () => {
    list.replaceChildren();
    const q = search.value.trim();
    for (const item of items.filter((i) => !q || i.includes(q))) {
      const card = el('article', 'card');
      card.append(el('h3', '', item), el('p', '', '統計値：未取得（公式統計で確認）'),
        el('p', 'meta', '出典・対象期間・更新日：未確認。集計方法が異なる場合は単純比較しません。'));
      list.append(card);
    }
    if (!list.children.length) list.append(el('p', '', '該当する項目がありません。'));
    for (const card of Array.from(sources.children) as HTMLElement[]) {
      card.style.display = !q || (card.textContent ?? '').includes(q) ? '' : 'none';
    }
  };
  search.addEventListener('input', draw);
  draw();
  page.append(search, list, sources);
  root.replaceChildren(page);
}

function renderRegions(): void {
  const page = el('section', '');
  page.append(el('h1', '', '地域別観光経済情報'), notice(),
    el('p', '', '観光消費額をそのまま地域の利益や地域内に残る金額とみなしません。'));
  const search = el('input', 'input');
  search.placeholder = '都道府県名で検索';
  search.setAttribute('aria-label', '都道府県名で検索');
  const list = el('div', 'card-grid');
  const draw = () => {
    list.replaceChildren();
    for (const pref of PREFECTURES.filter((p) => p.includes(search.value.trim()))) {
      const card = el('article', 'card');
      card.append(el('h3', '', pref), el('p', '', '観光消費・宿泊需要情報：未取得（公式統計で確認）'));
      list.append(card);
    }
    if (!list.children.length) list.append(el('p', '', '該当する都道府県がありません。'));
  };
  search.addEventListener('input', draw);
  draw();
  page.append(search, list);
  root.replaceChildren(page);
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
    el('p', '', 'AIは政策効果や事業成功を保証しません。予測には前提条件と信頼度を表示します。'));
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
    el('p', '', '観光庁、JNTO、e-Stat、自治体の公開統計を優先して調査します。利用規約とライセンスを確認し、無断スクレイピングはしません。'),
    sourceCards());
  root.replaceChildren(page);
}

function renderAbout(): void {
  const page = el('section', '');
  page.append(el('h1', '', '運用方針'),
    el('p', 'lead', '開発・運用は完全無料です。有料API・従量課金・自動アップグレード・自動チャージは禁止し、無料枠を超えた場合は処理を停止します。'),
    el('p', '', '企業の非公開売上や宿泊施設の非公開予約情報を収集しません。'),
    el('p', '', '需要予測は保証値ではなく推計として扱い、経済波及効果は計算モデルと前提条件を公開します。'));
  root.replaceChildren(page);
}

function route(): void {
  const hash = location.hash;
  if (hash.startsWith('#/consumption')) categorySearch('観光消費分析', '旅行者1人当たり消費額や消費カテゴリー別構成を、公式統計に基づいて分析します。', CONSUMPTION, '消費で検索（例：宿泊）');
  else if (hash.startsWith('#/lodging')) categorySearch('宿泊需要分析', '公開されていない予約数や客室単価は推測値として扱わず、取得できない場合は非対応とします。', LODGING, '宿泊で検索（例：旅館）');
  else if (hash.startsWith('#/industries')) categorySearch('観光産業分析', '事業者数・従業者数・経済規模は公開統計がある場合に表示します。', INDUSTRIES, '産業で検索（例：飲食）');
  else if (hash.startsWith('#/inbound')) categorySearch('インバウンド経済分析', 'インバウンド依存度や国内旅行者との消費比較を公式統計で分析します。', INBOUND, 'インバウンドで検索（例：宿泊）');
  else if (hash.startsWith('#/rankings')) categorySearch('観光経済ランキング', 'データの年度・集計方法・地域範囲が異なる場合は、単純比較を避けます。', RANKINGS, 'ランキングで検索（例：宿泊）');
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
