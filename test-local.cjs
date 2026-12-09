"use strict";
const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict"),{createHash,webcrypto}=require("node:crypto");
const CameraLocal=require("./camera-local.js");
const mp4=Buffer.from("00000018667479706d703432000000006d70343269736f6d","hex");
const ext=(tag,...parts)=>{const p=Buffer.concat(parts),h=Buffer.alloc(8);h.writeUInt32BE(8+p.length);h.write(tag,4);return Buffer.concat([h,p]);};
function testVideo(tag){
 const hdlr=Buffer.alloc(12);hdlr.write("vide",8);
 const stsd=Buffer.alloc(8);stsd.writeUInt32BE(1,4);
 return Buffer.concat([mp4,ext("moov",ext("trak",ext("mdia",ext("hdlr",hdlr),ext("minf",ext("stbl",ext("stsd",stsd,ext(tag,Buffer.alloc(78))))))))]);
}
const wave=Buffer.from("524946462400000057415645","hex");
function dng(maker="Blackmagic Design",version=true){
 const txt=Buffer.from(maker+"\0"), count=version?2:1, ptr=8+2+12*count+4;
 const b=Buffer.alloc(ptr+txt.length);b.write("II");b.writeUInt16LE(42,2);b.writeUInt32LE(8,4);b.writeUInt16LE(count,8);
 b.writeUInt16LE(271,10);b.writeUInt16LE(2,12);b.writeUInt32LE(txt.length,14);b.writeUInt32LE(ptr,18);txt.copy(b,ptr);
 if(version){b.writeUInt16LE(50706,22);b.writeUInt16LE(1,24);b.writeUInt32LE(4,26);b[30]=1;b[31]=4;}
 return b;
}
const file=(path,data)=>Object.defineProperty(new File([data],path.split("/").at(-1)), "webkitRelativePath",{value:path});
const sony=(root="BPAV",media=mp4)=>[
 file(root+"/MEDIAPRO.XML","<?xml version='1.0'?><media/>"),
 file(root+"/CLPR/AB12/AB12.MP4",media),file(root+"/CLPR/AB12/AB12M01.XML","<clip/>"),file(root+"/CLPR/AB12/AB12I01.PPN","index")
];
const cinema=(root="A001",maker="Blackmagic Design",frames=[1,2,3],version=true)=>[
 ...frames.map(n=>file(root+"/A001_C001_"+String(n).padStart(6,"0")+".DNG",dng(maker,version))),
 file(root+"/A001_C001.WAV",wave)
];
async function run(){
 for(const input of [sony(),sony("Original/BPAV")])
  assert.equal((await CameraLocal.inspect(CameraLocal.prepare(input,true))).key,"sony");
 assert.equal((await CameraLocal.inspect(CameraLocal.prepare(sony().slice(1),true))).label,"Package incomplete or inconsistent");
 assert.equal((await CameraLocal.inspect(CameraLocal.prepare(sony("BPAV",Buffer.from("Not a real MP4")),true))).key,null);
 assert.equal((await CameraLocal.inspect(CameraLocal.prepare(sony(),false))).key,null);
 assert.match((await CameraLocal.inspect(CameraLocal.prepare([...sony(),...cinema()],true))).reason,/mixes camera packages/);
 assert.equal((await CameraLocal.inspect(CameraLocal.prepare(cinema(),true))).key,"blackmagic");
 assert.equal((await CameraLocal.inspect(CameraLocal.prepare(cinema(),false))).key,"blackmagic");
 for(const inputs of [cinema("A001","Other"),cinema("A001","Blackmagic Design",[1,3]),cinema("A001","Blackmagic Design",[1,2],false),cinema().slice(0,-1)])
  assert.equal((await CameraLocal.inspect(CameraLocal.prepare(inputs,false))).label,"Package incomplete or inconsistent");
 assert.throws(()=>CameraLocal.prepare([file("bad\\name.MP4",mp4)],false),/invalid relative path/);
 assert.throws(()=>CameraLocal.prepare([file("F.DNG",dng()),file("f.dng",dng())],false),/same path/);
 assert.throws(()=>CameraLocal.prepare([{name:"big",size:129*1024*1024}],false),/128 MiB/);
 assert.throws(()=>CameraLocal.prepare([file("file.DNG",dng())],true),/did not preserve/);
 const html=fs.readFileSync(require("node:path").join(__dirname,"index.html"),"utf8");
 const js=html.match(/<script>([\s\S]*?)<\/script>/)[1];
 const E=()=>({children:[],hidden:false,dataset:{},attrs:{},setAttribute(k,v){this.attrs[k]=v},replaceChildren(...c){this.children=c},addEventListener(k,v){this[k]=v}});
 const ids=Object.fromEntries([...html.matchAll(/ id="([^"]+)"/g)].map(m=>[m[1],E()]));
 const ctx=vm.createContext({CameraLocal,TextEncoder,File,crypto:webcrypto,document:{getElementById:k=>ids[k],querySelectorAll:()=>[],createElement:E}});
 vm.runInContext(js,ctx);
 for(const [profile,source] of [["sony",sony()],["blackmagic",cinema()]]){
  ctx.source=source;
  await vm.runInContext("sourcePicked(source,true)",ctx);
  assert.equal(ids.detectedProfile.textContent,"Camera profile match: "+CameraLocal.labels[profile]);
  assert.equal(ids.ingest.disabled,false);assert.equal(ids.verify.disabled,true);
  await ids.ingest.click();
  const receipt=vm.runInContext("receipt",ctx);
  assert.equal(receipt.source,"local-camera-package");assert.equal(receipt.profile,profile);assert.equal(receipt.signed,false);
  assert.equal(receipt.evidence.videoFormat,profile==="sony"?"mp4-container-only":"cinema-dng-headers");
  assert.equal(receipt.evidence.cardOrigin,"not-verified");
  assert.equal(receipt.evidence.captureTime,"not-verified");
  assert.equal(receipt.evidence.offloadTimeSource,"browser-clock-not-independently-timestamped");
  assert.ok(receipt.files.every(x=>/^[a-f0-9]{64}$/.test(x.sha256)));
  const sourceRows=CameraLocal.prepare(source,true,profile);
  for(const r of receipt.files){
   const buf=await sourceRows.find(([p])=>p===r.path)[1].arrayBuffer();
   assert.equal(r.bytes,buf.byteLength);assert.equal(r.sha256,createHash("sha256").update(Buffer.from(buf)).digest("hex"));
  }
  assert.equal(ids.saveReceipt.hidden,false);
  vm.runInContext("copyPicked(source,true)",ctx);
  await ids.verify.click();assert.match(ids.resultTitle.textContent,/^Match:/);
  ctx.changed=source.map((f,i)=>i===0?file(f.webkitRelativePath,"new contents"):f);
  vm.runInContext("copyPicked(changed,true)",ctx);
  await ids.verify.click();assert.equal(ids.resultTitle.textContent,"Mismatch: file changed");
  ctx.missing=source.slice(0,-1);vm.runInContext("copyPicked(missing,true)",ctx);
  await ids.verify.click();assert.equal(ids.resultTitle.textContent,"Mismatch: file missing");
  ids.reset.click();assert.equal(ids.saveReceipt.hidden,true);assert.equal(ids.baselineHash.textContent,"Not recorded");
 }
 ids.expectedFormat.value="sony";ctx.source=sony("BPAV",testVideo("xdv1"));
 await vm.runInContext("sourcePicked(source,true)",ctx);
 assert.equal(ids.detectedProfile.textContent,"Expected format matches: Sony XDCAM EX");
 assert.match(ids.detectionReason.textContent,/video track metadata also identifies MPEG-2/);
 await ids.ingest.click();assert.equal(vm.runInContext("receipt.expectedProfile",ctx),"sony");assert.equal(vm.runInContext("receipt.evidence.videoFormat",ctx),"mpeg2-track-metadata");
 assert.equal(ids.expectedFormat.disabled,true);
 ids.reset.click();assert.equal(ids.expectedFormat.value,"auto");
 ids.expectedFormat.value="sony";ctx.source=sony("BPAV",testVideo("avc1"));
 await vm.runInContext("sourcePicked(source,true)",ctx);
 assert.equal(ids.detectedProfile.textContent,"Expected codec not confirmed");assert.equal(ids.ingest.disabled,true);
 ids.expectedFormat.value="auto";await ids.expectedFormat.change();
 assert.equal(ids.detectedProfile.textContent,"Camera profile match: Sony XDCAM EX");assert.equal(ids.ingest.disabled,false);
 ids.expectedFormat.value="blackmagic";await ids.expectedFormat.change();
 assert.equal(ids.detectedProfile.textContent,"Expected format does not match");assert.equal(ids.ingest.disabled,true);
 ids.expectedFormat.value="blackmagic";ctx.source=cinema();
 await vm.runInContext("sourcePicked(source,true)",ctx);
 assert.equal(ids.detectedProfile.textContent,"Expected format matches: Blackmagic CinemaDNG");assert.equal(ids.ingest.disabled,false);
 ctx.oversize=[{name:"big",size:129*1024*1024}];await vm.runInContext("sourcePicked(oversize,false)",ctx);
 assert.equal(ids.detectedProfile.textContent,"Selection exceeds demo limits");assert.equal(ids.ingest.disabled,true);
 ctx.incomplete=cinema().slice(0,-1);await vm.runInContext("sourcePicked(incomplete,false)",ctx);
 assert.equal(ids.detectedProfile.textContent,"Package incomplete or inconsistent");assert.equal(ids.ingest.disabled,true);
 ctx.unsupported=[file("Export.MOV",mp4)];await vm.runInContext("sourcePicked(unsupported,false)",ctx);
 assert.equal(ids.detectedProfile.textContent,"Codec not yet available");assert.equal(ids.ingest.disabled,true);assert.equal(ids.verify.disabled,true);
 console.log("PASS: native-like binary fixtures, unsupported/malformed/mixed inputs, real SHA-256 byte comparison, receipt, reset.");
}
run().catch(e=>{console.error(e);process.exitCode=1});
