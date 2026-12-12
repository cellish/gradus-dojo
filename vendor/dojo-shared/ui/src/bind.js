/* dojo-shared ui — bind.js
 * Connects a control (a <select>, or a group of [data-v] buttons) to DojoUI.i18n or DojoUI.theme.
 */
(function (root, factory) {
  const ns = factory();
  if (typeof module === 'object' && module.exports) module.exports = ns;
  else root.DojoUI = Object.assign(root.DojoUI || {}, ns);
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const version = '0.12.0';

  function bindChoice(el, { get, set, onChange, labels } = {}) {
    const isSelect = el.tagName === 'SELECT';
    const items = () => (isSelect ? Array.from(el.options || el.querySelectorAll('option')) : Array.from(el.querySelectorAll('[data-v]')));
    const val = (it) => (isSelect ? it.value : it.dataset.v);
    const handlers = [];

    function sync() {
      const cur = get();
      // Labels are rewritten on every sync so they follow the language.
      items().forEach((it) => {
        const v = val(it);
        if (labels && labels[v]) it.textContent = labels[v]();
        if (!isSelect) it.setAttribute('aria-pressed', String(v === cur));
      });
      if (isSelect) el.value = cur;
    }

    if (isSelect) {
      const h = () => set(el.value);
      el.addEventListener('change', h);
      handlers.push(() => el.removeEventListener('change', h));
    } else {
      items().forEach((b) => {
        const h = () => set(b.dataset.v);
        b.addEventListener('click', h);
        handlers.push(() => b.removeEventListener('click', h));
      });
    }
    const off = onChange ? onChange(sync) : null;
    sync();
    return () => { handlers.forEach((f) => f()); if (typeof off === 'function') off(); };
  }

  return { version, bindChoice };
});
