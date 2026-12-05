/* dojo-shared ui — menu.js
 * Small pop-up menus for the dojo apps: the ⚙ at the top right (D68: the colour scheme and the app's own look
 * settings) and any other "⋯" or "▾" menu. First made in Reharm Dojo (QUEUE T101) and moved here (T79).
 *
 * Markup (the app writes it; menu.css gives it a look the app tunes with --dojo-menu-* variables):
 *   <span class="dojo-menu [dojo-menu-right]">
 *     <button type="button" aria-haspopup="true" aria-expanded="false" aria-label="設定">⚙</button>
 *     <div class="dojo-pop" role="group" aria-label="設定"> … </div>
 *   </span>
 * Behaviour: one menu open at a time (a menu inside an open one keeps it open); clicks inside a pop keep it
 * open (sliders, checkboxes, selects); a click anywhere else closes it; Escape closes the innermost open menu
 * and gives the focus back to its button; a menu opened from the keyboard puts the focus on its first control.
 * A choice that should close the menu calls DojoUI.menu.close().
 */
(function (root, factory) {
  const ns = factory();
  if (typeof module === 'object' && module.exports) module.exports = ns;
  else root.DojoUI = Object.assign(root.DojoUI || {}, ns);
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const version = '0.3.0';
  const MENU = '.dojo-menu', POP = '.dojo-pop', OPEN = 'is-open';
  let wired = false, doc = null;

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

  return { version, menu: { init, open, close, isOpen } };
});
