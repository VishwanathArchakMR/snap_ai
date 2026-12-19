import test from 'node:test';import assert from 'node:assert/strict';import {createStore} from '../src/accounts.mjs';
test('workspace search reads only owner data and deletion removes copied evidence',()=>{
 const a=createStore(),u=a.register('alice','password-test-123456').id,v=a.register('bobby','password-test-123456').id;
 const x=a.assistant, note=x.execute(u,x.plan('Note: secret algebra revision')).results[0].evidence;
 assert.equal(x.execute(v,x.plan('Search workspace: algebra')).results[0].status,'no_match');
 assert.equal(x.execute(u,x.plan('Search workspace: algebra')).results[0].evidence.notes[0].id,note.id);
 x.change(u,'delete-note',{id:note.id});assert.ok(!JSON.stringify(x.snapshot(u)).includes('secret algebra revision'));
});
