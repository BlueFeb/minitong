// dom.js — tiny DOM helpers. No innerHTML anywhere: text goes in as text nodes.
// Owned by the shell agent. See docs/UI.md for the full API.

const SVG_NS = 'http://www.w3.org/2000/svg';

// Properties that must be set as DOM properties (not attributes) to behave correctly.
const PROP_KEYS = new Set(['value', 'checked', 'selected', 'disabled', 'hidden', 'multiple',
  'readOnly', 'required', 'indeterminate', 'muted', 'defaultValue', 'defaultChecked', 'inert']);

function applyProps(el, props, isSvg) {
  if (!props) return;
  for (const key of Object.keys(props)) {
    const val = props[key];
    if (key === 'innerHTML' || key === 'outerHTML' || key === 'html') {
      throw new Error('h(): innerHTML is not allowed — pass children instead');
    }
    if (val === undefined || val === null) continue;
    if (key === 'class' || key === 'className') {
      const cls = Array.isArray(val) ? val.filter(Boolean).join(' ') : String(val);
      if (cls) el.setAttribute('class', cls);
    } else if (key === 'style') {
      if (typeof val === 'string') el.style.cssText = val;
      else {
        for (const [k, v] of Object.entries(val)) {
          if (v === undefined || v === null || v === false) continue;
          if (k.startsWith('--') || k.includes('-')) el.style.setProperty(k, String(v));
          else el.style[k] = v;
        }
      }
    } else if (key === 'dataset') {
      for (const [k, v] of Object.entries(val)) if (v !== undefined && v !== null) el.dataset[k] = String(v);
    } else if (key === 'ref') {
      if (typeof val === 'function') val(el);
    } else if (key.length > 2 && key.startsWith('on') && typeof val === 'function') {
      el.addEventListener(key.slice(2).toLowerCase(), val);
    } else if (key === 'text' || key === 'textContent') {
      el.textContent = String(val);
    } else if (!isSvg && (PROP_KEYS.has(key) || key === 'readonly')) {
      el[key === 'readonly' ? 'readOnly' : key] = val;
    } else if (key === 'for' || key === 'htmlFor') {
      el.setAttribute('for', String(val));
    } else if (key.startsWith('aria-') && typeof val === 'boolean') {
      el.setAttribute(key, String(val)); // aria-pressed: false → "false" (not removed)
    } else if (val === false) {
      continue;
    } else if (val === true) {
      el.setAttribute(key, '');
    } else {
      el.setAttribute(key, String(val));
    }
  }
}

function appendChildren(el, children) {
  for (const child of children) {
    if (child === null || child === undefined || child === false || child === true) continue;
    if (Array.isArray(child)) appendChildren(el, child);
    else if (child instanceof Node) el.appendChild(child);
    else el.appendChild(document.createTextNode(String(child)));
  }
}

/**
 * Create an HTML element.
 * h('button', { class: 'btn', onClick: fn, 'aria-label': '닫기' }, '닫기')
 */
export function h(tag, props, ...children) {
  if (props instanceof Node || Array.isArray(props) || typeof props === 'string' || typeof props === 'number') {
    children.unshift(props);
    props = null;
  }
  const el = document.createElement(tag);
  applyProps(el, props, false);
  appendChildren(el, children);
  return el;
}

/** Same as h() but for SVG elements (svg, path, circle, g, text, …). */
export function svg(tag, props, ...children) {
  if (props instanceof Node || Array.isArray(props) || typeof props === 'string' || typeof props === 'number') {
    children.unshift(props);
    props = null;
  }
  const el = document.createElementNS(SVG_NS, tag);
  applyProps(el, props, true);
  appendChildren(el, children);
  return el;
}

/** Remove all children. Returns the element. */
export function clear(el) {
  if (!el) return el;
  while (el.firstChild) el.removeChild(el.firstChild);
  return el;
}

/**
 * Safe el.append(): children are handled exactly like h() children — null/undefined/false/true are
 * skipped and arrays are flattened. Native Element.append(null) would print the text "null".
 * append(clear(list), ...rows, cond ? note : null) → el
 */
export function append(el, ...children) {
  if (el) appendChildren(el, children);
  return el;
}

/**
 * Amount text that may wrap only between digit groups: '+20,000,000원' → ['+20,', <wbr>, '000,', <wbr>, '000원'].
 * Use as h() children together with `overflow-wrap: normal` on the element (the page default `anywhere`
 * would break inside a group). (extra)
 */
export function wrapNum(text) {
  const parts = String(text).split(',');
  return parts.flatMap((p, i) => (i < parts.length - 1 ? [p + ',', h('wbr')] : [p]));
}

/** 12400 → '12,400' (integers; negatives keep their sign). */
export function formatNumber(n) {
  const num = Number(n);
  if (!Number.isFinite(num)) return '0';
  const int = Math.trunc(num);
  const s = String(Math.abs(int)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return int < 0 ? '-' + s : s;
}

/** 12400 → '12,400원', -1500 → '-1,500원' */
export function formatWon(n) {
  return formatNumber(n) + '원';
}

/** 1500 → '+1,500원', -1500 → '-1,500원', 0 → '0원' */
export function formatSignedWon(n) {
  const num = Math.trunc(Number(n) || 0);
  return (num > 0 ? '+' : '') + formatWon(num);
}

/** 900 → '900점', 1200 → '1,200점' */
export function formatPoints(n) {
  return formatNumber(n) + '점';
}

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

function parseKey(dateKey) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateKey || ''));
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(d.getTime()) ? null : d;
}

/** '2026-12-04' → '12월 4일 (금)' (local time; invalid → '') */
export function formatDateKo(dateKey) {
  const d = parseKey(dateKey);
  if (!d) return '';
  return `${d.getMonth() + 1}월 ${d.getDate()}일 (${WEEKDAYS[d.getDay()]})`;
}

/** '2026-12' → '2026년 12월' (invalid → '') */
export function formatMonthKo(monthKey) {
  const m = /^(\d{4})-(\d{2})$/.exec(String(monthKey || ''));
  if (!m) return '';
  return `${Number(m[1])}년 ${Number(m[2])}월`;
}

/** Korean weekday letter for a date key: '2026-12-04' → '금' */
export function weekdayKo(dateKey) {
  const d = parseKey(dateKey);
  return d ? WEEKDAYS[d.getDay()] : '';
}
