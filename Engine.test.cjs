const assert = require('node:assert/strict');
const {test} = require('node:test');
const engine = require('./Engine.js');
const allKeys=['cars','highschool','college','work','orders','payment','security','random'];
const modeKey='GMAIL_PRIORITY_BOT_MODE';
const sinceKey='GMAIL_PRIORITY_BOT_LIVE_SINCE_MS';
const cursorKey='GMAIL_PRIORITY_BOT_CURSOR';
function fake(opts={}){
  const defaults={id:'a',threadId:'t',internalDate:String(Date.now()-2*86400000),labelIds:['INBOX','UNREAD'],payload:{
    mimeType:'text/plain',headers:[
      {name:'From',value:'Tester <person@example.com>'},{name:'Subject',value:'Synthetic example'},
      {name:'Message-ID',value:'<a@example.com>'}
    ],body:{data:Buffer.from('Test body, no real email').toString('base64url')}
  }};
  const msg = {...defaults,...opts.msg};
  const properties=new Map(Object.entries(opts.props||{}));
  const calls={write:[],list:[],get:[],thread:[],classify:[],propWrites:[],triggers:0,triggerRemovals:0};
  const labels=allKeys.map(x=>({id:'Label_'+x,name:x,type:'user'}));
  const cfg={labels:Object.fromEntries(allKeys.map(k=>[k,k])),limit:40,...opts.cfg};
  const triggers=[...(opts.triggers||[])];
  global.getConfig=()=>cfg;
  global.classifyEmail=(input)=>{
    calls.classify.push(input);
    return {category:'orders',priority:opts.priority??3,uncertain:opts.uncertain??false};
  };
  global.Utilities={base64DecodeWebSafe:s=>Buffer.from(s,'base64url'),newBlob:x=>({getDataAsString:()=>x.toString('utf8')})};
  global.LockService={getScriptLock:()=>({tryLock:()=>!opts.busy,releaseLock:()=>{}})};
  global.PropertiesService={getScriptProperties:()=>({
    getProperty:k=>properties.get(k)??null,
    setProperty:(k,v)=>{properties.set(k,v);calls.propWrites.push([k,v]);},
    deleteProperty:k=>{properties.delete(k);calls.propWrites.push([k,null]);},
    setProperties:x=>{for(const [k,v] of Object.entries(x)){properties.set(k,v);calls.propWrites.push([k,v]);}}
  })};
  global.ScriptApp={EventType:{CLOCK:'clock'},getProjectTriggers:()=>triggers,
    deleteTrigger:t=>{calls.triggerRemovals++;triggers.splice(triggers.indexOf(t),1);},
    newTrigger:handler=>({timeBased:()=>({everyMinutes:n=>({create:()=>{
      calls.triggers++;assert.equal(n,1);triggers.push({getEventType:()=> 'clock',getHandlerFunction:()=>handler});
    }})})})
  };
  global.Gmail={Users:{
    Labels:{list:()=>({labels:opts.badLabels?labels.slice(1):labels})},
    Threads:{get:(user,threadId,fields)=>{
      calls.thread.push({user,threadId,fields});
      return {id:threadId,messages:opts.members||[{id:msg.id,labelIds:msg.labelIds}]};
    }},
    Messages:{
      list:(user,args)=>{
        calls.list.push({user,args});
        if(args.q.includes('rfc822msgid:')){
          if(opts.stopBeforeWrite)properties.set(modeKey,'off');
          return {messages:opts.failExact?[]:[{id:msg.id}]};
        }
        return opts.pages?opts.pages(args):{messages:[{id:msg.id}]};
      },
      get:(user,id,params)=>{
        calls.get.push({user,id,params});
        if(opts.failGet)throw new Error('synthetic secret must not print');
        return opts.getId?opts.getId(id,msg):msg;
      },
      modify:(body,user,id)=>{
        calls.write.push({body,user,id});
        const removed=new Set(body.removeLabelIds||[]);
        return {id,labelIds:[...msg.labelIds.filter(x=>!removed.has(x)),...(body.addLabelIds||[])]};
      }
    }
  }};
  return {calls,properties,msg};
}
const liveProps=()=>({[modeKey]:'live',[sinceKey]:String(Date.now()-7*86400000)});

test('manual dry run does not modify Gmail or script properties even with a live flag',()=>{
  const x=fake({props:liveProps()});
  const r=engine.dryRun();
  assert.equal(r.wouldLabel,1);assert.equal(r.wouldArchive,1);
  assert.equal(x.calls.write.length,0);assert.equal(x.calls.propWrites.length,0);
  assert.equal(x.calls.classify[0].body,'Test body, no real email');
  assert.match(x.calls.list[1].args.q,/-is:snoozed/);
});
test('a scheduled run is disabled without explicit deployment state',()=>{
  const x=fake();
  assert.equal(engine.runScheduled().status,'disabled');
  assert.deepEqual(x.calls.write,[]);
});
test('scheduled dry run computes changes without writing Gmail',()=>{
  const x=fake({props:{[modeKey]:'dry'}});
  assert.equal(engine.runScheduled().wouldArchive,1);assert.equal(x.calls.write.length,0);
});
test('one-minute live activation requires and consumes explicit approval',()=>{
  const x=fake();
  assert.throws(()=>engine.enableLiveAfterApproval(),/explicit approval/);
  x.properties.set('LIVE_APPROVAL','ENABLE LIVE ARCHIVING');
  assert.equal(engine.enableLiveAfterApproval().mode,'live');
  assert.equal(x.properties.has('LIVE_APPROVAL'),false);
  assert.equal(x.calls.triggers,1);
  assert.equal(engine.runScheduled().archived,0); // Arrived before approval.
  assert.deepEqual(x.calls.write,[]);
  assert.equal(engine.disableBot().removed,1);
  assert.equal(x.properties.get(modeKey),'off');
});
test('live mode without a valid activation timestamp never reads or writes individual mail',()=>{
  const x=fake({props:{[modeKey]:'live'}});
  assert.equal(engine.runScheduled().status,'blocked-missing-activation-time');
  assert.equal(x.calls.get.length,0);assert.equal(x.calls.write.length,0);
});
test('Priority 1 stays unread but is labeled; archives when read',()=>{
  const unread=fake({priority:1,props:liveProps()});
  assert.equal(engine.runScheduled().archived,0);
  assert.deepEqual(unread.calls.write[0],{body:{addLabelIds:['Label_orders']},user:'me',id:'a'});
  const read=fake({priority:1,props:liveProps(),msg:{labelIds:['INBOX','Label_orders']}});
  assert.equal(engine.runScheduled().archived,1);
  assert.deepEqual(read.calls.write[0].body,{removeLabelIds:['INBOX']});
});
test('Priority 2 uses elapsed 24 hours, not unread status or calendar day',()=>{
  const early=fake({priority:2,props:liveProps(),msg:{internalDate:String(Date.now()-23*3600000),labelIds:['INBOX']}});
  assert.equal(engine.runScheduled().archived,0);
  assert.deepEqual(early.calls.write,[]);
  const late=fake({priority:2,props:liveProps()});
  assert.equal(engine.runScheduled().archived,1);
  assert.deepEqual(late.calls.write[0].body,{addLabelIds:['Label_orders'],removeLabelIds:['INBOX']});
});
test('Priority 3 archives exactly the selected individual message',()=>{
  const x=fake({priority:3,props:liveProps(),members:[{id:'a',labelIds:['INBOX','UNREAD']},{id:'b',labelIds:['INBOX']}]});
  assert.equal(engine.runScheduled().archived,1);
  assert.deepEqual(x.calls.write.map(w=>w.id),['a']);
});
test('a newer unread reply prevents archiving the existing candidate',()=>{
  const x=fake({priority:1,props:liveProps(),msg:{labelIds:['INBOX']},members:[{id:'a',labelIds:['INBOX']},{id:'new',labelIds:['INBOX','UNREAD']}]});
  assert.equal(engine.runScheduled().archived,0);
  assert.deepEqual(x.calls.write,[{id:'a',user:'me',body:{addLabelIds:['Label_orders']}}]);
});
test('not inbox, starred, important, snoozed, draft, spam, trash and sent are never modified',()=>{
  for(const flag of ['STARRED','IMPORTANT','SNOOZED','DRAFT','SPAM','TRASH','SENT',null]){
    const x=fake({props:liveProps(),msg:{labelIds:flag?['INBOX',flag]:['UNREAD']}});
    engine.runScheduled();assert.equal(x.calls.write.length,0,flag);
  }
});
test('a star or unread flag added during the checks protects the message from archiving',()=>{
  const x=fake({props:liveProps(),members:[{id:'a',labelIds:['INBOX','STARRED']}]});
  assert.equal(engine.runScheduled().protected,1);assert.deepEqual(x.calls.write,[]);
  const y=fake({props:liveProps(),priority:1,msg:{labelIds:['INBOX']},members:[{id:'a',labelIds:['INBOX','UNREAD']}]});
  assert.equal(engine.runScheduled().archived,0);assert.equal(y.calls.write[0].body.removeLabelIds,undefined);
});
test('an exact inbox query that cannot find the message fails closed',()=>{
  const x=fake({props:liveProps(),failExact:true});
  assert.equal(engine.runScheduled().guardFailed,1);assert.deepEqual(x.calls.write,[]);
});
test('uncertain and conflicting messages stay untouched',()=>{
  const x=fake({props:liveProps(),uncertain:true});
  assert.equal(engine.runScheduled().uncertain,1);assert.deepEqual(x.calls.write,[]);
  const y=fake({props:liveProps(),msg:{labelIds:['INBOX','Label_cars']}});
  assert.equal(engine.runScheduled().conflicts,1);assert.deepEqual(y.calls.write,[]);
});
test('missing label, overlap, service error and revoked mode never write Gmail',()=>{
  const b=fake({props:liveProps(),badLabels:true}); assert.equal(engine.runScheduled().status,'blocked-configuration-or-service');assert.deepEqual(b.calls.write,[]);
  const o=fake({props:liveProps(),busy:true});assert.equal(engine.runScheduled().status,'skipped-overlap');assert.deepEqual(o.calls.write,[]);
  const e=fake({props:liveProps(),failGet:true});assert.equal(engine.runScheduled().errors,1);assert.deepEqual(e.calls.write,[]);
  const s=fake({props:liveProps(),stopBeforeWrite:true});assert.equal(engine.runScheduled().archived,0);assert.deepEqual(s.calls.write,[]);
});
test('scheduled runs rotate pages rather than rechecking just the newest message',()=>{
  const x=fake({props:{[modeKey]:'dry'},cfg:{limit:1},uncertain:true,
    pages:args=>args.pageToken?{messages:[{id:'b'}]}:{messages:[{id:'a'}],nextPageToken:'page2'},
    getId:(id,m)=>({...m,id})
  });
  engine.runScheduled();engine.runScheduled();engine.runScheduled();
  assert.deepEqual(x.calls.get.map(a=>a.id),['a','b','a']);
  assert.equal(x.properties.has(cursorKey),true);
  assert.equal(x.calls.write.length,0);
});
test('already labeled waiting mail is idempotent',()=>{
  const x=fake({props:liveProps(),priority:1,msg:{labelIds:['INBOX','UNREAD','Label_orders']}});
  assert.equal(engine.runScheduled().deferred,1);assert.equal(x.calls.write.length,0);
});

test('Priority 2 dry run proposes no label before 24 hours',()=>{
  const x=fake({priority:2,msg:{internalDate:String(Date.now()-23*3600000)}});
  const r=engine.dryRun();
  assert.equal(r.wouldLabel,0); assert.equal(r.wouldArchive,0); assert.equal(r.deferred,1);
  assert.deepEqual(x.calls.write,[]);
});
test('Priority 2 does not add a label if an unread reply blocks archiving',()=>{
  const x=fake({priority:2,props:liveProps(),members:[{id:'a',labelIds:['INBOX']},{id:'reply',labelIds:['INBOX','UNREAD']}]});
  const r=engine.runScheduled();
  assert.equal(r.deferred,1); assert.equal(r.labeled,0); assert.equal(r.archived,0);
  assert.deepEqual(x.calls.write,[]);
});