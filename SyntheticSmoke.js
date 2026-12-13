function verifySyntheticSetup() {
  var cfg = getConfig(), now = new Date("2030-01-01T00:00:00Z").getTime();
  var samples = [
    [{from:"store@parts.example",subject:"Auto parts order confirmation",body:"Thanks for your order."},"orders",2],
    [{from:"notification@listings.example",subject:"Jamie sent you a message on Marketplace",body:"Jamie replied: Is your car still available? Reply to this Marketplace message."},"cars",1],
    [{from:"notification@listings.example",subject:"New marketplace vehicle listings",body:"Here are suggested vehicles based on your searches."},"cars",3]
  ];
  samples.forEach(function(s) {
    var r=classifyEmail(s[0],cfg);
    if (r.uncertain||r.category!==s[1]||r.priority!==s[2]) throw Error("Synthetic classification mismatch");
  });
  var rules = [
    !archiveDue_(1,["INBOX","UNREAD"],now-1000,now),
    archiveDue_(1,["INBOX"],now-1000,now),
    !archiveDue_(2,["INBOX"],now-86399999,now),
    archiveDue_(2,["INBOX"],now-86400000,now),
    archiveDue_(3,["INBOX","UNREAD"],now-1000,now)
  ];
  if(rules.some(function(x){return !x;}))throw Error("Synthetic timing mismatch");
  console.log("Synthetic checks passed: "+(samples.length+rules.length)+". No message was read or changed by this function.");
}
