const shapes = {
  book: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  video: 'M4 4h16v16H4zM10 9l5 3-5 3z',
  audio: 'M9 17V6l11-2v11M9 10l11-2M9 17a3 2 0 1 1-6 0 3 2 0 1 1 6 0M20 15a3 2 0 1 1-6 0 3 2 0 1 1 6 0',
  snow: Array.from(
    { length: 6 },
    (_, i) =>
      `<path transform="rotate(${i * 60} 12 12)" d="M12 1v11M9.5 3.5 12 6l2.5-2.5M10 7l2 2 2-2"/>`,
  ).join(''),
  github:
    '<path fill="currentColor" stroke="none" d="M12 1a11 11 0 0 0-3.48 21.44c.55.1.75-.24.75-.53v-2.05c-3.06.66-3.7-1.3-3.7-1.3-.5-1.27-1.22-1.62-1.22-1.62-1-.68.08-.67.08-.67 1.1.08 1.68 1.14 1.68 1.14.98 1.68 2.57 1.2 3.19.92.1-.71.38-1.2.69-1.47-2.44-.28-5.01-1.22-5.01-5.44 0-1.2.43-2.18 1.13-2.95-.12-.28-.49-1.4.11-2.91 0 0 .92-.3 3.02 1.13a10.4 10.4 0 0 1 5.5 0c2.1-1.43 3.02-1.13 3.02-1.13.6 1.51.23 2.63.11 2.91a4.25 4.25 0 0 1 1.13 2.95c0 4.23-2.57 5.16-5.02 5.43.4.34.75 1.01.75 2.04v3.02c0 .29.2.64.76.53A11 11 0 0 0 12 1Z"/>',
  coffee: 'M3 8h14v7a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5zM17 9h2a3 3 0 0 1 0 6h-2M6 2v3m4-3v3m4-3v3',
  download: 'M12 2v13m-5-5 5 5 5-5M3 15v5h18v-5',
  upload: 'M12 15V2m-5 5 5-5 5 5M3 15v5h18v-5',
  restart: 'M3 4v6h6M3 10a9 9 0 1 1 1 7',
  mute: 'M3 9h4l5-5v16l-5-5H3zM16 10l5 5m0-5-5 5',
  sound: 'M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8M19 5q6 7 0 14',
  expand: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  close: 'M5 5l14 14M19 5 5 19',
  envelope: 'M2 5h20v14H2zM2 6l10 7L22 6',
  letter: 'M5 2h10l4 4v16H5zM14 2v5h5M9 11h6m-6 4h6m-6 3h3',
  tree: 'M12 2 5 10h3l-5 6h4l-3 3h16l-3-3h4l-5-6h3zM12 19v3',
  image:
    '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m4 18 4-4 2 2 5-6 6 7"/>',
  gift: 'M2 8h20v4H2zM4 12v9h16v-9M12 8v13M12 8C10-4 0 5 7 8m5 0c2-12 12-3 5 0',
  pen: 'M14 5l5 5m-16 11 1-5L17 3q1-1 2 0l2 2q1 1 0 2L8 20zM13 21h8',
  lock: '<rect x="4" y="10" width="16" height="12" rx="3"/><path d="M7 10V7a5 5 0 1 1 10 0v3m-5 5v2"/>',
  left: 'M15 5 8 12l7 7',
  right: 'M9 5l7 7-7 7',
  plus: 'M12 4v16M4 12h16',
}
export function icon(id) {
  const shape = shapes[id]
  return `<svg aria-hidden="true" viewBox="0 0 24 24">${shape.startsWith('<') ? shape : '<path d="' + shape + '"/>'}</svg>`
}
document.querySelectorAll('[data-icon]').forEach((el) => (el.outerHTML = icon(el.dataset.icon)))
