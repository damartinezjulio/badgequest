import { fallbackArt } from './shared/paths.js'
import { initTheme } from './shared/theme.js'
import { initIcons } from './shared/icons.js'
import { startHero } from './features/hero/index.js'
import './features/profile/profile.js'
initIcons()
initTheme()
startHero()
document.addEventListener(
  'error',
  (event) => {
    const el = event.target
    if (el.matches?.('img') && !el.src.endsWith('star.svg')) el.src = fallbackArt
  },
  true,
)
