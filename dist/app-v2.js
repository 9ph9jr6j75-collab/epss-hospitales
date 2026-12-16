'use strict';
const ICONS={book:'<path d="M12 6C9 4 5 4 3 5v15c3-1 6-1 9 1m0-15c3-2 7-2 9-1v15c-3-1-6-1-9 1V6Z"/>',grid:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',star:'<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z"/>',search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',refresh:'<path d="M20 7v5h-5M4 17v-5h5M6 6a8 8 0 0 1 13 3M5 15a8 8 0 0 0 13 3"/>',file:'<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6Zm0 0v6h6M8 13h8m-8 4h6"/>',shield:'<path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3Z"/><path d="m8 12 3 3 5-6"/>',calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 11h18m-13 4h3m2 0h3"/>',phone:'<rect x="6" y="2" width="12" height="20" rx="2"/><path d="M10 18h4m-2-12v7m-3-3 3 3 3-3"/>',info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v1"/>',check:'<path d="m5 12 4 4L20 5"/>',close:'<path d="m6 6 12 12M6 18 18 6"/>',download:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',arrow:'<path d="M5 12h14m-5-5 5 5-5 5"/>',copy:'<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V3H3v13h5"/>',codes:'<path d="m8 7-5 5 5 5m8-10 5 5-5 5M14 4l-4 16"/>',print:'<path d="M7 8V3h10v5M7 16H4V8h16v8h-3M7 13h10v8H7z"/>'};
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const svg=n=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n]||ICONS.file}</svg>`;
const norm=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase(),compact=v=>norm(v).replace(/[^a-z0-9]/g,'');
const asText=v=>Array.isArray(v)?v.map(asText).join(' · '):v&&typeof v==='object'?Object.values(v).map(asText).join(' · '):String(v??'');
const short=(v,n=170)=>{const s=asText(v).replace(/\s+/g,' ').trim();return s.length>n?s.slice(0,n).replace(/\s\S*$/,'')+'…':s;};

const COLOR={'01':'#7B5C70','02':'#3E7068','03':'#486B88','04':'#7B6845','05':'#7C634F','06':'#3E6780','07':'#655A80','08':'#4D6E5C','09':'#805B69','10':'#76624B','11':'#536875','12':'#476D79','13':'#6C607D','15':'#557762'};
const TINT={'01':'#EFDFE8','02':'#DDEDE5','03':'#DDEAF4','04':'#EEE6D5','05':'#EFE0D2','06':'#D7E8F0','07':'#E5DDF1','08':'#DFE9D8','09':'#F0DDE2','10':'#EEE3D2','11':'#DFE6EB','12':'#DCEAF0','13':'#E8DFF0','15':'#E0EBDD'};
const FAMILY_ORDER=['10','12','15','11','13','03','09'];
const familyRank=id=>FAMILY_ORDER.includes(id)?FAMILY_ORDER.indexOf(id):FAMILY_ORDER.length;
const familySort=(a,b)=>familyRank(a)-familyRank(b)||a.localeCompare(b,'es');
const STORE='epss-hospitales-dripssha-consulta-v1';let stored={};try{stored=JSON.parse(localStorage.getItem(STORE)||'{}');}catch{}
let favorites=new Set(Array.isArray(stored?.favorites)?stored.favorites:[]),recent=Array.isArray(stored?.recent)?stored.recent:[],all=[],archived=[],categories={},documents=[],docById=new Map(),activeView='evaluacion',activeTopic='all',activeHospital='all',activeId=null,lastFocus=null,detailMode='resumen',installPrompt=null,installInProgress=false,installLastFocus=null,toastTimer,codeEntries=[],codeTopic=null,analyticsReady=false,analyticsMeasurementId=null,analyticsLastPage='';
const fillIcons=(root=document)=>root.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=svg(el.dataset.icon));
const toast=s=>{$('#toast').textContent=s;$('#toast').classList.remove('hidden');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.add('hidden'),3200);};
const persist=()=>{try{localStorage.setItem(STORE,JSON.stringify({favorites:[...favorites],recent}));return true;}catch{toast('Los cambios en favoritas y recientes solo se conservan en esta sesión.');return false;}};
const sourceUrl=item=>`${item.sourceFile}#page=${item.sourcePage||1}`;
const HOSPITAL_APP=true;
// El código consultado puede identificar una ficha, un apartado de un PDF o una
// versión anterior. Nunca se infiere una versión por los primeros dígitos.
const cleanCode = text => String(text || '').trim().toUpperCase().replace(/[‐‑‒–—−_]/g,'-').replace(/\s*([.\-])\s*/g,'$1');
const officialCodes = item => [...new Set([item.code,...(item.officialCodes || [])].filter(Boolean).map(cleanCode))];
const asIndicator = text => /^\d{2}-\d{2}(?:-\d+)*(?:\.\d+|[A-Z])?$/.test(cleanCode(text));
const indicatorKey = text => cleanCode(text).replace(/[-.]/g,'');
const sameIndicator = (a,b) => {
  const query=cleanCode(b);
  return cleanCode(a)===query || (/^\d{5,}[A-Z]?$/.test(query) && indicatorKey(a)===query);
};
function codeRank(item, query) {
  if (item.code && sameIndicator(item.code,query)) return 0;
  const codes=officialCodes(item);
  if(codes.some(c=>sameIndicator(c,query)))return codes.length>1?2:1;
  return (item.previousCodes||[]).some(c=>sameIndicator(c,query))?3:Infinity;
}
function resolveItem(id) {
  if(!id)return null;
  const exact=all.find(x=>x.id===id)||archived.find(x=>x.id===id);
  if(exact)return exact;
  if(!asIndicator(id)&&!/^\d{5,}[A-Z]?$/i.test(id))return null;
  const candidates=[...all,...archived].map(item=>({item,rank:codeRank(item,id)})).filter(x=>isFinite(x.rank)).sort((a,b)=>a.rank-b.rank);
  // Un enlace ambiguo debe abrir opciones de búsqueda, nunca la primera ficha al azar.
  return candidates.length && candidates[0].rank!==candidates[1]?.rank?candidates[0].item:null;
}
function codesLabel(item,query='',brief=false) {
  const codes=officialCodes(item);
  if(!codes.length)return 'Complementario';
  if(brief && codes.length>1){
    const matched=codes.find(c=>sameIndicator(c,query));
    return matched?matched+' · +'+(codes.length-1):codes.length+' apartados';
  }
  return codes.join(' · ');
}
function publicationDate(item) {
  const date=docById.get(item.sourceId)?.downloadedOn;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date||''))return '';
  const human=new Date(date+'T12:00:00Z').toLocaleDateString('es-CR',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
  return 'Descarga del documento el '+esc(human)+'. ';
}
function requestedVersion(item,query) {
  const previous=item.previousCodes?.find(code=>sameIndicator(code,query));
  if(previous)return 'El código solicitado, '+previous+', corresponde a una versión anterior. Se muestra '+codesLabel(item)+'.';
  const found=matchedSection(item,query);
  if(!found)return '';
  // Nunca asignar un grupo por el orden en que se enumeran los códigos.
  const label=item.officialCodeLabels?.[found];
  return found+' · '+(label||'Verifique el apartado en la ficha original antes de usar el denominador.');
}
function matchedSection(item,query){
  if(!query||item.officialCodes?.length<2||!item.officialCodes)return '';
  return officialCodes(item).find(code=>sameIndicator(code,query))||'';
}

// Las familias CIE-10 y sus intervalos se leen solo del campo de códigos.
// Un término de consulta nunca se forma pegando letras y números de otros campos.
const cieToken = value => {
  const m=String(value||'').toUpperCase().trim().match(/^([A-Z])(\d{2})(?:\.?(\d{1,2}|X))?$/);
  if(!m)return null;
  return {id:m[1]+m[2]+(m[3]||''),family:m[1]+m[2],suffix:m[3]||'',letter:m[1],n:Number(m[2])*100+Number((m[3]==='X'?'':m[3]||'').padEnd(2,'0'))};
};
const cieParts = code => cleanCode(code).split(/\s*(?:;|,|\/|\bY\b)\s*/).map(p=>p.split(/-|\s+A\s+/).map(cieToken));
function cieRank(code,query) {
  if(cleanCode(code)===cleanCode(query))return 0;
  const q=cieToken(query);
  if(!q){
    // Un intervalo solicitado puede cortar otro intervalo o incluir un código individual.
    // Solo se comparan las referencias explícitas de la misma letra del catálogo.
    const parts=cieParts(query);
    if(parts.length!==1||parts[0].length!==2)return Infinity;
    const [from,to]=parts[0];
    if(!from||!to||from.letter!==to.letter||from.suffix==='X'||to.suffix==='X')return Infinity;
    const limit=to.n+(to.suffix?0:99);
    if(from.n>limit)return Infinity;
    for(const [start,end=start] of cieParts(code)){
      if(!start||!end||from.letter!==start.letter||from.letter!==end.letter)continue;
      const last=end.n+(!end.suffix||end.suffix==='X'?99:0);
      if(start.n<=limit&&last>=from.n)return 3;
    }
    return Infinity;
  }
  let best=Infinity;
  for(const [start,end] of cieParts(code)) {
    if(!start||start.letter!==q.letter)continue;
    if(!end){
      if(q.id===start.id)return 0;
      if(q.family===start.family && (!q.suffix||!start.suffix))best=Math.min(best,2);
      continue;
    }
    if(end.letter!==q.letter)continue;
    const last=end.n+(end.suffix?0:99);
    if(q.suffix==='X'&&q.id!==start.id&&q.id!==end.id)continue;
    if(!q.suffix&&(start.suffix||end.suffix)){
      if(q.n+99>=start.n&&q.n<=last)best=Math.min(best,2);
    }else if(q.n>=start.n&&q.n<=last)best=Math.min(best,1);
  }
  return best;
}
const cieReason = rank => ['Código exacto','Incluido en el rango de la ficha','Misma familia. Revise la subcategoría en la fuente.','La ficha incluye códigos del intervalo consultado. Revise su función.'][rank]||'';
// A igual precisión, distinga los usos que documentan la atención de los de análisis.
function ciePriority(entry,query){
  const role=norm(entry.role);
  const order=role.startsWith('registro')?0:role.startsWith('exclusion')?2:1;
  return cieRank(entry.code,query)*10+order;
}
const wordsOf = text => norm(text).replace(/ⅱ/g,'ii').replace(/ⅰ/g,'i').replace(/[^a-z0-9]+/g,' ').trim();
// Conservar la búsqueda general, pero exigir mención expresa al pedir un tipo.
// No combinar «diabetes» con «tipo» y una cifra de otro apartado de la ficha.
const diabetesTypes = text => text
  .replace(/\bd m(?= ?(?:tipo )?(?:ii?|[12])\b)/g,'dm')
  .replace(/\b(?:diabetes (?:mellitus )?tipo |dm ?(?:tipo )?)(ii|i|2|1)\b/g,
  (_,type) => type==='1'||type==='i'?'dm1':'dm2');
const diabetesTerms=['diabetes','diabetico','diabetica','dm1','dm2'];
const wordAliases=[
  ['hta','hipertension','hipertensiva','hipertensivas','hipertenso','hipertensos'],
  diabetesTerms,['erc','renal','nefropatia'],
  ['dislipidemia','dislipidemias','lipidemias'],['iam','iamcest','infarto'],
  ['emergencias','urgencias','urgencia','emergencia'],['cirugia','quirurgica','quirurgico'],
  ['infeccion','infecciones'],['reingreso','reingresos'],['posparto','postparto'],
  ['embarazo','embarazada','embarazadas','prenatal','gestante','gestantes'],
  ['glicemia','glucemia','glicemico','glicemica','glucemico','glucemica','glicemicos','glucemicos'],['hemoglobina','hb'],['a1c','hba1c']
];
const synonyms=new Map(wordAliases.flatMap(group=>group.map(word=>[word,group])));
function wordMatch(field,t) {
  if(diabetesTerms.includes(t)){
    field=diabetesTypes(field);
    if(t==='dm1'||t==='dm2')return (' '+field+' ').includes(' '+t+' ');
  }
  if(synonyms.has(t)){
    const padded=' '+field+' ';
    return synonyms.get(t).some(word=>padded.includes(' '+word+' '));
  }
  if(t.length<=3 || /\d/.test(t) || ['iaas','ercnt','edus','siff'].includes(t))return (' '+field+' ').includes(' '+t+' ');
  return field.includes(t);
}
function parseQuery(value) {
  const raw=cleanCode(value);
  if(!/[\p{L}\p{N}]/u.test(raw))return {raw:'',terms:[]};
  let input=raw.replace(/^(?:C[ÓO]DIGO\s+|INDICADOR\s+|CIE[\s-]*10\s*(?::\s*)?|EPSS\s+)+(?=[A-Z]?\d{2})/,'');
  // Reconocer el identificador completo antes de separar las palabras. No unir
  // los números de un intervalo de edades ni interpretar como cifras sueltas una versión.
  // Las cifras compactas sin punto se cotejan con todas las claves oficiales.
  // 090323C representa 09-03-2-3C y no permite deducir dónde va el último guion.
  if(!/^\d{5,}[A-Z]?(?=\s|$)/.test(input)){
    input=input.replace(/^(\d{2})[-\s]*(\d{2})[-\s]*(\d+(?:[-\s]+\d+)*)(\.\d+|[A-Z])(?=\s|$)/,
      (_,a,b,c,d)=>a+'-'+b+'-'+c.replace(/[-\s]+/g,'-')+d);
  }
  if(/^[A-Z]\d\d(?:\.?[\dX]{1,2})?(?:-|\s+A\s+)[A-Z]\d\d(?:\.?[\dX]{1,2})?$/.test(input)){
    return {raw,cie:input,terms:[]};
  }
  const plain=wordsOf(input);
  if(/^(?:\d|tipo ?(?:ii?|[12]))$/.test(plain)){
    return {raw,terms:[],incomplete:true,type2:/^tipo ?(?:ii|2)$/.test(plain)};
  }
  // En una frase sobre una población, «10-19 años» no es la familia de un indicador.
  if(/\b(?:ANOS|AÑOS|EDAD|SALUD ORAL)\b/.test(input))input=input.replace(/(^|\s)(\d{1,2})-(\d{1,2})(?=\s|$)/g,'$1$2 A $3');
  const parts=input.split(/\s+/).filter(Boolean);
  const id=parts.find(t=>asIndicator(t)||/^\d{5,}[A-Z]?$/.test(t));
  const rest=parts.filter(t=>t!==id);
  const cie=rest.find(t=>cieToken(t));
  const text=diabetesTypes(wordsOf(rest.filter(t=>t!==cie).join(' ')))
    .replace(/\bh t a\b/g,'hta')
    .replace(/\bca (?:de )?mama\b/g,'cancer de mama')
    .replace(/\badultos mayores\b/g,'adulto mayor')
    .replace(/\b(?:c|clostridium) difficile\b/g,'clostridioides difficile')
    .replace(/\bstemi\b/g,'iamcest')
    .replace(/\b(?:nino[s]? |nina[s]? |bebe[s]? )?menor(?:es)? de (?:1|un) anos?\b/g,'menores de un ano');
  const age=text.match(/\b\d{1,2} a \d{1,2}\b|\b\d{1,2} anos y mas\b/)?.[0];
  return {raw,id,cie,age,terms:[...new Set(text.split(' ').filter(Boolean))]};
}
function cieMatches(entry,q) {
  if(!q.raw)return true;
  if(cleanCode(entry.code)===q.raw)return true;
  if(q.id){
    const item=resolveItem(entry.itemId);
    if(!item||!isFinite(codeRank(item,q.id)))return false;
  }
  if(q.cie&&!isFinite(cieRank(entry.code,q.cie)))return false;
  if(!q.terms.length)return !!(q.id||q.cie);
  // Una condición mencionada en el criterio puede ser secundaria al diagnóstico.
  // Por ejemplo, que se estudie HTA en personas con DM2 no convierte I10 en diabetes.
  const field=wordsOf([entry.code,entry.label,entry.role].join(' '));
  return q.terms.every(t=>wordMatch(field,t));
}
const indices=new WeakMap();
// Ofrecer una alternativa solo cuando no hay resultados. Nunca rectificar un
// código ni interpretar datos escritos por el usuario como palabras del índice.
function nearWord(a,b) {
  if(Math.abs(a.length-b.length)>1)return false;
  let n=0;
  while(n<a.length&&a[n]===b[n])n++;
  if(a.length!==b.length)return a.slice(n+Number(a.length>b.length))===b.slice(n+Number(b.length>a.length));
  return a.slice(n+1)===b.slice(n+1)||
    (a[n]===b[n+1]&&b[n]===a[n+1]&&a.slice(n+2)===b.slice(n+2));
}
const suggestionWords=new Map();
function suggestion(q,forCodes=false){
  // Orientar sin atribuir al indicador un código que la ficha no documenta.
  const term=wordsOf(q.raw);
  const byTopic=cieToken(q.cie)?.family==='I21'&&!q.id&&q.terms.every(t=>['iam','iamcest','infarto'].includes(t));
  const topic=byTopic?'IAMCEST':term==='clostridium'?'Clostridioides':
    term==='presion alta'?'hipertensión':term==='azucar alta'?'diabetes':'';
  if(topic){
    const action=forCodes?'data-search':'data-suggest';
    const hint=byTopic?'El código no consta en las fichas. Puede consultar el tema sin atribuirle ese código.':'Puede buscar por tema.';
    const termQuery=parseQuery(topic);
    const section=forCodes?'evaluacion':activeView;
    const count=byTopic?all.filter(item=>belongs(item,section)&&(forCodes||fitsFilters(item))&&isFinite(rankItem(item,termQuery))).length:0;
    const caption=count?'Ver '+count+(count===1?' ficha de ':' fichas de ')+topic:topic;
    return '<div class="search-suggestion">'+hint+' <button type="button" class="text-link" '+action+'="'+esc(topic)+'">'+esc(caption)+'</button></div>';
  }
  if(q.id||q.cie||q.terms.length!==1||!/^[a-z]{5,28}$/.test(norm(q.raw)))return '';
  if(!suggestionWords.size){
    // Solo términos del catálogo. Conservamos la búsqueda literal y sugerimos al no hallar resultados.
    for(const text of [...all.flatMap(i=>[i.title,i.category,...(i.serviceTags||[])]),...codeEntries.map(e=>e.label),
      'diabetes hipertensión mamografía nefropatía dislipidemia insuficiencia obesidad neumonía asma infección']){
      for(const term of (text||'').match(/[a-záéíóúüñ]{5,}/gi)||[]){
        suggestionWords.set(norm(term),term.toLowerCase());
      }
    }
  }
  const possible=[];
  for(const [key,word] of suggestionWords){
    if(!nearWord(q.terms[0],key))continue;
    const amended=parseQuery(word);
    const found=forCodes?codeEntries.some(e=>cieMatches(e,amended)):all.some(i=>fitsFilters(i)&&isFinite(rankItem(i,amended)));
    if(found)possible.push(word);
    if(possible.length>1)return '';
  }
  if(!possible.length)return '';
  const label=esc(possible[0]);
  return '<div class="search-suggestion">¿Quiso decir <button type="button" class="text-link" data-suggest="'+label+'">'+label+'</button>?</div>';
}

// Conservar el texto fuente y sus tildes. El marcado nunca contiene HTML
// escrito por el usuario y se omite al imprimir.
function highlightTerms(selector,q) {
  if(!q?.raw||!document.createTreeWalker)return;
  const wanted=new Set(q.terms.filter(t=>t.length>2&&!/^\d+$/.test(t)&&!['con','las','los','por','del','una','para','sin'].includes(t))
    .flatMap(t=>t==='dm1'||t==='dm2'?[t,'diabetes']:synonyms.get(t)||[t]));
  if(!wanted.size)return;
  for(const root of $$(selector)){
    const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
    const nodes=[];
    while(walker.nextNode()){
      const node=walker.currentNode;
      if(!node.parentElement.closest('a,button:not(.card-title-button),mark,pre,.reading-equation,.reading-fraction,[data-reader-label]'))nodes.push(node);
    }
    for(const node of nodes){
      const value=node.nodeValue;
      let cursor=0,parts=[];
      for(const hit of value.matchAll(/[\p{L}\p{M}\d]+/gu)){
        if(!wanted.has(norm(hit[0])))continue;
        const mark=document.createElement('mark');mark.className='search-hit';mark.textContent=hit[0];
        parts.push(value.slice(cursor,hit.index),mark);cursor=hit.index+hit[0].length;
      }
      if(parts.length)node.replaceWith(...parts,value.slice(cursor));
    }
  }
}

function itemIndex(item) {
  if(indices.has(item))return indices.get(item);
  const heading=wordsOf(item.title);
  const fields=wordsOf([heading,item.category,...(item.serviceTags||[]),...Object.values(item.officialCodeLabels||{}),...((item.cie10||[]).map(e=>e.label+' '+e.role))].join(' '));
  const body=wordsOf([fields,item.population,asText(item.requiredActions),asText(item.recording),item.fullText].join(' '));
  const entry={heading,fields,body};indices.set(item,entry);return entry;
}
function rankItem(item,q){
  if(!q.raw||q.raw===cleanCode(item.title))return 0;
  let rank=0;
  if(q.id){
    rank=codeRank(item,q.id);
    if(!isFinite(rank)&&/^\d{2}-\d{2}$/.test(q.id)&&officialCodes(item).some(c=>c.startsWith(q.id+'-')))rank=4;
    if(!isFinite(rank))return Infinity;
  }
  if(q.cie){
    const byCode=Math.min(...(item.cie10||[]).map(e=>ciePriority(e,q.cie)));
    if(!isFinite(byCode))return Infinity;
    rank+=byCode;
  }
  if(!q.terms.length)return q.id||q.cie?rank:Infinity;
  const {heading,fields,body}=itemIndex(item);
  if(q.age){
    const span=heading.match(/\b\d{1,2} a \d{1,2}\b|\b\d{1,2} anos y mas\b/)?.[0];
    if(span&&span!==q.age)return Infinity;
    if(!(' '+body+' ').includes(' '+q.age+' '))return Infinity;
  }
  // En la búsqueda por edad, evitar combinar palabras sueltas de párrafos distintos.
  if(q.terms.join(' ').includes('menores de un ano')&&!/\bmenor(?:es)? de (?:un|1) ano\b/.test(body))return Infinity;
  if(diabetesTypes(heading)===diabetesTypes(wordsOf(q.raw)))return 0;
  if(q.terms.every(t=>wordMatch(heading,t)))return rank+1;
  if(q.terms.every(t=>wordMatch(fields,t)))return rank+2;
  return q.terms.every(t=>wordMatch(body,t))?rank+3:Infinity;
}
function badgeForResult(item,q) {
  const version=q?.id?requestedVersion(item,q.id):'';
  if(version)return '<p class="match-detail">'+esc(version)+'</p>';
  if(!q?.raw)return '';
  if(q.cie){
    const matched=(item.cie10||[]).filter(e=>isFinite(cieRank(e.code,q.cie)));
    const labels=[...new Set(matched.map(e=>e.code+' · '+(e.role||'Según la ficha')))];
    return '<p class="match-detail">'+esc(labels.join(' / '))+'</p>';
  }
  return rankItem(item,q)===3?'<p class="match-detail">Mención en el texto de la ficha</p>':'';
}

const searchSections = HOSPITAL_APP ? [['evaluacion','Evaluación'],['complementarios','Complementarios']] : [['mr','MR'],['evaluacion','Evaluación'],['complementarios','Complementarios']];
const serviceName=tag=>({'Emergencias':'Urgencias y Emergencias','Urgencias/Emergencias':'Urgencias y Emergencias','Atención quirúrgica':'Cirugía y atención quirúrgica','Cirugía':'Cirugía y atención quirúrgica'})[tag]||tag;
function byRole(entries){
  const select=$('#code-role-filter');
  const roles=[...new Set(entries.map(e=>e.role).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'es'));
  const selected=roles.length>1&&roles.includes(select.value)?select.value:'';
  select.parentElement.hidden=roles.length<2;
  select.innerHTML='<option value="">Todas las funciones</option>'+roles.map(role=>'<option>'+esc(role)+'</option>').join('');
  select.value=selected;
  return selected?entries.filter(e=>e.role===selected):entries;
}
function enableSearch(){
  const box=$('#search').closest('.searchbox');
  const links=document.createElement('div');links.id='search-scopes';links.hidden=true;
  links.setAttribute('role','group');links.setAttribute('aria-live','polite');links.setAttribute('aria-label','Coincidencias por sección');
  box.after(links);
  const roles=document.createElement('label');
  roles.className='code-role-filter';roles.hidden=true;
  roles.innerHTML='Función en la ficha<select id="code-role-filter"></select>';
  $('#code-search').closest('.searchbox').after(roles);
  $('#code-role-filter').addEventListener('change',renderCodes);
  if(!HOSPITAL_APP)return;
  const select=document.createElement('select');
  select.id='service-filter';
  const label=document.createElement('label');label.htmlFor=select.id;label.textContent='Servicio o capacidad';
  const tags=[...new Set(all.flatMap(i=>(i.serviceTags||[]).map(serviceName)))].sort((a,b)=>a.localeCompare(b,'es'));
  select.innerHTML='<option value="">Todos los servicios</option>'+tags.map(tag=>'<option>'+esc(tag)+'</option>').join('');
  $('#hospital-filter').after(label,select);
  select.addEventListener('change',renderCatalog);
}
function fitsFilters(item){
  if(activeTopic!=='all'&&activeTopic!==item.categoryId)return false;
  if(!HOSPITAL_APP)return true;
  const service=$('#service-filter')?.value;
  return matchesHospital(item)&&(!service||(item.serviceTags||[]).map(serviceName).includes(service));
}
function belongs(item,section){
  if(section==='mr')return !!mrMembership(item);
  if(item.historical)return false;
  return item.kind===(section==='complementarios'?'complementary':'evaluation');
}
function resetSearch(keepText=false){
  activeTopic='all';
  if(!keepText)$('#search').value='';
  if(HOSPITAL_APP){
    activeHospital='all';$('#hospital-filter').value='all';$('#service-filter').value='';
  }
}
// Avisar si un código con aspecto de versión se buscó como palabras.
// No normalizar posiciones a ciegas ni descartar resultados por texto.
function approximateCodeNotice(q, count){
  if(!q.raw || q.id || q.cie)return '';
  const code=q.raw.replace(/^(?:C[ÓO]DIGO\s+|INDICADOR\s+|EPSS\s+)+/,'');
  if(!/^\d{1,2}[-.]\d{1,2}[-.]\d+(?:[-.]\d+|[A-Z])$/.test(code))return '';
  const detail=count?'Las coincidencias son aproximadas. ':'';
  return '<div class="version-match approximate-code">No hay un código exacto para '+esc(code)+'. '+detail+'Revise los ceros y los separadores del código.</div>';
}

function renderMatches(q){
  const pool=[...all,...archived].map(item=>({item,rank:rankItem(item,q)})).filter(x=>isFinite(x.rank));
  const entries=pool.filter(x=>fitsFilters(x.item));
  const sections=searchSections.map(([view,label])=>({view,label,list:entries.filter(x=>belongs(x.item,view))}));
  const secondary=sections.find(s=>s.view==='complementarios');
  if(secondary.list.some(x=>x.item.supportOnly)){
    secondary.label=secondary.list.every(x=>x.item.supportOnly)?'Apoyo':'Complementarios y apoyo';
  }
  const current=sections.find(s=>s.view===activeView),results=current.list;
  const nav=$('#search-scopes');
  // Un resultado en otra sección también responde a la búsqueda. No duplicar MR.
  const found=new Set(sections.flatMap(s=>s.list.map(x=>x.item.id)));
  if(q.id)for(const x of entries)if(x.item.historical&&codeRank(x.item,q.id)<Infinity)found.add(x.item.id);
  usage.results.search=found.size;
  const cieLink=$('.search-codes-link');
  if(cieLink){
    const count=q.raw?new Set(codeEntries.filter(e=>cieMatches(e,q)).map(e=>e.code)).size:0;
    if(!found.size)usage.results.search=count;
    cieLink.innerHTML=(q.raw?'CIE-10 ('+count+')':'Abrir CIE-10')+' <span aria-hidden="true">↗</span>';
    cieLink.classList.toggle('has-code-hits',!!(q.raw&&count));
    cieLink.setAttribute('aria-label',q.raw?'CIE-10 ('+count+'). Buscar en códigos y familias.':'Abrir CIE-10');
  }
  const filters=activeTopic!=='all'||(HOSPITAL_APP&&(activeHospital!=='all'||$('#service-filter')?.value));
  nav.hidden=!q.raw&&!filters;
  let extra='';
  if(q.id){
    const historic=entries.find(x=>x.item.historical&&codeRank(x.item,q.id)<Infinity)?.item;
    if(historic){
      const current=resolveItem(historic.replacedBy);
      extra='<div class="version-match">Versión histórica. <button data-open="'+esc(historic.id)+'">Ver '+esc(codesLabel(historic))+'</button>'+
        (current?' <button data-open="'+esc(current.id)+'">Ver versión 2027 · '+esc(codesLabel(current))+'</button>':'')+'</div>';
    }else if(!pool.length&&/^\d{2}-\d{2}-/.test(q.id)){
      const family=q.id.slice(0,5);
      if(all.some(item=>officialCodes(item).some(c=>c.startsWith(family+'-')))){
        extra='<div class="version-match">El código solicitado no figura en esta edición. <button data-search="'+esc(family)+'">Consultar la familia '+esc(family)+'</button></div>';
      }
    }
  }
  if(q.raw&&!sections.some(section=>section.list.length)&&!extra)extra+=suggestion(q);
  extra=approximateCodeNotice(q,found.size)+extra;
  if(filters){
    const labels=[activeTopic==='all'?'':categories[activeTopic]||activeTopic,
      activeHospital==='second'?'Segundo nivel':activeHospital==='third'?'Tercer nivel':'',$('#service-filter')?.value].filter(Boolean);
    const available=pool.filter(x=>belongs(x.item,activeView)).length;
    const count=available>results.length?' · '+available+' sin filtros':'';
    extra='<div class="active-filters"><span>Filtros activos · '+esc(labels.join(' · '))+count+'</span>'+
      '<button type="button" class="scope-reset" data-relax>Quitar filtros y conservar la búsqueda</button></div>'+extra;
  }
  nav.innerHTML=nav.hidden?'':sections.map(s=>'<button type="button" data-result-view="'+s.view+'" aria-pressed="'+(s.view===activeView)+'">'+s.label+' <b>'+s.list.length+'</b></button>').join('')+extra;
  const order=$('#sort-filter').value;
  const sortBy=(a,b)=>order==='name'?a.title.localeCompare(b.title,'es'):order==='updates'?
    (b.changes?.length||0)-(a.changes?.length||0)||a.id.localeCompare(b.id):
    (HOSPITAL_APP?familySort(a.categoryId,b.categoryId):a.categoryId.localeCompare(b.categoryId))||
      (officialCodes(a)[0]||a.title).localeCompare(officialCodes(b)[0]||b.title,'es',{numeric:true});
  results.sort((a,b)=>a.rank-b.rank||sortBy(a.item,b.item));
  return {list:results.map(entry=>entry.item),others:sections.filter(s=>s.view!==activeView&&s.list.length),filtered:!!filters};
}
function emptyResults(others,q,filtered){
  const jump=others.map(s=>'<button type="button" class="btn ghost" data-result-view="'+s.view+'">Ver '+s.list.length+' en '+s.label+'</button>').join(' ');
  const title=jump?'Sin coincidencias en esta sección':filtered?'Sin coincidencias con estos filtros':'Sin coincidencias en las fichas hospitalarias';
  const hint=jump?'Hay resultados en otras secciones. Se conservará su consulta.':
    filtered?'Quite los filtros o pruebe con otro término.':
    q.type2?'Indique el tema completo. Si busca diabetes tipo 2, consulte EPSS Áreas de Salud.':
    q.incomplete?'Escriba el tema o el código completo.':
    q.id&&archived.some(i=>Number.isFinite(codeRank(i,q.id)))?'Use el enlace de la versión histórica que aparece junto a la búsqueda.':
    q.terms.includes('dm2')||cieToken(q.cie)?.family==='E11'?
      'Para consultar los indicadores de diabetes tipo 2 del primer nivel, abra EPSS Áreas de Salud.':
    /^(?:01|02|04|05|06|07|08)\d{2}/.test(indicatorKey(q.id))?'Para indicadores del primer nivel, consulte EPSS Áreas de Salud.':
    'Revise el código o pruebe con otro término.';
  return '<div class="empty-state"><h2>'+title+'</h2><p>'+hint+
    '</p>'+jump+' <button type="button" class="btn ghost" data-reset>Limpiar búsqueda y filtros</button></div>';
}
function jumpSection(next) {
  const dest=next==='codigos'?'#code-search':'#search';
  if(activeView==='codigos'&&next!=='codigos'){
    resetSearch();$('#search').value=$('#code-search').value;
  }else if(activeView!=='codigos'&&next==='codigos'){
    $('#code-search').value=$('#search').value;codeTopic='all';$('#code-role-filter').value='';
  }
  setView(next,{noScroll:true});
  $(dest).closest('.searchbox').scrollIntoView({block:'start',behavior:'instant'});
  const target=next==='codigos'?$('#code-count'):$('#results-heading');
  target.setAttribute('tabindex','-1');target.focus({preventScroll:true});
}
function relatedPanel(item){
  const direct=[],same=[];
  const associated=(evaluation,support)=>[...(support.relatedEvaluationCodes||[]),...(support.evaluationRefs||[])].some(ref=>
    ref===evaluation.code||ref===evaluation.family);
  for(const other of all){
    if(other.kind===item.kind)continue;
    const linked=item.kind==='evaluation'?associated(item,other):associated(other,item);
    if(linked)direct.push(other);
    else if(other.categoryId===item.categoryId)same.push(other);
  }
  const block=(label,items)=>items.length?'<details class="detail-section related-indicators"><summary>'+label+' ('+items.length+')</summary>'+
    items.map(x=>'<button class="text-link" data-open="'+esc(x.id)+'">'+esc(codesLabel(x,'',true))+' · '+esc(x.title)+' '+svg('arrow')+'</button>').join('')+'</details>':'';
  return block(item.kind==='evaluation'?'Complementarios vinculados':'Indicadores de evaluación vinculados',direct)+block('Otras fichas del mismo tema',same);
}
const isCatalog=()=>['evaluacion','complementarios'].includes(activeView);
const hospitalText=item=>item.hospitalApplicabilityText||item.applicabilityNote||(item.hospitalScopes||item.levels||[]).join(' / ')||'Consulte el ámbito en la ficha completa.';
const statusPill=item=>`<span class="status-badge hospital-applicability">${esc(short(hospitalText(item),110))}</span>${item.sourcePage>1?'<span class="status-badge source-origin-badge">Fuente: diseño general</span>':''}`;
function matchesHospital(item){
 if(activeHospital==='all')return true;
 const scopes=norm(asText(item.hospitalScopes||item.levels||[]));
 if(/todos? los? niveles|todos? los? hospitales/.test(scopes))return true;
 return activeHospital==='second'?/segundo|(?:^|\W)ii(?:$|\W)/.test(scopes):/tercer|(?:^|\W)iii(?:$|\W)/.test(scopes);
}
const ANALYTICS_SECTIONS={evaluacion:'Indicadores de evaluación',complementarios:'Complementarios y apoyo',codigos:'Códigos CIE-10',favoritas:'Favoritas',cambios:'Modificaciones','actualizacion-2027':'Actualización 2027',fuentes:'Fuentes'};
function track(name,params={}){if(analyticsReady&&window.gtag)window.gtag('event',name,{...params,send_to:analyticsMeasurementId});}
// GA4: solo direcciones públicas de esta aplicación. Las copias locales no cargan gtag.
function analyticsSite(){
 const root=location.origin+location.pathname;
 return [
  'https://9ph9jr6j75-collab.github.io/epss-hospitales/',
  'https://epss-hospitales-dripssha.web.app/',
  'https://epss-hospitales-dripssha.firebaseapp.com/',
  'https://epss-hospitales-dripssha.solanocorella.chatgpt.site/'
 ].some(base=>root===base||root===base+'index.html');
}
// Título y URL de catálogo, nunca la búsqueda, el enlace recibido ni el contenido del formulario.
// Así se puede agrupar el evento por título de página sin generar una segunda vista.
function indicatorContext(item){
 const indicator=item.code||item.id;
 return {indicator,kind:item.kind,page_title:(indicator+' · '+item.title).slice(0,300),
  page_location:location.origin+location.pathname+'#ficha='+encodeURIComponent(item.id),page_referrer:''};
}
const usage=(()=>{
 let started=false,reading=null,cards=null,pending=null;
 const seen=new Map(),results={};
 const foreground=()=>!document.hidden&&document.hasFocus?.()!==false;
 const exposed=()=>foreground()&&!document.body.classList.contains('document-open')&&
  $('#install-modal').classList.contains('hidden')&&!$('dialog[open]');
 // Solo se guarda el día de actividad más reciente en este navegador. Costa Rica: UTC-6.
 // Un retorno semanal o mensual indica otro período natural, no necesariamente consecutivo.
 function visit(){
  if(!foreground())return;
  const key=STORE+':activity-day',day=Math.floor((Date.now()-21600000)/86400000);
  try{
   const before=Number(localStorage.getItem(key));
   if(day===before)return;
   localStorage.setItem(key,String(day));
   if(!Number.isInteger(before)||before<=0||before>day)return;
   track('return_day');
   if(Math.floor((day+3)/7)!==Math.floor((before+3)/7))track('return_week');
   const month=d=>new Date(d*86400000).toISOString().slice(0,7);
   if(month(day)!==month(before))track('return_month');
  }catch{/* El bloqueo del almacenamiento no afecta la consulta ni simula retornos. */}
 }
 function finishSearch(){
  if(!pending)return;
  const {input,params,timer}=pending;
  pending=null;clearTimeout(timer);
  if(!input.value.trim())return;
  track('catalog_search',params);
  if(params.result_count===0)track('search_no_results',params);
 }
 function searchField(input){
  let previous='';
  input.addEventListener('blur',()=>{previous='';});
  input.addEventListener('input',e=>{
   const text=cleanCode(input.value);
   if(text===previous&&!e.isComposing)return;
   if(pending){clearTimeout(pending.timer);pending=null;}
   if(e.isComposing){previous='';return;}
   previous=text;
   if(!text||!foreground())return;
   const section=activeView;
   pending={input,params:{section,result_count:results[input.id]},timer:setTimeout(finishSearch,800)};
  });
 }
 function finishReading(){
  if(!reading)return;
  const {item,start}=reading;
  reading=null;
  const seconds=Math.round((performance.now()-start)/100)/10;
  if(seconds>0)track('detail_visible',{...indicatorContext(item),value:seconds});
 }
 // Exposición de la tarjeta, no lectura acreditada. Se omite la tarjeta abierta
 // durante la exposición. Ningún temporizador individual ni sondeo del catálogo.
 function finishCard(card){
  const info=seen.get(card);
  seen.delete(card);
  if(info&&info.item.id!==activeId&&performance.now()-info.start>=5000)
   track('catalog_preview',indicatorContext(info.item));
 }
 function stopCards(){
  cards?.disconnect();cards=null;
  for(const card of seen.keys())finishCard(card);
 }
 function observeCards(){
  if(cards||!window.IntersectionObserver)return;
  cards=new IntersectionObserver((entries,observer)=>{
   if(cards!==observer||activeId||!exposed())return;
   for(const e of entries){
    const el=e.target;
    if(!e.isIntersecting||e.intersectionRatio<0.5){finishCard(el);continue;}
    const item=resolveItem(el.dataset.id);
    if(item&&el.isConnected&&!seen.has(el))seen.set(el,{item,start:performance.now()});
   }
  },{threshold:0.5});
  for(const el of $$('#cards .ficha-card[data-id]'))cards.observe(el);
 }
 function pause(){
  finishSearch();finishReading();stopCards();
 }
 function sync(){
  if(!started)return;
  if(!exposed()){pause();return;}
  if(pending&&(activeId||pending.params.section!==activeView))finishSearch();
  if(reading&&reading.item.id!==activeId)finishReading();
  if(activeId){
   stopCards();
   const item=resolveItem(activeId);
   if(item&&!reading)reading={item,start:performance.now()};
  }else if(isCatalog())observeCards();
  else stopCards();
 }
 function start(){
  if(started||!analyticsReady)return;
  started=true;
  searchField($('#search'));searchField($('#code-search'));
  function resume(){visit();sync();}
  window.addEventListener('pageshow',resume);
  window.addEventListener('focus',resume);
  window.addEventListener('pagehide',pause);
  window.addEventListener('blur',pause);
  document.addEventListener('visibilitychange',()=>document.hidden?pause():resume());
  if(window.MutationObserver){
   const overlays=new MutationObserver(sync);
   for(const el of [document.body,$('#install-modal'),$('#appearance')]){
    if(el)overlays.observe(el,{attributes:true,attributeFilter:['class','open']});
   }
  }
  resume();
 }
 return {start,sync,results,refresh(){if(started){stopCards();sync();}}};
})();
function analyticsContext(){
 const item=resolveItem(activeId),section=Object.hasOwn(ANALYTICS_SECTIONS,activeView)?activeView:'evaluacion';
 const route=item?'ficha='+encodeURIComponent(item.id):section;
 let referrer=analyticsLastPage;
 if(!referrer&&document.referrer){try{const url=new URL(document.referrer);if(/^https?:$/.test(url.protocol))referrer=url.origin+'/';}catch{}}
 return {page_location:location.origin+location.pathname+'#'+route,page_title:((item?item.title:ANALYTICS_SECTIONS[section])+' · EPSS a la mano · Hospitales').slice(0,300),page_referrer:referrer,content_group:item?'Ficha técnica':ANALYTICS_SECTIONS[section]};
}
function analyticsPage(){
 if(!analyticsReady||!window.gtag)return;
 usage.sync();
 const context=analyticsContext();if(context.page_location===analyticsLastPage)return;
 window.gtag('config',analyticsMeasurementId,{update:true,send_page_view:false,...context});
 track('page_view',context);analyticsLastPage=context.page_location;
}
function listBlock(title,values,cls=''){const list=Array.isArray(values)?values:values?[values]:[];return list.length?`<section class="quick-block ${cls}"><h4>${esc(title)}</h4><ul>${list.map(v=>`<li>${esc(asText(v))}</li>`).join('')}</ul></section>`:'';}
function tableBlock(title,table){return table?.rows?.length?`<section class="detail-section"><h3>${esc(title)}</h3><div class="table-scroll"><table><thead><tr>${table.columns.map(c=>`<th scope="col">${esc(c)}</th>`).join('')}</tr></thead><tbody>${table.rows.map(row=>`<tr>${row.map((c,n)=>`<td data-heading="${esc(table.columns[n])}">${esc(asText(c))}</td>`).join('')}</tr>`).join('')}</tbody></table></div></section>`:'';}
function hospitalLabel(item){
 return item.supportOnly?'Ficha de apoyo':item.kind==='evaluation'?'Indicador de evaluación':'Indicador complementario';
}
function supplementalTotals(items){
 const support=items.filter(item=>item.supportOnly).length;
 const complementary=items.filter(item=>item.kind==='complementary'&&!item.supportOnly).length;
 const label=[complementary?complementary+' complementaria'+(complementary===1?'':'s'):'',support?support+' de apoyo':''].filter(Boolean).join(' y ')||'0 fichas';
 return {support,complementary,label};
}
function initTotals(){
 const evaluations=all.filter(x=>x.kind==='evaluation').length;
 const {support,complementary}=supplementalTotals(all);
 $('#count-evaluation').textContent=evaluations;
 $('#count-complementary').textContent=complementary;
 $('#count-support').textContent=support?'+ '+support+' de apoyo':'';
 $('#total-side').textContent=evaluations;
}
function renderScope(isComp){
 const node=$('#catalog-status');
 if(node.dataset.section===activeView)return;
 node.dataset.section=activeView;
 const support=all.find(i=>i.id==='15-04-1.0'&&i.supportOnly);
 const total=all.filter(item=>item.kind==='evaluation').length;
 const title=isComp?'¿Qué se cuenta como apoyo?':'¿Por qué hay '+total+' fichas de evaluación?';
 const explanation=
  '<p>El Diseño EPSS 2027 clasifica la ficha <button class="text-link" data-open="15-04-1.0">15-04-1.0 (IAAS)</button> como apoyo. Se conserva en Complementarios y queda fuera del total de evaluación.</p>'+
  '<div class="support-links"><a class="source-link" href="assets/diseno-epss-2027.pdf#page=146" target="_blank" rel="noopener">Inventario, pág. 146</a>'+
  '<a class="source-link" href="assets/diseno-epss-2027.pdf#page=192" target="_blank" rel="noopener">Ficha, pág. 192</a></div>';
 node.innerHTML=support?'<details><summary>'+title+'</summary>'+explanation+'</details>':
  '<p>El ámbito de cada ficha depende del nivel y los servicios del hospital.</p>';
}
// Las entradas antiguas conservan la ficha de grupo. Un apartado elegido tiene
// su propia clave, la misma que se utiliza para enlazar y compartir.
function bookmarkKey(item,requested){
 const section=requested&&officialCodes(item).find(c=>sameIndicator(c,requested));
 return linkId(item,section);
}
// Solo se retienen claves del catálogo local, nunca texto de búsqueda.
const bookmarkItems=new Map();
function bookmarkItem(id){
 if(bookmarkItems.has(id))return bookmarkItems.get(id);
 const item=resolveItem(id);
 if(item)bookmarkItems.set(id,item);
 return item;
}
function restoreBookmarks(){
 function keys(values){
  const found=new Set();
  for(const id of values){
   const item=typeof id==='string'&&resolveItem(id);
   if(item)found.add(bookmarkKey(item,id));
  }
  return found;
 }
 favorites=keys(favorites);
 recent=[...keys(recent)].slice(0,8);
}
// La periodicidad anual de la medición y el plazo de la meta son distintos.
// Solo se añade el plazo si la ficha fuente lo declara para el mismo porcentaje.
function displayTarget(item){
  if(!['03-02-2.0','03-03-3.0'].includes(item.id))return item.target;
  const goal=/\bMeta\s+Quinquenal\s*:\s*(\d+)\s*%/i.exec(item.fullText||'');
  if(!goal||asText(item.target).replace(/\s/g,'')!==goal[1]+'%')return item.target;
  return 'Quinquenal · '+item.target;
}
function card(item,q=null){
 const key=bookmarkKey(item,q?.id);
 const fav=favorites.has(key);
 return `<article class="ficha-card ${item.kind==='complementary'?'complementary-card':'principal-card'}" data-id="${esc(key)}" data-family="${esc(item.categoryId)}" style="--topic:${COLOR[item.categoryId]||'#536875'};--topic-tint:${TINT[item.categoryId]||'#EEF3F5'}"><div class="card-top"><span class="code">${esc(codesLabel(item,q?.id,true))}</span><button class="favorite-btn ${fav?'saved':''}" data-favorite="${esc(key)}" aria-label="${fav?'Quitar de':'Guardar en'} favoritas: ${esc(item.title)}" aria-pressed="${fav}">${svg('star')}</button></div><span class="card-type-label">${hospitalLabel(item).toUpperCase()}</span><div class="card-badges">${statusPill(item)}${item.historical?'<span class="pill">Histórica</span>':''}</div><span class="topic-label"><span class="topic-dot"></span>${esc(item.category)}</span><h3><button type="button" class="card-title-button" data-open="${esc(key)}">${esc(item.title)}</button></h3>${badgeForResult(item,q)}${matchedSection(item,q?.id)?'':'<p>'+esc(short(item.population||item.requiredActions))+'</p>'}${item.changes?.length?`<span class="change-pill">${svg('refresh')} Modificación incorporada</span>`:''}<div class="card-footer"><div><span class="meta-label">${item.kind==='evaluation'?'META DE LA FICHA PUBLICADA':'USO EN LA CONSULTA'}</span><span class="meta-value">${esc(item.kind==='evaluation'?short(displayTarget(item)||'Consultar ficha',90):'Análisis y seguimiento')}</span></div><span class="card-open">${svg('arrow')}</span></div></article>`;
}
function renderTopics(){const ids=Object.keys(categories).sort(familySort).filter(id=>all.some(x=>x.categoryId===id));$('#side-topics').innerHTML=ids.map(id=>`<button data-topic="${id}"><span class="topic-dot" style="--topic:${COLOR[id]}"></span>${esc(categories[id])}</button>`).join('');$('#topic-chips').innerHTML='<button class="chip active" data-topic="all">Todos los temas</button>'+ids.map(id=>`<button class="chip" data-topic="${id}" style="--topic:${COLOR[id]};--topic-tint:${TINT[id]}">${esc(categories[id])}</button>`).join('');}
function renderCatalog(){
 if(!isCatalog())return;const isComp=activeView==='complementarios';
 $('#catalog-eyebrow').textContent=isComp?'APOYO AL ANÁLISIS':'CONSULTA HOSPITALARIA';
 $('#catalog-title').textContent=isComp?'Complementarios y apoyo':'Indicadores de evaluación';
 $('#catalog-intro').textContent=isComp?'Consulte las fichas complementarias y la ficha de apoyo.':'Encuentre qué se evalúa, a qué hospitales aplica y cómo debe quedar registrado.';
 renderScope(isComp);
 const q=parseQuery($('#search').value);
 const {list:result,others,filtered}=renderMatches(q);

 $('#results-heading').textContent=isComp?'Fichas por tema':'Fichas de evaluación';
 const level=activeHospital==='second'?'Segundo nivel':activeHospital==='third'?'Tercer nivel':'';
 const count=isComp?supplementalTotals(result).label:result.length+(result.length===1?' indicador':' indicadores');
 $('#result-count').textContent=`${count}${activeTopic!=='all'?' · '+categories[activeTopic]:''}${level?' · '+level:''}${$('#service-filter')?.value?' · '+$('#service-filter').value:''}`;
 $('#cards').innerHTML=result.length?result.map(item=>card(item,q)).join(''):emptyResults(others,q,filtered);
 highlightTerms('#cards .ficha-card h3,#cards .ficha-card > p',q);
 usage.refresh();
 $$('[data-topic]').forEach(b=>b.classList.toggle('active',b.dataset.topic===activeTopic));
}
function renderFavorites(){
 const render=id=>card(bookmarkItem(id),{id});
 $('#favorites-count').textContent=favorites.size;
 $('#favorite-cards').innerHTML=favorites.size?[...favorites].map(render).join(''):'<div class="empty-state"><h2>Sus fichas frecuentes, aquí</h2><p>Toque la estrella para guardarla en este dispositivo.</p></div>';
 $('#recent-section').classList.toggle('hidden',!recent.length);
 $('#recent-cards').innerHTML=recent.map(render).join('');
}
function toggleFavorite(id){
  const item=resolveItem(id);if(!item)return;
  const added=!favorites.has(id),focused=document.activeElement;
  if(added)favorites.add(id);else favorites.delete(id);
  const saved=persist();
  // No reemplazar la tarjeta que contiene el foco ni reiniciar la medición de lectura.
  if(activeView==='favoritas'&&!activeId){
    const holder=focused.closest('#favorite-cards,#recent-cards');
    const index=holder?[...holder.querySelectorAll('[data-favorite]')].indexOf(focused):-1;
    renderFavorites();
    if(index>=0){
      const buttons=holder.querySelectorAll('[data-favorite]');
      (buttons[Math.min(index,buttons.length-1)]||$('#recent-cards [data-favorite]')||$('.view:not(.hidden) h1'))?.focus({preventScroll:true});
    }
  }else $('#favorites-count').textContent=favorites.size;
  $$('[data-favorite="'+CSS.escape(id)+'"]').forEach(b=>{
    b.classList.toggle('saved',added);b.setAttribute('aria-pressed',String(added));
    if(b.closest('#detail-body'))b.innerHTML=svg('star')+(added?'Guardada':'Guardar ficha');
    else b.setAttribute('aria-label',(added?'Quitar de':'Guardar en')+' favoritas: '+item.title);
  });
  if(saved)toast(added?'Ficha guardada en favoritas.':'Ficha eliminada de favoritas.');
}
const isSingleCode=code=>/^[A-Z][0-9]{2}(?:\.?[0-9]{1,2})?$/.test(String(code).trim());
function codeButton(e){return isSingleCode(e.code)?`<button class="copy-code" data-copy-code="${esc(e.code)}" aria-label="Copiar código ${esc(e.code)}">${esc(e.code)} ${svg('copy')}</button>`:`<span class="copy-code code-range">${esc(e.code)}</span>`;}
function codeClarification(e){const c=e.clarification;if(!c)return '';return `<aside class="code-clarification"><strong>${esc(c.title)}</strong><p>${esc(c.text)}</p><p class="small-text">${esc(c.historicalNote)}</p><p class="small-text">${esc(c.subcategoryNote)}</p><div class="code-clarification-sources">${(c.sources||[]).map(source=>`<a class="source-link" href="${esc(source.url)}" target="_blank" rel="noopener">${esc(source.label)} ${svg('arrow')}</a>`).join('')}</div></aside>`;}
function codeEntry(e,related=true){const item=resolveItem(e.itemId);return `<article class="code-entry"><div class="code-entry-head">${codeButton(e)}<span class="code-role">${esc(e.role||'Uso según ficha')}</span></div><h3>${esc(e.label||e.code)}</h3><p>${esc(e.criteria||'Consulte los criterios del indicador.')}</p>${codeClarification(e)}${!isSingleCode(e.code)?'<p class="small-text">Familia o conjunto de códigos. Seleccione el diagnóstico específico que corresponda; este texto no es un código único para registrar.</p>':''}<div class="code-entry-foot">${related?`<button class="text-link" data-open="${esc(item.id)}">${esc(item.code||'Complementario')} · ${esc(item.title)} ${svg('arrow')}</button>`:''}<a class="source-link" href="${sourceUrl(item)}" target="_blank" rel="noopener">${svg('file')}Ficha original</a></div></article>`;}
const CODE_THEMES={
 '07':{label:'Hipertensión (HTA)'},
 '06':{label:'Diabetes (DM2)'},
 '03':{label:'Anemia y niñez'},
 '01':{label:'Embarazo y posparto'},
 '05':{label:'Obesidad y síndrome metabólico'},
 '08':{label:'Enfermedad renal (ERC)'},
 '09':{label:'Tamizaje de cáncer'},
 '02':{label:'Salud bucodental'},
 '04':{label:'Persona adulta mayor'},
 '10':{label:'Síndrome coronario agudo e IAM'},
 '12':{label:'Gestión hospitalaria'},
 '15':{label:'IAAS'},
 '11':{label:'Eficiencia'},
 '13':{label:'Bioética'}
};
const CODE_THEME_ORDER=[...FAMILY_ORDER,'01','02','04','05','06','07','08'];

function groupedCodeCard(entries,q){
 const first=entries[0],unique=[...new Map(entries.map(e=>[e.itemId,e])).values()];
 return `<article class="code-entry code-grouped-entry"><div class="code-entry-head">${codeButton(first)}<span class="code-role">${esc(first.role||'Uso según ficha')}</span></div><h3>${esc(first.label||first.code)}</h3>${q?.cie?'<div class="match-detail">'+esc(cieReason(cieRank(first.code,q.cie)))+'</div>':''}<p>${esc(first.criteria||'Consulte los criterios de cada indicador.')}</p>${codeClarification(first)}${!isSingleCode(first.code)?'<p class="small-text">Conjunto de códigos de la fuente. Verifique la función indicada y la subcategoría aplicable.</p>':''}<details class="code-association-list" ${unique.length===1?'open':''}><summary>${unique.length===1?'Indicador y fuente':`${unique.length} indicadores relacionados y sus fuentes`}</summary><ul>${unique.map(e=>{const item=resolveItem(e.itemId);return `<li><button class="text-link code-indicator-link" data-open="${esc(item.id)}">${esc(codesLabel(item,q?.id,true))} · ${esc(item.title)} ${svg('arrow')}</button><a class="source-link" href="${sourceUrl(item)}" target="_blank" rel="noopener">${svg('file')}Ficha original</a></li>`;}).join('')}</ul></details></article>`;
}
function renderCodes(){
 const q=parseQuery($('#code-search').value),hasQuery=!!q.raw;
 $('#code-topic-label').hidden=hasQuery;
 $('#code-topics').hidden=hasQuery;
 if(codeTopic===null&&!hasQuery)$('.code-role-filter').hidden=true;
 const available=CODE_THEME_ORDER.filter(id=>codeEntries.some(e=>e.categoryId===id));
 if(!codeEntries.length){$('#code-topics').innerHTML='';$('#code-count').textContent='Sin códigos CIE-10 explícitos en las fichas incorporadas.';$('#code-groups').innerHTML='<div class="empty-state"><h2>Consulte el registro que establece cada ficha</h2><p>Los indicadores pueden basarse en procedimientos, tiempos, egresos o registros administrativos. No se agregan códigos por inferencia.</p><button class="btn ghost" data-view="evaluacion">Ver fichas de evaluación</button></div>';return;}
 $('#code-topics').innerHTML=available.map(id=>{const count=new Set(codeEntries.filter(e=>e.categoryId===id).map(e=>e.code)).size;return `<button class="code-topic-button ${codeTopic===id?'active':''}" data-code-topic="${id}" style="--topic:${COLOR[id]};--topic-tint:${TINT[id]}" aria-pressed="${codeTopic===id}"><strong>${esc(CODE_THEMES[id]?.label||categories[id])}</strong><small>${count} ${count===1?'código o familia':'códigos o familias'}</small></button>`;}).join('');
 $('#code-topic-label').textContent=codeTopic&&codeTopic!=='all'?'Tema seleccionado: '+(CODE_THEMES[codeTopic]?.label||categories[codeTopic]):'Elija un tema';
 if(codeTopic===null&&!hasQuery){$('#code-count').textContent=`${new Set(codeEntries.map(e=>e.code)).size} códigos o familias disponibles por tema`;$('#code-groups').innerHTML='<div class="code-start-hint"><p>Elija una familia para ver sus códigos de inmediato, o escriba en el buscador.</p></div>';return;}
 const entries=byRole(codeEntries.filter(e=>(!codeTopic||codeTopic==='all'||e.categoryId===codeTopic)&&cieMatches(e,q)));
 const groups=new Map();entries.forEach(e=>{const key=JSON.stringify([e.categoryId,e.code,e.role,e.criteria,e.label]);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(e);});
 const count=new Set(entries.map(e=>e.code)).size;
 usage.results['code-search']=count;
 $('#code-count').textContent=`${count} ${count===1?'código o familia':'códigos o familias'} · ${entries.length} referencias a indicadores`;
 $('#code-groups').innerHTML=[...CODE_THEME_ORDER].sort((a,b)=>{
   if(!q.cie)return 0;
   const best=category=>Math.min(...entries.filter(e=>e.categoryId===category).map(e=>ciePriority(e,q.cie)));
   return best(a)-best(b);
 }).map(id=>{const sections=[...groups.values()].filter(g=>g[0].categoryId===id);return sections.length?`<section class="code-group" data-family="${esc(id)}" style="--topic:${COLOR[id]};--topic-tint:${TINT[id]}"><div class="code-result-header"><h2>${esc(CODE_THEMES[id]?.label||categories[id])}</h2>${codeTopic===id?'<button class="text-link" data-code-clear>Elegir otro tema</button>':''}</div><div class="code-entry-grid">${sections.sort((a,b)=>q.cie?ciePriority(a[0],q.cie)-ciePriority(b[0],q.cie):0).map(group=>groupedCodeCard(group,q)).join('')}</div></section>`:'';}).join('')||'<div class="empty-state"><h2>No hay un código explícito con esa búsqueda</h2>'+suggestion(q,true)+'<p>La ficha puede usar grupos diagnósticos o medir otros datos sin enumerar un código específico. Consulte el indicador y revise qué debe quedar registrado.</p><button class="btn ghost" data-result-view="evaluacion">Consultar indicadores con este término</button><button class="text-link" data-code-clear>Elegir otro tema</button></div>';
 highlightTerms('#code-groups .code-entry h3',q);
}
function chooseCodeTopic(id){$('#code-role-filter').value='';codeTopic=id;$('#code-search').value='';if(activeView!=='codigos'||activeId)setView('codigos');else renderCodes();if(id!=='all')$('#code-count').scrollIntoView({block:'start',behavior:'instant'});}
function clearCodeSearch(){$('#code-role-filter').value='';codeTopic=null;$('#code-search').value='';renderCodes();$('#code-topics').scrollIntoView({block:'start',behavior:'instant'});}
function onCodeSearch(){codeTopic='all';$('#code-role-filter').value='';renderCodes();}
function relatedCodeNote(item){
 if(item.kind!=='complementary')return '';
 const evaluations=(item.relatedEvaluationCodes||[]).map(resolveItem).filter(i=>i?.kind==='evaluation');
 if(!evaluations.length)return '';
 const links=evaluations.map(i=>'<button type="button" class="text-link" data-open="'+esc(i.id)+'">'+esc(i.code)+'</button>');
 return '<p class="small-text">Para consultar el uso de estos códigos, vea también '+
   (links.length===1?'la ficha de evaluación vinculada ':'las fichas de evaluación vinculadas ')+links.join(' y ')+'.</p>';
}
function fichaCodes(item){const entries=item.historical?(item.cie10||[]).map(e=>({...e,itemId:item.id})):codeEntries.filter(e=>e.itemId===item.id);return `<section class="detail-section ficha-codes"><h3>Códigos CIE-10 y función en la ficha</h3>${entries.length?relatedCodeNote(item):''}${item.cie10Note?`<aside class="code-clarification"><strong>Cómo usar los códigos de esta ficha</strong><p>${esc(item.cie10Note)}</p><p class="small-text">${esc(item.cie10NoteSource||'')}</p><a class="source-link" href="${esc(item.sourceFile)}#page=2" target="_blank" rel="noopener">Ficha oficial · páginas 1 y 2 ${svg('file')}</a></aside>`:''}${entries.length?entries.map(e=>codeEntry(e,false)).join(''):'<p>El documento fuente no enumera un código CIE-10 específico para este indicador. Esto no significa que el diagnóstico no se utilice: algunas fichas trabajan con grupos de diagnósticos u otros datos. Revise el apartado «Qué debe quedar registrado para evaluar este indicador».</p>'}<p class="small-text">El diagnóstico registrado debe corresponder a la valoración clínica. El código identifica su función en la ficha; los demás datos necesarios se indican en el apartado de registro.</p><button class="text-link" data-code-topic="${esc(item.categoryId)}">Ver CIE-10 de esta familia ${svg('arrow')}</button></section>`;}
function sourceLinks(item){
 const designFile='assets/diseno-epss-2027.pdf', first=item.sourcePage||1;
 const links=new Map();
 const add=(file,page,title)=>{
  if(!file||!Number.isInteger(page)||page<1)return;
  const href=file+'#page='+page;
  if(!links.has(href))links.set(href,'<a class="ft-link" href="'+esc(href)+'" target="_blank" rel="noopener">'+esc(title)+'</a>');
 };
 const label=item.sourceFile===designFile?'Diseño 2027':first>1?'Diseño general':'Ficha original';
 const range=item.sourceEndPage>first?'págs. '+first+' a '+item.sourceEndPage:'pág. '+first;
 add(item.sourceFile,first,label+', '+range);
 for(const page of item.sourceWarningPages||[])add(item.sourceFile,page,label+', pág. '+page);
 const designLabel=item.designPage===145?'Inventario hospitalario 2027': 'Diseño 2027';
 const edition=item.id==='10-01-1.1'&&item.designPage===149?' · versión 1.0':'';
 add(designFile,item.designPage,designLabel+', pág. '+item.designPage+edition);
 if(item.id==='15-04-1.0')add(designFile,146,'Inventario 2027, pág. 146');
 for(const id of item.supportingSources||[]){
  const doc=docById.get(id);
  if(doc&&!(doc.file===designFile&&item.designPage))add(doc.file,1,doc.title);
 }
 const date=publicationDate(item);
 return '<div class="ft-refs"><details class="ft-panel"><summary><span>Fuentes de la ficha</span></summary><div class="ft-content">'+
  '<div class="ft-actions">'+[...links.values()].join('')+'</div>'+(date?'<p class="ft-muted">'+date+'</p>':'')+
  '</div></details></div>';
}
function recordingRequirements(item){const values=Array.isArray(item.recording)?item.recording:item.recording?[item.recording]:[],edusTiming=item.categoryId==='10'||item.id==='12-01-1.0';return values.length?`<section class="detail-section recording-requirements" aria-labelledby="recording-requirements-title"><div class="eyebrow">DATOS PARA LA EVALUACIÓN</div><h3 id="recording-requirements-title">Qué debe quedar registrado para evaluar este indicador</h3><p class="recording-explanation">Los datos pueden ser diagnósticos CIE-10, fechas, horas, resultados, procedimientos o datos administrativos.</p>${edusTiming?'<aside class="edus-timing-note"><strong>Hora del registro y hora de la acción</strong><p>La hora en que se registra una acción puede ser distinta de la hora en que ocurrió. Si se documenta después de aplicar un medicamento, la marca automática de registro no demuestra por sí sola la hora de aplicación ni la llegada física del paciente. Documente oportunamente la acción y compruebe qué dato utiliza el reporte oficial para calcular el indicador.</p></aside>':''}<ul>${values.map(value=>`<li>${esc(asText(value))}</li>`).join('')}</ul></section>`:'';}
function quickSummary(item){return `<section class="quick-summary detail-section"><div class="eyebrow">RESUMEN DE LA FICHA PUBLICADA</div><h3>${item.kind==='evaluation'?'Lo indispensable para cumplir':'Qué aporta y cómo se mide'}</h3><p class="quick-population"><b>A quién aplica</b>${esc(item.population)}</p>${listBlock('Qué debe hacerse',item.requiredActions,'quick-actions')}${listBlock('En qué plazo',item.timing)}${item.successCriterion?`<div class="success-criterion">${svg('check')}<div><b>Criterio de cumplimiento</b><p>${esc(item.successCriterion)}</p></div></div>`:''}${listBlock('No omitir',item.pitfalls,'quick-pitfalls')}${item.calculation||item.formula?`<div class="quick-calculation"><h4>Cómo se cuenta</h4><p>${esc(asText(item.calculation||item.formula))}</p></div>`:''}${tableBlock('Intervenciones acumulativas según edad al corte',item.packageTable)}${tableBlock('Valores de referencia de la ficha',item.riskTable)}${listBlock('Precisiones de la fuente',item.essentialNotes,'quick-precisions')}<div class="quick-meta"><span>${item.kind==='evaluation'?'Meta de la ficha publicada':'Referencia o meta declarada'}</span><strong>${esc(asText(displayTarget(item)||'No se establece una meta numérica.'))}</strong><small>La meta institucional es distinta del criterio de cumplimiento de cada caso.</small></div></section>`;}
function applicabilityPanel(item){return `<section class="detail-section hospital-applicability-panel"><h3>Aplicabilidad hospitalaria</h3><p>${esc(hospitalText(item))}</p>${item.serviceTags?.length?`<div class="hospital-service-tags">${item.serviceTags.map(tag=>`<span class="pill">${esc(tag)}</span>`).join('')}</div>`:''}</section>`;}

function feedbackHref(item=null,selectedCode=""){const url=new URL('./',location.href);if(item)url.hash='ficha='+encodeURIComponent(linkId(item,selectedCode));const title=item?(selectedCode||item.code?(selectedCode||item.code)+' · ':'')+item.title:'Consulta general';const subject='EPSS a la mano · Hospitales: observación o mejora'+(item?.code?' · '+item.code:'');const body='Ficha o indicador: '+title+'\nEnlace consultado: '+url.href+(item?.sourceLabel?'\nReferencia: '+item.sourceLabel:'')+'\n\nObservación, error detectado o propuesta de mejora:\n\n';return 'mailto:msolanoc@ccss.sa.cr?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body);}
function editionNotice(item){
 if(!item.historical&&item.designPage===145&&['10-05-1.0','comp-10-mediana-tpa'].includes(item.id)){
   return '<p class="small-text inventory-note source-difference">La ficha individual está disponible. No se localizó en el inventario hospitalario de 2027 '+
     '(<a class="source-link" href="assets/diseno-epss-2027.pdf#page=145">pág. 145</a> y '+
     '<a class="source-link" href="assets/diseno-epss-2027.pdf#page=146">pág. 146</a>). '+
     'Esta diferencia no confirma que se haya retirado.</p>';
 }
 if(!item.historical)return item.edition===2027?'<p class="small-text"><b>Diseño EPSS 2027</b></p>':'';
 const next=item.replacedBy?resolveItem(item.replacedBy):null;
 return `<div class="notice small">${svg('info')}<div><b>Ficha histórica</b><p>Conservada para consultar períodos anteriores.</p>${next?`<button class="text-link" data-open="${esc(next.id)}">Ver ficha para 2027: ${esc(next.code||next.title)} ${svg('arrow')}</button>`:''}</div></div>`;
}
function openFicha(id,opt={}){
 const item=resolveItem(id);if(!item){toast('No se encontró esa ficha.');return;}const replacing=!!activeId;
 if(replacing)window.FichaTools?.leave?.();
 const queryInput=isCatalog()?$('#search'):activeView==='codigos'?$('#code-search'):null;
 const requested=opt.requested||(!replacing&&queryInput?parseQuery(queryInput.value).id:'')||id;
 const selectedCode=officialCodes(item).find(c=>sameIndicator(c,requested))||'';
 const key=linkId(item,selectedCode);
 const versionMessage=requestedVersion(item,requested);
 const panel=$('#detail-modal .detail-panel');panel.style.setProperty('--topic',COLOR[item.categoryId]||'#536875');panel.style.setProperty('--topic-tint',TINT[item.categoryId]||'#DFE6EB');panel.dataset.family=item.categoryId;if(!replacing)lastFocus=document.activeElement;activeId=item.id;detailMode='resumen';recent=[key,...recent.filter(v=>v!==key)].slice(0,8);persist();if(activeView!=='favoritas')renderFavorites();$('#detail-category').textContent=`${item.category} · Hospitales`;$('#detail-category').classList.add('detail-family');$('#detail-category').style.setProperty('--topic',COLOR[item.categoryId]);$('#detail-category').style.setProperty('--topic-tint',TINT[item.categoryId]);
 const changes=(item.changes||[]).map(asText);
 $('#detail-body').innerHTML=`<div class="detail-badges"><span class="pill">${hospitalLabel(item)}</span>${item.sourcePage>1?'<span class="status-badge source-origin-badge">Fuente: diseño general</span>':''}</div><div class="detail-code">${esc(codesLabel(item,selectedCode,true))}</div><h2 class="detail-title" id="detail-title">${esc(item.title)}</h2>${editionNotice(item)}${versionMessage?'<div class="requested-version">'+esc(versionMessage)+'</div>':''}<p class="source-meta">${esc(item.sourceLabel)} · ${esc((item.levels||[]).join(' / '))}</p>${applicabilityPanel(item)}${listBlock('Precisiones del documento fuente',item.fullSourceNotes,'source-scope-notes')}<div class="detail-actions"><button class="btn ghost" data-favorite="${esc(key)}" aria-pressed="${favorites.has(key)}">${svg('star')}${favorites.has(key)?'Guardada':'Guardar ficha'}</button><button class="icon-btn" data-copy="${esc(linkId(item,selectedCode))}" aria-label="Copiar enlace" title="Copiar enlace de esta ficha">${svg('copy')}</button><button class="icon-btn" data-print aria-label="Imprimir o compartir PDF original">${svg('print')}</button><a class="btn primary" href="${sourceUrl(item)}" target="_blank" rel="noopener" data-pdf="${esc(item.id)}" data-end-page="${esc(item.sourceEndPage||'')}">${item.sourcePage>1?'PDF fuente':'PDF original'} ${svg('arrow')}</a></div>${recordingRequirements(item)}<div class="detail-mode-switch reading-switch" role="group" aria-label="Versión de consulta"><button data-detail-mode="resumen" class="active" aria-pressed="true"><b>Resumen</b><span>Requisitos de consulta</span></button><button data-detail-mode="full" aria-pressed="false"><b>Completa (Full)</b><span>Lectura completa</span></button></div>${changes.length?`<div class="integrated-changes"><b>${svg('refresh')} Modificaciones incorporadas</b><ul>${changes.map(c=>`<li>${esc(c)}</li>`).join('')}</ul></div>`:''}<div id="detail-summary">${quickSummary(item)}</div><div id="detail-full" class="full-criteria hidden"><section class="detail-section"><h3>Ficha completa · ${esc(item.code||'complementaria')}</h3><p>Contenido íntegro de la ficha, organizado para leer en pantalla. El documento fuente conserva la presentación original.</p>${renderFullDocument(item.fullText,{metadata:item.fullMetadata,sourceFile:item.sourceFile,pages:item.fullReadingPages})}</section>${item.legacyReference?`<details class="original-text"><summary>${esc(item.legacyReference.title)} · ${esc(item.legacyReference.code)}</summary><p>${esc(item.legacyReference.note)}</p><a class="source-link" href="${item.legacyReference.file}#page=${item.legacyReference.page}" target="_blank" rel="noopener">Abrir referencia anterior</a><pre>${esc(item.legacyReference.fullText)}</pre></details>`:''}</div>${fichaCodes(item)}${relatedPanel(item)}${sourceLinks(item)}<p class="feedback-inline"><a data-feedback href="${esc(feedbackHref(item,selectedCode))}">Reportar un error o proponer una mejora de esta ficha</a></p><p class="detail-footnote">Fichas técnicas EPSS 2024-2028. Para indicaciones asistenciales, consulte el protocolo clínico aplicable. <button class="text-link" data-view="fuentes">Fuentes</button></p>`;
 window.FichaTools?.mount({item, all, archived, documents, selectedCode});
 $('#detail-modal').classList.remove('hidden');document.body.classList.add('modal-open');panel.scrollTop=0;
 if(queryInput&&!replacing)highlightTerms('#detail-title,#detail-summary,#detail-full,.ficha-codes h3',parseQuery(queryInput.value));
 window.FichaTools?.startReader?.(linkId(item,selectedCode));
 $('#close-detail').focus({preventScroll:true});if(!opt.noHash)writeDetailHistory(item,selectedCode,requested,replacing);analyticsPage();track('open_indicator',indicatorContext(item));
}
function setDetailMode(mode){detailMode=mode==='full'?'full':'resumen';$('#detail-summary').classList.toggle('hidden',detailMode==='full');$('#detail-full').classList.toggle('hidden',detailMode!=='full');$$('[data-detail-mode]').forEach(b=>{b.classList.toggle('active',b.dataset.detailMode===detailMode);b.setAttribute('aria-pressed',String(b.dataset.detailMode===detailMode));});$('#detail-'+(detailMode==='full'?'full':'summary')).scrollIntoView({block:'start',behavior:'instant'});track('read_mode',{indicator:activeId,mode:detailMode});}

function setView(view,opt={}){if(view==='explorar')view='evaluacion';if(!['evaluacion','complementarios','codigos','favoritas','cambios','actualizacion-2027','fuentes'].includes(view))view='evaluacion';if(activeId)closeDetail(true);activeView=view;$('#edition-strip').classList.toggle('hidden',view==='actualizacion-2027');$$('.view').forEach(el=>el.classList.toggle('hidden',el.id!==('view-'+(isCatalog()?'explorar':view))));$$('[data-view]').forEach(el=>{el.classList.toggle('active',el.dataset.view===view);if(el.closest('nav'))el.setAttribute('aria-current',el.dataset.view===view?'page':'false');});if(!opt.noHash)history.replaceState(null,'','#'+view);if(isCatalog())renderCatalog();if(view==='favoritas')renderFavorites();if(view==='codigos')renderCodes();if(!opt.noScroll)window.scrollTo({top:0,behavior:'instant'});if(!opt.noAnalytics){analyticsPage();track('section_view',{section:view});}}
// El historial conserva el panel de origen. La búsqueda libre nunca se copia en
// la URL ni se transmite como dato de navegación.
const linkId=(item,selectedCode)=>selectedCode&&officialCodes(item).length>1?selectedCode:item.id;
function writeDetailHistory(item,selectedCode,requested,replacing){
  const address='#ficha='+encodeURIComponent(linkId(item,selectedCode));
  const state={epssFicha:item.id,section:activeView,requested,selectedCode};
  if(replacing||!history.pushState)history.replaceState(state,'',address);
  else history.pushState(state,'',address);
}
function closeDetail(noHash=false){
  if(!noHash&&history.state?.epssFicha&&history.back){
    history.back();return;
  }
  window.FichaTools?.leave?.();
  $('#detail-modal').classList.add('hidden');
  $('#detail-body .ft-tools')?.remove?.();
  document.body.classList.remove('modal-open');
  activeId=null;
  if(!noHash){history.replaceState(null,'','#'+activeView);analyticsPage();}
  if(activeView==='favoritas'){
    const card=lastFocus?.closest?.('[data-id]');
    const section=card?.parentElement?.id;
    renderFavorites();
    if(card&&section)lastFocus=$('#'+section+' [data-id="'+CSS.escape(card.dataset.id)+'"] .card-title-button')||$('#recent-cards .card-title-button');
  }
  if(lastFocus?.isConnected)lastFocus.focus({preventScroll:true});
}
function useHash(){
  // init() procesa el enlace pendiente al terminar de cargar los datos y los filtros.
  if(!all.length||!$('#search-scopes'))return;
  let h='';try{h=decodeURIComponent(location.hash.slice(1));}catch{toast('Enlace no válido.');}
  if(h.startsWith('ficha=')){
    const id=h.slice(6),item=resolveItem(id);
    const view=item?.kind==='complementary'||/\d[AC]$/i.test(id)?'complementarios':'evaluacion';
    if(!item){
      // Un código no documentado se muestra como consulta, sin sustituirlo.
      resetSearch();
      if(asIndicator(id))$('#search').value=id;
      setView(view);
      toast('No se encontró una ficha única para ese enlace. Revise el código.');
      return;
    }
    const back=history.state?.epssFicha===item.id?history.state:null;
    if(!back)setView(view,{noScroll:true,noAnalytics:true});
    else if(back.section!==activeView)setView(back.section,{noHash:true,noScroll:true,noAnalytics:true});
    openFicha(id,{noHash:!!back,requested:back?.requested||id});
    return;
  }
  if(activeId&&h===activeView){closeDetail(true);analyticsPage();return;}
  setView(h||(HOSPITAL_APP?'evaluacion':'mr'),{noHash:!!h&&h!=='mr'||(h==='mr'&&!HOSPITAL_APP)});
}
function renderChanges(){$('#updates').innerHTML=all.filter(x=>x.changes?.length).map(x=>`<article class="update-card"><div class="update-meta"><span class="pill">${esc(x.code||'Complementario')}</span><span>Incorporado en ambas vistas</span></div><h2>${esc(x.title)}</h2><ul>${x.changes.map(c=>`<li>${esc(asText(c))}</li>`).join('')}</ul><button class="text-link" data-open="${esc(x.id)}">Abrir ficha actual ${svg('arrow')}</button><a class="source-link" href="${sourceUrl(x)}" target="_blank" rel="noopener">Ver documento fuente</a></article>`).join('')||'<div class="empty-state"><h2>Sin modificaciones comparadas en esta edición</h2><p>Cada ficha conserva el código y la versión del documento incorporado.</p></div>';$('#interpretation-notes').innerHTML='<article class="source-card"><h3>La fecha de descarga no es una fecha de vigencia</h3><p>Las fichas conservan sus códigos y versiones. La recopilación no afirma haber reunido todos los oficios institucionales posteriores.</p></article><article class="source-card"><h3>El ámbito forma parte del indicador</h3><p>Una ficha hospitalaria puede corresponder a un nivel, servicio o grupo de hospitales concreto. La clasificación se consulta dentro de cada ficha.</p></article>';}
function renderSources(){
 $('#source-documents').innerHTML=documents.filter(d=>d.role!=='ficha').sort((a,b)=>Number(b.role==='diseno_2027')-Number(a.role==='diseno_2027')).map(d=>`<article class="source-card"><span class="source-badge ${d.role==='base'?'':'accent'}">${esc({'diseno_2027':'DISEÑO 2027','base':'BASE DOCUMENTAL','informe':'INFORME','resumen_regional':'ANTECEDENTE REGIONAL','lineamiento':'LINEAMIENTO','referencia':'DOCUMENTO DE APOYO'}[d.role]||'FUENTE')}</span><h2>${esc(d.title)}</h2>${d.showOriginalName===false?'':`<p class="source-original-name">${esc(d.originalName)}</p>`}${d.referenceNote?`<p class="reference-note">${esc(d.referenceNote)}</p>`:''}<p>${d.pages} páginas · PDF original.</p><a class="btn ghost" href="${d.file}" target="_blank" rel="noopener">Abrir documento ${svg('arrow')}</a></article>`).join('');
 $('#source-notes').innerHTML=`<article class="source-card source-wide"><h2>Inventario de fichas de esta edición</h2><p>${all.length} fichas hospitalarias. ${all.filter(x=>x.kind==='evaluation').length} de evaluación, ${supplementalTotals(all).label}.</p><details><summary>Ver los PDF de las fichas (${documents.filter(d=>d.role==='ficha'&&all.some(item=>item.sourceId===d.id)).length})</summary><div class="document-inventory">${documents.filter(d=>d.role==='ficha'&&all.some(item=>item.sourceId===d.id)).map(d=>`<a href="${d.file}" target="_blank" rel="noopener">${esc(d.originalName)} ${svg('file')}</a>`).join('')}</div></details></article><article class="source-card source-wide"><h2>Uso de estadísticas</h2><p id="analytics-status">La medición de uso se habilitará con una configuración propia para la aplicación hospitalaria.</p></article>`;
}
function selectInstallDevice(device){const selected=['android','computer'].includes(device)?device:'iphone';$$('[data-install-device]').forEach(b=>{b.classList.toggle('active',b.dataset.installDevice===selected);b.setAttribute('aria-pressed',String(b.dataset.installDevice===selected));});$$('[data-install-panel]').forEach(p=>p.classList.toggle('hidden',p.dataset.installPanel!==selected));}
function installHelp(event){
 const opener=event?.currentTarget||document.activeElement;
 if(opener===$('#install-btn')&&isStandalone())return;
 installLastFocus=opener;
 selectInstallDevice(/Android/i.test(navigator.userAgent)?'android':/iPhone|iPad|iPod/i.test(navigator.userAgent)?'iphone':'computer');$('#install-modal').classList.remove('hidden');document.body.classList.add('modal-open');$('#install-modal .detail-panel').scrollTop=0;$('#close-install').focus();}
const installDisplayMode=window.matchMedia?.('(display-mode: standalone)');
const isStandalone=()=>installDisplayMode?.matches===true||navigator.standalone===true;
function closeInstall(){
 $('#install-modal').classList.add('hidden');
 document.body.classList.remove('modal-open');
 const opener=installLastFocus;
 installLastFocus=null;
 const visible=opener?.isConnected&&!opener.disabled&&!opener.hidden&&!opener.closest?.('[hidden],.hidden');
 (visible?opener:$('#install-btn').hidden?$('.utility-links [data-view="fuentes"]'):$('#install-btn')).focus();
}
function updateInstallButton(){
 const button=$('#native-install'),focused=document.activeElement===button;
 button.disabled=isStandalone()||installInProgress||!installPrompt;
 button.classList.toggle('hidden',button.disabled);
 if(button.disabled&&focused&&!$('#install-modal').classList.contains('hidden'))$('#close-install').focus();
}
function syncInstallState(){
 const installed=isStandalone(),button=$('#install-btn'),focused=document.activeElement===button;
 button.hidden=installed;
 button.disabled=installed;
 if(installed)installPrompt=null;
 updateInstallButton();
 if(installed&&focused)$('.utility-links [data-view="fuentes"]').focus();
}
async function requestInstall(){
 syncInstallState();if(isStandalone()||installInProgress||!installPrompt)return;
 const pending=installPrompt;installPrompt=null;installInProgress=true;updateInstallButton();
 if(!$('#install-modal').classList.contains('hidden'))$('#close-install').focus();
 $('#install-status').textContent='Siga las indicaciones del navegador.';
 try{
  const result=await pending.prompt(),choice=await(pending.userChoice||result);
  $('#install-status').textContent=choice?.outcome==='accepted'?'Solicitud aceptada. Compruebe el icono y abra la app desde ahí.':choice?.outcome==='dismissed'?'Canceló la solicitud. Puede seguir las instrucciones de abajo para agregar la app.':'La solicitud terminó. Revise el icono o siga las instrucciones de abajo.';
 }catch{$('#install-status').textContent='No se pudo completar la solicitud. Siga las instrucciones de abajo para agregar la app.';}
 finally{installInProgress=false;syncInstallState();}
}
// En una instalación limpia la página ya recibió los JSON de esta edición.
// Entregar una copia temporal al instalador antes de registrar el servicio.
// No intervenir en actualizaciones ni en la caché de una edición activa.
const INITIAL_CACHE='inicio:epss-hospitales-dripssha-20261215-r9';
function firstCopies(responses){
 if(!navigator.serviceWorker||navigator.serviceWorker.controller||!('caches' in window))return [];
 return responses.filter(r=>r.status===200&&!r.redirected).map(r=>r.clone());
}
async function offline(copies){if(!('serviceWorker'in navigator)){$('#offline-btn').disabled=true;$('#offline-status').textContent='Este navegador no permite guardar la app sin conexión.';return;}try{
  if(copies.length){
   try{
    const existing=await navigator.serviceWorker.getRegistration();
    if(!existing){
     const cache=await caches.open(INITIAL_CACHE);
     await Promise.all(copies.map(response=>cache.put(response.url,response)));
    }
   }catch{/* Sin caché temporal, el instalador obtiene su propia copia. */}
  }
  const reg=await navigator.serviceWorker.register('sw.js',{updateViaCache:'none'});
  if(reg.active)reg.update().catch(()=>{});
 }catch{
  $('#offline-status').textContent='No se pudo activar el guardado sin conexión en esta sesión.';
  if(copies.length)try{await caches.delete(INITIAL_CACHE);}catch{}
 }
}
async function cacheDocuments(){
 const btn=$('#offline-btn');
 if(btn.disabled)return;
 if(!window.EPSSOffline||!documents.length){
  $('#offline-status').textContent='Espere a que termine de cargar la aplicación antes de guardar.';
  return;
 }
 await window.EPSSOffline.saveAll(documents.map(d=>d.file));
}
function optionalStats(){
 const key='epss-hospitales:sin-estadisticas';
 const button=document.getElementById?.('stats-switch');
 const feedback=document.getElementById?.('stats-feedback');
 let disabled=false;
 try{disabled=window.localStorage?.getItem(key)==='1';}catch{}
 if(button){
  button.textContent=disabled?'Permitir estadísticas':'Desactivar estadísticas';
  button.addEventListener('click',()=>{
   try{
    window.localStorage.setItem(key,disabled?'0':'1');
    location.reload();
   }catch{if(feedback)feedback.textContent='No se pudo guardar la preferencia. Revise los permisos de almacenamiento del navegador.';}
  });
 }
 return !disabled;
}
async function analytics(){try{
 if(!optionalStats()){
  const status=$('#analytics-status');
  if(status)status.textContent='La medición de uso está desactivada por su elección en este navegador.';
  return;
 }
 if(analyticsMeasurementId)return;
 if(!analyticsSite()){
  const status=$('#analytics-status');
  if(status)status.textContent='La medición de uso está desactivada en esta dirección.';
  return;
 }
 const c=await fetch('assets/config.json').then(r=>r.json());if(!/^G-[A-Z0-9]+$/.test(c.analyticsMeasurementId||''))return;
 analyticsMeasurementId=c.analyticsMeasurementId;
 window.dataLayer=window.dataLayer||[];window.gtag=function(){window.dataLayer.push(arguments);};
 window.gtag('js',new Date());window.gtag('config',analyticsMeasurementId,{send_page_view:false,allow_google_signals:false,allow_ad_personalization_signals:false,...analyticsContext()});
 analyticsReady=true;analyticsPage();track('section_view',{section:activeView});
 const item=resolveItem(activeId);if(item)track('open_indicator',indicatorContext(item));
 const s=document.createElement('script');s.async=true;s.referrerPolicy='no-referrer';s.addEventListener('load',usage.start);s.src='https://www.googletagmanager.com/gtag/js?id='+encodeURIComponent(analyticsMeasurementId);
 s.addEventListener('error',()=>{analyticsReady=false;const status=$('#analytics-status');if(status)status.textContent='Google Analytics está configurado, pero la etiqueta no pudo cargarse en esta sesión.';});document.head.append(s);
 $('#analytics-status').textContent='Google Analytics registra las visitas y los retornos, qué fichas se abren y cuánto tiempo permanecen visibles. También mide la visibilidad de las tarjetas del catálogo y si hubo resultados de búsqueda. No se envía el texto escrito. Para reconocer los retornos se guarda la fecha de la última visita en este navegador.';
}catch{}}
document.addEventListener('epss:document-open',e=>{track('open_source',{indicator:e.detail?.indicator||activeId||'documento'});if(e.detail?.printMode)track('print_source',{indicator:e.detail?.indicator||activeId||'documento'});});
document.addEventListener('click',async e=>{
 const el=e.target.closest('button,a,[data-id]');if(!el)return;
 if(el.hasAttribute('data-feedback')){if(!el.closest('#detail-body'))el.href=feedbackHref();return;}
 if(el.dataset.installDevice){selectInstallDevice(el.dataset.installDevice);return;}
 if(el.hasAttribute('data-copy-app-link')){const link=new URL('./',location.href).href;try{await navigator.clipboard.writeText(link);toast('Enlace copiado. Ábralo en Safari o Chrome.');}catch{toast('Enlace de la app: '+link);}return;}
 if(el.dataset.favorite){toggleFavorite(el.dataset.favorite);return;}
 if(el.dataset.copyCode){try{await navigator.clipboard.writeText(el.dataset.copyCode);toast('Código '+el.dataset.copyCode+' copiado.');}catch{toast('Código: '+el.dataset.copyCode);}track('copy_cie10',{code:el.dataset.copyCode});return;}
 if(el.dataset.codeTopic){chooseCodeTopic(el.dataset.codeTopic);return;}
 if(el.hasAttribute('data-code-clear')){clearCodeSearch();return;}
 if(el.dataset.resultView){jumpSection(el.dataset.resultView);return;}
 if(el.dataset.suggest){
   const input=$(activeView==='codigos'?'#code-search':'#search');
   input.value=el.dataset.suggest;input.dispatchEvent(new Event('input',{bubbles:true}));
   input.focus({preventScroll:true});return;
 }
 if(el.hasAttribute('data-relax')){resetSearch(true);renderCatalog();$('#search').focus({preventScroll:true});return;}
 if(el.dataset.view){
   if(el.classList.contains('search-codes-link')&&$('#search').value.trim())jumpSection('codigos');
   else setView(el.dataset.view);
   return;
 }
 if(el.dataset.topic){activeTopic=el.dataset.topic;if(!isCatalog())setView('evaluacion');else renderCatalog();return;}
 if(el.dataset.open){el.focus({preventScroll:true});openFicha(el.dataset.open);return;}
 if(el.dataset.search){activeTopic='all';$('#search').value=el.dataset.search;if(isCatalog())renderCatalog();else setView('evaluacion');$('#search').focus();return;}
 if(el.dataset.detailMode){setDetailMode(el.dataset.detailMode);return;}
 if(el.hasAttribute('data-reset')){resetSearch();renderCatalog();$('#search').focus();return;}
 if(el.dataset.copy){
   const u=new URL('./',location.href);
   u.hash='ficha='+encodeURIComponent(el.dataset.copy);
   try{await navigator.clipboard.writeText(u.href);toast('Enlace de ficha copiado.');}
   catch{
     // Las apps instaladas pueden no tener barra de direcciones ni permiso de copiado.
     if(!el.isConnected)return;
     let field=$('#detail-body .copy-fallback');
     if(!field){
       field=document.createElement('input');field.type='text';field.readOnly=true;
       field.className='copy-fallback';field.setAttribute('aria-label','Enlace de la ficha para copiar');
       el.closest('.detail-actions').after(field);
     }
     field.value=u.href;field.focus();field.select();field.setSelectionRange(0,u.href.length);
     toast('Copie el enlace seleccionado.');
   }
   return;
 }
 if(el.dataset.pdf){track('open_source',{indicator:el.dataset.pdf});return;}
 if(el.dataset.id&&!e.target.closest('button,a')){
   el.querySelector('.card-title-button')?.focus({preventScroll:true});openFicha(el.dataset.id);
 }
});
$('#hospital-filter').addEventListener('change',()=>{activeHospital=$('#hospital-filter').value;renderCatalog();});$('#search').addEventListener('input',renderCatalog);$('#sort-filter').addEventListener('change',renderCatalog);$('#code-search').addEventListener('input',onCodeSearch);$('#close-detail').addEventListener('click',()=>closeDetail());$('#detail-modal').addEventListener('click',e=>{if(e.target.id==='detail-modal')closeDetail();});$('#install-btn').addEventListener('click',installHelp);$('#install-help-btn').addEventListener('click',installHelp);$('#close-install').addEventListener('click',closeInstall);$('#install-modal').addEventListener('click',e=>{if(e.target.id==='install-modal')closeInstall();});$('#offline-btn').addEventListener('click',cacheDocuments);
window.addEventListener('hashchange',useHash);window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();if(!isStandalone())installPrompt=e;syncInstallState();});window.addEventListener('appinstalled',()=>{installPrompt=null;syncInstallState();});$('#native-install').addEventListener('click',requestInstall);
if(installDisplayMode?.addEventListener)installDisplayMode.addEventListener('change',syncInstallState);else installDisplayMode?.addListener?.(syncInstallState);
window.addEventListener('pageshow',syncInstallState);document.addEventListener('visibilitychange',syncInstallState);syncInstallState();
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(!$('#install-modal').classList.contains('hidden'))closeInstall();else if(activeId)closeDetail();}if(e.key==='/'&&!e.target.matches('input,textarea,select')&&!document.body.classList.contains('modal-open')){e.preventDefault();if(!isCatalog())setView('evaluacion');$('#search').focus();}if(e.key==='Tab'&&document.body.classList.contains('modal-open')){const modal=!$('#install-modal').classList.contains('hidden')?$('#install-modal'):$('#detail-modal'),n=[...modal.querySelectorAll('button,a[href],input,select,summary,[tabindex="0"]')].filter(el=>!el.hidden&&!el.disabled&&el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden');if(!n.length)return;if(!modal.contains(document.activeElement)){e.preventDefault();n[0].focus();return;}if(e.shiftKey&&document.activeElement===n[0]){e.preventDefault();n.at(-1).focus();}else if(!e.shiftKey&&document.activeElement===n.at(-1)){e.preventDefault();n[0].focus();}}});
async function init(){fillIcons();try{const response=await fetch('assets/catalogo.json?v=20261215-r9',{cache:'no-cache'});if(!response.ok)throw Error('No se pudo cargar el catálogo.');const copies=firstCopies([response]);const c=await response.json();all=c.items;archived=c.archivedItems||[];categories=c.categories;documents=c.documents;window.EPSSDocumentViewer?.setCatalog?.(documents);docById=new Map(documents.map(d=>[d.id,d]));restoreBookmarks();codeEntries=all.flatMap(item=>(item.cie10||[]).map(e=>({...e,itemId:item.id,itemCode:item.code||'',itemTitle:item.title,categoryId:item.categoryId})));initTotals();enableSearch();renderTopics();renderFavorites();renderCodes();renderChanges();renderSources();useHash();offline(copies);analytics();}catch(e){$('#cards').innerHTML=`<div class="empty-state"><h2>No se pudo abrir el catálogo</h2><p>Revise la conexión y vuelva a intentarlo. Los archivos guardados se conservan.</p><button class="btn" id="retry-catalog" type="button">Reintentar</button></div>`;$('#retry-catalog')?.addEventListener('click',()=>location.reload());$('#catalog-status').innerHTML=`${svg('info')}<div>El contenido no está disponible en esta sesión. Vuelva a cargar la app.</div>`;}}
init();
