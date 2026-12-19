// Separate pen shapes for the solid marks and the lighter, broken outlines.
const marks = {
  gauge: '<path d="M2 17A10 10 0 0 1 22 16.4l-3.2.2A6.9 6.9 0 0 0 5.1 17zm8.6-.2 6-8.3-3 9.3a1.8 1.8 0 0 1-3-1Z"/>',
  grip: '<path d="M1 7C2 25 15 24 19 7 14 19 5 23 1 7ZM21 0c-.5 3.7-1 4-5 5 3.6.3 4.1.5 4.3 4.6.9-3.8 1.6-4 4.7-4.7-3-.4-3.8-1.1-4-4.9ZM2 13q4 14 14 5Q6 29 2 13Z"/>',
  jump: '<path d="m3 13 8.7-11.5 9.1 11.2-8.6-6.2zM10.8 9l2.7.1-1.3 13-.9-9.3zm-4.1 4.2 1.3-1.4.2 6.4zm9.5-1.6 1.4 1.7-1.8 6.1z"/>',
  dive: '<path d="m3 10.4 9 5.3 9-5.7-8.9 10.2zm2.2-6 6.7 3.8 7.4-4-7.2 8.7z"/>',
  pause: '<path d="m6 4 4.4-.5L9 20.6l-4 .5zm8-1 4.6-.3-1 17-4.3.4z"/>',
  play: '<path d="M5 2.3 21.6 12 4.1 22.5z"/>',
  sound: '<path d="m1 9 5.3-.4L12 3.7l-.7 16.6-5.6-4.7-4.8-.2z"/><path class="line" d="M15 8.6q4 3.5-.3 7.2m3.6-10.5q7 6.9-.2 13"/>',
  muted: '<path d="m1 9 5.3-.4L12 3.7l-.7 16.6-5.6-4.7-4.8-.2z"/><path class="line" d="m15.6 9.2 6.5 6m-.2-6.4-6.8 6.9"/>',
  sun: '<path d="M5 15a7 7 0 0 1 14 0zM1 17l22-.5-.2 2-22-.3zm5 4.2 11.6-.7-1 1.9z"/><path class="line" d="m12 5 .2-3M6 7 4 4m14 3 2.5-3M3 11l-2.1-1m20.2 1 2-1"/>',
  moon: '<path d="M21 15A10 10 0 0 1 9 2C-.5 4-.5 18 8.1 21c5.5 2 11-.6 12.9-6Zm-3-14q0 4-5 4 4 1 4 5 1-4 5-4-4-1-4-5Z"/>',
  full: '<path class="line" d="m3 9 .5-5.6L9 3m6 .5h6l-.4 6M3 15l.3 5.8L9 21m6 0 5.7-.5L21 15"/>',
  exit: '<path class="line" d="m3 9 6-.3L9.4 3m6 0v6l5.6.3M3 15l5.7.3L9 21m6 0v-5.7l6-.3"/>',
  reset: '<path d="M4 10A9.2 9.2 0 0 1 21 8.7c4 13-15 18-18 5.1 6.5 11 18.4 4 15-4.4-2.2-5.7-10-4.7-11.8.8l3.9 1-8.4 1.4L1 4z"/>',
  // A course of orbs: two, and the way between them.
  course: '<path class="line" style="stroke-dasharray:2.2 2.6" d="M8.6 14.6Q11 8.6 14.8 8.2"/><circle cx="6.2" cy="17.6" r="3.9"/><circle class="line" cx="17.8" cy="6.4" r="3.6"/>',
  // The Course Builder: three bricks, two laid and one on top across them.
  brick: '<path d="m1.8 13.9 9.4-.3.2 7-9.5.2zm11-.3 9.4.1-.1 7-9.3-.1zM6.7 5.4l10.6-.3.2 6.9-10.7.2z"/>',
  // A map folded in three.
  map: '<path d="M2.2 5.6 7.7 3.3l-.2 15.5-5.4 2.3zM9 3.2l6.1 2.3.1 15.4-6.4-2.2zm7.5 2.2 5.4-2.3-.2 15.5-5.3 2.3z"/>',
  trophy: '<path d="M6 2.6 18.3 2l-.6 5.2c3.9-1.7 4.8 2.9-.9 5.3-1 1.6-2.2 2.7-3.6 3.2l.3 2.8 3.3.4.3 2.6-10.5.3.2-2.8 3.5-.4.1-2.8C8.9 15.1 7.7 14 6.8 12.3 1.3 10.1 1.9 5.3 5.8 7.2zm-.1 6.7C4.6 8.3 4 9.2 6 10.4zm12 .2-.1 1.2c1.8-1.1 1.5-2.1.1-1.2z"/>',
  // The camera assist: a camera marked A, and struck through when off.
  auto: '<path class="line" d="M3.2 7.6 14.2 7.2l.3 9.8-11.3.2ZM14.6 10.9 20.8 8l-.2 8.4-5.8-2.8"/><path class="line" style="stroke-width:1.6" d="M6.5 14.5 8.8 9.6l2.3 4.9M7.4 12.9h2.8"/>',
  manual: '<path class="line" d="M3.2 7.6 14.2 7.2l.3 9.8-11.3.2ZM14.6 10.9 20.8 8l-.2 8.4-5.8-2.8M3 2.8l18 18.4"/><path class="line" style="stroke-width:1.6" d="M6.5 14.5 8.8 9.6l2.3 4.9M7.4 12.9h2.8"/>',
  // Two people: Multiplayer.
  people: '<circle cx="8.5" cy="7" r="3.6"/><circle cx="17" cy="8" r="3"/><path d="M1.5 20.5c.4-4.6 3.2-7.2 7-7.2s6.6 2.6 7 7.2zm14.8 0c-.1-2.4-.9-4.3-2.3-5.7.9-.5 1.9-.8 2.9-.8 3.3 0 5.4 2.2 5.8 6.5z"/>',
  // A gamepad: Controls.
  keys: '<path fill-rule="evenodd" d="M6.5 7.5h11c2.6 0 4.2 2 4.8 5.4l.7 4c.4 2.4-2.2 3.8-3.9 2.1l-2.6-2.5H7.5l-2.6 2.5C3.2 20.7.6 19.3 1 16.9l.7-4C2.3 9.5 3.9 7.5 6.5 7.5ZM5.6 11.4h1.7V9.7h1.6v1.7h1.7V13H8.9v1.7H7.3V13H5.6Zm11.1-1.3a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2Zm2 2.4a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2Z"/>',
  // A small radio, and the same struck through: the music on and off.
  radio: '<path fill-rule="evenodd" d="M2.4 9.6 21.4 8.8l-.3 11.4-18.5.5ZM11 14.8a3 3 0 1 1-6 0 3 3 0 1 1 6 0Zm3-2.6h4.6v1.4H14Zm0 3.2h4.6v1.4H14Z"/><path class="line" d="M5.6 8.8 17.8 2.6"/>',
  quiet: '<path fill-rule="evenodd" d="M2.4 9.6 21.4 8.8l-.3 11.4-18.5.5ZM11 14.8a3 3 0 1 1-6 0 3 3 0 1 1 6 0Zm3-2.6h4.6v1.4H14Zm0 3.2h4.6v1.4H14Z"/><path class="line" d="M2.6 2.8l18.6 18.4"/>',
  // The ways out of a page of the menu: Back to the menu, and an X back to the game.
  back: '<path d="M10.4 4.3 12.6 6 8.3 10.6l12.6-.5.1 3.4-12.8.3 4.6 4.3-2 2.1L2.7 12z"/>',
  close: '<path d="m4.8 3.2 7.4 7.1 7-7.4 2 2.1-6.9 7.4 7 7-2.4 2.3-6.8-7.2-7.2 7.3-2-2.3 6.9-7-7.3-7z"/>',
  pulse: '<path class="line" d="M8.2 3.4 16 3.2l-.3 17.6-7.4-.2ZM3.6 8.2l-.3 7.6M20.6 8l-.2 7.8"/>',
  still: '<path class="line" d="M8.2 3.4 16 3.2l-.3 17.6-7.4-.2ZM3 2.8l18 18.4"/>'
}

export const icon = name => '<svg aria-hidden="true" viewBox="0 0 24 24">'+marks[name]+'</svg>'

// The head of every page of the menu: its name, and Back to the menu's
// main page where it was reached from there; on a page opened straight from
// play (the HUD's row, a key), an X back to the game instead. The page
// calls the menu's way back on [data-act="back"] and its way out on
// [data-act="close"] (overlay.js).
export const head = (id, title, direct = false) => `<header><h2 id="${id}">${title}</h2><div class="ways">`+
  (direct ? `<button type="button" class="close" data-act="close" aria-label="Close, back to the game">${icon('close')}</button>`
    : `<button type="button" class="back" data-act="back">${icon('back')}<span>Back</span></button>`)+
  '</div></header>'

// Only builds with a configured signup form need a card footer.
export const stubMarkup = signup => signup ? '<footer class="stub"><div class="news"></div></footer>' : ''

export const ring = `<svg class="rim" aria-hidden="true" viewBox="0 0 80 80">
  <path d="M41 3C19 2 4 19 4 40 3 59 20 77 39 77 62 77 76 59 76.5 39 77 19 61 4 41 3Z" fill="#140f28" fill-opacity=".52"/>
  <path d="M20 10C3 23 0 46 11 61 33 91 74 71 75 43 77 23 64 8 45 4 72 6 84 35 73 57 60 82 26 84 10 62-1 46 2 22 20 10ZM7 34Q14 1 49 5C32 1 10 10 7 34ZM38 72c16 1 27-8 31-18-5 14-20 21-31 18Z"/>
</svg>`
