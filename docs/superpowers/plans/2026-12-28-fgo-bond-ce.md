# FGO JP Bond CE Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trang web tĩnh: chọn một đội FGO JP, tool chỉ ra nên lắp CE bond nào và nên mượn support đeo CE gì.

**Architecture:** Script Node tải dữ liệu Atlas Academy, tính sẵn "servant ở dạng nào khớp CE nào" và ghi ra một file JSON nhỏ. Trang chỉ đọc file đó. Engine là module thuần, không biết gì về DOM hay trait, dùng chung cho trang và test. Phần hiển thị là các hàm trả về chuỗi HTML.

**Tech Stack:** HTML/CSS/JavaScript ES modules, Node ≥ 20 (`node --test`), GitHub Actions + Pages. Không có dependency npm.

**Spec:** `docs/superpowers/specs/2026-12-28-fgo-bond-ce-design.md`

## Global Constraints

- Thư mục gốc dự án: `fgo-bond-ce`. Mọi đường dẫn bên dưới tính từ đây.
- Không framework, không dependency npm, không bước build giao diện.
- Giao diện có tiếng Anh (`en`) và tiếng Nhật (`ja`), đổi được bằng nút. Không có chữ tiếng Việt trên trang. Mọi chữ nằm trong `site/js/i18n.js`.
- Dùng tốt ở màn hình rộng 360px.
- Cost mặc định 118. Quest mặc định 冠位研鑽戦 Ⅶ (4748). Free quest điền sẵn 3797.
- CE mặc định bật: nhóm `svtEquipManaExchange` (22). Nhóm `svtEquipCampaign` (38) mặc định tắt.
- Mọi % lưu bằng số nguyên phần nghìn (20% = 200). Không dùng số thực trong engine.
- Định danh servant và CE bằng `collectionNo` (gọi là `no`), không dùng tên.
- CE luôn hiện kèm ảnh và nhãn tác dụng theo ngôn ngữ đang chọn.
- Không tạo repo từ xa, không push, không bật Pages khi chủ tool chưa đồng ý. Commit trên máy thì được.

## Review Focus

1. Dữ liệu lưu trong trình duyệt chứa servant/CE không còn trong `data.json` → bỏ mục đó, trang vẫn mở bình thường (Task 4).
2. `localStorage` bị chặn hoặc chứa JSON hỏng → dùng trạng thái mặc định, không lỗi (Task 4).
3. Đang có đội nhiều class ở free quest rồi đổi sang 冠位研鑽戦 → giữ đội, chỉ rõ ai sai class, không hiện kết quả sai (Task 4, 5).
4. Ô cost hoặc bond bị xóa trống, nhập chữ, số âm → giữ giá trị hợp lệ gần nhất (Task 4).
5. Không tải được `data.json` → hiện thông báo và nút thử lại, không để trang trắng (Task 6).

## File Structure

| File | Việc |
|---|---|
| `package.json` | `"type":"module"`, scripts `test`, `data`, `serve` |
| `scripts/lib/transform.mjs` | dữ liệu Atlas thô → `data.json` (hàm thuần) |
| `scripts/build-data.mjs` | tải, gọi transform, kiểm tra, ghi file |
| `scripts/overrides.json` | sửa trait bằng tay |
| `scripts/serve.mjs` | máy chủ tĩnh để chạy trên máy |
| `site/index.html`, `site/style.css` | trang |
| `site/data/data.json` | dữ liệu đã lọc |
| `site/js/engine.js` | tính toán |
| `site/js/quests.js` | quest, nhóm class |
| `site/js/state.js` | trạng thái, lưu/đọc |
| `site/js/i18n.js` | mọi chữ trên trang, EN và JA |
| `site/js/render.js` | trạng thái + kết quả → chuỗi HTML |
| `site/js/app.js` | nối sự kiện DOM |
| `.github/workflows/update.yml` | cập nhật hằng ngày và đăng |
| `tests/*.test.mjs`, `tests/fixtures/` | test |

---

### Task 1: Lọc dữ liệu Atlas

**Files:**
- Create: `package.json`, `.gitignore`, `scripts/lib/transform.mjs`, `scripts/build-data.mjs`, `scripts/overrides.json`, `site/data/data.json`
- Test: `tests/transform.test.mjs`

**Interfaces:**
- Produces:
  - `transform({servants, equips, servantsEn, equipsEn, overrides, now}) → {data, warnings: string[]}`; `now` là giây Unix.
  - `checkRegression(oldData|null, newData) → string[]` (rỗng là đạt).
  - `data = {generatedAt: ISOString, servants: Servant[], ces: Ce[]}`
  - `Servant = {no, name, nameEn, cls, classTrait, rarity, cost, face, forms: Form[]}`
  - `Form = {kind: 'ascension'|'costume'|'base', stages: number[], hits: number[]}`. `hits` là `no` của CE **có điều kiện** mà dạng đó khớp, tăng dần.
  - `Ce = {no, name, nameEn, face, cost, group: 'mana'|'campaign', all: boolean, own, sup, flat, label: {en, ja}}`. `own`/`sup` phần nghìn; `all: true` là CE cho mọi servant và không nằm trong `hits`.

**Quy tắc (spec mục 6):**
- Trait của một dạng = `ascensionAdd.individuality[kind][key]` nếu không trống. Không có dạng nào thì dùng `traits` với `kind: 'base'`. Sau đó **luôn** cộng `traitAdd` có `eventId === 0`, `condType === 'none'`, `startedAt <= now < endedAt`, và `limitCount === -1` hoặc bằng key của dạng (dạng `base` dùng key 0).
- Các dạng cùng `kind` và cùng `hits` gộp làm một. `stages` của ascension đổi key ra số giai đoạn: 0→1; 1, 2→2; 3, 4→3; key khác bỏ qua. `stages` của costume để rỗng.
- CE: có `servantFriendshipUp`, không có `EventId`. Lấy skill có `condLimitCount` lớn nhất chứa hiệu ứng đó.
- `classTrait`: trait của servant thuộc tập `{100..110, 115, 117, 120, 124, 129, 132}`; không có thì `null` kèm warning.
- `face`: servant dùng `extraAssets.faces.ascension["1"]`, CE dùng giá trị đầu của `extraAssets.faces.equip`.
- Overrides: `{"<no>": {"<kind><key>|*": {"add": [traitId], "remove": [traitId]}}}`, áp dụng sau `traitAdd`. File ban đầu là `{}`.

**Nhãn CE** (`label.en` / `label.ja`): `+<x>%` (hoặc `+50 pts` / `+50pt`) rồi ` · ` rồi điều kiện. VÀ nối bằng ` + `; HOẶC nối bằng ` or ` / ` または `; không điều kiện là `All` / `全員`. Nếu `own ≠ sup` thì thêm ` (support: +15%)` / ` (サポート時 +15%)`. Từ điển:

| id | en | ja | id | en | ja |
|---|---|---|---|---|---|
| 2 | Female | 女性 | 203 | Star | 星 |
| 100 | Saber | セイバー | 300 | Lawful | 秩序 |
| 101 | Lancer | ランサー | 301 | Chaotic | 混沌 |
| 102 | Archer | アーチャー | 302 | Neutral | 中立 |
| 103 | Rider | ライダー | 303 | Good | 善 |
| 104 | Caster | キャスター | 304 | Evil | 悪 |
| 105 | Assassin | アサシン | 2654 | Living Human | 今を生きる人類 |
| 106 | Berserker | バーサーカー | 2780 | Has Costume | 霊衣を持つ者 |
| 2821 | Animal Characteristics | ケモノ科 | 2858 | 7 Knight Classes | 七騎士 |
| 2883 | Fate/stay night | Fate/stay night | | | |

Nhóm điều kiện chỉ gồm trait có tên `unknown` thì vẫn tính khớp nhưng không ghi vào nhãn (trường hợp 2801200 của CE 2509). Trait lạ khác thì dùng tên Atlas và thêm warning.

- [ ] **Step 1: Viết test trong `tests/transform.test.mjs`** với đối tượng Atlas tối giản tự dựng trong test. Mỗi dòng là một test:
  - `traitAdd applies to single-form servant`: servant không có `ascensionAdd`, `traitAdd` chứa 2821 → `forms[0].hits` có 1949.
  - `expired, event and conditional traitAdd are ignored`: ba mục (hết hạn, `eventId: 80069`, `condType: 'questClear'`) → `hits` là `[]`.
  - `traitAdd with limitCount 3 only affects stage 3`.
  - `form traits replace base traits`: `traits` có 303, ascension 1 không có 303 → dạng đó không khớp 2052.
  - `equal forms merge, stages map 0→1, 1-2→2, 3-4→3`: kết quả là `[{kind:'ascension',stages:[1],…},{kind:'ascension',stages:[2,3],…}]`.
  - `empty costume trait list is skipped`.
  - `overWriteTvalsList is OR of ANDs`: `[[300,303]]` cần đủ cả hai; `functvals [304,203]` chỉ cần một.
  - `support value comes from followerVals`: CE 910 → `own 50, sup 150`; label.en `+5% · All (support: +15%)`, label.ja `+5% · 全員 (サポート時 +15%)`.
  - `flat CE`: `AddCount 50` → `own 0, sup 0, flat 50`, label.en `+50 pts · All`.
  - `event CE and collectionNo 0 servants are excluded`.
  - `unknown-only clause is matched but hidden from label`: 2509 → `+20% · Chaotic + 7 Knight Classes` và `+20% · 混沌 + 七騎士`.
  - `overrides add and remove traits`.
  - `unsupported condition throws`: hàm bond có `funcquestTvals` không rỗng và không có `EventId` → ném lỗi chứa số CE.
  - `checkRegression` báo lỗi khi số servant giảm, số CE giảm; trả `[]` khi bằng, tăng, hoặc `oldData` là `null`.
- [ ] **Step 2: Chạy `node --test`.** Mong đợi: FAIL vì chưa có module.
- [ ] **Step 3: Viết `transform.mjs`** đúng interface trên.
- [ ] **Step 4: Chạy `node --test`.** Mong đợi: PASS.
- [ ] **Step 5: Viết `scripts/build-data.mjs`.** Tải song song `nice_servant.json`, `nice_equip.json`, `basic_servant_lang_en.json`, `basic_equip_lang_en.json` từ `https://api.atlasacademy.io/export/JP/`. HTTP khác 200, transform ném lỗi, hoặc `checkRegression` khác rỗng → in lý do, thoát mã 1, **không** ghi file. Ghi ra file tạm rồi đổi tên. In số servant, số CE, số servant khớp từng CE và các warning.
- [ ] **Step 6: Chạy `npm run data`.** Mong đợi với dữ liệu ngày 2026-12-28 (ngày sau có thể tăng, không giảm): 477 servant, 60 CE, và số khớp
  `1949:62 2020:34 2052:108 2124:54 2142:52 2209:122 2233:107 2437:150 2509:138 2583:116 2607:59 2701:48 2722:49`. `site/data/data.json` dưới 500 KB.
- [ ] **Step 7: Soát シリウス.** Trên `https://appmedia.jp/fategrandorder/78082742` tìm servant có `alt="シリウス"`, mở trang của servant đó lấy class và tên đầy đủ, tìm trong `data.json`, so CE khớp (appmedia ghi 2437 và 2583). Ghi kết luận vào `docs/data-notes.md` cùng ca デメテル. Chỉ thêm override nếu có nguồn xác nhận Atlas sai.
- [ ] **Step 8: Commit.** `git init` nếu chưa có repo; `.gitignore` gồm `node_modules/`, `*.tmp`. Message: `feat: build bond CE data from Atlas Academy`.

---

### Task 2: Engine, tính bond và phương án "Tổng cao nhất"

**Files:**
- Create: `site/js/engine.js`, `tests/fixtures/mini.json`, `tests/helpers.mjs`
- Test: `tests/engine.test.mjs`

**Interfaces:**
- Consumes: định dạng `data` của Task 1.
- Produces:
  - `bondOf({base, front, supportFront, pct, bonus, flat}) → number` (`pct`, `bonus` phần nghìn).
  - `solve(input, data) → {error: null|'EMPTY'|'SERVANT_COST'|'NO_RECEIVER', servantCost, options: Option[]}`
  - `input = {base, costCap, grandQuest: boolean, team: Member[], support: {front, grand, pinned: number[]|null}, enabledCes: number[], allowCostume: boolean}`
  - `Member = {no, front, grand, receives, bond15, star}`
  - `Option = {ids: string[], own: {paid: number[], free: number[]}, support: number[], cost, total, rows: Row[]}`; ở task này `ids` chỉ có `'total'`.
  - `Row = {no, pct, bond, stages: number[]|null, costumeOnly: boolean, parts: [{ce, pct, from: 'own'|'support'}]}`; servant không nhận bond có `bond: 0`. `stages` khác `null` chỉ khi các dạng của servant cho % khác nhau với bộ CE này, liệt kê mọi giai đoạn đạt mức cao nhất. `costumeOnly` là khi chỉ costume đạt mức đó.
- `tests/helpers.mjs`: `riderTeam(overrides)` và `mixedTeam(overrides)` trả về `input` của hai đội mẫu bên dưới.

**Quy tắc:**
- Số slot tốn cost = số servant. Số slot miễn phí = 1 nếu `grandQuest` và đội có một member `grand`, ngược lại 0. Support: 2 CE khác nhau nếu `grandQuest && support.grand`, ngược lại 1, chọn từ nhóm `mana`, không theo `enabledCes`. `pinned` khác `null` thì dùng đúng danh sách đó (`[]` là không có CE bond).
- So sánh bằng số nguyên chưa làm tròn: `base × (100 + 20·front + 4·supportFront) × (1000 + pct + bonus) + flat × 100000`, cộng qua các servant `receives`. `bonus` = 250 × số member `bond15`.
- Bằng điểm: cost thấp hơn, rồi dãy số CE của mình (sắp tăng) nhỏ hơn theo thứ tự từ điển, rồi dãy CE support.
- CE không tăng gì cho servant nào đang nhận bond thì không lắp.

**Thuật toán** (dùng chung cho mọi phương án ở Task 3):
1. Với mỗi tổ hợp dạng của các servant (dạng có `hits` khác nhau; bỏ costume nếu `!allowCostume`), mỗi CE thành một vector đóng góp theo servant.
2. Gộp CE có cùng (cost, vector, flat) thành nhóm; trong nhóm luôn lấy số nhỏ trước.
3. Quy hoạch động trên các nhóm theo cost **giảm dần**: `free` CE được chọn đầu tiên tính cost 0, còn lại trừ vào `costCap − servantCost`, tổng số CE ≤ số slot. Khóa trạng thái: (vector tổng, flat, số CE, cost); mỗi khóa chỉ giữ dãy số nhỏ nhất.
4. Làm tương tự cho support (không cost), rồi xét mọi cặp (của mình × support).

- [ ] **Step 1: Tạo `tests/fixtures/mini.json`** theo định dạng `data`, các trường tên/ảnh điền giá trị tùy ý.

| no | cls | classTrait | cost | forms → hits |
|---|---|---|---|---|
| 2 | saber | 100 | 16 | base → 2052, 2209, 2233, 2607 |
| 216 | archer | 102 | 16 | base → 2233 |
| 385 | caster | 104 | 16 | ascension [1] → 2052, 2124, 2233; ascension [2,3] → 2124, 2233 |
| 30 | rider | 103 | 12 | base → 2052, 2142, 2233 |
| 24 | rider | 103 | 4 | base → 2052, 2142 |
| 108 | rider | 103 | 16 | base → 2142, 2583 |
| 23 | rider | 103 | 7 | base → 2142, 2209, 2509 |
| 27 | rider | 103 | 7 | base → 2142, 2209, 2509 |

  22 CE nhóm `mana`, cost 12. `all`: 330 (100/100), 910 (50/150), 1080, 1121, 1149, 1410 (50/50), 1565, 1605, 1726 (25/25). Có điều kiện, 200/200: 1949, 2020, 2052, 2124, 2142, 2209, 2233, 2437, 2509, 2583, 2607, 2701, 2722.

  Đội mẫu, thứ tự member như ghi, support hàng trước, cost 118, bật cả 22 CE:
  - `riderTeam`: base 4748, `grandQuest: true`; trước 30 (grand), 108; sau 24, 23, 27; support grand.
  - `mixedTeam`: base 3797, `grandQuest: false`; trước 2, 216; sau 385, 30, 24; support thường.

- [ ] **Step 2: Viết test.** Giá trị `own` là `paid ∪ free` đã sắp xếp.

```js
assert.equal(bondOf({base:855,front:true,supportFront:true,pct:1100,bonus:750,flat:0}), 3021)
assert.equal(bondOf({base:855,front:true,supportFront:true,pct:1100,bonus:750,flat:50}), 3071)

// riderTeam()
own [330,910,2052,2142,2209,2509]; support [910,2142]; cost 106; total 51306
rows.pct [900,700,900,1100,1100]; rows.bond [11185,10007,9380,10367,10367]
own.free.length === 1

// riderTeam({grandQuest:false}) với support.grand:false, không ai grand
own [330,2052,2142,2209,2509]; support [2142]; total 45989; own.free []

// mixedTeam()
own [330,2052,2142,2233]; support [2233]; cost 112; total 35199
row của 385: stages [1]; row của 2: stages null

// mixedTeam({costCap:100})
own [330,2052,2233]; support [2233]; cost 100; total 33619

// riderTeam({support:{pinned:[330,2142]}})  → total 49976
// riderTeam({support:{pinned:[]}})          → total 42001
```

  Thêm các test:
  - `servant cost above cap`: `mixedTeam({costCap:63})` → `error 'SERVANT_COST'`, `options []`. `costCap:64` → không lỗi, `own` rỗng, vẫn có CE support.
  - `empty team` → `'EMPTY'`; mọi member `receives:false` → `'NO_RECEIVER'`.
  - `non-receiving member does not steer choice`: `riderTeam` với 108 `receives:false` → dòng 108 có `bond 0`, `total` bằng tổng các dòng còn lại.
  - `bond15 adds 25% to all but keeps CE`: 30 có `bond15:true` → cùng `own` và `support` như mặc định, `total` lớn hơn.
  - `disabled CE is never used on own side but may be on support`: bỏ 2142 khỏi `enabledCes` → `own` không có 2142, `support` vẫn được phép có.
  - `costliest CE takes the free slot`: thêm vào bản sao dữ liệu một CE `campaign`, `all`, cost 9, own 100; cho cost vừa đủ → CE nằm ở `free` có cost 12.
  - `own CEs never repeat`, `support CEs are distinct`.
  - `costume form ignored when allowCostume is false`: dữ liệu tự dựng, dạng costume khớp nhiều hơn dạng ascension.
  - `matches brute force`: 200 đội ngẫu nhiên có seed cố định (2–4 servant, 8 CE với cost 5/9/12, có flat, 1–2 dạng), so `total` chưa làm tròn với duyệt hết mọi tập con. Chạy dưới 10 giây.
- [ ] **Step 3: Chạy `node --test`.** Mong đợi: FAIL.
- [ ] **Step 4: Viết `engine.js`.**
- [ ] **Step 5: Chạy `node --test`.** Mong đợi: PASS.
- [ ] **Step 6: Commit** `feat: bond engine with cost and grand slots`.

---

### Task 3: Các phương án ưu tiên và bảng support

**Files:**
- Modify: `site/js/engine.js`
- Test: `tests/options.test.mjs`

**Interfaces:**
- Consumes: `solve`, `Option`, `riderTeam`, `mixedTeam` từ Task 2.
- Produces:
  - `solve().options` có tối đa 4 phần tử, theo thứ tự id: `'total'`, `'starSupport'`, `'starMax'`, `'even'`. Phương án trùng cả % từng người lẫn cost với phương án trước thì gộp, id thêm vào `ids` của phương án trước.
  - `supportTable(input, data, own: number[], target: number|null, size = 5) → {pairs: SupportRow[], single: SupportRow|null}`
  - `SupportRow = {support: number[], targetPct: number|null, total, rows: Row[]}`
  - `bestSupportPerServant(input, data, own: number[]) → [{no, row: SupportRow}]` cho các member `receives`.

**Quy tắc:**
- `starSupport`: giữ `own` của `'total'`, chọn support theo (tổng bond các servant ★, tổng đội). `starMax`: chọn cả hai theo cùng tiêu chí. Không có ★ nào đang nhận bond thì bỏ cả hai. `even`: (pct nhỏ nhất trong các servant nhận bond, tổng đội).
- Support bị `pinned` thì mọi phương án dùng đúng support đó.
- `supportTable`: `target` là `null` thì xếp theo tổng; khác `null` thì theo pct của người đó rồi tổng. Bỏ qua `pinned`. Các hàng có pct từng người giống hệt nhau thì gộp, giữ dãy số nhỏ nhất. `single` là CE đơn tốt nhất khi support là Grand; support thường thì `pairs` là các CE đơn và `single` là `null`.

- [ ] **Step 1: Viết test** (pct theo thứ tự 30, 108, 24, 23, 27):

```js
// riderTeam với 108 star:true
starSupport: pct [750,750,750,950,950], total 48497, support [2142,2583], own như 'total'
starMax:     pct [650,1050,650,650,650], total 46219, own [330,910,1080,1121,2142,2583], support [2142,2583]
even:        pct [900,900,900,900,900], total 50510
options.map(o=>o.ids[0]) → ['total','starSupport','starMax','even']

// riderTeam không ★ → ids ['total'], ['even']
// mixedTeam không ★ → một phương án, ids ['total','even']

// supportTable(riderTeam(), data, own của 'total', null).pairs
[910,2142] 51306; [330,2142] 49976; [2052,2142] 49484; [2142,2209] 49293; [330,910] 48649
single: [2142] 47319
// supportTable(..., 108).pairs[0] → [2142,2583], targetPct 750, total 48497; pairs[1] → [910,2142], targetPct 700
// bestSupportPerServant → 30:[2052,2142] 49484; 108:[2142,2583] 48497; 24:[2052,2142] 49484; 23 và 27:[2142,2209] 49293
// supportTable(mixedTeam(), ..., null): pairs[0] [2233] 35199, pairs[1] [2052] 35046, pairs[2] [910] 34925; single null
```

  Thêm: `two stars maximise their combined bond` (★ 23 và 27 → `starMax` có pct 23 và 27 là 1200); `pinned support is used by every option`; `large case is fast`: 5 servant mỗi người 3 dạng, bật đủ 60 CE của `site/data/data.json`, `solve` xong dưới 1 giây.
- [ ] **Step 2: Chạy `node --test`.** Mong đợi: FAIL ở `options.test.mjs`, test cũ vẫn PASS.
- [ ] **Step 3: Viết phần mở rộng.** Nếu test tốc độ không đạt, loại trạng thái bị trạng thái khác vượt trội hoàn toàn (mọi thành phần vector ≥, flat ≥, cost ≤, số CE ≤).
- [ ] **Step 4: Chạy `node --test`.** Mong đợi: PASS.
- [ ] **Step 5: Commit** `feat: priority options and support ranking`.

---

### Task 4: Quest và trạng thái

**Files:**
- Create: `site/js/quests.js`, `site/js/state.js`
- Test: `tests/state.test.mjs`

**Interfaces:**
- Consumes: `data` (Task 1), kiểu `input` của `solve` (Task 2).
- Produces:
  - `KENSAN = [{id:'k1',name:'冠位研鑽戦 Ⅰ',bond:3164}, …, {id:'k7',name:'冠位研鑽戦 Ⅶ',bond:4748}]` với bond 3164, 3385, 3622, 3876, 4147, 4438, 4748; `FREE = {id:'free',name:'Free quest',bond:3797}`.
  - `groupOf(classTrait) → string|null`: `'100'`…`'106'` cho 7 class thường; `'extra1'` cho 107, 108, 110, 115; `'extra2'` cho 109, 117, 120, 124, 129, 132.
  - `State = {questId, freeBond, costCap, slots: (Slot|null)[5], supportFront, supportGrand, pinned: number[]|null, disabledMana: number[], enabledCampaign: number[], allowCostume, lang: 'en'|'ja'}`
  - `Slot = {no, grand, receives, bond15, star}`. `slots` đánh số theo vị trí: các ô hàng trước đứng đầu; hàng trước của mình có 2 ô nếu `supportFront`, 3 ô nếu không.
  - `defaultState(browserLang?: string)`: `lang` là `'ja'` khi chuỗi bắt đầu bằng `ja`, còn lại `'en'`; `reduce(state, action, data) → State` (không sửa state cũ); `toInput(state, data) → input`; `classProblems(state, data) → number[]` (các `no` sai nhóm so với Grand; luôn `[]` ở free quest); `allowedGroup(state, data) → string|null`.
  - `save(state, storage)`, `load(storage, data) → State`; khóa `fgo-bond-ce:v1`.
  - Action: `setQuest{questId}`, `setFreeBond{value}`, `setCostCap{value}`, `putServant{index,no}`, `clearSlot{index}`, `toggle{index,key}` với key `grand|receives|bond15|star`, `toggleSupportFront`, `toggleSupportGrand`, `pinSupport{ces|null}`, `toggleCe{no}`, `toggleCostume`, `setLang{lang}`.

- [ ] **Step 1: Viết test:**
  - `defaults`: k7, cost 118, freeBond 3797, supportFront và supportGrand `true`, `toInput().base === 4748`.
  - `language`: `defaultState('ja-JP').lang` là `'ja'`; `'vi'` và `undefined` cho `'en'`; `setLang` với giá trị lạ thì giữ cũ; lựa chọn được lưu và đọc lại.
  - `first servant becomes grand`; bật Grand ở ô khác thì ô cũ tắt; bấm Grand ở ô đang là Grand thì không đổi; xóa ô Grand thì servant còn lại đầu tiên thành Grand.
  - `same servant cannot be placed twice`: đặt lại `no` đã có ở ô khác thì servant chuyển sang ô mới, ô cũ trống.
  - `free quest input`: `grandQuest false`, `support.grand false`, `base` là `freeBond`; cờ Grand trong state vẫn giữ để quay lại dùng tiếp.
  - `switching to kensan keeps team and reports mismatches`: đội 2, 216, 30 với Grand 2 → `classProblems` là `[216, 30]`.
  - `groupOf`: 108 và 115 cùng `'extra1'`; 109 và 132 cùng `'extra2'`; `null` → `null`.
  - `toggling support position keeps servants`: 5 servant đủ, chuyển support ra sau rồi trở lại → `slots` không đổi; `toInput` cho 3 rồi 2 member `front`.
  - `numeric inputs`: `''`, `'abc'`, `-5`, `NaN` giữ giá trị cũ; `'113'` → 113; số lẻ làm tròn xuống; cost tối đa 999, bond tối đa 99999.
  - `load drops unknown servants and CEs`; `load falls back on corrupt JSON, wrong types, or a storage that throws`; `save` không ném lỗi khi storage ném lỗi; `save` rồi `load` trả lại đúng state.
  - `enabledCes` = CE mana trừ `disabledMana`, cộng `enabledCampaign`. CE mana mới xuất hiện trong dữ liệu thì tự bật.
  - `pinned` bị xóa về `null` khi chuyển sang quest hoặc loại support chỉ cho 1 CE mà đang ghim 2.
- [ ] **Step 2: Chạy `node --test`.** Mong đợi: FAIL.
- [ ] **Step 3: Viết `quests.js` và `state.js`.**
- [ ] **Step 4: Chạy `node --test`.** Mong đợi: PASS.
- [ ] **Step 5: Commit** `feat: quest rules and saved state`.

---

### Task 5: Hàm hiển thị

**Files:**
- Create: `site/js/i18n.js`, `site/js/render.js`
- Test: `tests/render.test.mjs`

**Interfaces:**
- Consumes: `State`, `classProblems`, `allowedGroup` (Task 4); `Option`, `SupportRow` (Task 2, 3).
- `i18n.js` xuất `t(lang, key, params?) → string`, `STRINGS = {en, ja}`, `className(classTrait, lang)`, `servantName(s, lang)` và `ceName(ce, lang)` (`ja` dùng `name`, `en` dùng `nameEn`, thiếu thì dùng `name`). Key không tồn tại thì ném lỗi.
- Produces trong `render.js` (đều trả chuỗi HTML theo `state.lang`, mọi chữ từ dữ liệu phải escape):
  - `renderQuestBar(state)`, `renderTeam(state, data)`, `renderResult(vm)`, `renderPicker({query, cls, rarity, state, data})`, `renderCeList(state, data)`
  - `filterServants({query, cls, rarity, group}, data) → Servant[]`
  - `vm = {state, data, result, activeId, target, table, perServant, problems}`
  - Phần tử bấm được mang `data-action` và tham số `data-*`, trùng tên action của Task 4, cộng `openPicker`, `openCeList`, `showOption{id}`, `setTarget{no}`, `togglePerServant`, `toggleParts{no}`, `close`.

**Chữ cố định** (các chữ khác người xây tự đặt, đủ cả hai ngôn ngữ):

| Ý | en | ja |
|---|---|---|
| tab `total` | Highest total | 合計最大 |
| tab `starSupport` | ★ via support | ★優先（サポートのみ） |
| tab `starMax` | ★ maximum | ★優先（最大） |
| tab `even` | Balanced | 均等 |
| phương án gộp | Also: {tab} | {tab}も同じ |
| slot tốn cost | Normal slots | 通常枠 |
| slot miễn phí | Grand slot (0 cost) | グランド枠（コスト0） |
| CE của support | Borrow a support wearing | 借りるサポートの礼装 |
| support Grand | Any {class} Grand | {class}のグランドなら誰でも |
| support thường | Any servant | サーヴァントは誰でも |
| tiêu đề bảng | Which support CEs to look for | おすすめのサポート礼装 |
| ô chọn ưu tiên | Prioritize | 優先 |
| cả đội | Whole team | 全員 |
| dòng 1 CE | If they only have 1 bond CE | 絆礼装が1枚だけの場合 |
| mỗi người nên mượn gì | Best support for each servant | サーヴァント別おすすめ |
| ghi chú dạng | Use ascension {n} (nhiều: "2 or 3") | 第{n}再臨にする (nhiều: "第2または第3再臨にする") |
| chỉ costume | Costume required | 霊衣が必要 |
| `EMPTY` | Pick at least one servant to start. | サーヴァントを1騎以上選んでください。 |
| `SERVANT_COST` | Servants alone cost {x}, over the limit of {y}. | サーヴァントだけでコスト{x}、上限{y}を超えています。 |
| `NO_RECEIVER` | Everyone on the team is at their bond cap. | 全員が絆上限に達しています。 |
| sai class | Grand quests allow one class only. Not allowed: {names}. | 冠位研鑽戦は同じクラスのみ編成できます。対象外：{names} |
| không tìm thấy | No servants found. | 該当するサーヴァントがいません。 |
| lỗi tải | Could not load the data. / Retry | データを読み込めませんでした。/ 再試行 |
| ngày dữ liệu | Data: 2026-12-28 | データ: 2026-12-28 |

Số dạng `51,306`, % dạng `+90%` và `+2.5%` ở cả hai ngôn ngữ. Extra Ⅰ / Extra Ⅱ là `Extra I`, `Extra II` / `エクストラⅠ`, `エクストラⅡ`.

- [ ] **Step 1: Viết test** bằng `mini.json`, so chuỗi con (`lang: 'en'` nếu không ghi khác):
  - `STRINGS.en` và `STRINGS.ja` có đúng cùng bộ key, cùng tham số `{…}`, không giá trị nào rỗng.
  - Cùng một kết quả ở `lang: 'ja'` có `合計最大`, `グランド枠（コスト0）`, nhãn CE tiếng Nhật, và không còn `Highest total`.
  - `renderResult` của `riderTeam` có `51,306`, `106/118`, `+110%`, `+70%`, `11,185`; phần `Grand slot (0 cost)` có đúng 1 CE; mỗi CE có `<img` và nhãn tác dụng.
  - Mỗi dòng bảng support có cả % của người được ưu tiên lẫn tổng; `target` là 108 thì dòng đầu có `+75%` và `48,497`.
  - `mixedTeam`: có `Use ascension 1`, không có `Grand slot`, tab gộp ghi `Also: Balanced`.
  - `problems` khác rỗng: có thông báo sai class kèm tên, không có tổng bond.
  - Ba thông báo lỗi còn lại.
  - Tên servant `<img src=x onerror=1>` được escape ở mọi hàm.
  - `filterServants`: khớp tên Nhật, tên Anh không phân biệt hoa thường và dấu, khớp đúng số `no`; chữ và số toàn khổ (`３０`) được chuẩn hóa NFKC; `group` lọc đúng nhóm class.
  - Hai servant trùng tên hiện kèm class và số.
  - `renderPicker` không có kết quả thì hiện `No servants found.`
- [ ] **Step 2: Chạy `node --test`.** Mong đợi: FAIL.
- [ ] **Step 3: Viết `render.js`.**
- [ ] **Step 4: Chạy `node --test`.** Mong đợi: PASS.
- [ ] **Step 5: Commit** `feat: render team, results and picker`.

---

### Task 6: Trang chạy được

**Files:**
- Create: `site/index.html`, `site/style.css`, `site/js/app.js`, `scripts/serve.mjs`, `README.md`
- Test: `tests/serve.test.mjs`

**Interfaces:**
- Consumes: mọi module trong `site/js/`.
- Produces: `createServer(rootDir) → http.Server` trong `scripts/serve.mjs`; `npm run serve` mở ở `http://localhost:8080`.

**Hành vi `app.js`:** tải `data/data.json`; `load` state; vẽ. Một bộ nghe sự kiện chung đọc `data-action`, gọi `reduce`, `save`, vẽ lại. Khi vẽ lại phải giữ focus và vị trí con trỏ của ô đang nhập. Tải dữ liệu lỗi → chữ "lỗi tải" và nút thử lại của Task 5. Bấm một dòng trong bảng support → `pinSupport` với các CE của dòng đó; khi đang ghim hiện nút bỏ ghim (`Clear support` / `サポート指定を解除`). Đầu trang có ngày dữ liệu và nút `EN / 日本語`; đổi ngôn ngữ thì cập nhật cả `<html lang>` và tiêu đề trang; chân trang ghi nguồn Atlas Academy và appmedia, và rằng đây là trang của fan, không liên quan TYPE-MOON.

- [ ] **Step 1: Viết `tests/serve.test.mjs`:** `/` trả `index.html` kiểu `text/html`; `/js/engine.js` kiểu `text/javascript`; đường dẫn có `..%2f` trả 403 hoặc 404; file không có trả 404.
- [ ] **Step 2: Chạy `node --test`.** Mong đợi: FAIL.
- [ ] **Step 3: Viết `serve.mjs`, `index.html`, `app.js`, `style.css`.** Trước khi viết CSS, dùng skill `frontend-design:frontend-design`. Bố cục theo sơ đồ ở mục 5 của spec: thanh quest, lưới đội 2 hàng × 3 ô, kết quả. Có giao diện sáng và tối theo hệ thống; vùng bấm tối thiểu 40px; ảnh lỗi thì hiện số `no`.
- [ ] **Step 4: Chạy `node --test`.** Mong đợi: PASS.
- [ ] **Step 5: Kiểm tra trên trình duyệt thật.** Chạy `npm run serve`, mở bằng Edge hoặc Chrome (có sẵn trên máy; chụp màn hình được bằng `--headless --screenshot`), ở bề rộng 360px và 1280px. Kết quả phải đạt:
  - Chọn 30, 108, 24, 23, 27 ở map Grand Ⅶ → tổng 51,306. Đánh ★ 108 → `★ maximum` là 46,219.
  - Ô `Prioritize` chọn 108 → dòng đầu là 2142 + 2583, 48,497. Bấm dòng đó → support bị ghim, CE của mình tính lại.
  - Đổi sang free quest rồi đổi lại → Grand vẫn là 30.
  - Bấm `日本語` → toàn bộ chữ, tên servant và CE đổi sang tiếng Nhật, không sót chữ tiếng Anh ngoài tên riêng; bấm `EN` thì ngược lại.
  - Tải lại trang → đội và ngôn ngữ còn nguyên.
  - Đổi tên tạm `data.json` → hiện thông báo lỗi và nút thử lại, trả tên file lại như cũ.
  - Không có lỗi trong console, không cuộn ngang ở 360px.
- [ ] **Step 6: Viết `README.md`** tiếng Việt: tool làm gì, cách chạy (`npm run serve`), cập nhật dữ liệu (`npm run data`), test (`npm test`), nguồn dữ liệu, cách thêm override.
- [ ] **Step 7: Commit** `feat: static page`.

---

### Task 7: Cập nhật và đăng tự động

**Files:**
- Create: `.github/workflows/update.yml`
- Modify: `scripts/build-data.mjs`, `README.md`
- Test: `tests/build-data.test.mjs`

**Interfaces:**
- Consumes: `transform`, `checkRegression` (Task 1).
- Produces: `sameContent(a, b) → boolean` xuất từ `scripts/lib/transform.mjs`: so hai `data`, bỏ qua `generatedAt`.

**Workflow:** chạy mỗi ngày `0 21 * * *` (04:00 giờ Việt Nam), khi push vào `main`, và chạy tay. Các bước: checkout → Node 20 → `node --test` → `npm run data` (bỏ qua khi push) → commit `site/data/data.json` nếu nội dung đổi → đăng thư mục `site` lên Pages **trong cùng workflow**, vì commit bằng `GITHUB_TOKEN` không kích hoạt workflow khác. Quyền: `contents: write`, `pages: write`, `id-token: write`; `concurrency: pages`. Bước dữ liệu lỗi thì dừng workflow, bản đang chạy trên Pages giữ nguyên và GitHub gửi mail báo lỗi.

- [ ] **Step 1: Viết test:** `sameContent` là `true` khi chỉ khác `generatedAt`, `false` khi đổi một `hits`. `build-data.mjs` chạy với `ATLAS_BASE` trỏ tới máy chủ giả trả 500 → thoát mã 1, `OUT_FILE` không đổi.
- [ ] **Step 2: Chạy `node --test`.** Mong đợi: FAIL.
- [ ] **Step 3: Viết `sameContent`; cho `build-data.mjs` đọc biến môi trường `ATLAS_BASE`, `OUT_FILE`** (mặc định là địa chỉ và đường dẫn ở Task 1); viết workflow.
- [ ] **Step 4: Chạy `node --test`, rồi `npm run data` thật một lần.** Mong đợi: PASS, mã thoát 0.
- [ ] **Step 5: Thêm vào `README.md` mục "Đăng lên GitHub Pages":** tạo repo, push, Settings → Pages → Source: GitHub Actions; lưu ý GitHub tắt lịch chạy khi repo công khai không có hoạt động 60 ngày và cách bật lại.
- [ ] **Step 6: Commit** `ci: daily data update and pages deploy`.
- [ ] **Step 7: Dừng và hỏi chủ tool** trước khi tạo repo GitHub, push hoặc bật Pages.
