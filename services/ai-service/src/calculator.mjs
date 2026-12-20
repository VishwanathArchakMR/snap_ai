// Restricted arithmetic grammar; never executes code.
export function calculate(input){
 if(typeof input!=='string'||input.length>200||!input.trim())throw Error('Enter a short expression.');
 const tokens=input.match(/\d+(?:\.\d+)?|[()+*/-]|\s+/g)||[];
 if(tokens.join('')!==input)throw Error('Use decimal numbers, +, -, *, / and parentheses.');
 const ts=tokens.filter(x=>!/^\s+$/.test(x));if(ts.length>100)throw Error('Expression too complex.');
 let i=0;
 const checked=n=>{if(!Number.isFinite(n)||Math.abs(n)>1e15)throw Error('Result out of range or division by zero.');return n;};
 function atom(d){if(d>20)throw Error('Too deeply nested.');const t=ts[i++];if(t==='-'||t==='+')return checked((t==='-'?-1:1)*atom(d+1));if(t==='('){const n=expr(d+1);if(ts[i++]!==')')throw Error('Missing closing parenthesis.');return n;}if(typeof t!=='string'||!/^\d+(?:\.\d+)?$/.test(t))throw Error('Expected number.');return checked(Number(t));}
 function term(d){let n=atom(d);while(ts[i]==='*'||ts[i]==='/'){const op=ts[i++],v=atom(d);n=checked(op==='*'?n*v:n/v);}return n;}
 function expr(d){let n=term(d);while(ts[i]==='+'||ts[i]==='-'){const op=ts[i++],v=term(d);n=checked(op==='+'?n+v:n-v);}return n;}
 const result=expr(0);if(i!==ts.length)throw Error('Unexpected token.');return result;
}
