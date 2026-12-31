// The Flask build is same-origin. A Pages build receives a public HTTPS API origin.
export const base = import.meta.env?.BASE_URL || '/'
export const apiOrigin = import.meta.env?.VITE_API_ORIGIN || ''
export const fallbackArt = base + 'static/star.svg'
