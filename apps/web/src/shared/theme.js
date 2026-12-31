import { $ } from './dom.js'
import { icon } from './icons.js'
function theme(dark) {
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  $('#theme').innerHTML = icon(dark ? 'sun' : 'moon')
  $('#theme').setAttribute('aria-label', dark ? 'Use light mode' : 'Use dark mode')
}
export function initTheme() {
  theme(localStorage.getItem('theme') !== 'light')
  $('#theme').onclick = () => {
    theme(document.documentElement.dataset.theme !== 'dark')
    localStorage.setItem('theme', document.documentElement.dataset.theme)
  }
}
