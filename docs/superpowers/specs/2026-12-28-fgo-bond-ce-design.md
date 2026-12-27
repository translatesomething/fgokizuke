# Thiết kế: tool chọn CE bond cho đội (FGO JP)

Ngày: 2026-12-28. Trạng thái: chờ duyệt.

Ký hiệu nguồn: **[Chủ tool]** là điều chủ tool đã quyết, **[Đề xuất]** là lựa chọn của người thiết kế, sửa được khi duyệt.

## 1. Mục đích

Người chơi FGO JP chọn sẵn một đội, tool trả lời nên lắp CE (craft essence, 概念礼装) nào để cả đội nhận nhiều bond nhất. [Chủ tool]

Hiện nay phải liệt kê servant rồi tự dò từng CE. Trang tham khảo (https://appmedia.jp/fategrandorder/78082742) chỉ cho biết CE nào khớp servant nào, không so sánh tổng lợi ích và không tính cost.

Người dùng: chủ tool và những người chơi JP đã có CE bond max limit break (viết tắt MLB). [Chủ tool]

## 2. Phạm vi

**Làm**
- Chọn đúng một đội, tool tìm bộ CE tốt nhất. [Chủ tool]
- Mọi CE mặc định là MLB, mọi slot đều dành cho CE bond. [Chủ tool]
- Giới hạn cost mặc định 118, đổi được. [Chủ tool]
- Mỗi loại CE chỉ dùng 1 bản trong 5 slot của mình. [Chủ tool]
- Gợi ý CE cho support mượn.
- Chỉ các map farm lại được: 冠位研鑽戦 (map Grand, một servant đeo được nhiều CE) và free quest thường. [Chủ tool]
- Mặc định là map Grand, nơi mượn được 1 support Grand. [Chủ tool]

**Không làm ở bản đầu**
- Chọn đội từ một danh sách servant dài. Có thể thêm sau trên cùng phần tính toán. [Chủ tool]
- Khóa slot cho CE sát thương/NP. [Chủ tool]
- Quest chỉ đánh một lần: 終章, 冠位認定戦, quest cốt truyện. Các trận 追憶戦 của 終章 chỉ mở khi raid boss còn sống, raid đã kết thúc. [Chủ tool]
- CE chưa MLB, server khác JP, đăng nhập, lưu trên máy chủ.
- CE chỉ có tác dụng trong event, Teapot, bonus riêng của từng quest (ví dụ kỹ năng của マシュ ở quest cốt truyện).

**Coi là thất bại nếu**
- Gợi ý bộ CE vượt cost, hoặc trùng CE trong đội của mình.
- Tính 15% của Teatime khi CE nằm trên servant của mình.
- Dữ liệu cũ hoặc sai mà trang không cho biết.

## 3. Luật tính

Với mỗi servant của mình:

```
A = floor(bond_quest × (1 + vị_trí))
B = floor(A × (1 + tổng_%_CE + bonus_bond15))
bond = B + cộng_thẳng
```

- `vị_trí` = 20% nếu servant đứng hàng trước, cộng 4% cho cả đội nếu support đứng hàng trước.
- `tổng_%_CE` = tổng % của mọi CE trong đội, gồm cả CE của support, mà servant đó thỏa điều kiện. CE tác dụng lên cả đội, kể cả hàng sau, nên CE nằm trên ai không quan trọng. Ngoại lệ duy nhất là CE của support.
- `bonus_bond15` = 25% cho mỗi servant của mình đang bật công tắc "Bond 15 trở lên".
- `cộng_thẳng` = CE cộng điểm cố định (nhóm 英霊肖像, +50).
- Phải làm tròn đúng ở từng bước, tránh sai số số thực (dùng số nguyên, ví dụ phần nghìn).

Nguồn: mã của tool tính bond appmedia (https://appmedia.jp/?p=6486721). Đã đối chiếu với một người chơi báo thực nhận 3021 ở quest 855 bond: `floor(floor(855 × 1,24) × 2,85) = 3021`. Ca đó gồm hàng trước + support, 110% CE và 3 bonus bond 15.

**Các phương án gợi ý** [Chủ tool muốn có nhiều phương án; các kiểu dưới đây là Đề xuất]

| Phương án | Cách xếp hạng |
|---|---|
| **Tổng cao nhất** (mặc định) | tổng `bond` của các servant của mình lớn nhất |
| **Ưu tiên ★ bằng support** | giữ bộ CE của mình như "Tổng cao nhất", chỉ chọn CE support sao cho tổng `bond` của các servant ★ lớn nhất, rồi mới tới tổng cả đội |
| **Ưu tiên ★ tối đa** | đổi cả CE của mình lẫn CE support để tổng `bond` của các servant ★ lớn nhất, rồi mới tới tổng cả đội |
| **Chia đều** | % CE của servant thấp nhất trong đội lớn nhất, rồi mới tới tổng cả đội |

Hai phương án "Ưu tiên ★" chỉ có khi đánh dấu ít nhất một servant. Phương án nào trùng kết quả với phương án trước thì gộp lại và ghi chú, ví dụ "cũng là phương án chia đều". Servant không còn nhận bond không được tính ở mọi kiểu.

**Quy tắc so sánh:** Khi so sánh các bộ CE thì dùng giá trị **chưa làm tròn**, chỉ làm tròn khi hiển thị. Bằng nhau thì ưu tiên bộ tốn ít cost hơn, rồi tới số CE nhỏ hơn. CE không giúp được ai thì để trống slot. Support không nhận bond. [Đề xuất]

**Trạng thái bond:** mỗi servant của mình có hai công tắc độc lập:
- "Còn nhận bond" (mặc định bật). Tắt khi đã kẹt trần; servant đó không tính vào tổng.
- "Bond 15 trở lên" (mặc định tắt). Bật thì cả đội +25%. Servant bond 15 đã mở trần 16 vẫn nhận bond, nên hai công tắc phải tách riêng.

Bonus này cộng chung nhóm với % CE và như nhau cho mọi người, nên chỉ đổi số bond, không đổi bộ CE được chọn.

**Ràng buộc**
- Đội có 1–5 servant của mình, cộng 1 support. Hàng trước tối đa 3 chỗ, hàng sau tối đa 3 chỗ, tính cả support. Không chọn trùng servant.
- Tổng cost servant + CE của mình ≤ giới hạn cost. Support và CE của support không tốn cost.
- Số slot CE theo mục "Slot CE và Grand Servant" bên dưới. Slot được để trống nếu hết cost.
- CE của support được phép trùng với CE của mình vì là acc khác.
- Teatime (số 910): 5% khi mình đeo, 15% khi support mượn đeo. [Chủ tool]
- Nếu riêng servant đã vượt giới hạn cost: báo rõ, không đưa ra bộ CE.

**Slot CE và Grand Servant**

Nguồn: thông báo chính thức (https://news.fate-go.jp/2025/grand_graph_system/), hướng dẫn của appmedia (https://appmedia.jp/fategrandorder/78920129) và dữ liệu quest của Atlas, xem ngày 2026-12-28.

Trong quest có slot Grand, servant Grand đứng ở slot đó đeo được 3 CE cùng lúc:

| Slot | Đeo được gì | Cost | Có giúp tăng bond |
|---|---|---|---|
| Thường | mọi CE, gồm CE bond | có | có |
| CE bond riêng (絆礼装) | CE riêng của chính servant đó | 0 | không, tool bỏ qua |
| Phần thưởng (報酬アップ) | CE chỉ tăng phần thưởng, gồm mọi CE bond ở mục 4 | **0** | **có** |

Vậy với mục đích của tool, một servant Grand có **2 slot dùng được: 1 tốn cost, 1 miễn phí**. Ở quest thường hoặc khi không đứng ở slot Grand, servant Grand chỉ có 1 slot như mọi servant.

| Trường hợp | CE tối đa của mình | CE của support |
|---|---|---|
| Free quest thường | 5 (tốn cost) | 1 |
| 冠位研鑽戦 (mặc định): đúng 1 Grand của mình, cả đội cùng class | 5 tốn cost + 1 miễn phí | Grand: 2, thường: 1 |

Quy tắc kèm theo:
- CE của mình vẫn không được trùng trên toàn đội, kể cả giữa slot thường và slot miễn phí.
- Hai CE của support Grand phải khác nhau, nhưng được trùng với CE của mình. Cả hai đều tính là support, nên Teatime được 15%.
- Khi CE có cost khác nhau, slot miễn phí phải nhận một CE thuộc loại đắt nhất.
- Ai đeo CE nào không làm đổi bond của đội. Vì vậy sau khi chọn xong bộ CE tốt nhất cho đội mình, 2 slot của Grand (slot miễn phí trước, rồi slot thường) nhận CE có ích nhất cho người mượn: % khi làm support × (1 + tỉ lệ servant cùng nhóm class được hưởng) / 2, để CE 20% luôn đứng trên CE 10%, và Teatime 15% chỉ thua CE 20% mà hơn nửa class được hưởng. [Chủ tool, 2026-12-28; cách đo là Đề xuất]
- Hết cost vẫn dùng được slot miễn phí. Đội 5 servant 5★ (cost 80, giới hạn 118) đeo được 3 CE ở free quest, 4 CE ở 冠位研鑽戦.
- Không đưa điều kiện chọn Grand (Lv.100, skill 10/10/10) vào tool; người dùng tự đánh dấu.

**Dạng ascension/costume:** 17 servant có bộ trait thay đổi theo dạng tới mức đổi CE khớp. Tool chọn dạng cho nhiều bond nhất ứng với từng bộ CE. Nếu bằng nhau, ưu tiên ascension trước costume. Khi dạng ảnh hưởng tới kết quả thì ghi rõ, ví dụ "để ascension 1". Tool coi như người dùng có đủ ascension và costume; có một công tắc chung "không dùng costume" cho người chưa mở. [Đề xuất]

Tool phải cho kết quả tốt nhất thật, không phải gần đúng. Vì so sánh bằng giá trị chưa làm tròn nên các CE cộng độc lập với nhau. Với "Tổng cao nhất" và hai kiểu "Ưu tiên ★", khi đã cố định dạng của từng servant thì chỉ cần lấy những CE đóng góp nhiều nhất trong giới hạn slot và cost. "Chia đều" thì phải xét các tổ hợp CE; nhiều tổ hợp cho cùng bộ % nên gộp lại còn rất ít (đội Rider mẫu: 230 bộ của mình × 38 bộ support, các kiểu tính xong dưới 0,1 giây).

## 4. Các CE được xét

Lấy tự động từ Atlas: mọi CE có hiệu ứng `servantFriendshipUp` và không gắn với event (`EventId`).

| Nhóm | Số lượng | Cost | Mặc định |
|---|---|---|---|
| `svtEquipManaExchange`: 13 CE 20%, Lunchtime 10%, Teatime 5/15%, bốn CE 5%, ba CE 2,5% | 22 | 12 | bật |
| `svtEquipCampaign`: 英霊逢魔 (10% cho servant Fate/stay night), 英霊極点 (2%), 英霊肖像 (+50) | 38 | 9 / 9 / 5 | bật [Chủ tool, 2026-12-28] |

Nhóm campaign bật sẵn để tận dụng cost và slot còn thừa: thử 300 đội ngẫu nhiên thì 146 đội còn chỗ và cả 146 đều tăng bond. Có danh sách để người dùng tắt từng CE hoặc cả nhóm mà mình không có. Lựa chọn được nhớ lại. [Đề xuất]

CE của support luôn được chọn từ toàn bộ nhóm `svtEquipManaExchange`, không phụ thuộc danh sách người dùng đã tắt, vì đó là CE của người khác. Người dùng cũng có thể chỉ định sẵn CE support đang đeo (hoặc "không có CE bond"); khi đó tool chỉ tìm CE của mình. [Đề xuất]

## 5. Màn hình

Một trang duy nhất, dùng tốt trên điện thoại. Giao diện tiếng Anh hoặc tiếng Nhật [Chủ tool], có nút đổi EN / 日本語, lần đầu mở thì theo ngôn ngữ trình duyệt (tiếng Nhật nếu là `ja`, còn lại là tiếng Anh) [Đề xuất]. Chữ tiếng Việt trong sơ đồ dưới đây chỉ để dễ đọc khi duyệt.

```
 FGO JP · Lắp CE bond                 Dữ liệu: 28/12/2026
 Quest [冠位研鑽戦 Ⅶ          v]  Bond [4748]  Cost [118]
 ┌ Đội (Rider) ─────────────────────────────────────────┐
 │ Trước  [Martha G ] [Iskandar] [SUPPORT G]            │
 │ Sau    [Georgios ] [Medusa  ] [Ushiwakamaru]         │
 └──────────────────────────────────────────────────────┘
 ┌ Nên lắp ─────────────────────────────────────────────┐
 │ [Tổng cao nhất] [★ bằng support] [★ tối đa] [Chia đều]
 │ Slot thường (5):    (ảnh) +20% Rider          ...    │
 │ Slot Grand, 0 cost: (ảnh) +5% tất cả                 │
 │ Mượn support: Rider Grand bất kỳ, đang đeo           │
 │                     (ảnh) +20% Rider                 │
 │                     (ảnh) +15% tất cả (Teatime)      │
 │ Cost 106/118 · Tổng 51.306 bond mỗi lượt             │
 ├──────────────────────────────────────────────────────┤
 │ Martha       +90%   11.185                           │
 │ Iskandar ★   +70%   10.007                           │
 │ Georgios     +90%    9.380                           │
 │ Medusa       +110%  10.367                           │
 │ Ushiwakamaru +110%  10.367                           │
 ├──────────────────────────────────────────────────────┤
 │ Nên mượn support đeo gì?   Ưu tiên cho [Iskandar  v] │
 │ 1 (ảnh)(ảnh) Rider + Trung lập   Iskandar +75%  48.497│
 │ 2 (ảnh)(ảnh) Tất cả 15% + Rider  Iskandar +70%  51.306│
 └──────────────────────────────────────────────────────┘
```

- **Mặc định khi mở trang:** 冠位研鑽戦 Ⅶ (4748 bond), 1 Grand của mình và 1 support Grand mượn ở hàng trước, đeo 2 CE bond. [Chủ tool chọn map Grand; độ khó Ⅶ là Đề xuất]
- **Đổi được loại quest:** 冠位研鑽戦 Ⅰ–Ⅶ (3164, 3385, 3622, 3876, 4147, 4438, 4748) hoặc free quest thường (nhập bond, điền sẵn 3797, không có slot Grand, không giới hạn class). [Đề xuất]
- Nút "G" đánh dấu servant là Grand, chỉ hiện ở 冠位研鑽戦. Support cũng có nút này, mặc định bật. Servant đầu tiên được chọn quyết định class của đội: 7 class thường phải cùng class, còn Extra thì cùng nhóm Extra Ⅰ hoặc Extra Ⅱ. Sau đó bảng chọn chỉ hiện servant hợp lệ. Servant đầu tiên được đánh dấu Grand sẵn, bấm "G" ở người khác thì dấu chuyển sang người đó, nên luôn có đúng 1 Grand. [Đề xuất]
- Vị trí cụ thể của slot Grand trong 冠位研鑽戦 không ảnh hưởng tới việc chọn CE, nên cho đặt Grand ở bất kỳ vị trí nào của mình.
- Bấm vào một ô để mở bảng chọn servant. Tìm theo tên Nhật, tên Anh hoặc số thứ tự; lọc theo class và độ hiếm.
- Support có thể chuyển giữa hàng trước và hàng sau, mặc định hàng trước. Không cần chọn servant support.
- Mỗi servant có hai công tắc bond ở mục 3 và nút ★ ưu tiên.
- **Mỗi servant trong kết quả luôn hiện % bond từ CE và số bond nhận được.** Bấm vào thì thấy từng CE góp bao nhiêu %. [Chủ tool]
- Các phương án ở mục 3 là các thẻ để bấm qua lại, mỗi thẻ ghi sẵn tổng bond để so sánh nhanh.
- **Support mượn:** tool gợi ý class, có phải Grand không và CE cần tìm, không gợi ý tên servant. Support là ai không làm đổi số bond; sức đánh của support thì tool không biết. [Đề xuất]
- Kết quả tự tính lại khi đổi bất cứ thứ gì, không cần nút bấm.
- CE luôn hiện kèm ảnh và tác dụng ngắn theo ngôn ngữ đang chọn, ví dụ "+20% · Lawful + Female" hoặc "+20% · 秩序 + 女性", không chỉ hiện tên. Phần support ghi rõ là mượn support đang đeo CE này. [Đề xuất]
- Mỗi phương án là một bộ (CE của mình + CE support), tách rõ slot thường và slot miễn phí. 
- **Bảng "nên mượn support đeo CE gì"** nằm dưới mỗi phương án, có ô "Ưu tiên cho": cả đội (mặc định) hoặc một servant trong đội. [Chủ tool]
  - Chọn "cả đội": xếp các cặp CE support theo tổng bond.
  - Chọn một servant: xếp theo % của servant đó, bằng nhau thì theo tổng bond. Mỗi dòng luôn hiện cả % của servant đó lẫn tổng cả đội, để thấy cái giá phải trả.
  - Trong bảng này CE của mình được giữ nguyên theo phương án đang xem. Bấm vào một dòng là áp dụng cặp CE đó và tính lại bộ CE của mình.
  - Hiện 5 dòng, thêm một dòng cho trường hợp chỉ mượn được support có 1 CE bond. Cặp cho kết quả y hệt nhau thì gộp một dòng. [Đề xuất]
  - Có chế độ xem nhanh "mỗi người nên mượn gì": mỗi servant một dòng, ghi cặp CE support tốt nhất cho người đó. [Đề xuất]
- Số bond của quest gần như không đổi bộ CE được chọn, chỉ đổi số bond hiển thị. 3797 là free quest cao nhất trong danh sách của appmedia, không tính 冠位研鑽戦.
- Đội, quest, cost, các công tắc và danh sách CE được lưu trong trình duyệt.
- Tên servant không duy nhất (có nhiều ジャンヌ・ダルク), nên danh sách phải hiện class và mọi xử lý dùng `collectionNo`.

## 6. Dữ liệu

Nguồn: Atlas Academy, `https://api.atlasacademy.io/export/JP/`. Dùng `nice_servant.json` (70 MB), `nice_equip.json` (22 MB) và `basic_servant_lang_en.json`, `basic_equip_lang_en.json` cho tên tiếng Anh. Script lọc còn một file nhỏ để trang tải.

Những chỗ dễ sai, đã kiểm chứng ngày 2026-12-28:

- **Servant:** lấy `type` là `normal` hoặc `heroine` và `collectionNo > 0`. Bốn mục có `collectionNo = 0` không phải servant người chơi sở hữu.
- **Trait theo dạng:** lấy từ `ascensionAdd.individuality.ascension` và `.costume`; đây là bộ trait **thay thế**, không phải cộng thêm. Nếu trống thì dùng `traits`. Costume có danh sách trait trống thì bỏ qua (ví dụ costume của デメテル). Khóa `0` là ascension 1 trong game.
- **Thuộc tính theo dạng:** nếu `ascensionAdd.attribute` có giá trị cho dạng đó thì nó thay thuộc tính trong danh sách trait. Danh sách trait vẫn ghi thuộc tính gốc, nên bỏ bước này sẽ sai ở デメテル, ひびき＆千鍵, 久遠寺有珠 và Ｕ－オルガマリー.
- **Trait thêm:** phải cộng `traitAdd` đang hiệu lực, `eventId = 0`, đúng `limitCount` (-1 là mọi dạng). Thiếu bước này thì CE "Kemono" (số 1949) bị thiếu khoảng 20 servant; con số đúng là 62 (chỉ tính `collectionNo > 0`). Phải cộng cho cả servant chỉ có một dạng. Mục có `condType` khác `none` thì bỏ qua, chỉ báo khi trait đó liên quan tới một CE bond.
- **Điều kiện CE:** nếu `overWriteTvalsList` có dữ liệu thì đó là HOẶC giữa các nhóm, VÀ trong từng nhóm. Nếu không thì `functvals` là HOẶC. Cả hai trống là áp dụng cho tất cả.
- **Giá trị CE:** lấy skill bản MLB (`condLimitCount` cao nhất). `RateCount` chia 10 ra %. `AddCount` là cộng thẳng. Giá trị khi là support nằm ở `followerVals`, nếu không có thì bằng giá trị thường.
- **Cost của マシュ:** 0, nhưng một số costume đổi thành 16 (`overwriteCost`). Dùng cost 0.
- **Ảnh:** dùng thẳng link `static.atlasacademy.io`.

Đối chiếu với appmedia: 475/479 mục trùng kết quả 13 CE 20%. Với servant từ số 370 trở đi chỉ so gần đúng, vì hai bên đánh số lệch nhau. Bốn mục lệch:
- Hai mục Olga Marie: appmedia tách thành hai, Atlas để một servant nhiều dạng. Không phải lỗi.
- デメテル và シリウス (dạng ascension 3 của ひびき＆千鍵, số 416): appmedia đúng. Cả hai thành thuộc tính Sao ở ascension 3, nằm ở field `ascensionAdd.attribute`.

Cần có một file sửa tay nhỏ để ghi đè trait khi Atlas sai. [Đề xuất]

**Cập nhật hằng ngày:** một tác vụ tự động tải dữ liệu, lọc, kiểm tra rồi mới đăng. Nếu tải lỗi, số servant hoặc số CE giảm, hay gặp CE bond có điều kiện không hiểu được, thì giữ nguyên dữ liệu cũ và báo lỗi. Trang luôn hiện ngày dữ liệu.

## 7. Cách xây

| Cách | Ưu | Nhược | |
|---|---|---|---|
| **A. Web tĩnh, dữ liệu tự cập nhật** | Gửi link là dùng, chạy trên điện thoại, servant/CE mới tự có | Cần repo GitHub | **Chủ tool chọn** |
| B. Một file HTML | Không cần host | Phải tạo và gửi lại file mỗi khi có servant mới, khó dùng trên điện thoại | |
| Trang tải thẳng từ Atlas | Không cần bước lọc | Hơn 90 MB mỗi lần mở | Loại |

Lựa chọn kỹ thuật [Đề xuất]:
- HTML/CSS/JavaScript thuần, không framework, không bước build giao diện.
- Script lọc dữ liệu và test chạy bằng Node (máy chủ tool đã có sẵn). Phần tính toán là một module riêng, dùng chung cho trang và test.
- GitHub Pages để đăng, GitHub Actions để cập nhật hằng ngày. GitHub tắt lịch chạy của repo công khai không có hoạt động trong 60 ngày, nên file dữ liệu cần được commit khi có thay đổi.
- Thư mục dự án: `fgokizuke`.

Việc tạo repo và đăng lên GitHub cần tài khoản của chủ tool và chỉ làm khi được đồng ý. Trước đó mọi thứ chạy được trên máy.

## 8. Kiểm chứng

- **Slot Grand** (cùng dữ liệu, cost 118):

| Ca | CE của mình | CE support | Cost | Tổng bond |
|---|---|---|---|---|
| 冠位研鑽戦 Rider Ⅶ (4748): trước 30 (Grand), 108; sau 24, 23, 27; support Grand hàng trước | 330, 910, 2052, 2142, 2209, 2509 | 910, 2142 | 106 | 51.306 |

- **Các phương án**, cùng đội Rider ở trên:

| Phương án | % theo thứ tự 30, 108, 24, 23, 27 | Tổng bond |
|---|---|---|
| Tổng cao nhất | 90, 70, 90, 110, 110 | 51.306 |
| Ưu tiên ★ bằng support, ★ = 108 (support 2142 + 2583) | 75, 75, 75, 95, 95 | 48.497 |
| Ưu tiên ★ tối đa, ★ = 108 (của mình 330, 910, 1080, 1121, 2142, 2583; support 2142 + 2583) | 65, 105, 65, 65, 65 | 46.219 |
| Chia đều | 90, 90, 90, 90, 90 | 50.510 |

- **Cặp CE support tốt nhất cho từng servant**, giữ CE của mình theo "Tổng cao nhất":

| Ưu tiên | CE support | % của người đó | Tổng bond |
|---|---|---|---|
| 30 | 2052 + 2142 | 95 | 49.484 |
| 108 | 2142 + 2583 | 75 | 48.497 |
| 24 | 2052 + 2142 | 95 | 49.484 |
| 23, 27 | 2142 + 2209 (hoặc 2142 + 2509, bằng nhau) | 115 | 49.293 |

- **Công thức:** ca 855 → 3021 ở mục 3.
- **Ca mẫu** (dữ liệu ngày 2026-12-28; bond quest 3797; support hàng trước; chỉ nhóm mana prism; không ai bond 15). Đội theo `collectionNo`: hàng trước 2, 216; hàng sau 385, 30, 24. Tổng cost servant 64.

| Cost tối đa | CE của mình | CE support | Tổng cost | Tổng bond |
|---|---|---|---|---|
| 118 | 330, 2052, 2142, 2233 | 2233 | 112 | 35.199 |
| 100 | 330, 2052, 2233 | 2233 | 100 | 33.619 |

  Ở cả hai ca, 385 phải được gợi ý ascension 1. Với cost 118, các dòng support tiếp theo là 2052 (35.046) và 910 (34.925), CE của mình giữ nguyên.
- **Trait:** số servant khớp mỗi CE 20% (tính `collectionNo > 0`) được in ra khi cập nhật dữ liệu để soát.
- **Ràng buộc:** quest thường không bao giờ dùng slot miễn phí, không bao giờ vượt cost, không trùng CE của mình, Teatime chỉ 15% ở support.
- **Tối ưu:** nếu dùng thuật toán nhanh, phải so với cách duyệt hết trên nhiều đội ngẫu nhiên.

## 9. Để người xây quyết

Cấu trúc file, thuật toán tìm kiếm, định dạng dữ liệu đã lọc, phong cách hình ảnh chi tiết, cách hiển thị bộ lọc servant.
