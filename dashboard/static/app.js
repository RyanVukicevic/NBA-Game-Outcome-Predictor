'use strict';
const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon = n => `<i data-lucide="${n}" aria-hidden="true"></i>`;
const icons = () => window.lucide?.createIcons();
const state = {data:null, view:'games', book:localStorage.getItem('nba.book') || 'draftkings', zone:localStorage.getItem('nba.zone') || 'America/New_York', theme:localStorage.getItem('nba.theme.v2') || 'dark', gameLayout:localStorage.getItem('nba.gameLayout') || 'cards', query:'', date:'', status:'all', page:0, policy:'', modelTab:'production', historyMode:'official', sort:'elo', teamPreset:'top5', teamRange:'1', customTeams:[], request:0};
const names = {games:'Games',teams:'Teams & Elo',performance:'Performance',history:'History',model:'Model',guide:'Methodology',system:'System'};
function readRoute(){const parts=location.hash.replace(/^#/,'').split('/');return {view:names[parts[0]]?parts[0]:'games',gameId:parts[0]==='games'&&parts[1]==='game'?parts[2]:null};}
const TEAM_COLORS={ATL:'#e03a3e',BOS:'#007a33',BKN:'#a7a9ac',CHA:'#1d8cab',CHI:'#ce1141',CLE:'#ffb81c',DAL:'#00538c',DEN:'#fec524',DET:'#c8102e',GSW:'#ffc72c',HOU:'#ba0c2f',IND:'#fdbb30',LAC:'#1d428a',LAL:'#552583',MEM:'#5d76a9',MIA:'#98002e',MIL:'#00471b',MIN:'#78be20',NOP:'#0c2340',NYK:'#f58426',OKC:'#007ac1',ORL:'#0077c0',PHI:'#ed174c',PHX:'#e56020',POR:'#f0163a',SAC:'#5a2d81',SAS:'#a5acaf',TOR:'#ce1141',UTA:'#fff21f',WAS:'#002b5c'};
const pct = (v, digits=1) => v == null ? '--' : `${(v*100).toFixed(digits)}%`;
const num = (v, digits=0) => v == null ? '--' : Number(v).toLocaleString(undefined,{minimumFractionDigits:digits,maximumFractionDigits:digits});
const money = v => v == null ? '--' : new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(v);
const signed = (v,digits=0) => v == null ? '--' : `${v>0?'+':''}${Number(v).toFixed(digits)}`;
const zone = () => state.zone==='local' ? Intl.DateTimeFormat().resolvedOptions().timeZone : state.zone;
function stamp(v, options={}) { if (!v) return '--'; return new Intl.DateTimeFormat('en-US',{timeZone:zone(),month:'short',day:'numeric',hour:'numeric',minute:'2-digit',...options}).format(new Date(v)); }
function dateOnly(v) {return v ? new Date(v+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}) : '--';}
function dayKey(v){return new Intl.DateTimeFormat('en-CA',{timeZone:zone(),year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(v));}
const teamName = t => state.data?.teams[t]?.name || t;
const bookName = b => state.data?.bookmaker_names?.[b]||({draftkings:'DraftKings',fanduel:'FanDuel',betmgm:'BetMGM',betrivers:'BetRivers'})[b]||b;
function shoppingPrices(g,compact=false){const q=g.best_prices;if(!q?.home&&!q?.away)return '';const sides=['away','home'].map(side=>{const offer=q[side];return offer?`${esc(g[side])} <strong>${signed(offer.american_odds)}</strong> <span>${esc(bookName(offer.bookmaker))}</span>`:`${esc(g[side])} --`;});return compact?`<small>${window.COURTSIDE_STATIC?'Snapshot best':'Fresh best'}: ${sides.join(' / ')}</small>`:`<div class="shopping-prices"><span class="muted">${window.COURTSIDE_STATIC?'Best prices at snapshot':'Fresh best prices'} / Confirmed accounts</span><div>${sides.map(s=>`<span>${s}</span>`).join('')}</div></div>`;}
const teamRecord = t => {const s=state.data?.standings?.teams?.[t];return s?`${s.wins}-${s.losses}`:'--';};
const conferencePlace = t => {const s=state.data?.standings?.teams?.[t];return s?`${s.conference} #${s.conference_rank}`:'--';};
function teamStanding(t){const s=state.data?.standings;return `<span class="team-standing" title="${esc(s?.observed?`${s.season} regular season / NBA standings updated ${stamp(s.observed)}${s.stale?' / Stale snapshot':''}`:'NBA standings unavailable')}">${esc(teamRecord(t))}<span>${esc(conferencePlace(t))}</span></span>`;}
function standingsContext(){const s=state.data?.standings;return `<p class="standings-context ${s?.available&&s.stale?'negative':''}">${esc(s?.available?`${s.season} NBA standings / Updated ${stamp(s.observed,{year:'numeric'})}${s.stale?' / Stale snapshot':''}. Regular season only; conference position is separate from Elo rank.`:'NBA season standings unavailable. Records are not filled with estimates.')}</p>`;}
const logo = (t, cls='team-logo') => `<img class="${cls}" src="/assets/${esc(t)}.png" alt="${esc(t)} logo" width="60" height="60" loading="lazy">`;
const tag = (text, color='', glyph='') => `<span class="pill ${color}">${glyph?icon(glyph):''}${esc(text)}</span>`;
const empty = (title, detail, glyph='inbox') => `<div class="empty">${icon(glyph)}<h3>${esc(title)}</h3><p>${esc(detail)}</p></div>`;
const notice = (text, warning=false) => `<div class="notice ${warning?'warning':''}">${icon(warning?'triangle-alert':'info')}<span>${esc(text)}</span></div>`;
const stat = (label,value,detail,glyph) => `<div class="stat"><div class="stat-label">${glyph?icon(glyph):''}${esc(label)}</div><strong>${esc(value)}</strong><small>${esc(detail)}</small></div>`;
function heading(title,sub,side=''){return `<div class="page-heading"><div><div class="eyebrow">NBA / ${esc(state.view.toUpperCase())}</div><h1>${esc(title)}</h1><p class="subtitle">${esc(sub)}</p></div>${side}</div>`;}
function defs(items){return `<dl class="definition-list">${items.map(([k,v])=>`<div><dt>${esc(k)}</dt><dd>${esc(v??'--')}</dd></div>`).join('')}</dl>`;}
const staticCache = new Map();
async function staticJson(path){
  if(!staticCache.has(path))staticCache.set(path,fetch(path,{cache:'no-store'}).then(r=>{if(!r.ok)throw new Error(`Unable to load published data (${r.status}).`);return r.json();}));
  return staticCache.get(path);
}
async function staticApi(path){
  const u=new URL(path,'https://courtside.invalid/'),name=u.pathname.replace(/^\//,'');
  if(name==='overview')return staticJson(`/data/overview/${encodeURIComponent(u.searchParams.get('bookmaker')||'draftkings')}.json`);
  if(name==='game'){
    const book=u.searchParams.get('bookmaker')||'draftkings',id=u.searchParams.get('id')||'';
    const manifest=await staticJson('/data/manifest.json');
    const chunk=manifest.game_chunks?.[book]?.[id];
    if(manifest.format===2&&!chunk)throw new Error('Published matchup is unavailable.');
    const games=await staticJson(manifest.format===2?`/data/games/${encodeURIComponent(book)}/${encodeURIComponent(chunk)}`:`/data/games/${encodeURIComponent(book)}.json`);
    const game=games[id];
    if(!game)throw new Error('Published matchup is unavailable.');
    return game;
  }
  if(name==='team')return staticJson(`/data/team/${encodeURIComponent(u.searchParams.get('id')||'')}.json`);
  if(name==='performance')return staticJson(`/data/performance/${encodeURIComponent(u.searchParams.get('policy')||'default')}.json`);
  if(name==='research')return staticJson('/data/research.json');
  if(name==='elo'){
    const wanted=new Set((u.searchParams.get('teams')||'').split(',').filter(Boolean));
    const all=await staticJson('/data/elo.json');
    return {series:all.series.filter(s=>wanted.has(s.team))};
  }
  throw new Error('Published endpoint is unavailable.');
}
async function api(path){
  if(window.COURTSIDE_STATIC)return staticApi(path);
  const r=await fetch(`/api/${path}`,{cache:'no-store'});if(!r.ok)throw new Error(`Unable to load saved data (${r.status}).`);return r.json();
}
function toast(text){$('#toast').textContent=text;$('#toast').style.display='block';setTimeout(()=>$('#toast').style.display='none',4000);}
function applyTheme(){document.documentElement.dataset.theme=state.theme;const button=$('#theme-toggle');if(button){button.innerHTML=icon(state.theme==='dark'?'sun':'moon');button.title=state.theme==='dark'?'Use light mode':'Use dark mode';button.setAttribute('aria-label',button.title);}icons();}
function activate(){ $$('nav a').forEach(a=>{a.classList.toggle('active',a.dataset.view===state.view);if(a.dataset.view===state.view)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');}); $('#crumb').textContent=names[state.view]; }
async function refresh(){
  $('#refresh').disabled=true;
  try {state.data=await api(`overview?bookmaker=${encodeURIComponent(state.book)}`);$('#refreshed').textContent=`Read ${stamp(state.data.as_of,{month:undefined,day:undefined})}`;$('#nav-count').textContent=upcoming().length;await render();const route=readRoute();if(route.gameId)await openGame(route.gameId);}
  catch(e){if(!state.data)$('#main').innerHTML=empty('Workspace unavailable',e.message,'triangle-alert');else toast(e.message);icons();}
  finally{$('#refresh').disabled=false;}
}
function upcoming(){const now=new Date(state.data.as_of);const end=+now+90*86400000;return state.data.games.filter(g=>+new Date(g.tipoff)>+now&&+new Date(g.tipoff)<=end);}
async function render(){
  if(!state.data)return;
  const request=++state.request;activate();
  try{
    if(state.view==='games')renderGames();
    if(state.view==='teams')await renderTeams(request);
    if(state.view==='system')renderSystem();
    if(state.view==='guide')renderGuide();
    if(state.view==='model')await renderModel(request);
    if(state.view==='performance'||state.view==='history'){
      $('#main').innerHTML=heading(names[state.view],'Saved, prospective records')+'<div class="loading"><span class="spinner"></span>Reading the ledger</div>';
      const p=await api(`performance${state.policy?'?policy='+encodeURIComponent(state.policy):''}`);
      if(request!==state.request)return;
      state.performance=p;
      state.view==='performance'?renderPerformance(p):renderHistory(p);
    }
    icons();
  }catch(e){if(request===state.request){$('#main').innerHTML=empty('Could not load this view',e.message,'triangle-alert');icons();}}
}
function card(g){
  const p=g.probability, signal=g.signal, q=g.odds, color=signal.status==='qualifies'?'green':signal.status==='no_bet'?'red':'';
  const glyph=signal.status==='qualifies'?'circle-check':signal.status==='no_bet'?'circle-minus':'clock-3';
  const t=gameTraits(g),awayPicked=t.pick==='away',homePicked=t.pick==='home';
  return `<article class="game-card ${signal.status}" data-game="${esc(g.id)}">
    <div class="card-meta"><span>${esc(stamp(g.tipoff))}</span><span class="card-tags">${t.role?tag(t.role==='underdog'?'Model Picks Underdog':'Model Picks Favorite',t.role==='underdog'?'amber':'',t.role==='underdog'?'dog':'crown'):''}${tag(signal.label,color,glyph)}</span></div>
    <div class="matchup"><div class="team-side ${awayPicked?'picked':''}">${logo(g.away)}<span class="team-code">${esc(g.away)}</span><span class="team-city">${esc(state.data.teams[g.away]?.nickname||'Away')}</span>${teamStanding(g.away)}</div><div class="versus">AT</div><div class="team-side ${homePicked?'picked':''}">${logo(g.home)}<span class="team-code">${esc(g.home)}</span><span class="team-city">${esc(state.data.teams[g.home]?.nickname||'Home')}</span>${teamStanding(g.home)}</div></div>
    <div class="probability-line"><div class="probability-labels"><strong class="${awayPicked?'picked':''}">${esc(g.away)} ${pct(p==null?null:1-p)}${awayPicked?'<span class="pick-dot"></span>':''}</strong><span class="muted tiny">MODEL WIN %</span><strong class="${homePicked?'picked':''}">${homePicked?'<span class="pick-dot"></span>':''}${esc(g.home)} ${pct(p)}</strong></div><div class="probability-bar"><span style="width:${p==null?50:(1-p)*100}%"></span></div><div class="tiny forecast-meta">${g.forecast_at?'Forecast '+esc(stamp(g.forecast_at)):'No saved forecast'}${t.bestEv!=null?` &middot; <span class="indicative-ev ${t.bestEv>=0?'positive':'negative'}">Best Indicative EV - ${signed(t.bestEv*100,1)}%</span>`:''}</div></div>
    <div class="odds-row"><span class="muted">${esc(bookName(state.book))}</span><div class="odds-pair"><span>${esc(g.away)} <strong>${signed(q?.away_american)}</strong></span><span>${esc(g.home)} <strong>${signed(q?.home_american)}</strong></span></div></div>
    ${shoppingPrices(g)}<div class="signal-reason">${signal.selection?`<strong>${esc(g[signal.selection])}</strong> &middot; `:''}${esc(signal.reason)}${signal.ev!=null?` &middot; EV ${signed(signal.ev*100,1)}%`:''}</div>
    <button class="card-action" data-open-game="${esc(g.id)}">${g.official?'Official decision saved':'Matchup details'}${icon('arrow-up-right')}</button>
  </article>`;
}
function gameTable(rows){
  return `<div class="table-wrap game-table"><table><thead><tr><th>TIPOFF</th><th>MATCHUP</th><th>MODEL PICK</th><th>AMERICAN ODDS</th><th>DECISION</th><th>WHY</th><th></th></tr></thead><tbody>${rows.map(g=>{const p=g.probability,q=g.odds,s=g.signal,t=gameTraits(g),color=s.status==='qualifies'?'green':s.status==='no_bet'?'red':'';return `<tr class="game-row ${s.status}"><td class="nowrap">${esc(stamp(g.tipoff))}</td><td><div class="compact-matchup"><span class="${t.pick==='away'?'picked':''}">${logo(g.away,'row-logo')}<strong>${esc(g.away)}</strong></span><span class="muted">at</span><span class="${t.pick==='home'?'picked':''}">${logo(g.home,'row-logo')}<strong>${esc(g.home)}</strong></span></div><div class="table-records"><span>${esc(g.away)}${teamStanding(g.away)}</span><span>${esc(g.home)}${teamStanding(g.home)}</span></div></td><td class="nowrap"><strong class="picked-text">${esc(t.pick?g[t.pick]:'--')} ${pct(t.confidence)}</strong>${t.role?`<small>Model Pick / ${esc(t.role==='underdog'?'Underdog':'Favorite')}</small>`:''}</td><td class="nowrap">${esc(g.away)} ${signed(q?.away_american)} / ${esc(g.home)} ${signed(q?.home_american)}${shoppingPrices(g,true)}</td><td>${tag(s.label,color,s.status==='qualifies'?'circle-check':s.status==='no_bet'?'circle-minus':'clock-3')}</td><td class="muted">${s.selection?`<strong>${esc(g[s.selection])}</strong> &middot; `:''}${esc(s.reason)}</td><td><button class="icon-button" data-open-game="${esc(g.id)}" title="Matchup details" aria-label="View ${esc(g.away)} at ${esc(g.home)}">${icon('arrow-up-right')}</button></td></tr>`;}).join('')}</tbody></table></div>`;
}
function gameTraits(g){
  const p=g.probability,q=g.odds;if(p==null)return {pick:null,confidence:null,role:null,bestEv:null,positiveEv:false};
  const pick=p>.5?'home':p<.5?'away':null,confidence=Math.max(p,1-p);let role=null;
  if(pick&&q?.home_decimal&&q?.away_decimal){const favorite=q.home_decimal<q.away_decimal?'home':q.away_decimal<q.home_decimal?'away':null;role=favorite?(pick===favorite?'favorite':'underdog'):null;}
  const homeEv=q?.home_decimal?p*q.home_decimal-1:null,awayEv=q?.away_decimal?(1-p)*q.away_decimal-1:null;
  const values=[homeEv,awayEv].filter(Number.isFinite),bestEv=values.length?Math.max(...values):null;
  return {pick,confidence,role,bestEv,positiveEv:bestEv!=null&&bestEv>state.data.policy.minimum_ev};
}
function matchesGameFilter(g){const t=gameTraits(g);return state.status==='all'||g.signal.status===state.status||(state.status==='model_underdog'&&t.role==='underdog')||(state.status==='model_favorite'&&t.role==='favorite')||(state.status==='positive_ev'&&t.positiveEv);}
function renderGames(){
  const all=upcoming();
  let rows=all.filter(g=>(!state.query||`${g.home} ${g.away} ${teamName(g.home)} ${teamName(g.away)}`.toLowerCase().includes(state.query.toLowerCase()))&&(!state.date||dayKey(g.tipoff)===state.date)&&matchesGameFilter(g));
  const pages=Math.max(1,Math.ceil(rows.length/12));state.page=Math.min(state.page,pages-1);
  const dates=[...new Set(all.map(g=>dayKey(g.tipoff)))];
  $('#main').innerHTML=heading('Upcoming games',`${dateOnly(dayKey(state.data.as_of))} / Next 90 days`,tag('Production / LogReg','', 'shield-check'))+
    `<div class="stats-strip">${stat('On the schedule',num(all.length),'Next 90 days','calendar-days')}${stat('Meets criteria',num(all.filter(g=>g.signal.status==='qualifies').length),'Paper previews / locked decisions','circle-check')}${stat('No bet',num(all.filter(g=>g.signal.status==='no_bet').length),'Below the value threshold','circle-minus')}${stat('Pending',num(all.filter(g=>g.signal.status==='pending').length),'Eligibility or freshness checks','clock-3')}</div>`+
    `<div class="toolbar"><label class="field search">${icon('search')}<input id="game-search" aria-label="Search teams" placeholder="Search teams" value="${esc(state.query)}"></label><label class="field">${icon('calendar-days')}<select id="game-date" aria-label="Game date"><option value="">All upcoming dates</option>${dates.map(d=>`<option value="${d}" ${d===state.date?'selected':''}>${esc(dateOnly(d))}</option>`).join('')}</select></label><label class="field"><select id="bookmaker" aria-label="Bookmaker">${state.data.books.map(b=>`<option value="${esc(b)}" ${b===state.book?'selected':''}>${esc(bookName(b))}</option>`).join('')}</select></label><div class="spacer"></div><div class="segmented layout-switch" aria-label="Game layout"><button data-layout="cards" class="${state.gameLayout==='cards'?'active':''}" title="Card view" aria-label="Card view">${icon('layout-grid')}</button><button data-layout="table" class="${state.gameLayout==='table'?'active':''}" title="Table view" aria-label="Table view">${icon('list')}</button></div></div><div class="filter-scroll"><div class="segmented opportunity-filter" aria-label="Opportunity filter">${[['all','All Games',null],['positive_ev','Indicative +EV','badge-dollar-sign'],['model_underdog','Model Pick / Underdog','dog'],['model_favorite','Model Pick / Favorite','crown'],['qualifies','Policy Qualifies','circle-check'],['no_bet','No Bet','circle-minus'],['pending','Pending','clock-3']].map(([k,v,glyph])=>`<button data-filter="${k}" aria-pressed="${state.status===k}" class="${state.status===k?'active':''}">${glyph?icon(glyph):''}${v}</button>`).join('')}</div></div>`+
    `<div class="section-heading"><h2>${state.date?esc(dateOnly(state.date)):'Matchups'}</h2><small>${num(rows.length)} games &middot; ${esc(zone())}</small></div>`+standingsContext()+
    (rows.length?`${state.gameLayout==='cards'?'<div class="game-grid">'+rows.slice(state.page*12,state.page*12+12).map(card).join('')+'</div>':gameTable(rows.slice(state.page*12,state.page*12+12))}<div class="pager"><button class="icon-button" data-page="-1" title="Previous page" aria-label="Previous page" ${!state.page?'disabled':''}>${icon('chevron-left')}</button><span>${state.page+1} / ${pages}</span><button class="icon-button" data-page="1" title="Next page" aria-label="Next page" ${state.page>=pages-1?'disabled':''}>${icon('chevron-right')}</button></div>`:empty('No matching games','Try another date or filter. Missing games are not filled with sample predictions.','calendar-x'))+
    notice(`Paper preview: expected return must exceed ${pct(state.data.policy.minimum_ev,0)}. Odds must be no older than ${state.data.policy.odds_max_age_minutes} minutes; forecasts no older than ${state.data.policy.prediction_max_age_hours} hours. A qualifying estimate does not guarantee a win.`);
  $('#game-search').oninput=e=>{const pos=e.target.selectionStart;state.query=e.target.value;state.page=0;renderGames();icons();$('#game-search').focus();$('#game-search').setSelectionRange(pos,pos);};
  $('#game-date').onchange=e=>{state.date=e.target.value;state.page=0;renderGames();icons();};
  $('#bookmaker').onchange=e=>{state.book=e.target.value;localStorage.setItem('nba.book',state.book);refresh();};
  $$('[data-filter]').forEach(b=>b.onclick=()=>{state.status=b.dataset.filter;state.page=0;renderGames();icons();});
  $$('[data-layout]').forEach(b=>b.onclick=()=>{state.gameLayout=b.dataset.layout;localStorage.setItem('nba.gameLayout',state.gameLayout);renderGames();icons();});
  $$('[data-page]').forEach(b=>b.onclick=()=>{state.page+=Number(b.dataset.page);renderGames();icons();$('#main').scrollIntoView({behavior:'smooth'});});
  bindGames();
}
function bindGames(){ $$('[data-open-game]').forEach(b=>b.onclick=()=>{const route=`games/game/${b.dataset.openGame}`;if(location.hash.slice(1)===route)openGame(b.dataset.openGame);else location.hash=route;}); }
function comparisonTeams(m){const ranked=[...(m.teams||[])].sort((a,b)=>a.rank-b.rank);if(state.teamPreset==='top5')return ranked.slice(0,5).map(x=>x.team);if(state.teamPreset==='top10')return ranked.slice(0,10).map(x=>x.team);if(state.teamPreset==='bottom5')return ranked.slice(-5).map(x=>x.team);if(state.teamPreset==='bottom10')return ranked.slice(-10).map(x=>x.team);return state.customTeams.slice(0,10);}
function seasonFloor(series,count){const dates=series.flatMap(s=>s.points.map(p=>new Date(`${p.date}T12:00:00Z`))).filter(d=>!isNaN(d));if(!dates.length)return null;const latest=new Date(Math.max(...dates)),season=latest.getUTCMonth()>=6?latest.getUTCFullYear():latest.getUTCFullYear()-1;return Date.UTC(season-Number(count)+1,6,1);}
function eloLines(payload,count){const floor=seasonFloor(payload.series,count);return payload.series.map(s=>({name:s.team,color:TEAM_COLORS[s.team]||'#78b4ee',values:s.points.filter(p=>!floor||+new Date(`${p.date}T12:00:00Z`)>=floor).map(p=>({x:+new Date(`${p.date}T12:00:00Z`),y:p.elo}))}));}
function eloLegend(lines){return `<div class="legend team-legend">${lines.map(s=>`<span><span class="dot" style="background:${s.color}"></span>${esc(s.name)}</span>`).join('')}</div>`;}
function drawEloComparison(payload,range=state.teamRange,id='comparison-chart',legendId='comparison-legend'){const lines=eloLines(payload,range);const holder=document.getElementById(legendId);if(holder)holder.innerHTML=eloLegend(lines);chart(id,lines);}
async function renderTeams(request=state.request){
  const m=state.data.model;
  let rows=[...(m.teams||[])];if(state.sort==='change')rows.sort((a,b)=>b.change-a.change);
  const board=`<div class="section-heading"><h2>Current Elo leaderboard</h2></div>${standingsContext()}<div class="toolbar"><div class="segmented"><button data-sort="elo" class="${state.sort==='elo'?'active':''}">Elo ranking</button><button data-sort="change" class="${state.sort==='change'?'active':''}">Recent movement</button></div></div>`+
    (rows.length?`<div class="table-wrap"><table><thead><tr><th>ELO RANK</th><th>TEAM</th><th class="number">SEASON W-L</th><th>NBA CONFERENCE</th><th class="number">ELO</th><th class="number">LAST 5 CHANGE</th><th class="number">LAST 10</th><th>LAST GAME</th><th></th></tr></thead><tbody>${rows.map(t=>`<tr><td class="rank">${t.rank}</td><td><button class="text-button team-cell" data-team="${esc(t.team)}">${logo(t.team)}<span>${esc(teamName(t.team))}</span></button></td><td class="number">${esc(teamRecord(t.team))}</td><td class="nowrap">${esc(conferencePlace(t.team))}</td><td class="number"><strong>${num(t.elo,1)}</strong></td><td class="number ${t.change>=0?'positive':'negative'}">${signed(t.change,1)}</td><td class="number">${t.wins}-${t.losses}</td><td class="muted nowrap">${dateOnly(t.last_game)}</td><td><button class="icon-button" data-team="${esc(t.team)}" title="View ${esc(t.team)}" aria-label="View ${esc(t.team)}">${icon('arrow-up-right')}</button></td></tr>`).join('')}</tbody></table></div>`:empty('No production Elo snapshot','The configured model has no saved Elo board.'));
  const comparison=`<div class="section-heading"><h2>Elo comparison</h2><small>Multi-series time-series line chart</small></div><div class="toolbar"><label class="field"><select id="elo-preset" aria-label="Elo team group">${[['top5','Top 5'],['top10','Top 10'],['bottom5','Bottom 5'],['bottom10','Bottom 10'],['custom','Build Your Own']].map(([k,v])=>`<option value="${k}" ${state.teamPreset===k?'selected':''}>${v}</option>`).join('')}</select></label><label class="field"><select id="elo-range" aria-label="Elo history range">${[['1','This Season'],['2','Past 2 Seasons'],['3','Past 3 Seasons']].map(([k,v])=>`<option value="${k}" ${state.teamRange===k?'selected':''}>${v}</option>`).join('')}</select></label><button class="button" id="elo-refresh">${icon('refresh-cw')}Generate Chart</button></div><div id="team-picker" class="team-picker ${state.teamPreset==='custom'?'':'hidden'}">${[...(m.teams||[])].sort((a,b)=>a.team.localeCompare(b.team)).map(t=>`<label><input type="checkbox" value="${esc(t.team)}" ${state.customTeams.includes(t.team)?'checked':''}><span>${logo(t.team,'picker-logo')}${esc(t.team)}</span></label>`).join('')}</div><div class="chart-container elo-comparison"><canvas id="comparison-chart" role="img" aria-label="Selected teams Elo comparison"></canvas></div><div id="comparison-legend"></div>`;
  $('#main').innerHTML=heading('Teams & Elo',`Production snapshot / Games incorporated through ${dateOnly(m.metadata?.snapshot_end)}`,tag(`${rows.length} teams`))+
    notice('Ratings update when the production history is refreshed. These are saved postgame ratings; next-season forecasts apply the configured offseason carryover.')+
    board+comparison;
  $$('[data-sort]').forEach(b=>b.onclick=()=>{state.sort=b.dataset.sort;renderTeams(state.request);icons();});
  $$('[data-team]').forEach(b=>b.onclick=()=>openTeam(b.dataset.team));
  const load=async selected=>{const teams=selected||comparisonTeams(m);if(!teams.length){$('#comparison-legend').innerHTML=notice('Choose one to ten teams for the comparison.');return;}const payload=await api(`elo?teams=${encodeURIComponent(teams.join(','))}`);if(request!==state.request)return;drawEloComparison(payload);};
  $('#elo-preset').onchange=async e=>{state.teamPreset=e.target.value;await renderTeams(state.request);icons();};
  $('#elo-range').onchange=e=>{state.teamRange=e.target.value;};
  $('#elo-refresh').onclick=()=>{const selected=state.teamPreset==='custom'?$$('#team-picker input:checked').map(x=>x.value):null;if(selected)state.customTeams=selected;load(selected);};
  $$('#team-picker input').forEach(input=>input.onchange=()=>{const checked=$$('#team-picker input:checked').map(x=>x.value);if(checked.length>10){input.checked=false;toast('Choose up to 10 teams.');return;}state.customTeams=checked;});
  try{await load();}catch(e){if(request===state.request)$('#comparison-legend').innerHTML=notice(e.message,true);}
}
function policySelect(){return `<label class="field policy-field"><select id="policy-select" aria-label="Performance policy"><option value="">Current model / DraftKings / T-60 / v2</option>${state.data.policies.filter(p=>p.id!==state.data.policy.id).map(p=>`<option value="${esc(p.id)}" ${p.id===state.policy?'selected':''}>${esc(p.bookmaker)} / T-${p.horizon_minutes} / v${p.version} / ${p.model_id.slice(0,8)}</option>`).join('')}</select></label>`;}
function bindPolicy(){const s=$('#policy-select');if(s)s.onchange=e=>{state.policy=e.target.value;render();};}
function renderPerformance(p){
  const model=p.metrics.find(m=>m.forecaster==='model'), value=p.summary.find(s=>s.strategy==='model_value');
  $('#main').innerHTML=heading('Performance','Prospective results / Official paper-policy cohort',tag('Paper only','', 'flask-conical'))+
    `<div class="toolbar">${policySelect()}<div class="spacer"></div><button class="button" id="export">${icon('download')}Export decisions</button></div>`+
    `<div class="stats-strip">${stat('Accuracy',pct(model?.accuracy),`${num(model?.games||0)} scored games`,'target')}${stat('Log loss',num(model?.log_loss,4),'Lower is better','chart-no-axes-combined')}${stat('Brier score',num(model?.brier,4),'Lower is better','scale')}${stat('Model-value profit',money(value?.profit),`${num(value?.wins||0)} wins / ${num(value?.losses||0)} losses`,'wallet')}</div>`+
    (!p.decisions?empty('Your prospective track record starts here','No official decisions have been saved for this policy. Historical backtests are kept in Model / Research, not counted as live results.','chart-no-axes-combined'):'')+
    `<div class="section-heading"><h2>Strategy comparison</h2><small>${esc(p.stake_policy)} &middot; same T-60 cohort</small></div><div class="table-wrap"><table><thead><tr><th>STRATEGY</th><th class="number">SETTLED BETS</th><th class="number">STAKE</th><th class="number">PROFIT</th><th class="number">ROI</th><th class="number">DRAWDOWN</th><th class="number">PENDING</th><th class="number">SKIPPED</th></tr></thead><tbody>${p.summary.map(r=>`<tr><td><button class="strategy-link" data-strategy="${esc(r.strategy)}">${icon(p.strategies?.[r.strategy]?.icon||'circle-help')}<span>${esc(strategyName(r.strategy,p))}</span>${icon('circle-help')}</button></td><td class="number">${r.wins+r.losses}</td><td class="number">${money(r.settled_stake)}</td><td class="number ${r.profit>=0?'positive':'negative'}">${money(r.profit)}</td><td class="number">${pct(r.roi)}</td><td class="number">${money(r.max_drawdown)}</td><td class="number">${r.pending}</td><td class="number">${r.skipped}</td></tr>`).join('')}</tbody></table></div>`+
    (p.curve.length?`<div class="section-heading"><h2>Cumulative paper profit</h2></div><div class="chart-container"><canvas id="profit-chart" role="img" aria-label="Cumulative paper profit by strategy"></canvas></div><div class="legend"><span><span class="dot"></span>Model value</span><span><span class="dot green"></span>Favorite</span></div>`:'')+
    (p.calibration.length?`<div class="section-heading"><h2>Calibration</h2></div><div class="table-wrap"><table><thead><tr><th>FORECASTER</th><th>PROBABILITY BIN</th><th>GAMES</th><th>MEAN FORECAST</th><th>OBSERVED HOME WINS</th></tr></thead><tbody>${p.calibration.map(r=>`<tr><td>${esc(r.forecaster)}</td><td>${r.bin*10}-${(r.bin+1)*10}%</td><td>${r.games}</td><td>${pct(r.mean_prediction)}</td><td>${pct(r.observed_win_rate)}</td></tr>`).join('')}</tbody></table></div>`:'')+
    notice('Prediction scores here use settled games with valid policy decisions and matching odds. Skips are retained. Profit is simulated at recorded prices, not proof those prices were executable.');
  bindPolicy();$$('[data-strategy]').forEach(b=>b.onclick=()=>openStrategy(b.dataset.strategy,p));$('#export').onclick=()=>downloadCSV(p.rows,'paper-decisions.csv');
  if(p.curve.length)chart('profit-chart',['model_value','favorite'].map((s,i)=>({name:s,color:i?'#27825e':'#2268bd',values:p.curve.filter(r=>r.strategy===s).map(r=>({x:+new Date(r.date),y:r.profit}))})),{money:true});
}
const strategyName=(s,p=state.performance)=>p?.strategies?.[s]?.name||({favorite:'Market favorite',home:'Always home',model_winner:'Model winner',model_value:'Model value'})[s]||s;
function renderHistory(p){
  const rows=p.rows.filter(r=>r.strategy==='model_value').slice().reverse();
  $('#main').innerHTML=heading('Forecast history','Immutable forecasts, recorded prices, and official decisions')+
    `<div class="tabs"><button data-history="official" class="${state.historyMode==='official'?'active':''}">Official decisions</button><button data-history="snapshots" class="${state.historyMode==='snapshots'?'active':''}">Upcoming snapshots</button></div>`+
    (state.historyMode==='official'?`<div class="toolbar">${policySelect()}<div class="spacer"></div><button class="button" id="export">${icon('download')}Export</button></div>`+
      (rows.length?`<div class="table-wrap"><table><thead><tr><th>CUTOFF</th><th>MATCHUP</th><th>SELECTION</th><th>STATUS</th><th class="number">ODDS</th><th class="number">PROFIT</th><th>REASON</th></tr></thead><tbody>${rows.map(r=>`<tr><td class="nowrap">${esc(stamp(r.cutoff))}</td><td><button class="text-button" data-open-game="${esc(r.game_id)}">${esc(r.away)} at ${esc(r.home)}</button></td><td>${esc(r.selection?r[r.selection]:'--')}</td><td>${tag(r.status,r.status==='win'?'green':r.status==='loss'?'red':'')}</td><td class="number">${signed(r.american_odds)}</td><td class="number">${money(r.profit)}</td><td>${esc(r.reason||'--')}</td></tr>`).join('')}</tbody></table></div>`:empty('No official decisions yet','The scheduler records a fixed-cutoff decision. Refreshing this page does not create or backdate one.','history')):
      `<div class="table-wrap"><table><thead><tr><th>TIPOFF</th><th>MATCHUP</th><th>LAST FORECAST</th><th>HOME WIN %</th><th>READINESS</th><th></th></tr></thead><tbody>${upcoming().map(g=>`<tr><td class="nowrap">${esc(stamp(g.tipoff))}</td><td>${esc(g.away)} at ${esc(g.home)}</td><td class="nowrap">${esc(stamp(g.forecast_at))}</td><td>${pct(g.probability)}</td><td>${esc(g.eligibility.status.replaceAll('_',' '))}</td><td><button class="icon-button" data-open-game="${esc(g.id)}" title="View snapshots" aria-label="View snapshots for ${esc(g.away)} at ${esc(g.home)}">${icon('arrow-up-right')}</button></td></tr>`).join('')}</tbody></table></div>`);
  $$('[data-history]').forEach(b=>b.onclick=()=>{state.historyMode=b.dataset.history;renderHistory(p);icons();});bindPolicy();bindGames();if($('#export'))$('#export').onclick=()=>downloadCSV(rows,'official-history.csv');
}
function featureLabel(s){return s.replace(/^diff_/,'Difference: ').replace(/^rolling_(\d+)_/,'Last $1: ').replaceAll('_',' ').replace(/\belo\b/g,'Elo').replace(/\bfg3 pct\b/g,'3-point %').replace(/\bfg pct\b/g,'field-goal %');}
function featureDescription(s){
  const label=featureLabel(s),lower=s.toLowerCase();
  if(lower==='is_playoffs')return 'Equals 1 for a playoff game and 0 during the regular season.';
  if(lower.includes('elo_pre'))return 'The home team\'s pregame Elo minus the away team\'s pregame Elo. Elo summarizes team strength and carries partially across seasons.';
  if(lower.includes('elo_change_last_5'))return 'Difference in each team\'s Elo movement over its previous five games, a short-term form signal.';
  if(lower.includes('rest_advantage'))return 'An indicator that this side has more days of rest than its opponent.';
  if(lower.includes('rest_days'))return 'The difference in days since each team last played, capped by the feature pipeline.';
  if(lower.includes('plus_minus'))return 'Difference in rolling average point differential. Positive means the home team has recently outscored opponents by more.';
  if(lower.includes('fg3_pct'))return 'Difference in rolling 3-point shooting percentage over the stated window.';
  if(lower.includes('fg_pct'))return 'Difference in rolling field-goal percentage over the stated window.';
  if(lower.includes('tov'))return 'Difference in rolling turnovers. The fitted sign determines whether the observed difference favors home or away.';
  if(lower.includes('_x_')||lower.startsWith('playoff'))return 'An interaction term: two signals multiplied so their relationship can change together, such as a feature behaving differently in the playoffs.';
  if(lower.startsWith('diff_'))return `${label} compares the home team with the away team using information available before tipoff.`;
  return `${label} is a pregame input to the production logistic-regression model.`;
}
function featureBars(rows,key){const max=Math.max(...rows.map(r=>Math.abs(r[key])),.0001);return rows.map(r=>`<div class="feature-row"><span class="feature-name"><span title="${esc(r.feature)}">${esc(featureLabel(r.feature))}</span><button class="help-button" data-feature-help="${esc(r.feature)}" title="Explain ${esc(featureLabel(r.feature))}" aria-label="Explain ${esc(featureLabel(r.feature))}">${icon('circle-help')}</button></span><div class="feature-track"><span class="${r[key]<0?'negative':''}" style="width:${100*Math.abs(r[key])/max}%"></span></div><span>${signed(r[key],3)}</span></div>`).join('');}
function bindFeatureHelp(root=document){$$('[data-feature-help]',root).forEach(b=>b.onclick=()=>{const row=b.closest('.feature-row'),open=b.getAttribute('aria-expanded')==='true';$$('.feature-explanation',root).forEach(x=>x.remove());$$('[data-feature-help]',root).forEach(x=>x.setAttribute('aria-expanded','false'));if(!open){const note=document.createElement('div');note.className='feature-explanation';note.textContent=featureDescription(b.dataset.featureHelp);row.append(note);b.setAttribute('aria-expanded','true');}});}
function openStrategy(key,p){
  const item=p?.strategies?.[key];if(!item)return;
  const policy=state.data.policies.find(x=>x.id===p.policy_id)||state.data.policy;
  const rows=p.rows.filter(r=>r.strategy===key).slice().sort((a,b)=>b.tipoff.localeCompare(a.tipoff));
  const summary=p.summary.find(r=>r.strategy===key);
  showDialog(item.name);
  $('.dialog-body').innerHTML=`<div class="strategy-explainer">${icon(item.icon||'circle-help')}<div><h3>Rule</h3><p>${esc(item.rule)}</p></div></div>${defs([['Purpose',item.purpose],['Stake',p.stake_policy],['Decision cohort',`Official ${policy.bookmaker} prices at T-${policy.horizon_minutes}`],['Status',item.exploratory?'Exploratory threshold / paper tracking':'Paper tracking only'],['Wins / losses',`${summary?.wins||0} / ${summary?.losses||0}`],['Settled profit',money(summary?.profit)]])}${notice('Strategies can overlap. Each is a separate paper portfolio; do not add their profits together.',true)}<div class="section-heading"><h2>Bet history</h2><button class="icon-button" id="export-strategy" title="Export strategy history" aria-label="Export strategy history">${icon('download')}</button></div><div class="table-wrap"><table><thead><tr><th>TIPOFF</th><th>MATCHUP</th><th>PICK</th><th>ODDS</th><th>MODEL</th><th>EST. EV</th><th>STAKE</th><th>RESULT</th><th>PROFIT</th><th>REASON</th></tr></thead><tbody>${rows.map(r=>{const selected=r.selection==='home'?r.home:r.selection==='away'?r.away:null;const probability=selected?(r.selection==='home'?r.probability:1-r.probability):null;return `<tr><td>${esc(stamp(r.tipoff,{year:'numeric'}))}</td><td>${esc(r.away)} at ${esc(r.home)}</td><td>${esc(selected||'--')}</td><td>${esc(signed(r.american_odds))}</td><td>${pct(probability)}</td><td>${pct(probability!=null&&r.odds!=null?probability*r.odds-1:null)}</td><td>${money(r.stake)}</td><td class="${r.status==='win'?'positive':r.status==='loss'?'negative':''}">${esc(r.status)}</td><td class="${r.profit==null?'':r.profit>=0?'positive':'negative'}">${money(r.profit)}</td><td>${esc(r.reason||'--')}</td></tr>`;}).join('')}</tbody></table></div>`;
  $('#export-strategy').onclick=()=>downloadCSV(rows,`${key}-paper-bets.csv`);
  if(item.exploratory&&p.forward?.[key]){const f=p.forward[key];$('.dialog-body .notice').insertAdjacentHTML('beforebegin',defs([['Forward tracking started',stamp(f.since,{year:'numeric'})],['Forward settled bets',num(f.settled_bets)],['Forward profit',money(f.profit)],['Forward ROI',pct(f.roi)]]));}
  icons();
}
async function renderModel(request){
  const m=state.data.model;
  let body=heading('Inside the model','Production settings and inspectable feature contributions',tag('Logistic regression','', 'sliders-horizontal'))+
    `<div class="tabs"><button data-model-tab="production" class="${state.modelTab==='production'?'active':''}">Production</button><button data-model-tab="research" class="${state.modelTab==='research'?'active':''}">Research archive</button></div>`;
  if(state.modelTab==='research'){
    const rows=await api('research');if(request!==state.request)return;
    body+=notice('Historical research only. These alternatives have not replaced production. Repeatedly inspected seasons are not an untouched final test.',true)+
      (rows.length?`<div class="table-wrap"><table><thead><tr><th>RUN</th><th>PROCEDURE</th><th>GAMES</th><th>ACCURACY</th><th>LOG LOSS</th><th>BRIER</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${esc(r.run)}</td><td>${esc(r.stream)}</td><td>${num(r.games)}</td><td>${pct(r.accuracy,2)}</td><td>${num(r.log_loss,5)}</td><td>${num(r.brier_score,5)}</td></tr>`).join('')}</tbody></table></div>`:empty('No research summary found','Production remains available without research artifacts.'));
  }else if(!m.available){body+=empty('Production artifact unavailable',m.reason);}
  else{
    const s=m.metadata.settings;
    body+=`<div class="two-column"><section><div class="section-heading"><h2>Standardized coefficients</h2><small>${m.features.length} inputs</small></div>${featureBars(m.features,'coefficient')}${notice('Coefficient per one training standard deviation. Positive favors home; negative favors away. Correlated inputs share information, so this is not causal importance.')}</section><section><div class="section-heading"><h2>Production recipe</h2></div>${defs([['Training through',dateOnly(m.metadata.training_end)],['Training games',num(m.metadata.deployment_games)],['Seasons',s.seasons.join(', ')],['Rolling window',s.rolling_window+' games'],['Minimum history',s.min_periods+' game(s)'],['Feature set',`${s.feature_mode} / ${s.feature_set}`],['Rolling history',s.rolling_history],['Elo K / playoff K',`${s.elo_k} / ${s.elo_playoff_k}`],['Home Elo bonus',s.elo_home_advantage],['Offseason retention',pct(s.elo_carryover,0)],['Class weighting','Balanced'],['Source / runtime',m.compatible?'Matches saved artifact':'Mismatch; verification needed']])}<div class="section-heading"><h2>Version identity</h2></div><p class="mono">${esc(m.model_id)}</p>${notice('Research and production stay separate. This dashboard cannot retrain or change model settings.')}</section></div>`;
  }
  $('#main').innerHTML=body;$$('[data-model-tab]').forEach(b=>b.onclick=()=>{state.modelTab=b.dataset.modelTab;render();});bindFeatureHelp($('#main'));
}
function renderSystem(){
  const s=state.data.system,b=s.budget,p=state.data.policy;
  const worker=s.latest_worker,hosted=Boolean(window.COURTSIDE_STATIC),workerAge=worker?.finished?(Date.now()-new Date(worker.finished))/3600000:null;
  const health=worker?.status==='success'&&workerAge!=null&&workerAge<24
    ? `Hosted automation last completed successfully ${stamp(worker.finished)}.`
    : worker
      ? `Latest hosted worker status: ${worker.status}${worker.message?` (${worker.message})`:''}.`
      : hosted
        ? 'Published snapshot is online, but an automatic collector heartbeat has not been connected yet.'
        : 'Local dashboard. Collection runs only while its separate scheduler process is active.';
  const notificationSummary=(s.notifications||[]).map(x=>`${x.status}: ${num(x.count)}`).join(' / ')||'No deliveries recorded';
  $('#main').innerHTML=heading('System & policy','Data health, quota accounting, and the active decision rules',tag('Read-only','', 'lock-keyhole'))+
    `<div class="two-column"><section><div class="section-heading"><h2>Data status</h2></div>${defs([['Ledger',s.ledger_available?'Connected / read-only':'Not found'],['Forecast snapshots',num(s.counts?.forecasts)],['Odds snapshots',num(s.counts?.odds)],['Official decisions',num(s.counts?.decisions)],['Last forecast received',stamp(s.latest_forecast)],['Last odds received',stamp(s.latest_odds)],['Production history through',dateOnly(state.data.model.metadata?.snapshot_end)],['Scheduler',s.scheduler],['Last worker run',stamp(worker?.finished||worker?.started)],['Next planned wake',stamp(worker?.next_wake)],['Published snapshot',stamp(s.published_at)],['Email audit',notificationSummary],['Hosting',s.hosting]])}${notice(health,hosted&&!worker||worker?.status==='failed'||(workerAge!=null&&workerAge>=24))}<div class="section-heading"><h2>Odds allowance</h2></div>${b?`<div class="quota-track"><span style="width:${Math.min(100,(b.accounted_used||0)/500*100)}%"></span></div>${defs([['Accounted usage',`${b.accounted_used||0} / 500 credits`],['Automation allowance left',b.cycle_left],['Daily allowance left',b.daily_left],['Protected reserve','50 credits'],['Reset',stamp(b.reset_at,{year:'numeric'})],['Quota status',b.ready?'Configured':b.reason]])}`:notice('No quota cycle configured.')}</section><section><div class="section-heading"><h2>Paper decision policy</h2></div>${defs([['Bookmaker',p.bookmaker],['Official cutoff',`${p.horizon_minutes} minutes before tipoff`],['Odds freshness',`${p.odds_max_age_minutes} minutes`],['Forecast freshness',`${p.prediction_max_age_hours} hours`],['Minimum expected return',`Greater than ${pct(p.minimum_ev,0)}`],['Paper stake',money(p.stake)],['Policy version',p.version],['Model',p.model_id.slice(0,12)]])}<div class="section-heading"><h2>Safeguards</h2></div><ul class="check-list"><li>${icon('check')}Prior-game eligibility required</li><li>${icon('check')}Stale prices cannot qualify</li><li>${icon('check')}Original snapshots remain immutable</li><li>${icon('check')}No API calls from page refresh</li><li>${icon('check')}No wagering or account credentials</li></ul></section></div>`+
    `<div class="section-heading"><h2>Recent collection activity</h2></div>`+(s.requests?.length?`<div class="table-wrap"><table><thead><tr><th>STARTED</th><th>STATUS</th><th>PURPOSE</th><th>CREDITS</th></tr></thead><tbody>${s.requests.map(r=>`<tr><td>${esc(stamp(r.started))}</td><td>${esc(r.status)}</td><td>${esc(r.purpose)}</td><td>${r.cost}</td></tr>`).join('')}</tbody></table></div>`:empty('No collection activity recorded','The dashboard reads the collector ledger; it does not poll the odds provider.','server'));
}
function renderGuide(){
  $('#main').innerHTML=heading('Methodology','What the production probability means, how decisions lock, and where uncertainty remains',tag('Versioned','', 'book-open'))+
    `<div class="two-column methodology"><section><div class="section-heading"><h2>Production forecast</h2></div><p>The deployed model is balanced logistic regression over pregame team-form differences and Elo. Every forecast pins a model ID, source snapshot, issue time, scheduled tipoff, and exact input values so it can be reproduced later.</p><div class="section-heading"><h2>Temporal evaluation</h2></div><p>Historical accuracy uses forward-only season evaluation: a game is scored only by a model trained without that game or any later result. The deployment artifact then trains on all eligible completed history because future games are evaluated prospectively in the ledger.</p><div class="section-heading"><h2>Calibration</h2></div><p>Calibration asks whether events forecast near 70% actually occur about 70% of the time. Brier score and log loss evaluate probability quality, not just winner accuracy. The beta calibrator remains a research challenger because its historical advantage was too uncertain to justify changing production.</p></section><section><div class="section-heading"><h2>Price and value</h2></div><p>The no-vig market probability removes the sportsbook overround for comparison. Indicative expected value is model win probability multiplied by the offered decimal payout, minus one. Positive EV is an estimate, not a guarantee, and errors in calibration directly become errors in EV.</p><div class="section-heading"><h2>Locked policy</h2></div><p>The official paper cohort uses the saved DraftKings moneyline nearest T-60 that passes freshness and schedule checks. Both teams' earlier games must already be incorporated. Once locked, later forecasts or line movement never rewrite that decision.</p><div class="section-heading"><h2>Research boundary</h2></div><p>Player availability, expected minutes, lineup strength, alternate calibration, and staking rules remain separately labeled research until forward tests show reliable improvement. Courtside records paper decisions and never places a wager.</p></section></div>`;
}
let modalToken=0;
function showDialog(title,gameId=null){const d=$('#detail');$('#detail-content').innerHTML=`<div class="dialog-head"><h2>${esc(title)}</h2><div class="dialog-actions">${gameId?`<button class="icon-button" id="share-detail" aria-label="Share matchup" title="Share matchup">${icon('share-2')}</button>`:''}<button class="icon-button" id="close-detail" aria-label="Close details" title="Close">${icon('x')}</button></div></div><div class="dialog-body"><div class="loading"><span class="spinner"></span>Reading saved records</div></div>`;$('#close-detail').onclick=()=>d.close();if(gameId)$('#share-detail').onclick=()=>shareGame(gameId);if(!d.open)d.showModal();icons();return ++modalToken;}
async function shareGame(id){const url=`${location.origin}${location.pathname}#games/game/${encodeURIComponent(id)}`;try{if(navigator.share)await navigator.share({title:'Courtside matchup',url});else{await navigator.clipboard.writeText(url);toast('Matchup link copied.');}}catch(e){if(e.name!=='AbortError')toast(url);}}
async function openGame(id){
  const token=showDialog('Matchup details',id);
  try{
    const current=state.data.games.find(x=>x.id===id),g=await api(`game?id=${encodeURIComponent(id)}&bookmaker=${encodeURIComponent(state.book)}`),elo=await api(`elo?teams=${encodeURIComponent([g.away,g.home].join(','))}`);if(token!==modalToken||!$('#detail').open)return;
    const modelId=state.data.model.model_id,forecasts=g.forecasts.filter(f=>f.model_id===modelId),latest=forecasts[0],q=g.quotes[0],e=g.explanation;
    $('.dialog-head h2').textContent=`${teamName(g.away)} at ${teamName(g.home)}`;
    $('.dialog-body').innerHTML=`<div class="matchup matchup-hero"><div>${logo(g.away)}<span class="team-code">${esc(g.away)}</span>${teamStanding(g.away)}</div><div class="versus">AT</div><div>${logo(g.home)}<span class="team-code">${esc(g.home)}</span>${teamStanding(g.home)}</div></div>${standingsContext()}<div class="modal-probability"><div class="probability-labels"><strong>${pct(latest?1-latest.probability:null)} ${esc(g.away)}</strong><span class="muted">${esc(stamp(g.schedules[0]?.tipoff))}</span><strong>${pct(latest?.probability)} ${esc(g.home)}</strong></div><div class="probability-bar"><span style="width:${latest?(1-latest.probability)*100:50}%"></span></div></div>`+
      (current?notice(`${current.signal.label}: ${current.signal.reason}`,current.signal.status==='pending'):'')+
      `<div class="section-heading"><h2>Moneyline snapshot</h2><small>${esc(state.book)}</small></div>${defs([['Away / home American',`${signed(q?.away_american)} / ${signed(q?.home_american)}`],['Away / home decimal',`${num(q?.away_decimal,2)} / ${num(q?.home_decimal,2)}`],['Home market probability (no vig)',q?.home_decimal?pct((1/q.home_decimal)/(1/q.home_decimal+1/q.away_decimal)):'--'],['Source updated',stamp(q?.updated)],['Received',stamp(q?.received)],['Official decision',g.decisions.length?`${g.decisions.length} saved policy decision(s)`:'Not recorded']])}`+
      `<div class="section-heading"><h2>Readiness</h2></div>`+(current?defs([['Status',current.eligibility.status.replaceAll('_',' ')],['First observed eligible',stamp(current.eligibility.first_eligible_at)],['Home latest incorporated',current.eligibility.latest_incorporated[g.home]?.game_date],['Away latest incorporated',current.eligibility.latest_incorporated[g.away]?.game_date],['Home blockers',current.eligibility.blockers.filter(b=>b.team===g.home).map(b=>`${b.game_id} (${stamp(b.tipoff)})`).join(', ')||'None'],['Away blockers',current.eligibility.blockers.filter(b=>b.team===g.away).map(b=>`${b.game_id} (${stamp(b.tipoff)})`).join(', ')||'None']]):notice('Historical record; current eligibility is not evaluated.'))+
      `<div class="section-heading"><h2>Team Elo comparison</h2><div class="segmented range-switch">${[['1','This Season'],['2','2 Seasons'],['3','3 Seasons']].map(([k,v])=>`<button data-modal-elo-range="${k}" class="${k==='1'?'active':''}">${v}</button>`).join('')}</div></div><div class="chart-container"><canvas id="matchup-elo-chart" role="img" aria-label="${esc(g.away)} and ${esc(g.home)} Elo history"></canvas></div><div id="matchup-elo-legend"></div>`+
      `<div class="section-heading"><h2>What moved this forecast</h2><small>Home-win log-odds</small></div>`+(e.available?featureBars(e.features,'contribution')+notice(`Intercept ${signed(e.intercept,3)} plus all displayed contributions reconstructs ${pct(e.probability)} home-win probability. Contributions are associations, not causal effects.`):notice(e.reason))+
      `<div class="section-heading"><h2>Forecast & market history</h2><small>Current model only</small></div>`+(forecasts.length?`<div class="chart-container"><canvas id="game-chart" role="img" aria-label="Saved home win probability and market probability over time"></canvas></div><div class="legend"><span><span class="dot"></span>Model</span><span><span class="dot green"></span>Market (no vig)</span></div>`:notice('No snapshots for the configured model.'))+
      `<div class="section-heading"><h2>All forecast versions</h2><button class="icon-button" id="export-game" title="Export forecast snapshots" aria-label="Export forecast snapshots">${icon('download')}</button></div><div class="table-wrap scroll-table"><table><thead><tr><th>ISSUED</th><th>MODEL</th><th>HOME WIN %</th><th>ISSUED UTC</th></tr></thead><tbody>${g.forecasts.map(f=>`<tr><td class="nowrap">${esc(stamp(f.issued))}</td><td class="mono">${esc(f.model_id.slice(0,12))}</td><td>${pct(f.probability)}</td><td class="mono nowrap">${esc(f.issued)}</td></tr>`).join('')}</tbody></table></div>`+
      `<div class="section-heading"><h2>Odds snapshots</h2></div><div class="table-wrap scroll-table"><table><thead><tr><th>RECEIVED</th><th>AWAY AMERICAN</th><th>HOME AMERICAN</th><th>AWAY DECIMAL</th><th>HOME DECIMAL</th><th>SOURCE UPDATED</th><th>RECEIVED UTC</th></tr></thead><tbody>${g.quotes.map(q=>`<tr><td class="nowrap">${esc(stamp(q.received))}</td><td>${signed(q.away_american)}</td><td>${signed(q.home_american)}</td><td>${num(q.away_decimal,2)}</td><td>${num(q.home_decimal,2)}</td><td class="nowrap">${esc(stamp(q.updated))}</td><td class="mono nowrap">${esc(q.received)}</td></tr>`).join('')}</tbody></table></div>`+
      (g.decisions.length?`<div class="section-heading"><h2>Official decisions</h2></div><div class="table-wrap"><table><thead><tr><th>CUTOFF</th><th>POLICY</th><th>VALUE SELECTION</th><th>REASON</th></tr></thead><tbody>${g.decisions.map(d=>`<tr><td>${esc(stamp(d.cutoff))}</td><td class="mono">${esc(d.policy_id.slice(0,10))}</td><td>${esc(d.payload.bets?.model_value?.selection||'Skipped')}</td><td>${esc(d.payload.reason||d.payload.bets?.model_value?.reason||'--')}</td></tr>`).join('')}</tbody></table></div>`:'');
    $('#export-game').onclick=()=>downloadCSV(g.forecasts.map(f=>({id:f.id,model_id:f.model_id,probability:f.probability,issued:f.issued,received:f.received})),`${id}-forecasts.csv`);
    icons();bindFeatureHelp($('.dialog-body'));drawEloComparison(elo,'1','matchup-elo-chart','matchup-elo-legend');$$('[data-modal-elo-range]').forEach(b=>b.onclick=()=>{$$('[data-modal-elo-range]').forEach(x=>x.classList.toggle('active',x===b));drawEloComparison(elo,b.dataset.modalEloRange,'matchup-elo-chart','matchup-elo-legend');});if(forecasts.length)chart('game-chart',[{color:'#2268bd',values:forecasts.slice().reverse().map(f=>({x:+new Date(f.issued),y:f.probability}))},{color:'#27825e',values:g.quotes.filter(q=>q.home_decimal&&q.away_decimal).reverse().map(q=>({x:+new Date(q.received),y:(1/q.home_decimal)/(1/q.home_decimal+1/q.away_decimal)}))}],{probability:true});
  }catch(e){if(token===modalToken){$('.dialog-body').innerHTML=empty('Unable to open matchup',e.message);icons();}}
}
async function openTeam(id){
  const token=showDialog(teamName(id));
  try{const t=await api(`team?id=${encodeURIComponent(id)}`);if(token!==modalToken||!$('#detail').open)return;
    const r=state.data.model.teams.find(x=>x.team===id);
    $('.dialog-body').innerHTML=`<div class="team-cell">${logo(id)}<div><h2>${esc(teamName(id))}</h2><p class="subtitle">Production Elo / ${dateOnly(r.last_game)}</p>${teamStanding(id)}</div></div>${standingsContext()}<div class="stats-strip">${stat('Elo rank',r.rank,'Of 30 teams')}${stat('Elo',num(r.elo,1),'Saved postgame rating')}${stat('Last 5 change',signed(r.change,1),'Elo points')}${stat('Last 10',`${r.wins}-${r.losses}`,'Wins / losses')}</div><div class="section-heading"><h2>Elo history</h2><div class="segmented range-switch">${[['1','This Season'],['2','2 Seasons'],['3','3 Seasons']].map(([k,v])=>`<button data-team-elo-range="${k}" class="${k==='1'?'active':''}">${v}</button>`).join('')}</div></div><div class="chart-container"><canvas id="elo-chart" role="img" aria-label="Production Elo history"></canvas></div><div id="team-elo-legend"></div><div class="section-heading"><h2>Recent incorporated games</h2></div><div class="table-wrap"><table><thead><tr><th>DATE</th><th>MATCHUP</th><th>RESULT</th><th>POINTS</th><th>MARGIN</th></tr></thead><tbody>${t.recent.map(r=>`<tr><td>${esc(dateOnly(String(r.GAME_DATE).slice(0,10)))}</td><td>${esc(r.MATCHUP)}</td><td>${tag(r.WL,r.WL==='W'?'green':'red')}</td><td>${r.PTS}</td><td>${signed(r.PLUS_MINUS)}</td></tr>`).join('')}</tbody></table></div>`;
    const payload={series:[{team:id,points:t.points}]};icons();drawEloComparison(payload,'1','elo-chart','team-elo-legend');$$('[data-team-elo-range]').forEach(b=>b.onclick=()=>{$$('[data-team-elo-range]').forEach(x=>x.classList.toggle('active',x===b));drawEloComparison(payload,b.dataset.teamEloRange,'elo-chart','team-elo-legend');});
  }catch(e){if(token===modalToken){$('.dialog-body').innerHTML=empty('Unable to load team history',e.message);icons();}}
}
function chart(id,series,options={}){
  const canvas=document.getElementById(id);if(!canvas)return;
  if(canvas._chartCleanup)canvas._chartCleanup();
  let hits=[];
  const draw=()=>{const width=canvas.parentElement.clientWidth,height=canvas.parentElement.clientHeight,dpr=window.devicePixelRatio||1;canvas.width=width*dpr;canvas.height=height*dpr;const ctx=canvas.getContext('2d');ctx.scale(dpr,dpr);ctx.clearRect(0,0,width,height);const points=series.flatMap(s=>s.values).filter(p=>Number.isFinite(p.x)&&Number.isFinite(p.y));if(!points.length)return;
    let minX=Math.min(...points.map(p=>p.x)),maxX=Math.max(...points.map(p=>p.x)),minY=options.probability?0:Math.min(...points.map(p=>p.y)),maxY=options.probability?1:Math.max(...points.map(p=>p.y));if(minX===maxX){minX-=3600000;maxX+=3600000;}if(!options.probability){const pad=Math.max((maxY-minY)*.12,1);minY-=pad;maxY+=pad;}const left=options.money?62:46,right=16,top=15,bottom=32;const x=v=>left+(v-minX)/(maxX-minX)*(width-left-right),y=v=>height-bottom-(v-minY)/(maxY-minY)*(height-top-bottom);ctx.font='10px Segoe UI';ctx.lineWidth=1;
    const styles=getComputedStyle(document.documentElement),grid=styles.getPropertyValue('--line').trim()||'#e5e9ee',labels=styles.getPropertyValue('--muted').trim()||'#798594';
    for(let i=0;i<5;i++){let v=minY+(maxY-minY)*i/4;ctx.strokeStyle=grid;ctx.beginPath();ctx.moveTo(left,y(v));ctx.lineTo(width-right,y(v));ctx.stroke();ctx.fillStyle=labels;ctx.textAlign='right';ctx.fillText(options.probability?pct(v,0):options.money?'$'+num(v):num(v),left-8,y(v)+3);}
    ctx.textAlign='left';ctx.fillText(stamp(minX,{hour:undefined,minute:undefined}),left,height-7);ctx.textAlign='right';ctx.fillText(stamp(maxX,{hour:undefined,minute:undefined}),width-right,height-7);
    hits=[];for(const s of series){ctx.strokeStyle=s.color;ctx.fillStyle=s.color;ctx.lineWidth=2;ctx.beginPath();s.values.forEach((p,i)=>{const px=x(p.x),py=y(p.y);i?ctx.lineTo(px,py):ctx.moveTo(px,py);if(s.name)hits.push({px,py,x:p.x,y:p.y,name:s.name,color:s.color});});ctx.stroke();if(s.values.length<20)for(const p of s.values){ctx.beginPath();ctx.arc(x(p.x),y(p.y),3,0,Math.PI*2);ctx.fill();}}
  };draw();
  const parent=canvas.parentElement;parent.querySelector('.chart-tooltip')?.remove();const tooltip=document.createElement('div');tooltip.className='chart-tooltip';tooltip.hidden=true;parent.append(tooltip);
  const move=e=>{if(!hits.length)return;const rect=canvas.getBoundingClientRect(),mx=(e.clientX-rect.left)*canvas.clientWidth/rect.width,my=(e.clientY-rect.top)*canvas.clientHeight/rect.height;let best=null,distance=Infinity;for(const hit of hits){const d=Math.hypot(hit.px-mx,hit.py-my);if(d<distance){best=hit;distance=d;}}if(!best){tooltip.hidden=true;return;}tooltip.innerHTML=`<strong><span style="background:${best.color}"></span>${esc(teamName(best.name))}</strong><small>${esc(stamp(best.x,{year:'numeric'}))}</small><b>${options.probability?pct(best.y):options.money?money(best.y):`Elo ${num(best.y,1)}`}</b>`;tooltip.hidden=false;tooltip.style.left=`${mx>canvas.clientWidth-175?mx-165:mx+12}px`;tooltip.style.top=`${Math.max(4,my-58)}px`;};
  const leave=()=>tooltip.hidden=true;canvas.addEventListener('pointermove',move);canvas.addEventListener('pointerleave',leave);const observer=new ResizeObserver(()=>{if(!canvas.isConnected)observer.disconnect();else draw();});observer.observe(parent);canvas._chartCleanup=()=>{observer.disconnect();canvas.removeEventListener('pointermove',move);canvas.removeEventListener('pointerleave',leave);tooltip.remove();};
}
function downloadCSV(rows,name){
  if(!rows.length){toast('No records to export yet.');return;}
  const keys=Object.keys(rows[0]).filter(k=>typeof rows[0][k]!=='object'||rows[0][k]===null);
  const cell=v=>{let s=String(v??'');if(/^[=+@\-]/.test(s)&&typeof v!=='number')s="'"+s;return '"'+s.replaceAll('"','""')+'"';};
  const csv=[keys.map(cell).join(','),...rows.map(r=>keys.map(k=>cell(r[k])).join(','))].join('\r\n');const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
$('#refresh').onclick=refresh;
$('#theme-toggle').onclick=()=>{state.theme=state.theme==='dark'?'light':'dark';localStorage.setItem('nba.theme.v2',state.theme);applyTheme();render();};
$('#timezone').value=state.zone;
$('#timezone').onchange=e=>{state.zone=e.target.value;localStorage.setItem('nba.zone',state.zone);render();};
$('#detail').addEventListener('click',e=>{if(e.target===$('#detail')){const r=e.target.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.target.close();}});
$('#detail').addEventListener('close',()=>{modalToken++;if(readRoute().gameId)history.replaceState(null,'','#games');});
function updateNetwork(){const node=$('#network-status');node.textContent=navigator.onLine?'Online':'Offline / saved snapshot';node.classList.toggle('offline',!navigator.onLine);}
window.addEventListener('online',updateNetwork);window.addEventListener('offline',updateNetwork);
window.addEventListener('hashchange',async()=>{const route=readRoute();state.view=route.view;await render();if(route.gameId)await openGame(route.gameId);else if($('#detail').open)$('#detail').close();});
state.view=readRoute().view;applyTheme();updateNetwork();refresh();
if(window.COURTSIDE_STATIC&&'serviceWorker'in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('/service-worker.js').catch(()=>{}));
