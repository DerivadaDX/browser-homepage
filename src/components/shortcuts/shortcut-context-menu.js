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
    };
    return contextMenuState;
  }

  function registerContextMenuInteractions(options, contextMenuState) {
    const openShortcutContextMenu = event => {
      handleShortcutContextMenuOpening(event, options, contextMenuState);
    };
    const editActiveShortcut = () => {
      handleShortcutContextMenuAction(options.onEdit, options.contextMenu, contextMenuState);
    };
    const addShortcut = () => {
      handleAddShortcutContextMenuAction(options.onAdd, options.contextMenu);
    };
    const removeActiveShortcut = () => {
      handleShortcutContextMenuAction(options.onRemove, options.contextMenu, contextMenuState);
    };
    const closeShortcutContextMenuOutside = event => {
      handleShortcutContextMenuOutsidePointer(event, options.contextMenu);
    };
    const closeShortcutContextMenuWithKeyboard = event => {
      handleShortcutContextMenuKeydown(event, options.contextMenu);
    };

    options.grid.addEventListener('contextmenu', openShortcutContextMenu);
    options.addButton.addEventListener('click', addShortcut);
    options.editButton.addEventListener('click', editActiveShortcut);
    options.removeButton.addEventListener('click', removeActiveShortcut);
    document.addEventListener('pointerdown', closeShortcutContextMenuOutside);
    document.addEventListener('keydown', closeShortcutContextMenuWithKeyboard);
  }

  function handleShortcutContextMenuOpening(event, options, contextMenuState) {
    const eventTarget = event.target;
    const hasElementTarget = eventTarget instanceof Element;
    const shortcut = hasElementTarget ? eventTarget.closest('.shortcut') : null;
    const isRenderedShortcut = shortcut && options.grid.contains(shortcut);

    event.preventDefault();

    const shortcutIndexText = isRenderedShortcut ? shortcut.dataset.shortcutIndex : null;
    const shortcutIndex = isRenderedShortcut ? Number.parseInt(shortcutIndexText, 10) : null;
    contextMenuState.activeShortcutIndex = shortcutIndex;

    synchronizeContextMenuActions(options, isRenderedShortcut);
    showShortcutContextMenu(options.contextMenu, event.clientX, event.clientY);
  }

  function synchronizeContextMenuActions(options, isRenderedShortcut) {
    options.addButton.hidden = isRenderedShortcut;
    options.editButton.hidden = !isRenderedShortcut;
    options.removeButton.hidden = !isRenderedShortcut;
  }

  function handleAddShortcutContextMenuAction(action, contextMenu) {
    action();
    hideShortcutContextMenu(contextMenu);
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

  function handleShortcutContextMenuKeydown(event, contextMenu) {
    const pressedEscape = event.key === 'Escape';

    if (pressedEscape) {
      hideShortcutContextMenu(contextMenu);
    }
  }

  function hideShortcutContextMenu(contextMenu) {
    contextMenu.hidden = true;
  }
})();
