export const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') => {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text) e.textContent = text;
  return e;
};
export const button = (text: string, click: () => void, className = '') => {
  const b = el('button', className, text);
  b.type = 'button';
  b.addEventListener('click', click);
  return b;
};
export const caps = (...names: string[]) => names.map((n) => el('kbd', '', n));

/** One screen of the menu. */
export interface Page {
  readonly root: HTMLElement;
  /** Fills it with what is true now. */
  open: () => void;
  close?: () => void;
}
export function page(className: string, title: string, back: () => void) {
  const root = el('div', `page ${className}`), head = el('header'), body = el('div', 'body'), foot = el('footer');
  head.append(el('h2', '', title));
  foot.append(button('Back', back, 'back'));
  root.append(head, body, foot);
  root.hidden = true;
  return { root, head, body, foot };
}
