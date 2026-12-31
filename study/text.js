export const esc = (x) =>
    String(x ?? '').replace(
      /[&<>"']/g,
      (s) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[s],
    ),
  mix = (a) => {
    a = [...a];
    for (let i = a.length - 1; i; i--) {
      if (i < 0) break;
      let j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  },
  key = (s) =>
    s
      .normalize('NFC')
      .toLocaleLowerCase('vi')
      .replace(/[^\p{L}\p{N}+#]+/gu, ' ')
      .trim(),
  tidy = (s) =>
    s
      .normalize('NFC')
      .replace(/[\u0000-\u0008\u200B\uFEFF]/g, '')
      .replace(/\s+/g, ' ')
      .trim(),
  // bỏ dấu đầu dòng, nhưng giữ dấu trừ của số âm
  clean = (s) => tidy(s).replace(/^(?:[•▪►◆→✓✔❖❑➢■□*●◦]|[–—-](?!\d))\s*/u, ''),
  uid = () => crypto.randomUUID(),
  wait = () => new Promise((r) => setTimeout(r, 0));
