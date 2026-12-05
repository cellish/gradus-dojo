/* dojo-shared ui — menu.js
 * Small pop-up menus for the dojo apps: the ⚙ at the top right (D68: the colour scheme and the app's own look
 * settings) and any other "⋯" or "▾" menu. First made in Reharm Dojo (QUEUE T101) and moved here (T79).
 *
 * Markup (the app writes it; menu.css gives it a look the app tunes with --dojo-menu-* variables):
 *   <span class="dojo-menu [dojo-menu-right]">
 *     <button type="button" class="… dojo-gear" aria-haspopup="true" aria-expanded="false" aria-label="設定" title="設定">
 *       <span class="dojo-ico" data-ico="gear"></span></button>
 *     <div class="dojo-pop" role="group" aria-label="設定"> … </div>
 *   </span>
 * Behaviour: one menu open at a time (a menu inside an open one keeps it open); clicks inside a pop keep it
 * open (sliders, checkboxes, selects); a click anywhere else closes it; Escape closes the innermost open menu
 * and gives the focus back to its button; a menu opened from the keyboard puts the focus on its first control.
 * A choice that should close the menu calls DojoUI.menu.close().
 *
 * The inside of the ⚙ (ui 0.5.0, QUEUE T108: Phrasing Dojo's form, the same in every app):
 *   <div class="dojo-sec"><h3 class="dojo-head">表示</h3> rows… </div>   a headed section (only when there are two or more)
 *   <div class="dojo-row"><span class="dojo-lbl"><span class="dojo-ico" data-ico="theme"></span>配色</span>
 *     <div class="dojo-seg" role="group"><button type="button" data-v="auto">自動</button>…</div></div>
 * A few choices are buttons side by side (.dojo-seg; DojoUI.bindChoice sets aria-pressed); more than four,
 * or ones that do not fit on a line at 390px, are a <select>. choice() builds either. init() fills each empty
 * .dojo-ico[data-ico] with its SVG (D83: a globe for the language, a half-filled circle ◐ for the theme;
 * SVG rather than emoji so every OS draws the same shape).
 * The ⚙ button itself (ui 0.7.0, QUEUE T113): a gear SVG instead of the character ⚙, whose size and shape
 * change with the OS and the font, and no "設定" text beside it (the aria-label and title keep the name).
 * menu.css gives .dojo-gear a square box (--dojo-gear-size, the height of the app's other top buttons) and a
 * 20px gear (--dojo-gear-icon).
 */
(function (root, factory) {
  const ns = factory();
  if (typeof module === 'object' && module.exports) module.exports = ns;
  else root.DojoUI = Object.assign(root.DojoUI || {}, ns);
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const version = '0.7.0';
  const MENU = '.dojo-menu', POP = '.dojo-pop', OPEN = 'is-open';
  let wired = false, doc = null;

  // 16×16, drawn in currentColor so the icon takes the label's colour
  const SVG = (body) => '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true" focusable="false">' + body + '</svg>';
  const ICONS = {
    globe: SVG('<circle cx="8" cy="8" r="6.3"/><ellipse cx="8" cy="8" rx="2.7" ry="6.3"/><path d="M1.9 5.7h12.2M1.9 10.3h12.2"/>'),
    // ◐: the left half filled, as the character U+25D0
    theme: SVG('<circle cx="8" cy="8" r="6.3"/><path d="M8 1.7a6.3 6.3 0 0 0 0 12.6z" fill="currentColor" stroke="none"/>'),
    // the ⚙ button (T113): eight teeth around a hole
    gear: SVG('<path stroke-linejoin="round" d="M6.67 2.66 6.8 0.8 9.2 0.8 9.33 2.66 10.83 3.29 12.24 2.06 13.94 3.76 12.71 5.17 13.34 6.67 15.2 6.8 15.2 9.2 13.34 9.33 12.71 10.83 13.94 12.24 12.24 13.94 10.83 12.71 9.33 13.34 9.2 15.2 6.8 15.2 6.67 13.34 5.17 12.71 3.76 13.94 2.06 12.24 3.29 10.83 2.66 9.33 0.8 9.2 0.8 6.8 2.66 6.67 3.29 5.17 2.06 3.76 3.76 2.06 5.17 3.29z"/><circle cx="8" cy="8" r="2.3"/>'),
  };
  function icon(name) { return ICONS[name] || ''; }
  function fillIcons(scope) {
    scope.querySelectorAll('.dojo-ico[data-ico]').forEach((s) => { if (!s.firstChild) s.innerHTML = icon(s.dataset.ico); });
  }

  // The form a choice takes: buttons side by side for up to four options, a <select> for more.
  function kindOf(n, kind) { return kind === 'seg' || kind === 'select' ? kind : n > 4 ? 'select' : 'seg'; }

  let uid = 0;
  /**
   * One labelled choice for a pop. opts: label (text), icon ('globe' | 'theme' | none), options ([{v, label,
   * lang}]), kind ('seg' | 'select' | 'auto', the default: kindOf), id (the control's id), doc.
   * Returns {row, label, control}: the control is a <select> or a .dojo-seg, either of which bindChoice takes.
   */
  function choice(opts = {}) {
    const d = opts.doc || doc || (typeof document !== 'undefined' ? document : null);
    const options = opts.options || [];
    const kind = kindOf(options.length, opts.kind);
    const row = d.createElement(kind === 'select' ? 'label' : 'div');
    row.className = 'dojo-row';
    const lbl = d.createElement('span');
    lbl.className = 'dojo-lbl';
    lbl.id = (opts.id || 'dojo-choice-' + (++uid)) + '-lbl';
    if (opts.icon) { const i = d.createElement('span'); i.className = 'dojo-ico'; i.dataset.ico = opts.icon; i.innerHTML = icon(opts.icon); lbl.appendChild(i); }
    const txt = d.createElement('span'); txt.textContent = opts.label || ''; lbl.appendChild(txt);
    row.appendChild(lbl);
    let control;
    if (kind === 'select') {
      control = d.createElement('select');
      for (const o of options) { const e = d.createElement('option'); e.value = o.v; e.textContent = o.label == null ? o.v : o.label; if (o.lang) e.lang = o.lang; control.appendChild(e); }
    } else {
      control = d.createElement('div');
      control.className = 'dojo-seg';
      control.setAttribute('role', 'group');
      control.setAttribute('aria-labelledby', lbl.id);
      for (const o of options) {
        const b = d.createElement('button'); b.type = 'button'; b.dataset.v = o.v; b.setAttribute('aria-pressed', 'false');
        b.textContent = o.label == null ? o.v : o.label; if (o.lang) b.lang = o.lang; control.appendChild(b);
      }
    }
    if (opts.id) control.id = opts.id;
    row.appendChild(control);
    return { row, label: txt, control };
  }

  const buttonOf = (m) => Array.from(m.children).find((c) => c.tagName === 'BUTTON');
  const popOf = (m) => Array.from(m.children).find((c) => c.matches && c.matches(POP));

  function setOpen(m, on) {
    m.classList.toggle(OPEN, on);
    const b = buttonOf(m); if (b) b.setAttribute('aria-expanded', String(on));
  }

  // Close every open menu except those containing `keep` (a menu, or any element inside one).
  function close(keep) {
    if (!doc) return;
    doc.querySelectorAll(`${MENU}.${OPEN}`).forEach((m) => { if (!(keep && m.contains(keep))) setOpen(m, false); });
  }

  function isOpen(m) { return m.classList.contains(OPEN); }

  function open(m, { focus = false } = {}) {
    close(m); setOpen(m, true);
    if (focus) { const p = popOf(m), f = p && p.querySelector('button, select, input, textarea, [tabindex]'); if (f) f.focus(); }
  }

  // Wire the menus under `scope` (default: the whole document). Safe to call again after adding menus.
  function init(scope) {
    const d = (scope && scope.ownerDocument) || scope || (typeof document !== 'undefined' ? document : null);
    if (!d) return;
    doc = d.nodeType === 9 ? d : d.ownerDocument;
    fillIcons(scope || doc);
    (scope || doc).querySelectorAll(MENU).forEach((m) => {
      if (m.dataset.dojoMenu === 'on') return;
      const b = buttonOf(m); if (!b) return;
      m.dataset.dojoMenu = 'on';
      b.setAttribute('aria-haspopup', 'true');
      b.setAttribute('aria-expanded', String(isOpen(m)));
      // detail 0: activated from the keyboard (Enter or Space), so the focus moves into the menu
      b.addEventListener('click', (e) => { if (isOpen(m)) setOpen(m, false); else open(m, { focus: e.detail === 0 }); });
    });
    if (wired) return;
    wired = true;
    doc.addEventListener('click', (e) => { if (!(e.target.closest && e.target.closest(MENU))) close(); });
    doc.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      const all = Array.from(doc.querySelectorAll(`${MENU}.${OPEN}`)); if (!all.length) return;
      const m = all[all.length - 1], b = buttonOf(m);   // the innermost: open menus come in document order
      setOpen(m, false); if (b) b.focus();
      e.stopPropagation();   // the app's own Escape (a dialog, an editor) is not run for this key press
    }, true);
  }

  // Fill the icons as soon as the page is parsed, so the ⚙ is not an empty button while a slow app is still
  // starting up (before it calls init()). init() fills any added later.
  if (typeof document !== 'undefined' && document.querySelectorAll) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => fillIcons(document));
    else fillIcons(document);
  }

  return { version, menu: { init, open, close, isOpen, choice, icon, kindOf } };
});
