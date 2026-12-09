"use strict";
const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict"),{createHash,webcrypto}=require("node:crypto");
const html=fs.readFileSync(require("node:path").join(__dirname,"index.html"),"utf8"),js=html.match(/<script>([\s\S]*?)<\/script>/)[1];
function Element(dataset={}){return {dataset,children:[],attr:{},textContent:"",disabled:false,setAttribute(k,v){this.attr[k]=v;},replaceChildren(...nodes){this.children=nodes;},addEventListener(k,v){this[k]=v;}};}
async function check(crypto){
 const ids=Object.fromEntries([...html.matchAll(/ id="([^"]+)"/g)].map(a=>[a[1],Element()]));
 const variants=["clean","changed","missing","unbound"].map(c=>Element({case:c}));
 const ctx=vm.createContext({TextEncoder,crypto,document:{getElementById:k=>ids[k],querySelectorAll:s=>s==="[data-case]"?variants:[],createElement:()=>Element()}});
 vm.runInContext(js,ctx);
 for(const s of ["","abc","A".repeat(55),"A".repeat(56),"A".repeat(64),"x".repeat(1001),"🚀"]){
  const digest=await vm.runInContext("sha(enc.encode("+JSON.stringify(s)+"))",ctx);
  assert.equal(digest,createHash("sha256").update(s).digest("hex"));
 }
 assert.equal(vm.runInContext('detectProfile([...examples.sony.files,...examples.blackmagic.files]).label',ctx),"Format ambiguous");
 assert.equal(vm.runInContext('detectProfile(examples.sony.files.filter(([p])=>!p.endsWith(".PPN"))).key',ctx),null);
 assert.equal(vm.runInContext('detectProfile([examples.blackmagic.files[0],examples.blackmagic.files[0],examples.blackmagic.files.at(-1)]).key',ctx),null);
 for(const [index,n,format] of [[1,4,"Sony XDCAM-style"],[2,74,"Blackmagic CinemaDNG"]]){
  assert.equal(ids.sampleName.textContent,"Sample 0"+index+" of 03");assert.equal(ids.fileList.children.length,n);
  assert.equal(ids.baselineHash.textContent,"Not recorded");assert.equal(ids.ingest.disabled,true);assert.equal(ids.verify.disabled,true);
  await vm.runInContext("ingest()",ctx);assert.equal(ids.baselineHash.textContent,"Not recorded");
  ids.inspect.click();assert.equal(ids.detectedProfile.textContent,"Detected: "+format);assert.equal(ids.ingest.disabled,false);
  await ids.ingest.click();const hash=ids.baselineHash.textContent;assert.match(hash,/^[0-9a-f]{64}$/);assert.equal(ids.verify.disabled,false);
  for(const [i,variant] of variants.entries()){
   variant.click();await ids.verify.click();const out=ids.candidateHash.textContent;
   const expect=["Match:","Mismatch: file changed","Mismatch: file missing","Unverified:"][i];
   assert.ok(ids.resultTitle.textContent.startsWith(expect),ids.resultTitle.textContent);
   assert.equal(out===hash,i===0||i===3);assert.equal(ids.diffList.children.length,i===1||i===2?1:0);
  }
  ids.nextSample.click();
 }
 assert.equal(ids.sampleName.textContent,"Sample 03 of 03");
 ids.inspect.click();assert.equal(ids.detectedProfile.textContent,"Codec not yet available");assert.equal(ids.vaultStatus.textContent,"Offload unavailable");assert.equal(ids.ingest.disabled,true);assert.equal(ids.verify.disabled,true);
 await vm.runInContext("ingest()",ctx);assert.equal(ids.baselineHash.textContent,"Not recorded");
 ids.reset.click();assert.equal(ids.sampleName.textContent,"Sample 01 of 03");assert.equal(ids.detectedProfile.hidden,true);assert.equal(ids.verify.disabled,true);assert.equal(ids.baselineHash.textContent,"Not recorded");
}
Promise.all([check(webcrypto),check(undefined)]).then(()=>console.log("PASS: native and fallback SHA-256; reference vectors, structural detection/confirmation, 2 profiles × 4 comparisons, rejection, and reset.")).catch(e=>{console.error(e);process.exitCode=1;});
