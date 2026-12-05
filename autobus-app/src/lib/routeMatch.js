export const normText = s =>
  (s ?? '')
    .replace(/[’ʼ`´‘]/g, "'")
    .trim()
    .toLowerCase()

export function routeMatchesEndpoints(route, from, to) {
  if (!route) return false
  if (from && normText(route.from) !== normText(from)) return false
  if (to && normText(route.to) !== normText(to)) return false
  return true
}

export function routeSearchText(route, ...extra) {
  return normText([route.from, route.to, ...extra].join(' '))
}