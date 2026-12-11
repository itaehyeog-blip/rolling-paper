const sb=supabase.createClient(SUPABASE_URL,SUPABASE_KEY);
const $=s=>document.querySelector(s),app=$('#app');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const COLORS=['#fff3a3','#ffd1dc','#c8f0d0','#cfe4ff','#e6d4ff','#ffe0b8'];
let user=null;
async function init(){const{data}=await sb.auth.getSession();user=data.session?.user||null;
 sb.auth.onAuthStateChange((_,s)=>{const u=s?.user||null;if((u?.id)!==(user?.id)){user=u;renderAuth();route()}});
 renderAuth();route()}
function renderAuth(){$('#auth').innerHTML=user?`<span class="muted">${esc(user.email)}</span> <button class="sub" id="lo">로그아웃</button>`:`<button id="li">로그인 / 가입</button>`;
 $('#lo')&&($('#lo').onclick=()=>sb.auth.signOut());$('#li')&&($('#li').onclick=()=>location.hash='#/login')}
addEventListener('hashchange',route);
function route(){const h=location.hash||'#/';
 if(h.startsWith('#/g/'))return board(decodeURIComponent(h.slice(4)));
 if(h==='#/login')return login();
 if(h==='#/signup')return signup();
 return home()}
const AUTH_ERR={'Invalid login credentials':'이메일 또는 비밀번호가 올바르지 않아요.','Email not confirmed':'이메일 인증이 아직 완료되지 않았어요. 받은 메일의 인증 링크를 눌러주세요.','User already registered':'이미 가입된 이메일이에요. 로그인해 주세요.'};
const authMsg=e=>AUTH_ERR[e.message]||e.message;
function login(){if(user)return location.hash='#/';
 app.innerHTML=`<div class="card"><h2>로그인</h2><input id="e" type="email" placeholder="이메일"><input id="p" type="password" placeholder="비밀번호">
<div class="row"><button id="a">로그인</button></div><p id="m" class="muted"></p><p class="muted">계정이 없나요? <a href="#/signup">회원가입</a></p></div>`;
 $('#a').onclick=async()=>{const{error}=await sb.auth.signInWithPassword({email:$('#e').value.trim(),password:$('#p').value});
  if(error)$('#m').textContent=authMsg(error);else location.hash='#/'}}
function signup(){if(user)return location.hash='#/';
 app.innerHTML=`<div class="card"><h2>회원가입</h2><input id="e" type="email" placeholder="이메일"><input id="p" type="password" placeholder="비밀번호 (6자 이상)"><input id="p2" type="password" placeholder="비밀번호 확인">
<div class="row"><button id="b">가입하고 인증 메일 받기</button></div><p id="m" class="muted"></p><p class="muted">이미 계정이 있나요? <a href="#/login">로그인</a></p></div>`;
 $('#b').onclick=async()=>{const email=$('#e').value.trim(),p=$('#p').value,p2=$('#p2').value,m=$('#m');m.style.color='';
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return m.textContent='이메일 형식을 확인해 주세요.';
  if(p.length<6)return m.textContent='비밀번호는 6자 이상이어야 해요.';
  if(p!==p2)return m.textContent='비밀번호가 서로 일치하지 않아요.';
  $('#b').disabled=true;
  const{data,error}=await sb.auth.signUp({email,password:p,options:{emailRedirectTo:location.origin+location.pathname+'#/login'}});
  $('#b').disabled=false;
  if(error)return m.textContent=authMsg(error);
  if(data.user&&data.user.identities&&data.user.identities.length===0)return m.textContent=AUTH_ERR['User already registered'];
  app.innerHTML=`<div class="card"><h2>인증 메일을 보냈어요</h2><p><b>${esc(email)}</b> 으로 보낸 메일의 인증 링크를 눌러주세요.</p><p class="muted">인증을 마친 뒤 로그인 페이지에서 로그인하면 됩니다.</p><button onclick="location.hash='#/login'">로그인 페이지로</button></div>`}}
async function home(){
 let h='';
 if(user){const{data}=await sb.from('groups').select('*').eq('owner_id',user.id).order('created_at',{ascending:false});
  h+=`<div class="card"><h2>새 롤링페이퍼 그룹</h2><input id="gt" placeholder="그룹 이름 (예: 3반 졸업 롤링페이퍼)"><textarea id="gd" placeholder="설명"></textarea>
  <label><input type="checkbox" id="gp" style="width:auto"> 공개 그룹 (목록에 노출, 끄면 링크를 아는 사람만 접근)</label><br><br><button id="gc">만들기</button></div>
  <h2>내 그룹</h2>`+(data?.map(g=>`<div class="card"><a href="#/g/${g.slug}"><b>${esc(g.title)}</b></a> <span class="muted">${g.is_public?'공개':'링크 전용'}</span></div>`).join('')||'')
  +(data?.length?'':'<p class="muted">아직 없어요.</p>');
 }else h+=`<div class="card"><h2>친구·동료에게 마음을 모아요</h2><p>로그인하면 그룹을 만들 수 있어요. 메시지 작성은 로그인 없이 가능해요.</p><button onclick="location.hash='#/login'">시작하기</button></div>`;
 const{data:pub}=await sb.from('groups').select('title,slug,description').eq('is_public',true).order('created_at',{ascending:false}).limit(30);
 h+=`<h2>공개 그룹</h2>`+(pub?.map(g=>`<div class="card"><a href="#/g/${g.slug}"><b>${esc(g.title)}</b></a><div class="muted">${esc(g.description)}</div></div>`).join('')||'<p class="muted">없음</p>');
 app.innerHTML=h;
 $('#gc')&&($('#gc').onclick=async()=>{const title=$('#gt').value.trim();if(!title)return alert('이름을 입력하세요');
  const{data,error}=await sb.from('groups').insert({title,description:$('#gd').value,is_public:$('#gp').checked}).select().single();
  if(error)return alert(error.message);location.hash='#/g/'+data.slug})}
async function board(slug){
 const{data,error}=await sb.rpc('get_board',{p_slug:slug});
 if(error||!data){app.innerHTML='<div class="card">그룹을 찾을 수 없어요.</div>';return}
 const g=data.group,own=data.is_owner,link=location.origin+location.pathname+'#/g/'+g.slug;
 let h=`<div class="card"><h2>${esc(g.title)}</h2><p>${esc(g.description)}</p><div class="row"><input readonly value="${esc(link)}" onclick="this.select()" style="flex:1;margin:0">
 <button class="sub" id="cp">링크 복사</button></div>${own?`<p class="muted">관리자 모드 · ${g.is_public?'공개':'링크 전용'} <button class="sub" id="tg">공개 설정 전환</button></p>`:''}</div>`;
 if(own)h+=`<div class="card"><h3>대상 추가</h3><input id="tn" placeholder="이름"><textarea id="td" placeholder="설명"></textarea><input id="tp" type="file" accept="image/*"><button id="ta">추가</button></div>`;
 for(const t of data.targets){
  h+=`<div class="card"><div class="t"><img src="${esc(t.photo_url||'')}" alt=""><div style="flex:1"><h3 style="margin:0">${esc(t.name)}</h3><div class="muted">${esc(t.description)}</div></div>
  ${own?`<button class="del" data-dt="${t.id}">대상 삭제</button>`:''}</div><br>
  <div class="grid">${t.messages.map(m=>`<div class="msg" style="background:${esc(m.color)}">${esc(m.content)}<small>${new Date(m.created_at).toLocaleDateString('ko')}</small>${own?`<button class="del" data-dm="${m.id}">삭제</button>`:''}</div>`).join('')||'<span class="muted">첫 메시지를 남겨보세요</span>'}</div>
  <details style="margin-top:12px"><summary>✏️ 메시지 쓰기 (익명)</summary><textarea maxlength="500" data-c="${t.id}" placeholder="마음을 적어주세요 (500자)"></textarea>
  <div class="row colors" data-col="${t.id}">${COLORS.map((c,i)=>`<span style="background:${c}" data-v="${c}"></span>`).join('')}<button data-s="${t.id}" style="margin-left:auto">남기기</button></div></details></div>`}
 app.innerHTML=h;
 $('#cp').onclick=()=>{navigator.clipboard.writeText(link);alert('복사했어요')};
 const col={};document.querySelectorAll('[data-col] span').forEach(s=>s.onclick=()=>{col[s.parentNode.dataset.col]=s.dataset.v;s.parentNode.querySelectorAll('span').forEach(x=>x.style.outline='');s.style.outline='2px solid #333'});
 document.querySelectorAll('[data-s]').forEach(b=>b.onclick=async()=>{const id=b.dataset.s,v=document.querySelector(`[data-c="${id}"]`).value.trim();if(!v)return;
  const{error}=await sb.rpc('add_message',{p_target:id,p_content:v,p_color:col[id]||COLORS[0]});if(error)return alert(error.message);board(slug)});
 if(own){
  $('#tg').onclick=async()=>{await sb.from('groups').update({is_public:!g.is_public}).eq('id',g.id);board(slug)};
  $('#ta').onclick=async()=>{const name=$('#tn').value.trim();if(!name)return alert('이름을 입력하세요');let photo_url=null;const f=$('#tp').files[0];
   if(f){const p=`${user.id}/${Date.now()}-${f.name.replace(/[^\w.]/g,'_')}`;const{error}=await sb.storage.from('photos').upload(p,f);if(error)return alert(error.message);photo_url=sb.storage.from('photos').getPublicUrl(p).data.publicUrl}
   const{error}=await sb.from('targets').insert({group_id:g.id,name,description:$('#td').value,photo_url});if(error)return alert(error.message);board(slug)};
  document.querySelectorAll('[data-dm]').forEach(b=>b.onclick=async()=>{if(confirm('이 메시지를 삭제할까요?')){await sb.from('messages').delete().eq('id',b.dataset.dm);board(slug)}});
  document.querySelectorAll('[data-dt]').forEach(b=>b.onclick=async()=>{if(confirm('대상과 모든 메시지를 삭제할까요?')){await sb.from('targets').delete().eq('id',b.dataset.dt);board(slug)}});
 }}
init();
