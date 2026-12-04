  // =========================================================================
  // 快捷指令与分支对话按钮栏 (Quick Command Bar: 优先「分支对话 /btw」+ 常用指令菜单)
  // =========================================================================

  const QUICK_CMD_STYLE_ID = 'ag-quick-cmd-style';
  const QUICK_CMD_BAR_ATTR = 'data-ag-quick-cmd-bar';

  const QUICK_COMMANDS_LIST = [
    { cmd: '/btw', label: '分支对话', desc: '不打断主线开旁路分支（可提升为独立新聊天）', primary: true },
    { cmd: '/plan', label: '规划模式', desc: '复杂任务先制定分步计划再执行' },
    { cmd: '/compact', label: '压缩上下文', desc: '总结当前对话，释放上下文窗口' },
    { cmd: '/boost', label: '深度模式', desc: '复杂问题启用深度思考与多视角验证' },
    { cmd: '/grill-me', label: '需求访谈', desc: '通过交互问答对齐方案与设计细节' },
    { cmd: '/schedule', label: '定时任务', desc: '创建定时循环或单次延时自动化任务' },
    { cmd: '/goal', label: '长程目标', desc: '持续彻底推进，直到目标完全达成' },
    { cmd: '/teamwork', label: '多智能体协作', desc: '启动多 Agent 分工协作处理大项目' },
    { cmd: '/learn', label: '沉淀规则', desc: '将本次纠正或配置保存为长期习惯' }
  ];

  let quickCmdState = {
    observer: null,
    menuOpen: false,
    activeMenuEl: null,
    activeTriggerEl: null,
    outsideHandler: null,
    keydownHandler: null,
    syncTimer: null
  };

  function ensureQuickCommandStyles() {
    try {
      if (typeof document === 'undefined' || !document.head) return;
      if (document.getElementById(QUICK_CMD_STYLE_ID)) return;
      const st = document.createElement('style');
      st.id = QUICK_CMD_STYLE_ID;
      st.textContent = `
        .ag-quick-cmd-bar {
          display: flex;
          align-items: center;
          gap: 6px;
          padding: 4px 10px 2px;
          position: relative;
          flex-wrap: wrap;
          user-select: none;
          font-family: inherit;
        }
        .ag-qcmd-btn {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          height: 24px;
          padding: 0 9px;
          border-radius: 999px;
          border: 1px solid rgba(128, 128, 128, 0.28);
          background: rgba(128, 128, 128, 0.08);
          color: inherit;
          font-size: 11.5px;
          line-height: 1;
          cursor: pointer;
          transition: background 0.14s ease, border-color 0.14s ease, transform 0.1s ease;
          opacity: 0.88;
        }
        .ag-qcmd-btn:hover {
          background: rgba(128, 128, 128, 0.18);
          border-color: rgba(128, 128, 128, 0.45);
          opacity: 1;
        }
        .ag-qcmd-btn:active {
          transform: scale(0.97);
        }
        .ag-qcmd-btn-primary {
          border-color: rgba(99, 102, 241, 0.38);
          background: rgba(99, 102, 241, 0.10);
        }
        .ag-qcmd-btn-primary:hover {
          border-color: rgba(99, 102, 241, 0.65);
          background: rgba(99, 102, 241, 0.20);
        }
        .ag-qcmd-icon {
          width: 13px;
          height: 13px;
          flex-shrink: 0;
          display: inline-block;
        }
        .ag-qcmd-menu-wrap {
          position: relative;
          display: inline-flex;
          align-items: center;
        }
        .ag-qcmd-popover {
          position: absolute;
          bottom: calc(100% + 6px);
          left: 0;
          z-index: 99999;
          width: 268px;
          max-height: 320px;
          overflow-y: auto;
          padding: 5px;
          border-radius: 10px;
          border: 1px solid rgba(128, 128, 128, 0.30);
          background: var(--vscode-editorWidget-background, #1e1f24);
          color: var(--vscode-editorWidget-foreground, #e5e7eb);
          box-shadow: 0 8px 24px rgba(0, 0, 0, 0.28);
          display: none;
          flex-direction: column;
          gap: 2px;
        }
        @media (prefers-color-scheme: light) {
          .ag-qcmd-popover {
            background: var(--vscode-editorWidget-background, #ffffff);
            color: var(--vscode-editorWidget-foreground, #1f2937);
            box-shadow: 0 8px 24px rgba(0, 0, 0, 0.14);
          }
        }
        .ag-qcmd-popover[data-open="true"] {
          display: flex;
        }
        .ag-qcmd-item {
          display: flex;
          flex-direction: column;
          align-items: flex-start;
          gap: 2px;
          width: 100%;
          padding: 6px 8px;
          border: none;
          border-radius: 7px;
          background: transparent;
          color: inherit;
          text-align: left;
          cursor: pointer;
          font-family: inherit;
        }
        .ag-qcmd-item:hover {
          background: rgba(128, 128, 128, 0.16);
        }
        .ag-qcmd-item-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          width: 100%;
          gap: 8px;
          font-size: 12px;
          font-weight: 500;
        }
        .ag-qcmd-item-code {
          font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
          font-size: 10.5px;
          padding: 1px 5px;
          border-radius: 4px;
          background: rgba(128, 128, 128, 0.16);
          opacity: 0.9;
        }
        .ag-qcmd-item-desc {
          font-size: 10.5px;
          opacity: 0.72;
          line-height: 1.3;
        }
      `;
      document.head.appendChild(st);
    } catch { }
  }

  function closeQuickCommandMenu() {
    quickCmdState.menuOpen = false;
    if (quickCmdState.activeMenuEl) {
      quickCmdState.activeMenuEl.setAttribute('data-open', 'false');
    }
    if (quickCmdState.activeTriggerEl) {
      quickCmdState.activeTriggerEl.setAttribute('aria-expanded', 'false');
    }
  }

  function insertSlashCommandIntoComposer(composer, slashCmd) {
    const cmd = String(slashCmd || '').trim();
    if (!cmd) return false;
    const targetComp = composer || (typeof findActiveVisibleComposer === 'function' ? findActiveVisibleComposer(state?.route) : null);
    if (!targetComp) return false;
    const editor = typeof resolveComposerEditorEl === 'function'
      ? resolveComposerEditorEl(targetComp)
      : targetComp.querySelector?.('[data-lexical-editor="true"][contenteditable="true"], textarea, [contenteditable="true"]');
    if (!editor) return false;

    const currentDraft = typeof readEditorDraftText === 'function'
      ? readEditorDraftText(editor)
      : (typeof editor.value === 'string' ? editor.value : String(editor.textContent || ''));
    const trimmedDraft = currentDraft.trim();

    // 若草稿已以该指令开头，仅聚焦到末尾，避免重复插入
    const cmdPrefixRe = new RegExp('^' + cmd.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?:\\s|$)', 'i');
    if (cmdPrefixRe.test(trimmedDraft)) {
      try { editor.focus?.(); } catch { }
      return true;
    }

    const prefix = `${cmd} `;
    const nextText = trimmedDraft ? `${prefix}${currentDraft.replace(/^\s+/, '')}` : prefix;

    try {
      editor.focus?.();
      if (typeof editor.value === 'string') {
        const nativeSetter = Object.getOwnPropertyDescriptor(window?.HTMLTextAreaElement?.prototype || {}, 'value')?.set;
        if (nativeSetter) nativeSetter.call(editor, nextText);
        else editor.value = nextText;
        try { editor.setSelectionRange?.(nextText.length, nextText.length); } catch { }
        try {
          if (typeof editor.dispatchEvent === 'function') {
            editor.dispatchEvent(typeof InputEvent === 'function'
              ? new InputEvent('input', { bubbles: true, data: nextText, inputType: 'insertText' })
              : { type: 'input', target: editor });
          }
        } catch { }
      } else {
        // Lexical / contenteditable 编辑器：
        // 若已有草稿先全选再替换；execCommand('insertText') 本身会触发原生 beforeinput/input，
        // 成功后切勿再手动派发 InputEvent，否则 Lexical 会重复写入一次。
        let inserted = false;
        if (typeof document?.execCommand === 'function') {
          if (trimmedDraft) {
            try { document.execCommand('selectAll', false, null); } catch { }
          }
          try { inserted = document.execCommand('insertText', false, nextText); } catch { }
        }
        if (!inserted) {
          editor.textContent = nextText;
          try {
            if (typeof editor.dispatchEvent === 'function') {
              editor.dispatchEvent(typeof InputEvent === 'function'
                ? new InputEvent('input', { bubbles: true, data: nextText, inputType: 'insertText' })
                : { type: 'input', target: editor });
            }
          } catch { }
        }
      }
      return true;
    } catch {
      return false;
    }
  }

  function createBranchSvgIcon() {
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.5');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('class', 'ag-qcmd-icon');
    const path1 = document.createElementNS(svgNS, 'path');
    path1.setAttribute('d', 'M3 8h3.2c1.2 0 2-.6 2.6-1.6L10.5 4H13');
    const path2 = document.createElementNS(svgNS, 'path');
    path2.setAttribute('d', 'M6.2 8c1.2 0 2 .6 2.6 1.6L10.5 12H13');
    const arrow1 = document.createElementNS(svgNS, 'path');
    arrow1.setAttribute('d', 'M11.2 2.4L13 4l-1.8 1.6');
    const arrow2 = document.createElementNS(svgNS, 'path');
    arrow2.setAttribute('d', 'M11.2 10.4L13 12l-1.8 1.6');
    svg.appendChild(path1);
    svg.appendChild(path2);
    svg.appendChild(arrow1);
    svg.appendChild(arrow2);
    return svg;
  }

  function buildQuickCommandBar(composer) {
    const bar = document.createElement('div');
    bar.className = 'ag-quick-cmd-bar';
    bar.setAttribute(QUICK_CMD_BAR_ATTR, 'true');

    // 1. 主按钮：分支对话 (/btw)
    const branchBtn = document.createElement('button');
    branchBtn.type = 'button';
    branchBtn.className = 'ag-qcmd-btn ag-qcmd-btn-primary';
    branchBtn.setAttribute('data-ag-qcmd', '/btw');
    branchBtn.title = '一键填入 /btw 开启原生旁路分支对话（发完后可点 Promote 转为独立新聊天）';
    try { branchBtn.appendChild(createBranchSvgIcon()); } catch { }
    const branchLabel = document.createElement('span');
    branchLabel.textContent = '分支对话';
    branchBtn.appendChild(branchLabel);
    branchBtn.addEventListener('click', (e) => {
      e.preventDefault?.();
      e.stopPropagation?.();
      closeQuickCommandMenu();
      insertSlashCommandIntoComposer(composer, '/btw');
    });
    bar.appendChild(branchBtn);

    // 2. 额外按钮：常用指令下拉菜单
    const menuWrap = document.createElement('div');
    menuWrap.className = 'ag-qcmd-menu-wrap';

    const moreBtn = document.createElement('button');
    moreBtn.type = 'button';
    moreBtn.className = 'ag-qcmd-btn';
    moreBtn.setAttribute('data-ag-qcmd-menu-trigger', 'true');
    moreBtn.setAttribute('aria-expanded', 'false');
    moreBtn.title = '常用斜杠指令快捷菜单';
    moreBtn.textContent = '/ 常用指令 ▾';

    const popover = document.createElement('div');
    popover.className = 'ag-qcmd-popover';
    popover.setAttribute('role', 'menu');
    popover.setAttribute('data-open', 'false');

    for (const item of QUICK_COMMANDS_LIST) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ag-qcmd-item';
      btn.setAttribute('role', 'menuitem');
      btn.setAttribute('data-ag-qcmd-item', item.cmd);

      const head = document.createElement('div');
      head.className = 'ag-qcmd-item-head';
      const titleSpan = document.createElement('span');
      titleSpan.textContent = item.label;
      const codeSpan = document.createElement('span');
      codeSpan.className = 'ag-qcmd-item-code';
      codeSpan.textContent = item.cmd;
      head.appendChild(titleSpan);
      head.appendChild(codeSpan);

      const desc = document.createElement('div');
      desc.className = 'ag-qcmd-item-desc';
      desc.textContent = item.desc;

      btn.appendChild(head);
      btn.appendChild(desc);
      btn.addEventListener('click', (e) => {
        e.preventDefault?.();
        e.stopPropagation?.();
        closeQuickCommandMenu();
        insertSlashCommandIntoComposer(composer, item.cmd);
      });
      popover.appendChild(btn);
    }

    moreBtn.addEventListener('click', (e) => {
      e.preventDefault?.();
      e.stopPropagation?.();
      const willOpen = !(quickCmdState.menuOpen && quickCmdState.activeMenuEl === popover);
      closeQuickCommandMenu();
      if (willOpen) {
        quickCmdState.menuOpen = true;
        quickCmdState.activeMenuEl = popover;
        quickCmdState.activeTriggerEl = moreBtn;
        popover.setAttribute('data-open', 'true');
        moreBtn.setAttribute('aria-expanded', 'true');
      }
    });

    menuWrap.appendChild(moreBtn);
    menuWrap.appendChild(popover);
    bar.appendChild(menuWrap);

    return bar;
  }

  function syncQuickCommandBars() {
    try {
      if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return;
      ensureQuickCommandStyles();
      const composers = Array.from(document.querySelectorAll('.surface-composer') || [])
        .filter(c => c && !c.closest?.('#ag-context-meter, [role="dialog"], .settings-modal-container'));
      for (const comp of composers) {
        if (comp.querySelector?.(`[${QUICK_CMD_BAR_ATTR}="true"]`)) continue;
        const bar = buildQuickCommandBar(comp);
        if (comp.firstChild) {
          comp.insertBefore(bar, comp.firstChild);
        } else {
          comp.appendChild(bar);
        }
      }
    } catch { }
  }

  function initQuickCommandBar() {
    try {
      if (typeof document === 'undefined') return;
      syncQuickCommandBars();

      if (!quickCmdState.outsideHandler) {
        quickCmdState.outsideHandler = (e) => {
          if (!quickCmdState.menuOpen) return;
          if (e?.target?.closest?.('.ag-qcmd-menu-wrap')) return;
          closeQuickCommandMenu();
        };
        document.addEventListener('click', quickCmdState.outsideHandler);
      }

      if (!quickCmdState.keydownHandler) {
        quickCmdState.keydownHandler = (e) => {
          if (quickCmdState.menuOpen && e?.key === 'Escape') {
            closeQuickCommandMenu();
          }
        };
        document.addEventListener('keydown', quickCmdState.keydownHandler, true);
      }
    } catch { }
  }

  function disposeQuickCommandBar() {
    try {
      closeQuickCommandMenu();
      if (quickCmdState.syncTimer) {
        clearTimeout(quickCmdState.syncTimer);
        quickCmdState.syncTimer = null;
      }
      if (quickCmdState.observer) {
        quickCmdState.observer.disconnect();
        quickCmdState.observer = null;
      }
      if (quickCmdState.outsideHandler && typeof document !== 'undefined') {
        document.removeEventListener('click', quickCmdState.outsideHandler);
        quickCmdState.outsideHandler = null;
      }
      if (quickCmdState.keydownHandler && typeof document !== 'undefined') {
        document.removeEventListener('keydown', quickCmdState.keydownHandler, true);
        quickCmdState.keydownHandler = null;
      }
      if (typeof document !== 'undefined' && typeof document.querySelectorAll === 'function') {
        document.querySelectorAll(`[${QUICK_CMD_BAR_ATTR}="true"]`).forEach(el => {
          try { el.remove(); } catch { }
        });
      }
      if (typeof document !== 'undefined') {
        document.getElementById(QUICK_CMD_STYLE_ID)?.remove?.();
      }
    } catch { }
  }
