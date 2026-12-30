// Maintainer command only. Build a portable, offline page and a repository view.
import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
const file = name => new URL('../' + name, import.meta.url)
const read = name => readFileSync(file(name), 'utf8')
const { loopcade } = JSON.parse(read('package.json'))
const data = JSON.parse(read('roadmap.json'))
const label = loopcade.channel.replace(/^public-beta[.]([0-9]+)$/, 'Public Beta $1').replace(/^beta\.(\d+)-rc\.(\d+)$/, 'Beta $1 RC$2')
const version = `${label} · SDK ${loopcade.sdk}`
const esc = text => text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const names = {tr:'Yol haritası', en:'Roadmap'}

function markdown(lang) {
  const d = data[lang]
  return [
    '## ' + names[lang] + ' · ' + d.title, d.intro, '**' + d.principle + '**',
    ...d.stages.flatMap(s => [
      '### ' + s.label + ' · ' + s.title,
      s.items.map(([name, detail]) => `- **${name}** — ${detail}`).join('\n')
    ]),
    '### ' + d.feedback, d.note, '_' + d.scope + '_'
  ].join('\n\n')
}

function page(lang) {
  const d = data[lang], h = esc
  return `<article id="${lang}" lang="${lang}">
<header><span>Loopcade <b>Kit</b></span><a href="#${lang==='tr'?'en':'tr'}">${lang==='tr'?'English':'Türkçe'} ↗</a></header>
<div class="hero"><div><small>${names[lang]} &nbsp; / &nbsp; ${h(version)}</small>
<h1>${h(d.title)}</h1><p>${h(d.intro)}</p></div>
<svg aria-hidden="true" viewBox="0 0 224 200" fill="none">
<path d="M20 150H70V100H147V50H203" stroke="#8f82ff" stroke-width="6" stroke-dasharray="7 7"/>
<path d="M31 16H61V42H87V72H61V98H31V72H5V42H31Z" fill="#897afe" transform="rotate(-12 46 57)"/>
<path d="M31 8H61V34H87V64H61V90H31V64H5V34H31Z" fill="#b5a7ff" transform="rotate(-12 46 49)"/>
<circle cx="22" cy="151" r="13" fill="#ffad66"/><circle cx="147" cy="99" r="9" fill="#fff"/>
<path d="M176 116L185 147L216 156L185 165L176 196L167 165L136 156L167 147Z" fill="#62f5ca"/>
<path d="M199 61V8L161 23L199 36" fill="#ffad66" stroke="#ffad66" stroke-width="5"/></svg></div>
<aside>${h(d.principle)}</aside>
${d.stages.map((s,i)=>`<section><div class="stage"><small>0${i+1} &nbsp; / &nbsp; ${h(s.label)}</small><h2>${h(s.title)}</h2></div>
<div>${s.items.map(([name,detail])=>`<h3>${h(name)}</h3><p>${h(detail)}</p>`).join('')}</div></section>`).join('\n')}
<footer><h2>${h(d.feedback)}</h2><p>${h(d.note)}</p><p>${h(d.scope)}</p></footer></article>`
}

export function render() {
  return {
    'ROADMAP.md': ['# Loopcade Kit', version, '[Türkçe başlangıç](BASLA.md) · [English quick start](README.md) · [HTML](roadmap.html)', markdown('tr'), markdown('en')].join('\n\n')+'\n',
    'roadmap.html': `<!doctype html>
<html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Loopcade Kit · Yol haritası / Roadmap</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#111120;color:#faf9ff;font:17px/1.58 system-ui,sans-serif}
#en:not(:target),#en:target~#tr{display:none}article{max-width:1000px;margin:auto;padding:0 clamp(20px,5vw,60px) 44px}
header,.hero{display:flex;align-items:center;justify-content:space-between;gap:20px}header{padding:23px 0;border-bottom:1px solid #353347}
header span{font-size:23px;font-weight:850;letter-spacing:-1px}b,small{color:#62f5ca}a{color:#faf9ff;font-weight:600;text-underline-offset:5px}
.hero{padding:52px 0 36px}.hero div{max-width:630px}.hero svg{width:23%;flex-shrink:0}
small{font:700 13px/1.7 ui-monospace,monospace;letter-spacing:.03em}
h1,h2{line-height:1.08;letter-spacing:-.04em;text-wrap:balance;margin:12px 0 18px}
h1{font-size:clamp(36px,6vw,64px)}h2{font-size:clamp(26px,4vw,34px)}h3{font-size:18px;margin:0 0 4px}
p{margin:0;color:#c4c4d9}p+h3{margin-top:22px}aside{background:#22223b;border-left:4px solid #62f5ca;padding:18px 23px}
section{display:grid;grid-template-columns:34% 1fr;gap:6%;padding:42px 0;border-bottom:1px solid #353347}
section:nth-of-type(2) small{color:#b5a7ff}section:nth-of-type(3) small{color:#ffad66}
footer{margin-top:38px}footer p:last-child{margin-top:16px;font-size:14px}
@media(max-width:670px){.hero{padding:32px 0}.hero svg{display:none}section{display:block;padding:30px 0}body{font-size:16px}}
@media print{body{background:white;color:black;font-size:12px}aside,p,small,b,section small{background:white!important;color:black!important}section,.hero{break-inside:avoid;padding:16px 0}header a,svg{display:none}h1{font-size:30px}h2{font-size:20px}h3{font-size:15px}}
</style><main>${page('en')}${page('tr')}</main></html>\n`
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  for (const [name, content] of Object.entries(render())) writeFileSync(file(name), content)
