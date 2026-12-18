import test from 'node:test';
import assert from 'node:assert/strict';
import {createAccess} from '../src/access.mjs';
const passcode='test-access-code-abcdefghijkl';
test('bad login throttling, expiring session, and rolling quota',()=>{
 let time=100000;const a=createAccess({passcode,now:()=>time,ttl:5000,hourlyLimit:2});
 for(let i=0;i<5;i++)assert.equal(a.login('wrong').status,401);
 assert.equal(a.login(passcode).status,429);time+=60001;
 const login=a.login(passcode);assert.equal(login.status,200);const cookie='snap_session='+login.id;
 assert.ok(a.session(cookie));assert.equal(a.charge(),true);assert.equal(a.charge(),true);assert.equal(a.charge(),false);
 time+=5000;assert.equal(a.session(cookie),null);time+=3600000;assert.equal(a.charge(),true);
});
