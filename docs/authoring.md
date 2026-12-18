# 物語データの書き方（第3版）

第3版の物語は、**シナリオ**（主軸の旅）と**道中のイベント**（寄港地で起きる独立した短い物語）でできている。
全体の方針は [v3-design.md](v3-design.md) を読むこと。ここには、JSON の書き方と決まりをまとめる。

## 1. 仕組みの全体像

- 周の始めに主人公の職業が決まり、その職業に合うシナリオを3つから選ぶ。
- シナリオの**航路の形**から**航路図**ができる。固定の寄港地（出発地・目的地など）の間に、自由な寄港地の段が挟まる。自由な寄港地の候補は周ごとに選ばれ、そこに道中のイベントが1つずつ置かれる。
- 航路図で次の寄港地を選ぶと、自動で飛んで降り立つ。降りた地上の地図は自動で作られる。地図の中に目印（物の絵と、上に浮かぶ「！」）があり、ぶつかると場面が始まる。
- 船（「船」の字）にぶつかると船内の場面が開き、そこから出航して航路図に戻る。
- 場面の選択肢に `next` も、場面や場所を動かす効果も無ければ、地上にいれば地上へ、宇宙にいれば航路図へ戻る。

## 2. ファイルの置き場所

```
src/data/json/
  world.json              共通の設定（職業・移動の費用・回り道・店の値段・名前の候補・日誌）
  items.json              共通の道具
  systems/<id>.json       星系と寄れる場所（触らない。足りない時は相談）
  shared/*.json           どのシナリオでも使う場面（回り道、場所にいる人。IDは sh_ で始める）
  scenarios/<id>/scenario.json   シナリオの定義
  scenarios/<id>/scenes-01-*.json 〜  場面の配列（1ファイル800行まで。章ごとなどに分ける）
  events/<id>/event.json         イベントの定義
  events/<id>/scenes-*.json      場面の配列
```

- シナリオ・イベントの場面のIDは、必ず「そのID_」で始める（例：`envoy_start`、`ev_cargo_open`）。
- 人物（cast）のIDも、ほかのシナリオ・イベントと重ならないように、IDを頭に付ける（例：`envoy_ama`）。
- フラグとカウンターのIDも、頭にシナリオ・イベントのIDを付ける（例：`ev_cargo_opened`）。`done:` `transit:` `warp:` で始まるフラグと、カウンター `mishap` はゲームが使うので書かない。

## 3. 文章の決まり（検査で自動チェックされる）

- **1ページは全角50文字まで**（改行は数えない。差し込み語は、入りうる最長の長さで数える）。
- 選択肢の文と、記録（log）の文は**30文字まで**。話し手（who）は12文字まで。
- **1つの場面は7ページまで**。1つの場面で伝えることは1つに絞る。
- JSON の文の中に `"` は書かない。会話は「」で書く。
- **名前の付く人物は、1つのシナリオ・イベントで3人まで**（cast に書く）。それ以外の人は「船医」「整備士」のように肩書きで呼ぶ。
- **世界や星系の説明を本文に書かない**。今の場面に要ることだけを書き、背景は航海日誌の項目（notes）に書いて、効果 `{ "note": "<id>" }` で開く。
- 一度に出す固有名詞（人・場所・組織の名前）は、1ページに1つまでを目安にする。
- 必ず選べる選択肢を1つ置く（条件のない選択肢か、`X` と `not X` の組）。

### 差し込み語

| 差し込み語 | 中身 |
|---|---|
| `{name}` | 主人公の名前（8文字まで） |
| `{ship}` | 船の名前 |
| `{job}` | 主人公の職業（外交官など） |
| `{here}` | 今いる寄港地の場所の名前 |
| `{system}` | 今いる星系の名前 |
| `{stop:<寄港地>}` | シナリオの固定の寄港地の場所の名前（例：`{stop:goal}`） |
| `{sys:<寄港地>}` | 固定の寄港地の星系の名前 |
| `{shiptime}` `{hometime}` | 旅を始めてから、船で／故郷で過ぎた時間（「3年2か月」「45日」） |
| `{shipyears}` `{homeyears}` | 同じく、過ぎた年数（数だけ。「12」） |
| `{pick:<項目>}` | シナリオの抽選の結果の名前 |
| `{counter:<id>}` | カウンターの数 |
| `{<言葉>}` | シナリオの言葉（`words` に書いたもの。例：`{kin}`） |

## 4. 共通の世界

地球に人が住めなくなってから長い時が過ぎた。人類は月と火星、外惑星の衛星で暮らし、光の速さに近い船で数十光年先の星々へ渡り始めている。どのシナリオもこの前提で書く。

### 職業（world.json）

| id | 名前 | 特典 |
|---|---|---|
| diplomat | 外交官 | お金+40 |
| engineer | 技師 | 燃料+15、予備燃料1 |
| doctor | 医師 | 医療パック2 |
| historian | 歴史学者 | お金+20、酸素ボンベ1 |
| courier | 運び屋 | 燃料+20、お金+20 |

場面の条件 `{ "job": "doctor" }` で、職業ごとに文や選択肢を変えられる（職業に合う選択肢を1つ足す、くらいがちょうどよい）。

### 星系と寄れる場所（systems/*.json）

| 星系 | 星 | 場所（id・種類・店） |
|---|---|---|
| sol ソル | 黄色い星 | `luna_port` 月面港（駅・燃料あり）、`mars_town` 火星の町（惑星・燃料あり）、`ceres_mine` ケレス採掘場（駅・燃料あり）、`europa_ice` エウロパの氷原（惑星・燃料なし）、`titan_lake` タイタンの湖（惑星・燃料あり）、`earth` 地球（惑星・店なし・寄港地の候補にならない） |
| nyx ニュクス | 星なし | `nyx_city` 氷の下の都（駅・店なし・候補にならない）、`nyx_twin` 双子の氷原（惑星・酸素だけ） |
| hespera ヘスペラ | 赤い小さな星 | `hespera_town` 境目の町（惑星・燃料あり）、`hespera_night` 夜の面の観測所（駅・燃料なし） |
| lux ルクス | パルサー | `lux_lighthouse` 灯台ステーション（駅・燃料あり）、`lux_scorched` 焼けた惑星（惑星・店なし） |
| erebus エレボス | ブラックホール | `erebus_observatory` 円盤観測所（駅・燃料あり。降り立つと故郷で8年が過ぎる）、`erebus_graveyard` 船の墓場（漂流船・店なし） |

場所ごとに、地図の中の目印の名前が3つある（slot a・b・c）。シナリオの場面は既定で a、イベントは b に置かれる。

### 数値の手ざわり

- 燃料：星系の中の移動は 6〜17、星系の間は 24〜43（例：ソル↔ルクス 24、ソル↔ヘスペラ 27、ヘスペラ↔ニュクス 42）。店の燃料は +20 で 30。
- 時間：星系の中は 数日〜100日。星系の間は故郷で 7〜22年（船ではその半分以下）。
- 地上の危険な地形は 1歩で 6〜9 の傷。酸素は外を1歩歩くごとに1減る（基地の中・空気のある駅では減らない）。
- 航路の危険（嵐など）を突っ切ると 14〜22 の傷。迂回すると燃料 6〜10 と時間が余計にかかる。
- 燃料が尽きたり HP が 0 になったりすると「回り道」の場面になる（お金か時間で助かる）。4度目で悲しい結末。

## 5. scenario.json の形

```json
{
  "id": "envoy",
  "name": "はじめての友",
  "tagline": "氷の下に暮らす友に会いに行き、帰ってくる。",
  "jobs": ["diplomat", "doctor"],
  "kind": "roundtrip",
  "start": {
    "stats": { "hp": 100, "oxygen": 60, "maxOxygen": 60, "fuel": 90, "maxFuel": 100, "money": 150 },
    "scene": "envoy_start",
    "items": { "medpack": 1 },
    "notes": ["envoy_note_letter"]
  },
  "route": [
    { "stop": "start", "system": "sol", "place": "luna_port", "leaveWhen": { "chapter": "go" }, "leaveText": "まだ出発の支度が済んでいない。" },
    { "stops": 2 },
    { "stop": "goal", "system": "nyx", "place": "nyx_city", "leaveWhen": { "flag": "envoy_farewell" } },
    { "stops": 1 },
    { "stop": "home", "system": "sol", "place": "luna_port" }
  ],
  "beats": [
    { "id": "brief", "stop": "start", "chapter": "prep", "scene": "envoy_brief", "icon": "envoy_misato" },
    { "id": "arrive", "stop": "goal", "chapter": "go", "scene": "envoy_arrive", "auto": true },
    { "id": "back", "stop": "home", "chapter": "return", "scene": "envoy_back", "auto": true }
  ],
  "transit": [
    { "id": "sleep1", "scene": "envoy_sleep", "leg": "jump", "priority": 1 },
    { "id": "letter", "scene": "envoy_letter", "leg": "jump", "when": { "chapter": "return" } }
  ],
  "shipScene": "envoy_ship",
  "chapters": [
    { "id": "prep", "goal": "月面港で出発の支度をする" },
    { "id": "go", "goal": "{stop:goal}をめざす" },
    { "id": "return", "goal": "{stop:home}へ帰る" }
  ],
  "cast": [
    {
      "id": "envoy_ama",
      "name": "アマ",
      "role": "氷の下の友",
      "aboard": false,
      "look": { "kind": "alien", "color": "#c8a8ff" },
      "epilogue": [{ "t": "アマは今も、氷の下で歌っている。" }]
    }
  ],
  "notes": [{ "id": "envoy_note_letter", "title": "最初の手紙", "text": ["…"] }],
  "endings": [{ "id": "envoy_end_friend", "title": "友のいる宇宙", "text": [{ "t": "…" }] }]
}
```

### 項目の説明

- `route`：航路の形。**最初と最後は固定の寄港地**。`{ "stops": n }` は自由な寄港地の段を n 段挟む（候補は周ごとに選ばれる）。`systems` を書くと候補の星系を絞れる（例：太陽系の中だけ `{ "stops": 1, "systems": ["sol"] }`）。書かなければ、固定の寄港地の無い星系から選ばれる。
- `leaveWhen` / `leaveText`：その寄港地を出るための条件と、出られない時の一言。物語を済ませる前に先へ進ませないために使う。
- `beats`：固定の寄港地の地図に置く物語の場面。`stop` は route の `stop`。`chapter` の章のあいだだけ現れる。入ると済んだことになる（`keep: true` なら、`{ "done": "<beat id>" }` を書くまで残る）。`auto: true` は降り立つとすぐ始まる（地図には置かない）。`slot` で地図の目印の場所（a・b・c）を選べる。
- **最後の寄港地には、結末へつながる物語の場面を置く**（`auto: true` で降り立つとすぐ始まるのがよい）。
- `transit`：移動の途中、着く前に挟む場面。`leg` は `jump`（星系の間）・`local`（星系の中）・`any`。1度だけ起きる（`repeat: true` なら何度でも）。優先度の高いものから、書いた順に1つだけ出る。冷凍睡眠、届いた手紙、同乗者との会話などに使う。
- `shipScene`：船内の場面。**出航する選択肢（効果 `{ "launch": true }`）を必ず置く**。地上では「出航する」、宇宙（航路図から開いた時）では「航路図に戻る」がよい。条件 `{ "landed": true }` で分けられる。同乗者と話す選択肢もここに置く。
- `beats` の `icon`：地図に置く物の絵。決まった絵（monument 記念碑・garden 庭・greenhouse 温室・field 畑・rocks 岩場・window 窓・tower 塔・books 本棚・house 家・gift 贈り物・stage 舞台・gate 門・mailbox 郵便受け・telescope 望遠鏡・lighthouse 灯台・cargo 積み荷・signal アンテナ・terminal 端末・locker ロッカー・board 掲示板・capsule 睡眠槽・rover 探査車・plate 銘板・sign 道しるべ・pad 発着台）から選ぶ。登場人物がそこで待っているなら、その人の cast の ID を書くと、その人の姿で立つ。絵の上には「！」が浮かぶ。
- `cast` の `look`：姿。`kind`（human・machine・alien・creature・thing）に加えて、人なら `outfit`（suit 宇宙服・overalls 作業着・jacket ジャケット・coat コート・plain ふだん着）、`hair`（short・long・tied・bald）、`age`（adult・kid・elder）、`color`（服の色）、`hairColor`・`skin` を書ける。書かなかった所は ID から決まる。
- `cast`：名前の付く人物（3人まで）。`aboard: true` の人物は、出会っていれば船内の絵に座る。`epilogue` は結末の回想で出る一行（条件つきで書き分けられる）。効果 `{ "meet": "<id>" }` で出会ったことになる。
- `words`：シナリオだけの差し込み語。条件つきの候補を並べ、条件の無い候補を必ず1つ置く。
- `picks`：周ごとに抽選する項目（例：同乗する家族の顔ぶれ）。条件 `{ "pick": "kin", "is": "son" }` で分岐できる。

## 6. event.json の形

```json
{
  "id": "ev_cargo",
  "name": "積荷の中身",
  "icon": "cargo",
  "where": { "shop": true },
  "scene": "ev_cargo_open",
  "cast": [{ "id": "ev_cargo_rin", "name": "リン", "role": "荷を預ける女", "epilogue": [{ "t": "…" }] }],
  "notes": [{ "id": "ev_cargo_note", "title": "…", "text": ["…"] }],
  "outcomes": [
    { "id": "ev_cargo_delivered", "title": "荷を届けた" },
    { "id": "ev_cargo_opened", "title": "箱を開けた" }
  ]
}
```

- `where`：置ける寄港地。`systems`（星系）・`places`（場所）・`kinds`（`planet`・`station`・`wreck`）・`shop`（店のある場所だけ）を組み合わせる。`systems` か `places` を書いたイベントは**星系専用**として優先して置かれる。
- `auto: true` なら、降り立つとすぐ始まる（地図に目印を置かない）。
- `outcomes`：イベントの結び。場面の効果 `{ "resolve": "<結びのid>" }` で選ぶ。**結んだイベントは、その周ではもう出ない**。結ぶ前に立ち去ったら、目印は地図に残り、また話しかけられる。
- 結びは選択で分かれるようにする。ただし、全部そうでなくてよい（結末が決まっているもの、意外な形のものも混ぜてよい）。どの結びにも、それを選ぶ場面が要る（検査される）。
- イベントは**主軸の物語から独立**させる。シナリオのフラグや章を読まない・変えない。後の旅に持ち越すのは、資源（燃料・お金・道具・HP）の増減と、航海日誌（notes）と記録（log）だけ。
- イベントは、どのシナリオの途中でも起きうる。主人公の事情（家族連れか、など）に触れない書き方にする。職業での書き分けはよい。

## 7. 場面（scenes-*.json）の形

```json
[
  {
    "id": "envoy_brief",
    "enter": [{ "meet": "envoy_ama" }],
    "text": [
      { "t": "管制官が、古い端末を差し出した。", "who": "管制官" },
      { "t": "そこには、氷の下から届いた最初の手紙が映っていた。" }
    ],
    "choices": [
      { "label": "手紙を読む", "effects": [{ "note": "envoy_note_letter" }], "next": "envoy_letter_read" },
      { "label": "出発の支度をする", "effects": [{ "chapter": "go" }, { "log": "迷わず旅立つと決めた" }] }
    ]
  }
]
```

### 条件（when・require・if）

| 書き方 | 意味 |
|---|---|
| `{ "flag": "x" }` / `{ "flag": "x", "is": false }` | フラグが立っている／いない |
| `{ "counter": "x", "gte": 2, "lte": 5 }` | カウンターの範囲 |
| `{ "item": "x" }` / `{ "item": "x", "has": false }` | 道具を持っている／いない |
| `{ "stat": "money", "gte": 50 }` | 数値（hp・money・oxygen・fuel）の範囲 |
| `{ "pick": "kin", "is": "son" }` | シナリオの抽選の結果 |
| `{ "chapter": "go" }` | 今の章 |
| `{ "job": "doctor" }` | 主人公の職業 |
| `{ "stop": "goal" }` | 今いるのが、シナリオの固定の寄港地か |
| `{ "at": "luna_port" }` / `{ "system": "sol" }` / `{ "place": "station" }` | 今いる場所・星系・場所の種類 |
| `{ "landed": true }` | 地上にいる（false なら宇宙） |
| `{ "clock": "home", "gteYears": 30 }` | 故郷（home）・船（ship）で過ぎた年数 |
| `{ "met": "x" }` / `{ "left": "x" }` | 人物に出会った／人物が一行から去った |
| `{ "seen": "scene_id" }` | その場面を抜けたことがある |
| `{ "resolved": "ev_x" }` / `{ "resolved": "ev_x", "is": "ev_x_good" }` | そのイベントを結んだ／その結びで結んだ |
| `{ "afford": "fuel" }` | 燃料1回分の値段を払える |
| `{ "all": [...] }` / `{ "any": [...] }` / `{ "not": {...} }` | 組み合わせ |

`when` を満たさない選択肢は出ない。`require` を満たさない選択肢は見えるが選べない（お金が足りない時など）。

### 効果（effects・enter）

| 書き方 | 意味 |
|---|---|
| `{ "flag": "x" }` / `{ "flag": "x", "value": false }` | フラグを立てる／下ろす |
| `{ "counter": "x", "add": 1, "min": 0, "max": 5 }` | カウンターを足す |
| `{ "stat": "hp", "add": -10 }` | 数値を足す（上限・下限で止まる） |
| `{ "give": "medpack", "n": 2 }` / `{ "take": "x" }` | 道具をもらう／渡す |
| `{ "chapter": "go" }` | 章を進める（シナリオだけ） |
| `{ "done": "beat_id" }` | 物語の場面を済ませる（シナリオだけ） |
| `{ "log": "要約", "quote": "添える一文" }` | 結末の回想に残す「鍵となった選択」（30文字まで） |
| `{ "meet": "x" }` / `{ "leave": "x" }` / `{ "rejoin": "x" }` | 人物と出会う／一行から去る／戻る |
| `{ "note": "x" }` | 航海日誌の項目を開く |
| `{ "resolve": "ev_x_good" }` | イベントをその結びで結ぶ（イベントだけ） |
| `{ "wait": 120 }` | 時が過ぎる（日数。二つの時計が同じだけ進む） |
| `{ "launch": true }` | 船に乗って宇宙（航路図）へ出る |
| `{ "shop": true }` | 店を開く |
| `{ "goto": "scene_id" }` | 別の場面へ（条件・運の効果の中で使う） |
| `{ "ending": "x" }` | 結末を迎える |
| `{ "if": {条件}, "then": [...], "else": [...] }` | 条件で分ける |
| `{ "chance": 0.5, "then": [...], "else": [...] }` | 運で分ける |

`enter`（場面に入った時の効果）には、記録だけを変える効果を書く（`ending`・`launch`・`shop`・`goto` は書けない）。

### 記録（log）の使い方

- 回想で振り返る「鍵となった選択」に付ける。1本のシナリオで 4〜8 個、1つのイベントで 1〜2 個が目安。
- 何を選んだかが分かる短い文にする（「アマに地球の歌を教えた」）。

## 8. 長さの目安（1周約20分）

- シナリオ：場面 30〜45 個。通しで読むのは 80〜160 ページほど（道中イベントと合わせて約20分）。結末は 2〜4 個。
- イベント：場面 6〜12 個。1回の体験で 15〜30 ページほど。結びは 2〜3 個。
- 1つの場面は 2〜5 ページが読みやすい。7ページを超えたら分ける。

## 9. 書いたら確かめる

```bash
ONLY=envoy npx vitest run tests/data.test.ts
```

`ONLY` に自分のシナリオ・イベントのIDを書く（カンマで複数）。指摘が無くなるまで直す。
シナリオのIDだけを書いた時は、道中イベントはすべて読む（実際の1周と同じ長さで自動プレイの時間を測るため）。
イベントのIDを1つでも書くと、イベントは書いたものだけになる。
全部そろったら `npx vitest run` で、自動プレイ（すべてのシナリオを最後まで遊ぶテスト）も通す。
