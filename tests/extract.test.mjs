import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extract } from '../study/extract.js';

const make = (text, src = 'bai.txt') => extract([{ src, text }], 50);
const all = (cards) => cards.map((c) => c.q + ' => ' + c.a).join('\n');

test('không tạo thẻ từ code, mục lục, đề bài và thông tin lớp', () => {
  const junk = [
    'TRƯỜNG ĐẠI HỌC ABC',
    'HỌC KỲ 1, 2026 - 2027 (HK261)',
    '02 VÒNG LẶP03 DANH SÁCH',
    'Bài tập 4: Viết chương trình kiểm tra số nguyên tố.',
    'tong += so',
    'so = int(input("Nhập số khác 0:"))',
    'print("Tổng là:", tong)',
    'Yêu cầu: Tính tổng các phần tử trong danh sách.',
  ];
  const cards = make([...junk, 'Vòng lặp while: lặp lại khối lệnh khi điều kiện còn đúng.'].join('\n'));
  assert.deepEqual(
    cards.map((c) => c.a),
    ['Vòng lặp while'],
    all(cards),
  );
});

test('không cắt đôi từ ghép khi đủ dữ liệu', () => {
  const text = [
    'Mỗi chương trình biên dịch cần một chương trình khác để đọc mã nguồn.',
    'Người học viết chú thích để chương trình dễ đọc hơn sau nhiều tháng.',
    'Khi chương trình dừng đột ngột, hãy đọc thông báo lỗi trước tiên.',
    'Tốc độ của chương trình phụ thuộc vào thuật toán được chọn ban đầu.',
    'Thuật toán tốt giúp chương trình chạy nhanh trên dữ liệu lớn.',
    'So sánh hai thuật toán bằng số phép tính mà chúng cần thực hiện.',
  ].join('\n');
  for (const c of make(text).filter((c) => c.kind === 'gap'))
    assert.doesNotMatch(c.q, /chương ____|____ trình|thuật ____|____ toán/, all([c]));
});

test('môn khác vẫn có thẻ: lịch sử, vật lý, tiếng Anh, ghi chú ngắn', () => {
  const history = make(
    [
      'Ngày 02 tháng 9 năm 1945, Hồ Chí Minh đọc Tuyên ngôn Độc lập tại Quảng trường Ba Đình.',
      'Chiến dịch Điện Biên Phủ: 1954',
      'Hiệp định Genève là văn bản chấm dứt chiến tranh ở Đông Dương.',
      'Khoa học lịch sử là ngành nghiên cứu quá khứ của xã hội loài người.',
      'Năm 1930 Đảng Cộng sản Việt Nam được thành lập tại Hương Cảng.',
    ].join('\n'),
  );
  assert.equal(history.length, 5, all(history));
  const physics = make(
    'Vận tốc: v = s/t\ns = 1/2 g t^2\nGia tốc là đại lượng đặc trưng cho sự thay đổi vận tốc.',
  );
  assert.ok(physics.length >= 2, all(physics));
  const english = make(
    'Photosynthesis is the process plants use to turn light into energy.\nOsmosis refers to water moving through a membrane.',
  );
  assert.deepEqual(english.map((c) => c.a).sort(), ['Osmosis', 'Photosynthesis'], all(english));
  assert.ok(make('Cây xanh hấp thụ khí cacbonic và thải ra khí oxy vào ban ngày.').length >= 1);
});
