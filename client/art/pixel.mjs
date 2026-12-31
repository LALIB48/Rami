// Planche pixel art originale, reproductible sans dépendance : node client/art/pixel.mjs
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';
const palette = {
  cyan: '#23e5ff', pink: '#ff179e', gold: '#ffdd2e', blue: '#263cbc',
  violet: '#6534c5', ink: '#14154e', red: '#d51f59', cream: '#fff7dd',
};
function image(w, h) {
  const rgba = Buffer.alloc(w * h * 4);
  function rect(x,y,a,b,color) {
    const hex = color.slice(1);
    const c = Buffer.from(hex.length===6 ? hex+'ff' : hex,'hex');
    for(let j=Math.max(0,y);j<Math.min(h,y+b);j++)
      for(let i=Math.max(0,x);i<Math.min(w,x+a);i++) c.copy(rgba,(j*w+i)*4);
  }
  function line(x,y,xx,yy,color) {
    const dx=Math.abs(xx-x), dy=-Math.abs(yy-y), sx=x<xx?1:-1, sy=y<yy?1:-1;
    let e=dx+dy;
    while(true) {rect(x,y,1,1,color);if(x===xx&&y===yy) break;
      const t=2*e;if(t>=dy){e+=dy;x+=sx;}if(t<=dx){e+=dx;y+=sy;}
    }
  }
  function png(name) {
    const crc = (b) => {let c=0xffffffff;for(const x of b){c^=x;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;};
    const chunk=(type,data)=>{const a=Buffer.from(type), n=Buffer.alloc(4), end=Buffer.alloc(4);n.writeUInt32BE(data.length);end.writeUInt32BE(crc(Buffer.concat([a,data])));return Buffer.concat([n,a,data,end]);};
    const hdr=Buffer.alloc(13);hdr.writeUInt32BE(w);hdr.writeUInt32BE(h,4);hdr[8]=8;hdr[9]=6;
    const rows=Buffer.alloc((w*4+1)*h);for(let y=0;y<h;y++)rgba.copy(rows,y*(w*4+1)+1,y*w*4,(y+1)*w*4);
    writeFileSync(new URL('../assets/'+name,import.meta.url), Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',hdr),chunk('IDAT',deflateSync(rows)),chunk('IEND',Buffer.alloc(0))]));
  }
  return {rect,line,png};
}
const pips=[
  ['0001000','0011100','0111110','1111111','1111111','0011100','0111110'],
  ['0110110','1111111','1111111','0111110','0011100','0001000','0000000'],
  ['0001000','0011100','0111110','1111111','0111110','0011100','0001000'],
  ['0011100','0011100','0111110','1111111','1111111','0001000','0111110'],
];
// Trois personnages géométriques distincts (valet, dame, roi) et un bouffon.
const figures=[
  ['....CCC....','...CCCCCC..','..CCCCCCCC.','...IIIIIII.','...SSSSSS..','...SISISS..','...SSSSSS..','....III....','...BBBBB...','..BGBGBGB..','.BBBBBBBBB.','BBBGGGGBBBB','..BBBBBBB..'],
  ['..G..G..G..','..GGGGGGG..','...GGGGG...','...PPPPP...','..PSSSSSP..','..PSISISP..','..PSSSSSP..','..PPSSSPP..','....GGG....','...PPCPP...','..PPCCCPP..','.PPCCGCCPP.','PPPPPPPPPPP'],
  ['.G..G..G...','GGGGGGGGGGG','.GGGGGGGGG.','..IIIIIII..','..ISSSSSI..','..ISISISI..','..ISSSSSI..','..IIIIIII..','...ISISI...','...RRGRR...','..RRRGRRR..','.RRGRGRGRR.','RRRRGGGRRRR'],
  ['PP.......CC','PPP.....CCC','PPPP.G.CCCC','.PPPPCCCCC.','..PPCCCCC..','...GGGGG...','...SSSSS...','...ISISI...','...SSSSS...','....III....','..PCPGCPC..','.PPCCGCCPP.','PPPPGGGCCCC'],
];
const letters={C:palette.cyan,P:palette.pink,G:palette.gold,B:palette.blue,R:palette.red,S:'#ffe3a1',I:palette.ink};
function atlas(coarse) {
  const w=coarse?24:36,h=coarse?34:51;
  const a=image(w*3,h*3);
  for(let n=0;n<9;n++){
    const ox=n%3*w,oy=Math.floor(n/3)*h;
    const r=(x,y,b,d,c)=>a.rect(ox+x,oy+y,b,d,c);
    const bitmap=(bits,x,y,z,colors)=>bits.forEach((row,j)=>[...row].forEach((v,i)=>{if(colors[v])r(x+i*z,y+j*z,z,z,colors[v]);}));
    const accent=n===7?palette.gold:n%2?palette.pink:palette.cyan;
    if(n===8)r(0,0,w,h,'#100d45');
    // L'ornement ne recouvre ni le rang ni les indices réels de la carte.
    r(1,1,w-2,1,accent);r(1,h-2,w-2,1,accent);r(1,1,1,h-2,accent);r(w-2,1,1,h-2,accent);
    for(let i=0;i<3;i++){r(w-4-i*2,3+i*2,2,2,accent);r(3+i*2,h-4-i*2,2,2,accent);}
    if(coarse){r(1,3,1,h-6,'#36dcea9c');r(w-2,3,1,h-6,'#ee6cb893');}
    if(n<4){
      const z=coarse?2:3,x=Math.floor((w-7*z)/2),y=Math.floor(h*.51);
      if(coarse){bitmap(pips[n],x-1,y,z,{'1':'#28c9e6a8'});bitmap(pips[n],x+1,y,z,{'1':'#e85aaf9c'});}
      bitmap(pips[n],x,y,z,{'1':n===1||n===2?(coarse?'#9b286d':palette.red):(coarse?'#192450':palette.ink)});
    }else if(n<8){
      const z=coarse?1:2, x=Math.floor((w-11*z)/2), y=coarse?14:20;
      if(coarse){const split=Object.fromEntries(Object.keys(letters).map(k=>[k,'#28c9e6a8']));bitmap(figures[n-4],x-1,y,z,split);bitmap(figures[n-4],x+1,y,z,Object.fromEntries(Object.keys(letters).map(k=>[k,'#e85aaf9c'])));}
      bitmap(figures[n-4],x,y,z,letters);
    }else{
      const positions=coarse?[[8,4],[3,14],[14,14],[8,23]]:[[14,7],[6,22],[22,22],[14,36]];
      positions.forEach(([x,y],i)=>bitmap(pips[i],x,y,1,{'1':[palette.cyan,palette.pink,palette.gold,palette.cyan][i]}));
      r(3,3,3,3,palette.pink);r(w-6,h-6,3,3,palette.pink);
    }
  }
  a.png(coarse?'pixel-ecran.png':'pixel-cartes.png');
}
atlas(false);atlas(true);
// Tapis à bandes dither et circuits symétriques, issu de la maquette CRT.
const W=384,H=168,s=image(W,H),colors=['#100a55','#1b0c6d','#221083','#2a1697','#3220aa','#3923bd'];
for(let y=0;y<H;y+=2)for(let x=0;x<W;x+=2){
  const d=Math.hypot((x-W/2)/(W*.65),(y-H*.45)/(H*.9));
  s.rect(x,y,2,2,colors[Math.max(0,Math.min(5,Math.floor(6-d*7+((x+y)%4===0?.34:-.34))))]);
}
for(let i=0;i<5;i++){
  const n=i*6, p=[[4+n,67-n/2],[4+n,25+n/2],[20+n,9+n/2],[60-n/2,9+n/2],[67+n/2,16+n/2],[117-n,16+n/2]];
  for(const mx of [false,true])for(const my of [false,true]){
    const q=p.map(([x,y])=>[mx?W-1-x:x,my?H-1-y:y]);
    for(let j=1;j<q.length;j++)s.line(...q[j-1],...q[j],my?(i%2?'#5832ae':'#37217a'):(i%2?'#5c39c7':'#3e2aa5'));
    s.rect(q.at(-1)[0]-1,q.at(-1)[1]-1,3,3,i%2?'#6548dc':'#4736ae');
  }
}
s.png('pixel-tapis.png');
