import {test,after,before} from 'node:test';
import assert from 'node:assert/strict';
import {launch,open,decks,paste,upload,file} from './helpers.mjs';
import {combine} from '../study/drive.js';
import {priority} from '../study/local.js';
let env;
before(async()=>env=await launch());
after(()=>env.close());
const notes='CPU là bộ xử lý trung tâm của máy tính.\nRAM là bộ nhớ làm việc tạm thời.';
test('ưu tiên câu sai và gộp Drive theo thời gian',()=>{
  assert.deepEqual(priority([{know:true},{wrong:true},{star:true}]),[1,2]);
  const a={sets:[{id:'1',time:100}],logs:[{id:'L'}]};
  const b={sets:[{id:'1',time:99},{id:'2',time:110}],logs:[{id:'L'}]};
  assert.deepEqual(combine(a,b),{sets:[a.sets[0],b.sets[1]],logs:a.logs});
});
test('AI mô phỏng chỉ giữ đúng trích dẫn',async()=>{
  const p=await open(env);
  await p.evaluate(()=>{window.LanguageModel={availability:async()=> 'available',create:async()=>({
    prompt:async()=>JSON.stringify([{q:'Xử lý lệnh?',a:'CPU',why:'Giải thích',text:'bộ xử lý trung tâm'},{q:'Sai',a:'Sai',why:'Sai',text:'Không có nội dung này'}]),destroy(){}
  })}});
  await p.check('#ai');await paste(p,notes);
  const [d]=await decks(p);
  assert.equal(d.cards.length,1);
  assert.equal(d.cards[0].why,'Giải thích');
  assert.deepEqual(p.outside,[]);
});
test('không có AI vẫn học được',async()=>{
  const p=await open(env);
  await p.evaluate(()=>Object.defineProperty(window,'LanguageModel',{value:undefined}));
  await p.check('#ai');await paste(p,notes);
  assert.equal((await decks(p))[0].cards.length,2);
  assert.deepEqual(p.outside,[]);
});
test('ảnh OCR mô phỏng, tạo bộ và hiện nút ôn ưu tiên',async()=>{
  const p=await open(env);
  const png=await p.screenshot();
  await p.evaluate(t=>{window.Tesseract={createWorker:async()=>({recognize:async()=>({data:{text:t}}),terminate(){}})}},notes);
  await p.check('#ocr');
  await upload(p,[file('anh.png',png)]);
  assert.equal((await decks(p))[0].cards.length,2);
  await p.click('#quiz');await p.click('#begin');
  const [d]=await decks(p);
  await p.locator('.ans').nth(1-d.session.choice.k).click();
  await p.click('text=Về bộ thẻ');await p.click('[data-act="resume"]');
  await p.click('#next');await p.locator('.ans').first().click();await p.click('#next');
  await p.click('text=Về bộ thẻ');await p.click('.focusPlan button');
  assert.equal((await decks(p))[0].session.order[0],d.session.order[0]===0?0:(await decks(p))[0].cards[0].wrong?0:1);
  assert.deepEqual(p.errors,[]);
});