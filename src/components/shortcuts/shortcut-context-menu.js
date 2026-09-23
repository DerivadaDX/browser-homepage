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

    registerContextMenuInteractions(options, contextMenuState);

    const hideContextMenu = () => {
      hideShortcutContextMenu(options.contextMenu);
    };
    const contextMenuController = {
      hide: hideContextMenu,
    };
    return contextMenuController;
  }

  function createContextMenuState() {
    const contextMenuState = {
      activeShortcutIndex: null,
      focusReturnTarget: null,
    };
    return contextMenuState;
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
    options.grid.addEventListener('keydown', openShortcutContextMenuWithKeyboard);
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

    event.preventDefault();

    const eventTarget = event.target;
    const hasElementTarget = eventTarget instanceof Element;
    const focusTarget = hasElementTarget ? eventTarget : options.grid;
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

    const maximumLeft = Math.max(0, window.innerWidth - contextMenu.offsetWidth);
    const maximumTop = Math.max(0, window.innerHeight - contextMenu.offsetHeight);
    const menuLeft = Math.min(Math.max(0, pointerX), maximumLeft);
    const menuTop = Math.min(Math.max(0, pointerY), maximumTop);

    contextMenu.style.left = `${menuLeft}px`;
    contextMenu.style.top = `${menuTop}px`;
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

    const visibleMenuActions = Array.from(contextMenu.querySelectorAll('[role="menuitem"]:not([hidden])'));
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
