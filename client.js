/**
 * 蓝月ui改进 — Client half.
 *
 * Puts a dark ringed, clickable chip on the sidebar section label ("工作区") and
 * folds the workspace / grouped-session list below it. The fold state persists
 * in localStorage and follows other tabs; an open sidebar search reveals the
 * list again.
 *
 * The sidebar section header ships no slot for its label, so this decorates the
 * host's own stable hooks instead of re-rendering anything:
 *   [data-sidebar-workspace-header]  -> the section header row
 *   [data-sidebar-list-area]         -> the workspace / session seat below it
 * State is carried on data-* attributes (React never rewrites those on these
 * nodes), so a className or children re-render cannot drop the ring.
 *
 * "Search is open" is read from the host's own expansion bit — the search input
 * carries tabIndex 0 only while the search is expanded (WorkspaceBrowser.tsx
 * sets tabIndex={searchExpanded ? 0 : -1}). Focus cannot be used: the host
 * clears the query with Escape without blurring the input, so a focused-input
 * test would never release the temporary reveal.
 */
window.__ModuleLoader__.load({
  id: '@local/lanyue-ui-improve',
  factory(require) {
    const HEADER_SELECTOR = '[data-sidebar-workspace-header]';
    const LIST_SELECTOR = '[data-sidebar-list-area]';
    const ZONE_ATTR = 'data-lanyue-zone';
    const CHIP_ATTR = 'data-lanyue-chip';
    const FOLD_ATTR = 'data-lanyue-folded';
    const SEARCH_ATTR = 'data-lanyue-searching';
    const OWNED_ID_ATTR = 'data-lanyue-own-id';
    const LIST_ID_PREFIX = 'lanyue-workspace-list';
    const STORAGE_KEY = 'lanyue-ui-improve.workspace-folded';
    const STYLE_ID = 'lanyue-ui-improve-style';

    const CSS = `
[${CHIP_ATTR}][${CHIP_ATTR}] {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  box-sizing: border-box;
  height: 24px;
  padding: 0 6px;
  border-radius: var(--dsw-radius-sm, 8px);
  border: 1px solid color-mix(in srgb, var(--dsw-alias-label-primary) 52%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 6%, transparent);
  color: var(--dsw-alias-label-secondary, var(--dsw-alias-label-primary));
  font: inherit;
  font-weight: 500;
  line-height: 22px;
  letter-spacing: 0.01em;
  white-space: nowrap;
  cursor: pointer;
  user-select: none;
  -webkit-user-select: none;
  transition:
    background-color 120ms var(--ds-ease-in-out, ease),
    border-color 120ms var(--ds-ease-in-out, ease),
    color 120ms var(--ds-ease-in-out, ease);
}

[${CHIP_ATTR}][${CHIP_ATTR}]::before {
  content: "";
  flex: none;
  width: 0;
  height: 0;
  margin-right: 1px;
  border-left: 4px solid currentColor;
  border-top: 4px solid transparent;
  border-bottom: 4px solid transparent;
  opacity: 0.85;
  transform: rotate(90deg);
  transition: transform 150ms var(--ds-ease-in-out, ease);
}

@media (hover: hover) {
  [${CHIP_ATTR}]:hover {
    background: var(--dsw-alias-interactive-bg-hover);
  }
}

[${CHIP_ATTR}]:active {
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 18%, transparent);
}

[${CHIP_ATTR}]:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid
    var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: -2px;
}

[${ZONE_ATTR}][${FOLD_ATTR}="1"] [${CHIP_ATTR}] {
  color: var(--dsw-alias-label-primary);
  border-color: color-mix(in srgb, var(--dsw-alias-label-primary) 78%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 11%, transparent);
}

@media (hover: hover) {
  [${ZONE_ATTR}][${FOLD_ATTR}="1"] [${CHIP_ATTR}]:hover {
    background: color-mix(in srgb, var(--dsw-alias-label-primary) 18%, transparent);
  }
}

[${ZONE_ATTR}][${FOLD_ATTR}="1"] [${CHIP_ATTR}]::before {
  transform: rotate(0deg);
}

[${ZONE_ATTR}][${FOLD_ATTR}="1"]:not([${SEARCH_ATTR}]) > ${LIST_SELECTOR} {
  display: none !important;
}
`;

    function readFold() {
      try {
        return window.localStorage.getItem(STORAGE_KEY) === '1';
      } catch {
        return false;
      }
    }

    function writeFold(folded) {
      try {
        window.localStorage.setItem(STORAGE_KEY, folded ? '1' : '0');
      } catch {
        /* private mode or blocked storage: the fold still works for this page */
      }
    }

    function pickText() {
      const tag = String(document.documentElement.lang || navigator.language || '');
      if (/^zh\b|^zh-/i.test(tag)) {
        return { fold: '收起工作区会话与分组', unfold: '展开工作区会话与分组' };
      }
      return { fold: 'Collapse workspaces', unfold: 'Expand workspaces' };
    }

    return {
      inject: [],
      apply(ctx) {
        if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;

        const text = pickText();
        const state = { folded: readFold(), zones: new Set() };
        const originals = new WeakMap();

        document.getElementById(STYLE_ID)?.remove();
        const style = document.createElement('style');
        style.id = STYLE_ID;
        style.textContent = CSS;
        document.head.appendChild(style);
        ctx.effect(() => () => {
          style.remove();
        }, 'lanyue-ui-improve: stylesheet');

        function setAttr(node, name, value) {
          if (node.getAttribute(name) !== value) node.setAttribute(name, value);
        }

        function remember(label) {
          if (originals.has(label)) return;
          originals.set(label, {
            title: label.getAttribute('title'),
            ariaLabel: label.getAttribute('aria-label'),
            ariaExpanded: label.getAttribute('aria-expanded'),
            ariaControls: label.getAttribute('aria-controls'),
            role: label.getAttribute('role'),
            tabindex: label.getAttribute('tabindex'),
          });
        }

        function restore(node, name, value) {
          if (value === null) node.removeAttribute(name);
          else node.setAttribute(name, value);
        }

        function paint(label, zone) {
          const folded = zone.getAttribute(FOLD_ATTR) === '1';
          setAttr(label, 'aria-expanded', folded ? 'false' : 'true');
          setAttr(label, 'title', folded ? text.unfold : text.fold);
        }

        function applyFold(zone, folded) {
          zone.setAttribute(FOLD_ATTR, folded ? '1' : '0');
          const label = zone.querySelector('[' + CHIP_ATTR + ']');
          if (label) paint(label, zone);
        }

        function refreshSearch(zone) {
          const header = zone.querySelector(HEADER_SELECTOR);
          let open = false;
          if (header) {
            for (const input of header.querySelectorAll('input')) {
              if (input.tabIndex >= 0) {
                open = true;
                break;
              }
              if (typeof input.value === 'string' && input.value.trim() !== '') {
                open = true;
                break;
              }
            }
          }
          if (open === zone.hasAttribute(SEARCH_ATTR)) return;
          if (open) zone.setAttribute(SEARCH_ATTR, '');
          else zone.removeAttribute(SEARCH_ATTR);
        }

        function decorate(zone, header, index) {
          const label = header.querySelector(':scope > span');
          if (!label) return false;
          if (zone.getAttribute(ZONE_ATTR) !== '1') {
            zone.setAttribute(ZONE_ATTR, '1');
            applyFold(zone, state.folded);
          }
          const list = zone.querySelector(LIST_SELECTOR);
          if (list && !list.id) {
            list.id = index === 0 ? LIST_ID_PREFIX : LIST_ID_PREFIX + '-' + index;
            list.setAttribute(OWNED_ID_ATTR, '');
          }
          if (label.getAttribute(CHIP_ATTR) !== '1') {
            remember(label);
            label.setAttribute(CHIP_ATTR, '1');
            label.setAttribute('role', 'button');
            label.tabIndex = 0;
          }
          if (list && list.id) setAttr(label, 'aria-controls', list.id);
          paint(label, zone);
          return true;
        }

        function undecorate(zone) {
          const label = zone.querySelector('[' + CHIP_ATTR + ']');
          if (label) {
            const saved = originals.get(label);
            if (saved) {
              restore(label, 'title', saved.title);
              restore(label, 'aria-label', saved.ariaLabel);
              restore(label, 'aria-expanded', saved.ariaExpanded);
              restore(label, 'aria-controls', saved.ariaControls);
              restore(label, 'role', saved.role);
              restore(label, 'tabindex', saved.tabindex);
              originals.delete(label);
            }
            label.removeAttribute(CHIP_ATTR);
          }
          const list = zone.querySelector(LIST_SELECTOR);
          if (list && list.hasAttribute(OWNED_ID_ATTR)) {
            list.removeAttribute('id');
            list.removeAttribute(OWNED_ID_ATTR);
          }
          zone.removeAttribute(ZONE_ATTR);
          zone.removeAttribute(FOLD_ATTR);
          zone.removeAttribute(SEARCH_ATTR);
        }

        function sync() {
          const live = new Set();
          let index = 0;
          for (const header of document.querySelectorAll(HEADER_SELECTOR)) {
            const zone = header.parentElement;
            if (!zone || !zone.querySelector(LIST_SELECTOR)) continue;
            if (!decorate(zone, header, index)) continue;
            live.add(zone);
            index += 1;
          }
          for (const zone of state.zones) {
            if (!live.has(zone)) undecorate(zone);
          }
          for (const zone of live) refreshSearch(zone);
          state.zones = live;
        }

        function toggle(zone) {
          state.folded = !state.folded;
          writeFold(state.folded);
          for (const target of state.zones) applyFold(target, state.folded);
          applyFold(zone, state.folded);
        }

        function chipOf(event) {
          const node = event.target;
          if (!(node instanceof Element)) return null;
          return node.closest('[' + CHIP_ATTR + ']');
        }

        function onPointer(event) {
          const chip = chipOf(event);
          if (!chip) return;
          const zone = chip.closest('[' + ZONE_ATTR + ']');
          if (!zone) return;
          event.preventDefault();
          event.stopPropagation();
          toggle(zone);
        }

        function onKeyDown(event) {
          if (event.repeat) return;
          if (event.key !== 'Enter' && event.key !== ' ' && event.key !== 'Spacebar') return;
          onPointer(event);
        }

        function onStorage(event) {
          if (event.key && event.key !== STORAGE_KEY) return;
          const next = readFold();
          if (next === state.folded) return;
          state.folded = next;
          for (const zone of state.zones) applyFold(zone, state.folded);
        }

        ctx.effect(() => {
          let frame = 0;
          let pristine = true;

          const run = () => {
            try {
              sync();
              if (state.zones.size > 0) pristine = false;
            } catch (reason) {
              console.warn('lanyue-ui-improve: sync failed', reason);
            }
          };

          const schedule = () => {
            if (frame) return;
            frame = window.requestAnimationFrame(() => {
              frame = 0;
              run();
            });
          };

          const onMutation = () => {
            /* The sidebar mounts header and list in one commit; a synchronous
               first pass lands before that paint instead of after it. */
            if (pristine) run();
            else schedule();
          };

          const quietly = (fn) => () => {
            try {
              fn();
            } catch {
              /* a disposed page must not throw from a late event */
            }
          };

          const observer = new MutationObserver(quietly(onMutation));
          observer.observe(document.body, { childList: true, subtree: true });
          const onResize = quietly(schedule);
          const onInput = quietly(schedule);
          const safePointer = (event) => {
            try {
              onPointer(event);
            } catch (reason) {
              console.warn('lanyue-ui-improve: toggle failed', reason);
            }
          };
          const safeKey = (event) => {
            try {
              onKeyDown(event);
            } catch (reason) {
              console.warn('lanyue-ui-improve: toggle failed', reason);
            }
          };
          const safeStorage = (event) => {
            try {
              onStorage(event);
            } catch {
              /* ignore a malformed storage event */
            }
          };

          window.addEventListener('resize', onResize, { passive: true });
          document.addEventListener('click', safePointer, true);
          document.addEventListener('keydown', safeKey, true);
          document.addEventListener('input', onInput, true);
          document.addEventListener('focusin', onInput, true);
          document.addEventListener('focusout', onInput, true);
          window.addEventListener('storage', safeStorage);
          run();

          return () => {
            observer.disconnect();
            window.removeEventListener('resize', onResize);
            document.removeEventListener('click', safePointer, true);
            document.removeEventListener('keydown', safeKey, true);
            document.removeEventListener('input', onInput, true);
            document.removeEventListener('focusin', onInput, true);
            document.removeEventListener('focusout', onInput, true);
            window.removeEventListener('storage', safeStorage);
            if (frame) window.cancelAnimationFrame(frame);
            for (const zone of state.zones) undecorate(zone);
            state.zones = new Set();
          };
        }, 'lanyue-ui-improve: workspace fold chip');
      },
    };
  },
});
