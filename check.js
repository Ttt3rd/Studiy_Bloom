
const KEY='studyBloom.v1';
const today=()=>new Date().toLocaleDateString('sv-SE');
const addDays=(s,n)=>{let d=new Date(s+'T12:00:00');d.setDate(d.getDate()+n);return d.toLocaleDateString('sv-SE')};
const fmtDate=s=>{let d=new Date(s+'T12:00:00');return `${d.getMonth()+1}/${d.getDate()} (${['日','月','火','水','木','金','土'][d.getDay()]})`};
const uid=()=>Math.random().toString(36).slice(2,10);
let data=load(), elapsed=0, startedAt=null, ticker=null;
function blank(){return {plans:[],logs:[],goal:120}}
function load(){try{return {...blank(),...JSON.parse(localStorage.getItem(KEY)||'{}')}}catch(e){return blank()}}
function save(){localStorage.setItem(KEY,JSON.stringify(data))}
function unitLabel(p){return p.unitType==='page'?'ページ':'単元'}
function planTotal(p){return p.end-p.start+1}
function fmtMin(n){return Math.floor(n/60)>0?`${Math.floor(n/60)}時間${n%60}分`:`${n}分`}
function showTab(id){document.querySelectorAll('.section').forEach(x=>x.classList.toggle('active',x.id===id));document.querySelectorAll('.tabs button').forEach(x=>x.classList.toggle('active',x.dataset.tab===id));render()}
document.querySelectorAll('.tabs button').forEach(b=>b.onclick=()=>showTab(b.dataset.tab));
function splitRange(total,days){let a=[],base=Math.floor(total/days),rem=total%days;for(let i=0;i<days;i++)a.push(base+(i<rem?1:0));return a}
function makeSchedule(p,fromDate,remaining){
 let days=Math.max(1,Math.round((new Date(p.endDate+'T12:00:00')-new Date(fromDate+'T12:00:00'))/86400000)+1);
 let vals=splitRange(remaining,days),cursor=p.nextUnit;
 for(let i=0;i<days;i++){let date=addDays(fromDate,i),old=p.tasks.find(t=>t.date===date);let amount=vals[i];p.tasks=p.tasks.filter(t=>t.date!==date);p.tasks.push({id:uid(),date,from:amount?cursor:null,to:amount?cursor+amount-1:null,planned:amount,actual:old?.actual||0,done:old?.done||false});cursor+=amount}
 p.tasks.sort((a,b)=>a.date.localeCompare(b.date));
}
document.getElementById('planForm').onsubmit=e=>{e.preventDefault();let p={id:uid(),subject:subject.value.trim(),material:material.value.trim(),unitType:unitType.value,start:+rangeStart.value,end:+rangeEnd.value,startDate:startDate.value,endDate:endDate.value,note:planNote.value,created:today(),nextUnit:+rangeStart.value,tasks:[]};
 if(p.end<p.start||p.endDate<p.startDate){alert('範囲または日付を確認してください。');return}
 let total=planTotal(p),days=Math.round((new Date(p.endDate+'T12:00:00')-new Date(p.startDate+'T12:00:00'))/86400000)+1;
 if(days<1){alert('期間を確認してください。');return}
 makeSchedule(p,p.startDate,total);data.plans.push(p);save();e.target.reset();rangeStart.value=1;rangeEnd.value=60;
// --- AI課題表一括取り込み ---
const AI_PROMPT = `あなたは学習計画表のデータ化アシスタントです。添付された課題表の画像・PDF・表を読み取り、課題を教科・教材ごとの学習計画に整理してください。
必ず次のJSONだけを出力し、前後に説明文やMarkdownコードフェンスを付けないでください。
{
  "plans": [
    {
      "subject": "教科名",
      "material": "教材名・課題名",
      "unitType": "page または unit",
      "start": 1,
      "end": 20,
      "startDate": "YYYY-MM-DD",
      "endDate": "YYYY-MM-DD",
      "note": "表に書かれた補足（なければ空文字）"
    }
  ]
}
ルール:
- ページ指定は unitType="page"、問題数・単元数・項目数は unitType="unit"。
- start/endは整数。ページや番号の範囲は両端を含む。
- 日付は表に明記された日付をYYYY-MM-DDにする。年が不明な場合は勝手に補完せず、確認が必要な課題としてJSONを出す前に質問する。
- 表にない教科名・教材名・ページ・日付を推測で作らない。
- 1行に複数教科や複数教材がある場合は分ける。
- 同じ教科・教材で範囲が連続していればまとめてもよい。異なる期日は別の計画にする。
- 読み取れない箇所は推測しない。欠落情報があればJSONを作らず、確認事項を質問する。
- startDateは今日以降または表の指定日、endDateは締切日。開始日と期日の両方を必ず設定する。`;

const AI_CHECK_CODE = `function validateStudyBloomImport(input) {
  const errors = [];
  let obj;
  try { obj = typeof input === "string" ? JSON.parse(input) : input; }
  catch { return { ok:false, errors:["JSONとして読み取れません"] }; }
  if (!obj || !Array.isArray(obj.plans) || obj.plans.length === 0)
    return { ok:false, errors:["plans配列がありません、または空です"] };
  obj.plans.forEach((p, i) => {
    const n = i + 1, date = s => /^\\d{4}-\\d{2}-\\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
    if (!p.subject || typeof p.subject !== "string") errors.push(n+"件目: subjectが必要");
    if (!p.material || typeof p.material !== "string") errors.push(n+"件目: materialが必要");
    if (!["page","unit"].includes(p.unitType)) errors.push(n+"件目: unitTypeはpage/unit");
    if (!Number.isInteger(p.start) || !Number.isInteger(p.end) || p.start < 1 || p.end < p.start) errors.push(n+"件目: start/endの範囲が不正");
    if (!date(p.startDate) || !date(p.endDate) || p.endDate < p.startDate) errors.push(n+"件目: 日付が不正");
  });
  return { ok:errors.length===0, errors, count:obj.plans.length };
}`;

let validatedAiPlans = null;
// Clipboard helper: Clipboard API first, then a legacy selection/execCommand fallback.
async function copyToClipboard(text){
  if(navigator.clipboard && window.isSecureContext){
    try{await navigator.clipboard.writeText(text);return true}catch(e){}
  }
  const area=document.createElement('textarea');
  area.value=text;area.setAttribute('readonly','');
  area.style.position='fixed';area.style.left='-9999px';area.style.top='0';
  document.body.appendChild(area);area.focus();area.select();area.setSelectionRange(0,area.value.length);
  let ok=false;
  try{ok=document.execCommand('copy')}catch(e){ok=false}
  area.remove();
  return ok;
}
$('copyAiPrompt').onclick=async()=>{
  const ok=await copyToClipboard(AI_PROMPT);
  $('aiCheckResult').textContent=ok
    ?'✅ AI用プロンプトをコピーしました。課題表と一緒にAIへ送ってください。'
    :'⚠️ 自動コピーできませんでした。下の「コピー用テキスト表示」から手動でコピーしてください。';
  if(!ok)showCopyFallback('AI用プロンプト',AI_PROMPT);
};
$('copyCheckCode').onclick=async()=>{
  const ok=await copyToClipboard(AI_CHECK_CODE);
  $('aiCheckResult').textContent=ok
    ?'✅ チェックコードをコピーしました。'
    :'⚠️ 自動コピーできませんでした。コピー用テキストを表示します。';
  if(!ok)showCopyFallback('チェックコード',AI_CHECK_CODE);
};
function showCopyFallback(title,text){
  let panel=$('copyFallback');
  if(!panel){panel=document.createElement('div');panel.id='copyFallback';panel.className='ai-panel';$('aiCheckResult').after(panel)}
  panel.innerHTML='';
  const heading=document.createElement('b');heading.textContent=title+'（手動コピー）';panel.appendChild(heading);
  const hint=document.createElement('p');hint.className='muted';hint.textContent='テキスト欄をクリックして全選択し、Ctrl+C（スマートフォンは長押し→コピー）してください。';panel.appendChild(hint);
  const area=document.createElement('textarea');area.className='codearea';area.value=text;area.rows=10;panel.appendChild(area);
  const select=document.createElement('button');select.type='button';select.textContent='テキストを全選択';select.onclick=()=>{area.focus();area.select();area.setSelectionRange(0,area.value.length)};panel.appendChild(select);
  area.focus();area.select();
}
$('validateAi').onclick=()=>{
  validatedAiPlans=null;$('applyAi').disabled=true;
  let result;
  try{
    const obj=JSON.parse($('aiBulkInput').value);
    result=validateAiPlanObject(obj);
    if(!result.ok){$('aiCheckResult').textContent='❌ 入力内容に問題があります: '+result.errors.join(' / ');return}
    validatedAiPlans=result.plans;
    $('aiCheckResult').textContent=`✅ ${result.plans.length}件の計画を検証しました。教科・教材・範囲・日付を確認してから一括登録してください。`;
    $('applyAi').disabled=false;
  }catch(e){$('aiCheckResult').textContent='❌ JSONを解析できません: '+e.message}
};
function validateAiPlanObject(obj){
 const errors=[],plans=Array.isArray(obj?.plans)?obj.plans:[];
 if(!plans.length)errors.push('plans配列がありません、または空です');
 plans.forEach((p,i)=>{
  const n=i+1,validDate=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v))&&new Date(v+'T12:00:00').toLocaleDateString('sv-SE')===v;
  if(!p||typeof p!=='object'){errors.push(`${n}件目: オブジェクトではありません`);return}
  if(typeof p.subject!=='string'||!p.subject.trim())errors.push(`${n}件目: 教科名がありません`);
  if(typeof p.material!=='string'||!p.material.trim())errors.push(`${n}件目: 教材名がありません`);
  if(!['page','unit'].includes(p.unitType))errors.push(`${n}件目: unitTypeはpageまたはunit`);
  if(!Number.isSafeInteger(p.start)||!Number.isSafeInteger(p.end)||p.start<1||p.end<p.start)errors.push(`${n}件目: 開始量・終了量が不正です`);
  if(!validDate(p.startDate)||!validDate(p.endDate)||p.endDate<p.startDate)errors.push(`${n}件目: 日付が不正です`);
 });
 return {ok:errors.length===0,errors,plans};
}
$('applyAi').onclick=()=>{
 if(!validatedAiPlans?.length)return;
 if(!confirm(`${validatedAiPlans.length}件の学習計画を一括登録します。よろしいですか？`))return;
 const newPlans=validatedAiPlans.map(x=>({id:uid(),subject:x.subject.trim(),material:x.material.trim(),unitType:x.unitType,start:x.start,end:x.end,startDate:x.startDate,endDate:x.endDate,note:typeof x.note==='string'?x.note:'',created:today(),nextUnit:x.start,tasks:[]}));
 newPlans.forEach(p=>makeSchedule(p,p.startDate,planTotal(p)));
 data.plans.push(...newPlans);save();$('aiBulkInput').value='';validatedAiPlans=null;$('applyAi').disabled=true;$('aiCheckResult').textContent=`🎉 ${newPlans.length}件の計画を登録しました。`;
 render();
};

// --- Dropbox OAuth 2.0 PKCE / backup ---
const DBX_TOKEN_KEY='studyBloom.dropbox.token';
const DBX_PATH='/study-bloom-backup.json';
function dbxStatus(msg){$('dropboxStatus').textContent=msg}
function dbxToken(){try{const t=JSON.parse(sessionStorage.getItem(DBX_TOKEN_KEY)||'null');if(t&&t.access_token&&t.expires_at>Date.now()+30000)return t;return null}catch{return null}}
function dbxButtons(){const connected=!!dbxToken();$('dropboxUpload').disabled=!connected;$('dropboxDownload').disabled=!connected;$('dropboxDisconnect').disabled=!connected}
function base64url(bytes){return btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')}
async function sha256url(value){return base64url(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)))}
function redirectUri(){return location.origin+location.pathname}
$('dropboxAppKey').value=data.dropboxAppKey||'';
$('dropboxAppKey').onchange=()=>{data.dropboxAppKey=$('dropboxAppKey').value.trim();save()};
$('dropboxConnect').onclick=async()=>{
 const appKey=$('dropboxAppKey').value.trim();if(!appKey){dbxStatus('先にDropbox App Keyを入力してください。');return}
 if(location.protocol!=='https:'&&location.hostname!=='localhost'){dbxStatus('Dropbox OAuth接続にはHTTPSの公開URLが必要です。GitHub Pages上で開いてください。');return}
 try{
  data.dropboxAppKey=appKey;save();
  const bytes=crypto.getRandomValues(new Uint8Array(32)),verifier=base64url(bytes),state=base64url(crypto.getRandomValues(new Uint8Array(24))),challenge=await sha256url(verifier);
  sessionStorage.setItem('studyBloom.dbx.oauth',JSON.stringify({verifier,state,redirectUri:redirectUri()}));
  const u=new URL('https://www.dropbox.com/oauth2/authorize');
  u.searchParams.set('client_id',appKey);u.searchParams.set('response_type','code');u.searchParams.set('code_challenge',challenge);u.searchParams.set('code_challenge_method','S256');u.searchParams.set('redirect_uri',redirectUri());u.searchParams.set('state',state);u.searchParams.set('token_access_type','online');u.searchParams.set('scope','files.content.read files.content.write');
  location.href=u.toString();
 }catch(e){dbxStatus('接続準備に失敗しました: '+e.message)}
};
async function handleDropboxCallback(){
 const params=new URLSearchParams(location.search),code=params.get('code'),oauthError=params.get('error');
 if(oauthError){history.replaceState({},'',redirectUri());dbxStatus('Dropbox接続がキャンセルまたは拒否されました。');return}
 if(!code)return;
 const state=params.get('state');let saved;
 try{saved=JSON.parse(sessionStorage.getItem('studyBloom.dbx.oauth')||'null')}catch{}
 history.replaceState({},'',redirectUri());
 if(!saved||!state||state!==saved.state){dbxStatus('OAuth stateを確認できませんでした。もう一度接続してください。');return}
 try{
  const body=new URLSearchParams({code,grant_type:'authorization_code',client_id:$('dropboxAppKey').value.trim()||data.dropboxAppKey,code_verifier:saved.verifier,redirect_uri:saved.redirectUri});
  const res=await fetch('https://api.dropboxapi.com/oauth2/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body});
  const json=await res.json();if(!res.ok)throw new Error(json.error_description||json.error||'Token exchange failed');
  sessionStorage.setItem(DBX_TOKEN_KEY,JSON.stringify({access_token:json.access_token,expires_at:Date.now()+(json.expires_in||14400)*1000}));
  sessionStorage.removeItem('studyBloom.dbx.oauth');dbxStatus('✅ Dropboxに接続しました。バックアップを保存・復元できます。');dbxButtons();
 }catch(e){dbxStatus('Dropbox認証に失敗しました: '+e.message)}
}
async function dbxUpload(){
 const token=dbxToken();if(!token){dbxStatus('接続が切れています。再接続してください。');dbxButtons();return}
 const content=JSON.stringify({...data,exportedAt:new Date().toISOString(),app:'Study Bloom'},null,2);
 try{
  const res=await fetch('https://content.dropboxapi.com/2/files/upload',{method:'POST',headers:{'Authorization':'Bearer '+token.access_token,'Content-Type':'application/octet-stream','Dropbox-API-Arg':JSON.stringify({path:DBX_PATH,mode:'overwrite',autorename:false,mute:true})},body:content});
  const json=await res.json();if(!res.ok)throw new Error(json.error_summary||'Upload failed');
  dbxStatus('☁️ Dropboxへ保存しました: '+(json.path_display||DBX_PATH));
 }catch(e){dbxStatus('Dropboxへの保存に失敗しました: '+e.message)}
}
async function dbxDownload(){
 const token=dbxToken();if(!token){dbxStatus('接続が切れています。再接続してください。');dbxButtons();return}
 if(!confirm('現在の学習データをDropbox上のバックアップで置き換えます。先に必要ならJSONを書き出してください。'))return;
 try{
  const res=await fetch('https://content.dropboxapi.com/2/files/download',{method:'POST',headers:{'Authorization':'Bearer '+token.access_token,'Dropbox-API-Arg':JSON.stringify({path:DBX_PATH})}});
  if(!res.ok){let msg='Download failed';try{msg=(await res.json()).error_summary||msg}catch{}throw new Error(msg)}
  const obj=JSON.parse(await res.text());if(!Array.isArray(obj.plans)||!Array.isArray(obj.logs))throw new Error('バックアップ形式が正しくありません');
  data={...blank(),...obj};save();$('dropboxAppKey').value=data.dropboxAppKey||$('dropboxAppKey').value;render();dbxStatus('✅ Dropboxからバックアップを復元しました。');
 }catch(e){dbxStatus('Dropboxからの復元に失敗しました: '+e.message)}
}
$('dropboxUpload').onclick=dbxUpload;$('dropboxDownload').onclick=dbxDownload;
$('dropboxDisconnect').onclick=()=>{sessionStorage.removeItem(DBX_TOKEN_KEY);dbxButtons();dbxStatus('Dropboxとの接続を解除しました。')};
dbxButtons();

startDate.value=today();endDate.value=addDays(today(),13);render();handleDropboxCallback();alert(`計画を作成しました。${total} ${unitLabel(p)}を${days}日間に配分しました。`)};
const $=id=>document.getElementById(id);
function render(){
 $('todayLabel').textContent=new Date().toLocaleDateString('ja-JP',{year:'numeric',month:'long',day:'numeric',weekday:'long'});
 $('goalMinutes').value=data.goal||120;
 renderToday();renderPlans();renderProgress();renderTimerOptions();renderStats();
}
function renderToday(){
 let list=data.plans.flatMap(p=>p.tasks.filter(t=>t.date===today()).map(t=>({p,t})));
 $('todayTasks').innerHTML=list.length?list.map(({p,t})=>`<div class="day"><div class="dayhead"><div><b>${esc(p.subject)} · ${esc(p.material)}</b><div class="muted">${t.planned?`${t.from}〜${t.to} ${unitLabel(p)}（予定 ${t.planned}）`:'予定なし'} · ${esc(unitLabel(p))}</div></div><span class="tag ${t.done?'':'late'}">${t.done?'完了':`実績 ${t.actual||0}`}</span></div><label class="task ${t.done?'done':''}"><input type="checkbox" ${t.done?'checked':''} onchange="toggleTask('${p.id}','${t.id}',this.checked)"><span class="desc">今日の課題を完了にする</span></label><div class="row"><input aria-label="実績量" type="number" min="0" max="${t.planned||9999}" value="${t.actual||0}" style="width:100px;padding:7px;border:1px solid var(--line);border-radius:9px" id="actual-${t.id}"><button class="small" onclick="setActual('${p.id}','${t.id}')">実績を保存</button><span class="muted">実際に進んだ${unitLabel(p)}数</span></div></div>`).join(''):'<div class="empty">今日のTODOはありません。計画を追加してみましょう 🌷</div>';
 let done=list.filter(x=>x.t.done).length;$('todayProgress').textContent=`${done} / ${list.length} 完了`;
 let mins=data.logs.filter(x=>x.date===today()).reduce((s,x)=>s+x.minutes,0),planned=list.reduce((s,x)=>s+x.t.planned,0),actual=list.reduce((s,x)=>s+(x.t.actual||0),0);
 $('cheer').textContent=list.length&&done===list.length?'🎉 今日のTODOをすべて達成！本当によく頑張ったね。':actual>planned?'🚀 予定以上に進んでいるね！その調子、素晴らしい！':mins>=data.goal?'🌟 今日の学習時間目標を達成！積み重ねが力になっているよ。':list.length&&done?'いい調子！できたことに目を向けて、残りも自分のペースで進めよう。':'焦らなくて大丈夫。まずは一つ、できるところから始めよう。';
 $('todayMinutes').textContent=fmtMin(mins);$('timeGoalRate').textContent=Math.min(999,Math.round(mins/(data.goal||120)*100))+'%';$('allMinutes').textContent=fmtMin(data.logs.reduce((s,x)=>s+x.minutes,0));$('goalBar').style.width=Math.min(100,mins/(data.goal||120)*100)+'%';
}
function toggleTask(pid,tid,v){let p=data.plans.find(x=>x.id===pid),t=p.tasks.find(x=>x.id===tid);t.done=v;if(v&&t.actual===0)t.actual=t.planned;if(!v&&t.actual===t.planned)t.actual=0;recalc(p,t.date);save();render()}
function setActual(pid,tid){let p=data.plans.find(x=>x.id===pid),t=p.tasks.find(x=>x.id===tid),v=Math.max(0,Number($('actual-'+tid).value)||0);t.actual=v;t.done=v>=t.planned&&t.planned>0;recalc(p,t.date);save();render()}
function recalc(p,from){
 // 実績の累積を基準に、今日以降の未完了分を残り日数へ再配分。過去分は保持。
 let completed=p.tasks.filter(t=>t.date<=from).reduce((s,t)=>s+(t.actual||0),0);
 let remaining=Math.max(0,planTotal(p)-completed);p.nextUnit=p.start+completed;
 let next=addDays(from,1);
 if(next<=p.endDate&&remaining>0)makeSchedule(p,next,remaining);
 else if(remaining===0)p.tasks=p.tasks.filter(t=>t.date<=from);
}
function renderPlans(){
 $('planList').innerHTML=data.plans.length?data.plans.map(p=>`<div class="day"><div class="row between"><b>${esc(p.subject)} · ${esc(p.material)}</b><button class="danger small" onclick="deletePlan('${p.id}')">削除</button></div><div class="muted">${p.start}〜${p.end} ${unitLabel(p)} · ${fmtDate(p.startDate)}〜${fmtDate(p.endDate)}</div><div class="muted">${esc(p.note||'')}</div><div class="progress" style="margin-top:9px"><i style="width:${Math.min(100,100*p.tasks.reduce((s,t)=>s+(t.actual||0),0)/planTotal(p))}%"></i></div><div class="muted">実績 ${p.tasks.reduce((s,t)=>s+(t.actual||0),0)} / ${planTotal(p)} ${unitLabel(p)}</div></div>`).join(''):'<div class="empty">まだ計画がありません。</div>';
}
function deletePlan(id){if(confirm('この計画と関連するTODOを削除しますか？学習時間記録は残ります。')){data.plans=data.plans.filter(p=>p.id!==id);save();render()}}
function renderProgress(){
 $('progressForms').innerHTML=data.plans.length?data.plans.map(p=>`<div class="day"><b>${esc(p.subject)} · ${esc(p.material)}</b><div class="muted">残り ${Math.max(0,planTotal(p)-p.tasks.reduce((s,t)=>s+(t.actual||0),0))} ${unitLabel(p)} / 期日 ${fmtDate(p.endDate)}</div><div class="row" style="margin-top:8px"><label class="muted">今日の実績量</label><input id="bulk-${p.id}" type="number" min="0" style="width:110px;padding:8px;border:1px solid var(--line);border-radius:9px"><button class="small primary" onclick="bulkProgress('${p.id}')">実績を反映して再計算</button></div></div>`).join(''):'<div class="empty">計画を作成すると、ここで進捗を更新できます。</div>';
}
function bulkProgress(id){let p=data.plans.find(x=>x.id===id),v=Math.max(0,Number($('bulk-'+id).value)||0),t=p.tasks.find(x=>x.date===today());if(!t){alert('今日のTODOがありません。');return}t.actual=v;t.done=v>=t.planned;recalc(p,today());save();render();alert('進捗を反映し、翌日以降の予定を再計算しました。')}
function renderTimerOptions(){
 $('timerPlan').innerHTML=data.plans.map(p=>`<option value="${p.id}">${esc(p.subject)} · ${esc(p.material)}</option>`).join('')||'<option value="">計画なし</option>';
 updateTaskOptions();
}
function updateTaskOptions(){let p=data.plans.find(x=>x.id===$('timerPlan').value);$('timerTask').innerHTML=p?p.tasks.map(t=>`<option value="${t.id}">${fmtDate(t.date)} · ${t.planned} ${unitLabel(p)}</option>`).join(''):'<option value="">紐付けなし</option>'}
$('timerPlan').onchange=updateTaskOptions;
function startTimer(){if(startedAt)return;startedAt=Date.now();ticker=setInterval(()=>{elapsed=Math.floor((Date.now()-startedAt)/1000);$('clock').textContent=clock(elapsed)},250);$('timerStart').disabled=true}
function clock(s){return [Math.floor(s/3600),Math.floor(s%3600/60),s%60].map(n=>String(n).padStart(2,'0')).join(':')}
function stopTimer(){if(!startedAt)return;let sec=Math.floor((Date.now()-startedAt)/1000);clearInterval(ticker);startedAt=null;elapsed=0;$('clock').textContent='00:00:00';$('timerStart').disabled=false;if(sec>=5)saveLog(Math.max(1,Math.round(sec/60)));else alert('5秒未満のため記録しませんでした。')}
function saveLog(minutes){let p=data.plans.find(x=>x.id===$('timerPlan').value),t=p?.tasks.find(x=>x.id===$('timerTask').value);data.logs.push({id:uid(),date:today(),minutes,subject:p?.subject||'自由学習',material:p?.material||'',planId:p?.id||null,taskId:t?.id||null,created:new Date().toISOString()});save();render();$('timerHint').textContent=`${minutes}分を学習記録に保存しました！`}
$('timerStart').onclick=startTimer;$('timerStop').onclick=stopTimer;$('timerReset').onclick=()=>{if(startedAt){clearInterval(ticker);startedAt=null}elapsed=0;$('clock').textContent='00:00:00';$('timerStart').disabled=false};
$('manualSave').onclick=()=>{let n=Number($('manualMinutes').value);if(!Number.isFinite(n)||n<=0){alert('1分以上を入力してください。');return}saveLog(Math.round(n));$('manualMinutes').value=''};
function renderStats(){
 let total=data.logs.reduce((s,x)=>s+x.minutes,0),days=[...new Set(data.logs.map(x=>x.date))];$('recordTotal').textContent=fmtMin(total);$('recordDays').textContent=days.length+'日';$('recordAverage').textContent=fmtMin(days.length?Math.round(total/days.length):0);
 let subs={};data.logs.forEach(x=>subs[x.subject]=(subs[x.subject]||0)+x.minutes);let max=Math.max(1,...Object.values(subs));
 $('subjectStats').innerHTML=Object.keys(subs).length?Object.entries(subs).sort((a,b)=>b[1]-a[1]).map(([n,v])=>`<div class="barrow"><span class="name">${esc(n)}</span><div class="progress"><i style="width:${v/max*100}%"></i></div><b>${fmtMin(v)}</b></div>`).join(''):'<div class="empty">記録がまだありません。</div>';
 let daily={};data.logs.forEach(x=>daily[x.date]=(daily[x.date]||0)+x.minutes);$('dailyStats').innerHTML=Object.keys(daily).length?Object.entries(daily).sort((a,b)=>b[0].localeCompare(a[0])).slice(0,14).map(([d,v])=>`<div class="barrow"><span class="name">${fmtDate(d)}</span><div class="progress"><i style="width:${Math.min(100,v/(data.goal||120)*100)}%"></i></div><b>${fmtMin(v)}</b></div>`).join(''):'<div class="empty">学習記録が追加されると表示されます。</div>';
 $('recordList').innerHTML=data.logs.length?[...data.logs].sort((a,b)=>b.created.localeCompare(a.created)).map(x=>`<div class="record"><div><b>${esc(x.subject)}</b><div class="muted">${fmtDate(x.date)} ${esc(x.material||'')}</div></div><div class="row"><b>${fmtMin(x.minutes)}</b><button class="danger small" onclick="deleteLog('${x.id}')">削除</button></div></div>`).join(''):'<div class="empty">学習記録はありません。</div>';
}
function deleteLog(id){if(confirm('この学習記録を削除しますか？')){data.logs=data.logs.filter(x=>x.id!==id);save();render()}}
function clearRecords(){if(confirm('学習記録をすべて削除しますか？')){data.logs=[];save();render()}}
$('goalMinutes').onchange=()=>{data.goal=Math.max(1,Number($('goalMinutes').value)||120);save();render()};
$('exportBtn').onclick=()=>{let blob=new Blob([JSON.stringify({...data,exportedAt:new Date().toISOString(),app:'Study Bloom'},null,2)],{type:'application/json'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`study-bloom-backup-${today()}.json`;a.click();URL.revokeObjectURL(a.href);$('backupStatus').textContent='バックアップを書き出しました。'};
$('importBtn').onclick=async()=>{let f=$('importFile').files[0];if(!f){alert('JSONファイルを選択してください。');return}try{let obj=JSON.parse(await f.text());if(!Array.isArray(obj.plans)||!Array.isArray(obj.logs))throw Error();if(!confirm('現在のデータを置き換えて読み込みます。よろしいですか？'))return;data={...blank(),...obj};save();render();$('backupStatus').textContent='読み込みが完了しました。'}catch(e){alert('JSONファイルを読み込めませんでした。Study Bloomのバックアップか確認してください。')}};
function captureDay(){
 let entries=data.plans.flatMap(p=>p.tasks.filter(t=>t.date===today()).map(t=>({p,t})));
 let canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');canvas.width=1200;canvas.height=Math.max(650,260+entries.length*135);
 let g=ctx.createLinearGradient(0,0,1200,canvas.height);g.addColorStop(0,'#e7f3ef');g.addColorStop(1,'#edf0fa');ctx.fillStyle=g;ctx.fillRect(0,0,1200,canvas.height);
 ctx.fillStyle='#294958';ctx.font='bold 48px sans-serif';ctx.fillText('Study Bloom',65,85);ctx.font='24px sans-serif';ctx.fillStyle='#5f7880';ctx.fillText(new Date().toLocaleDateString('ja-JP',{year:'numeric',month:'long',day:'numeric',weekday:'long'}),68,130);
 ctx.fillStyle='#ffffff';roundRect(ctx,55,170,1090,canvas.height-220,28);ctx.fill();
 ctx.fillStyle='#315968';ctx.font='bold 30px sans-serif';ctx.fillText('今日の学習課題',90,230);
 if(!entries.length){ctx.font='25px sans-serif';ctx.fillStyle='#71858b';ctx.fillText('今日の課題はありません。',90,300)}
 entries.forEach(({p,t},i)=>{let y=295+i*130;ctx.fillStyle=t.done?'#e7f4ed':'#f4f7fa';roundRect(ctx,85,y,1030,105,18);ctx.fill();ctx.fillStyle='#294958';ctx.font='bold 27px sans-serif';ctx.fillText(`${p.subject}  /  ${p.material}`,115,y+40);ctx.font='21px sans-serif';ctx.fillStyle='#617981';ctx.fillText(`${t.planned} ${unitLabel(p)}予定　｜　実績 ${t.actual||0}　｜　${t.done?'✓ 完了':'□ 未完了'}`,115,y+76)});
 let mins=data.logs.filter(x=>x.date===today()).reduce((s,x)=>s+x.minutes,0),y=canvas.height-80;ctx.fillStyle='#547e79';ctx.font='bold 23px sans-serif';ctx.fillText(`今日の学習時間：${fmtMin(mins)}　　　Study Bloom 🌿`,85,y);
 canvas.toBlob(blob=>{let url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`study-bloom-${today()}.png`;a.click();URL.revokeObjectURL(url);$('photoResult').innerHTML='<p class="muted">📷 今日の課題画像をPNGで保存しました。</p>'});
}
function roundRect(c,x,y,w,h,r){c.beginPath();c.roundRect(x,y,w,h,r);c.closePath()}
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
startDate.value=today();endDate.value=addDays(today(),13);render();handleDropboxCallback();
