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
function route(){const h=location.hash||'#/';scrollTo(0,0);
 if(h.startsWith('#/write/')){const[sl,ti]=h.slice(8).split('/');return write(decodeURIComponent(sl),ti)}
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
const FONTS={sans:"system-ui,sans-serif",pen:"'Nanum Pen Script',cursive",gaegu:"'Gaegu',cursive"};
const FONT_NAMES={sans:'기본',pen:'손글씨',gaegu:'귀여운'};
const TCOLORS=['#222222','#d62828','#f77f00','#2a9d8f','#1d6fd6','#7b3fc4','#e75480','#8a5a2b'];
const num=(v,d)=>Number.isFinite(+v)?+v:d;
const msgStyle=m=>`left:${num(m.x,10)}%;top:${num(m.y,10)}%;width:${num(m.w,60)}%;font-size:${num(m.fs,5)}cqw;color:${/^#[0-9a-fA-F]{6}$/.test(m.color)?m.color:'#222'};transform:rotate(${num(m.rot,0)}deg);font-family:${FONTS[m.font]||FONTS.sans}`;
const paperMsgs=(msgs,own,faded)=>msgs.map(m=>`<div class="pm${faded?' faded':''}" style="${msgStyle(m)}">${esc(m.content)}${own?`<button class="del x" data-dm="${m.id}" title="삭제">✕</button>`:''}</div>`).join('');
async function board(slug){
 const{data,error}=await sb.rpc('get_board',{p_slug:slug});
 if(error||!data){app.innerHTML='<div class="card">그룹을 찾을 수 없어요.</div>';return}
 const g=data.group,own=data.is_owner,link=location.origin+location.pathname+'#/g/'+g.slug;
 let h=`<div class="card"><h2>${esc(g.title)}</h2><p>${esc(g.description)}</p><div class="row"><input readonly value="${esc(link)}" onclick="this.select()" style="flex:1;margin:0">
 <button class="sub" id="cp">링크 복사</button></div>${own?`<p class="muted">관리자 모드 · ${g.is_public?'공개':'링크 전용'} <button class="sub" id="tg">공개 설정 전환</button></p>`:''}</div>`;
 if(own)h+=`<div class="card"><h3>대상 추가</h3><input id="tn" placeholder="이름"><textarea id="td" placeholder="설명"></textarea><input id="tp" type="file" accept="image/*"><button id="ta">추가</button></div>`;
 for(const t of data.targets){
  h+=`<div class="card"><div class="t">${t.photo_url?`<img src="${esc(t.photo_url)}" alt="">`:`<div class="ph">${esc([...t.name][0]||'?')}</div>`}<div style="flex:1"><h3 style="margin:0">${esc(t.name)}</h3><div class="muted">${esc(t.description)}</div></div>
  ${own?`<button class="del" data-dt="${t.id}">대상 삭제</button>`:''}</div><br>
  <div class="paper">${paperMsgs(t.messages,own,false)}${t.messages.length?'':'<div class="empty">아직 아무도 쓰지 않았어요<br>첫 메시지를 남겨보세요</div>'}</div>
  <p style="text-align:center"><button onclick="location.hash='#/write/${esc(g.slug)}/${t.id}'">✏️ 종이에 쓰기 (익명)</button></p></div>`}
 app.innerHTML=h;
 $('#cp').onclick=()=>{navigator.clipboard.writeText(link);alert('복사했어요')};
 if(own){
  $('#tg').onclick=async()=>{await sb.from('groups').update({is_public:!g.is_public}).eq('id',g.id);board(slug)};
  $('#ta').onclick=async()=>{const name=$('#tn').value.trim();if(!name)return alert('이름을 입력하세요');let photo_url=null;const f=$('#tp').files[0];
   if(f){const p=`${user.id}/${Date.now()}-${f.name.replace(/[^\w.]/g,'_')}`;const{error}=await sb.storage.from('photos').upload(p,f);if(error)return alert(error.message);photo_url=sb.storage.from('photos').getPublicUrl(p).data.publicUrl}
   const{error}=await sb.from('targets').insert({group_id:g.id,name,description:$('#td').value,photo_url});if(error)return alert(error.message);board(slug)};
  document.querySelectorAll('[data-dm]').forEach(b=>b.onclick=async()=>{if(confirm('이 메시지를 삭제할까요?')){await sb.from('messages').delete().eq('id',b.dataset.dm);board(slug)}});
  document.querySelectorAll('[data-dt]').forEach(b=>b.onclick=async()=>{if(confirm('대상과 모든 메시지를 삭제할까요?')){await sb.from('targets').delete().eq('id',b.dataset.dt);board(slug)}});
 }}
async function write(slug,tid){
 const{data,error}=await sb.rpc('get_board',{p_slug:slug});
 const t=data?.targets?.find(x=>x.id===tid);
 if(error||!t){app.innerHTML='<div class="card">대상을 찾을 수 없어요.</div>';return}
 const st={x:15,y:20,w:60,fs:5.5,rot:0,color:TCOLORS[0],font:'sans'};
 app.innerHTML=`<div class="card"><a href="#/g/${esc(slug)}">← ${esc(data.group.title)}</a><h2 style="margin:8px 0 0">${esc(t.name)}에게 쓰기</h2>
 <p class="muted">글을 입력하고, <b>✥</b>를 끌어 위치를, 오른쪽 아래 <b>■</b>를 끌어 크기를 바꾸세요. 흐리게 보이는 글은 다른 사람이 쓴 거예요. 작성자는 표시되지 않아요.</p>
 <div class="paper" id="paper">${paperMsgs(t.messages,false,true)}
  <div class="pm edit" id="eb"><span class="grip" id="gr">✥</span><div id="tx" contenteditable="true" data-ph="여기에 마음을 적어주세요"></div><span class="rz" id="rz"></span></div></div>
 <div class="ctl"><div class="row"><b>색</b>${TCOLORS.map(c=>`<span class="sw" data-c="${c}" style="background:${c}"></span>`).join('')}</div>
 <div class="row"><b>글씨체</b>${Object.keys(FONTS).map(k=>`<button class="sub fb" data-f="${k}" style="font-family:${FONTS[k]}">${FONT_NAMES[k]}</button>`).join('')}</div>
 <div class="row"><b>기울기</b><input type="range" id="rot" min="-20" max="20" value="0" style="width:200px;margin:0"></div>
 <div class="row"><button id="send" style="margin-left:auto">종이에 붙이기</button></div></div></div>`;
 const paper=$('#paper'),eb=$('#eb'),tx=$('#tx');
 const apply=()=>{eb.style.cssText=msgStyle(st);tx.style.minHeight='1.2em';
  document.querySelectorAll('.sw').forEach(s=>s.classList.toggle('on',s.dataset.c===st.color));
  document.querySelectorAll('.fb').forEach(s=>s.classList.toggle('on',s.dataset.f===st.font))};
 apply();
 const drag=(el,fn)=>el.addEventListener('pointerdown',e=>{e.preventDefault();el.setPointerCapture(e.pointerId);const r=paper.getBoundingClientRect(),s0={...st},x0=e.clientX,y0=e.clientY;
  const mv=ev=>{fn(s0,(ev.clientX-x0)/r.width*100,(ev.clientY-y0)/r.height*100);apply()};
  const up=()=>{el.removeEventListener('pointermove',mv);el.removeEventListener('pointerup',up)};
  el.addEventListener('pointermove',mv);el.addEventListener('pointerup',up)});
 const cl=(v,a,b)=>Math.min(b,Math.max(a,v));
 drag($('#gr'),(s,dx,dy)=>{st.x=cl(s.x+dx,0,100-st.w);st.y=cl(s.y+dy,0,92)});
 drag($('#rz'),(s,dx)=>{const w=cl(s.w+dx,12,100-s.x);st.w=w;st.fs=cl(s.fs*w/s.w,2,14)});
 document.querySelectorAll('.sw').forEach(s=>s.onclick=()=>{st.color=s.dataset.c;apply()});
 document.querySelectorAll('.fb').forEach(s=>s.onclick=()=>{st.font=s.dataset.f;apply()});
 $('#rot').oninput=e=>{st.rot=+e.target.value;apply()};
 tx.addEventListener('paste',e=>{e.preventDefault();document.execCommand('insertText',false,(e.clipboardData.getData('text/plain')||'').slice(0,500))});
 tx.addEventListener('input',()=>{if(tx.innerText.length>500)tx.innerText=tx.innerText.slice(0,500)});
 tx.focus();
 $('#send').onclick=async()=>{const content=tx.innerText.trim();if(!content)return alert('내용을 입력하세요');
  $('#send').disabled=true;
  const{error}=await sb.rpc('add_paper_message',{p_target:tid,p_content:content,p_x:st.x,p_y:st.y,p_w:st.w,p_fs:st.fs,p_rot:st.rot,p_color:st.color,p_font:st.font});
  if(error){$('#send').disabled=false;return alert(error.message)}
  location.hash='#/g/'+slug}}
init();
