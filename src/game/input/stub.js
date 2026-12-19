// The optional signup form at the foot of the pause menu and results.
import './stub.css'
import { stubMarkup } from './ink.js'
import { form } from '../signup.js'

export { stubMarkup }

// The form into a stub already in the page (its markup is ink.js's stubMarkup), in a build that has it.
// `source` is where it was entered, 'menu' or 'results' (signup.js).
export function fill(node, source, options) {
  const news = node?.querySelector('.news')
  if (!news) return null
  const signup = form(source, options)
  news.append(signup.node)
  return signup
}

// A stub of its own, for a card built in code: {node, signup}.
// `id` names its field, apart from the cards' own (signup.js).
export function stub(source, {signup = __SIGNUP__, post, id} = {}) {
  const holder = document.createElement('div')
  holder.innerHTML = stubMarkup(signup)
  const node = holder.firstElementChild
  return {node, signup: signup ? fill(node, source, {post, id}) : null}
}
