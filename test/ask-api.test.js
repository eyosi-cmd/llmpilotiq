import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import handler from '../api/ask.js';
const host = 'llmpilotiq.vercel.app';
const fakeAccount = 'a'.repeat(32);
const req = {method:'POST',headers:{host,origin:`https://${host}`,'content-type':'application/json'},body:{prompt:'Test about the sample lab'}};
function sink() {
  return Object.assign(new EventEmitter(), {writableEnded:false, code:null, payload:null, headers:{}, setHeader(k,v){this.headers[k]=v;},status(code){this.code=code;return this;},json(payload){this.payload=payload;this.writableEnded=true;return this;}});
}
async function call(input=req) { const res=sink(); await handler(input,res); return res; }
const fixture = (code, body) => new Response(JSON.stringify(body),{status:code});
function setup(t, fetcher) {
  const env = {CLOUDFLARE_ACCOUNT_ID:fakeAccount,CLOUDFLARE_WORKERS_AI_TOKEN:'test-secret',CLOUDFLARE_WORKERS_FREE_CONFIRMED:'1'};
  const prior = Object.fromEntries(Object.keys(env).map((key)=>[key,process.env[key]]));
  Object.assign(process.env,env);
  t.after(()=>{for(const [key,value] of Object.entries(prior)) {if(value!==undefined) process.env[key]=value;else delete process.env[key];}});
  return t.mock.method(globalThis,'fetch',fetcher);
}
test('missing free verification and invalid requests never reach the provider',async(t)=>{
  const spy=setup(t,()=>{throw new Error('not expected');});
  const status=await call({method:'GET'}); assert.deepEqual(status.payload,{ready:true}); assert.equal(status.headers['Cache-Control'],'no-store');
  assert.equal((await call({...req,headers:{...req.headers,origin:'https://not-allowed.invalid'}})).code,403);
  assert.equal((await call({...req,body:{...req.body,model:'injected'}})).code,400);
  assert.equal((await call({...req,body:{prompt:'a'.repeat(1801)}})).code,400);
  delete process.env.CLOUDFLARE_WORKERS_FREE_CONFIRMED;
  assert.deepEqual((await call({method:'GET'})).payload,{ready:false});
  assert.deepEqual((await call()).payload,{reason:'setup'});
  assert.equal(spy.mock.callCount(),0);
});
test('one configured, zero-retention model only and key stays server-side',async(t)=>{
  let requestedModel;
  const spy=setup(t,async(url,opts)=>{
    assert.equal(url,`https://api.cloudflare.com/client/v4/accounts/${fakeAccount}/ai/v1/chat/completions`);
    assert.equal(opts.headers.Authorization,'Bearer test-secret');
    const body=JSON.parse(opts.body);
    requestedModel=body.model;
    assert.equal(requestedModel,'@cf/google/gemma-4-26b-a4b-it');
    assert.equal(body.store,false); assert.equal(body.stream,false); assert.equal(body.max_completion_tokens,640);
    assert.deepEqual(body.chat_template_kwargs,{enable_thinking:false});
    assert.equal(body.messages[0].role,'system'); assert.deepEqual(body.messages[1],{role:'user',content:req.body.prompt});
    assert.equal(body.tools,undefined); assert.equal(body.models,undefined);
    return fixture(200,{choices:[{message:{content:'  Compare the same prompts.  '},finish_reason:'stop'}]});
  });
  const res=await call(); assert.equal(res.code,200); assert.equal(res.payload.text,'Compare the same prompts.'); assert.equal(spy.mock.callCount(),1);
  assert.equal(res.payload.model,requestedModel);
  assert(Number.isFinite(res.payload.ms) && res.payload.ms >= 0);
  assert(!JSON.stringify(res).includes('test-secret'));
});
for(const [status,data,expected] of [
 [429,{errors:[{code:3036}]},'rate'], [429,{errors:[{code:3040}]},'busy'], [429,{},'rate'],
 [403,{},'setup'],[408,{errors:[{code:3007}]},'timeout'],[500,{},'unavailable'],
 [200,{choices:[{finish_reason:'length',message:{content:'partial'}}]},'empty'],
 [200,{choices:[{finish_reason:'stop',message:{content:' '}}]},'empty'],
 [200,{choices:[{finish_reason:'content_filter'}]},'blocked'],
]) test(`normalizes ${expected} (${status}) with no retry`,async(t)=>{
  const spy=setup(t,async()=>fixture(status,data)); assert.deepEqual((await call()).payload,{reason:expected}); assert.equal(spy.mock.callCount(),1);
});
test('cancel aborts the only upstream request',async(t)=>{
  const spy=setup(t,(_,opts)=>new Promise((_,reject)=>opts.signal.addEventListener('abort',()=>reject(opts.signal.reason),{once:true})));
  const res=sink(); const pending=handler(req,res); res.emit('close'); await pending;
  assert.equal(res.payload,null); assert.equal(spy.mock.callCount(),1);
});

test('reply elapsed time comes from the monotonic clock across provider work', async (t) => {
  let now = 8000;
  t.mock.method(performance, 'now', () => now);
  const fetcher = setup(t, async () => {
    now += 620.5;
    return { ok: true, json: async () => {
      now += 190.25;
      return { choices: [{ message: { content: 'Benchmark on your own hardware.' }, finish_reason: 'stop' }] };
    } };
  });
  const first = await call();
  assert.equal(first.code, 200);
  assert.equal(first.payload.ms, 810.75);
  fetcher.mock.mockImplementation(async () => {
    now += 125.25;
    return fixture(200, { choices: [{ message: { content: 'Measure complete replies.' }, finish_reason: 'stop' }] });
  });
  const second = await call();
  assert.equal(second.code, 200);
  assert.equal(second.payload.ms, 125.25);
});
