import {pack,unpack} from './backup.js';
const API='https://www.googleapis.com/drive/v3/files';
const name='lat-the-v1.json';
export function googleReady(){
  if(window.google?.accounts?.oauth2)return Promise.resolve();
  return new Promise((resolve,reject)=>{
    const s=document.createElement('script');
    s.src='https://accounts.google.com/gsi/client';
    s.onload=()=>resolve();s.onerror=()=>reject(Error('Không kết nối được Google. Hãy kiểm tra mạng.'));
    document.head.append(s);
  });
}
export function signIn(client_id) {
  return new Promise((resolve,reject)=>{
    google.accounts.oauth2.initTokenClient({client_id,scope:'https://www.googleapis.com/auth/drive.appdata',include_granted_scopes:false,
      callback:r=>r.access_token?resolve(r.access_token):reject(Error('Google chưa cấp quyền.')),
      error_callback:()=>reject(Error('Cửa sổ Google đã đóng hoặc bị chặn.'))
    }).requestAccessToken({prompt:'select_account'});
  });
}
export function combine(local,remote){
  const sets=new Map(local.sets.map(d=>[d.id,d]));
  for(const d of remote.sets){
    const old=sets.get(d.id);
    if(!old||d.time>old.time)sets.set(d.id,d);
  }
  const logs=new Map([...remote.logs,...local.logs].map(l=>[l.id,l]));
  return {sets:[...sets.values()],logs:[...logs.values()]};
}
export async function sync(token,local,confirmMerge) {
  const call=async(url,options={})=>{
    const r=await fetch(url,{...options,cache:'no-store',headers:{Authorization:'Bearer '+token,...options.headers}});
    if(!r.ok)throw Error('Drive ('+r.status+'). Kiểm tra quyền và Google Drive API rồi thử lại.');
    return r.json();
  };
  const query=new URLSearchParams({spaces:'appDataFolder',q:"name = '"+name+"' and trashed = false",fields:'files(id,modifiedTime)',orderBy:'modifiedTime desc'});
  const list=await call(API+'?'+query);
  const file=list.files[0];
  const remote=file?unpack(JSON.stringify(await call(API+'/'+file.id+'?alt=media'))):{sets:[],logs:[]};
  const data=combine(local,remote);
  if(!confirmMerge(data,remote))return;
  const json=pack(data.sets,data.logs);
  const upload='https://www.googleapis.com/upload/drive/v3/files';
  if(file){
    const latest=await call(API+'/'+file.id+'?fields=modifiedTime');
    if(latest.modifiedTime!==file.modifiedTime)throw Error('Bản Drive vừa thay đổi. Hãy đồng bộ lại.');
    await call(upload+'/'+file.id+'?uploadType=media',{method:'PATCH',headers:{'Content-Type':'application/json'},body:json});
  }else{
    const b='lat'+crypto.randomUUID();
    const meta=JSON.stringify({name,parents:['appDataFolder'],mimeType:'application/json'});
    const body='--'+b+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+meta+'\r\n--'+b+'\r\nContent-Type: application/json\r\n\r\n'+json+'\r\n--'+b+'--';
    await call(upload+'?uploadType=multipart',{method:'POST',headers:{'Content-Type':'multipart/related; boundary='+b},body});
  }
  return data;
}