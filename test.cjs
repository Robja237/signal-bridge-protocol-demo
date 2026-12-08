const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict"),{createHash,webcrypto}=require("node:crypto");
const html=fs.readFileSync("index.html","utf8"), js=html.match(/<script>([\s\S]*?)<\/script>/)[1];
function Element(dataset={}){return {dataset,children:[],attr:{},textContent:"",disabled:false,setAttribute(k,v){this.attr[k]=v;},replaceChildren(...nodes){this.children=nodes;},addEventListener(k,v){this[k]=v;}};}
async function check(crypto){
 const ids=Object.fromEntries([...html.matchAll(/ id="([^"]+)"/g)].map(a=>[a[1],Element()]));
 const cams=["sony","blackmagic"].map(camera=>Element({camera})),variants=["clean","changed","missing","unbound"].map(c=>Element({case:c}));
 const ctx=vm.createContext({TextEncoder,crypto,document:{getElementById:k=>ids[k],querySelectorAll:s=>s==="[data-camera]"?cams:variants,createElement:()=>Element()}});
 vm.runInContext(js,ctx);
 ctx.runHash=async s=>vm.runInContext("sha(enc.encode("+JSON.stringify(s)+"))",ctx);
 for(const s of ["","abc","A".repeat(55),"A".repeat(56),"A".repeat(64),"x".repeat(1001),"🚀"]){assert.equal(await ctx.runHash(s),createHash("sha256").update(s).digest("hex"));}
 for(const cam of cams){cam.click();assert.equal(ids.verify.disabled,true);assert.equal(ids.fileList.children.length,cam.dataset.camera==="sony"?4:74);
  await ids.ingest.click();const hash=ids.baselineHash.textContent;assert.match(hash,/^[0-9a-f]{64}$/);assert.equal(ids.verify.disabled,false);
  for(const [i,variant] of variants.entries()){variant.click();await ids.verify.click();const out=ids.candidateHash.textContent;
   const expect=["Match:","Mismatch: file changed","Mismatch: file missing","Unverified:"][i];assert.ok(ids.resultTitle.textContent.startsWith(expect),ids.resultTitle.textContent);assert.equal(out===hash,i===0||i===3);assert.equal(ids.diffList.children.length,i===1||i===2?1:0);
  }
 }
 ids.reset.click();assert.equal(ids.verify.disabled,true);assert.equal(ids.baselineHash.textContent,"Not recorded");
}
Promise.all([check(webcrypto),check(undefined)]).then(()=>console.log("PASS: 2 hashing implementations, 7 known reference comparisons each, 2 camera packages × 4 scenarios each, camera selection, button gating and reset.")).catch(e=>{console.error(e);process.exitCode=1;});