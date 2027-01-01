import { clean, wait } from './text.js';
import { recognize } from './local.js';

let libPDF;
export function addText(ctx, src, text) {
  ctx.signal.throwIfAborted();
  let trimmed = text.replace(/\u0000/g, '').trim();
  if (trimmed.length < 2) return;
  if (ctx.extent >= 2000000) return;
  trimmed = trimmed.slice(0, 2000000 - ctx.extent);
  ctx.extent += trimmed.length;
  ctx.docs.push({ src, text: trimmed });
}
async function unzip(data) {
  if (!window.JSZip)
    await new Promise((ok, fail) => {
      const script = document.createElement('script');
      script.src = './jszip.min.js';
      script.onload = ok;
      script.onerror = () => fail(Error('Không tải được thư viện đọc tệp. Hãy tải lại trang.'));
      document.head.append(script);
    });
  return JSZip.loadAsync(data);
}
async function unpack(ctx, f, kind) {
  if (!f || f.dir) return;
  let max = kind === 'string' ? 10e6 : 100e6,
    sz = f._data?.uncompressedSize;
  if (!Number.isFinite(sz) || sz > max || ctx.bytes + sz > 420e6)
    throw Error('Tệp nén quá lớn. Hãy tách nhỏ tài liệu.');
  ctx.bytes += sz;
  return f.async(kind);
}
function getxml(s) {
  let node = new DOMParser().parseFromString(s, 'application/xml');
  if (node.querySelector('parsererror')) throw Error('Không đọc được cấu trúc tài liệu.');
  return node;
}
function tags(node, name) {
  return Array.from(node.getElementsByTagNameNS('*', name));
}
function para(p) {
  return clean(
    tags(p, 't')
      .map((v) => v.textContent)
      .join(''),
  );
}
// Notepad lưu "Unicode" là UTF-16; file tiếng Việt cũ thường là Windows-1258
function decode(ctx, name, data) {
  if (data[0] === 0xff && data[1] === 0xfe) return new TextDecoder('utf-16le').decode(data);
  if (data[0] === 0xfe && data[1] === 0xff) return new TextDecoder('utf-16be').decode(data);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(data);
  } catch {
    ctx.notes.push(name + ' · File không phải UTF-8. Hãy kiểm tra lại dấu tiếng Việt trong thẻ.');
    return new TextDecoder('windows-1258').decode(data).normalize('NFC');
  }
}
export async function readDoc(ctx, name, data) {
  let suffix = name.split('.').pop().toLowerCase(),
    start = ctx.docs.length;
  ctx.status('Đang đọc ' + name + '…');
  await wait();
  if (['txt', 'md', 'tsv'].includes(suffix)) {
    addText(ctx, name, decode(ctx, name, data));
  } else if (suffix === 'docx' || suffix === 'pptx' || suffix === 'zip') {
    let zip = await unzip(data);
    if (suffix === 'zip') {
      let files = Object.values(zip.files).filter(
        (f) => !f.dir && !/(__MACOSX|~\$)/.test(f.name) && /\.(txt|tsv|md|pdf|docx|pptx)$/i.test(f.name),
      );
      if (!files.length) throw Error('ZIP không có tệp hỗ trợ.');
      if (files.length > 80) ctx.notes.push('Chỉ đọc tối đa 80 tệp trong ZIP.');
      for (let f of files.slice(0, 80)) {
        if (ctx.extent >= 2e6 || ctx.signal.aborted) break;
        try {
          await readDoc(ctx, f.name.split('/').pop(), await unpack(ctx, f, 'uint8array'));
        } catch (e) {
          ctx.notes.push(f.name + ' · ' + e.message);
        }
      }
      return;
    }
    if (suffix === 'docx') {
      let xml = getxml(await unpack(ctx, zip.file('word/document.xml'), 'string')),
        lines = [];
      for (let el of Array.from(xml.getElementsByTagNameNS('*', 'body')[0].children)) {
        if (el.localName === 'tbl') {
          for (let tr of tags(el, 'tr'))
            lines.push(
              tags(tr, 'tc')
                .map((c) => tags(c, 'p').map(para).join(' '))
                .join('\t'),
            );
        } else if (el.localName === 'p') lines.push(para(el));
        else lines.push(...tags(el, 'p').map(para));
      }
      addText(ctx, name, lines.join('\n'));
    } else {
      let files = Object.keys(zip.files)
        .filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
      let refs = zip.file('ppt/_rels/presentation.xml.rels'),
        show = zip.file('ppt/presentation.xml');
      if (refs && show) {
        let map = new Map(
          tags(getxml(await unpack(ctx, refs, 'string')), 'Relationship').map((x) => [
            x.getAttribute('Id'),
            'ppt/' + x.getAttribute('Target'),
          ]),
        );
        let order = tags(getxml(await unpack(ctx, show, 'string')), 'sldId').map((x) =>
          map.get(x.getAttribute('r:id')),
        );
        if (order.length && order.every((f) => files.includes(f))) files = order;
      }
      for (let i = 0; i < files.length && ctx.extent < 2e6; i++) {
        let xml = getxml(await unpack(ctx, zip.file(files[i]), 'string'));
        let lines = tags(xml, 'p').map(para).filter(Boolean);
        addText(ctx, name + ' · Slide ' + (i + 1), lines.join('\n'));
        if (i % 20 === 0) await wait();
      }
    }
  } else if (['jpg','jpeg','png','webp'].includes(suffix)) {
    const image = await createImageBitmap(new Blob([data]));
    try {
      const scale = Math.min(1,2400/Math.max(image.width,image.height));
      const canvas = document.createElement('canvas');
      canvas.width=image.width*scale;
      canvas.height=image.height*scale;
      const g=canvas.getContext('2d');
      g.fillStyle='#fff';
      g.fillRect(0,0,canvas.width,canvas.height);
      g.drawImage(image,0,0,canvas.width,canvas.height);
      addText(ctx,name,await recognize(ctx,canvas));
    } finally { image.close(); }
  } else if (suffix === 'pdf') {
    libPDF ??= await import('../pdf.min.js');
    libPDF.GlobalWorkerOptions.workerSrc = './pdf.worker.min.js';
    let task = libPDF.getDocument({
      data,
      isEvalSupported: false,
      disableFontFace: true,
      useSystemFonts: true,
      stopAtErrors: false,
    });
    try {
      let pdf = await task.promise,
        empty = 0;
      for (let i = 1; i <= pdf.numPages && ctx.extent < 2e6; i++) {
        ctx.status(name + ' · Trang ' + i + '/' + pdf.numPages);
        let pg = await pdf.getPage(i),
          items = (await pg.getTextContent()).items,
          lines = [],
          s = '',
          y = null,
          right = 0;
        for (let it of items) {
          if (typeof it.str !== 'string') continue;
          let [x, ty] = it.transform.slice(4);
          if (s && Math.abs(ty - y) > Math.max(3, it.height * 0.55)) {
            lines.push(s);
            s = '';
          }
          if (s && x - right > Math.max(it.height * 1.5, 14)) s += '\t';
          else if (s && x - right > 1) s += ' ';
          s += it.str;
          y = ty;
          right = x + it.width;
          if (it.hasEOL) {
            lines.push(s);
            s = '';
          }
        }
        if (s) lines.push(s);
        let txt = lines.join('\n');
        if(ctx.ocr && txt.trim().length<5){
          const size=pg.getViewport({scale:1});
          const viewport=pg.getViewport({scale:Math.min(3,2200/Math.max(size.width,size.height))});
          const canvas=document.createElement('canvas');
          canvas.width=viewport.width;
          canvas.height=viewport.height;
          await pg.render({canvasContext:canvas.getContext('2d'),viewport}).promise;
          txt=await recognize(ctx,canvas);
        }
        if (txt.trim().length < 5) empty++;
        else addText(ctx, name + ' · Trang ' + i, txt);
        pg.cleanup();
      }
      if (empty)
        ctx.notes.push(name + ' · ' + empty + ' trang ít hoặc không có chữ.' + (ctx.ocr?'':' Thử bật OCR.'));
    } finally {
      await task.destroy();
    }
  } else throw Error('Định dạng chưa hỗ trợ. Hãy chuyển sang DOCX, PPTX, PDF có chữ hoặc TXT.');
  if (ctx.docs.length === start) ctx.notes.push(name + ' · Không tìm thấy văn bản đọc được.');
}
