const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {parseTree, walk, positions} = require('../public/family-archive/explorer.js');

test('every public GEDCOM record has a profile, and the Lungstorp association is tentative', () => {
  const read = name => fs.readFileSync(path.join(__dirname, '../public', name), 'utf8');
  const people = parseTree(read('family-archive/oij.ged'));
  const html = read('family-tree.html');
  const ids = new Set([...html.matchAll(/<article [^>]*id="p([^"]+)"/g)].map(m => 'I'+m[1]));
  assert.deepEqual(new Set(people.keys()), ids);
  assert.equal(people.get('I58').edges.get('I116').label, 'Disputed parent');
  const ancestors = walk(people, 'I58', 'parents');
  const close = walk(people, 'I58', 'close');
  for (const id of ['ILS1','ILS2','ILS3','ILS4']) {
    assert.ok(close.has(id));
    assert.ok(!ancestors.has(id));
    assert.ok(people.get(id).sources.length);
  }
  const all = walk(people, 'I58', 'all');
  positions(all);
  assert.equal(new Set([...all.values()].map(p => p.x+','+p.y)).size, people.size);
});

test('cycles, repeated references, aliases and disconnected people', () => {
  const tree = parseTree([
    '0 @A@ INDI','1 NAME Test /One/','1 NAME Test /Alias/','1 ASSO @D@','2 RELA Sibling',
    '0 @B@ INDI','1 NAME Two','0 @C@ INDI','1 NAME Three','0 @D@ INDI','1 NAME Four',
    '0 @F@ FAM','1 HUSB @A@','1 CHIL @B@','1 CHIL @B@','1 CHIL @Missing@',
    '0 @G@ FAM','1 HUSB @B@','1 CHIL @A@','0 TRLR'
  ].join('\n'));
  assert.match(tree.get('A').search,/alias/);
  assert.equal(tree.get('D').edges.get('A').label,'Sibling');
  assert.equal(walk(tree,'A','parents').size,1);
  assert.equal(walk(tree,'A','children').size,2);
  assert.equal(walk(tree,'A','all').size,4);
  assert.throws(() => parseTree('no records'));
});
