/* =====================================================================
   BECKMANN-COIN · core.js
   ---------------------------------------------------------------------
   Die gemeinsame Spiel-Logik. Diese EINE Datei läuft an zwei Orten:
     1) auf dem Server (Netlify-Funktion oder lokaler-server.mjs)
     2) direkt im Browser, wenn kein Server da ist (Vorschau / Artefakt)
   Dadurch gibt es die Regeln (Konten, Wetten, Auszahlung) nur einmal.

   "store" ist ein austauschbarer Speicher mit:
     get(key) · set(key, value) · del(key) · list(prefix)
     update(key, fn)  -> liest, ruft fn(alterWert) auf, schreibt sicher
   ===================================================================== */

export const COIN = 'Beckmann-Coin';
export const TICKER = 'BKC';
export const START_BAL = 100;
const MAX_ACCOUNTS = 800;

/* ---------- SHA-256 (selbst geschrieben, schnell genug fürs Mining) ----------
   "Midstate": Der feste Anfang des Blocks wird nur EINMAL verarbeitet,
   pro Nonce wird nur noch das letzte Stück gehasht – wie bei Bitcoin-Minern. */
export function shaFactory(){
  var K=new Uint32Array([0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2]);
  var IV=[0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
  var W=new Uint32Array(64);
  function compress(H,b,o){
    var i,j;
    for(i=0;i<16;i++){j=o+i*4;W[i]=(b[j]<<24)|(b[j+1]<<16)|(b[j+2]<<8)|b[j+3];}
    for(i=16;i<64;i++){
      var w15=W[i-15],w2=W[i-2];
      var s0=((w15>>>7)|(w15<<25))^((w15>>>18)|(w15<<14))^(w15>>>3);
      var s1=((w2>>>17)|(w2<<15))^((w2>>>19)|(w2<<13))^(w2>>>10);
      W[i]=(W[i-16]+s0+W[i-7]+s1)|0;
    }
    var a=H[0],bb=H[1],c=H[2],d=H[3],e=H[4],f=H[5],g=H[6],h=H[7];
    for(i=0;i<64;i++){
      var S1=((e>>>6)|(e<<26))^((e>>>11)|(e<<21))^((e>>>25)|(e<<7));
      var ch=(e&f)^(~e&g);
      var t1=(h+S1+ch+K[i]+W[i])|0;
      var S0=((a>>>2)|(a<<30))^((a>>>13)|(a<<19))^((a>>>22)|(a<<10));
      var maj=(a&bb)^(a&c)^(bb&c);
      var t2=(S0+maj)|0;
      h=g;g=f;f=e;e=(d+t1)|0;d=c;c=bb;bb=a;a=(t1+t2)|0;
    }
    H[0]+=a;H[1]+=bb;H[2]+=c;H[3]+=d;H[4]+=e;H[5]+=f;H[6]+=g;H[7]+=h;
  }
  var enc=new TextEncoder();
  function midstate(str){
    var bytes=enc.encode(str);
    var H=new Uint32Array(IV);
    var full=bytes.length-(bytes.length%64);
    for(var o=0;o<full;o+=64)compress(H,bytes,o);
    return {H:H,rest:bytes.slice(full),total:bytes.length};
  }
  var buf=new Uint8Array(192),out=new Uint32Array(8),dig=new Uint8Array(24);
  function finish(mid,n,total){
    buf[n]=0x80;
    var end=(n+9<=64)?64:((n+9<=128)?128:192);
    buf.fill(0,n+1,end-8);
    var bits=total*8,hi=Math.floor(bits/4294967296),lo=bits>>>0;
    buf[end-8]=hi>>>24;buf[end-7]=(hi>>>16)&255;buf[end-6]=(hi>>>8)&255;buf[end-5]=hi&255;
    buf[end-4]=lo>>>24;buf[end-3]=(lo>>>16)&255;buf[end-2]=(lo>>>8)&255;buf[end-1]=lo&255;
    out.set(mid.H);
    for(var o=0;o<end;o+=64)compress(out,buf,o);
    return out;
  }
  function hashNonce(mid,nonce){
    var r=mid.rest;buf.set(r,0);var n=r.length;
    var x=nonce,d=0;
    if(x===0){dig[d++]=48;}else{while(x>0){var q=Math.floor(x/10);dig[d++]=48+(x-q*10);x=q;}}
    while(d>0)buf[n++]=dig[--d];
    return finish(mid,n,mid.total+(n-r.length));
  }
  function lz(H){var z=0;for(var i=0;i<8;i++){var w=H[i];if(w===0){z+=32;continue;}return z+Math.clz32(w);}return 256;}
  function hex(H){var s='';for(var i=0;i<8;i++){s+=('0000000'+H[i].toString(16)).slice(-8);}return s;}
  function sha256hex(str){var m=midstate(str);buf.set(m.rest,0);return hex(finish(m,m.rest.length,m.total));}
  return {midstate:midstate,hashNonce:hashNonce,lz:lz,hex:hex,sha256hex:sha256hex};
}
export const SHA = shaFactory();

/* Zählt die führenden Null-BITS eines Hex-Hashes ("0" = 4 Null-Bits) */
export function zerosHex(h){var z=0;for(var i=0;i<h.length;i++){var v=parseInt(h[i],16);if(v===0){z+=4;continue}z+=Math.clz32(v)-28;break}return z}

/* ---------- kleine Helfer ---------- */
export class ApiError extends Error{constructor(status,message){super(message);this.status=status}}
function fail(status,msg){throw new ApiError(status,msg)}
export function rid(n){
  var a='abcdefghijkmnpqrstuvwxyz23456789',s='',r=new Uint8Array(n||8);
  crypto.getRandomValues(r);
  for(var i=0;i<r.length;i++)s+=a[r[i]%a.length];
  return s;
}
function cleanText(s,max){return String(s==null?'':s).replace(/[\u0000-\u001f<>]/g,'').replace(/\s+/g,' ').trim().slice(0,max)}
function secretHash(s){return SHA.sha256hex('bkc-secret|'+s)}
function num(x,min,max){x=Number(x);if(!isFinite(x))x=0;return Math.max(min,Math.min(max,x))}

/* Master-Key prüfen. Verglichen werden nur Hashes, nie der Klartext.
   Der Server kennt den Key aus einer geheimen Umgebungsvariable (masterKey).
   Im lokalen Modus kennt der Browser NUR den Hash (masterKeyHash) –
   aus dem Hash lässt sich der Key nicht zurückrechnen (Einwegfunktion). */
export function keyHash(key){return SHA.sha256hex('k|'+key)}
function checkKey(env,key){
  var want=env.masterKeyHash||(env.masterKey?keyHash(env.masterKey):null);
  if(!want)fail(503,'Auf dem Server ist noch kein MASTER_KEY eingestellt.');
  if(typeof key!=='string'||key.length>200||keyHash(key)!==want)fail(403,'Der Master-Key ist falsch.');
}

/* Das "Wettbuch": alle Konten, Wetten und Ergebnisse in einem Dokument */
function emptyBook(){return {accounts:{},bets:{},results:{},order:[],jackpot:0}}
function trackRace(bk,raceId){
  if(bk.order.indexOf(raceId)>=0)return;
  bk.order.push(raceId);
  while(bk.order.length>6){var old=bk.order.shift();delete bk.bets[old];delete bk.results[old];}
}
function auth(bk,b){
  var acc=bk.accounts[b.id];
  if(!acc||acc.sh!==secretHash(String(b.secret||'')))fail(401,'Dein Konto wurde nicht gefunden. Bitte melde dich neu an.');
  return acc;
}

/* =====================================================================
   handle(): beantwortet EINE Anfrage. route = z. B. "bet" oder "master/show"
   ===================================================================== */
export async function handle(route,b,store,env){
  b=b||{};
  var now=env.now?env.now():Date.now();
  switch(route){

  case 'ping': return {ok:true,app:'beckmann-coin',t:now};

  /* ---- Öffentlicher Stand für alle (Zuschauer, Worker, Master) ---- */
  case 'state': {
    var all=await Promise.all([store.get('show'),store.get('live'),store.get('book')]);
    var show=all[0],live=all[1],bk=all[2]||emptyBook();
    var rb=show?(bk.bets[show.raceId]||{}):{},stakes={},bets=[],sum=0;
    Object.keys(rb).forEach(function(aid){
      var x=rb[aid];stakes[x.r]=(stakes[x.r]||0)+x.a;sum+=x.a;
      bets.push({n:bk.accounts[aid]?bk.accounts[aid].name:'?',r:x.r,a:x.a});
    });
    bets.sort(function(p,q){return q.a-p.a});
    var result=show&&bk.results[show.raceId]||null;
    var accs=Object.keys(bk.accounts).map(function(k){return bk.accounts[k]});
    var top=accs.slice().sort(function(p,q){return q.bal-p.bal}).slice(0,10).map(function(a){return {n:a.name,b:a.bal}});
    return {t:now,show:show||null,live:live||null,pot:result?result.pool:sum+bk.jackpot,jackpot:bk.jackpot,
      stakes:stakes,bets:bets.slice(0,80),nBets:bets.length,result:result,top:top,players:accs.length};
  }

  /* ---- Konto anlegen: Name -> Konto mit 100 BKC ---- */
  case 'account': {
    var name=cleanText(b.name,24);
    if(name.length<2)fail(400,'Der Name braucht mindestens 2 Zeichen.');
    var id='a'+rid(10),secret=rid(24);
    return store.update('book',function(cur){
      var bk=cur||emptyBook(),list=Object.keys(bk.accounts).map(function(k){return bk.accounts[k]});
      if(list.length>=MAX_ACCOUNTS)fail(409,'Es gibt schon zu viele Konten.');
      if(list.some(function(a){return a.name.toLowerCase()===name.toLowerCase()}))fail(409,'„'+name+'“ ist schon vergeben. Nimm bitte einen anderen Namen.');
      bk.accounts[id]={name:name,sh:secretHash(secret),bal:START_BAL,at:now};
      return {value:bk,result:{id:id,secret:secret,name:name,balance:START_BAL}};
    });
  }

  /* ---- Mein Konto: Guthaben, meine Wette, mein Gewinn ---- */
  case 'me': {
    var r2=await Promise.all([store.get('book'),store.get('show')]);
    var bk2=r2[0]||emptyBook(),sh2=r2[1],acc=auth(bk2,b);
    var bet=sh2&&bk2.bets[sh2.raceId]?bk2.bets[sh2.raceId][b.id]||null:null;
    var res=sh2&&bk2.results[sh2.raceId],won=null;
    if(res&&bet){var p=res.payouts.filter(function(x){return x.id===b.id})[0];won=p?p.amt:0}
    return {id:b.id,name:acc.name,balance:acc.bal,bet:bet,won:won,raceId:sh2?sh2.raceId:null};
  }

  /* ---- Wette setzen (oder ändern) ---- */
  case 'bet': {
    var sh=await store.get('show');
    if(!sh||sh.status!=='betting')fail(409,'Die Wetten sind gerade geschlossen.');
    var racer=(sh.racers||[]).filter(function(x){return x.id===b.racer})[0];
    if(!racer)fail(400,'Diesen Racer gibt es nicht.');
    var amt=Math.floor(Number(b.amount));
    if(!(amt>=1))fail(400,'Der Mindesteinsatz ist 1 BKC.');
    return store.update('book',function(cur){
      var bk=cur||emptyBook(),acc=auth(bk,b);
      var rb=bk.bets[sh.raceId]||(bk.bets[sh.raceId]={}),old=rb[b.id],avail=acc.bal+(old?old.a:0);
      if(amt>avail)fail(400,'Du hast nur '+avail+' BKC.');
      acc.bal=avail-amt;rb[b.id]={r:racer.id,a:amt,at:now};trackRace(bk,sh.raceId);
      return {value:bk,result:{balance:acc.bal,bet:rb[b.id]}};
    });
  }

  /* ---- Wette zurückziehen ---- */
  case 'unbet': {
    var sh3=await store.get('show');
    if(!sh3||sh3.status!=='betting')fail(409,'Das Rennen läuft schon – die Wette steht.');
    return store.update('book',function(cur){
      var bk=cur||emptyBook(),acc=auth(bk,b),rb=bk.bets[sh3.raceId]||{},old=rb[b.id];
      if(!old)return {value:undefined,result:{balance:acc.bal}};
      acc.bal+=old.a;delete rb[b.id];
      return {value:bk,result:{balance:acc.bal}};
    });
  }

  /* ================= Ab hier nur mit Master-Key ================= */
  case 'master/login':
    // Falscher Key -> kurze Pause. Macht systematisches Durchprobieren viel langsamer.
    try{checkKey(env,b.key)}catch(e){await new Promise(function(r){setTimeout(r,600)});throw e}
    return {ok:true};

  /* Master schreibt den Rennzustand. Endet ein Rennen, zahlt der SERVER aus. */
  case 'master/show': {
    checkKey(env,b.key);
    var s=b.show;
    if(!s||typeof s!=='object'||typeof s.raceId!=='string'||!Array.isArray(s.racers))fail(400,'Ungültiger Rennzustand.');
    if(JSON.stringify(s).length>200000)fail(413,'Rennzustand zu groß.');
    var prev=await store.get('show');
    await store.set('show',s);
    var result=null;
    // Rennstart: Wetten auf Racer, die nicht mehr dabei sind, werden erstattet
    if(s.status==='running'&&(!prev||prev.status!=='running'||prev.raceId!==s.raceId)){
      var ids=s.racers.map(function(x){return x.id});
      await store.update('book',function(cur){
        var bk=cur||emptyBook(),rb=bk.bets[s.raceId]||{},changed=false;
        Object.keys(rb).forEach(function(aid){
          if(ids.indexOf(rb[aid].r)<0){if(bk.accounts[aid])bk.accounts[aid].bal+=rb[aid].a;delete rb[aid];changed=true}
        });
        return {value:changed?bk:undefined,result:null};
      });
    }
    if(s.status==='finished'&&s.winner)result=await payout(store,s,now);
    return {ok:true,result:result};
  }

  case 'master/live': {
    checkKey(env,b.key);
    var lv=b.live||{};lv.at=now;
    if(JSON.stringify(lv).length>60000)fail(413,'Live-Daten zu groß.');
    await store.set('live',lv);
    return {at:now};
  }

  /* Master holt sich die Meldungen der Racer-PCs */
  case 'master/feed': {
    checkKey(env,b.key);
    var keys=await store.list('w/');
    var docs=await Promise.all(keys.map(function(k){return store.get(k)}));
    var workers=[];
    for(var i=0;i<docs.length;i++){
      var d=docs[i];if(!d)continue;
      if(now-d.at>120000){await store.del(keys[i]);continue}
      workers.push(d);
    }
    return {t:now,workers:workers};
  }

  case 'master/reset': {
    checkKey(env,b.key);
    var wipe=b.mode==='all';
    await store.update('book',function(cur){
      var bk=cur||emptyBook(),nb=emptyBook();
      if(!wipe)Object.keys(bk.accounts).forEach(function(k){var a=bk.accounts[k];a.bal=START_BAL;nb.accounts[k]=a});
      return {value:nb,result:null};
    });
    return {ok:true};
  }

  /* ================= Racer-PCs (Worker) ================= */
  case 'worker/beat': {
    checkKey(env,b.key);
    var wid=String(b.id||'');
    if(!/^pc-[a-z0-9]{4,12}$/.test(wid))fail(400,'Ungültige Racer-ID.');
    var x=b.data||{},sol=x.sol&&typeof x.sol==='object'?{jobId:cleanText(x.sol.jobId,80),nonce:num(x.sol.nonce,0,9e15),hash:cleanText(x.sol.hash,64)}:null;
    await store.set('w/'+wid,{id:wid,name:cleanText(x.name,20)||'PC',hw:cleanText(x.hw,40),rate:num(x.rate,0,1e12),threads:num(x.threads,0,256),
      jobId:x.jobId?cleanText(x.jobId,80):null,hashes:num(x.hashes,0,1e15),best:num(x.best,-1,256),bestHex:cleanText(x.bestHex,64),
      sample:cleanText(x.sample,64),sol:sol,at:now});
    return {ok:true,t:now};
  }
  case 'worker/leave': {
    checkKey(env,b.key);
    var wid2=String(b.id||'');
    if(/^pc-[a-z0-9]{4,12}$/.test(wid2))await store.del('w/'+wid2);
    return {ok:true};
  }

  /* ================= Publikum rechnet mit =================
     Im Modus "Publikum" ist jedes angemeldete Handy ein eigener Racer.
     Es meldet sich mit seinem KONTO an (kein Master-Key nötig).
     Der Name kommt vom Server aus dem Konto – niemand kann sich als
     jemand anderes ausgeben. */
  case 'racer/beat': {
    var r3=await Promise.all([store.get('book'),store.get('show')]);
    var acc3=auth(r3[0]||emptyBook(),b),sh4=r3[1];
    if(!sh4||!sh4.crowd)fail(409,'Gerade rechnet das Publikum nicht mit.');
    var y=b.data||{},sol2=y.sol&&typeof y.sol==='object'?{jobId:cleanText(y.sol.jobId,80),nonce:num(y.sol.nonce,0,9e15),hash:cleanText(y.sol.hash,64)}:null;
    await store.set('w/'+b.id,{id:b.id,crowd:true,name:acc3.name,hw:cleanText(y.hw,40),rate:num(y.rate,0,1e12),threads:num(y.threads,0,256),
      jobId:y.jobId?cleanText(y.jobId,80):null,hashes:num(y.hashes,0,1e15),best:num(y.best,-1,256),bestHex:cleanText(y.bestHex,64),
      sample:cleanText(y.sample,64),sol:sol2,at:now});
    return {ok:true,t:now};
  }
  case 'racer/leave': {
    var bk4=await store.get('book');auth(bk4||emptyBook(),b);
    await store.del('w/'+b.id);
    return {ok:true};
  }

  default: fail(404,'Unbekannte Anfrage: '+route);
  }
}

/* =====================================================================
   Auszahlung wie beim Totalisator (Pferderennen):
   Alle Einsätze + Jackpot = Pot. Der Pot wird unter allen aufgeteilt,
   die auf den Sieger gesetzt haben – im Verhältnis ihrer Einsätze.
   Hat niemand richtig getippt, wandert der Pot als Jackpot weiter.
   Läuft nur EINMAL pro Rennen (results[raceId] merkt sich das).
   ===================================================================== */
function payout(store,s,now){
  return store.update('book',function(cur){
    var bk=cur||emptyBook();
    if(bk.results[s.raceId])return {value:undefined,result:bk.results[s.raceId]};
    var rb=bk.bets[s.raceId]||{},stakes=0,wins=[],W=0;
    Object.keys(rb).forEach(function(aid){var x=rb[aid];stakes+=x.a;if(x.r===s.winner){wins.push([aid,x.a]);W+=x.a}});
    var pool=stakes+bk.jackpot,jackIn=bk.jackpot,w=(s.racers||[]).filter(function(r){return r.id===s.winner})[0];
    var res={raceId:s.raceId,raceNo:s.raceNo,winner:s.winner,winnerName:w?w.name:'?',color:w?w.color:null,
      pool:pool,stakes:stakes,jackpotIn:jackIn,payouts:[],bettors:Object.keys(rb).length,at:now};
    if(W>0){
      var paid=0;
      wins.forEach(function(p){
        var amt=Math.floor(p[1]/W*pool),acc=bk.accounts[p[0]];paid+=amt;
        if(acc)acc.bal+=amt;
        res.payouts.push({id:p[0],name:acc?acc.name:'?',stake:p[1],amt:amt});
      });
      bk.jackpot=pool-paid;   // Rundungsreste bleiben im Jackpot
    }else bk.jackpot=pool;
    res.jackpotOut=bk.jackpot;
    res.payouts.sort(function(p,q){return q.amt-p.amt});
    bk.results[s.raceId]=res;trackRace(bk,s.raceId);
    return {value:bk,result:res};
  });
}
