import test from 'node:test';import assert from 'node:assert/strict';import {rank,terms} from '../src/retrieval.mjs';
const chunk=(id,text)=>({documentId:id,title:id,startLine:1,endLine:1,offset:0,text});
test('BM25 ranks compact relevant evidence and abstains on unrelated terms',()=>{const rows=[chunk('a','TCP reliable delivery'),chunk('b','TCP reliable '+('unrelated filler '.repeat(70))),chunk('c','astronomy')];assert.equal(rank(rows,'TCP reliable')[0].documentId,'a');assert.equal(rank(rows,'quantum astronomy').length,0);});
test('Unicode terms keep combining marks and normalize equivalent spellings',()=>{assert.deepEqual(terms('Cafe\u0301'),terms('Café'));assert.ok(terms('ಕನ್ನಡ').length);});
