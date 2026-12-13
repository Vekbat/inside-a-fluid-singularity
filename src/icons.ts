// An open helix and a family of line icons at a common stroke weight.
export const helix = `<svg class="helix" viewBox="0 0 56 56" fill="none" aria-hidden="true">
  <g transform="rotate(-18 28 28)" stroke="currentColor" stroke-width="1.45">
  ${Array.from({length:7},(_,i)=> `<ellipse cx="28" cy="${10.5+i*5.72}" rx="${[22.8,19,14.7,10.9,8.1,6.7,7.8][i]}" ry="${[7.35,6.65,5.7,4.65,3.8,3.2,3.55][i]}"/>`).join('')}
  </g></svg>`
export const icons: Record<string, string> = {
  guide: '<circle cx="12" cy="12" r="9"/><path d="m10 8 6 4-6 4Z" fill="currentColor"/>',
  voice: '<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3m-3 0h6"/>',
  music: '<path d="M9 17V6l11-3v12M9 9l11-3"/><ellipse cx="6" cy="18" rx="3" ry="2.5"/><ellipse cx="17" cy="16" rx="3" ry="2.5"/>',
  prev: '<path d="M6 6v12m12-11L9 12l9 5z" fill="currentColor"/>',
  skip: '<path d="M18 6v12M6 7l9 5-9 5z" fill="currentColor"/>',
  chevron: '<path d="m6 10 6 6 6-6"/>',
  right: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
  exit: '<path d="M10 4H4v16h6m-1-8h12m-5-5 5 5-5 5"/>',
  play: '<path fill="currentColor" stroke="none" d="M6 4.7Q6 2.9 7.7 3.9L20 11.1Q21.4 12 20 12.9L7.7 20.1Q6 21.1 6 19.3Z"/>',
  pause: '<g fill="currentColor" stroke="none"><rect x="5.7" y="4" width="4.3" height="16" rx="1.1"/><rect x="14" y="4" width="4.3" height="16" rx="1.1"/></g>',
  swap: '<path d="M5 6h15m-4-4 4 4-4 4M19 18H4m4 4-4-4 4-4"/>',
  reset: '<path d="M3.6 10a8.6 8.6 0 1 1 1.6 7M3 4v6h6"/>',
  next: '<path d="m6 6 6 6-6 6m7-12 6 6-6 6"/>',
  left: '<path d="M20 12H4m6.5-6.5L4 12l6.5 6.5"/>',
  math: '<path d="M18.5 7.5V4H5l8 8-8 8h13.5v-3.5"/>',
  cc: '<rect x="2" y="4" width="20" height="16" rx="3"/><path d="M10 10.5c0-2.1-4.3-2.1-4.3.1v2.8c0 2.2 4.3 2.2 4.3.1m8-3c0-2.1-4.3-2.1-4.3.1v2.8c0 2.2 4.3 2.2 4.3.1"/>',
  full: '<path d="M8.5 3.5h-5v5m12-5h5v5m-17 7v5h5m12-5v5h-5"/>',
  exitfull: '<path d="M3.5 8.5h5v-5m7 0v5h5m-17 7h5v5m7 0v-5h5"/>',
  plus: '<path d="M5 12h14M12 5v14"/>', minus: '<path d="M5 12h14"/>',
  cross: '<path d="m5 5 14 14M5 19 19 5"/>',
  home: '<circle cx="12" cy="12" r="7.7"/><circle cx="12" cy="12" r="2.5"/><path d="M1.6 12h2m16.8 0h2M12 1.6v2m0 16.8v2"/>',
  tracer: '<circle cx="17" cy="7" r="3.6"/><path d="M13.2 6.8C6.6 6.8 2 10.2 2 14.7c0 4 4 6.1 8.6 4.9 3.5-.9 4.8-4.7 2.4-5.9-1.2-.7-3.1-.3-3.8.9" stroke-dasharray="20 3 3 3 1 3" />',
  ring: '<g transform="rotate(-22 12 12)"><ellipse cx="12" cy="12" rx="10.4" ry="6"/><ellipse cx="12" cy="12" rx="5.9" ry="2.75"/></g>',
  lens: '<circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5M7.7 10.5h5.6m-2.8-2.8v5.6"/>',
  volume: '<path d="m12 2.3 8.5 4.9v9.6L12 21.7l-8.5-4.9V7.2L12 2.3Zm-8.5 5L12 12l8.5-4.7M12 12v9.5"/>',
  horizontal: '<path d="M2 12 12 7l10 5-10 5Z" fill="currentColor" fill-opacity=".22"/><path d="m2 8 10-5 10 5M2 16l10 5 10-5"/>',
  vertical: '<path d="m8 2 8 4v16l-8-4Z" fill="currentColor" fill-opacity=".22"/><path d="m5 5-2-1v13l2 1M19 6l2 1v13l-2-1"/>',
  external: '<path d="M9 5H4v15h15v-5M13 4h7v7m0-7L10 14"/>',
  orbit: '<g transform="rotate(-27 12 12)"><ellipse cx="12" cy="12" rx="11" ry="4.5"/><circle cx="12" cy="12" r="8"/><circle cx="4" cy="9" r="1.5" fill="currentColor"/></g>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.5"/>',
  down: '<path d="M12 4v16m-6-6 6 6 6-6"/>',
  up: '<path d="M12 20V4m-6 6 6-6 6 6"/>',
}
export function icon(key: string) {
  return `<svg viewBox="0 0 24 24" stroke-width="1.65" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" fill="none" class="icon" aria-hidden="true">${icons[key] || ''}</svg>`
}
export function decorate(root: ParentNode) {
  for (const el of root.querySelectorAll<HTMLElement>('[data-icon]')) el.innerHTML = icon(el.dataset.icon!)
  for (const el of root.querySelectorAll<HTMLElement>('[data-helix]')) el.innerHTML = helix
}
