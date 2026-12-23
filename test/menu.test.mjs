// The pause menu's main page: six tiles (Account, Multiplayer, the
// Leaderboard, Map, Controls and Restart), the settings from one list as
// round switches, the radio's among them, and no list of controls, which
// have a page of their own.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { markup, SETTINGS, setting, offered } from '../src/game/input/menu.js'

const read = path => readFileSync(new URL('../'+path,import.meta.url),'utf8').replaceAll('\r\n','\n')
const css = read('src/game/input/controls.css')
const everything = {pulse:true, fullscreen:true}
const html = markup({signup:true, state:{sound:true, night:false, quality:'auto', assist:true, haptics:true}, device:everything, mode:'touch'})
// The buttons in the order they come, which is the order focus takes.
const order = text => [...text.matchAll(/<button\b([^>]*)>/g)].map(([,attrs])=>
  attrs.match(/data-do="([^"]+)"/)?.[1] || attrs.match(/data-panel="([^"]+)"/)?.[1] || attrs.match(/class="([^"]+)"/)?.[1])
const between = (text, from, to) => text.slice(text.indexOf(from), text.indexOf(to, text.indexOf(from)))

test('the card reads: Resume, the six tiles, the settings and optional signup',()=>{
  assert.deepEqual(order(html),['resume','entry','crowd','board','map','controls','reset','maker','leaveCourse','ownCourse',...SETTINGS.map(s=>s.do)])
  const at = needle => html.indexOf(needle)
  assert(at('<header>') < at('class="actions"'))
  assert(at('class="actions"') < at('class="settings"'))
  assert(at('class="settings"') < at('class="news"'))
  // The page, then the stub after it, the card's last part.
  assert(at('class="page"') < at('<header>'))
  assert(at('class="settings"') < at('<footer class="stub">'))
  assert(at('<footer class="stub">') < at('class="news"'))
  assert(html.trimEnd().endsWith('<footer class="stub"><div class="news"></div></footer>'))
  // The tiles' names, in order: Account (once Character), Multiplayer, the
  // Leaderboard, Map (once the course list), Controls and Restart.
  const tiles = between(html,'class="actions"','class="actions make"')
  assert.deepEqual([...tiles.matchAll(/<span>([^<]+)<\/span>/g)].map(m=>m[1]),['Account','Multiplayer','Leaderboard','Map','Controls','Restart'])
  // Restart and the Leaderboard have their keys.
  assert.match(tiles,/data-do="reset"[^>]*aria-keyshortcuts="R"[\s\S]*<span>Restart<\/span><kbd>R<\/kbd>/)
  assert.match(tiles,/data-do="board"[^>]*aria-keyshortcuts="Tab"[\s\S]*<span>Leaderboard<\/span><kbd>Tab<\/kbd>/)
  // The four pages open as the game offers them.
  for (const page of ['entry','crowd','map','controls'])
    assert.match(tiles,new RegExp('<button data-panel="'+page+'" type="button" aria-haspopup="dialog" hidden>'),page)
  // Under them, a row hidden until a course gives it something: Back to
  // builder in a test run, the way out of a linked course, its page.
  const make = between(html,'class="actions make"','class="settings"')
  assert.match(make,/<button data-do="maker" type="button" hidden>[\s\S]*<span>Back to builder<\/span>/)
  assert.match(make,/<button data-do="leaveCourse" type="button" hidden>/)
  assert.match(css,/^\.ink-controls \.actions\.make:not\(:has\(>:not\(\[hidden\]\)\)\) \{display:none\}$/m)
  assert.match(make,/<button data-do="ownCourse" type="button" hidden>[\s\S]*<span>Your course<\/span>/)
  // Without SIGNUP=on there is no room for the form.
  assert(!markup({signup:false}).includes('class="news"'))
})

test('each setting is a labelled switch that shows its state',()=>{
  for (const entry of SETTINGS) {
    for (const state of [{sound:true, night:true, quality:'high', assist:true, haptics:true, fullscreen:true},
      {sound:false, night:false, quality:'low', assist:false, haptics:false, fullscreen:false}]) {
      const button = setting(entry,state,everything)
      const look = entry.show(state)
      assert.match(button,new RegExp('^<button data-do="'+entry.do+'" type="button"'),entry.do)
      assert.match(button,/aria-label="[^"]+"/,entry.do+' has no label')
      assert.match(button,new RegExp('<span>'+entry.name+'</span><b>'+look.value+'</b>'),entry.do)
      assert(look.icon && button.includes('<svg'),entry.do+' has no mark')
      if ('on' in look) assert(button.includes('aria-pressed="'+look.on+'"'),entry.do)
      // A switch says On or Off, and a choice what it is set to.
      if (!entry.choice) assert.equal(look.value,look.on?'On':'Off',entry.do)
    }
  }
  const pick = name => SETTINGS.find(s=>s.do === name)
  assert.equal(pick('toggleNight').show({night:true}).value,'Dusk')
  assert.equal(pick('toggleNight').show({night:false}).value,'Sunset')
  assert.deepEqual(['auto','high','low'].map(quality=>pick('quality').show({quality}).value),['Auto','High','Low'])
  assert(!('on' in pick('quality').show({quality:'auto'})),'Graphics is a choice, not a switch')
  assert.match(setting(pick('quality'),{quality:'low'}),/aria-label="Graphics: Low"/)
  assert.match(setting(pick('toggleAssist'),{assist:true}),/aria-pressed="true" aria-label="Auto camera, follows you"/)
})

test('a setting is one entry in the list',()=>{
  const entry = {do:'toggleTest', name:'Test', show:s=>s.test?{on:true,value:'On',icon:'sound'}:{on:false,value:'Off',icon:'muted'}}
  SETTINGS.push(entry)
  try {
    const card = markup({state:{test:true}})
    assert.match(between(card,'class="settings"','</div>'),/<button data-do="toggleTest" type="button" class="switch" aria-pressed="true" aria-label="Test">/)
    // Shown to one kind of player: one more field.
    entry.only = ['controller']
    assert.match(markup({state:{}, mode:'keys'}),/data-do="toggleTest"[^>]* hidden>/)
    assert.doesNotMatch(markup({state:{}, mode:'controller'}),/data-do="toggleTest"[^>]* hidden>/)
  } finally { SETTINGS.pop() }
})

test('each setting shows only to the players it is for, where the device can do it',()=>{
  const pick = name => SETTINGS.find(s=>s.do === name)
  const assist = pick('toggleAssist'), vibrate = pick('toggleHaptics'), full = pick('fullscreen')
  // The camera assist is for everyone.
  assert.deepEqual(['touch','keys','controller'].map(mode=>offered(assist,mode,everything)),[true,true,true])
  // Vibration: on a phone that can vibrate, or with a pad that can rumble; never for the keyboard.
  assert.equal(offered(vibrate,'touch',{pulse:true}),true)
  assert.equal(offered(vibrate,'touch',{pulse:false, rumble:true}),false,'A phone without navigator.vibrate')
  assert.equal(offered(vibrate,'controller',{rumble:true}),true)
  assert.equal(offered(vibrate,'controller',{pulse:true, rumble:false}),false,'A pad that cannot rumble')
  assert.equal(offered(vibrate,'keys',{pulse:true, rumble:true}),false)
  // Fullscreen for the keyboard and a gamepad where the browser has it;
  // never on a touch screen, which needs none.
  for (const mode of ['keys','controller']) {
    assert.equal(offered(full,mode,{fullscreen:true}),true)
    assert.equal(offered(full,mode,{fullscreen:false}),false)
  }
  assert.equal(offered(full,'touch',{fullscreen:true}),false)
  // Multiplayer is not a switch here: the count of players opens its panel.
  assert(!SETTINGS.some(s=>/multiplayer/i.test(s.do+s.name)))
  // One Sound switch for everything heard, and the radio's own, last.
  assert.deepEqual(SETTINGS.filter(s=>/sound|music|effects/i.test(s.do)).map(s=>s.do),['toggleSound','toggleMusic'])
  assert.equal(SETTINGS.at(-1).do,'toggleMusic')
  // What each player is offered with everything the device can do.
  const shown = (mode, device) => SETTINGS.filter(s=>offered(s,mode,device)).map(s=>s.name)
  assert.deepEqual(shown('touch',everything),['Sound','Sky','Graphics','Auto cam','Vibrate','Radio'])
  assert.deepEqual(shown('touch',{pulse:false, fullscreen:true}),['Sound','Sky','Graphics','Auto cam','Radio'])
  assert.deepEqual(shown('keys',{...everything, rumble:true}),['Sound','Sky','Graphics','Auto cam','Fullscreen','Radio'])
  assert.deepEqual(shown('controller',{...everything, rumble:true}),['Sound','Sky','Graphics','Auto cam','Vibrate','Fullscreen','Radio'])
  assert.deepEqual(shown('controller',{...everything, rumble:false}),['Sound','Sky','Graphics','Auto cam','Fullscreen','Radio'])
  // The card starts as the first player sees it.
  const hidden = (card, name) => new RegExp('data-do="'+name+'"[^>]* hidden>').test(card)
  const keys = markup({state:{}, device:everything, mode:'keys'})
  assert(!hidden(keys,'toggleAssist') && hidden(keys,'toggleHaptics') && !hidden(keys,'fullscreen'))
  const thumbs = markup({state:{}, device:everything, mode:'touch'})
  assert(!hidden(thumbs,'toggleAssist') && !hidden(thumbs,'toggleHaptics') && hidden(thumbs,'fullscreen'))
  const iphone = markup({state:{}, device:{pulse:false, fullscreen:false}, mode:'touch'})
  assert(!hidden(iphone,'toggleAssist') && hidden(iphone,'toggleHaptics') && hidden(iphone,'fullscreen'))
})

test('the radio switch says On or Off, and the radio mark is struck through when off',()=>{
  const radio = SETTINGS.find(s=>s.do === 'toggleMusic')
  assert.deepEqual(radio.show({music:true}),{on:true,value:'On',icon:'radio'})
  assert.deepEqual(radio.show({music:false}),{on:false,value:'Off',icon:'quiet'})
  assert.match(setting(radio,{music:false}),/aria-pressed="false" aria-label="Radio"/)
})

test('the tiles are three to a row, each its mark over its name, five sharing the rows evenly',()=>{
  const rule = (text, selector) => text.match(new RegExp(selector.replace(/[.[\]="()]/g,'\\$&')+' \\{([^}]+)\\}'))?.[1]
  assert.match(rule(css,'.ink-controls .actions'),/display:grid;grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/)
  assert.match(rule(css,'.ink-controls .actions button'),/flex-direction:column;/)
  assert.match(css,/\.ink-controls \.actions\[data-n="5"\] button:last-child \{grid-column:span 2\}/)
  // A name too long for its tile is cut short, never wrapped over its mark.
  assert.match(css,/^\.ink-controls \.actions span \{max-width:100%;overflow:hidden;text-overflow:ellipsis;/m)
})

test('the settings are round: a disc as wide as it is tall, at least 44 pixels',()=>{
  const disc = css.match(/\.ink-controls \.settings svg \{([^}]+)\}/)[1]
  const size = name => Number(disc.match(new RegExp('(?:^|;|\\s)'+name+':(\\d+)px'))?.[1])
  assert.equal(size('width'),size('height'))
  assert(size('width') >= 44)
  assert.match(disc,/border-radius:50%/)
  // Nothing narrower or shorter overrides it at any size.
  assert.equal([...css.matchAll(/\.settings[^{]*svg \{[^}]*(?:width|height):/g)].length,1)
})

test('the main page lists no controls: the Controls page has them',()=>{
  for (const gone of ['class="guide"','class="more"','More controls','<dl','Move into walls'])
    assert(!html.includes(gone),gone)
  assert.match(html,/data-panel="controls"/)
})

test('the menu never shows promotional links or leaves an empty footer',()=>{
  for (const card of [html,markup(),markup({signup:false})])
    assert.doesNotMatch(card,/<a\b|class="credit"|discord|earthtojake|renderboy|Contribute/i)
  for (const card of [markup(),markup({signup:false})])
    assert.doesNotMatch(card,/<footer\b|class="(?:stub|news)"|Get Updates/)
  const stub = read('src/game/input/stub.css')
  assert.doesNotMatch(stub,/\.credit\b/)
  const block = selector => stub.match(new RegExp('^'+selector.replace(/[.[\]="()]/g,'\\$&')+' \\{([^}]+)\\}','m'))?.[1] ?? ''
  assert.match(block('.stub'),/container:stub \/ inline-size;/)
  assert.match(block('.stub'),/background:var\(--stub-ink\);/)
  assert.match(block('.stub .signup label'),/font:italic 800 26px\/\.95 'Barlow Condensed'/)
  assert.match(block('.stub form.signup input'),/font:500 16px\/1 Barlow/)
  assert.match(block('.stub form.signup input'),/height:44px;/)
  assert.match(block('.stub form.signup button'),/min-height:44px;/)
})

test('the game has no Jelly Games popup or promotional footer in any build',()=>{
  const promo = /__JELLY__|process\.env\.JELLY\b|\/jelly\/|swing-jelly|jellygames\.tv|Jelly Games|jelly-title/i
  for (const card of [html,markup(),markup({signup:false})]) assert.doesNotMatch(card,promo)
  for (const file of ['vite.config.js','index.html','src/main.js','src/card.js','src/game/input/ink.js',
    'src/game/input/menu.js','src/game/input/overlay.js','src/game/input/stub.js','src/game/routes/panel.js'])
    assert.doesNotMatch(read(file),promo,file)
})

test('only signup-enabled pause and results cards have a footer with a form',()=>{
  assert.match(read('src/game/input/menu.js'),/\$\{stubMarkup\(signup\)\}`/)
  const panel = read('src/game/routes/panel.js')
  assert.match(panel,/<\/section>\n  \$\{stubMarkup\(__SIGNUP__\)\}`/)
  assert.match(panel,/const stub = get\(':scope > \.stub'\)/)
  assert.match(panel,/__SIGNUP__ \? fill\(stub, 'results'\) : null/)
  assert.doesNotMatch(panel,/\bcredit\b|discord|renderboy/i)
  assert.doesNotMatch(panel,/class="news"/)
  // Shown with the results, hidden with the board.
  assert.match(panel,/get\('\.board \.back'\)\.hidden = direct\n    if \(stub\) stub\.hidden = true/)
  assert.match(panel,/host\.dataset\.from = 'results'\n    if \(stub\) stub\.hidden = false/)
  // And back with them from the board, by its Back.
  assert.match(panel,/results\.hidden = false\n      \/\/ [^\n]*\n      if \(stub\) stub\.hidden = false/)
  assert.match(read('src/game/routes/race.css'),/\.ink-controls \.race>\.stub\[hidden\] \{display:none\}/)
  const main = read('src/main.js')
  assert.doesNotMatch(main,/signup-loading|stub\(/)
  const card = read('src/game/courses/card.js')
  assert.doesNotMatch(card,/stub/)
  for (const page of ['src/game/live.js','src/crowd/card.js','src/game/input/guide.js','src/game/input/outfits.js'])
    assert.doesNotMatch(read(page),/stubMarkup|stub\(/,page)
  // Only 'menu' and 'results' are sent: the two sources the list takes.
  for (const source of [panel,read('src/game/input/overlay.js')])
    for (const [,said] of source.matchAll(/(?:stub|fill)\([^)]*?'(\w+)'\)/g)) assert(['menu','results'].includes(said),said)
})

test('the loading screen shows its progress and retry button without promotional links',()=>{
  const page = read('index.html')
  const dawn = page.slice(page.indexOf('<div id="dawn">'),page.indexOf('</noscript>'))
  assert.match(dawn,/id="dawn-percent"[^]*id="dawn-stage" role="status"/)
  assert.match(dawn,/<button type="button" hidden>Try again<\/button>/)
  assert.equal(dawn.match(/<button\b/g).length,1)
  assert.doesNotMatch(dawn,/<a\b|class="stub"/)
  for(const file of ['index.html','src/main.js','src/screen.css','src/game/input/ink.js','src/game/input/overlay.js','src/game/live.js'])
    assert.doesNotMatch(read(file),/renderboy|earthtojake|discord\.gg|made-with|dawn-made/i,file)
})

test('every page of the menu stands in the middle of the height: at the right edge on a desktop, in the middle on a touch screen',()=>{
  const race = read('src/game/routes/race.css')
  const dialog = css.match(/^\.ink-controls dialog \{([^}]+)\}/m)[1]
  assert.match(dialog,/margin:auto;/)
  assert.match(dialog,/inset:var\(--top\) var\(--right\) var\(--bottom\) var\(--left\);/)
  assert.match(dialog,/width:min\(440px,calc\(100% - var\(--left\) - var\(--right\) - 20px\)\);/)
  // A desktop, 720 pixels wide or more: at the right edge, the row's, but
  // the results card and the big map.
  assert.match(css,/@media \(min-width:720px\) \{\n  \.ink-controls:not\(\.touch\) dialog:not\(:has\(>\.race\[data-from="results"\]:not\(\[hidden\]\),>\.atlas:not\(\[hidden\]\)\)\) \{\n    margin-right:calc\(var\(--gx\) - 9px\);/)
  // No lid over the row: paused, the row steps back.
  assert.doesNotMatch(css+race,/--lid/)
  // Held sideways, wide: the stub beside the page, its holes down its edge.
  const wide = css.slice(css.indexOf('@media (min-width:520px) and (min-aspect-ratio:1/1) {'))
  const block = wide.slice(0,wide.indexOf('\n}\n'))
  assert.match(block,/dialog>article:first-child:has\(>\.stub\) \{grid-template-columns:minmax\(0,1fr\) 284px\}/)
  assert.match(block,/>\.stub::before \{inset:0 auto 0 -1px;/)
  const raceWide = race.slice(race.indexOf('@media (min-width:520px) and (min-aspect-ratio:1/1) {'))
  assert.match(raceWide.slice(0,raceWide.indexOf('\n}\n')),/\.ink-controls \.race>\.stub \{flex:0 0 284px;/)
})

test('paused, the HUD steps back: the map, the clock, the row and the radio',()=>{
  assert.match(css,/^body:has\(\.ink-controls dialog\[open\]\) :is\(\.ink-route,\.ink-controls \.corner,\.ink-live,\.ink-city,\.ink-radio:not\(\.open\)\) \{display:none!important\}$/m)
})

test('the results keep their height and the card scrolls, so the stub never covers their buttons',()=>{
  const race = read('src/game/routes/race.css')
  assert.match(race,/^\.ink-controls \.race \.results:not\(\[hidden\]\) \{flex-shrink:0\}$/m)
  assert.match(race,/^\.ink-controls \.race>\.stub \{flex:none\}$/m)
  assert.match(race,/article\.race:not\(\[hidden\]\) \{[^}]*overflow-y:auto/)
  assert.match(race,/^\.ink-controls \.race \.results footer \{position:sticky;bottom:0;/m)
  // The card's own footers are its sections': the stub is a footer too, and
  // none of their rules reach it.
  assert.doesNotMatch(race,/\.ink-controls \.race footer|\.credit\b/)
})
