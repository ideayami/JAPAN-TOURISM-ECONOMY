#!/usr/bin/env python3
"""統計ダッシュボード（e-Stat）WebAPIから観光経済関連の実データを取得し、
静的JSON（public/data/ 配下に分割）を生成する。

出典：統計ダッシュボード（https://dashboard.e-stat.go.jp/）
利用条件：公共データ利用規約（第1.0版）PDL1.0（出典表示が必要）
APIは利用登録不要。短時間の大量アクセスを避けるため間隔を空けて取得する。
"""
import json
import time
import urllib.parse
import urllib.request
from datetime import date
from pathlib import Path

BASE = "https://dashboard.e-stat.go.jp/api/1.0/Json/"
REGIONS = ["全国", "北海道", "青森県", "岩手県", "宮城県", "秋田県", "山形県", "福島県",
           "茨城県", "栃木県", "群馬県", "埼玉県", "千葉県", "東京都", "神奈川県", "新潟県",
           "富山県", "石川県", "福井県", "山梨県", "長野県", "岐阜県", "静岡県", "愛知県",
           "三重県", "滋賀県", "京都府", "大阪府", "兵庫県", "奈良県", "和歌山県", "鳥取県",
           "島根県", "岡山県", "広島県", "山口県", "徳島県", "香川県", "愛媛県", "高知県",
           "福岡県", "佐賀県", "長崎県", "熊本県", "大分県", "宮崎県", "鹿児島県", "沖縄県"]
# 観光産業（宿泊業・飲食サービス業）の追加指標: (系列コード, 周期コード 3=年 4=年度)
EXTRA_ANNUAL = [
    ("0301100300010010130", "3"),  # 就業者数（宿泊業、飲食サービス業）（国勢調査）
    ("0603900100000010040", "3"),  # 売上高（サービス産業）（宿泊業，飲食サービス業）
    ("0701010301000210130", "3"),  # 事業所数（民営）（宿泊業、飲食サービス業）
    ("0701020301000210130", "3"),  # 従業者数（民営）（宿泊業、飲食サービス業）
    ("0701040201000210130", "3"),  # 売上金額（民営）（宿泊業、飲食サービス業）
    ("0701050301000210130", "3"),  # 純付加価値額（民営）（宿泊業、飲食サービス業）
    ("0705100400010110110", "4"),  # 県内総生産額（宿泊・飲食サービス業）（2015年基準）
    # 生活関連サービス業・娯楽業（観光関連産業）
    ("0301100300010010140", "3"),  # 就業者数（生活関連サービス業、娯楽業）（国勢調査）
    ("0701010301000210140", "3"),  # 事業所数（民営）（生活関連サービス業、娯楽業）
    ("0701020301000210140", "3"),  # 従業者数（民営）（生活関連サービス業、娯楽業）
    ("0701040201000210140", "3"),  # 売上金額（民営）（生活関連サービス業、娯楽業）
    ("0701050301000210140", "3"),  # 純付加価値額（民営）（生活関連サービス業、娯楽業）
    # 旅客輸送（観光移動の基盤）
    ("1001010101010010010", "4"),  # ＪＲ輸送人員
    ("1001010101020010010", "4"),  # 民鉄輸送人員
    ("1001010201000010010", "4"),  # 航空輸送人員
    ("1001010301000010010", "4"),  # 旅客船輸送人員
    ("1001010402000010010", "4"),  # 旅客輸送人員（営業用）（バス）
    ("1001010402000010020", "4"),  # 旅客輸送人員（営業用）（乗用車）
]
MONTHLY_CODES = ["1003010201000010000", "1003010201000110000"]  # 延べ宿泊者数（総数）／（外国人）


def get(path, params):
    url = BASE + path + "?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers={"User-Agent": "japan-tourism-economy data fetch (static site)"})
    with urllib.request.urlopen(req, timeout=120) as res:
        data = json.load(res)
    time.sleep(0.3)
    return data


def indicator_meta(code=None, category=None):
    params = {"Lang": "JP"}
    if code:
        params["IndicatorCode"] = code
    if category:
        params["Category"] = category
    data = get("getIndicatorInfo", params)
    objs = data["GET_META_INDICATOR_INF"]["METADATA_INF"]["CLASS_INF"]["CLASS_OBJ"]
    if isinstance(objs, dict):
        objs = [objs]
    metas = []
    for obj in objs:
        classes = obj.get("CLASS", [])
        if isinstance(classes, dict):
            classes = [classes]
        annotations = obj.get("annotations", [])
        if isinstance(annotations, dict):
            annotations = [annotations]
        notes = sorted({a.get("@annotation", "") for a in annotations if a.get("@annotation")})
        metas.append({
            "code": obj["@code"],
            "name": obj["@name"],
            "unit": classes[0].get("@unit", "") if classes else "",
            "stat": classes[0].get("@statName", "") if classes else "",
            "note": "／".join(notes),
        })
    return metas


def group_of(meta):
    name = meta["name"]
    if meta["code"].startswith("10030101"):
        return "宿泊施設・稼働率"
    if "外国人" in name:
        return "外国人宿泊"
    if meta["code"].startswith("1003"):
        return "宿泊需要"
    if meta["code"].startswith("100101"):
        return "旅客輸送"
    if "生活関連サービス業" in name:
        return "観光産業（生活関連・娯楽）"
    return "観光産業（宿泊・飲食）"


def fetch_series(meta, cycle):
    """全国（rank2）と都道府県（rank3）の系列を取得し、時刻軸に整列する。"""
    rows = {}  # (region_index, time_label) -> (value, provisional)
    times = set()
    for rank in ("2", "3"):
        data = get("getData", {"Lang": "JP", "IndicatorCode": meta["code"],
                               "Cycle": cycle, "RegionalRank": rank})
        objs = (data.get("GET_STATS", {}).get("STATISTICAL_DATA", {})
                .get("DATA_INF", {}).get("DATA_OBJ", []))
        if isinstance(objs, dict):
            objs = [objs]
        for obj in objs:
            v = obj["VALUE"]
            region_code = v["@regionCode"]
            idx = int(region_code[:2])  # 00000=全国, 01000=北海道 ... 47000=沖縄県
            if idx >= len(REGIONS):
                continue
            raw_time = v["@time"]
            if cycle == "1":      # YYYYMM00
                label = f"{raw_time[:4]}-{raw_time[4:6]}"
            elif cycle == "4":    # YYYYFY00
                label = f"{raw_time[:4]}年度"
            else:                 # YYYYCY00
                label = f"{raw_time[:4]}年"
            raw = str(v.get("$", "")).replace(",", "").strip()
            if raw in ("", "-", "…", "x"):
                continue
            try:
                value = float(raw)
            except ValueError:
                continue
            if value == int(value):
                value = int(value)
            rows[(idx, label)] = (value, v.get("@isProvisional") == "1")
            times.add(label)
    ordered = sorted(times)
    series = {}
    provisional = {}
    count = 0
    for idx in range(len(REGIONS)):
        values = []
        prov = []
        for i, label in enumerate(ordered):
            hit = rows.get((idx, label))
            values.append(hit[0] if hit else None)
            if hit:
                count += 1
                if hit[1]:
                    prov.append(i)
        if any(v is not None for v in values):
            series[str(idx)] = values
            if prov:
                provisional[str(idx)] = prov
    cycle_label = {"1": "月", "3": "年", "4": "年度"}[cycle]
    return {**meta, "group": group_of(meta), "cycle": cycle_label,
            "times": ordered, "series": series, "provisional": provisional}, count


def main():
    annual_metas = indicator_meta(category="1003")  # 観光分野の全指標
    annual = []
    total = 0
    for meta in annual_metas:
        entry, count = fetch_series(meta, "3")
        annual.append(entry)
        total += count
        print(f"年次 {meta['name']}: {count}件 {entry['times'][:1]}..{entry['times'][-1:]}")
    for code, cycle in EXTRA_ANNUAL:
        meta = indicator_meta(code=code)[0]
        entry, count = fetch_series(meta, cycle)
        annual.append(entry)
        total += count
        print(f"年次 {meta['name']}: {count}件 {entry['times'][:1]}..{entry['times'][-1:]}")
    monthly = []
    for code in MONTHLY_CODES:
        meta = indicator_meta(code=code)[0]
        entry, count = fetch_series(meta, "1")
        monthly.append(entry)
        total += count
        print(f"月次 {meta['name']}: {count}件 {entry['times'][:1]}..{entry['times'][-1:]}")

    payload = {
        "meta": {
            "title": "観光経済関連統計（宿泊・観光産業・旅客輸送）",
            "fetchedAt": date.today().isoformat(),
            "source": "統計ダッシュボード（https://dashboard.e-stat.go.jp/）",
            "sourceUrl": "https://dashboard.e-stat.go.jp/",
            "license": "公共データ利用規約（第1.0版）PDL1.0。出典表示のうえ利用・加工可。",
            "licenseUrl": "https://dashboard.e-stat.go.jp/static/terms",
            "credit": "このサービスは、統計ダッシュボードのAPI機能を使用していますが、サービスの内容は国によって保証されたものではありません。",
            "processing": "統計ダッシュボードのデータを加工して作成（全国・都道府県別の系列を抽出し、表形式に整形）。数値自体は公表値のまま。",
            "kind": "公表統計値（推計を含む調査結果。速報・暫定の場合は「暫定」と表示）",
            "totalRecords": total,
        },
        "regions": REGIONS,
        "annual": annual,
        "monthly": monthly,
    }
    # 大きな単一ファイルにせず、年次3分割・月次指標ごとに分けて静的配信する
    out_dir = Path(__file__).resolve().parent.parent / "public" / "data"
    out_dir.mkdir(parents=True, exist_ok=True)
    annual_parts = [annual[i:i + 10] for i in range(0, len(annual), 10)]
    files = {"annual": [], "monthly": []}
    for i, part in enumerate(annual_parts, 1):
        name = f"annual-{i}.json"
        (out_dir / name).write_text(json.dumps({"indicators": part}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        files["annual"].append(name)
    for i, entry in enumerate(monthly, 1):
        name = f"monthly-{i}.json"
        (out_dir / name).write_text(json.dumps({"indicators": [entry]}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        files["monthly"].append(name)
    index = {"meta": payload["meta"], "regions": payload["regions"], "files": files}
    (out_dir / "index.json").write_text(json.dumps(index, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"合計 {total}件 -> {out_dir} ({files})")


if __name__ == "__main__":
    main()
