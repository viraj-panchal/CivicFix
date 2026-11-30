import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';

// Exercise the actual SQL predicates against an in-memory SQLite database.
const source = readFileSync(new URL('../api/civic.js', import.meta.url),'utf8');
const sql = prefix => {
  const match = [...source.matchAll(/(['"])(.*?)\1/g)].find(m=>m[2].startsWith(prefix));
  assert.ok(match, prefix); return match[2];
};
function fixture() {
  const db = new DatabaseSync(':memory:');
  db.exec("CREATE TABLE reports(id TEXT PRIMARY KEY, owner INTEGER, status TEXT, rating INTEGER, feedback TEXT, feedbackDate TEXT); INSERT INTO reports VALUES ('a',1,'Pending',NULL,NULL,NULL),('b',2,'Resolved',NULL,NULL,NULL)");
  return db;
}
test('citizen can delete own complaint but not another citizen complaint',()=>{
  const db=fixture(); const del=db.prepare(sql('DELETE FROM reports WHERE id='));
  assert.equal(del.run('b',1,0).changes,0); assert.equal(del.run('a',1,0).changes,1); db.close();
});
test('administrator can delete any complaint',()=>{
  const db=fixture(); assert.equal(db.prepare(sql('DELETE FROM reports WHERE id=')).run('b',3,1).changes,1); db.close();
});
test('feedback requires ownership, resolved status and no previous rating',()=>{
  const db=fixture(); const feedback=db.prepare(sql('UPDATE reports SET rating='));
  assert.equal(feedback.run(5,'Good','a',1).changes,0); assert.equal(feedback.run(5,'Good','b',1).changes,0);
  assert.equal(feedback.run(5,'Good','b',2).changes,1); assert.equal(feedback.run(4,'Again','b',2).changes,0); db.close();
});
