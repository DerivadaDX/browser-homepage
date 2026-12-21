(() => {
  'use strict';

  main();

  function main() {
    const applicationNamespace = resolveApplicationNamespace();
    const shortcutContextMenuApi = createShortcutContextMenuApi();

    applicationNamespace.shortcutContextMenu = shortcutContextMenuApi;
    window.browserHomepage = applicationNamespace;
  }

  function resolveApplicationNamespace() {
    const existingApplicationNamespace = window.browserHomepage;
    const hasApplicationNamespace =
      typeof existingApplicationNamespace === 'object' && existingApplicationNamespace !== null;
    const applicationNamespace = hasApplicationNamespace ? existingApplicationNamespace : {};
    return applicationNamespace;
  }

  function createShortcutContextMenuApi() {
    const shortcutContextMenuApi = {
      setupShortcutContextMenu,
    };
    return shortcutContextMenuApi;
  }

  function setupShortcutContextMenu(options) {
    const contextMenuState = createContextMenuState();

    synchronizeThemeSelection(contextMenuState);
    registerThemeInteractions(options, contextMenuState);
    registerContextMenuInteractions(options, contextMenuState);

    const hideContextMenu = () => {
      hideShortcutContextMenu(options.contextMenu);
    };
    const restoreTheme = theme => {
      applyTheme(theme, contextMenuState);
    };
    const contextMenuController = {
      hide: hideContextMenu,
      restoreTheme,
    };
    return contextMenuController;
  }

  function createContextMenuState() {
    const themeTrigger = document.getElementById('theme-trigger');
    const themeMenu = document.getElementById('theme-menu');
    const contextMenuState = {
      activeShortcutIndex: null,
      focusReturnTarget: null,
      themeTrigger,
      themeMenu,
    };
    return contextMenuState;
  }

  function synchronizeThemeSelection(state) {
    const theme = document.documentElement.dataset.theme ?? 'system';
    const triggerIcon = state.themeTrigger.querySelector('img');
    const choices = state.themeMenu.querySelectorAll('button');

    for (const choice of choices) {
      const selected = choice.value === theme;
      const checked = String(selected);
      choice.setAttribute('aria-checked', checked);

      if (selected) {
        const choiceIcon = choice.querySelector('img');
        const iconPath = choiceIcon.getAttribute('src');
        triggerIcon.setAttribute('src', iconPath);
      }
    }
  }

  function registerThemeInteractions(options, state) {
    const contextMenu = options.contextMenu;
    const activateThemeMenu = () => {
      openThemeMenu(contextMenu, state);
    };
    const selectTheme = event => {
      const theme = event.currentTarget.value;
      applyTheme(theme, state);
      options.onThemeChange(theme);
      closeThemeMenu(state);
      hideShortcutContextMenu(contextMenu);
      state.focusReturnTarget?.focus();
    };
    const choices = state.themeMenu.querySelectorAll('button');

    registerThemeHover(contextMenu, state);
    state.themeTrigger.addEventListener('click', activateThemeMenu);
    for (const choice of choices) {
      choice.addEventListener('click', selectTheme);
    }
  }

  function registerThemeHover(contextMenu, state) {
    let closeTimer;
    const cancelClose = () => {
      window.clearTimeout(closeTimer);
    };
    const handleActionEnter = event => {
      if (event.pointerType !== 'mouse') {
        return;
      }

      cancelClose();
      if (event.currentTarget === state.themeTrigger) {
        openThemeMenu(contextMenu, state, false);
      } else if (!state.themeMenu.hidden) {
        // Allow diagonal movement across a neighboring action into the submenu.
        closeTimer = window.setTimeout(() => closeThemeMenu(state), 200);
      }
    };
    const actions = contextMenu.querySelectorAll(':scope > button');
    for (const action of actions) {
      action.addEventListener('pointerenter', handleActionEnter);
    }
    state.themeMenu.addEventListener('pointerenter', cancelClose);
    contextMenu.addEventListener('keydown', cancelClose);
  }

  function applyTheme(theme, state) {
    const root = document.documentElement;
    if (theme === 'system') {
      delete root.dataset.theme;
    } else {
      root.dataset.theme = theme;
    }

    synchronizeThemeSelection(state);
    try {
      localStorage.setItem('browser-homepage.theme', theme);
    } catch {
      // The selection still applies to this page when storage is blocked.
    }
  }

  function openThemeMenu(contextMenu, state, focusSelection = true) {
    const parentBounds = contextMenu.getBoundingClientRect();
    const triggerBounds = state.themeTrigger.getBoundingClientRect();
    const menu = state.themeMenu;
    menu.hidden = false;
    const availableRight = window.innerWidth - parentBounds.right;
    const menuBounds = menu.getBoundingClientRect();
    const menuWidth = menuBounds.width;
    const fitsRight = availableRight >= menuWidth;
    const left = fitsRight ? parentBounds.right : parentBounds.left - menuWidth;
    showShortcutContextMenu(menu, left, triggerBounds.top);
    state.themeTrigger.setAttribute('aria-expanded', 'true');
    if (focusSelection) {
      const selectedChoice = menu.querySelector('[aria-checked="true"]');
      selectedChoice.focus();
    }
  }

  function closeThemeMenu(state) {
    state.themeMenu.hidden = true;
    state.themeTrigger.setAttribute('aria-expanded', 'false');
  }

  function registerContextMenuInteractions(options, contextMenuState) {
    const openShortcutContextMenu = event => {
      handleShortcutContextMenuOpening(event, options, contextMenuState);
    };
    const openShortcutContextMenuWithKeyboard = event => {
      handleShortcutContextMenuKeyboardOpening(event, options, contextMenuState);
    };
    const editActiveShortcut = () => {
      handleShortcutContextMenuAction(options.onEdit, options.contextMenu, contextMenuState);
    };
    const addShortcut = () => {
      handleAddShortcutContextMenuAction(options.onAdd, options.contextMenu, contextMenuState);
    };
    const importShortcuts = () => {
      handleAddShortcutContextMenuAction(options.onImport, options.contextMenu, contextMenuState);
    };
    const exportShortcuts = () => {
      handleAddShortcutContextMenuAction(options.onExport, options.contextMenu, contextMenuState);
    };
    const configureGrid = () => {
      handleAddShortcutContextMenuAction(options.onConfigureGrid, options.contextMenu, contextMenuState);
    };
    const removeActiveShortcut = () => {
      handleShortcutContextMenuAction(options.onRemove, options.contextMenu, contextMenuState);
    };
    const closeShortcutContextMenuOutside = event => {
      handleShortcutContextMenuOutsidePointer(event, options.contextMenu);
    };
    const closeShortcutContextMenuWithKeyboard = event => {
      handleShortcutContextMenuKeydown(event, options.contextMenu, contextMenuState);
    };

    options.grid.addEventListener('contextmenu', openShortcutContextMenu);
    document.addEventListener('keydown', openShortcutContextMenuWithKeyboard);
    options.addButton.addEventListener('click', addShortcut);
    options.importButton.addEventListener('click', importShortcuts);
    options.exportButton.addEventListener('click', exportShortcuts);
    options.configureGridButton.addEventListener('click', configureGrid);
    options.editButton.addEventListener('click', editActiveShortcut);
    options.removeButton.addEventListener('click', removeActiveShortcut);
    document.addEventListener('pointerdown', closeShortcutContextMenuOutside);
    document.addEventListener('keydown', closeShortcutContextMenuWithKeyboard);
  }

  function handleShortcutContextMenuOpening(event, options, contextMenuState) {
    event.preventDefault();

    openShortcutContextMenuForTarget(event.target, event.clientX, event.clientY, false, options, contextMenuState);
  }

  function handleShortcutContextMenuKeyboardOpening(event, options, contextMenuState) {
    const pressedContextMenuKey = event.key === 'ContextMenu';
    const pressedShiftF10 = event.shiftKey && event.key === 'F10';
    const shouldOpenContextMenu = pressedContextMenuKey || pressedShiftF10;

    if (!shouldOpenContextMenu) {
      return;
    }

    const eventTarget = event.target;
    const insideGrid = options.grid.contains(eventTarget);
    const onPage = eventTarget === document.body || eventTarget === options.grid.parentElement;
    if (!insideGrid && !onPage) {
      return;
    }

    event.preventDefault();
    const focusTarget = insideGrid ? eventTarget : options.grid;
    const focusTargetRectangle = focusTarget.getBoundingClientRect();
    const contextMenuLeft = focusTargetRectangle.left;
    const contextMenuTop = focusTargetRectangle.bottom;

    openShortcutContextMenuForTarget(focusTarget, contextMenuLeft, contextMenuTop, true, options, contextMenuState);
  }

  function openShortcutContextMenuForTarget(
    eventTarget,
    contextMenuLeft,
    contextMenuTop,
    shouldFocusMenu,
    options,
    contextMenuState
  ) {
    const hasElementTarget = eventTarget instanceof Element;
    const shortcut = hasElementTarget ? eventTarget.closest('.shortcut') : null;
    const isRenderedShortcut = Boolean(shortcut && options.grid.contains(shortcut));

    const shortcutIndexText = isRenderedShortcut ? shortcut.dataset.shortcutIndex : null;
    const shortcutIndex = isRenderedShortcut ? Number.parseInt(shortcutIndexText, 10) : null;
    const focusReturnTarget = isRenderedShortcut ? shortcut : options.grid;

    contextMenuState.activeShortcutIndex = shortcutIndex;
    contextMenuState.focusReturnTarget = focusReturnTarget;

    closeThemeMenu(contextMenuState);
    synchronizeContextMenuActions(options, isRenderedShortcut);
    showShortcutContextMenu(options.contextMenu, contextMenuLeft, contextMenuTop);

    if (shouldFocusMenu) {
      focusFirstContextMenuAction(options.contextMenu);
    }
  }

  function synchronizeContextMenuActions(options, isRenderedShortcut) {
    options.addButton.hidden = isRenderedShortcut;
    options.importButton.hidden = isRenderedShortcut;
    options.exportButton.hidden = isRenderedShortcut;
    options.editButton.hidden = !isRenderedShortcut;
    options.removeButton.hidden = !isRenderedShortcut;
  }

  function handleAddShortcutContextMenuAction(action, contextMenu, contextMenuState) {
    action();
    hideShortcutContextMenu(contextMenu);

    const activeElement = document.activeElement;
    const focusRemainedInMenu = activeElement instanceof Node && contextMenu.contains(activeElement);

    if (focusRemainedInMenu) {
      contextMenuState.focusReturnTarget?.focus();
    }
  }

  function handleShortcutContextMenuAction(action, contextMenu, contextMenuState) {
    const shortcutIndex = contextMenuState.activeShortcutIndex;
    const shouldHideContextMenu = action(shortcutIndex);

    if (shouldHideContextMenu) {
      hideShortcutContextMenu(contextMenu);
    }
  }

  function showShortcutContextMenu(contextMenu, pointerX, pointerY) {
    contextMenu.hidden = false;

    const bounds = contextMenu.getBoundingClientRect();
    const rightLimit = window.innerWidth - bounds.width;
    const bottomLimit = window.innerHeight - bounds.height;
    const boundedLeft = Math.min(pointerX, rightLimit);
    const boundedTop = Math.min(pointerY, bottomLimit);
    const menuLeft = Math.max(0, boundedLeft);
    const menuTop = Math.max(0, boundedTop);
    const left = `${menuLeft}px`;
    const top = `${menuTop}px`;

    contextMenu.style.left = left;
    contextMenu.style.top = top;
  }

  function handleShortcutContextMenuOutsidePointer(event, contextMenu) {
    const eventTarget = event.target;
    const clickedInsideMenu = eventTarget instanceof Node && contextMenu.contains(eventTarget);

    if (clickedInsideMenu) {
      return;
    }

    hideShortcutContextMenu(contextMenu);
  }

  function handleShortcutContextMenuKeydown(event, contextMenu, contextMenuState) {
    if (contextMenu.hidden) {
      return;
    }

    const pressedEscape = event.key === 'Escape';
    const themeMenuOpen = !contextMenuState.themeMenu.hidden;
    const onThemeTrigger = document.activeElement === contextMenuState.themeTrigger;
    const openSubmenu = onThemeTrigger && event.key === 'ArrowRight';
    const closeSubmenu = themeMenuOpen && (pressedEscape || event.key === 'ArrowLeft');

    if (openSubmenu) {
      event.preventDefault();
      openThemeMenu(contextMenu, contextMenuState);
      return;
    }

    if (closeSubmenu) {
      event.preventDefault();
      closeThemeMenu(contextMenuState);
      contextMenuState.themeTrigger.focus();
      return;
    }

    if (event.key === 'Tab') {
      hideShortcutContextMenu(contextMenu);
      contextMenuState.focusReturnTarget?.focus();
      return;
    }

    if (pressedEscape) {
      event.preventDefault();
      hideShortcutContextMenu(contextMenu);
      contextMenuState.focusReturnTarget?.focus();
      return;
    }

    const pressedArrowDown = event.key === 'ArrowDown';
    const pressedArrowUp = event.key === 'ArrowUp';
    const pressedHome = event.key === 'Home';
    const pressedEnd = event.key === 'End';
    const pressedMenuNavigationKey = pressedArrowDown || pressedArrowUp || pressedHome || pressedEnd;

    if (!pressedMenuNavigationKey) {
      return;
    }

    event.preventDefault();

    const activeMenu = themeMenuOpen ? contextMenuState.themeMenu : contextMenu;
    const menuButtons = activeMenu.querySelectorAll(':scope > button:not([hidden])');
    const visibleMenuActions = Array.from(menuButtons);
    const activeMenuActionIndex = visibleMenuActions.indexOf(document.activeElement);
    let nextMenuActionIndex = 0;

    if (pressedEnd) {
      nextMenuActionIndex = visibleMenuActions.length - 1;
    } else if (pressedArrowDown) {
      nextMenuActionIndex = (activeMenuActionIndex + 1) % visibleMenuActions.length;
    } else if (pressedArrowUp) {
      const previousMenuActionIndex = activeMenuActionIndex - 1;
      nextMenuActionIndex = (previousMenuActionIndex + visibleMenuActions.length) % visibleMenuActions.length;
    }

    const nextMenuAction = visibleMenuActions[nextMenuActionIndex];
    nextMenuAction?.focus();
  }

  function focusFirstContextMenuAction(contextMenu) {
    const firstVisibleMenuAction = contextMenu.querySelector('[role="menuitem"]:not([hidden])');
    firstVisibleMenuAction?.focus();
  }

  function hideShortcutContextMenu(contextMenu) {
    contextMenu.hidden = true;
  }
})();
