const $ = selector => document.querySelector(selector);
const people = JSON.parse($('#places').textContent);
const svg = $('svg');
const frame = $('#frame');
const matches = $('#matches');
const regions = [...document.querySelectorAll('[data-region]')];
const fold = str => str.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const buttons = [...document.querySelectorAll('[data-action]')];
let region = 'eu', zoom = 1, x = 450, y = 300, filtered = people, selected = null;
let drag;
function el(tag, text, parent) {
  const node = document.createElement(tag);
  node.textContent = text;
  parent.append(node);
  return node;
}
function showList(rows) {
  matches.replaceChildren();
  const groups = new Map();
  for (const row of rows) {
    const key = row.place || 'Birthplace unknown';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  $('#count').textContent = rows.length + (rows.length === 1 ? ' person' : ' people');
  $('#reset').hidden = !selected;
  if (!rows.length) el('p', 'No matches here. Try another region or clear the search.', matches);
  for (const [place, group] of [...groups].sort((a,b) => b[1].length-a[1].length || a[0].localeCompare(b[0]))) {
    const block = el('section','',matches);
    const heading = el('h3','',block);
    if (region === 'none') heading.textContent = place;
    else {
      const jump = el('button',place,heading);
      jump.title = 'Locate this place';
      jump.onclick = () => {
        selected = group;
        zoom = Math.max(zoom, 3);
        x = group[0].x; y = group[0].y;
        render();
        if (innerWidth < 760) frame.scrollIntoView({block:'center'});
      };
    }
    el('small',group.length,heading);
    for (const person of group.sort((a,b)=> a.name.localeCompare(b.name))) {
      const link = el('a',person.name,block);
      link.href = '../family-tree.html#p'+person.id;
      el('span',person.year || '—',link);
    }
  }
  matches.scrollTop = 0;
}
function paint() {
  const w=900/zoom, h=600/zoom;
  x=Math.max(w/2,Math.min(900-w/2,x));
  y=Math.max(h/2,Math.min(600-h/2,y));
  svg.setAttribute('viewBox',[x-w/2,y-h/2,w,h].join(' '));
  const scale=frame.clientWidth/w;
  svg.querySelectorAll('text').forEach(label=>label.style.display=zoom>2?'none':'');
  const pins=$('#pins');
  pins.replaceChildren();
  buttons[0].disabled=zoom===1;
  buttons[1].disabled=zoom>=64;
  const clusters=[];
  for (const person of filtered) {
    if(person.region!==region || region==='none') continue;
    const near=clusters.find(p=>Math.hypot(person.x-p.x,person.y-p.y)*scale < 38);
    if(near) near.rows.push(person);
    else clusters.push({x:person.x,y:person.y,rows:[person]});
  }
  for(const pin of clusters) {
    const {rows}=pin;
    const b=el('button',rows.length,pins);
    b.style.left=((pin.x-x)/w*100+50)+'%';
    b.style.top=((pin.y-y)/h*100+50)+'%';
    if(Math.abs(pin.x-x)>w/2 || Math.abs(pin.y-y)>h/2) b.hidden=true;
    b.title=[...new Set(rows.map(r=>r.place))].join(' · ');
    b.setAttribute('aria-label',b.title+', '+rows.length+(rows.length===1?' person':' people'));
    b.classList.toggle('area',rows.every(r=>r.area));
    b.classList.toggle('active',!!selected && rows.some(p=>selected.includes(p)));
    b.onclick=()=>{
      selected=rows;
      x=pin.x; y=pin.y;
      zoom=Math.min(64,zoom*2);
      render();
      if(innerWidth<760) $('#directory').scrollIntoView({block:'start'});
    };
  }
}
function render() {
  regions.forEach(b=>{
    const r=b.dataset.region;
    b.setAttribute('aria-pressed',r===region);
    b.querySelector('span').textContent=filtered.filter(d=>d.region===r).length;
  });
  $('#cartography').hidden=region==='none';
  $('#body').classList.toggle('unknown',region==='none');
  $('#na').style.display=region==='na'?'':'none';
  $('#eu').style.display=region==='eu'?'':'none';
  showList(selected || filtered.filter(d=>d.region===region));
  if(region!=='none') paint();
}
function reset() {selected=null; zoom=1; x=450; y=300; render();}
regions.forEach(b=> b.onclick=()=>{region=b.dataset.region;reset();});
$('#reset').onclick=reset;
$('#search').oninput=e=>{
  const terms=fold(e.target.value.trim()).split(/\s+/);
  filtered=people.filter(p=>terms.every(t=>fold([p.name,p.place,p.year].join(' ')).includes(t)));
  if(filtered.length && !filtered.some(p=>p.region===region)) region=filtered[0].region;
  reset();
};
buttons[0].onclick=()=>{zoom=Math.max(1,zoom/2);paint();};
buttons[1].onclick=()=>{zoom=Math.min(64,zoom*2);paint();};
buttons[2].onclick=reset;
frame.onpointerdown=e=>{
  if(e.target.closest('button') || zoom===1) return;
  frame.setPointerCapture(e.pointerId);
  drag={x,y,startX:e.clientX,startY:e.clientY};
};
frame.onpointermove=e=>{
  if(!drag) return;
  const unit=900/(frame.clientWidth*zoom);
  x=drag.x-(e.clientX-drag.startX)*unit;
  y=drag.y-(e.clientY-drag.startY)*unit;
  paint();
};
frame.onlostpointercapture=()=>drag=null;
frame.onkeydown=e=>{
  const dir={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
  if(!dir) return;
  e.preventDefault(); x+=dir[0]*120/zoom; y+=dir[1]*120/zoom; paint();
};
new ResizeObserver(()=>{if(region!=='none')paint();}).observe(frame);
render();
