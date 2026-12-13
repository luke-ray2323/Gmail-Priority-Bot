/* Gmail Priority Bot: add a configured label and/or remove INBOX on one message. */
const ENGINE_KEYS_ = ['cars','highschool','college','work','orders','payment','security','random'];
const ENGINE_MODE_ = 'GMAIL_PRIORITY_BOT_MODE';
const ENGINE_SINCE_ = 'GMAIL_PRIORITY_BOT_LIVE_SINCE_MS';
const ENGINE_CURSOR_ = 'GMAIL_PRIORITY_BOT_CURSOR';
const ENGINE_APPROVAL_ = 'LIVE_APPROVAL';
const ENGINE_BLOCKED_ = ['STARRED','IMPORTANT','SNOOZED','SPAM','TRASH','DRAFT','SENT'];
const ENGINE_FIELDS_ = 'id,threadId,labelIds,internalDate,snippet,payload(mimeType,filename,headers,body(data),parts(mimeType,filename,body(data),parts(mimeType,filename,body(data),parts(mimeType,filename,body(data)))))';

function dryRun() { return processInbox_(false); }
function runScheduled() { return processInbox_(true); }

function installDryRun() { return configureSchedule_(false); }
function enableLiveAfterApproval() { return configureSchedule_(true); }
function configureSchedule_(live) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) throw new Error('Bot is already running.');
  try {
    const p = PropertiesService.getScriptProperties();
    const approval = p.getProperty(ENGINE_APPROVAL_);
    p.deleteProperty(ENGINE_APPROVAL_);
    if (live && approval !== 'ENABLE LIVE ARCHIVING') throw new Error('Live mode requires explicit approval.');
    if (p.getProperty(ENGINE_MODE_) === 'live') throw new Error('Disable live mode first.');
    resolveDestinationLabels_(getConfig());
    const ts = ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'runScheduled');
    if (ts.length > 1 || ts.some(t => t.getEventType() !== ScriptApp.EventType.CLOCK))
      throw new Error('Remove conflicting runScheduled triggers first.');
    if (ts.length === 1) ScriptApp.deleteTrigger(ts[0]);
    ScriptApp.newTrigger('runScheduled').timeBased().everyMinutes(1).create();
    p.deleteProperty(ENGINE_CURSOR_);
    p.setProperties({[ENGINE_MODE_]:live?'live':'dry',[ENGINE_SINCE_]:live?String(Date.now()):''});
    return {mode:live?'live':'dry', cadence:'approximately 1 minute'};
  } finally { lock.releaseLock(); }
}

function disableBot() {
  const p = PropertiesService.getScriptProperties();
  p.setProperty(ENGINE_MODE_, 'off');
  p.deleteProperty(ENGINE_APPROVAL_);
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(2000)) return {mode:'off',triggerCleanup:'run disableBot again after the current run finishes'};
  try {
    p.setProperty(ENGINE_MODE_,'off');
    p.deleteProperty(ENGINE_CURSOR_);
    p.deleteProperty(ENGINE_SINCE_);
    let removed = 0;
    ScriptApp.getProjectTriggers().filter(t=>t.getHandlerFunction()==='runScheduled').forEach(t=>{
      ScriptApp.deleteTrigger(t); removed++;
    });
    return {mode:'off',removed};
  } finally { lock.releaseLock(); }
}

function resolveDestinationLabels_(cfg) {
  if (!cfg || !cfg.labels) throw new Error('Destination label configuration missing.');
  const labels = (Gmail.Users.Labels.list('me').labels || []).filter(l=>l.type==='user');
  const result = {};
  for (const k of ENGINE_KEYS_) {
    const matches = labels.filter(l=>cfg.labels[k] && l.name===cfg.labels[k]);
    if (matches.length!==1) throw new Error('Missing or ambiguous label for: '+k);
    result[k]=matches[0].id;
  }
  if (new Set(Object.values(result)).size!==ENGINE_KEYS_.length) throw new Error('Each category must have a distinct label.');
  return result;
}
function boundedInteger_(n,fallback,min,max) { return Number.isSafeInteger(n)?Math.min(max,Math.max(min,n)):fallback; }

function processInbox_(scheduled) {
  const lock=LockService.getScriptLock();
  if (!lock.tryLock(0)) return {status:'skipped-overlap'};
  const r={status:'ok',mode:'dry',scanned:0,uncertain:0,protected:0,stale:0,deferred:0,conflicts:0,guardFailed:0,errors:0,wouldLabel:0,wouldArchive:0,labeled:0,archived:0,byCategory:{},byPriority:{1:0,2:0,3:0},pageContinues:false};
  try {
    const p=PropertiesService.getScriptProperties();
    const mode=scheduled?p.getProperty(ENGINE_MODE_):'dry';
    if (mode!=='dry'&&mode!=='live') return {status:'disabled'};
    const live=mode==='live';
    r.mode=mode;
    const cfg=getConfig(), labels=resolveDestinationLabels_(cfg);
    const limit=boundedInteger_(cfg.limit,40,1,100);
    const deadline=Date.now()+boundedInteger_(cfg.maxRuntimeMs,20000,1000,45000);
    const since=Number(p.getProperty(ENGINE_SINCE_));
    if(live&&(!Number.isSafeInteger(since)||since<=0||since>Date.now())) return {status:'blocked-missing-activation-time'};
    const optional=Number(cfg.startAfterMs);
    const cutoff=live?Math.max(since,Number.isSafeInteger(optional)?optional:0):0;
    const q='in:inbox -in:spam -in:trash -in:drafts -in:sent -is:snoozed'+(live?' after:'+Math.floor((cutoff-1000)/1000):'');
    const key=q+'|'+mode;
    let cursor={key,pending:[],next:'',done:false};
    if(scheduled) {
      try {
        const prev=JSON.parse(p.getProperty(ENGINE_CURSOR_)||'null');
        if (prev&&prev.key===key&&Array.isArray(prev.pending)) cursor=prev;
      } catch(_) {}
    }
    if(!cursor.pending.length&&cursor.done) {cursor.next=''; cursor.done=false;}
    let pages=0;
    while(r.scanned<limit&&Date.now()<deadline) {
      if(scheduled&&p.getProperty(ENGINE_MODE_)!==mode) break;
      if(!cursor.pending.length) {
        if(cursor.done||pages>=2) break;
        try {
          const args={q,labelIds:['INBOX'],maxResults:limit};
          if(cursor.next) args.pageToken=cursor.next;
          const page=Gmail.Users.Messages.list('me',args);
          cursor.pending=(page.messages||[]).map(x=>x.id).filter(x=>typeof x==='string');
          cursor.next=page.nextPageToken||'';
          cursor.done=!cursor.next;
          pages++;
          continue;
        } catch(_) {r.errors++;cursor.next='';cursor.done=true;break;}
      }
      const id=cursor.pending.shift();
      r.scanned++;
      try {assessMessage_(id,cfg,labels,cutoff,live,p,r);} catch(_) {r.errors++;}
    }
    r.pageContinues=!!(cursor.pending.length||!cursor.done);
    if(scheduled&&p.getProperty(ENGINE_MODE_)===mode) p.setProperty(ENGINE_CURSOR_,JSON.stringify(cursor));
    return r;
  } catch(_) {
    r.status='blocked-configuration-or-service'; r.errors++; return r;
  } finally {
    lock.releaseLock();
    console.log(JSON.stringify(r)); // Aggregate counters only: no content, headers, IDs or raw errors.
  }
}

function idsOf_(m) {return Array.isArray(m&&m.labelIds)?m.labelIds:[];}
function guardEligible_(ids) {return ids.includes('INBOX')&&!ENGINE_BLOCKED_.some(x=>ids.includes(x));}
function readHeaderMap_(payload) {
  const h=Object.create(null);
  for(const row of (payload&&payload.headers)||[]) {
    if(typeof row.name==='string'&&typeof row.value==='string') {
      const k=row.name.toLowerCase();
      if(!(k in h)) h[k]=row.value.slice(0,2000);
    }
  }
  return h;
}
function messageText_(payload,snippet) {
  let plain='',html='',visited=0;
  const stack=payload?[payload]:[];
  while(stack.length&&visited++<30&&plain.length<8192){
    const x=stack.pop();
    if(x.filename||x.mimeType==='message/rfc822')continue;
    if(Array.isArray(x.parts)){
      const kids=x.parts.slice(0,16);
      for(let i=kids.length-1;i>=0;i--)stack.push(kids[i]);
    }
    if(!/^text\/(plain|html)$/i.test(x.mimeType||'')||!x.body||typeof x.body.data!=='string')continue;
    const n=Math.min(x.body.data.length,32768);
    const data=n<x.body.data.length?x.body.data.slice(0,n-n%4):x.body.data;
    let decoded='';
    try{decoded=Utilities.newBlob(Utilities.base64DecodeWebSafe(data)).getDataAsString('UTF-8');}catch(_){}
    if(/text\/plain/i.test(x.mimeType))plain+='\n'+decoded;
    else if(!html)html=decoded.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,' ').replace(/<[^>]*>/g,' ').replace(/&nbsp;|&#160;|&amp;/gi,' ');
  }
  return (plain.trim()||html.trim()||String(snippet||'')).slice(0,8192);
}
function archiveDue_(priority,ids,received,now){
  if(priority===1)return !ids.includes('UNREAD');
  if(priority===2)return Number.isSafeInteger(received)&&received>0&&now-received>=86400000;
  return priority===3;
}
function assessMessage_(id,cfg,labelMap,cutoff,live,p,r){
  const m=Gmail.Users.Messages.get('me',id,{format:'full',fields:ENGINE_FIELDS_});
  const first=idsOf_(m);
  if(m.id!==id||!first.includes('INBOX')){r.stale++;return;}
  if(!guardEligible_(first)){r.protected++;return;}
  const received=Number(m.internalDate);
  if(!Number.isSafeInteger(received)||received<=0||received>Date.now()||received<cutoff){r.stale++;return;}
  const h=readHeaderMap_(m.payload);
  const c=classifyEmail({from:h.from||'',subject:h.subject||'',body:messageText_(m.payload,m.snippet),headers:h},cfg);
  if(!c||c.uncertain||!ENGINE_KEYS_.includes(c.category)||![1,2,3].includes(c.priority)){r.uncertain++;return;}
  const dest=labelMap[c.category], clash=ids=>Object.values(labelMap).some(l=>l!==dest&&ids.includes(l));
  if(clash(first)){r.conflicts++;return;}
  r.byCategory[c.category]=(r.byCategory[c.category]||0)+1;
  r.byPriority[c.priority]++;
  if(!archiveDue_(c.priority,first,received,Date.now())&&(c.priority===2||first.includes(dest))){r.deferred++;return;}

  // Gmail API exposes no reliable snooze timestamp. Verify exact membership of a
  // new INBOX search expressly excluding snoozed messages; fail closed on ambiguity.
  const mid=String(h['message-id']||'').trim().replace(/^<(.*)>$/,'$1');
  if(!/^[A-Za-z0-9.!#$%&'*+\/=?^_{}|~-]{1,128}@[A-Za-z0-9.-]{1,150}$/.test(mid)||!m.threadId){r.guardFailed++;return;}
  const exact=Gmail.Users.Messages.list('me',{q:'in:inbox -is:snoozed -in:spam -in:trash -in:drafts -in:sent rfc822msgid:'+mid,labelIds:['INBOX'],maxResults:20});
  if(!(exact.messages||[]).some(x=>x.id===id)){r.guardFailed++;return;}

  // Recheck current state and unread siblings as close to the write as possible.
  // Write only the inspected message ID; a new reply racing this check is untouched.
  const t=Gmail.Users.Threads.get('me',m.threadId,{format:'minimal',fields:'id,messages(id,labelIds)'});
  const members=t&&t.messages;
  const current=t&&t.id===m.threadId&&Array.isArray(members)&&members.find(x=>x.id===id);
  const fresh=idsOf_(current);
  if(!current||!fresh.includes('INBOX')){r.stale++;return;}
  if(!guardEligible_(fresh)){r.protected++;return;}
  if(clash(fresh)){r.conflicts++;return;}
  const siblingUnread=members.some(x=>x.id!==id&&idsOf_(x).includes('UNREAD')&&!idsOf_(x).some(y=>['SPAM','TRASH','DRAFT','SENT'].includes(y)));
  const siblingProtected=members.some(x=>x.id!==id&&idsOf_(x).some(y=>['STARRED','IMPORTANT','SNOOZED'].includes(y)));
  const archive=!siblingUnread&&!siblingProtected&&archiveDue_(c.priority,fresh,received,Date.now());
  const add=!fresh.includes(dest)&&(c.priority!==2||archive);
  if(!archive)r.deferred++;
  if(!add&&!archive)return;
  if(!live){
    if(add)r.wouldLabel++;
    if(archive)r.wouldArchive++;
    return;
  }
  if(p.getProperty(ENGINE_MODE_)!=='live')return;
  const mutation={};
  if(add)mutation.addLabelIds=[dest];
  if(archive)mutation.removeLabelIds=['INBOX'];
  const out=Gmail.Users.Messages.modify(mutation,'me',id), li=idsOf_(out);
  if(!out||out.id!==id||(add&&!li.includes(dest))||(archive&&li.includes('INBOX'))){r.errors++;return;}
  if(add)r.labeled++;
  if(archive)r.archived++;
}
if(typeof module!=='undefined'&&module.exports)module.exports={dryRun,runScheduled,disableBot,installDryRun,enableLiveAfterApproval,archiveDue_,messageText_};
