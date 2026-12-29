const SVG_OPEN = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">';
const SVG_CLOSE = '</svg>';

const ICONS = {
  today: `${SVG_OPEN}<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/><path d="M8 15h3v3H8z" fill="currentColor" stroke="none"/>${SVG_CLOSE}`,
  training: `${SVG_OPEN}<path d="M4 9v6M20 9v6M7 7v10M17 7v10M7 12h10"/>${SVG_CLOSE}`,
  diet: `${SVG_OPEN}<path d="M5 11a7 7 0 0 0 14 0H5z"/><path d="M8 11c0-3 2-5 4-5s4 2 4 5"/><path d="M12 6c0-2 1-3 3-3"/>${SVG_CLOSE}`,
  records: `${SVG_OPEN}<rect x="5" y="4" width="14" height="16" rx="2"/><path d="M9 9h6M9 13h6M9 17h3"/>${SVG_CLOSE}`,
  plus: `${SVG_OPEN}<path d="M12 5v14M5 12h14"/>${SVG_CLOSE}`,
  close: `${SVG_OPEN}<path d="M6 6l12 12M18 6L6 18"/>${SVG_CLOSE}`,
  chevron: `${SVG_OPEN}<path d="M9 6l6 6-6 6"/>${SVG_CLOSE}`,
};

const openSheets = [];
let toastTimer = null;

const FOCUSABLE_SELECTOR = 'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

export function icon(name) {
  return ICONS[name] ?? ICONS.today;
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function showSheet({ title = '', content = '', onMount, onClose, dismissible = true } = {}) {
  const previousFocus = document.activeElement;
  const backdrop = document.createElement('div');
  backdrop.className = 'sheet-backdrop';

  const sheet = document.createElement('div');
  sheet.className = 'sheet';
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-modal', 'true');
  if (title) sheet.setAttribute('aria-label', String(title));
  sheet.tabIndex = -1;

  const head = document.createElement('div');
  head.className = 'sheet-head';
  const heading = document.createElement('h2');
  heading.textContent = String(title ?? '');
  head.appendChild(heading);

  const entry = { close: null, dismissible: Boolean(dismissible) };
  let closed = false;

  function close() {
    if (closed) return;
    closed = true;
    document.removeEventListener('keydown', handleKeydown);
    backdrop.remove();
    const index = openSheets.indexOf(entry);
    if (index !== -1) openSheets.splice(index, 1);
    if (previousFocus && typeof previousFocus.focus === 'function' && previousFocus.isConnected) {
      previousFocus.focus({ preventScroll: true });
    }
    if (typeof onClose === 'function') onClose();
  }
  entry.close = close;

  if (dismissible) {
    const closeButton = document.createElement('button');
    closeButton.type = 'button';
    closeButton.className = 'icon-btn';
    closeButton.setAttribute('aria-label', '关闭');
    closeButton.innerHTML = icon('close');
    closeButton.addEventListener('click', () => close());
    head.appendChild(closeButton);
  }
  sheet.appendChild(head);

  const body = document.createElement('div');
  body.className = 'sheet-body';
  if (content instanceof Node) body.appendChild(content);
  else body.innerHTML = String(content ?? '');
  sheet.appendChild(body);
  backdrop.appendChild(sheet);

  function handleKeydown(event) {
    const top = openSheets[openSheets.length - 1];
    if (!top || top !== entry) return;
    if (event.key === 'Escape') {
      if (!entry.dismissible) return;
      event.preventDefault();
      close();
      return;
    }
    if (event.key !== 'Tab') return;
    const focusables = [...sheet.querySelectorAll(FOCUSABLE_SELECTOR)]
      .filter((node) => !node.hidden && node.getAttribute('aria-hidden') !== 'true');
    if (focusables.length === 0) {
      event.preventDefault();
      sheet.focus({ preventScroll: true });
      return;
    }
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement;
    if (event.shiftKey) {
      if (active === first || !sheet.contains(active)) {
        event.preventDefault();
        last.focus({ preventScroll: true });
      }
    } else if (active === last || !sheet.contains(active)) {
      event.preventDefault();
      first.focus({ preventScroll: true });
    }
  }

  backdrop.addEventListener('click', (event) => {
    if (event.target === backdrop && dismissible) close();
  });
  document.addEventListener('keydown', handleKeydown);

  openSheets.push(entry);
  document.body.appendChild(backdrop);

  if (typeof onMount === 'function') onMount(body, close);

  const focusTarget = sheet.querySelector(FOCUSABLE_SELECTOR);
  (focusTarget ?? sheet).focus({ preventScroll: true });

  return entry;
}

export function closeAllSheets() {
  for (const entry of [...openSheets]) entry.close();
}

export function confirm({
  title = '确认', message = '', confirmText = '确定', cancelText = '取消', danger = false,
} = {}) {
  return new Promise((resolve) => {
    let settled = false;
    const settle = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };

    const content = document.createElement('div');
    content.innerHTML = `
      <p>${escapeHtml(message)}</p>
      <div class="sheet-actions">
        <button type="button" class="btn secondary" data-action="cancel">${escapeHtml(cancelText)}</button>
        <button type="button" class="btn${danger ? ' danger' : ''}" data-action="confirm">${escapeHtml(confirmText)}</button>
      </div>
    `;
    const cancelButton = content.querySelector('[data-action="cancel"]');
    const okButton = content.querySelector('[data-action="confirm"]');

    showSheet({
      title,
      content,
      onClose: () => settle(false),
      onMount: (body, close) => {
        cancelButton.addEventListener('click', () => {
          settle(false);
          close();
        });
        okButton.addEventListener('click', () => {
          settle(true);
          close();
        });
      },
    });
  });
}

export function toast(message) {
  document.querySelectorAll('.toast').forEach((node) => node.remove());
  const node = document.createElement('div');
  node.className = 'toast';
  node.setAttribute('role', 'status');
  node.textContent = String(message ?? '');
  document.body.appendChild(node);
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    node.remove();
    toastTimer = null;
  }, 2400);
}

export function downloadFile(filename, text) {
  const blob = new Blob([text], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
