// Use the same easing on touch, pointer and keyboard paths. Keep state changes
// synchronous, even when the user switches direction before an animation ends.
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const ease = 'cubic-bezier(.18,.8,.22,1)'
export function move(el, frames, duration = 280, delay = 0) {
  if (reduced.matches || !el?.animate) return
  return el.animate(frames, { duration, delay, easing: ease, fill: 'backwards' })
}
export function reveal(el, delta = 12, delay = 0) {
  move(
    el,
    [
      { opacity: 0, transform: 'translateY(' + delta + 'px)' },
      { opacity: 1, transform: 'translateY(0)' },
    ],
    320,
    delay,
  )
}
// Let the browser handle perpendicular gestures and pinch zoom. Only turn a
// page once the drag is intentional. On short screens keep body text scrollable.
export function swipe(el, vertical, commit, enabled = () => true) {
  let gesture
  const axis = vertical ? 'Y' : 'X'
  const pointer = (e) => (vertical ? e.clientY : e.clientX)
  const cross = (e) => (vertical ? e.clientX : e.clientY)
  const reset = () => {
    if (gesture?.dragging && gesture.target.isConnected) {
      gesture.target.style.transform = ''
      move(gesture.target, [{ transform: gesture.last }, { transform: 'none' }], 220)
    }
    gesture = null
  }
  el.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary) {
      reset()
      return
    }
    if (e.pointerType === 'mouse' || e.target.closest('a,.close,.pager,#back')) return
    if (!enabled()) return
    if (vertical && el.scrollHeight > el.clientHeight + 1 && !e.target.closest('.badge')) return
    gesture = {
      x: pointer(e),
      y: cross(e),
      target: vertical ? el.querySelector('#content') : el,
      id: e.pointerId,
    }
  })
  el.addEventListener('pointermove', (e) => {
    if (!gesture || gesture.id !== e.pointerId) return
    const dx = pointer(e) - gesture.x
    if (!gesture.dragging) {
      if (Math.abs(dx) < 8) return
      if (Math.abs(dx) < Math.abs(cross(e) - gesture.y) * 1.15) {
        reset()
        return
      }
      el.setPointerCapture(e.pointerId)
      gesture.dragging = true
    }
    if (reduced.matches) return
    gesture.last = 'translate' + axis + '(' + Math.max(-105, Math.min(105, dx * 0.55)) + 'px)'
    gesture.target.style.transform = gesture.last
  })
  el.addEventListener('pointercancel', reset)
  el.addEventListener('pointerup', (e) => {
    if (!gesture || gesture.id !== e.pointerId) return
    const dx = pointer(e) - gesture.x
    if (gesture.dragging && Math.abs(dx) > 44) {
      const offset = gesture.last
      gesture.target.style.transform = ''
      if (commit(-Math.sign(dx)) !== false) {
        gesture = null
        return
      }
      gesture.last = offset
    }
    reset()
  })
}
