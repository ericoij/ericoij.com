'use strict';

const normalize = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const ref = s => /^@([^@\s]+)@$/.exec(s)?.[1];
const values = (node, tag) => node?.items.filter(v => v.tag === tag) || [];
const first = (node, tag) => values(node, tag)[0]?.value || '';
const join = (...parts) => parts.filter(Boolean).join(' · ');

function parseTree(text) {
  if (text.length > 5_000_000) throw Error('Use a GEDCOM file under 5 MB.');
  const roots = new Map(), stack = [], people = new Map();
  for (const line of text.replace(/^\uFEFF/, '').split(/\r\n?|\n/)) {
    const m = /^(\d+) +(?:@([^@\s]+)@ +)?(\w+)(?: +(.*))?$/.exec(line.trim());
    if (!m) continue;
    const [, level, id, tag, value = ''] = m;
    const n = Number(level);
    if (n > 16 || n > stack.length) continue;
    stack.length = n;
    const item = {id, tag, value, items: []};
    const parent = stack[n-1];
    if (!n && id && !roots.has(id)) roots.set(id, item);
    if (parent) {
      if (tag === 'CONT' || tag === 'CONC') parent.value += (tag === 'CONT' ? '\n' : '') + value;
      else parent.items.push(item);
    }
    stack.push(item);
  }
  function event(item, tag) {
    const e = values(item, tag)[0];
    return join(first(e, 'DATE'), first(e, 'PLAC'));
  }
  function notes(item) {
    return values(item, 'NOTE').map(v => roots.get(ref(v.value))?.value || v.value);
  }
  for (const item of roots.values()) {
    if (item.tag !== 'INDI') continue;
    const names = ['NAME','_AKA','ALIA'].flatMap(tag => values(item,tag))
      .map(v => (first(roots.get(ref(v.value)), 'NAME') || v.value).replaceAll('/', '').trim()).filter(Boolean);
    const born = event(item, 'BIRT'), died = event(item, 'DEAT');
    const sources = values(item, 'SOUR').map(s => {
      const source = roots.get(ref(s.value));
      return [join(first(source,'TITL') || s.value, first(s,'PAGE')), ...notes(source), ...notes(s)];
    });
    const info = notes(item);
    people.set(item.id, {id:item.id, name:names[0] || 'Name unknown', names, born, died, sources,
      info, edges:new Map(), search:normalize([...names, born, died, ...info].join(' '))});
  }
  if (!people.size || people.size > 2500) throw Error('Choose a GEDCOM with 1 to 2,500 individual records.');
  function pair(a,b,role,back,step,association=false) {
    if (!people.has(a) || !people.has(b) || a === b) return;
    for (const [from,to,label,delta] of [[a,b,role,step],[b,a,back,-step]]) {
      const edges = people.get(from).edges;
      if (!edges.has(to)) edges.set(to,{to,label,delta,association});
    }
  }
  for (const f of roots.values()) {
    if (f.tag !== 'FAM') continue;
    const adults = ['HUSB','WIFE'].flatMap(tag => values(f,tag).map(v => ref(v.value)));
    const children = values(f,'CHIL').map(v => ref(v.value));
    pair(adults[0],adults[1],'Partner','Partner',0);
    const disputed = notes(f).some(s => /^Disputed parentage/i.test(s));
    for (const a of adults) for (const b of children) {
      pair(a,b,disputed?'Disputed child':'Child',disputed?'Disputed parent':'Parent',1,disputed);
    }
  }
  for (const id of people.keys()) {
    for (const a of values(roots.get(id),'ASSO')) {
      const role = first(a,'RELA') || 'Associated';
      pair(id,ref(a.value),role,role,0,true);
    }
  }
  return people;
}

// Breadth-first traversal keeps repeated ancestors and cycles from duplicating cards.
function walk(tree, root, view) {
  const found = new Map();
  function component(start, group) {
    const queue = [start];
    found.set(start,{column:0,group});
    for (let i=0; i<queue.length; i++) {
      const id = queue[i], current = found.get(id);
      for (const e of tree.get(id).edges.values()) {
        if (found.has(e.to)) continue;
        if (view === 'parents' && e.delta !== -1) continue;
        if (view === 'children' && e.delta !== 1) continue;
        if (view === 'close' && id !== root &&
          !(current.column === -1 && e.delta === 1) && !(current.column === 1 && e.delta === -1)) continue;
        found.set(e.to,{column:current.column+e.delta,group,via:id,label:e.label});
        queue.push(e.to);
      }
    }
  }
  component(root,0);
  let group=0;
  if (view === 'all') for (const id of tree.keys()) if (!found.has(id)) component(id,++group);
  return found;
}

function positions(found) {
  const rows = new Map();
  let top=20, bottom=20, group=0, width=0;
  const min = Math.min(...Array.from(found.values(), p=>p.column));
  for (const p of found.values()) {
    if (p.group !== group) { rows.clear(); top=bottom+40; group=p.group; }
    p.x=36+(p.column-min)*294;
    p.y=rows.get(p.column) || top;
    rows.set(p.column,p.y+108);
    bottom=Math.max(bottom,p.y+104);
    width=Math.max(width,p.x+250);
  }
  return {width,height:bottom};
}

if (typeof module !== 'undefined') module.exports={parseTree,walk,positions};
if (typeof document !== 'undefined') start();

function start() {
  const $ = id => document.getElementById(id);
  const canvas=$('canvas'), map=$('map'), detail=$('detail');
  let tree, root, origin, found, size, privateMode=false, view='close', scale=1, request=0;
  function add(parent,tag,text) {
    const el=document.createElement(tag);
    el.textContent=text;
    parent.append(el);
    return el;
  }
  function select(id) {
    root=id;
    $('find').value='';
    $('matches').replaceChildren();
    draw();
  }
  function personButton(parent,p,label) {
    const button=add(parent,'button',label);
    button.onclick=()=>select(p.id);
    return button;
  }
  function showRecord(p) {
    detail.replaceChildren();
    detail.scrollTop=0;
    add(detail,'small',privateMode?'Local record':'Public record');
    add(detail,'h2',p.name);
    for (const name of p.names.slice(1)) add(detail,'p',name);
    if (p.born) add(detail,'p','Born · '+p.born);
    if (p.died) add(detail,'p','Died · '+p.died);
    if (!privateMode) add(detail,'a','View full profile →').href='/family-tree.html#p'+p.id.slice(1);
    if (p.edges.size) add(detail,'h4','Connections');
    for (const e of p.edges.values()) {
      const other=tree.get(e.to);
      personButton(detail,other,e.label+' · '+other.name);
    }
    function evidence(s) {
      if (/^https?:\/\/[^\s]+$/i.test(s)) {
        const link=add(detail,'a',s);
        link.href=s; link.target='_blank'; link.rel='noopener noreferrer';
      } else add(detail,'p',s);
    }
    if (p.info.length) add(detail,'h4','Notes');
    p.info.forEach(evidence);
    if (p.sources.length) add(detail,'h4','Sources');
    p.sources.flat().forEach(evidence);
    personButton(detail,tree.get(origin),'Return to '+tree.get(origin).name);
  }
  function zoom(next,focus=true) {
    if (!size) return;
    const x=(canvas.scrollLeft+canvas.clientWidth/2)/scale;
    const y=(canvas.scrollTop+canvas.clientHeight/2)/scale;
    scale=Math.max(.001,Math.min(2,next));
    $('scale').textContent=+(scale*100).toFixed(1)+'%';
    map.style.transform='scale('+scale+')';
    const w=size.width*scale, h=size.height*scale;
    Object.assign($('stage').style,{width:w+'px',height:h+'px',margin:'auto'});
    const p=found.get(root);
    canvas.scrollLeft=(focus?p.x+104:x)*scale-canvas.clientWidth/2;
    canvas.scrollTop=(focus?p.y+42:y)*scale-canvas.clientHeight/2;
  }
  function draw() {
    if (!tree) return;
    const p=tree.get(root);
    found=walk(tree,root,view);
    size=positions(found);
    const path=walk(tree,origin,'connected');
    const steps=[];
    for (let id=root; path.get(id)?.via; id=path.get(id).via)
      steps.unshift(path.get(id).label+' · '+tree.get(id).name);
    $('trail').textContent=found.size+' shown   /   '+(path.has(root)?[tree.get(origin).name,...steps].join(' → '):p.name+' · No known path to the starting person');
    map.replaceChildren();
    map.style.width=size.width+'px'; map.style.height=size.height+'px';
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('width',size.width); svg.setAttribute('height',size.height);
    map.append(svg);
    for (const [id,pos] of found) {
      const person=tree.get(id);
      const b=personButton(map,person,'');
      b.className='person';
      b.style.left=pos.x+'px'; b.style.top=pos.y+'px';
      b.setAttribute('aria-pressed',String(root===id));
      b.title=person.name;
      add(b,'b',person.name);
      const years=[person.born,person.died].map(s=>s.match(/\b\d{4}\b/)?.[0]||'').join('–');
      add(b,'span',join(pos.label || (id===root?'Selected':'Separate branch'),years==='–'?'':years));
      for (const e of person.edges.values()) {
        if (id>=e.to || !found.has(e.to)) continue;
        const other=found.get(e.to);
        const a=pos.x<=other.x?pos:other, z=a===pos?other:pos;
        const x=a.x+208, y=a.y+42, end=z.x===a.x?x:z.x, ey=z.y+42;
        const curve=document.createElementNS(svg.namespaceURI,'path');
        curve.setAttribute('d','M'+x+' '+y+' C'+(x+40)+' '+y+' '+(end+(end===x?40:-40))+' '+ey+' '+end+' '+ey);
        curve.setAttribute('stroke',e.association?'#99472d':'#58745f');
        curve.setAttribute('stroke-width','2'); curve.setAttribute('fill','none');
        if (e.association) curve.setAttribute('stroke-dasharray','5 4');
        svg.append(curve);
      }
    }
    showRecord(p);
    zoom(view==='close'?Math.min(1,Math.max(.72,canvas.clientWidth/size.width)):1);
  }
  function reset() {
    tree=found=size=root=origin=null; privateMode=false;
    $('stage').style.width='0px';
    $('stage').style.height='0px';
    for (const id of ['detail','map','matches','trail','error','mode']) $(id).replaceChildren();
    $('find').value='';
    $('file').value='';
    $('private').hidden=true;
    $('views').querySelector('button').click();
  }
  function use(data,local) {
    reset();
    tree=data; privateMode=local;
    $('private').hidden=!local;
    $('mode').textContent=(local?'Private file':'Public archive')+' · '+tree.size+' people';
    origin=local?([...tree.values()].find(p=>/^eric .*oij$/i.test(p.name))?.id || tree.keys().next().value):(tree.has('I58')?'I58':tree.keys().next().value);
    select(origin);
  }
  async function loadPublic() {
    const token=++request;
    reset();
    try {
      const response=await fetch('/family-archive/oij.ged');
      if (!response.ok) throw Error();
      const data=parseTree(await response.text());
      if (token===request) use(data,false);
    } catch {
      if (token===request) $('error').textContent='The public tree could not load. Reload the page or open a local file.';
    }
  }
  $('clear').onclick=loadPublic;
  $('open').onclick=()=>$('file').click();
  $('file').onchange=async event=>{
    const file=event.target.files[0];
    if (!file) return;
    const token=++request;
    try {
      if (file.size>5_000_000) throw Error('Use a GEDCOM file under 5 MB.');
      const data=parseTree(await file.text());
      if (token===request) use(data,true);
    } catch {
      if (token===request) $('error').textContent='Could not open this file. Choose a UTF-8 GEDCOM up to 5 MB and 2,500 people.';
    } finally { $('file').value=''; }
  };
  $('find').oninput=()=>{
    const terms=normalize($('find').value.trim()).split(/\s+/);
    const list=$('matches');
    list.replaceChildren();
    if (!tree || !terms[0]) return;
    for (const p of tree.values()) if (terms.every(term=>p.search.includes(term)))
      personButton(list,p,join(p.name,p.born));
    if (!list.childElementCount) add(list,'p','No matching records');
  };
  for (const b of $('views').children) b.onclick=()=>{
    view=b.dataset.view;
    for (const option of $('views').children) option.setAttribute('aria-pressed',String(option===b));
    draw();
  };
  $('plus').onclick=()=>zoom(scale*1.3,false);
  $('minus').onclick=()=>zoom(scale/1.3,false);
  $('fit').onclick=()=>size && zoom(Math.min(canvas.clientWidth/size.width,canvas.clientHeight/size.height,1));
  $('center').onclick=()=>zoom(1);
  let drag;
  canvas.onpointerdown=e=>{
    if (e.pointerType!=='mouse' || e.button || e.target.closest('button')) return;
    canvas.setPointerCapture(e.pointerId);
    drag=[e.clientX+canvas.scrollLeft,e.clientY+canvas.scrollTop];
  };
  canvas.onpointermove=e=>{
    if (!drag) return;
    canvas.scrollLeft=drag[0]-e.clientX; canvas.scrollTop=drag[1]-e.clientY;
  };
  canvas.onlostpointercapture=()=>{ drag=null; };
  window.addEventListener('pagehide',()=>{ request++; reset(); });
  window.addEventListener('pageshow',e=>{ if(e.persisted) loadPublic(); });
  loadPublic();
}
