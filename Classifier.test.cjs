
const test=require('node:test');
const assert=require('node:assert/strict');
const {classifyEmail}=require('./Classifier.js');
const c={schoolDomains:['school.example'],collegeDomains:['university.example'],workDomains:['employer.example'],managerAddresses:['manager@custom.example'],personalAddresses:['friend@personal.example'],ownVehiclePatterns:['2030 Example Motors Comet']};
const list={'List-ID':'example-list'};
const samples=[
 ['vendor receipt',{from:'store@parts.example',subject:'Auto parts order confirmation',body:'Thanks for your order.'},'orders',2],
 ['marketplace direct',{from:'notification@listings.example',subject:'Marketplace message about your car',body:'A buyer replied to your listing. Is this still available?'},'cars',1],
 ['marketplace suggestion',{from:'notification@listings.example',subject:'New marketplace vehicle listings'},'cars',3],
 ['own vehicle recall',{from:'alerts@vehicle-safety.example',subject:'Vehicle recall notice',body:'2030 Example Motors Comet'},'cars',1],
 ['different vehicles recall',{from:'alerts@vehicle-safety.example',subject:'Automaker recalls nearly 1,000 vehicles'},'cars',3],
 ['ambiguous recall',{from:'alerts@vehicle-safety.example',subject:'Vehicle recall notice'},'cars',1,true],
 ['maintenance invoice',{subject:'Your vehicle maintenance invoice'},'cars',1],
 ['parts advertisement',{subject:'New vehicle parts',headers:list},'cars',2],
 ['direct teacher',{from:'Teacher <teacher@school.example>',subject:'Mary: Checking in',body:'Could we connect this morning?'},'highschool',1],
 ['high school fees',{from:'billing@school.example',subject:'Outstanding balance for graduation fees'},'highschool',1],
 ['tuition receipt',{from:'billing@school.example',subject:'Tuition payment confirmation'},'highschool',2],
 ['tuition routine',{from:'billing@school.example',subject:'Tuition payment reminder'},'highschool',3],
 ['automated classroom',{from:'no-reply@classroom.google.com',subject:'Google Classroom: A new assignment'},'highschool',3],
 ['grade update',{from:'no-reply@school.example',subject:'Grade update'},'highschool',2],
 ['student chapter',{from:'newsletter@university.example',subject:'Student chapter recruitment newsletter',headers:list},'college',1],
 ['college housing',{from:'updates@university.example',subject:'Housing application deadline'},'college',1],
 ['college registration',{from:'updates@university.example',subject:'Orientation registration'},'college',2],
 ['college marketing',{from:'newsletter@university.example',subject:'Campus Newsletter',headers:list},'college',3],
 ['manager',{from:'Manager <manager@custom.example>',subject:'Could we talk tomorrow?'},'work',1],
 ['shift cancellation',{from:'noreply@scheduling.example',subject:'Shift cancelled'},'work',1],
 ['pay statement',{from:'payroll@employer.example',subject:'Your pay stub is ready'},'work',2],
 ['recruiting ad',{from:'notifications@career.example',subject:'Job recommendation: Cashier',headers:list},'work',3],
 ['shipping delay',{subject:'Shipping delay for Order #234'},'orders',1],
 ['order package track',{subject:'Out for delivery'},'orders',2],
 ['restock',{subject:'Back in stock: controller'},'orders',3],
 ['payment fraud',{from:'security@bank.example',subject:'Suspicious transaction detected'},'payment',1],
 ['payment transfer',{from:'notifications@payments.example',subject:'Payment received'},'payment',1],
 ['statement',{from:'alerts@bank.example',subject:'Monthly bank statement'},'payment',2],
 ['finance newsletter',{from:'news@bank.example',subject:'Banking newsletter',headers:list},'payment',3],
 ['login anomaly',{from:'noreply@some.example',subject:'Did you just log in on a new device?'},'security',1],
 ['privacy notice',{subject:'Our privacy policy has changed'},'security',2],
 ['account welcome',{from:'noreply@app.example',subject:'Your account created',body:'Thanks for signing up.'},'security',3],
 ['personal message',{from:'Friend <friend@personal.example>',subject:'Coffee?'},'random',1],
 ['renewal',{subject:'Upcoming renewal'},'random',2],
 ['random newsletter',{from:'newsletter@site.example',subject:'Community newsletter',headers:list},'random',3],
 ['unknown',{from:'notifier@random.example',subject:'A quick update'},'random',1,true],
 ['unknown urgent',{from:'notifier@random.example',subject:'Action required: account notice'},'random',1,true],
 ['ignore quoted OTP',{from:'someone@personal.example',subject:'Hello',body:'How are you?\nOn 1/1 John wrote:\nYour one time code is 12455'},'random',1,true],
 ['avoid misleading from domain',{from:'Director <director@school.example.attacker.example>',subject:'Meeting tomorrow'},'random',1,true],
 ['ignore empty',{from:'someone@personal.example'},'random',1,true]
];
for(const [n,m,k,p,u=false] of samples)test(n,()=>{const got=classifyEmail(m,c);assert.deepEqual([got.category,got.priority,got.uncertain],[k,p,u])});
test('valid overrides need literal composite match',()=>{
 const conf={ruleOverrides:[{fromDomains:['store.example'],subjectContains:['order','[ABC]'],bodyContains:['delayed'],category:'orders',priority:1}]};
 const m={from:'store@store.example',subject:'Order [ABC]',body:'Delayed by three days'};
 assert.equal(classifyEmail(m,conf).rule,'custom-rule');
 assert.notEqual(classifyEmail({...m,body:'On schedule'},conf).rule,'custom-rule');
 assert.notEqual(classifyEmail({...m,subject:'Order A'},conf).rule,'custom-rule');
});
