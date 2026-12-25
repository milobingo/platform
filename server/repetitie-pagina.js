const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const form='<form action="/api/repetitie" method="post">';
const kies=(modus,label)=>form+'<input type="hidden" name="modus" value="'+modus+'"><button>'+label+'</button></form>';
const gezin=n=>'Testgezin '+n;
const statusTekst=new Map([['draft','Concept'],['running','Bezig'],['finished','Afgelopen']]);

function show({title,status,books,id}){
 const aantal=Number.isSafeInteger(books)&&books>=0?' · '+books+' boekje'+(books===1?'':'s'):'';
 const boeken=status==='draft'&&books===0&&id
  ?form+'<input type="hidden" name="proefboeken" value="'+escape(id)+'"><button>Maak 12 testboekjes</button></form>':'';
 const dupliceren=form+'<input type="hidden" name="kopie" value="'+escape(id)+'"><button>Lege kopie</button></form>';
 return '<li><div><strong>'+escape(title)+'</strong><small>'+(statusTekst.get(status)||'Onbekend')+aantal+'</small></div>'+boeken+dupliceren+'</li>';
}

export function repetitiePagina({modus,shows=[]}){
 const regie=modus==='regie',nummer=/^gezin-([1-9]|1[0-2])$/.exec(modus)?.[1];
 const rol=regie?'Regie':nummer?gezin(nummer):'';
 const opties=Array.from({length:12},(_,i)=>'<option value="gezin-'+(i+1)+'"'+(Number(nummer)===i+1?' selected':'')+'>'+gezin(i+1)+'</option>').join('');
 return `<!doctype html>
<html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>Repetitie · Vlampies Oudejaarsbingo</title>
<style>
*{box-sizing:border-box}
body{margin:0;color:#0c1c3e;background:#edf2fa;font:16px/1.5 system-ui,sans-serif}
main{width:min(760px,94%);margin:clamp(12px,3vh,44px) auto;background:#fff;border-radius:20px;overflow:hidden;box-shadow:0 12px 50px #12295414}
header,section,footer{padding:18px clamp(17px,4vw,30px)}
header{background:radial-gradient(ellipse at 98% -50%,#284b9c,transparent 70%),#0d2046;color:white}
header p{color:#d6e0f8;margin:0}
.merk{display:flex;align-items:center;gap:10px;font-size:.81rem;letter-spacing:.1em;text-transform:uppercase;font-weight:750;color:#ffe1a0}
.merk b{display:grid;place-items:center;flex:none;width:38px;height:38px;border-radius:50%;background:#fffaf0;color:#10224c;letter-spacing:0;border:6px solid #ffc44a}
h1{font-size:clamp(1.7rem,5vw,2.1rem);letter-spacing:-.03em;margin:8px 0 2px}
h2{font-size:1.13rem;margin:0}
p,small{color:#475b79;font-size:.93rem;margin:.4rem 0 .75rem}
small{display:block;margin:3px 0 0}
.rollen{display:grid;grid-template-columns:1fr 1fr;gap:24px}
article{display:flex;flex-direction:column;align-items:start}
article form,article a{margin-top:auto}
button,a,select{display:inline-flex;align-items:center;min-height:44px;cursor:pointer;font:inherit;font-weight:650;font-size:.93rem;border-radius:10px;padding:10px 15px;border:1px solid transparent;text-decoration:none}
button,a{color:#fff;background:#194de5}
select{background:white;border-color:#a6b8d5;color:inherit;padding-left:9px}
form,li,footer{display:flex;flex-wrap:wrap;align-items:center;gap:10px}
li,footer{justify-content:space-between}
section+section,footer,li{border-top:1px solid #e3e9f4}
ul{margin:0;padding:0;list-style:none}
li{padding:10px 0}
li:last-child{padding-bottom:0}
li div{flex:1 1 210px;min-width:0;overflow-wrap:anywhere}
footer{background:#f7f9fd;font-size:.93rem;padding-block:16px}
li button,footer button{background:#e8efff;color:#163da0}
button:hover,a:hover{background:#133bb2;color:white}
:focus-visible{outline:3px solid #b05400;outline-offset:3px}
@media(max-width:620px){.rollen{grid-template-columns:1fr;gap:20px}.rollen article+article{border-top:1px solid #e3e9f4;padding-top:18px}}
@media(max-width:380px){form,button,select,a{width:100%;justify-content:center}}
</style></head>
<body><main>
<header><div class="merk"><b aria-hidden="true">31</b> Vlampies Oudejaarsbingo</div>
<h1>Afgeschermde repetitie</h1><p>Verkoop en e-mail staan uit. Alle tabbladen in dit browserprofiel delen dezelfde rol.</p></header>
<section class="rollen">
<article>${nummer
  ?'<h2>'+rol+'</h2><p>Open de familieapp om mee te spelen en je aan te melden voor bellen.</p><a href="/spelen?tab=participate">Open familieapp</a>'
  :'<h2>Regie</h2><p>Kies een oefenshow en bedien het draaiboek vanuit de studio.</p>'+(regie?'<a href="/#/shows">Naar mijn shows</a>':kies('regie','Open regie'))}
</article>
<article><h2>${nummer?'Wissel van testgezin':'Testgezin'}</h2>${regie
  ?'<p>Laat de regie hier open. Open deze pagina in een privatievenster, log in met hetzelfde regieaccount en kies daar een testgezin.</p>'
  :'<p>'+(nummer?'Kies voor elk gelijktijdig gezin een eigen browserprofiel.':'Gebruik een apart privatievenster met dezelfde regielogin om naast de regie mee te spelen.')+'</p>'+
   form+'<select aria-label="Kies een testgezin" name="modus">'+opties+'</select><button>Open gezin</button></form>'}
</article></section>
${regie?'<section><h2>Oefenshows</h2>'+(shows.length
  ?'<p>Elke kopie begint leeg. Je kunt per show twaalf nieuwe, unieke boekjes maken. Elk testgezin krijgt er één.</p><ul>'+shows.map(show).join('')+'</ul>'
  :'<p>Er staan nog geen oefenshows klaar.</p>')+'</section>':''}
${rol?'<footer><strong>Actieve rol · '+rol+'</strong>'+kies('uit','Repetitie verlaten')+'</footer>':''}
</main></body></html>`;
}
