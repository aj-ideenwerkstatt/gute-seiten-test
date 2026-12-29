'use strict';
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const str=s=>typeof s==='string'?s:'';
const normal=s=>str(s).toLocaleLowerCase('de-DE').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ß/g,'ss').trim();
const safeUrl=url=>{try{const u=new URL(url);return u.protocol==='https:'||u.protocol==='http:'?u.href:''}catch{return ''}};
const validDay=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'));
const dayLabel=d=>validDay(d)?new Intl.DateTimeFormat('de-DE',{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'UTC'}).format(new Date(d+'T00:00:00Z')):'';
const berlinDay=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const labels={gemeinde:'Gemeinde und Umgebung',bundesland:'Bundesland',deutschland:'Deutschland',europa:'Europa',welt:'Welt'};
const regionKey={'Gemeinde':'gemeinde','Bundesland':'bundesland','Deutschland':'deutschland','Europa':'europa','Welt':'welt'};
const levels=Object.keys(labels);
const groups={'Miteinander':['Menschen und Gesellschaft','Ehrenamt und soziales Engagement','Frieden und Verständigung'],'Natur und Umwelt':['Umwelt und Natur','Tierschutz'],'Wissen':['Wissenschaft und Forschung','Medizin und Gesundheit','Bildung und Kultur'],'Fortschritt':['Wirtschaft und Innovation','Wissenschaft und Forschung','Medizin und Gesundheit'],'Kultur & Sport':['Bildung und Kultur','Kultur und Sport','Sport']};
const snapshot=!!$('snapshot-data');
const settingsKey='gute-seiten-v41-'+(snapshot?'snapshot':'web')+'-settings';
const savedKey='gute-seiten-v41-'+(snapshot?'snapshot':'web')+'-saved';
let memory={}, savedIds=[], all=[], editionDate='', view='daily', currentError='', usingCache=false;
const storageGet=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key)??'null')??fallback}catch{return memory[key]??fallback}};
const storagePut=(key,value)=>{memory[key]=value;try{localStorage.setItem(key,JSON.stringify(value));return true}catch{return false}};
function dateFor(a){return validDay(a.publishedAt)?a.publishedAt:validDay(a.checkedAt)?a.checkedAt:''}
function eventPeriod(a){let x=a.eventPeriod;if(typeof x==='string')return x;if(x&&typeof x==='object'){return [dayLabel(x.from),dayLabel(x.to)].filter(Boolean).join(' – ')}return ''}
function issueText(a){return validDay(a.publishedAt)?'Veröffentlicht bei GUTE SEITEN: '+dayLabel(a.publishedAt):'Testausgabe / Prüfdatum: '+(dayLabel(a.checkedAt)||'unbekannt')}
function metadata(a){let event=dayLabel(a.eventDate)||eventPeriod(a);return '<div class="articlemeta">'+esc(a.location)+'<br>'+esc(issueText(a))+'</div>'}
function details(a){let src=(Array.isArray(a.sources)?a.sources:[]).filter(s=>safeUrl(s.url));let e=dayLabel(a.eventDate),p=eventPeriod(a);return '<details class="details"><summary>Artikel &amp; Quellen'+(src.length?' ('+src.length+')':'')+'</summary><p class="storybody">'+esc(a.body)+'</p><div class="detailmeta">'+[e?'Ereignis: '+e:null,p?'Zeitraum: '+p:null,dayLabel(a.sourcePublished)?'Quellenmeldung: '+dayLabel(a.sourcePublished):null,dayLabel(a.checkedAt)?'Geprüft durch Redaktion: '+dayLabel(a.checkedAt):null,a.revision?'Version: '+a.revision:null].filter(Boolean).map(esc).join('<br>')+'</div><strong class="statusline">Originalquellen</strong>'+(src.length?'<ul class="sources">'+src.map(s=>'<li><a href="'+esc(safeUrl(s.url))+'" target="_blank" rel="noopener noreferrer">'+esc(s.name||s.url)+'</a>'+(s.type?' <span class="source-note">· '+esc(s.type)+'</span>':'')+'</li>').join('')+'</ul>':'<p class="statusline">Keine gültigen Quellenlinks vorhanden.</p>')+'</details>'}
function isSaved(a){return savedIds.includes(a.id)}
function button(a){let yes=isSaved(a);return '<button class="heart '+(yes?'saved':'')+'" data-save="'+esc(a.id)+'" aria-pressed="'+yes+'" aria-label="'+(yes?'Aus Merkliste entfernen':'Nachricht merken')+'">'+(yes?'♥ Gemerkt':'♡ Merken')+'</button>'}
function story(a,daily=false){let scope=labels[a.scope];return '<article class="'+(daily?'spot':'card')+'" data-article="'+esc(a.id)+'"><div class="scope" style="font-size:12px;color:#237b55;font-weight:800">'+esc(scope)+'</div><span class="pill">'+esc(a.category)+'</span><h3>'+esc(a.title)+'</h3><p class="summary">'+esc(a.summary)+'</p>'+metadata(a)+details(a)+'<div class="meta">'+button(a)+'</div></article>'}
function stateMatches(a,selected){if(!selected)return true;
  if(normal(a.location).includes(normal(selected)))return true;
  // Geographic fact for explicitly Hessian regional/local editorial entries in this pilot,
  // including locations whose name does not repeat the state (Marburg, Rodgau, etc.).
  return selected==='Hessen'&&(a.scope==='gemeinde'||a.scope==='bundesland')&&/(seligenstadt|froschhausen|klein-welzheim|offenbach|hanau|rodgau|gelnhausen|mittelhessen|marburg|darmstadt|friedberg|wetterau|vogelsberg|hessen)/i.test(a.location);
}
function cityMatches(a,city){if(!city)return true;let q=normal(city);if(q==='seligenstadt')return /seligenstadt|froschhausen|klein-welzheim/.test(normal(a.location));return normal(a.location).includes(q)}
function topicMatches(a,t){if(t==='all')return true;if(t.startsWith('cat:'))return a.category===t.slice(4);return (groups[t]||[]).includes(a.category)}
function localDateFilter(a,days){if(days==='all')return true;const d=dateFor(a);if(!d)return false;const ref=snapshot?editionDate:berlinDay();if(!validDay(ref))return false;const diff=(Date.parse(ref+'T00:00:00Z')-Date.parse(d+'T00:00:00Z'))/86400000;return diff>=0&&diff<Number(days)}
function smallRank(a){return a.category==='Ehrenamt und soziales Engagement'?2:a.scope==='gemeinde'?1:0}
function filtered(scope='all'){let st=$('region').value,city=$('city').value.trim(),topic=$('topic').value,days=$('days').value;
 let list=all.filter(a=>(scope==='all'||scope===a.scope)&&topicMatches(a,topic)&&localDateFilter(a,days)&&((a.scope==='gemeinde')?stateMatches(a,st)&&cityMatches(a,city):(a.scope==='bundesland')?stateMatches(a,st):true));
 return list.sort((a,b)=>($('small').checked?smallRank(b)-smallRank(a):0)||dateFor(b).localeCompare(dateFor(a))||a.order-b.order);
}
function persistSettings(){storagePut(settingsKey,{region:$('region').value,city:$('city').value,topic:$('topic').value,days:$('days').value,small:$('small').checked,scope:$('scope').value});highlightQuick()}
function highlightQuick(){document.querySelectorAll('[data-place]').forEach(b=>b.classList.toggle('selected',b.dataset.state===$('region').value&&b.dataset.place===$('city').value.trim()))}
function clearFilters(){ $('region').value='';$('city').value='';$('topic').value='all';$('days').value='all';$('small').checked=false;$('scope').value='all';persistSettings()}
function render(){
  document.querySelectorAll('[role=tab]').forEach(b=>{let active=b.id==='tab-'+view;b.classList.toggle('active',active);b.setAttribute('aria-selected',String(active));});
  ['daily','cards','favorites'].forEach(id=>$(id).classList.toggle('hidden',id!==({daily:'daily',all:'cards',favs:'favorites'}[view])));
  $('allfilters').classList.toggle('hidden',view!=='all');
  $('savedcount').textContent=savedIds.filter(id=>all.some(a=>a.id===id)).length;
  $('sectionlabel').textContent=({daily:'Dein Lichtblick',all:'Nachrichtenarchiv',favs:'Deine Auswahl'}[view]);
  $('heading').textContent=({daily:'Fünf gute Aussichten',all:'Alle guten Nachrichten',favs:'Deine gemerkten Nachrichten'}[view]);
  let active=({daily:'daily',all:'cards',favs:'favorites'}[view]);
  if(currentError){$(active).innerHTML='<div class="empty allwide" role="alert">'+esc(currentError)+'</div>';$('info').textContent='Abruf nicht möglich';$('count').textContent='';return}
  let period=$('days').value==='all'?'Gesamtes Archiv':'Letzte '+$('days').value+' Tage';
  let reference=snapshot?' · Stand '+dayLabel(editionDate):'';
  if(view==='daily'){let count=0;let list=levels.map(l=>{let a=filtered(l)[0];if(a){count++;return story(a,true)}return '<article class="spot"><div class="scope">'+esc(labels[l])+'</div><p class="statusline">Für diese Auswahl liegt keine passende Meldung im Archiv vor.</p></article>'});$('daily').innerHTML=list.join('');$('info').textContent='Bis zu eine Meldung je geografischer Ebene · '+period+reference;$('count').textContent=count+' von 5 Ebenen'}
  else if(view==='all'){let list=filtered($('scope').value);$('cards').innerHTML=list.length?list.map(a=>story(a)).join(''):'<div class="empty allwide">Keine passende Meldung im Archiv. Ändere die Filter oder wähle das gesamte Archiv.</div>';$('info').textContent=period+reference+($('small').checked?' · Kleine Meldungen bevorzugt':' · Neueste zuerst');$('count').textContent=list.length+' von '+all.length+' Meldungen'}
  else{let list=savedIds.map(id=>all.find(a=>a.id===id)).filter(Boolean);$('favorites').innerHTML=list.length?list.map(a=>story(a)).join(''):'<div class="favempty allwide">Hier ist noch nichts gespeichert. Mit ♡ kannst du interessante Meldungen sammeln – nur in diesem Browser.</div>';$('info').textContent='Deine Merkliste ist unabhängig von den Filtern.';$('count').textContent=list.length+' gespeichert'}
}
function switchView(next){view=next;render()}
function readData(data){if(!data||!Array.isArray(data.articles)||!validDay(data.editionDate)||data.schemaVersion!==1)throw Error('Das Format des Nachrichtenarchivs wird nicht unterstützt.');
 const ids=new Set();all=data.articles.map((a,i)=>{if(!a||!str(a.id)||ids.has(a.id)||!regionKey[a.region]||!str(a.title)||!Array.isArray(a.sources))throw Error('Das Archiv enthält einen ungültigen oder doppelten Eintrag.');ids.add(a.id);return {...a,scope:regionKey[a.region],order:i}});
 editionDate=data.editionDate; $('edition').textContent='Redaktionsstand '+dayLabel(editionDate)+' · '+all.length+' Meldungen';currentError='';render();
}
async function loadData(){try{$('load').disabled=true;$('info').textContent='Nachrichten werden geladen …';let data;if(snapshot){data=JSON.parse($('snapshot-data').textContent)}else{let r=await fetch('../data/news.json',{cache:'no-store'});if(!r.ok)throw Error('HTTP '+r.status);data=await r.json()}readData(data);if(!snapshot && !navigator.onLine)$('warning').textContent='Offline: Es wird das zuletzt gespeicherte Archiv angezeigt.'}catch(e){currentError='Das Nachrichtenarchiv konnte nicht geladen werden. '+(snapshot?'Die Vorschau ist möglicherweise beschädigt.':'Bitte lade die Seite erneut oder prüfe data/news.json.');render()}finally{$('load').disabled=false}}
function init(){
  let settings=storageGet(settingsKey,{});if(!settings||typeof settings!=='object')settings={};
  $('region').value=typeof settings.region==='string'?settings.region:'Hessen';if($('region').selectedIndex<0)$('region').value='Hessen';
  $('city').value=typeof settings.city==='string'?settings.city:'Seligenstadt';
  $('topic').value=typeof settings.topic==='string'?settings.topic:'all';if($('topic').selectedIndex<0)$('topic').value='all';
  $('days').value=typeof settings.days==='string'?settings.days:'30';if($('days').selectedIndex<0)$('days').value='30';
  $('scope').value=typeof settings.scope==='string'?settings.scope:'all';if($('scope').selectedIndex<0)$('scope').value='all';
  $('small').checked=!!settings.small;
  let stored=storageGet(savedKey,[]);savedIds=Array.isArray(stored)?[...new Set(stored.filter(x=>typeof x==='string'))].slice(0,150):[];
  highlightQuick();
  for(let t of ['daily','all','favs'])$('tab-'+t).addEventListener('click',()=>switchView(t));
  $('load').addEventListener('click',()=>{persistSettings();if(view==='favs')view='daily';if(currentError)loadData();else render()});
  $('city').addEventListener('keydown',e=>{if(e.key==='Enter')$('load').click()});
  document.querySelectorAll('[data-place]').forEach(b=>b.addEventListener('click',()=>{$('region').value=b.dataset.state;$('city').value=b.dataset.place;persistSettings();if(view==='favs')view='daily';render()}));
  $('archive').addEventListener('click',()=>{clearFilters();switchView('all')});
  $('resetfilters').addEventListener('click',()=>{clearFilters();render()});
  for(let id of ['region','city','topic','days','small','scope'])$(id).addEventListener('change',()=>{persistSettings();if(view!=='favs')render()});
  document.addEventListener('click',e=>{let b=e.target.closest('[data-save]');if(!b)return;let id=b.dataset.save;let a=all.find(x=>x.id===id);if(!a)return;let was=savedIds.includes(id);savedIds=was?savedIds.filter(x=>x!==id):[id,...savedIds].slice(0,150);if(!storagePut(savedKey,savedIds))$('warning').textContent='Die Merkliste kann in diesem Browser nicht dauerhaft gespeichert werden.';if(view==='favs'){render()}else{document.querySelectorAll('[data-save]').forEach(btn=>{if(btn.dataset.save===id){btn.classList.toggle('saved',!was);btn.setAttribute('aria-pressed',String(!was));btn.setAttribute('aria-label',was?'Nachricht merken':'Aus Merkliste entfernen');btn.textContent=was?'♡ Merken':'♥ Gemerkt'}});$('savedcount').textContent=savedIds.filter(x=>all.some(n=>n.id===x)).length}});
  loadData();
  if(!snapshot&&'serviceWorker' in navigator&&(['https:','http:'].includes(location.protocol)))navigator.serviceWorker.register('./sw.js').catch(()=>{});
}
init();
