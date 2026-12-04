'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const quickCommandsPath = path.join(__dirname, 'src', 'renderer', 'quick-commands.js');
const rendererBundlePath = path.join(__dirname, 'meter-renderer.js');

function createMiniDom() {
  const styles = new Map();
  const listeners = new Map();

  function makeEl(tag) {
    const attrs = new Map();
    const children = [];
    const elListeners = new Map();
    const el = {
      tagName: tag.toUpperCase(),
      className: '',
      textContent: '',
      value: tag.toLowerCase() === 'textarea' ? '' : undefined,
      parentElement: null,
      children,
      get firstChild() { return children[0] || null; },
      setAttribute(k, v) { attrs.set(k, String(v)); if (k === 'id') el.id = String(v); },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      appendChild(child) { child.parentElement = el; children.push(child); return child; },
      insertBefore(child, ref) {
        child.parentElement = el;
        const idx = children.indexOf(ref);
        if (idx >= 0) children.splice(idx, 0, child);
        else children.push(child);
        return child;
      },
      remove() {
        if (el.parentElement) {
          const i = el.parentElement.children.indexOf(el);
          if (i >= 0) el.parentElement.children.splice(i, 1);
          el.parentElement = null;
        }
        if (el.id && styles.has(el.id)) styles.delete(el.id);
      },
      addEventListener(evt, fn) {
        if (!elListeners.has(evt)) elListeners.set(evt, []);
        elListeners.get(evt).push(fn);
      },
      dispatchEvent(evt) {
        el.lastEvent = evt;
        const fns = elListeners.get(evt.type) || [];
        for (const fn of fns) fn(evt);
        return true;
      },
      click() {
        el.dispatchEvent({ type: 'click', target: el, preventDefault() {}, stopPropagation() {} });
      },
      focus() { el.focused = true; },
      setSelectionRange(a, b) { el.selStart = a; el.selEnd = b; },
      closest(sel) {
        if (sel.includes('.ag-qcmd-menu-wrap')) {
          let cur = el;
          while (cur) {
            if (String(cur.className).includes('ag-qcmd-menu-wrap')) return cur;
            cur = cur.parentElement;
          }
        }
        return null;
      },
      querySelector(sel) {
        return el.querySelectorAll(sel)[0] || null;
      },
      querySelectorAll(sel) {
        const res = [];
        const walk = (node) => {
          for (const c of node.children) {
            const matchAttr = sel.match(/^\[([^=\]]+)="([^"]+)"\]$/);
            if (matchAttr && c.getAttribute(matchAttr[1]) === matchAttr[2]) res.push(c);
            else if (sel.includes('textarea') && c.tagName === 'TEXTAREA') res.push(c);
            else if (sel === '.surface-composer' && String(c.className).includes('surface-composer')) res.push(c);
            walk(c);
          }
        };
        walk(el);
        return res;
      }
    };
    return el;
  }

  const head = makeEl('head');
  const body = makeEl('body');
  const composer = makeEl('div');
  composer.className = 'surface-composer';
  const textarea = makeEl('textarea');
  composer.appendChild(textarea);
  body.appendChild(composer);

  const document = {
    head,
    body,
    createElement: makeEl,
    createElementNS: (_ns, tag) => makeEl(tag),
    getElementById(id) {
      return head.children.find(c => c.id === id) || null;
    },
    querySelectorAll(sel) { return body.querySelectorAll(sel); },
    addEventListener(evt, fn) { listeners.set(evt, fn); },
    removeEventListener(evt) { listeners.delete(evt); }
  };

  return { document, composer, textarea, listeners };
}

test('quick-commands mounts branch button + slash menu and inserts commands without duplicating', () => {
  const src = fs.readFileSync(quickCommandsPath, 'utf8');
  const { document, composer, textarea } = createMiniDom();
  const sandbox = {
    document,
    window: { HTMLTextAreaElement: { prototype: {} } },
    state: { route: 'test-route' },
    setTimeout,
    clearTimeout,
    exports: {}
  };
  const wrapped = `${src}\nexports.initQuickCommandBar = initQuickCommandBar;\nexports.disposeQuickCommandBar = disposeQuickCommandBar;`;
  vm.runInNewContext(wrapped, sandbox);

  sandbox.exports.initQuickCommandBar();

  const bar = composer.querySelector('[data-ag-quick-cmd-bar="true"]');
  assert.ok(bar, 'should mount quick command bar inside .surface-composer');

  const branchBtn = bar.querySelector('[data-ag-qcmd="/btw"]');
  assert.ok(branchBtn, 'should render primary /btw branch button');

  // 1. Empty draft -> inserts "/btw "
  branchBtn.click();
  assert.equal(textarea.value, '/btw ');
  assert.equal(textarea.focused, true);

  // 2. Clicking again should not duplicate "/btw "
  branchBtn.click();
  assert.equal(textarea.value, '/btw ');

  // 3. Existing user draft -> prepends "/btw "
  textarea.value = '帮我查一下这个问题';
  branchBtn.click();
  assert.equal(textarea.value, '/btw 帮我查一下这个问题');

  // 4. Dropdown menu -> select "/plan"
  textarea.value = '';
  const trigger = bar.querySelector('[data-ag-qcmd-menu-trigger="true"]');
  assert.ok(trigger, 'should render slash commands dropdown trigger');
  trigger.click();
  assert.equal(trigger.getAttribute('aria-expanded'), 'true');

  const planItem = bar.querySelector('[data-ag-qcmd-item="/plan"]');
  assert.ok(planItem, 'should include /plan in dropdown menu');
  planItem.click();
  assert.equal(textarea.value, '/plan ');
  assert.equal(trigger.getAttribute('aria-expanded'), 'false');

  // 5. Dispose removes injected bar and style
  sandbox.exports.disposeQuickCommandBar();
  assert.equal(composer.querySelector('[data-ag-quick-cmd-bar="true"]'), null);
  assert.equal(document.getElementById('ag-quick-cmd-style'), null);
});

test('Lexical contenteditable editor does not double-insert via synthetic InputEvent after execCommand', () => {
  const src = fs.readFileSync(quickCommandsPath, 'utf8');
  const { document, composer, textarea } = createMiniDom();
  // Replace textarea with a Lexical contenteditable div
  textarea.remove();
  const lexical = document.createElement('div');
  lexical.setAttribute('data-lexical-editor', 'true');
  lexical.setAttribute('contenteditable', 'true');
  let dispatchedInputEvents = 0;
  const origDispatch = lexical.dispatchEvent;
  lexical.dispatchEvent = (evt) => {
    if (evt && evt.type === 'input') dispatchedInputEvents++;
    return origDispatch(evt);
  };
  composer.querySelector = (sel) => {
    if (sel.includes('data-lexical-editor')) return lexical;
    return composer.querySelectorAll(sel)[0] || null;
  };
  composer.appendChild(lexical);

  const execCalls = [];
  document.execCommand = (cmd, _ui, val) => {
    execCalls.push({ cmd, val });
    if (cmd === 'insertText') {
      lexical.textContent = String(val || '');
      return true;
    }
    return true;
  };

  const sandbox = {
    document,
    window: { HTMLTextAreaElement: { prototype: {} } },
    state: { route: 'test-route' },
    setTimeout,
    clearTimeout,
    exports: {}
  };
  vm.runInNewContext(`${src}\nexports.initQuickCommandBar = initQuickCommandBar;`, sandbox);
  sandbox.exports.initQuickCommandBar();

  const branchBtn = composer.querySelector('[data-ag-qcmd="/btw"]');
  branchBtn.click();

  assert.equal(lexical.textContent, '/btw ');
  assert.equal(dispatchedInputEvents, 0, 'must not dispatch extra synthetic input event when execCommand succeeds');
  assert.deepEqual(execCalls, [{ cmd: 'insertText', val: '/btw ' }]);
});

test('meter-renderer.js bundle includes quick-commands module and passes syntax check', () => {
  const bundle = fs.readFileSync(rendererBundlePath, 'utf8');
  assert.ok(bundle.includes('initQuickCommandBar'), 'bundle should contain initQuickCommandBar');
  assert.ok(bundle.includes('ag-quick-cmd-bar'), 'bundle should contain quick-cmd styles');
  new vm.Script(bundle, { filename: 'meter-renderer.js' });
});
