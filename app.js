const sb=supabase.createClient(SUPABASE_URL,SUPABASE_KEY);
const $=s=>document.querySelector(s),app=$('#app');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const COLORS=['#fff3a3','#ffd1dc','#c8f0d0','#cfe4ff','#e6d4ff','#ffe0b8'];
let user=null;
async function init(){const{data}=await sb.auth.getSession();user=data.session?.user||null;
 sb.auth.onAuthStateChange((_,s)=>{const u=s?.user||null;if((u?.id)!==(user?.id)){user=u;renderAuth();route()}});
 renderAuth();route()}
function renderAuth(){$('#auth').innerHTML=user?`<a class="nav" href="#/my">내 롤링페이퍼</a><button class="sub small" id="lo" title="${esc(user.email)}">로그아웃</button>`:`<button id="li">로그인 / 가입</button>`;
 $('#lo')&&($('#lo').onclick=()=>sb.auth.signOut());$('#li')&&($('#li').onclick=()=>location.hash='#/login')}
// 쓰던 글·그림이 있으면 나가기 전에 확인 (뒤로 가기, 다른 페이지로 이동, 새로고침·창 닫기)
let dirty=null,curHash=location.hash,skipHash=false;
const LEAVE_MSG='작성 중인 글이나 그림이 사라져요. 나갈까요?';
addEventListener('hashchange',()=>{if(skipHash){skipHash=false;return}
 if(dirty&&dirty()&&!confirm(LEAVE_MSG)){skipHash=true;location.hash=curHash;return}
 route()});
addEventListener('beforeunload',e=>{if(dirty&&dirty()){e.preventDefault();e.returnValue=''}});
// 그림 모드 단축키는 종이 페이지가 열려 있을 때만 paper()가 등록한 함수로 처리
let drawKeys=null;addEventListener('keydown',e=>drawKeys&&drawKeys(e));
function route(){const h=location.hash||'#/';scrollTo(0,0);dirty=null;curHash=location.hash;
 let m;
 if(m=h.match(/^#\/g\/([^/]+)\/t\/([^/]+)$/))return paper(decodeURIComponent(m[1]),m[2]);
 if(m=h.match(/^#\/g\/([^/]+)\/admin$/))return admin(decodeURIComponent(m[1]));
 if(m=h.match(/^#\/g\/([^/]+)$/))return board(decodeURIComponent(m[1]));
 if(h==='#/login')return login();
 if(h==='#/my')return myGroups();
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
const groupCards=(list,sub)=>`<div class="glist">${list.map(g=>`<a class="card" href="#/g/${esc(g.slug)}"><b>${esc(g.title)}</b><div class="muted desc">${esc(sub(g))}</div></a>`).join('')}</div>`;
// 메인: 공개 그룹 목록이 중심. 그룹 만들기는 팝업(openCreate), 내 그룹은 #/my
async function home(){
 const{data:pub}=await sb.from('groups').select('title,slug,description').eq('is_public',true).order('created_at',{ascending:false}).limit(30);
 app.innerHTML=`<section class="hero"><img class="hero-img" src="img/hero.webp" alt="롤링페이퍼" width="993" height="710"><h1>마음을 모아 전해요</h1><p class="muted">친구·동료에게 익명으로 롤링페이퍼를 남겨 보세요. 메시지는 로그인 없이 쓸 수 있어요.</p>
 <button id="mk">＋ 새 롤링페이퍼 만들기</button></section>
 <h2>공개 롤링페이퍼</h2>`+(pub?.length?groupCards(pub,g=>g.description||''):'<p class="muted">아직 공개된 롤링페이퍼가 없어요.</p>');
 $('#mk').onclick=openCreate}
async function myGroups(){if(!user)return location.hash='#/login';
 const{data}=await sb.from('groups').select('*').eq('owner_id',user.id).order('created_at',{ascending:false});
 app.innerHTML=`<div class="topbar"><h2 style="margin:0">내 롤링페이퍼</h2><button id="mk">＋ 새로 만들기</button></div>`
  +(data?.length?groupCards(data,g=>g.is_public?'공개':'링크 전용'):'<p class="muted">아직 만든 롤링페이퍼가 없어요.</p>');
 $('#mk').onclick=openCreate}
// 새 그룹 만들기 팝업. 로그인 안 했으면 로그인 페이지로
function openCreate(){if(!user)return location.hash='#/login';
 let d=$('#cdlg');if(d)d.remove();
 document.body.insertAdjacentHTML('beforeend',`<dialog id="cdlg"><form method="dialog"><h3>새 롤링페이퍼 만들기</h3>
  <input id="gt" placeholder="그룹 이름 (예: 3반 졸업 롤링페이퍼)" maxlength="100"><textarea id="gd" placeholder="설명 (선택)"></textarea>
  <label class="chk"><input type="checkbox" id="gp"> 공개 (메인에 보여요. 끄면 링크를 아는 사람만 들어올 수 있어요)</label>
  <p id="gm" class="muted"></p><div class="row end"><button class="sub" value="cancel" formnovalidate>취소</button><button id="gc" type="button">만들기</button></div></form></dialog>`);
 d=$('#cdlg');d.addEventListener('close',()=>d.remove());d.addEventListener('click',e=>{if(e.target===d)d.close()});
 d.showModal();$('#gt').focus();
 $('#gc').onclick=async()=>{const title=$('#gt').value.trim();if(!title){$('#gm').textContent='이름을 입력하세요';return $('#gt').focus()}
  $('#gc').disabled=true;
  const{data,error}=await sb.from('groups').insert({title,description:$('#gd').value,is_public:$('#gp').checked}).select().single();
  $('#gc').disabled=false;
  if(error)return $('#gm').textContent=error.message;d.close();location.hash='#/g/'+data.slug}}
const FONTS={sans:"system-ui,sans-serif",pen:"'Nanum Pen Script',cursive",gaegu:"'Gaegu',cursive"};
const FONT_NAMES={sans:'기본',pen:'손글씨',gaegu:'귀여운'};
const TCOLORS=['#222222','#d62828','#f77f00','#2a9d8f','#1d6fd6','#7b3fc4','#e75480','#8a5a2b'];
const num=(v,d)=>Number.isFinite(+v)?+v:d;
const msgStyle=m=>`left:${num(m.x,10)}%;top:${num(m.y,10)}%;width:${num(m.w,60)}%;font-size:${num(m.fs,5)}cqw;color:${/^#[0-9a-fA-F]{6}$/.test(m.color)?m.color:'#222'};transform:rotate(${num(m.rot,0)}deg);font-family:${FONTS[m.font]||FONTS.sans}`;
// 그림(벡터): {v,w,h,strokes:[{c:색,s:굵기,p:[x,y,x,y,...]}]} 를 SVG로 그림. 숫자와 색은 다시 걸러서 넣음
const okColor=c=>/^#[0-9a-fA-F]{6}$/.test(c)?c:'#222222';
function strokePath(p){const n=p.length>>1;if(!n)return '';
 if(n===1)return `M${p[0]} ${p[1]}l0 0`;
 let d=`M${p[0]} ${p[1]}`;
 for(let i=1;i<n-1;i++){const x=p[2*i],y=p[2*i+1];d+=`Q${x} ${y} ${(x+p[2*i+2])/2} ${(y+p[2*i+3])/2}`}
 return d+`L${p[2*n-2]} ${p[2*n-1]}`}
const strokeSvg=s=>`<path d="${strokePath((Array.isArray(s.p)?s.p:[]).map(v=>Math.round(num(v,0)*10)/10))}" stroke="${okColor(s.c)}" stroke-width="${num(s.s,4)}"/>`;
function drawingSvg(d,attrs=''){d=d||{};const w=num(d.w,400),h=num(d.h,300),st=Array.isArray(d.strokes)?d.strokes:[];
 return `<svg viewBox="0 0 ${w} ${h}" ${attrs} style="display:block;width:100%;aspect-ratio:${w}/${h};overflow:visible" fill="none" stroke-linecap="round" stroke-linejoin="round">${st.map(strokeSvg).join('')}</svg>`}
const paperMsgs=(msgs,own,faded,drawings={})=>msgs.map(m=>`<div class="pm${faded?' faded':''}" style="${msgStyle(m)}">${m.kind==='drawing'?drawingSvg(drawings[m.id]):esc(m.content)}${own?`<button class="del x" data-dm="${m.id}" title="삭제">✕</button>`:''}</div>`).join('');
// 점 솎아내기 (Ramer-Douglas-Peucker). 손떨림 수준의 점은 빼고 모양은 유지
function simplify(p,eps=0.8){const n=p.length>>1;if(n<3)return p;const keep=new Uint8Array(n);keep[0]=keep[n-1]=1;
 const st=[[0,n-1]];while(st.length){const[a,b]=st.pop();const ax=p[2*a],ay=p[2*a+1],dx=p[2*b]-ax,dy=p[2*b+1]-ay,L=Math.hypot(dx,dy);
  let md=0,mi=-1;for(let i=a+1;i<b;i++){const ex=p[2*i]-ax,ey=p[2*i+1]-ay,d=dx||dy?Math.abs(dy*ex-dx*ey)/L:Math.hypot(ex,ey);if(d>md){md=d;mi=i}}
  if(md>eps){keep[mi]=1;st.push([a,mi],[mi,b])}}
 const out=[];for(let i=0;i<n;i++)if(keep[i])out.push(p[2*i],p[2*i+1]);return out}
// 종이 좌표계: 가로 600 x 세로 424 (가로로 긴 A4, 297:210). 저장할 때는 그린 부분만 잘라서 그 자리에 붙임
const DRAW_MAX=100*1024,PAD_W=600,PAD_H=424,BRUSH=[3,6,12,20];
const linkOf=slug=>location.origin+location.pathname+'#/g/'+slug;
async function loadGroup(slug){
 const{data,error}=await sb.rpc('get_board',{p_slug:slug});
 if(error||!data){app.innerHTML='<div class="card">그룹을 찾을 수 없어요.</div>';return null}
 return data;
}
const svg=d=>`<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICON={link:svg('<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>'),
 gear:svg('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1"/>')};
function copyBtnHtml(){return `<button class="icb" id="cp" title="링크 복사" aria-label="링크 복사">${ICON.link}</button>`}
function bindCopy(slug){const b=$('#cp');if(b)b.onclick=()=>{navigator.clipboard.writeText(linkOf(slug));alert('링크를 복사했어요')}}

// 1) 그룹 페이지: 왼쪽 박스(검색·이름·설명·소그룹) + 대상 카드 (누구나). 대상은 항상 가나다순
// 소그룹이 있으면 소그룹별 제목 아래 모아 보여주고, 왼쪽 박스에서 소그룹 하나만 골라 볼 수 있어요
// 소그룹 값은 바뀔 때만 보냄 (migrate5.sql 실행 전에도 다른 기능은 그대로 쓰이게)
const teamField=(v,old='')=>{v=String(v||'').trim().slice(0,30);return v===(old||'').trim()?{}:{team:v}};
// 종이 크기: 0=A4, 1=A3, 2=A2 ... 한 단계마다 넓이 2배 (A4 비율 그대로). K = 한 변이 A4의 몇 배인지
const SIZES=['A4','A3','A2','A1','A0','2A0','4A0','A4 128장 넓이','A4 256장 넓이'];
const sizeOf=t=>Math.min(SIZES.length-1,Math.max(0,parseInt(t&&t.paper_size)||0));
const sizeK=t=>Math.SQRT2**sizeOf(t);
const sizeSelect=(id,cur=0)=>`<select id="${id}" class="psel">${SIZES.map((n,i)=>`<option value="${i}"${i===cur?' selected':''}>${n} (약 ${15*2**i}명)</option>`).join('')}</select>`;
const byName=(a,b)=>a.localeCompare(b,'ko');
const teamsOf=ts=>[...new Set(ts.map(t=>(t.team||'').trim()).filter(Boolean))].sort(byName);
const tcard=(slug,t)=>`<a class="tcard" href="#/g/${esc(slug)}/t/${t.id}" data-q="${esc((t.name+' '+(t.description||'')).toLowerCase())}">
   ${t.photo_url?`<img src="${esc(t.photo_url)}" alt="">`:`<div class="ph">${esc([...t.name][0]||'?')}</div>`}
   <b>${esc(t.name)}</b><span class="muted">${esc(t.description)}</span></a>`;
async function board(slug){
 const data=await loadGroup(slug);if(!data)return;
 const g=data.group,own=data.is_owner;
 const ts=[...data.targets].sort((a,b)=>byName(a.name,b.name));
 const teams=teamsOf(ts),rest=ts.filter(t=>!(t.team||'').trim());
 const secs=teams.length?[...teams.map(n=>({n,ts:ts.filter(t=>(t.team||'').trim()===n)})),...(rest.length?[{n:'',ts:rest}]:[])]:[{n:null,ts}];
 app.innerHTML=`<div class="bhead"><h2>${esc(g.title)}</h2>${g.description?`<p class="bdesc">${esc(g.description)}</p>`:''}</div>
 <div class="bwrap"><aside class="bside">
  <div class="bnav"><a class="back" href="#/" aria-label="홈으로">←</a><span class="sp"></span>${copyBtnHtml()}${own?`<a class="icb" href="#/g/${esc(slug)}/admin" title="관리" aria-label="관리">${ICON.gear}</a>`:''}</div>
  ${ts.length?`<input id="q" type="search" placeholder="이름 검색" autocomplete="off">`:''}
  ${teams.length?`<nav class="teams"><button class="tm on" data-tm="*">전체</button>${secs.map((s,i)=>`<button class="tm" data-tm="${i}">${s.n?esc(s.n):'기타'}</button>`).join('')}</nav>`:''}</aside>
 <div>${secs.map((s,i)=>`<section class="tsec" data-sec="${i}">${s.n!==null?`<h3 class="th">${s.n?esc(s.n):'기타'}</h3>`:''}<div class="tgrid">${s.ts.map(t=>tcard(slug,t)).join('')}</div></section>`).join('')}
  <p class="muted" id="none" style="text-align:center" ${ts.length?'hidden':''}>${ts.length?'찾는 이름이 없어요.':'아직 대상이 없어요.'}</p></div></div>`;
 bindCopy(slug);
 let pick='*';const q=$('#q');
 const filter=()=>{const v=(q?.value||'').trim().toLowerCase();let n=0;
  document.querySelectorAll('.tsec').forEach(sec=>{let k=0;const on=pick==='*'||pick===sec.dataset.sec;
   sec.querySelectorAll('.tcard').forEach(c=>{const ok=on&&(!v||c.dataset.q.includes(v));c.hidden=!ok;k+=ok});sec.hidden=!k;n+=k});
  document.querySelectorAll('.tm').forEach(b=>b.classList.toggle('on',b.dataset.tm===pick));
  $('#none').hidden=!ts.length||n>0};
 if(q)q.oninput=filter;
 document.querySelectorAll('.tm').forEach(b=>b.onclick=()=>{pick=b.dataset.tm;filter()})}

// 2) 롤링페이퍼 페이지: 보기 + 쓰기 (누구나)
async function paper(slug,tid){
 const data=await loadGroup(slug);if(!data)return;
 const t=data.targets.find(x=>x.id===tid);
 if(!t){app.innerHTML='<div class="card">대상을 찾을 수 없어요.</div>';return}
 const own=data.is_owner;
 let drawings={};
 if(t.messages.some(m=>m.kind==='drawing')){const r=await sb.rpc('get_drawings',{p_slug:slug,p_target:tid});drawings=r.data||{}}
 // 종이 크기: A4 비율 그대로 K배 (A3=√2배 ...). 위치·글자 크기는 종이 기준 %라서 큰 종이에서는 글자를 1/K로 시작
 const K=sizeK(t),PW=PAD_W*K,PH=PAD_H*K;
 const st={x:15,y:20,w:45,fs:4/K,rot:0,color:TCOLORS[0],font:'sans'};
 let mode='text';const pad={strokes:[]},brush={c:TCOLORS[0],s:6};
 app.innerHTML=`<div class="phead"><a class="back" href="#/g/${esc(slug)}" title="${esc(data.group.title)}" aria-label="${esc(data.group.title)}(으)로 돌아가기">←</a>
 <div class="pt"><h2>${esc(t.name)}에게</h2>${t.description?`<span class="muted">${esc(t.description)}</span>`:''}</div>${copyBtnHtml()}</div>
 <div class="pwrap"><div class="pbox"><div class="pview" id="pv"><div class="paper" id="paper"><div class="pname" style="font-size:${7/K}cqw">${esc(t.name)}</div>${paperMsgs(t.messages,own,false,drawings)}
  <div class="pm edit" id="eb"><span class="grip" id="gr">✥</span><div id="tx" contenteditable="true" data-ph="여기에 마음을 적어주세요"></div><span class="rt" id="rt" title="돌려서 기울이기 (두 번 누르면 바로)">${svg('<path d="M20 12a8 8 0 1 1-2.3-5.7"/><path d="M20 4v5h-5"/>')}</span><span class="rz" id="rz"></span></div>
  <svg id="pad" class="padov" viewBox="0 0 ${PW} ${PH}" fill="none" stroke-linecap="round" stroke-linejoin="round" hidden></svg></div></div>
  <div class="zoom"><button class="sub" id="zo" title="축소" aria-label="축소">−</button><span id="zv"></span><button class="sub" id="zi" title="확대" aria-label="확대">+</button><button class="sub" id="zf" title="종이 전체 보기">전체</button></div></div>
 <div class="ctl">
 <p class="muted hint" id="hint">글을 입력하고 상자의 손잡이로 위치, 크기, 기울기를 조정하세요. 작성자는 표시되지 않아요.</p>
 <div class="row top"><div class="seg tabs"><button class="sub fb on" data-mode="text">글</button><button class="sub fb" data-mode="draw">그림</button></div><button id="send">결정</button></div>
 <div class="row"><b>색</b>${TCOLORS.map(c=>`<span class="sw" data-c="${c}" style="background:${c}"></span>`).join('')}</div>
 <div class="hsv" id="hsv"><div class="sv" id="sv"><i id="svk"></i></div><div class="hue" id="hue"><i id="huek"></i></div></div>
 <div class="row cpick"><button type="button" class="cprev" id="cprev" title="색 고르기" aria-label="색 고르기"></button><input id="hex" maxlength="7" spellcheck="false" autocomplete="off" aria-label="색 코드 (#RRGGBB)" placeholder="#RRGGBB">
  <span id="fontrow"><b class="fl">글씨체</b><select id="font" aria-label="글씨체">${Object.keys(FONTS).map(k=>`<option value="${k}" style="font-family:${FONTS[k]}">${FONT_NAMES[k]}</option>`).join('')}</select></span></div>
 <div id="padwrap" hidden>
  <div class="row"><b>굵기</b>${BRUSH.map((b,i)=>`<button class="sub bb" data-b="${b}"><i style="width:${[3,6,10,15][i]}px;height:${[3,6,10,15][i]}px"></i></button>`).join('')}
  <button class="sub ib" id="undo" style="margin-left:auto" title="되돌리기 (Ctrl+Z)">↶</button><button class="sub ib" id="redo" title="다시하기 (Ctrl+Shift+Z, Ctrl+Y)">↷</button><button class="sub ib" id="clr">지우기</button></div>
  <div id="dsz"></div></div>
 </div></div>`;
 bindCopy(slug);
 let hsv={h:0,s:0,v:0},hsvColor=null;
 const drawHsv=c=>{$('#sv').style.background=`linear-gradient(transparent,#000),linear-gradient(90deg,#fff,hsl(${hsv.h} 100% 50%))`;
  $('#svk').style.cssText=`left:${hsv.s*100}%;top:${(1-hsv.v)*100}%;background:${c}`;$('#huek').style.left=hsv.h/3.6+'%';$('#cprev').style.background=c};
 const pg=$('#paper'),pv=$('#pv'),eb=$('#eb'),tx=$('#tx'),padEl=$('#pad');
 // 글 상자는 포토샵의 포인트 텍스트처럼 글자 길이에 맞춰 늘고 줄며, 줄은 엔터로만 바뀜
 const apply=()=>{eb.style.cssText=msgStyle(st)+';width:max-content;white-space:pre';tx.style.minHeight='1.2em';
  const cur=mode==='draw'?brush.c:st.color;
  document.querySelectorAll('.sw').forEach(s=>s.classList.toggle('on',s.dataset.c===cur));
  if(cur!==hsvColor){hsv=toHsv(cur,hsv.h);hsvColor=cur}drawHsv(cur);if(document.activeElement!==$('#hex'))$('#hex').value=cur.toUpperCase();
  const fsel=$('#font');fsel.value=st.font;fsel.style.fontFamily=FONTS[st.font];
  document.querySelectorAll('[data-b]').forEach(s=>s.classList.toggle('on',+s.dataset.b===brush.s));
  document.querySelectorAll('[data-mode]').forEach(s=>s.classList.toggle('on',s.dataset.mode===mode))};
 apply();
 const drag=(el,fn)=>el.addEventListener('pointerdown',e=>{e.preventDefault();el.setPointerCapture(e.pointerId);const r=pg.getBoundingClientRect(),s0={...st},x0=e.clientX,y0=e.clientY;
  const mv=ev=>{fn(s0,(ev.clientX-x0)/r.width*100,(ev.clientY-y0)/r.height*100);apply()};
  const up=()=>{el.removeEventListener('pointermove',mv);el.removeEventListener('pointerup',up)};
  el.addEventListener('pointermove',mv);el.addEventListener('pointerup',up)});
 const cl=(v,a,b)=>Math.min(b,Math.max(a,v));
 drag($('#gr'),(s,dx,dy)=>{st.x=cl(s.x+dx,0,95);st.y=cl(s.y+dy,0,99)});
 // 확대·축소와 이동: 보기 창(pv) 안에서 종이를 z배로 보여줌. z=1이면 종이 전체가 창에 꼭 맞음
 let z=1;const ZMAX=Math.max(4,K*3);
 const setZoom=(nz,ax,ay)=>{nz=cl(nz,1,ZMAX);const r=pv.getBoundingClientRect();ax=ax??r.left+r.width/2;ay=ay??r.top+r.height/2;
  const fx=(pv.scrollLeft+ax-r.left)/pg.offsetWidth,fy=(pv.scrollTop+ay-r.top)/pg.offsetHeight;
  z=nz;pg.style.width=z*100+'%';pv.scrollLeft=fx*pg.offsetWidth-(ax-r.left);pv.scrollTop=fy*pg.offsetHeight-(ay-r.top);
  $('#zv').textContent=Math.round(z/K*100)+'%'};
 $('#zi').onclick=()=>setZoom(z*1.25);$('#zo').onclick=()=>setZoom(z/1.25);$('#zf').onclick=()=>setZoom(1);
 pv.addEventListener('wheel',e=>{if(!(e.ctrlKey||e.metaKey))return;e.preventDefault();setZoom(z*Math.exp(-e.deltaY*.002),e.clientX,e.clientY)},{passive:false});
 // 손가락·마우스: 글 모드에서 한 손가락(마우스) 끌기 = 이동, 그냥 누르기 = 글 상자를 그 자리로. 두 손가락 = 확대·축소 + 이동 (그림 모드에서도)
 const ptrs=new Map();let gest=null,pinching=false;
 const gstart=()=>{const ps=[...ptrs.values()];if(ps.length>=2){const[a,b]=ps;gest={two:true,d:Math.hypot(a.x-b.x,a.y-b.y)||1,mx:(a.x+b.x)/2,my:(a.y+b.y)/2,z}}
  else if(ps.length===1){gest={two:false,x:ps[0].x,y:ps[0].y,sl:pv.scrollLeft,st:pv.scrollTop,moved:false}}else gest=null};
 pv.addEventListener('pointerdown',e=>{if(e.target.closest('#eb,button,.x'))return;
  if(mode==='draw'&&e.pointerType!=='touch')return;              // 마우스·펜 그림은 그림판이 처리
  ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(ptrs.size>=2){pinching=true;cancelStroke()}
  if(mode==='draw'&&ptrs.size<2)return;                            // 한 손가락 그림은 그림판이 처리
  pv.setPointerCapture(e.pointerId);gstart()},true);
 pv.addEventListener('pointermove',e=>{const p=ptrs.get(e.pointerId);if(!p||!gest)return;p.x=e.clientX;p.y=e.clientY;
  if(gest.two){const[a,b]=[...ptrs.values()];const d=Math.hypot(a.x-b.x,a.y-b.y),mx=(a.x+b.x)/2,my=(a.y+b.y)/2;
   setZoom(gest.z*d/gest.d,mx,my);pv.scrollLeft-=mx-gest.mx;pv.scrollTop-=my-gest.my;gest.mx=mx;gest.my=my;gest.z=z;gest.d=d}
  else{const dx=e.clientX-gest.x,dy=e.clientY-gest.y;if(Math.abs(dx)+Math.abs(dy)>6)gest.moved=true;
   if(gest.moved){pv.scrollLeft=gest.sl-dx;pv.scrollTop=gest.st-dy}}});
 const pend=e=>{if(!ptrs.has(e.pointerId))return;const g=gest;ptrs.delete(e.pointerId);
  if(g&&!g.two&&!g.moved&&mode==='text'&&e.type==='pointerup'){const r=pg.getBoundingClientRect();
   st.x=cl((e.clientX-r.left)/r.width*100,0,95);st.y=cl((e.clientY-r.top)/r.height*100,0,99);apply();tx.focus()}
  if(!ptrs.size)pinching=false;gstart();if(gest&&!gest.two&&mode==='draw')gest=null};
 pv.addEventListener('pointerup',pend);pv.addEventListener('pointercancel',pend);
 // 처음에는 A4 한 장 넓이를 실제 크기로 보여주고 종이 가운데에서 시작. 글 상자도 보이는 곳에
 setZoom(K);st.x=(pv.scrollLeft+pv.clientWidth*.15)/pg.offsetWidth*100;st.y=(pv.scrollTop+pv.clientHeight*.2)/pg.offsetHeight*100;apply();
 // 크기: 모서리 손잡이를 끌면 글자 전체가 비율대로 커지고 작아짐 (상자 기울기 방향으로 계산)
 const rz=$('#rz');
 rz.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();rz.setPointerCapture(e.pointerId);
  const W0=eb.offsetWidth,H0=eb.offsetHeight,fs0=st.fs,x0=e.clientX,y0=e.clientY,a=st.rot*Math.PI/180,L0=Math.hypot(W0,H0);
  const ux=(W0*Math.cos(a)-H0*Math.sin(a))/L0,uy=(W0*Math.sin(a)+H0*Math.cos(a))/L0;
  const mv=ev=>{const d=(ev.clientX-x0)*ux+(ev.clientY-y0)*uy;st.fs=cl(fs0*(L0+d)/L0,0.1,14);apply()};
  const up=()=>{rz.removeEventListener('pointermove',mv);rz.removeEventListener('pointerup',up)};
  rz.addEventListener('pointermove',mv);rz.addEventListener('pointerup',up)});
 document.querySelectorAll('.sw').forEach(s=>s.onclick=()=>{if(mode==='draw')brush.c=s.dataset.c;else st.color=s.dataset.c;apply()});
 // 직접 고른 색: 색상 선택 창이나 #RRGGBB 입력 (그림 모드면 붓 색)
 const setColor=c=>{c=c.toLowerCase();if(mode==='draw')brush.c=c;else st.color=c;apply()};
 // HSV 박스: 네모에서 채도(가로)·명도(세로), 막대에서 색상
 const pick=(el,fn)=>el.addEventListener('pointerdown',e=>{e.preventDefault();el.setPointerCapture(e.pointerId);
  const go=ev=>{const r=el.getBoundingClientRect();fn(cl((ev.clientX-r.left)/r.width,0,1),cl((ev.clientY-r.top)/r.height,0,1))};
  go(e);const up=()=>{el.removeEventListener('pointermove',go);el.removeEventListener('pointerup',up)};
  el.addEventListener('pointermove',go);el.addEventListener('pointerup',up)});
 const fromHsv=()=>{hsvColor=hsvHex(hsv);setColor(hsvColor)};
 pick($('#sv'),(x,y)=>{hsv.s=x;hsv.v=1-y;fromHsv()});
 pick($('#hue'),x=>{hsv.h=x*360;fromHsv()});
 // 휴대폰에서는 미리보기 네모를 누르면 HSV 박스가 위로 열림
 $('#cprev').onclick=()=>$('#hsv').classList.toggle('open');
 document.onpointerdown=e=>{const h=$('#hsv');if(h&&h.classList.contains('open')&&!e.target.closest('#hsv,#cprev'))h.classList.remove('open')};
 $('#hex').oninput=e=>{let v=e.target.value.trim();if(v&&v[0]!=='#')v='#'+v;if(/^#[0-9a-fA-F]{6}$/.test(v))setColor(v)};
 $('#hex').onblur=()=>apply();
 $('#font').onchange=e=>{st.font=e.target.value;apply()};
 document.querySelectorAll('[data-b]').forEach(s=>s.onclick=()=>{brush.s=+s.dataset.b;apply()});
 // 글 / 그림 전환
 const setMode=m=>{mode=m;const d=m==='draw';eb.hidden=d;padEl.toggleAttribute('hidden',!d);pg.classList.toggle('drawing',d);
  $('#padwrap').hidden=!d;$('#fontrow').hidden=d;
  $('#hint').textContent=d?'종이 위에 바로 그리세요. 작성자는 표시되지 않아요.':'글을 입력하고 상자의 손잡이로 위치, 크기, 기울기를 조정하세요. 작성자는 표시되지 않아요.';apply()};
 document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>setMode(b.dataset.mode));
 // 종이 위에 바로 그리기: 손가락·펜·마우스 모두 pointer 이벤트로 처리
 // 저장할 그림 = 그린 부분을 감싸는 상자만큼 잘라낸 것. 상자의 위치·크기가 메시지의 x,y,w가 됨
 const crop=()=>{let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
  for(const s of pad.strokes){const m=s.s/2+2;for(let i=0;i<s.p.length;i+=2){x0=Math.min(x0,s.p[i]-m);x1=Math.max(x1,s.p[i]+m);y0=Math.min(y0,s.p[i+1]-m);y1=Math.max(y1,s.p[i+1]+m)}}
  x0=Math.floor(cl(x0,0,PW));x1=Math.ceil(cl(x1,0,PW));y0=Math.floor(cl(y0,0,PH));y1=Math.ceil(cl(y1,0,PH));
  const minW=Math.max(10,PW*.01);if(x1-x0<minW){x0=Math.floor(cl((x0+x1-minW)/2,0,PW-minW));x1=x0+minW}  // 서버 최소 너비 1%
  if(y0>PH*.999)y0=Math.floor(PH*.999);if(y1-y0<10)y1=y0+10;                                                // 서버 y 최대 99.9%, 높이 최소 10
  return{x:x0/PW*100,y:y0/PH*100,w:(x1-x0)/PW*100,
   d:{v:1,w:x1-x0,h:y1-y0,strokes:pad.strokes.map(s=>({c:s.c,s:s.s,p:s.p.map((v,i)=>i%2?v-y0:v-x0)}))}}};
 const padSize=()=>pad.strokes.length?JSON.stringify(crop().d).length:0;
 const refresh=()=>{padEl.innerHTML=pad.strokes.map(strokeSvg).join('');$('#undo').disabled=!past.length;$('#redo').disabled=!future.length;$('#clr').disabled=!pad.strokes.length;
  const kb=padSize()/1024;$('#dsz').textContent=pad.strokes.length?`획 ${pad.strokes.length}개 · ${kb.toFixed(1)}KB / 100KB`:'';
  $('#dsz').style.color=kb*1024>DRAW_MAX?'#c33':''};
 let cur=null,curPath=null,pid=null;
 const toPad=e=>{const r=padEl.getBoundingClientRect();return[Math.round(cl((e.clientX-r.left)/r.width*PW,0,PW)),Math.round(cl((e.clientY-r.top)/r.height*PH,0,PH))]};
 // 두 번째 손가락이 닿으면 그리던 획은 버리고 확대·축소로 넘어감
 const cancelStroke=()=>{if(pid===null)return;pid=null;cur=null;curPath&&curPath.remove();curPath=null};
 padEl.addEventListener('pointerdown',e=>{if(pid!==null||pinching)return;e.preventDefault();pid=e.pointerId;padEl.setPointerCapture(pid);
  cur={c:brush.c,s:brush.s*K,p:toPad(e)};padEl.insertAdjacentHTML('beforeend',strokeSvg(cur));curPath=padEl.lastElementChild});
 padEl.addEventListener('pointermove',e=>{if(e.pointerId!==pid)return;
  const evs=e.getCoalescedEvents?.()||[];
  for(const ev of evs.length?evs:[e]){
   const[x,y]=toPad(ev),p=cur.p;if(Math.abs(x-p[p.length-2])+Math.abs(y-p[p.length-1])>=2)p.push(x,y)}
  curPath.setAttribute('d',strokePath(cur.p))});
 const endStroke=e=>{if(e.pointerId!==pid)return;pid=null;cur.p=simplify(cur.p);commit([...pad.strokes,cur]);cur=null};
 padEl.addEventListener('pointerup',endStroke);padEl.addEventListener('pointercancel',endStroke);
 // 되돌리기·다시하기: 획 목록의 이전 상태를 쌓아 둠 (지우기도 되돌릴 수 있음)
 const past=[],future=[];
 function commit(next){past.push(pad.strokes);future.length=0;pad.strokes=next;refresh()}
 const undo=()=>{if(pid!==null||!past.length)return;future.push(pad.strokes);pad.strokes=past.pop();refresh()};
 const redo=()=>{if(pid!==null||!future.length)return;past.push(pad.strokes);pad.strokes=future.pop();refresh()};
 $('#undo').onclick=undo;$('#redo').onclick=redo;
 $('#clr').onclick=()=>{if(pad.strokes.length)commit([])};
 dirty=()=>document.body.contains(tx)&&(!!tx.innerText.trim()||pad.strokes.length>0);
 drawKeys=e=>{if(mode!=='draw'||!document.body.contains(padEl))return;
  const t=e.target;if(t.closest&&t.closest('input,textarea,select,[contenteditable]'))return;
  if(!(e.ctrlKey||e.metaKey)||e.altKey)return;const k=e.key.toLowerCase();
  if(k==='z'&&!e.shiftKey){e.preventDefault();undo()}
  else if((k==='z'&&e.shiftKey)||(k==='y'&&!e.shiftKey)){e.preventDefault();redo()}};
 refresh();
 // 기울기: 글 상자 오른쪽 위 손잡이를 돌림. 상자 왼쪽 위 모서리를 중심으로, 각도 제한 없음 (-180~180으로 저장)
 const rt=$('#rt');
 rt.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();rt.setPointerCapture(e.pointerId);
  const r=pg.getBoundingClientRect(),cx=r.left+st.x/100*r.width,cy=r.top+st.y/100*r.height,r0=st.rot;
  const ang=ev=>Math.atan2(ev.clientY-cy,ev.clientX-cx)*180/Math.PI,a0=ang(e);
  const mv=ev=>{st.rot=Math.round((((r0+ang(ev)-a0)%360)+540)%360-180);apply()};
  const up=()=>{rt.removeEventListener('pointermove',mv);rt.removeEventListener('pointerup',up)};
  rt.addEventListener('pointermove',mv);rt.addEventListener('pointerup',up)});
 rt.addEventListener('dblclick',()=>{st.rot=0;apply()});
 tx.addEventListener('paste',e=>{e.preventDefault();document.execCommand('insertText',false,(e.clipboardData.getData('text/plain')||'').slice(0,500))});
 tx.addEventListener('input',()=>{if(tx.innerText.length>500)tx.innerText=tx.innerText.slice(0,500)});
 $('#send').onclick=async()=>{let call;
  if(mode==='draw'){if(!pad.strokes.length)return alert('그림을 그려 주세요');
   if(padSize()>DRAW_MAX)return alert('그림이 너무 커요. 획을 조금 줄여 주세요 (최대 100KB)');
   const c=crop();call=['add_paper_drawing',{p_target:tid,p_drawing:c.d,p_x:c.x,p_y:c.y,p_w:c.w,p_rot:0}]}
  else{const content=tx.innerText.trim();if(!content)return alert('내용을 입력하세요');
   st.w=Math.min(100,tx.offsetWidth/pg.clientWidth*100+1);  // 저장된 글이 엔터 말고는 줄바꿈되지 않도록 실제 글자 폭 + 여유
   call=['add_paper_message',{p_target:tid,p_content:content,p_x:st.x,p_y:st.y,p_w:st.w,p_fs:st.fs,p_rot:st.rot,p_color:st.color,p_font:st.font}]}
  $('#send').disabled=true;
  const{error}=await sb.rpc(...call);
  if(error){$('#send').disabled=false;return alert(error.message)}
  paper(slug,tid)};
 document.querySelectorAll('[data-dm]').forEach(b=>b.onclick=async e=>{e.stopPropagation();if(!confirm('이 메시지를 삭제할까요?'))return;
  await sb.from('messages').delete().eq('id',b.dataset.dm);paper(slug,tid)});
}

// 3) 관리 페이지: 관리자만
async function admin(slug){
 const data=await loadGroup(slug);if(!data)return;
 if(!data.is_owner){location.hash='#/g/'+slug;return}
 const g=data.group;
 // 그룹 페이지와 같은 틀: 왼쪽 = 대상 추가, 오른쪽 = 대상 목록, 맨 아래 = 공개 설정·그룹 삭제
 let h=`<div class="bhead"><h2>관리 · ${esc(g.title)}</h2></div>
 <div class="bwrap"><aside class="bside">
  <div class="bnav"><a class="back" href="#/g/${esc(slug)}" aria-label="그룹으로">←</a><span class="sp"></span>${copyBtnHtml()}</div>
  <h3>대상 추가</h3><input id="tn" placeholder="이름"><input id="tt" placeholder="소그룹 (선택, 예: 소속·팀)" maxlength="30" list="teamlist"><textarea id="td" placeholder="설명"></textarea>
  <label class="fl2">종이 크기 <span class="muted">사람 수는 대략이에요. 나중에 바꿀 수 있어요.</span></label>${sizeSelect('tpg')}
  <label class="fpick"><input id="tp" type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden><span class="sub fbtn">사진 선택</span><span class="muted" id="tpn">선택 안 함</span></label>
  <button id="ta" class="wide">추가</button>
<section class="aset"><h3>공개 설정</h3><p class="muted">${g.is_public?'공개 그룹: 메인 목록에 보이고 링크 없이도 찾을 수 있어요.':'링크 전용 그룹: 링크를 아는 사람만 들어올 수 있어요.'}</p>
  <button class="sub" id="tg">${g.is_public?'링크 전용으로 바꾸기':'공개로 바꾸기'}</button></section>
 <section class="aset danger"><h3>그룹 삭제</h3><p class="muted">그룹과 모든 대상, 메시지, 사진이 지워지고 되돌릴 수 없어요.</p>
  <button class="del big" id="gdel">그룹 삭제</button></section></aside><div class="amain">
 <datalist id="teamlist">${teamsOf(data.targets).map(n=>`<option value="${esc(n)}">`).join('')}</datalist>
 <h3>대상 ${data.targets.length}명</h3><div class="alist">`;
 const list=[...data.targets].sort((a,b)=>byName((a.team||'').trim()||'\uffff',(b.team||'').trim()||'\uffff')||byName(a.name,b.name));
 for(const t of list){
  h+=`<div class="card"><div class="t">${t.photo_url?`<img src="${esc(t.photo_url)}" alt="">`:`<div class="ph">${esc([...t.name][0]||'?')}</div>`}
  <div style="flex:1"><b>${esc(t.name)}</b>${(t.team||'').trim()?` <span class="badge">${esc(t.team)}</span>`:''}<div class="muted">${[t.description,`종이 ${SIZES[sizeOf(t)]}`,`메시지 ${t.messages.length}개`].filter(Boolean).map(esc).join(' · ')}</div>
  <div class="row" style="margin-top:6px"><button class="sub small" data-edit="${t.id}">수정</button><button class="del" data-dt="${t.id}">삭제</button>
  <a href="#/g/${esc(slug)}/t/${t.id}">종이 보기</a></div></div></div>
  <details><summary>메시지 ${t.messages.length}개 (익명, 삭제만 가능)</summary>
  ${t.messages.map(m=>`<div class="mrow"><span>${m.kind==='drawing'?'(그림)':esc(m.content).slice(0,80)}</span><button class="del" data-dm="${m.id}">삭제</button></div>`).join('')||'<p class="muted">메시지가 없어요.</p>'}
  </details></div>`;
 }
 h+='</div>';
 if(!data.targets.length)h+='<p class="muted">아직 대상이 없어요. 왼쪽에서 추가해 주세요.</p>';
 h+='</div></div>';
 app.innerHTML=h;
 $('#tp').onchange=()=>{$('#tpn').textContent=$('#tp').files[0]?.name||'선택 안 함'};
 $('#gdel').onclick=async()=>{const v=prompt(`정말 삭제하려면 그룹 이름을 그대로 입력하세요.\n${g.title}`);if(v===null)return;
  if(v.trim()!==g.title.trim())return alert('그룹 이름이 달라서 삭제하지 않았어요.');
  const paths=data.targets.map(t=>photoPath(t.photo_url)).filter(Boolean);
  const{error}=await sb.from('groups').delete().eq('id',g.id);if(error)return alert(error.message);
  if(paths.length)await sb.storage.from('photos').remove(paths);
  location.hash='#/my'};
 bindCopy(slug);
 $('#tg').onclick=async()=>{const{error}=await sb.from('groups').update({is_public:!g.is_public}).eq('id',g.id);if(error)return alert(error.message);admin(slug)};
 $('#ta').onclick=async()=>{const name=$('#tn').value.trim();if(!name)return alert('이름을 입력하세요');let photo_url=null;const f=$('#tp').files[0];
  if(f){if(!PHOTO_TYPES.includes(f.type))return alert('JPG, PNG, WEBP, GIF 사진만 올릴 수 있어요');
   const img=await shrinkPhoto(f);if(img.size>PHOTO_MAX)return alert('사진은 5MB 이하만 올릴 수 있어요');
   const p=`${user.id}/${Date.now()}-${img.name.replace(/[^\w.]/g,'_')}`;const{error}=await sb.storage.from('photos').upload(p,img);if(error)return alert(error.message);photo_url=sb.storage.from('photos').getPublicUrl(p).data.publicUrl}
  const{error}=await sb.from('targets').insert({group_id:g.id,name,description:$('#td').value,photo_url,...teamField($('#tt').value),...(+$('#tpg').value>0?{paper_size:+$('#tpg').value}:{})});if(error)return alert(error.message);admin(slug)};
 document.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>editTarget(data.targets.find(x=>x.id===b.dataset.edit),data.targets,()=>admin(slug)));
 document.querySelectorAll('[data-dt]').forEach(b=>b.onclick=async()=>{if(!confirm('대상과 모든 메시지를 삭제할까요?'))return;
  const t=data.targets.find(x=>x.id===b.dataset.dt);const{error}=await sb.from('targets').delete().eq('id',b.dataset.dt);if(error)return alert(error.message);
  const path=photoPath(t&&t.photo_url);if(path)await sb.storage.from('photos').remove([path]);admin(slug)});
 document.querySelectorAll('[data-dm]').forEach(b=>b.onclick=async()=>{if(!confirm('이 메시지를 삭제할까요?'))return;await sb.from('messages').delete().eq('id',b.dataset.dm);admin(slug)});
}
// 색 변환: #RRGGBB <-> HSV (h 0~360, s·v 0~1). 회색처럼 색상이 없는 색은 원래 h를 유지
function toHsv(c,h0=0){const n=parseInt(c.slice(1),16),r=(n>>16&255)/255,g=(n>>8&255)/255,b=(n&255)/255,mx=Math.max(r,g,b),d=mx-Math.min(r,g,b);
 let h=h0;if(d){h=mx===r?((g-b)/d)%6:mx===g?(b-r)/d+2:(r-g)/d+4;h=(h*60+360)%360}
 return{h,s:mx?d/mx:0,v:mx}}
function hsvHex({h,s,v}){const f=k=>{const x=(k+h/60)%6;return v-v*s*Math.max(0,Math.min(x,4-x,1))};
 return '#'+[f(5),f(3),f(1)].map(x=>Math.round(x*255).toString(16).padStart(2,'0')).join('')}
// 대상 수정 팝업: 이름·소그룹·설명·종이 크기
function editTarget(t,all,done){let d=$('#edlg');if(d)d.remove();
 document.body.insertAdjacentHTML('beforeend',`<dialog id="edlg"><form method="dialog"><h3>대상 수정</h3>
  <input id="en" placeholder="이름" value="${esc(t.name)}" maxlength="40"><input id="et" placeholder="소그룹 (비우면 소그룹 없음)" maxlength="30" list="teamlist2" value="${esc(t.team||'')}">
  <datalist id="teamlist2">${teamsOf(all).map(n=>`<option value="${esc(n)}">`).join('')}</datalist>
  <textarea id="ed" placeholder="설명">${esc(t.description||'')}</textarea>
  <label class="fl2">종이 크기 <span class="muted">바꿔도 이미 쓴 메시지는 크기 그대로 가운데 기준으로 남아요.</span></label>${sizeSelect('epg',sizeOf(t))}
  <p id="em" class="muted"></p><div class="row end"><button class="sub" value="cancel" formnovalidate>취소</button><button id="es" type="button">저장</button></div></form></dialog>`);
 d=$('#edlg');d.addEventListener('close',()=>d.remove());d.addEventListener('click',e=>{if(e.target===d)d.close()});d.showModal();
 $('#es').onclick=async()=>{const name=$('#en').value.trim();if(!name){$('#em').textContent='이름을 입력하세요';return}
  $('#es').disabled=true;const fail=m=>{$('#es').disabled=false;$('#em').textContent=m};
  const{error}=await sb.from('targets').update({name,description:$('#ed').value,...teamField($('#et').value,t.team)}).eq('id',t.id);if(error)return fail(error.message);
  const p=+$('#epg').value;if(p!==sizeOf(t)){const r=await sb.rpc('set_paper_size',{p_target:t.id,p_size:p});if(r.error)return fail(r.error.message)}
  d.close();done()}}
// 사진 제한 (migrate3.sql의 버킷 설정과 같게 유지)
const PHOTO_TYPES=['image/jpeg','image/png','image/webp','image/gif'],PHOTO_MAX=5*1024*1024;
// 휴대폰 사진처럼 큰 사진은 긴 변 1280px WEBP로 줄여서 올림 (GIF는 움직임이 사라지지 않게 그대로)
async function shrinkPhoto(f,max=1280){if(f.type==='image/gif')return f;
 try{const bmp=await createImageBitmap(f);const r=Math.min(1,max/Math.max(bmp.width,bmp.height));
  if(r===1&&f.size<=1024*1024)return f;
  const c=document.createElement('canvas');c.width=Math.round(bmp.width*r);c.height=Math.round(bmp.height*r);
  const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(bmp,0,0,c.width,c.height);
  const blob=await new Promise(ok=>c.toBlob(ok,'image/webp',0.85));if(!blob)return f;
  return new File([blob],f.name.replace(/\.\w+$/,'')+'.webp',{type:'image/webp'})}catch(e){return f}}
// 공개 URL에서 버킷 안 경로를 꺼냄 (.../object/public/photos/<경로>)
function photoPath(url){if(!url)return null;const k='/object/public/photos/',i=url.indexOf(k);return i<0?null:decodeURIComponent(url.slice(i+k.length).split('?')[0])}
init();
