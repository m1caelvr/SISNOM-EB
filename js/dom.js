export const byId = id => document.getElementById(id);
export const show = (element, visible) => { element.hidden = !visible; };

export function node(tag, text = '', className = '') {
  const element = document.createElement(tag);
  if (text !== '') element.textContent = text;
  if (className) element.className = className;
  return element;
}

export function button(text, className, action) {
  const element = node('button', text, className);
  element.type = 'button';
  element.addEventListener('click', action);
  return element;
}
