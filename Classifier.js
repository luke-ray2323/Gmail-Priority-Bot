
'use strict';
function classifyEmail(input, config) {
 const m=input||{}, c=config||{};
 const norm=v=>String(v||'').normalize('NFKC').toLowerCase().replace(/[’‘]/g,"'").replace(/[‐‑–—]/g,'-').replace(/\s+/g,' ').trim();
 const arr=v=>Array.isArray(v)?v:[];
 const s=norm(m.subject).slice(0,450);
 const b=norm(String(m.body||'').split(/\n(?:on .{1,190} wrote:|[- ]*original message[- ]*|> )/i)[0]).slice(0,3500);
 const h={};
 if(Array.isArray(m.headers))m.headers.forEach(x=>{if(x&&x.name)h[norm(x.name)]=x.value});
 else Object.keys(m.headers||{}).forEach(k=>{h[norm(k)]=m.headers[k]});
 const from=norm(m.from||h.from);
 const a=(from.match(/<([^<>\s]+@[^<>\s]+)>/)||[])[1]||(from.match(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/)||[])[0]||'';
 const d=a.split('@').pop();
 const addr=xs=>arr(xs).some(x=>a&&a===norm(x));
 const domain=xs=>arr(xs).some(x=>{const y=norm(x).replace(/^[@.]+/,'');return y&&(d===y||d.endsWith('.'+y))});
 const S=r=>r.test(s), B=r=>r.test(b), E=r=>r.test(s+' '+b);
 const result=(category,priority,rule,uncertain=false)=>({category,priority,rule,uncertain});
 const unknown=()=>result('random',1,'needs-review',true);
 const customTerms=(r,k)=>arr(r[k]).filter(x=>typeof x==='string'&&x.trim());
 for(const r of arr(c.ruleOverrides)){
   if(!r||!['cars','highschool','college','work','orders','payment','security','random'].includes(r.category)||![1,2,3].includes(r.priority))continue;
   const sd=customTerms(r,'subjectContains'), bd=customTerms(r,'bodyContains'), fd=customTerms(r,'fromDomains');
   if(sd.length+bd.length+fd.length && (!fd.length||domain(fd)) && sd.every(x=>s.includes(norm(x))) && bd.every(x=>b.includes(norm(x))))return result(r.category,r.priority,'custom-rule');
 }
 const list=Boolean(h['list-id']||h['list-unsubscribe']||/bulk|list/i.test(h.precedence||''));
 const auto=Boolean(list||/auto-(?:generated|replied)/i.test(h['auto-submitted']||'')||/^(?:no[.-]?reply|do[.-]?not[.-]?reply|notifications?|alerts?|mailer-daemon|automated)@/.test(a));
 const direct=!auto&&(addr(c.managerAddresses)||addr(c.personalAddresses)||Boolean(h['in-reply-to'])||S(/^(?:re|fwd?):\s/)||B(/^(?:hello|hi|hey|dear)\b.{0,90}\b(?:can you|could you|wanted to|let me know|please|i am|i'm)\b/));
 const marketing=S(/newsletter|\bsale\b|% off|discount|exclusive offer|\bdeals?\b|promo|new arrivals|shop now|price drop|savings|clearance|weekly digest/) || (list&&B(/shop now|offer ends|use (?:promo |coupon )?code|sponsored|latest news/));
 const action=S(/action required|response required|please respond|urgent|deadline|failed|declined|overdue|suspension|appointment|important/)||B(/(?:you must|you need to|please (?:respond|pay|submit|confirm|schedule)|due (?:by|on|today|tomorrow)|action is required)/);
 const finance=
   S(/bank (?:account|statement|deposit|policy)|payment (?:app|received|transfer)|brokerage|credit card|overdraft|low balance|banking|savings account|stock trade|trade confirmation|suspicious transaction|bank deposit|direct deposit/)||
   (B(/routing number|bank account|available balance|brokerage account/)&&S(/balance|transaction|statement|transfer|payment|deposit|withdrawal|bill|interest|account/));
 if(finance&&S(/fraud|suspicious transaction|declined|transaction failed|failed transaction|low balance|overdraft|action required/)&&!marketing)return result('payment',1,'financial-alert');
 if(S(/new (?:device|sign.in|login)|security (?:alert|recommendation|checkup)|unusual sign.in|suspicious (?:login|sign.in)|password (?:reset|changed|change)|(?:verification|authentication|one.time|single.use|2fa|security|sign.in|login) code|account (?:suspended|suspension|restricted|restriction|locked)|verify (?:your email|your identity)|sign.in attempt/)||
    (B(/two.factor|one.time code|new device signed in|secure your account|did you just sign in/)&&S(/verify|account|code|sign.in|login|password|security|was this you/)))return result('security',1,'account-security');
 const market=(S(/\bmarketplace\b/)&&E(/\b(?:vehicles?|cars?|automotive|trucks?)\b/));
 if(market){
   if(S(/new message|sent you a message|replied|message from|messaged/)||B(/replied to your (?:message|listing)|sent you a message about|message from (?:the seller|the buyer)/))return result('cars',1,'marketplace-direct');
   if(S(/listing|items? for you|new recommendations|saved search|you might like|price drop|vehicles? near you/)||marketing)return result('cars',3,'marketplace-listing');
   return unknown();
 }
 const order=S(/order (?:confirmation|confirmed|number|#|status|cancel|is |was |has )|(?:order|shipping|purchase|return|shipment|refund) (?:update|receipt|confirmation|confirmed|request|approved|delay|problem|processed|issued)|out for delivery|package (?:shipped|delivered|delayed)|delivery (?:update|scheduled|delayed|attempt)|your (?:purchase|order|package|receipt|shipment|warranty)|thanks for your order|product review request|back in stock|restock/)||
 (S(/receipt|invoice|cancell?ation|shipped|delivered|review|payment failed/)&&B(/order (?:number|id|#)|shipping address|tracking number|purchase summary|item purchased|return merchandise|your order|product protection/));
 if(order&&S(/(?:auto|car|vehicle) parts/) && S(/order (?:confirmation|confirmed|number)/) && !S(/fail|problem|delay|cancell?ed|refund|return|maintenance|service|repair/))return result('orders',2,'merchant-order');
 const car=domain(['cars.com','autotrader.com','carfax.com','rockauto.com','nhtsa.gov'])||
   S(/\b(?:vehicles?|car parts|car insurance|auto insurance|dealership|automotive|oil change|brake pads|tuning|car recall)\b/)||
   (B(/vehicle identification number|\bvin\b|your vehicle|auto repair|car parts|automotive recall/)&&S(/registration|recall|service|repair|insurance|invoice|receipt|appointment|maintenance|urgent|safety|order/));
 if(car&&(S(/recall|urgent.*safety|safety warning/)||B(/schedule your recall repair|recall affects your vehicle/))){
   if(S(/recall (?:repair|service) appointment|urgent vehicle safety warning/)||B(/recall (?:repair|service) appointment|your vehicle (?:is affected|has (?:an |a )open recall|is subject)|this recall applies to your vehicle/)||arr(c.ownVehiclePatterns).some(x=>typeof x==='string'&&x.trim().length>=3&&(s+' '+b).includes(norm(x))))return result('cars',1,'recall-own-vehicle');
   if(S(/recall/)&&(marketing||S(/other vehicles|recall roundup|models recalled|recalls? (?:model|vehicles|over|nearly)/)))return result('cars',3,'recall-other-vehicles');
   return result('cars',1,'recall-verify-vehicle',true);
 }
 const high=domain(c.schoolDomains)||S(/high school|highschool|\bact (?:test|registration)|\bap exam|graduation fees|senior class/)||(E(/powerschool|google classroom|classroom\.google\.com/)&&S(/assignment|grades?|school|classroom|student|teacher|tuition/));
 const knownCollege=domain(c.collegeDomains);
 const greek=S(/student (?:organization|club|chapter)/);
 if(high&&!greek){
   if(S(/outstanding balance|overdue|school (?:activity|activities|graduation) fee|graduation|senior.year|tuition (?:rates|increase|billing|announcement|fee)|billing announcement/)&&!S(/routine reminder|upcoming reminder|payment confirmation/))return result('highschool',1,'school-billing-graduation');
   if(S(/payment confirmation|payment received|tuition paid|schedule chang|school announcement|school event|athletics|school sports|dismissal|school closed/))return result('highschool',2,'school-update');
   if(S(/tuition.*reminder|payment reminder/)&&!S(/overdue|outstanding|final notice/))return result('highschool',3,'school-routine-billing');
   if(E(/google classroom|classroom\.google\.com/)&&(auto||domain(['classroom.google.com','google.com'])))return result('highschool',3,'classroom-automation');
   if(S(/assignment|grade update|grade report|missing work|class schedule|test results/)&&(auto||!direct))return result('highschool',2,'school-coursework');
   if(direct||(!auto&&!marketing&&domain(c.schoolDomains)&&a))return result('highschool',1,'school-direct');
   if(marketing&&!action)return result('highschool',3,'school-newsletter');
   return result('highschool',1,'school-verify',true);
 }
 const work=addr(c.managerAddresses)||domain(c.workDomains)||
  S(/job offer|job application|work schedule|workplace|shift (?:change|cancel|swap|trade)|pay stub|clock.in|clock.out|human resources|recruiter|job recommendation/)||
  (B(/work schedule|shift coverage|clocked in|clocked out|employee handbook|human resources/)&&S(/shift|schedule|staff|application|employee|training/));
 if(work){
   if(S(/paycheck|pay stub|paystub|tax document|earnings statement|w-2|clock.in|clock.out/))return result('work',2,'work-payroll-clock');
   if(S(/job recommendation|jobs? for you|jobs? you may like|recruiting (?:ad|newsletter)|job alert|now hiring/)&&!direct)return result('work',3,'work-recruiting');
   if(direct||S(/shift|staff announcement|work schedule|training|employee|employment|onboarding|job offer|application|human resources|workplace/)||B(/your (?:shift|schedule)|employee handbook|mandatory training|hiring manager/)||(action&&domain(c.workDomains)))return result('work',1,'work-action-or-direct');
   return result('work',1,'work-verify',true);
 }
 const college=knownCollege||domain(['edu'])||S(/\b(?:fafsa|student (?:organization|club|chapter)|admissions?|college|university|scholarship|financial aid|campus|dorm|roommate)\b/)||(B(/office of admissions|dean of students|resident assistant|student activities office/)&&S(/application|welcome|visit|registration|award|housing|decision/));
 if(greek&&!marketing)return result('college',1,'college-student-group');
 if(college){
   if(greek&&(knownCollege||B(/recruitment|chapter|rush|pledge/)))return result('college',1,'college-student-group');
   if(S(/acceptance|you.re admitted|admissions? decision|enrollment requirement|enrollment deadline|financial aid|fafsa|housing|dorm|roommate|tuition|billing|payment deadline/)||S(/scholarship/)&&!marketing)return result('college',1,'college-admissions-finance-housing');
   if(S(/orientation|class registration|course registration|campus event|campus visit|campus tour|student activities|open house/))return result('college',2,'college-event');
   if(direct||(!auto&&knownCollege&&a&&!marketing))return result('college',1,'college-direct');
   if((marketing||list)&&!action)return result('college',3,'college-promotion');
   return result('college',1,'college-verify',true);
 }
 if(car){
   if(S(/maintenance|service appointment|service reminder|registration|insurance|invoice|receipt|repair appointment|auto renewal|scheduled service|oil change/)&&!marketing)return result('cars',1,'vehicle-service-record');
   if(S(/saved search|new listings|vehicles? (?:we think|near you)|inventory alert|vehicle recommendations|car you saved/))return result('cars',3,'vehicle-listing');
   if(marketing||S(/parts|modifications?|dealership|news|tuning|safety/)||B(/parts for|dealership offer/))return result('cars',2,'vehicle-parts-news');
   return result('cars',1,'vehicle-verify',true);
 }
 if(order){
   if(S(/delay|problem|return|refund|cancell?ed|cancell?ation|payment failed|failed payment|payment declined|declined payment/))return result('orders',1,'order-issue');
   if(S(/back in stock|restock|price drop/)||marketing&&!S(/confirmation|order number|receipt|out for delivery/))return result('orders',3,'retail-promotion');
   return result('orders',2,'order-transaction');
 }
 if(finance||S(/bill (?:due|ready|reminder)|upcoming payment (?:due|reminder)|payment request/)){
   if(S(/fraud|declined|failed transaction|overdraft|low balance|action required|bill (?:due|ready|reminder)|payment (?:request|due|reminder)|upcoming payment|deposit|withdrawal|paid you|you paid|sent you (?:a payment|\$)|payment received|margin call/)&&!marketing)return result('payment',1,'bank-action');
   if(S(/newsletter|digest/)&&!action)return result('payment',3,'finance-newsletter');
   if(S(/statement|automatic payment|autopay|trade (?:confirmation|execution)|interest|savings|bank policy|account change|credit card offer|annual percentage yield/)||marketing&&!action)return result('payment',2,'bank-routine');
   return result('payment',1,'bank-verify',true);
 }
 if(S(/privacy policy|terms of (?:service|use)|account information|account settings|profile settings/)&&!action)return result('security',2,'account-policy');
 if(S(/welcome to|account (?:created|creation)/)&&E(/account|sign.up|registered|registration/)&&(auto||B(/thanks for (?:signing up|registering)|account has been created/))&&!action)return result('security',3,'account-welcome');
 if(direct)return result('random',1,'direct-personal');
 if(S(/subscription.*(?:renew|expir)|renewal reminder|upcoming renewal|your .*membership expires/)&&!S(/failed|declined|overdue/))return result('random',2,'subscription-renewal');
 if(action)return unknown();
 if(marketing&&(list||auto||B(/shop now|add to cart|save on your purchase/))&&E(/retail|add to cart|shop now|online store|% off|free shipping|storewide|sitewide|checkout/))return result('orders',3,'store-promotion');
 if((list||auto)&&S(/newsletter|digest|survey|weekly recap|roundup|new features|event reminder|community update|liked your|friend suggestion|mentioned you|viewed your profile|weekly activity report|game rewards|feedback request|event invitation|release notes|promotional offer/))return result('random',3,'nonessential-notification');
 return unknown();
}
if(typeof module!=='undefined'&&module.exports)module.exports={classifyEmail};
