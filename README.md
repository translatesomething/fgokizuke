# FGO JP: chọn CE bond cho đội

Trang web tĩnh: chọn một đội servant, trang sẽ tính nên đeo những CE bond nào và nên mượn support đeo CE gì. Dành cho server JP, tính mọi CE ở mức max limit break. Giao diện tiếng Anh hoặc tiếng Nhật.

- Mặc định là 冠位研鑽戦 Ⅶ, có 1 Grand của mình (thêm 1 slot CE miễn phí) và 1 support Grand đeo 2 CE bond. Đổi được sang free quest.
- Mỗi servant có % bond từ CE và số bond nhận được. Bấm vào để xem từng CE góp bao nhiêu.
- Các phương án: tổng cao nhất, ưu tiên servant đánh ★ (chỉ đổi support, hoặc đổi tất cả), chia đều.
- Bảng CE support nên tìm, xếp theo cả đội hoặc theo một servant.

## Chạy trên máy

Cần Node.js 20 trở lên, không phải cài thêm gói nào.

```
npm run serve   # mở http://localhost:8080
npm test        # chạy test
npm run check-page   # kiểm tra trang trong Chrome hoặc Edge thật (chuột, bàn phím, tải lỗi)
npm run data    # tải lại dữ liệu từ Atlas Academy (khoảng 92 MB) và ghi site/data/data.json
```

`npm run data` không ghi đè dữ liệu cũ nếu tải lỗi hoặc kết quả bất thường.

## Đăng lên GitHub Pages

1. Tạo repo trên GitHub rồi push nhánh `main` lên.
2. Vào Settings → Pages → Source, chọn **GitHub Actions**.
3. Vào tab Actions, chạy tay workflow "Update and deploy" một lần, hoặc push thêm một commit.

Từ đó workflow tự tải dữ liệu lúc khoảng 04:00 giờ Việt Nam mỗi ngày, commit nếu có thay đổi rồi đăng lại trang. Ngày ghi trên trang là lần cuối dữ liệu thay đổi. Nếu tải lỗi, trang đang chạy vẫn giữ nguyên và GitHub gửi mail báo.

GitHub tự tắt lịch chạy khi repo công khai không có hoạt động trong 60 ngày. Muốn bật lại: tab Actions → "Update and deploy" → **Enable workflow**.

## Khi dữ liệu Atlas sai

Sửa trait của một servant trong `scripts/overrides.json`, rồi chạy lại `npm run data`. Khóa là số thứ tự servant, bên trong là dạng cần sửa (`*` cho mọi dạng) và id trait cần thêm hoặc bỏ:

```json
{ "30": { "*": { "add": [303], "remove": [] } } }
```

Id trait tra ở [apps.atlasacademy.io/db/JP](https://apps.atlasacademy.io/db/JP). Muốn sửa riêng một dạng thì thay `*` bằng `ascension` hoặc `costume` kèm khóa của dạng đó trong dữ liệu Atlas, ví dụ `ascension0`.

## Nguồn

- Servant, CE và ảnh: [Atlas Academy](https://atlasacademy.io/)
- Đối chiếu danh sách CE: [AppMedia](https://appmedia.jp/fategrandorder/78082742)

Trang do fan làm, không liên quan tới TYPE-MOON, Lasengle hay Aniplex.
