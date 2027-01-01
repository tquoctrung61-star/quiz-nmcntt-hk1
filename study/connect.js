import {googleReady,signIn,sync} from './drive.js';
import {esc} from './text.js';
export function configure(dialog,read,apply){
  const id='lat-the-google-client';
  const by=s=>document.getElementById(s);
  dialog('Google Drive',`<p>Đồng bộ thủ công bộ thẻ, trích đoạn, lịch ôn và lịch sử học vào vùng dữ liệu riêng của ứng dụng trên Drive. Tệp gốc ở lại trên máy.</p>
    <details class="rec"><summary>Cách tạo Client ID</summary><ol>
    <li>Mở <a target="_blank" rel="noopener" href="https://console.cloud.google.com/">Google Cloud</a>, chọn hoặc tạo dự án. Bật Google Drive API trong APIs &amp; Services.</li>
    <li>Trong Google Auth Platform, điền Branding. Chọn External ở Audience và thêm email của bạn vào Test users nếu ở chế độ thử nghiệm.</li>
    <li>Ở Data Access thêm quyền https://www.googleapis.com/auth/drive.appdata.</li>
    <li>Trong Clients, tạo OAuth client loại Web application. Thêm <strong>${esc(location.origin)}</strong> vào Authorized JavaScript origins, không thêm đường dẫn.</li>
    <li>Dán cùng Client ID vào các thiết bị và đăng nhập cùng tài khoản. Không nhập Client Secret.</li></ol></details>
    <label class="field">Google Client ID<input id="client" value="${esc(localStorage.getItem(id)||'')}" placeholder="….apps.googleusercontent.com"></label>
    <p class="dim">Mỗi bộ giữ phiên bản sửa gần nhất. Không gộp từng đáp án. Bộ đã xóa ở một thiết bị có thể xuất hiện lại. Hãy sao lưu trước khi đồng bộ.</p>
    <button class="primary wide" id="syncNow" disabled>Đăng nhập và đồng bộ</button><p id="notice" role="status">Đang kết nối Google…</p>`);
  const notice=by('notice'),btn=by('syncNow'),input=by('client');
  googleReady().then(()=>{btn.disabled=false;notice.textContent=''}).catch(e=>notice.textContent=e.message);
  btn.onclick=async()=>{
    const client=input.value.trim();
    if(!/^[\w-]+\.apps\.googleusercontent\.com$/.test(client)){notice.textContent='Nhập đúng Client ID loại Web application.';return}
    btn.disabled=true;
    try{
      localStorage.setItem(id,client);
      notice.textContent='Đang chờ Google cấp quyền…';
      const token=await signIn(client);
      if(!btn.isConnected||!btn.closest('dialog').open)return;
      notice.textContent='Đang kiểm tra hai phiên bản…';
      const data=await sync(token,await read(),(all,remote)=>btn.isConnected&&btn.closest('dialog').open&&confirm('Drive đang có '+remote.sets.length+' bộ. Đồng bộ '+all.sets.length+' bộ và '+all.logs.length+' lượt trả lời? Mỗi bộ giữ bản mới hơn.'));
      if(data)await apply(data);
      else notice.textContent='Chưa đồng bộ.';
    }catch(e){notice.textContent=e.message}
    finally{btn.disabled=false}
  };
}