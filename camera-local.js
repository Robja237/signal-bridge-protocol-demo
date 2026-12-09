'use strict';
const CameraLocal=(()=>{
 const MiB=1024*1024, maxFile=128*MiB, maxTotal=512*MiB, maxCount=2000;
 const labels={sony:'Sony XDCAM EX',blackmagic:'Blackmagic CinemaDNG'};
 const unavailable=reason=>({key:null,label:'Codec not yet available',reason});
 const ascii=bytes=>String.fromCharCode(...bytes);
 const utf8=new TextDecoder();
 const ignored=n=>n==='.DS_Store'||n==='Thumbs.db'||n.startsWith('._');
 const unsorted=(list,folder)=>{
  const rows=Array.from(list,f=>[folder?(f.webkitRelativePath||f.name):f.name,f]);
  if(rows.some(([p])=>!p||p.includes('\\')||p.split('/').some(x=>!x||x==='.'||x==='..')))throw Error('A selected file has an invalid relative path.');
  return rows.filter(([p])=>!p.split('/').some(ignored));
 };
 function prepare(list,folder,key){
  const rows=unsorted(list,folder);
  if(!rows.length)throw Error('No camera files were selected.');
  if(rows.length>maxCount||rows.some(([,f])=>f.size>maxFile)||rows.reduce((n,[,f])=>n+f.size,0)>maxTotal)
   throw Error('For this demo, choose a short clip: up to 128 MiB per file, 512 MiB per package and 2,000 files.');
  if(folder&&rows.some(([p])=>!p.includes('/')))throw Error('This picker did not preserve folder paths. Try a desktop browser for folder selection, or select the DNG and WAV files for a Blackmagic clip.');
  let normalized=rows;
  if(folder){
   const first=rows[0][0].split('/')[0];
   if(rows.every(([p])=>p.startsWith(first+'/'))&&!(first.toUpperCase()==='BPAV'&&key!=='blackmagic')){
    normalized=rows.map(([p,f])=>[p.slice(first.length+1),f]);
   }
  }
  if(new Set(normalized.map(([p])=>p.toUpperCase())).size!==normalized.length)throw Error('Some files share the same path or name. Select one complete package.');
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
  if(hasSony&&hasDng)return unavailable('This selection mixes camera packages. Choose one native package at a time.');
  if(hasSony){
   const clips=paths.filter(p=>p.endsWith('.MP4'));
   const media=lookup.get('BPAV/MEDIAPRO.XML');
   if(!media||!clips.length||!(await xml(media))||paths.some(p=>!p.startsWith('BPAV/')||/\.(MOV|AVI|MXF|MTS|MKV|BRAW|R3D|WEBM)$/.test(p)))
    return unavailable('This Sony package is incomplete or includes unsupported media. Select the original BPAV folder with its clip folders and media index.');
   for(const clip of clips){
    const m=/^BPAV\/CLPR\/([^/]+)\/([^/]+)\.MP4$/.exec(clip);
    const stem=m&&'BPAV/CLPR/'+m[1]+'/'+m[2];
    const side=stem&&lookup.get(stem+'M01.XML'),index=stem&&lookup.get(stem+'I01.PPN');
    if(!m||m[1]!==m[2]||!index?.size||!side||!(await xml(side))||!(await mp4(lookup.get(clip))))
     return unavailable('The Sony profile requires native MP4 clips with their matching XML and PPN sidecars. An exported or renamed MP4 isn’t enough.');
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
    return unavailable('Select one native Blackmagic CinemaDNG clip folder, or select its numbered DNG frames together with the matching WAV. This preview does not support silent CinemaDNG or BRAW.');
   const frameNumbers=[];
   let foundMaker=false;
   for(const p of frames){
    const n=/^(.*?)(\d{2,})\.DNG$/.exec(split(p)[1]);
    if(!n||n[1]!==m[1]||n[2].length>12)return unavailable('The DNGs do not form a single numbered clip sequence.');
    frameNumbers.push(Number(n[2]));
    const result=await dng(lookup.get(p));
    if(!result||(result.maker&&!/BLACKMAGIC/i.test(result.maker)))return unavailable('The files did not pass this preview’s CinemaDNG header and camera metadata checks.');
    foundMaker||=!!result.maker;
   }
   frameNumbers.sort((a,b)=>a-b);
   if(!foundMaker||frameNumbers.some((n,i)=>i>0&&n!==frameNumbers[i-1]+1)||!(await wave(lookup.get(wavs[0]))))
     return unavailable('The clip is missing Blackmagic camera metadata, has a gap in the numbered frames, or lacks a supported WAV.');
   return {key:'blackmagic',label:'Camera profile match: '+labels.blackmagic,reason:'Found a continuous numbered sequence with DNG headers, Blackmagic maker metadata, and a companion WAV.'};
  }
  return unavailable('No supported camera package was found. A single exported clip cannot identify its camera. Choose an original Sony BPAV folder or a Blackmagic CinemaDNG clip with its companion WAV.');
 }
 return {prepare,inspect,labels,unavailable};
})();
if(typeof module!=='undefined')module.exports=CameraLocal;
