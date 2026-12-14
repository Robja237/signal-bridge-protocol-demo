'use strict';
const CameraLocal=(()=>{
 const MiB=1024*1024, maxFile=128*MiB, maxTotal=512*MiB, maxCount=2000, maxDiscoveryCount=20000;
 const labels={sony:'Sony XDCAM EX',blackmagic:'Blackmagic CinemaDNG'};
 const issue=(code,label,reason)=>({key:null,code,label,reason});
 const unavailable=reason=>issue('unsupported','Codec not yet available',reason);
 const incomplete=reason=>issue('incomplete','Package incomplete or inconsistent',reason);
 const inputError=(code,message)=>Object.assign(new Error(message),{code});
 const selectionIssue=error=>issue(error?.code||'unreadable',{
  limit:'Selection exceeds demo limits',scanLimit:'Too many files to scan',mixed:'Multiple camera packages found',paths:'Folder paths not available',empty:'No files selected',
  duplicate:'Duplicate file paths',invalid:'Invalid file path'
 }[error?.code]||'Selection could not be checked',error?.message||'Choose the package again.');

 const ascii=bytes=>String.fromCharCode(...bytes);
 const utf8=new TextDecoder();
 const ignored=n=>n==='.DS_Store'||n==='Thumbs.db'||n.startsWith('._');
 const unsorted=(list,folder)=>{
  const rows=Array.from(list,f=>[folder?(f.webkitRelativePath||f.name):f.name,f]);
  if(rows.some(([p])=>!p||p.includes('\\')||p.split('/').some(x=>!x||x==='.'||x==='..')))throw inputError('invalid','A selected file has an invalid relative path.');
  return rows.filter(([p])=>!p.split('/').some(ignored));
 };
 const overOffloadLimit=rows=>rows.length>maxCount||rows.some(([,f])=>f.size>maxFile)||rows.reduce((n,[,f])=>n+f.size,0)>maxTotal;
 function prepare(list,folder,key,{detectOnly=false}={}){
  const rows=unsorted(list,folder);
  if(!rows.length)throw inputError('empty','No camera files were selected.');
  if(detectOnly&&rows.length>maxDiscoveryCount)
   throw inputError('scanLimit','Choose the BPAV folder itself if the selected volume has more than 20,000 files.');
  if(!detectOnly&&overOffloadLimit(rows))
   throw inputError('limit','For this demo, choose a short clip: up to 128 MiB per file, 512 MiB per package and 2,000 files.');
  if(folder&&rows.some(([p])=>!p.includes('/')))throw inputError('paths','This picker did not preserve folder paths. Try a desktop browser for folder selection, or select the DNG and WAV files for a Blackmagic clip.');
  let normalized=rows;
  if(folder){
   const first=rows[0][0].split('/')[0];
   if(detectOnly&&key!=='blackmagic'){
    const roots=new Set();
    for(const [p] of rows){
     const parts=p.split('/');
     const at=parts.findIndex(x=>x.toUpperCase()==='BPAV');
     if(at<0||at+1>=parts.length)continue;
     let before=parts.slice(0,at).map(p=>p.toUpperCase());
     if(before[0]===first.toUpperCase()&&!['PRIVATE','SONY'].includes(before[0]))before=before.slice(1);
     if(['','PRIVATE','SONY','PRIVATE/SONY'].includes(before.join('/')))roots.add(parts.slice(0,at+1).join('/'));
    }
    if(roots.size>1)throw inputError('mixed','Choose one camera card or BPAV package at a time.');
    if(roots.size===1){
     const root=[...roots][0];
     if(rows.some(([p])=>!p.startsWith(root+'/')&&/\.DNG$/i.test(p)))
      throw inputError('mixed','This selection mixes camera packages. Choose the Sony BPAV folder directly.');
     normalized=rows.filter(([p])=>p.startsWith(root+'/')).map(([p,f])=>['BPAV'+p.slice(root.length),f]);
    }
   }
   if(normalized===rows&&rows.every(([p])=>p.startsWith(first+'/'))&&!(first.toUpperCase()==='BPAV'&&key!=='blackmagic')){
    normalized=rows.map(([p,f])=>[p.slice(first.length+1),f]);
   }
  }
  if(new Set(normalized.map(([p])=>p.toUpperCase())).size!==normalized.length)throw inputError('duplicate','Some files share the same path or name. Select one complete package.');
  return normalized;
 }
 async function mp4(file){
  const b=new Uint8Array(await file.slice(0,4096).arrayBuffer()),v=new DataView(b.buffer);
  for(let at=0;at+8<=b.length;){
   const size=v.getUint32(at);
   if(size<8||size>file.size-at)return false;
   if(ascii(b.subarray(at+4,at+8))==='ftyp')return size>=16&&at+16<=b.length;
   if(size>b.length-at)return false;
   at+=size;
  }
  return false;
 }
 // Check a declared Sony format against the MP4 video sample description, not
 // only the MP4 extension or container header. This reads bounded metadata.
 function mp4Box(view,at,end){
  if(end-at<8)return null;
  const type=ascii(new Uint8Array(view.buffer,view.byteOffset+at+4,4));
  let size=view.getUint32(at),head=8;
  if(size===1){
   if(view.byteLength-at<16||end-at<16)return null;
   const large=view.getBigUint64(at+8);
   if(large>BigInt(end-at))return null;
   size=Number(large);head=16;
  }else if(size===0)size=end-at;
  if(size<head||size>end-at)return null;
  return {type,start:at+head,end:at+size};
 }
 function children(view,start,end){
  const list=[];
  for(let at=start;at<end&&list.length<256;){
   const box=mp4Box(view,at,end);
   if(!box)return [];
   list.push(box);at=box.end;
  }
  return list.at(-1)?.end===end?list:[];
 }
 function descriptorType(view,start,end,depth=0){
  if(depth>3)return null;
  for(let at=start;at<end;){
   const id=view.getUint8(at++);let size=0,done=false;
   for(let i=0;i<4&&at<end;i++){
    const b=view.getUint8(at++);size=(size<<7)|(b&127);
    if(!(b&128)){done=true;break;}
   }
   if(!done||at+size>end)return null;
   const stop=at+size;
   if(id===4&&size>=13)return view.getUint8(at);
   if(id===3&&size>=3){
    const flags=view.getUint8(at+2);
    let sub=at+3+(flags&128?2:0);
    if(flags&64){if(sub>=stop)return null;sub+=1+view.getUint8(sub);}
    if(flags&32)sub+=2;
    if(sub<=stop){const found=descriptorType(view,sub,stop,depth+1);if(found!==null)return found;}
   }
   at=stop;
  }
  return null;
 }
 function sampleIsMpeg2(view,entry){
  if(entry.end-entry.start<78)return false;
  if(/^(?:xdv[1-9a-f]|mp2v|m2v1|hdv[1-9a])$/.test(entry.type))return true;
  if(entry.type!=='mp4v')return false;
  const esds=children(view,entry.start+78,entry.end).find(x=>x.type==='esds');
  if(!esds||esds.end-esds.start<5)return false;
  const id=descriptorType(view,esds.start+4,esds.end);
  return id!==null&&id>=0x60&&id<=0x65;
 }
 async function sonyVideoCodec(file){
  if(!await mp4(file))return false;
  for(let offset=0,boxes=0;offset+8<=file.size&&boxes<64;boxes++){
   const head=new DataView(await file.slice(offset,offset+16).arrayBuffer());
   const localBox=mp4Box(head,0,file.size-offset);
   if(!localBox)return false;
   if(localBox.type==='moov'){
    if(localBox.end-localBox.start>2*MiB)return false;
    const view=new DataView(await file.slice(offset+localBox.start,offset+localBox.end).arrayBuffer());
    const find=(b,type)=>children(view,b.start,b.end).find(x=>x.type===type);
    let streams=0;
    for(const trak of children(view,0,view.byteLength).filter(x=>x.type==='trak')){
     const mdia=find(trak,'mdia'),handler=mdia&&find(mdia,'hdlr');
     if(!handler||handler.end-handler.start<12)continue;
     if(ascii(new Uint8Array(view.buffer,handler.start+8,4))!=='vide')continue;
     const minf=find(mdia,'minf'),stbl=minf&&find(minf,'stbl'),stsd=stbl&&find(stbl,'stsd');
     if(!stsd||stsd.end-stsd.start<8)return false;
     const list=children(view,stsd.start+8,stsd.end),count=view.getUint32(stsd.start+4);
     if(!count||list.length!==count||!list.every(x=>sampleIsMpeg2(view,x)))return false;
     streams++;
    }
    return streams>0;
   }
   offset+=localBox.end;
  }
  return false;
 }
 async function sonyCodecEvidence(rows,preview){
  const clips=rows.filter(([p])=>/\.mp4$/i.test(p)).sort(([a],[b])=>a.localeCompare(b));
  const n=Math.min(clips.length,preview?5:clips.length);
  let matches=0;
  for(let i=0;i<n;i++){
   const at=n===1?0:Math.round(i*(clips.length-1)/(n-1));
   if(await sonyVideoCodec(clips[at][1]))matches++;
  }
  return {checked:n,confirmed:matches,total:clips.length};
 }
 async function detect(list,folder){
  const rows=prepare(list,folder,undefined,{detectOnly:true});
  const limited=overOffloadLimit(rows);
  const found=await inspect(rows);
  if(found.key==='sony'){
   const codec=await sonyCodecEvidence(rows,limited);
   const coverage=codec.checked+(codec.checked===1?' clip header checked':' clip headers checked');
   if(!codec.checked||codec.confirmed!==codec.checked){
    return {rows,limited,found:issue('codec-unconfirmed','Sony BPAV layout detected · codec not confirmed',
     found.reason+' MPEG-2 was not confirmed in every checked video track ('+codec.confirmed+' of '+codec.checked+'). The exact camera model is not verified.')};
   }
   found.codecEvidence=codec.checked===codec.total?'mpeg2-track-metadata':'mpeg2-sampled-metadata';
   found.reason+=' The MP4 video track metadata also identifies MPEG-2 ('+coverage+' of '+codec.total+' clips). The exact camera model is not verified.';
  }
  return {rows,limited,found};
 }
 async function xml(file){
  const s=utf8.decode(await file.slice(0,1024).arrayBuffer());
  return /^\s*<(?:\?xml\s|[A-Za-z_:][\w:.-]*(?:\s|\/?>))/.test(s);
 }
 async function wave(file){
  const b=new Uint8Array(await file.slice(0,12).arrayBuffer());
  return b.length===12&&['RIFF','RF64'].includes(ascii(b.subarray(0,4)))&&ascii(b.subarray(8,12))==='WAVE';
 }
 async function dng(file){
  const b=new Uint8Array(await file.slice(0,8).arrayBuffer());
  if(b.length!==8)return null;
  const byteOrder=ascii(b.subarray(0,2)),little=byteOrder==='II';
  if(!little&&byteOrder!=='MM')return null;
  const header=new DataView(b.buffer);
  if(header.getUint16(2,little)!==42)return null;
  const off=header.getUint32(4,little);
  if(off<8||off>file.size-2)return null;
  const count=new DataView(await file.slice(off,off+2).arrayBuffer()).getUint16(0,little);
  if(!count||count>4096||off+2+count*12>file.size)return null;
  const entries=new DataView(await file.slice(off+2,off+2+count*12).arrayBuffer());
  let isDng=false,maker='';
  for(let i=0;i<entries.byteLength;i+=12){
   const tag=entries.getUint16(i,little),type=entries.getUint16(i+2,little),len=entries.getUint32(i+4,little);
   if(tag===50706&&type===1&&len===4&&entries.getUint8(i+8)>0)isDng=true;
   if(tag===271&&type===2&&len>0&&len<=512){
    let bytes;
    if(len<=4)bytes=new Uint8Array(entries.buffer,i+8,len);
    else{
     const ptr=entries.getUint32(i+8,little);
     if(ptr<=file.size-len)bytes=new Uint8Array(await file.slice(ptr,ptr+len).arrayBuffer());
    }
    if(bytes)maker=utf8.decode(bytes).split('\0')[0].trim();
   }
  }
  return isDng?{maker}:null;
 }
 async function inspect(rows){
  const lookup=new Map(rows.map(([p,f])=>[p.toUpperCase(),f]));
  const paths=[...lookup.keys()];
  const hasSony=paths.some(p=>p.startsWith('BPAV/'));
  const hasDng=paths.some(p=>p.endsWith('.DNG'));
  if(hasSony&&hasDng)return issue('mixed','Mixed camera packages','This selection mixes camera packages. Choose one native package at a time.');
  if(hasSony){
   const clips=paths.filter(p=>p.endsWith('.MP4'));
   const media=lookup.get('BPAV/MEDIAPRO.XML');
   if(!media||!clips.length||!(await xml(media))||paths.some(p=>!p.startsWith('BPAV/')||/\.(MOV|AVI|MXF|MTS|MKV|BRAW|R3D|WEBM)$/.test(p)))
    return incomplete('This Sony package is incomplete or includes unsupported media. Select the original BPAV folder with its clip folders and media index.');
   for(const clip of clips){
    const m=/^BPAV\/CLPR\/([^/]+)\/([^/]+)\.MP4$/.exec(clip);
    const stem=m&&'BPAV/CLPR/'+m[1]+'/'+m[2];
    const side=stem&&lookup.get(stem+'M01.XML'),index=stem&&lookup.get(stem+'I01.PPN');
    if(!m||m[1]!==m[2]||!index?.size||!side||!(await xml(side))||!(await mp4(lookup.get(clip))))
     return incomplete('The Sony profile requires native MP4 clips with their matching XML and PPN sidecars. An exported or renamed MP4 isn’t enough.');
   }
   return {key:'sony',label:'Camera profile match: '+labels.sony,reason:'Found the BPAV media index, native clip folders, expected XML and PPN sidecars, and MP4 container headers.'};
  }
  if(hasDng){
   const frames=paths.filter(p=>p.endsWith('.DNG')),wavs=paths.filter(p=>p.endsWith('.WAV'));
   const split=p=>{const n=p.lastIndexOf('/');return [p.slice(0,n+1),p.slice(n+1)]};
   const [dir,name]=split(frames[0]);
   const m=/^(.*?)(\d{2,})\.DNG$/.exec(name);
   const sameAudioFolder=wavs.length===1&&split(wavs[0])[0]===dir;
   if(!m||frames.length<2||!sameAudioFolder||paths.some(p=>split(p)[0]!==dir||!/\.(DNG|WAV|XML|TXT|JSON|XMP)$/.test(p)))
    return incomplete('Select one native Blackmagic CinemaDNG clip folder, or select its numbered DNG frames together with the matching WAV. This preview does not support silent CinemaDNG or BRAW.');
   const frameNumbers=[];
   let foundMaker=false;
   for(const p of frames){
    const n=/^(.*?)(\d{2,})\.DNG$/.exec(split(p)[1]);
    if(!n||n[1]!==m[1]||n[2].length>12)return incomplete('The DNGs do not form a single numbered clip sequence.');
    frameNumbers.push(Number(n[2]));
    const result=await dng(lookup.get(p));
    if(!result||(result.maker&&!/BLACKMAGIC/i.test(result.maker)))return incomplete('The files did not pass this preview’s CinemaDNG header and camera metadata checks.');
    foundMaker||=!!result.maker;
   }
   frameNumbers.sort((a,b)=>a-b);
   if(!foundMaker||frameNumbers.some((n,i)=>i>0&&n!==frameNumbers[i-1]+1)||!(await wave(lookup.get(wavs[0]))))
     return incomplete('The clip is missing Blackmagic camera metadata, has a gap in the numbered frames, or lacks a supported WAV.');
   return {key:'blackmagic',label:'Camera profile match: '+labels.blackmagic,reason:'Found a continuous numbered sequence with DNG headers, Blackmagic maker metadata, and a companion WAV.'};
  }
  return unavailable('No supported camera package was found. A single exported clip cannot identify its camera. Choose an original Sony BPAV folder or a Blackmagic CinemaDNG clip with its companion WAV.');
 }
 return {prepare,inspect,labels,unavailable,selectionIssue,detect};
})();
if(typeof module!=='undefined')module.exports=CameraLocal;
