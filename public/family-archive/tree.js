const search = document.querySelector('#search');
const people = [...document.querySelectorAll('#people .card')];
const normalize = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const records = people.map(card => normalize(card.dataset.search));

function filterProfiles() {
  const value = normalize(search.value.trim());
  const terms = value.split(/\s+/);
  let matches = 0;
  people.forEach((card, i) => {
    const match = /^#\d+$/.test(value)
      ? card.hash === '#p' + value.slice(1)
      : terms.every(term => records[i].includes(term));
    card.hidden = !match;
    if (match) matches++;
  });
  document.querySelector('#count').textContent = matches
    ? matches + (matches === 1 ? ' profile' : ' profiles')
    : 'No matches. Try a surname or a different spelling.';
}

const zoom = document.querySelector('#zoom');
const chart = document.querySelector('#branches svg');
function resizeChart() {
  chart.style.width = zoom.value + '%';
  document.querySelector('output').value = zoom.value + '%';
}

function followLink() {
  const target = document.getElementById(location.hash.slice(1));
  if (!target) return;
  if (target.matches('article')) target.focus({ preventScroll: true });
  target.scrollIntoView({ block: 'start' });
}

search.addEventListener('input', filterProfiles);
zoom.addEventListener('input', resizeChart);
window.addEventListener('hashchange', followLink);
filterProfiles();
resizeChart();
followLink();
