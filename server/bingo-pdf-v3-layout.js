import {
 beginText,clip,endPath,endText,grayscale,popGraphicsState,pushGraphicsState,rectangle,rgb,
 setFillingColor,setFontAndSize,setTextMatrix,showText,
} from 'pdf-lib';
import {MM,hex} from './bingo-print-layout.js';

const WHITE = grayscale(1), BLACK = grayscale(0);
const ROUND_COLORS = ['1246A6','006D63','782F95','AB3516'].map(hex);
const CENTERS = ['EDF4FF','E4F6F1','F6EDFA','FFF0E8'].map(hex);
const BRAND = 'Vlampie’s Oudejaarsbingo';

export function printPalette(mode) {
 const mono = mode === 'mono';
 return {
  mono,ink:mono ? BLACK : hex('09193B'),text:mono ? BLACK : hex('40516C'),
  accent:mono ? BLACK : ROUND_COLORS[0],gold:mono ? BLACK : hex('FFCB63'),
  rule:mono ? grayscale(.54) : hex('C0CBDB'),writing:mono ? grayscale(.45) : hex('9BACBF'),
  panel:mono ? WHITE : hex('EDF4FF'),inactive:mono ? grayscale(.88) : hex('D8E0EB'),
  colors:mono ? Array(4).fill(BLACK) : ROUND_COLORS,
 };
}

// All layout coordinates are local millimetres from a quarter's top left.
// Font sizes are in PostScript points. No canvas or system fonts are needed.
function pen(page) {
 const at = (x,y) => ({x:x*MM,y:(148.5-y)*MM});
 const line = (x,y,u,v,color,width=.25) =>
  page.drawLine({start:at(x,y),end:at(u,v),color,thickness:width*MM});
 const path = (d,color,borderColor,borderWidth=.25) =>
  page.drawSvgPath(d,{...at(0,0),scale:MM,color:color??undefined,borderColor,borderWidth:borderColor ? borderWidth : 0});
 const box = (x,y,w,h,r,fill,stroke,width) => {
  const u=x+w, v=y+h;
  path(`M${x+r} ${y} H${u-r} Q${u} ${y} ${u} ${y+r} V${v-r} Q${u} ${v} ${u-r} ${v} H${x+r} Q${x} ${v} ${x} ${v-r} V${y+r} Q${x} ${y} ${x+r} ${y} Z`,fill,stroke,width);
 };
 function star(x,y,r,color) {
  let d='';
  for (let i=0; i<10; i++) {
   const a = i*Math.PI/5-Math.PI/2, radius = i%2 ? r*.38 : r;
   d += `${i?'L':'M'}${x+radius*Math.cos(a)} ${y+radius*Math.sin(a)} `;
  }
  path(d+'Z',color);
 }
 let face;
 function text(value,x,y,font,size,color,align='left') {
  if (face !== font) { page.setFont(font); face = font; }
  const label = String(value).normalize('NFC');
  const width = align === 'left' ? 0 : font.widthOfTextAtSize(label,size)/MM;
  page.drawText(label,{...at(x-(align === 'right' ? width : width/2),y),size,color});
 }
 const image = (art,x,y,w,h) => page.drawImage(art,{...at(x,y+h),width:w*MM,height:h*MM});
 const dot = (x,y,r,color,borderColor) =>
  page.drawCircle({...at(x,y),size:r*MM,color,borderColor,borderWidth:borderColor ? .35*MM : 0});
 return {page,line,box,star,text,image,dot};
}

// Fit titles to the available space, including long unbroken words. Compact
// pattern captions may need an ellipsis for a round with many prize steps.
function caption(p,title,x,cy,width,height,font,size,color,align='left') {
 const label = title.normalize('NFC').trim().replace(/\s+/g,' ');
 const measure = t => font.widthOfTextAtSize(t,1)/MM;
 let lines,leading;
 for (;; size=Math.max(6.5,size-.5)) {
  leading = size*.4;
  lines = [];
  let rest = label, splitWord = false;
  while (rest && (lines.length+1)*leading <= height) {
   if (measure(rest)*size <= width) { lines.push(rest); rest=''; break; }
   let end = 1;
   while (end < rest.length && measure(rest.slice(0,end+1))*size <= width) end++;
   const space = rest.lastIndexOf(' ',end);
   if (space > 0) end = space;
   else if (rest.length < 10) splitWord=true;
   lines.push(rest.slice(0,end));
   rest = rest.slice(end).trim();
  }
  if (!rest && (!splitWord || size === 6.5)) break;
  if (size === 6.5) {
   let last = lines.pop() || '';
   while (last && measure(last+'…')*size > width) last = last.slice(0,-1);
   lines.push(last+'…');
   break;
  }
 }
 lines.forEach((value,i) => p.text(value,x,cy+(i-(lines.length-1)/2)*leading+size*.12,font,size,color,align));
}

function badge(p,s,n,x,y,r,color,font,size) {
 p.dot(x,y,r,s.mono ? WHITE : color,s.mono ? BLACK : undefined);
 p.text(n,x,y+size*.125,font,size,s.mono ? BLACK : WHITE,'center');
}

function cover(p,s) {
 if (s.mono) {
  p.box(6,6,93,136.5,4,null,BLACK,.5);
 } else {
  p.box(6,6,93,136.5,4,hex('030C23'));
  p.page.pushOperators(pushGraphicsState(),rectangle(8*MM,8*MM,89*MM,132.5*MM),clip(),endPath());
  for (let i=0; i<96; i++) {
   const t=i/96;
   p.dot(52.5,54,74*(1-t),rgb((3+17*t)/255,(12+44*t)/255,(35+92*t)/255));
  }
  p.page.pushOperators(popGraphicsState());
  for (let n=1; n<=65; n++) {
   const x=10+((n*47)%85),y=11+((n*n*17)%90);
   if (y>18 && (x<18 || x>87 || y<80)) p.dot(x,y,.10+n%3*.045,n%2 ? s.gold : hex('789CE3'));
  }
 }
 p.box(8,8,89,132.5,3,null,s.gold);
 const title = (s.title || BRAND).toUpperCase();
 const extended = s.caps.widthOfTextAtSize(title,9) > 47*MM;
 const edge = extended ? 14 : 26;
 for (const x of [edge,105-edge]) p.star(x,15.7,1.5,s.gold);
 p.star(21,102.7,1.6,s.gold);
 const light = s.mono ? BLACK : WHITE;
 caption(p,title,52.5,15.6,extended ? 71 : 47,10,s.caps,9,s.gold,'center');
 p.image(s.logo,8.5,21,88,61.41);
 p.text('Bingoboekje',52.5,91,s.heading,25,light,'center');
 p.text('4 RONDES     /     1 LOT',52.5,99,s.caps,8.3,s.gold,'center');
 p.box(14,106,77,18,2,WHITE,s.mono ? BLACK : undefined);
 p.text('NAAM',17,111.5,s.caps,7.2,s.text);
 p.text('LOT',80.5,111.5,s.caps,7.2,s.text,'center');
 p.line(17,120,67,120,s.writing);
 p.line(70,108.5,70,121.5,s.rule);
 p.text(s.proof || 'VEEL SPEELPLEZIER!',52.5,134,s.caps,7.5,light,'center');
}

function instructions(p,s) {
 p.text('Zo speel je mee',8,28,s.heading,22,s.ink);
 const step = (n,y,label) => {
  badge(p,s,n,12,y-1.6,4,s.accent,s.bold,10.5);
  p.text(label,19,y,s.bold,12.5,s.ink);
 };
 step(1,39,'Koppel je boekje');
 p.box(8,44,89,39,2,s.panel,s.mono ? s.rule : undefined);
 ['Scan de QR-code één','keer voor alle vier de','rondes. Houd je code','voor jezelf.']
  .forEach((value,i) => p.text(value,48,52+4.7*i,s.body,10,s.text));
 if (s.proof) p.text('Testcode zonder koppeling',48,79.7,s.bold,7.8,s.text);
 step(2,94,'Streep de getallen af');
 p.text('Gebruik de kaart van de juiste ronde.',8,102,s.body,10.4,s.text);
 p.text('Het middelste vak telt meteen mee.',8,107,s.body,10.4,s.text);
 step(3,119,'Speel door op dezelfde kaart');
 p.text('Laat je kruisjes staan tot de ronde voorbij is.',8,126,s.body,10,s.text);
 p.text('Pak bij de volgende ronde een nieuwe kaart.',8,130.7,s.body,10,s.text);
}

function bingo(p,s) {
 p.text('Bingo?',8,28,s.heading,22,s.ink);
 p.text('Meld je bingo meteen.',8,36,s.bold,12,s.accent);
 p.image(s.mascot,69.47,18,26.06,26.06);
 p.text('Kies het juiste boekje',8,49,s.bold,12,s.ink);
 p.text('Tik op BINGO op je telefoon. Kies de speler',8,56,s.body,10.4,s.text);
 p.text('en het boekje. Controleer het lotnummer',8,61,s.body,10.4,s.text);
 p.text('en tik op ‘Ja, meld deze BINGO!’',8,66,s.body,10.4,s.text);
 p.box(8,74,89,15,2,s.panel,s.mono ? s.rule : undefined);
 p.text('BOEKJECODE',12,80,s.caps,7.2,s.text);
 p.text('LOTNUMMER',93,80,s.caps,7.2,s.text,'right');
 p.text('Mijn prijzen',8,101,s.heading,16,s.ink);
 for (const y of [110,119,128]) p.line(8,y,97,y,s.writing);
}

function guess(p,s) {
 p.text('Raad de eerste bal',8,28,s.heading,22,s.ink);
 p.text('Schrijf vóór elke ronde een getal van 1 t/m 75',8,37,s.body,10.2,s.text);
 p.text('op. Wie zit er het dichtst bij de eerste bal?',8,42,s.body,10.2,s.text);
 p.box(8,50,89,9,1,s.mono ? WHITE : s.ink,s.mono ? BLACK : undefined);
 for (const [label,x] of [['RONDE',21],['MIJN GOK',50],['EERSTE BAL',81]]) {
  p.text(label,x,56,s.caps,8,s.mono ? BLACK : WHITE,'center');
 }
 for (let i=0; i<4; i++) {
  badge(p,s,i+1,21,66+i*14,4.6,s.colors[i],s.number,13.5);
  p.line(8,73+i*14,97,73+i*14,s.rule);
 }
 for (const x of [34,66]) p.line(x,59,x,115,s.rule);
 p.star(11,124,3,s.mono ? BLACK : hex('F09A11'));
 p.text('Voor aan tafel',17,124.8,s.bold,11,s.accent);
 p.text('Dit extra spelletje telt niet mee voor de bingo.',17,130,s.body,9.4,s.text);
}

function mini(p,s,pattern,x,y,size,color) {
 const cell = size/5;
 for (let i=0; i<25; i++) {
  const active = pattern.cells.includes(i);
  p.box(x+(i%5)*cell,y+Math.floor(i/5)*cell,cell*.86,cell*.86,cell*.12,active ? color : s.inactive);
 }
}

function goals(p,s,round,color) {
 const patterns = round.goals.map(goal => goal.pattern);
 const full = pattern => pattern.variant === 'fixed' && pattern.cells.filter(i => i !== 12).length === 24;
 if (patterns.length === 1 && full(patterns[0]) && patterns[0].title === 'Volle kaart') {
  mini(p,s,patterns[0],9.5,114,11.2,color);
  p.text('Alleen de volle kaart telt',24,118.5,s.bold,12,color);
  p.text('Streep alle 24 getallen af.',24,124.4,s.body,10.6,s.text);
  for (const [x,r] of [[82,2],[87,3.8],[92,2]]) p.star(x,119,r,s.mono ? BLACK : hex('F09A11'));
  return;
 }
 const standard = patterns.length === 3 && patterns.every(pattern => pattern.variant === 'fixed')
  && patterns[0].cells.join() === '0,4,20,24' && patterns[1].cells.join() === '0,1,2,3,4,20,21,22,23,24'
  && full(patterns[2]) && patterns.map(pattern => pattern.title).join('|') === 'Vier hoeken|Bovenste én onderste rij|Volle kaart';
 if (standard) {
  patterns.forEach((pattern,i) => {
   const x = [9.5,36,72][i];
   mini(p,s,pattern,x,114,11.2,color);
   const words = pattern.title.split(' '), split = i === 1 ? 2 : 1;
   p.text(words.slice(0,split).join(' '),x+12.6,118.4,s.bold,8.4,s.ink);
   p.text(words.slice(split).join(' '),x+12.6,122.4,s.bold,8.4,s.ink);
  });
  p.text('Eerst de hoeken, dan beide rijen, dan de volle kaart.',52.5,131,s.bold,8.8,color,'center');
  return;
 }

 // The editor supports up to ten steps. Row variants are examples, not a
 // requirement to fill the particular row(s) shown in the miniature.
 const compact = patterns.length > 3, cols = compact ? Math.ceil(patterns.length/2) : patterns.length;
 const width = 89/cols, size = compact ? 6.8 : 10;
 patterns.forEach((pattern,i) => {
  const x = 8+(i%cols)*width, cy = compact ? 116.5+11*Math.floor(i/cols) : 119;
  const variant = {rows:'1 rij naar keuze',doubleRows:'2 rijen naar keuze'}[pattern.variant];
  const stock = pattern.variant === 'rows' && pattern.title === 'Eén rij'
   || pattern.variant === 'doubleRows' && pattern.title === 'Twee horizontale rijen';
  const title = stock ? variant : variant ? variant+' · '+pattern.title : pattern.title;
  mini(p,s,pattern,x,cy-size/2,size,color);
  caption(p,title,x+size+1,cy,width-size-2,compact ? 10 : 15,s.bold,compact ? 7.7 : 9.5,s.ink);
 });
 if (!compact) p.text('Speel steeds voor het patroon dat nu aan de beurt is.',52.5,131,s.bold,8.8,color,'center');
}

function card(p,s,index) {
 const round = s.rounds[index], color = s.colors[index];
 badge(p,s,index+1,14,13.5,6,color,s.number,18);
 caption(p,round.title,23,13.5,54,14,s.heading,20.5,color);
 p.box(8,22,89,85,2,s.mono ? WHITE : color,s.mono ? BLACK : undefined,.45);
 p.box(8.5,30,88,76.5,1.2,WHITE);
 if (s.mono) p.line(8,30,97,30,BLACK,.31);
 else p.box(43.6,60.8,17.8,15.4,0,CENTERS[index]);
 for (let c=0; c<5; c++) {
  p.text('BINGO'[c],8+(c+.5)*17.8,27.8,s.caps,12.2,s.mono ? BLACK : WHITE,'center');
  if (c === 0) continue;
  p.line(8+c*17.8,30,8+c*17.8,107,color,.31);
  p.line(8,30+c*15.4,97,30+c*15.4,color,.31);
 }
 p.star(52.5,66,3.7,color);
 p.text('VRIJ',52.5,73.5,s.caps,8,color,'center');
 goals(p,s,round,color);
}

export function drawBookPage(page,s,logical) {
 const p = pen(page);
 if (logical === 1) return cover(p,s);
 const eyebrow = {2:'VOOR DE START',7:'TIJDENS HET SPEL',8:'VOOR DE GEZELLIGHEID'}[logical];
 if (eyebrow) {
  p.text(eyebrow,8,12,s.caps,8,s.accent);
  p.line(8,15.2,97,15.2,s.rule);
  p.line(8,15.2,22,15.2,s.mono ? BLACK : hex('F8AE30'),.65);
 }
 if (logical === 2) instructions(p,s);
 else if (logical === 7) bingo(p,s);
 else if (logical === 8) guess(p,s);
 else card(p,s,logical-3);
 p.line(8,134.5,97,134.5,s.rule);
 p.text(s.proof || BRAND,8,140,s.caps,7.4,s.text);
 p.text(logical+'   /   8',97,140,s.bold,8,s.text,'right');
}

export function drawBookData(page,s,logical,book) {
 const {text} = pen(page);
 if (logical === 1) return text(book.ticket,80.5,120,s.number,16,s.ink,'center');
 const isCard = logical>=3 && logical<=6;
 text('LOT  '+book.ticket,97,isCard ? 15 : 12,s.caps,8,s.text,'right');
 const code = book.code.slice(0,4)+'-'+book.ticket;
 if (logical === 2) text(code,48,75,s.bold,12,s.accent);
 if (logical === 7) {
  text(code,12,86,s.bold,12,s.accent);
  text(book.ticket,93,86,s.bold,12,s.accent,'right');
 }
 if (isCard) {
  // A run has up to 14,400 digits or pairs. Measure and encode the 75
  // possible labels only once and share one PDF text object per grid.
  const font = page.node.newFontDictionary('Numbers',s.bold.ref);
  page.pushOperators(pushGraphicsState(),beginText(),setFillingColor(s.ink),setFontAndSize(font,24));
  book.cards[logical-3].forEach((value,i) => {
   if (i === 12) return;
   const {label,width} = s.numbers[value];
   const x = (8+(i%5+.5)*17.8)*MM-width/2, y = (148.5-40.85-Math.floor(i/5)*15.4)*MM;
   page.pushOperators(setTextMatrix(1,0,0,1,x,y),showText(label));
  });
  page.pushOperators(endText(),popGraphicsState());
 }
}

export function drawMarks(page,s,layout) {
 const cut = (x,y,u,v,dashArray) => page.drawLine({
  start:{x:x*MM,y:(297-y)*MM},end:{x:u*MM,y:(297-v)*MM},
  color:s.mono ? grayscale(.55) : hex('879CB2'),thickness:.45,dashArray,
 });
 cut(5,148.5,205,148.5,[4,4]);
 if (layout === 'staple') cut(105,5,105,292,[4,4]);
 else for (const y of [5,144,149.5,288]) cut(105,y,105,y+3);
}
