(() => {
  'use strict';

  const storageKey = 'browser-homepage.shortcuts';
  const gridColumnsStorageKey = 'browser-homepage.grid-columns';
  const gridSettingsStorageKey = 'browser-homepage.grid-settings';
  const apiIconSource = 'api';
  const uploadedIconSource = 'upload';
  const shortcutWidth = 70;
  const shortcutColumnGap = 5;
  const shortcutHeight = 80;
  const shortcutRowGap = 15;
  const dragMovementThreshold = 6;
  const shortcutExportFormat = 'browser-homepage.shortcuts';
  const shortcutExportVersion = 2;
  const legacyShortcutExportVersion = 1;
  const maximumShortcutImportFileSize = 5 * 1024 * 1024;
  const historyLimit = 50;
  const undoStack = [];
  const redoStack = [];
  let currentSnapshot = null;

  function main() {
    const shortcutElements = resolveShortcutElements();
    const hasRequiredElements = hasRequiredShortcutElements(shortcutElements);

    if (!hasRequiredElements) {
      return;
    }

    const shortcuts = loadShortcuts();
    const shortcutInteractionState = createShortcutInteractionState();

    initializeGridSettings(shortcutElements.grid);
    renderStoredShortcuts(shortcuts, shortcutElements.grid);
    initializeShortcutHistory(shortcutElements, shortcuts, shortcutInteractionState);
    registerGridSettingsInteractions(shortcutElements, shortcuts);
    registerShortcutInteractions(shortcutElements, shortcuts, shortcutInteractionState);
  }

  function initializeShortcutHistory(elements, shortcuts, interactionState) {
    const initialSnapshot = captureSnapshot(elements.grid, shortcuts);
    currentSnapshot = initialSnapshot;

    const handleHistoryKey = event => {
      const hasControlOnly = event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey;
      if (!hasControlOnly || event.defaultPrevented || event.isComposing) {
        return;
      }

      const key = event.key.toLowerCase();
      if (key !== 'z' && key !== 'y') {
        return;
      }

      const formField = event.target.closest('input, textarea, select');
      const editing = formField || event.target.isContentEditable || elements.dialog.open || elements.gridDialog.open;
      const dragPending = interactionState.dragPointerId !== null;
      if (editing || dragPending) {
        return;
      }

      event.preventDefault();
      const isUndo = key === 'z';
      const source = isUndo ? undoStack : redoStack;
      const destination = isUndo ? redoStack : undoStack;
      restoreSnapshot(source, destination, elements.grid, shortcuts, interactionState);
    };

    document.addEventListener('keydown', handleHistoryKey);
  }

  function captureSnapshot(grid, shortcuts) {
    const columns = resolveGridColumnCount(grid);
    const rows = Number(grid.dataset.rowCount);
    const settings = { columns, rows };
    const records = shortcuts.slice();
    const theme = document.documentElement.dataset.theme ?? 'system';
    const snapshot = { settings, records, theme };
    return snapshot;
  }

  function matchesSnapshotRecord(shortcut, index) {
    const previous = currentSnapshot.records[index];
    const matches =
      shortcut.name === previous.name &&
      shortcut.url === previous.url &&
      shortcut.position === previous.position &&
      shortcut.iconDataUrl === previous.iconDataUrl &&
      shortcut.iconSource === previous.iconSource;
    return matches;
  }

  function recordShortcutChange(grid, shortcuts) {
    const nextSnapshot = captureSnapshot(grid, shortcuts);
    const previousSettings = currentSnapshot.settings;
    const sameColumns = previousSettings.columns === nextSnapshot.settings.columns;
    const sameRows = previousSettings.rows === nextSnapshot.settings.rows;
    const sameCount = currentSnapshot.records.length === shortcuts.length;
    const sameRecords = sameCount && shortcuts.every(matchesSnapshotRecord);
    const unchanged = sameColumns && sameRows && sameRecords;
    if (unchanged) {
      return;
    }

    recordSnapshot(nextSnapshot);
  }

  function recordThemeChange(theme) {
    if (currentSnapshot.theme === theme) {
      return;
    }

    const nextSnapshot = { ...currentSnapshot, theme };
    recordSnapshot(nextSnapshot);
  }

  function recordSnapshot(nextSnapshot) {
    undoStack.push(currentSnapshot);
    if (undoStack.length > historyLimit) {
      undoStack.shift();
    }
    redoStack.length = 0;
    currentSnapshot = nextSnapshot;
  }

  function restoreSnapshot(source, destination, grid, shortcuts, interactionState) {
    const snapshot = source.at(-1);
    if (!snapshot) {
      return;
    }

    const themeChanged = snapshot.theme !== currentSnapshot.theme;
    if (themeChanged) {
      interactionState.contextMenuController.restoreTheme(snapshot.theme);
    } else {
      const saveError = saveShortcutCollection(snapshot.records, snapshot.settings);
      if (saveError) {
        window.alert(saveError);
        return;
      }
    }

    source.pop();
    destination.push(currentSnapshot);
    currentSnapshot = snapshot;
    interactionState.contextMenuController?.hide();
    if (themeChanged) {
      return;
    }

    applyGridSettings(grid, snapshot.settings);
    replaceShortcutCollection(shortcuts, snapshot.records);
    replaceRenderedShortcutCollection(grid, shortcuts);
    grid.focus({ preventScroll: true });
  }

  function initializeGridSettings(grid) {
    const initialGridSettings = resolveInitialGridSettings(grid);
    const gridSettings = loadGridSettings(initialGridSettings);

    try {
      persistGridSettings(gridSettings);
    } catch {
      // Keep a stable layout for this page even when browser storage is unavailable.
    }

    applyGridSettings(grid, gridSettings);
  }

  function resolveInitialGridSettings(grid) {
    const availableWidth = grid.clientWidth;
    const widthIncludingTrailingGap = availableWidth + shortcutColumnGap;
    const columnWidthWithGap = shortcutWidth + shortcutColumnGap;
    const availableColumnCapacity = widthIncludingTrailingGap / columnWidthWithGap;
    const fittingColumnCount = Math.floor(availableColumnCapacity);
    const positiveColumnCount = Math.max(1, fittingColumnCount);
    const initialColumnCount = Math.min(100, positiveColumnCount);
    const availableHeight = grid.clientHeight;
    const heightIncludingTrailingGap = availableHeight + shortcutRowGap;
    const rowHeightWithGap = shortcutHeight + shortcutRowGap;
    const availableRowCapacity = heightIncludingTrailingGap / rowHeightWithGap;
    const fittingRowCount = Math.floor(availableRowCapacity);
    const positiveRowCount = Math.max(1, fittingRowCount);
    const initialRowCount = Math.min(100, positiveRowCount);
    const initialGridSettings = { columns: initialColumnCount, rows: initialRowCount };
    return initialGridSettings;
  }

  function loadGridSettings(initialGridSettings) {
    let columnCount = initialGridSettings.columns;
    let rowCount = initialGridSettings.rows;

    // Preserve the column preference saved before minimum rows were introduced.
    try {
      const savedColumnText = localStorage.getItem(gridColumnsStorageKey);
      const savedColumnCount = Number(savedColumnText);
      const hasValidSavedColumns = isValidGridDimension(savedColumnCount);

      if (hasValidSavedColumns) {
        columnCount = savedColumnCount;
      }
    } catch {
      // Use the initial column count when browser storage is unavailable.
    }

    try {
      const savedSettingsText = localStorage.getItem(gridSettingsStorageKey);
      const savedSettings = JSON.parse(savedSettingsText);
      const savedColumnCount = savedSettings?.columns;
      const savedRowCount = savedSettings?.rows;
      const hasValidSavedColumns = isValidGridDimension(savedColumnCount);
      const hasValidSavedRows = isValidGridDimension(savedRowCount);

      if (hasValidSavedColumns) {
        columnCount = savedColumnCount;
      }

      if (hasValidSavedRows) {
        rowCount = savedRowCount;
      }
    } catch {
      // Recover invalid settings without discarding a valid legacy column preference.
    }

    const gridSettings = { columns: columnCount, rows: rowCount };
    return gridSettings;
  }

  function persistGridSettings(gridSettings) {
    const serializedGridSettings = JSON.stringify(gridSettings);
    localStorage.setItem(gridSettingsStorageKey, serializedGridSettings);
  }

  function isValidGridDimension(dimensionCount) {
    const isInteger = Number.isInteger(dimensionCount);
    const isValidDimension = isInteger && dimensionCount >= 1 && dimensionCount <= 100;
    return isValidDimension;
  }

  function applyGridSettings(grid, gridSettings) {
    applyGridColumnCount(grid, gridSettings.columns);
    applyGridRowCount(grid, gridSettings.rows);
  }

  function applyGridColumnCount(grid, columnCount) {
    const columnWidthWithGap = shortcutWidth + shortcutColumnGap;
    const gridWidthIncludingTrailingGap = columnCount * columnWidthWithGap;
    const gridWidth = gridWidthIncludingTrailingGap - shortcutColumnGap;
    const gridWidthText = `${gridWidth}px`;
    const columnCountText = String(columnCount);

    grid.dataset.columnCount = columnCountText;
    grid.style.setProperty('--shortcut-grid-columns', columnCountText);
    grid.style.setProperty('--shortcut-grid-width', gridWidthText);
  }

  function applyGridRowCount(grid, rowCount) {
    const rowHeightWithGap = shortcutHeight + shortcutRowGap;
    const gridHeightIncludingTrailingGap = rowCount * rowHeightWithGap;
    const gridHeight = gridHeightIncludingTrailingGap - shortcutRowGap;
    const gridHeightText = `${gridHeight}px`;
    const rowCountText = String(rowCount);

    grid.dataset.rowCount = rowCountText;
    grid.style.setProperty('--shortcut-grid-height', gridHeightText);
  }

  function registerGridSettingsInteractions(shortcutElements, shortcuts) {
    const closeDialog = () => {
      shortcutElements.gridDialog.close();
    };
    const restoreGridFocus = () => {
      shortcutElements.grid.focus({ preventScroll: true });
    };
    const saveGridSettings = event => {
      handleGridSettingsSubmission(event, shortcutElements, shortcuts);
    };

    shortcutElements.closeGridDialogButton.addEventListener('click', closeDialog);
    shortcutElements.cancelGridDialogButton.addEventListener('click', closeDialog);
    shortcutElements.gridDialog.addEventListener('close', restoreGridFocus);
    shortcutElements.gridForm.addEventListener('submit', saveGridSettings);
  }

  function openGridSettingsDialog(shortcutElements) {
    const columnCount = resolveGridColumnCount(shortcutElements.grid);
    const columnCountText = String(columnCount);
    const rowCountText = shortcutElements.grid.dataset.rowCount;

    shortcutElements.gridColumnsInput.value = columnCountText;
    shortcutElements.gridRowsInput.value = rowCountText;
    shortcutElements.gridColumnsInput.removeAttribute('aria-invalid');
    shortcutElements.gridRowsInput.removeAttribute('aria-invalid');
    shortcutElements.gridError.textContent = '';
    shortcutElements.gridDialog.showModal();
    shortcutElements.gridColumnsInput.focus();
  }

  function handleGridSettingsSubmission(event, shortcutElements, shortcuts) {
    event.preventDefault();

    const columnCount = shortcutElements.gridColumnsInput.valueAsNumber;
    const rowCount = shortcutElements.gridRowsInput.valueAsNumber;
    const hasValidColumnCount = isValidGridDimension(columnCount);
    const hasValidRowCount = isValidGridDimension(rowCount);

    shortcutElements.gridColumnsInput.removeAttribute('aria-invalid');
    shortcutElements.gridRowsInput.removeAttribute('aria-invalid');

    if (!hasValidColumnCount) {
      shortcutElements.gridColumnsInput.setAttribute('aria-invalid', 'true');
      shortcutElements.gridError.textContent = 'Enter a whole number from 1 to 100 for columns.';
      shortcutElements.gridColumnsInput.focus();
      return;
    }

    if (!hasValidRowCount) {
      shortcutElements.gridRowsInput.setAttribute('aria-invalid', 'true');
      shortcutElements.gridError.textContent = 'Enter a whole number from 1 to 100 for minimum rows.';
      shortcutElements.gridRowsInput.focus();
      return;
    }

    const gridSettings = { columns: columnCount, rows: rowCount };

    try {
      persistGridSettings(gridSettings);
    } catch {
      shortcutElements.gridError.textContent = 'Could not save grid settings. Check browser storage and try again.';
      return;
    }

    applyGridSettings(shortcutElements.grid, gridSettings);
    recordShortcutChange(shortcutElements.grid, shortcuts);
    renderShortcutPositions(shortcutElements.grid, shortcuts);
    shortcutElements.gridDialog.close();
  }

  function createShortcutInteractionState() {
    const shortcutInteractionState = {
      activeShortcutIndex: null,
      contextMenuController: null,
      dialogMode: 'add',
      iconPreviewObjectUrl: null,
      iconPreviewSource: 'initial',
      shouldUseAutomaticIcon: false,
      dragPointerId: null,
      dragOriginX: null,
      dragOriginY: null,
      draggedShortcutIndex: null,
      draggedShortcutElement: null,
      dragPreviewElement: null,
      dropPosition: null,
      dropTargetElement: null,
      isDraggingShortcut: false,
      suppressNextShortcutClick: false,
    };
    return shortcutInteractionState;
  }

  function setupShortcutContextMenuApi(shortcutElements, shortcuts, shortcutInteractionState) {
    const applicationNamespace = window.browserHomepage;
    const shortcutContextMenuApi = applicationNamespace?.shortcutContextMenu;
    const setupShortcutContextMenu = shortcutContextMenuApi?.setupShortcutContextMenu;

    if (!setupShortcutContextMenu) {
      return null;
    }

    const editShortcut = shortcutIndex => {
      const shouldHideContextMenu = openShortcutEditDialog(
        shortcutElements,
        shortcuts,
        shortcutInteractionState,
        shortcutIndex
      );
      return shouldHideContextMenu;
    };
    const removeActiveShortcut = shortcutIndex => {
      const shouldHideContextMenu = removeShortcut(
        shortcutElements,
        shortcuts,
        shortcutInteractionState,
        shortcutIndex
      );
      return shouldHideContextMenu;
    };
    const addShortcut = () => {
      openShortcutAddDialog(shortcutElements, shortcutInteractionState);
    };
    const importShortcuts = () => {
      shortcutElements.importShortcutsInput.click();
    };
    const exportShortcuts = () => {
      exportShortcutCollection(shortcuts, shortcutElements.grid);
    };
    const configureGrid = () => {
      openGridSettingsDialog(shortcutElements);
    };
    const contextMenuOptions = {
      grid: shortcutElements.grid,
      contextMenu: shortcutElements.contextMenu,
      addButton: shortcutElements.addShortcutButton,
      importButton: shortcutElements.importShortcutsButton,
      exportButton: shortcutElements.exportShortcutsButton,
      configureGridButton: shortcutElements.configureGridButton,
      editButton: shortcutElements.editShortcutButton,
      removeButton: shortcutElements.removeShortcutButton,
      onAdd: addShortcut,
      onImport: importShortcuts,
      onExport: exportShortcuts,
      onConfigureGrid: configureGrid,
      onThemeChange: recordThemeChange,
      onEdit: editShortcut,
      onRemove: removeActiveShortcut,
    };
    const contextMenuController = setupShortcutContextMenu(contextMenuOptions);
    return contextMenuController;
  }

  function resolveShortcutElements() {
    const grid = document.getElementById('shortcut-grid');
    const configureGridButton = document.getElementById('configure-shortcut-grid');
    const gridDialog = document.getElementById('shortcut-grid-dialog');
    const gridForm = document.getElementById('shortcut-grid-form');
    const gridColumnsInput = document.getElementById('shortcut-grid-columns');
    const gridRowsInput = document.getElementById('shortcut-grid-rows');
    const gridError = document.getElementById('shortcut-grid-error');
    const closeGridDialogButton = document.getElementById('close-shortcut-grid-dialog');
    const cancelGridDialogButton = document.getElementById('cancel-shortcut-grid-dialog');
    const contextMenu = document.getElementById('shortcut-context-menu');
    const addShortcutButton = document.getElementById('add-shortcut');
    const importShortcutsButton = document.getElementById('import-shortcuts');
    const exportShortcutsButton = document.getElementById('export-shortcuts');
    const importShortcutsInput = document.getElementById('import-shortcuts-file');
    const editShortcutButton = document.getElementById('edit-shortcut');
    const removeShortcutButton = document.getElementById('remove-shortcut');
    const dialog = document.getElementById('shortcut-dialog');
    const dialogTitle = document.getElementById('shortcut-dialog-title');
    const closeButton = document.getElementById('close-shortcut-dialog');
    const cancelButton = document.getElementById('cancel-shortcut-dialog');
    const form = document.getElementById('shortcut-form');
    const nameInput = document.getElementById('shortcut-name');
    const urlInput = document.getElementById('shortcut-url');
    const iconButton = document.getElementById('shortcut-icon-button');
    const iconRemoveButton = document.getElementById('remove-shortcut-icon');
    const iconInput = document.getElementById('shortcut-icon');
    const iconPreview = document.getElementById('shortcut-icon-preview');
    const nameError = document.getElementById('shortcut-name-error');
    const urlError = document.getElementById('shortcut-url-error');
    const iconError = document.getElementById('shortcut-icon-error');
    const formError = document.getElementById('shortcut-form-error');
    const shortcutElements = {
      grid,
      configureGridButton,
      gridDialog,
      gridForm,
      gridColumnsInput,
      gridRowsInput,
      gridError,
      closeGridDialogButton,
      cancelGridDialogButton,
      contextMenu,
      addShortcutButton,
      importShortcutsButton,
      exportShortcutsButton,
      importShortcutsInput,
      editShortcutButton,
      removeShortcutButton,
      dialog,
      dialogTitle,
      closeButton,
      cancelButton,
      form,
      nameInput,
      urlInput,
      iconButton,
      iconRemoveButton,
      iconInput,
      iconPreview,
      nameError,
      urlError,
      iconError,
      formError,
    };

    return shortcutElements;
  }

  function hasRequiredShortcutElements(shortcutElements) {
    const hasRequiredElements =
      shortcutElements.grid &&
      shortcutElements.configureGridButton &&
      shortcutElements.gridDialog &&
      shortcutElements.gridForm &&
      shortcutElements.gridColumnsInput &&
      shortcutElements.gridRowsInput &&
      shortcutElements.gridError &&
      shortcutElements.closeGridDialogButton &&
      shortcutElements.cancelGridDialogButton &&
      shortcutElements.contextMenu &&
      shortcutElements.addShortcutButton &&
      shortcutElements.importShortcutsButton &&
      shortcutElements.exportShortcutsButton &&
      shortcutElements.importShortcutsInput &&
      shortcutElements.editShortcutButton &&
      shortcutElements.removeShortcutButton &&
      shortcutElements.dialog &&
      shortcutElements.dialogTitle &&
      shortcutElements.closeButton &&
      shortcutElements.cancelButton &&
      shortcutElements.form &&
      shortcutElements.nameInput &&
      shortcutElements.urlInput &&
      shortcutElements.iconButton &&
      shortcutElements.iconRemoveButton &&
      shortcutElements.iconInput &&
      shortcutElements.iconPreview &&
      shortcutElements.iconError &&
      shortcutElements.formError;

    return hasRequiredElements;
  }

  function renderStoredShortcuts(shortcuts, grid) {
    for (let shortcutIndex = 0; shortcutIndex < shortcuts.length; shortcutIndex += 1) {
      const shortcut = shortcuts[shortcutIndex];
      renderShortcut(shortcut, shortcutIndex, grid);
    }

    renderShortcutPositions(grid, shortcuts);
  }

  function registerShortcutInteractions(shortcutElements, shortcuts, shortcutInteractionState) {
    registerDialogCloseInteractions(shortcutElements);
    registerShortcutDragInteractions(shortcutElements, shortcuts, shortcutInteractionState);
    registerContextMenuApiInteraction(shortcutElements, shortcuts, shortcutInteractionState);
    registerShortcutImportInteraction(shortcutElements, shortcuts);
    registerFieldErrorClearingInteractions(shortcutElements, shortcutInteractionState);
    registerIconPreviewInteractions(shortcutElements, shortcutInteractionState);
    registerFormSubmissionInteraction(shortcutElements, shortcuts, shortcutInteractionState);
    registerDialogResetInteraction(shortcutElements, shortcutInteractionState);
  }

  function registerShortcutDragInteractions(shortcutElements, shortcuts, shortcutInteractionState) {
    const beginShortcutDrag = event => {
      handleShortcutDragPointerDown(event, shortcutElements.grid, shortcutInteractionState);
    };
    const updateShortcutDrag = event => {
      handleShortcutDragPointerMove(event, shortcutElements.grid, shortcutInteractionState);
    };
    const finishShortcutDrag = event => {
      handleShortcutDragPointerUp(event, shortcutElements.grid, shortcuts, shortcutInteractionState);
    };
    const cancelShortcutDrag = event => {
      handleShortcutDragPointerCancel(event, shortcutInteractionState);
    };
    const suppressDraggedShortcutClick = event => {
      handleShortcutClickAfterDrag(event, shortcutElements.grid, shortcutInteractionState);
    };
    const suppressContextMenuWhileDragging = event => {
      if (shortcutInteractionState.isDraggingShortcut) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    };
    const repositionShortcuts = () => {
      renderShortcutPositions(shortcutElements.grid, shortcuts);
    };

    shortcutElements.grid.addEventListener('pointerdown', beginShortcutDrag);
    shortcutElements.grid.addEventListener('pointermove', updateShortcutDrag);
    shortcutElements.grid.addEventListener('pointerup', finishShortcutDrag);
    shortcutElements.grid.addEventListener('pointercancel', cancelShortcutDrag);
    shortcutElements.grid.addEventListener('click', suppressDraggedShortcutClick, true);
    shortcutElements.grid.addEventListener('contextmenu', suppressContextMenuWhileDragging, true);
    window.addEventListener('resize', repositionShortcuts);
  }

  function handleShortcutDragPointerDown(event, grid, shortcutInteractionState) {
    const usesPrimaryPointerButton = event.button === 0;
    const hasActiveDragPointer = shortcutInteractionState.dragPointerId !== null;
    const eventTarget = event.target;
    const hasElementTarget = eventTarget instanceof Element;
    const shortcutElement = hasElementTarget ? eventTarget.closest('.shortcut') : null;
    const isRenderedShortcut = shortcutElement && grid.contains(shortcutElement);

    if (!usesPrimaryPointerButton || hasActiveDragPointer || !isRenderedShortcut) {
      return;
    }

    const shortcutIndexText = shortcutElement.dataset.shortcutIndex;
    const shortcutIndex = Number.parseInt(shortcutIndexText, 10);

    shortcutInteractionState.dragPointerId = event.pointerId;
    shortcutInteractionState.dragOriginX = event.clientX;
    shortcutInteractionState.dragOriginY = event.clientY;
    shortcutInteractionState.draggedShortcutIndex = shortcutIndex;
    shortcutInteractionState.draggedShortcutElement = shortcutElement;
    shortcutInteractionState.dropPosition = null;
  }

  function handleShortcutDragPointerMove(event, grid, shortcutInteractionState) {
    const hasActivePointer = event.pointerId === shortcutInteractionState.dragPointerId;

    if (!hasActivePointer) {
      return;
    }

    if (!shortcutInteractionState.isDraggingShortcut) {
      const horizontalMovement = event.clientX - shortcutInteractionState.dragOriginX;
      const verticalMovement = event.clientY - shortcutInteractionState.dragOriginY;
      const movementDistance = Math.hypot(horizontalMovement, verticalMovement);
      const crossedDragThreshold = movementDistance >= dragMovementThreshold;

      if (!crossedDragThreshold) {
        return;
      }

      startShortcutDrag(grid, shortcutInteractionState);
    }

    event.preventDefault();

    updateShortcutDragPreview(shortcutInteractionState, event.clientX, event.clientY);

    const dropPosition = resolveDropPosition(grid, event.clientX, event.clientY);
    shortcutInteractionState.dropPosition = dropPosition;
    renderDropTarget(grid, shortcutInteractionState, dropPosition);
  }

  function startShortcutDrag(grid, shortcutInteractionState) {
    const draggedShortcutElement = shortcutInteractionState.draggedShortcutElement;
    const dragPreviewElement = createShortcutDragPreview(draggedShortcutElement);
    const dropTargetElement = document.createElement('span');

    dropTargetElement.className = 'shortcut-drop-target';
    dropTargetElement.setAttribute('aria-hidden', 'true');
    grid.append(dropTargetElement);
    document.body.append(dragPreviewElement);

    shortcutInteractionState.dragPreviewElement = dragPreviewElement;
    shortcutInteractionState.dropTargetElement = dropTargetElement;
    shortcutInteractionState.isDraggingShortcut = true;
    draggedShortcutElement.classList.add('shortcut-dragging');
    draggedShortcutElement.setPointerCapture(shortcutInteractionState.dragPointerId);
  }

  function createShortcutDragPreview(draggedShortcutElement) {
    const dragPreviewElement = draggedShortcutElement.cloneNode(true);

    dragPreviewElement.classList.add('shortcut-drag-preview');
    dragPreviewElement.removeAttribute('href');
    dragPreviewElement.setAttribute('aria-hidden', 'true');

    return dragPreviewElement;
  }

  function updateShortcutDragPreview(shortcutInteractionState, pointerX, pointerY) {
    const dragPreviewElement = shortcutInteractionState.dragPreviewElement;
    const pointerLeft = `${pointerX}px`;
    const pointerTop = `${pointerY}px`;

    dragPreviewElement.style.left = pointerLeft;
    dragPreviewElement.style.top = pointerTop;
  }

  function resolveDropPosition(grid, pointerX, pointerY) {
    const gridRectangle = grid.getBoundingClientRect();
    const relativePointerX = pointerX - gridRectangle.left;
    const relativePointerY = pointerY - gridRectangle.top;
    const columnCount = resolveGridColumnCount(grid);
    const occupiedColumnWidth = columnCount * shortcutWidth;
    const interColumnGapCount = Math.max(0, columnCount - 1);
    const occupiedColumnGapWidth = interColumnGapCount * shortcutColumnGap;
    const occupiedGridWidth = occupiedColumnWidth + occupiedColumnGapWidth;
    const isInsideHorizontalBounds = relativePointerX >= 0 && relativePointerX < occupiedGridWidth;
    const isInsideVerticalBounds = relativePointerY >= 0 && relativePointerY < gridRectangle.height;

    if (!isInsideHorizontalBounds || !isInsideVerticalBounds) {
      return null;
    }

    const columnWidthWithGap = shortcutWidth + shortcutColumnGap;
    const columnIndex = Math.floor(relativePointerX / columnWidthWithGap);
    const rowHeightWithGap = shortcutHeight + shortcutRowGap;
    const rowIndex = Math.floor(relativePointerY / rowHeightWithGap);
    const dropPosition = rowIndex * columnCount + columnIndex;
    return dropPosition;
  }

  function renderDropTarget(grid, shortcutInteractionState, dropPosition) {
    const dropTargetElement = shortcutInteractionState.dropTargetElement;

    if (dropPosition === null) {
      dropTargetElement.hidden = true;
      return;
    }

    dropTargetElement.hidden = false;
    applyGridPosition(dropTargetElement, dropPosition, resolveGridColumnCount(grid));
  }

  function handleShortcutDragPointerUp(event, grid, shortcuts, shortcutInteractionState) {
    const hasActivePointer = event.pointerId === shortcutInteractionState.dragPointerId;

    if (!hasActivePointer) {
      return;
    }

    const completedDrag = shortcutInteractionState.isDraggingShortcut;
    const draggedShortcutIndex = shortcutInteractionState.draggedShortcutIndex;
    const dropPosition = shortcutInteractionState.dropPosition;

    if (completedDrag && dropPosition !== null) {
      moveShortcutToPosition(grid, shortcuts, draggedShortcutIndex, dropPosition);
    }

    if (completedDrag) {
      shortcutInteractionState.suppressNextShortcutClick = true;
      window.setTimeout(() => {
        shortcutInteractionState.suppressNextShortcutClick = false;
      }, 0);
    }

    resetShortcutDragState(shortcutInteractionState);
  }

  function handleShortcutDragPointerCancel(event, shortcutInteractionState) {
    const hasActivePointer = event.pointerId === shortcutInteractionState.dragPointerId;

    if (hasActivePointer) {
      resetShortcutDragState(shortcutInteractionState);
    }
  }

  function resetShortcutDragState(shortcutInteractionState) {
    const draggedShortcutElement = shortcutInteractionState.draggedShortcutElement;
    const dragPreviewElement = shortcutInteractionState.dragPreviewElement;
    const dropTargetElement = shortcutInteractionState.dropTargetElement;

    draggedShortcutElement?.classList.remove('shortcut-dragging');
    dragPreviewElement?.remove();
    dropTargetElement?.remove();

    shortcutInteractionState.dragPointerId = null;
    shortcutInteractionState.dragOriginX = null;
    shortcutInteractionState.dragOriginY = null;
    shortcutInteractionState.draggedShortcutIndex = null;
    shortcutInteractionState.draggedShortcutElement = null;
    shortcutInteractionState.dragPreviewElement = null;
    shortcutInteractionState.dropPosition = null;
    shortcutInteractionState.dropTargetElement = null;
    shortcutInteractionState.isDraggingShortcut = false;
  }

  function handleShortcutClickAfterDrag(event, grid, shortcutInteractionState) {
    if (!shortcutInteractionState.suppressNextShortcutClick) {
      return;
    }

    const eventTarget = event.target;
    const hasElementTarget = eventTarget instanceof Element;
    const shortcutElement = hasElementTarget ? eventTarget.closest('.shortcut') : null;
    const isRenderedShortcut = shortcutElement && grid.contains(shortcutElement);

    if (isRenderedShortcut) {
      event.preventDefault();
      event.stopImmediatePropagation();
      shortcutInteractionState.suppressNextShortcutClick = false;
    }
  }

  function moveShortcutToPosition(grid, shortcuts, shortcutIndex, dropPosition) {
    const movedShortcut = shortcuts[shortcutIndex];

    if (!movedShortcut || movedShortcut.position === dropPosition) {
      return;
    }

    const occupiedShortcutIndex = shortcuts.findIndex(shortcut => shortcut.position === dropPosition);
    const updatedShortcuts = shortcuts.map(shortcut => ({ ...shortcut }));
    const updatedMovedShortcut = updatedShortcuts[shortcutIndex];
    const originalPosition = updatedMovedShortcut.position;

    updatedMovedShortcut.position = dropPosition;

    if (occupiedShortcutIndex >= 0) {
      const updatedOccupiedShortcut = updatedShortcuts[occupiedShortcutIndex];
      updatedOccupiedShortcut.position = originalPosition;
    }

    const shortcutsSaved = saveShortcuts(updatedShortcuts);

    if (!shortcutsSaved) {
      return;
    }

    synchronizeShortcuts(shortcuts, updatedShortcuts);
    recordShortcutChange(grid, shortcuts);
    renderShortcutPositions(grid, shortcuts);
  }

  function synchronizeShortcuts(shortcuts, updatedShortcuts) {
    for (let shortcutIndex = 0; shortcutIndex < shortcuts.length; shortcutIndex += 1) {
      shortcuts[shortcutIndex] = updatedShortcuts[shortcutIndex];
    }
  }

  function renderShortcutPositions(grid, shortcuts) {
    const columnCount = resolveGridColumnCount(grid);
    const renderedShortcuts = grid.querySelectorAll('.shortcut');
    const positionedElements = [];

    for (const element of renderedShortcuts) {
      const shortcutIndex = Number(element.dataset.shortcutIndex);
      const position = shortcuts[shortcutIndex].position;
      const positionedElement = { element, position };
      positionedElements.push(positionedElement);
      applyGridPosition(element, position, columnCount);
    }

    synchronizeShortcutTabOrder(grid, positionedElements);
  }

  function synchronizeShortcutTabOrder(grid, positionedElements) {
    positionedElements.sort((first, second) => {
      const positionDifference = first.position - second.position;
      return positionDifference;
    });

    let nextElement = grid.firstElementChild;
    for (const { element } of positionedElements) {
      if (element !== nextElement) {
        grid.insertBefore(element, nextElement);
      } else {
        nextElement = element.nextElementSibling;
      }
    }
  }

  function resolveGridColumnCount(grid) {
    const columnCountText = grid.dataset.columnCount;
    const columnCount = Number(columnCountText);
    return columnCount;
  }

  function applyGridPosition(element, position, columnCount) {
    const columnIndex = position % columnCount;
    const rowIndex = Math.floor(position / columnCount);
    const gridColumn = columnIndex + 1;
    const gridRow = rowIndex + 1;

    element.style.gridColumn = String(gridColumn);
    element.style.gridRow = String(gridRow);
  }

  function registerContextMenuApiInteraction(shortcutElements, shortcuts, shortcutInteractionState) {
    const contextMenuController = setupShortcutContextMenuApi(shortcutElements, shortcuts, shortcutInteractionState);
    shortcutInteractionState.contextMenuController = contextMenuController;
  }

  function openShortcutEditDialog(shortcutElements, shortcuts, shortcutInteractionState, shortcutIndex) {
    const shortcut = shortcuts[shortcutIndex];

    if (!shortcut) {
      return true;
    }

    shortcutInteractionState.activeShortcutIndex = shortcutIndex;
    shortcutInteractionState.dialogMode = 'edit';
    shortcutElements.dialogTitle.textContent = 'Edit shortcut';
    shortcutElements.nameInput.value = shortcut.name;
    shortcutElements.urlInput.value = shortcut.url;

    renderShortcutIconContent(shortcutElements.iconPreview, shortcut);
    const iconPreviewSource = resolveStoredIconPreviewSource(shortcut);
    shortcutInteractionState.iconPreviewSource = iconPreviewSource;
    shortcutInteractionState.shouldUseAutomaticIcon = false;

    synchronizeIconRemoveButton(shortcutElements, shortcutInteractionState);

    clearShortcutFormErrors(shortcutElements);
    shortcutElements.dialog.showModal();
    shortcutElements.nameInput.focus();

    return true;
  }

  function resolveStoredIconPreviewSource(shortcut) {
    const hasUploadedIcon = shortcut.iconSource === uploadedIconSource && Boolean(shortcut.iconDataUrl);

    if (hasUploadedIcon) {
      return 'upload';
    }

    if (shortcut.iconDataUrl) {
      return 'stored';
    }

    return 'initial';
  }

  function removeShortcut(shortcutElements, shortcuts, shortcutInteractionState, shortcutIndex) {
    const shortcut = shortcuts[shortcutIndex];

    if (!shortcut) {
      return true;
    }

    const updatedShortcuts = [...shortcuts];
    updatedShortcuts.splice(shortcutIndex, 1);

    const shortcutsSaved = saveShortcuts(updatedShortcuts);

    if (!shortcutsSaved) {
      return false;
    }

    shortcuts.splice(shortcutIndex, 1);
    recordShortcutChange(shortcutElements.grid, shortcuts);

    const grid = shortcutElements.grid;
    const shortcutSelector = `[data-shortcut-index="${shortcutIndex}"]`;
    const removedElement = grid.querySelector(shortcutSelector);
    const focusTarget = removedElement.nextElementSibling || removedElement.previousElementSibling || grid;

    removedElement.remove();
    synchronizeRenderedShortcutIndexes(grid, shortcutIndex);

    shortcutInteractionState.activeShortcutIndex = null;

    focusTarget.focus();
    return true;
  }

  function synchronizeRenderedShortcutIndexes(grid, removedShortcutIndex) {
    const renderedShortcuts = grid.querySelectorAll('.shortcut');

    for (const renderedShortcut of renderedShortcuts) {
      const shortcutIndex = Number(renderedShortcut.dataset.shortcutIndex);
      if (shortcutIndex > removedShortcutIndex) {
        const updatedIndex = shortcutIndex - 1;
        const updatedIndexText = String(updatedIndex);
        renderedShortcut.dataset.shortcutIndex = updatedIndexText;
      }
    }
  }

  function openShortcutAddDialog(shortcutElements, shortcutInteractionState) {
    shortcutInteractionState.activeShortcutIndex = null;
    shortcutInteractionState.dialogMode = 'add';
    shortcutElements.dialogTitle.textContent = 'New shortcut';

    renderShortcutInitial(shortcutElements.iconPreview, shortcutElements.nameInput.value);
    shortcutInteractionState.iconPreviewSource = 'initial';
    shortcutInteractionState.shouldUseAutomaticIcon = false;

    synchronizeIconRemoveButton(shortcutElements, shortcutInteractionState);

    clearFormError(shortcutElements.formError);
    shortcutElements.dialog.showModal();
    shortcutElements.nameInput.focus();
  }

  function registerDialogCloseInteractions(shortcutElements) {
    const closeDialog = () => {
      shortcutElements.dialog.close();
    };

    shortcutElements.closeButton.addEventListener('click', closeDialog);
    shortcutElements.cancelButton.addEventListener('click', closeDialog);
  }

  function registerFieldErrorClearingInteractions(shortcutElements, shortcutInteractionState) {
    const clearNameError = () => {
      clearFieldError(shortcutElements.nameInput, shortcutElements.nameError);
      updateInitialIconPreview(shortcutElements, shortcutInteractionState);
    };
    const clearUrlError = () => {
      clearFieldError(shortcutElements.urlInput, shortcutElements.urlError);
    };

    shortcutElements.nameInput.addEventListener('input', clearNameError);
    shortcutElements.urlInput.addEventListener('input', clearUrlError);
  }

  function registerIconPreviewInteractions(shortcutElements, shortcutInteractionState) {
    const openIconFilePicker = () => {
      shortcutElements.iconInput.click();
    };
    const previewSelectedIcon = () => {
      clearIconError(shortcutElements.iconButton, shortcutElements.iconError);

      const selectedFiles = shortcutElements.iconInput.files;
      const selectedIconFile = selectedFiles?.[0];

      if (!selectedIconFile) {
        return;
      }

      releaseIconPreviewObjectUrl(shortcutInteractionState);

      const iconPreviewObjectUrl = URL.createObjectURL(selectedIconFile);
      shortcutInteractionState.iconPreviewObjectUrl = iconPreviewObjectUrl;
      shortcutInteractionState.iconPreviewSource = 'upload';
      shortcutInteractionState.shouldUseAutomaticIcon = false;

      renderShortcutIconImage(shortcutElements.iconPreview, iconPreviewObjectUrl, shortcutElements.nameInput.value);
      synchronizeIconRemoveButton(shortcutElements, shortcutInteractionState);
    };
    const removeCustomIcon = () => {
      shortcutElements.iconInput.value = '';
      releaseIconPreviewObjectUrl(shortcutInteractionState);

      shortcutInteractionState.iconPreviewSource = 'initial';
      shortcutInteractionState.shouldUseAutomaticIcon = true;

      renderShortcutInitial(shortcutElements.iconPreview, shortcutElements.nameInput.value);
      synchronizeIconRemoveButton(shortcutElements, shortcutInteractionState);
      shortcutElements.iconButton.focus();
    };

    shortcutElements.iconButton.addEventListener('click', openIconFilePicker);
    shortcutElements.iconRemoveButton.addEventListener('click', removeCustomIcon);
    shortcutElements.iconInput.addEventListener('change', previewSelectedIcon);
  }

  function synchronizeIconRemoveButton(shortcutElements, shortcutInteractionState) {
    const hasManualIconPreview = shortcutInteractionState.iconPreviewSource === 'upload';
    shortcutElements.iconRemoveButton.hidden = !hasManualIconPreview;
  }

  function updateInitialIconPreview(shortcutElements, shortcutInteractionState) {
    const hasInitialPreview = shortcutInteractionState.iconPreviewSource === 'initial';

    if (!hasInitialPreview) {
      return;
    }

    renderShortcutInitial(shortcutElements.iconPreview, shortcutElements.nameInput.value);
  }

  function registerFormSubmissionInteraction(shortcutElements, shortcuts, shortcutInteractionState) {
    const submitShortcut = async event => {
      await handleShortcutSubmission(event, shortcutElements, shortcuts, shortcutInteractionState);
    };

    shortcutElements.form.addEventListener('submit', submitShortcut);
  }

  async function handleShortcutSubmission(event, shortcutElements, shortcuts, shortcutInteractionState) {
    event.preventDefault();

    const shortcutFormValues = readShortcutFormValues(shortcutElements);

    clearShortcutFormErrors(shortcutElements);
    validateShortcutFormValues(shortcutElements, shortcutFormValues);

    const hasValidShortcut = shortcutFormValues.name && shortcutFormValues.normalizedUrl;
    if (!hasValidShortcut) {
      focusFirstInvalidField(shortcutElements.form);
      return;
    }

    const isEditingShortcut = shortcutInteractionState.dialogMode === 'edit';
    const activeShortcutIndex = shortcutInteractionState.activeShortcutIndex;
    const existingShortcut = isEditingShortcut ? shortcuts[activeShortcutIndex] : null;
    const submissionSnapshot = currentSnapshot;
    const selectedIconFile = readSelectedIconFile(shortcutElements.iconInput);

    setShortcutSubmissionPending(shortcutElements.form, true);

    try {
      const shortcutIconResult = await resolveShortcutIcon(
        shortcutFormValues.normalizedUrl,
        selectedIconFile,
        existingShortcut,
        shortcutInteractionState.shouldUseAutomaticIcon
      );

      if (!shortcutElements.dialog.open || submissionSnapshot !== currentSnapshot) {
        return;
      }

      if (shortcutIconResult.errorMessage) {
        setIconError(shortcutElements.iconButton, shortcutElements.iconError, shortcutIconResult.errorMessage);
        shortcutElements.iconButton.focus();
        return;
      }

      const shortcut = createShortcut(
        shortcutFormValues,
        shortcutIconResult.iconDataUrl,
        shortcutIconResult.iconSource
      );

      if (isEditingShortcut) {
        updateShortcut(shortcutElements, shortcuts, activeShortcutIndex, shortcut);
        return;
      }

      addShortcut(shortcutElements, shortcuts, shortcut);
    } finally {
      setShortcutSubmissionPending(shortcutElements.form, false);
    }
  }

  function createShortcut(shortcutFormValues, iconDataUrl, iconSource) {
    const shortcut = {
      name: shortcutFormValues.name,
      url: shortcutFormValues.normalizedUrl,
    };

    if (iconDataUrl) {
      shortcut.iconDataUrl = iconDataUrl;
      shortcut.iconSource = iconSource;
    }

    return shortcut;
  }

  function readSelectedIconFile(iconInput) {
    const selectedFiles = iconInput.files;
    const selectedIconFile = selectedFiles?.[0] || null;
    return selectedIconFile;
  }

  async function resolveShortcutIcon(shortcutUrl, selectedIconFile, existingShortcut, shouldUseAutomaticIcon) {
    if (selectedIconFile) {
      const uploadedIconResult = await createUploadedShortcutIconDataUrl(selectedIconFile);
      const shortcutIconResult = createShortcutIconResult(
        uploadedIconResult.iconDataUrl,
        uploadedIconResult.iconDataUrl ? uploadedIconSource : null,
        uploadedIconResult.errorMessage
      );
      return shortcutIconResult;
    }

    if (shouldUseAutomaticIcon) {
      const automaticIconResult = await fetchAutomaticShortcutIcon(shortcutUrl);
      return automaticIconResult;
    }

    const hasUploadedIcon =
      existingShortcut?.iconSource === uploadedIconSource && Boolean(existingShortcut.iconDataUrl);

    if (hasUploadedIcon) {
      const uploadedIconResult = createShortcutIconResult(existingShortcut.iconDataUrl, uploadedIconSource, null);
      return uploadedIconResult;
    }

    const hasChangedShortcutUrl = existingShortcut?.url !== shortcutUrl;
    const shouldFetchIcon = !existingShortcut || hasChangedShortcutUrl;

    if (!shouldFetchIcon) {
      const existingIconDataUrl = existingShortcut.iconDataUrl || null;
      const existingIconSource = existingIconDataUrl ? existingShortcut.iconSource : null;
      const existingIconResult = createShortcutIconResult(existingIconDataUrl, existingIconSource, null);
      return existingIconResult;
    }

    const automaticIconResult = await fetchAutomaticShortcutIcon(shortcutUrl);
    return automaticIconResult;
  }

  async function fetchAutomaticShortcutIcon(shortcutUrl) {
    const fetchedIconDataUrl = await fetchShortcutIconDataUrl(shortcutUrl);
    const fetchedIconSource = fetchedIconDataUrl ? apiIconSource : null;
    const automaticIconResult = createShortcutIconResult(fetchedIconDataUrl, fetchedIconSource, null);
    return automaticIconResult;
  }

  async function createUploadedShortcutIconDataUrl(selectedIconFile) {
    const applicationNamespace = window.browserHomepage;
    const shortcutIconCacheApi = applicationNamespace?.shortcutIconCache;
    const createUploadedIconDataUrl = shortcutIconCacheApi?.createUploadedIconDataUrl;

    if (!createUploadedIconDataUrl) {
      const unavailableUploadResult = {
        iconDataUrl: null,
        errorMessage: 'The custom icon could not be processed. Try again.',
      };
      return unavailableUploadResult;
    }

    const uploadedIconResult = await createUploadedIconDataUrl(selectedIconFile);
    return uploadedIconResult;
  }

  function createShortcutIconResult(iconDataUrl, iconSource, errorMessage) {
    const shortcutIconResult = { iconDataUrl, iconSource, errorMessage };
    return shortcutIconResult;
  }

  async function fetchShortcutIconDataUrl(shortcutUrl) {
    const applicationNamespace = window.browserHomepage;
    const shortcutIconCacheApi = applicationNamespace?.shortcutIconCache;
    const fetchCachedIconDataUrl = shortcutIconCacheApi?.fetchCachedIconDataUrl;

    if (!fetchCachedIconDataUrl) {
      return null;
    }

    const iconDataUrl = await fetchCachedIconDataUrl(shortcutUrl);
    return iconDataUrl;
  }

  function setShortcutSubmissionPending(form, isPending) {
    const submitButton = form.querySelector('[type="submit"]');

    if (submitButton) {
      submitButton.disabled = isPending;
    }
  }

  function addShortcut(shortcutElements, shortcuts, shortcut) {
    const availablePosition = findFirstAvailableShortcutPosition(shortcuts);
    const positionedShortcut = { ...shortcut, position: availablePosition };
    const updatedShortcuts = [...shortcuts, positionedShortcut];
    const savedShortcut = saveShortcutsWithIconFallback(updatedShortcuts, shortcuts.length);

    if (!savedShortcut) {
      shortcutElements.formError.textContent = 'The shortcut could not be saved. Try again.';
      return;
    }

    const shortcutIndex = shortcuts.length;
    shortcuts.push(savedShortcut);
    recordShortcutChange(shortcutElements.grid, shortcuts);
    renderShortcut(savedShortcut, shortcutIndex, shortcutElements.grid);
    renderShortcutPositions(shortcutElements.grid, shortcuts);
    shortcutElements.dialog.close();
  }

  function updateShortcut(shortcutElements, shortcuts, shortcutIndex, shortcut) {
    const existingShortcut = shortcuts[shortcutIndex];
    const positionedShortcut = { ...shortcut, position: existingShortcut.position };
    const updatedShortcuts = [...shortcuts];
    updatedShortcuts[shortcutIndex] = positionedShortcut;

    const savedShortcut = saveShortcutsWithIconFallback(updatedShortcuts, shortcutIndex);

    if (!savedShortcut) {
      shortcutElements.formError.textContent = 'The shortcut could not be saved. Try again.';
      return;
    }

    shortcuts[shortcutIndex] = savedShortcut;
    recordShortcutChange(shortcutElements.grid, shortcuts);
    updateRenderedShortcut(shortcutElements.grid, shortcutIndex, savedShortcut);
    shortcutElements.dialog.close();
  }

  function updateRenderedShortcut(grid, shortcutIndex, shortcut) {
    const shortcutSelector = `[data-shortcut-index="${shortcutIndex}"]`;
    const shortcutElement = grid.querySelector(shortcutSelector);

    if (!shortcutElement) {
      return;
    }

    const icon = shortcutElement.querySelector('.shortcut-icon');
    const label = shortcutElement.querySelector('.shortcut-label');

    shortcutElement.href = shortcut.url;

    if (icon) {
      renderShortcutIconContent(icon, shortcut);
    }

    if (label) {
      label.textContent = shortcut.name;
    }
  }

  function readShortcutFormValues(shortcutElements) {
    const rawName = shortcutElements.nameInput.value;
    const name = rawName.trim();
    const rawUrl = shortcutElements.urlInput.value;
    const trimmedUrl = rawUrl.trim();
    const normalizedUrl = normalizeShortcutUrl(trimmedUrl);
    const shortcutFormValues = { name, normalizedUrl };
    return shortcutFormValues;
  }

  function clearShortcutFormErrors(shortcutElements) {
    clearFieldError(shortcutElements.nameInput, shortcutElements.nameError);
    clearFieldError(shortcutElements.urlInput, shortcutElements.urlError);
    clearIconError(shortcutElements.iconButton, shortcutElements.iconError);
    clearFormError(shortcutElements.formError);
  }

  function validateShortcutFormValues(shortcutElements, shortcutFormValues) {
    if (!shortcutFormValues.name) {
      setFieldError(shortcutElements.nameInput, shortcutElements.nameError, 'Enter a name.');
    }

    if (!shortcutFormValues.normalizedUrl) {
      setFieldError(shortcutElements.urlInput, shortcutElements.urlError, 'Enter a complete HTTP, HTTPS, or file URL.');
    }
  }

  function focusFirstInvalidField(form) {
    const invalidField = form.querySelector(':invalid');
    invalidField?.focus();
  }

  function registerDialogResetInteraction(shortcutElements, shortcutInteractionState) {
    const resetDialog = () => {
      const closedDialogMode = shortcutInteractionState.dialogMode;
      const closedShortcutIndex = shortcutInteractionState.activeShortcutIndex;

      shortcutElements.form.reset();
      releaseIconPreviewObjectUrl(shortcutInteractionState);
      clearShortcutFormErrors(shortcutElements);
      shortcutElements.dialogTitle.textContent = 'New shortcut';
      shortcutInteractionState.activeShortcutIndex = null;
      shortcutInteractionState.dialogMode = 'add';
      shortcutInteractionState.iconPreviewSource = 'initial';
      shortcutInteractionState.shouldUseAutomaticIcon = false;

      renderShortcutInitial(shortcutElements.iconPreview, '');
      synchronizeIconRemoveButton(shortcutElements, shortcutInteractionState);

      restoreShortcutDialogFocus(shortcutElements, closedDialogMode, closedShortcutIndex);
    };

    shortcutElements.dialog.addEventListener('close', resetDialog);
  }

  function restoreShortcutDialogFocus(shortcutElements, closedDialogMode, closedShortcutIndex) {
    const closedAfterEditing = closedDialogMode === 'edit';
    const shortcutSelector = `[data-shortcut-index="${closedShortcutIndex}"]`;
    const editedShortcut = closedAfterEditing ? shortcutElements.grid.querySelector(shortcutSelector) : null;

    if (editedShortcut) {
      editedShortcut.focus();
      return;
    }

    shortcutElements.grid.focus();
  }

  function registerShortcutImportInteraction(shortcutElements, shortcuts) {
    const importSelectedShortcutFile = async () => {
      await importShortcutsFromSelectedFile(shortcutElements, shortcuts);
    };

    shortcutElements.importShortcutsInput.addEventListener('change', importSelectedShortcutFile);
  }

  function exportShortcutCollection(shortcuts, grid) {
    try {
      const exportedShortcuts = createExportedShortcutCopies(shortcuts);
      const columnCount = resolveGridColumnCount(grid);
      const rowCountText = grid.dataset.rowCount;
      const rowCount = Number(rowCountText);
      const exportedGridSettings = { columns: columnCount, rows: rowCount };
      const shortcutExportDocument = {
        format: shortcutExportFormat,
        version: shortcutExportVersion,
        shortcuts: exportedShortcuts,
        grid: exportedGridSettings,
      };
      const serializedShortcutExport = JSON.stringify(shortcutExportDocument, null, 2);
      const shortcutExportFileName = createShortcutExportFileName();

      downloadShortcutExport(serializedShortcutExport, shortcutExportFileName);
    } catch {
      window.alert('The shortcuts could not be exported. Try again.');
    }
  }

  function createExportedShortcutCopies(shortcuts) {
    const exportedShortcuts = [];

    for (const shortcut of shortcuts) {
      const exportedShortcut = createStoredShortcut(
        shortcut.name,
        shortcut.url,
        shortcut.iconDataUrl,
        shortcut.iconSource,
        shortcut.position
      );
      exportedShortcuts.push(exportedShortcut);
    }

    return exportedShortcuts;
  }

  function createShortcutExportFileName() {
    const currentDateTime = new Date();
    const currentIsoDateTime = currentDateTime.toISOString();
    const currentIsoDate = currentIsoDateTime.slice(0, 10);
    const shortcutExportFileName = `browser-homepage-shortcuts-${currentIsoDate}.json`;
    return shortcutExportFileName;
  }

  function downloadShortcutExport(serializedShortcutExport, shortcutExportFileName) {
    const shortcutExportBlobParts = [serializedShortcutExport];
    const shortcutExportBlobOptions = { type: 'application/json' };
    const shortcutExportBlob = new Blob(shortcutExportBlobParts, shortcutExportBlobOptions);
    const shortcutExportObjectUrl = window.URL.createObjectURL(shortcutExportBlob);
    const shortcutExportLink = document.createElement('a');
    const revokeShortcutExportObjectUrl = () => {
      window.URL.revokeObjectURL(shortcutExportObjectUrl);
    };

    shortcutExportLink.href = shortcutExportObjectUrl;
    shortcutExportLink.download = shortcutExportFileName;
    shortcutExportLink.hidden = true;
    document.body.append(shortcutExportLink);

    try {
      shortcutExportLink.click();
    } finally {
      shortcutExportLink.remove();
      window.setTimeout(revokeShortcutExportObjectUrl, 0);
    }
  }

  async function importShortcutsFromSelectedFile(shortcutElements, shortcuts) {
    const selectedShortcutImportFiles = shortcutElements.importShortcutsInput.files;
    const selectedShortcutImportFile = selectedShortcutImportFiles?.[0];

    if (!selectedShortcutImportFile) {
      return;
    }

    const shortcutImportFileReadResult = await readShortcutImportFile(selectedShortcutImportFile);
    shortcutElements.importShortcutsInput.value = '';

    if (shortcutImportFileReadResult.errorMessage) {
      window.alert(shortcutImportFileReadResult.errorMessage);
      return;
    }

    const shortcutImportResult = parseShortcutImport(shortcutImportFileReadResult.serializedImport);

    if (shortcutImportResult.errorMessage) {
      window.alert(shortcutImportResult.errorMessage);
      return;
    }

    const importedShortcuts = shortcutImportResult.shortcuts;
    const importedGridSettings = shortcutImportResult.gridSettings;
    const shortcutImportConfirmationMessage = createShortcutImportConfirmationMessage(
      shortcuts,
      importedShortcuts,
      importedGridSettings
    );
    const shortcutImportConfirmed = window.confirm(shortcutImportConfirmationMessage);

    if (!shortcutImportConfirmed) {
      return;
    }

    const importSaveError = saveShortcutCollection(importedShortcuts, importedGridSettings);

    if (importSaveError) {
      window.alert(importSaveError);
      return;
    }

    if (importedGridSettings) {
      applyGridSettings(shortcutElements.grid, importedGridSettings);
    }

    replaceShortcutCollection(shortcuts, importedShortcuts);
    recordShortcutChange(shortcutElements.grid, shortcuts);
    replaceRenderedShortcutCollection(shortcutElements.grid, shortcuts);
    shortcutElements.grid.focus();
  }

  function saveShortcutCollection(shortcuts, gridSettings) {
    let previousShortcutData = null;
    let shortcutsWereSaved = false;

    try {
      previousShortcutData = localStorage.getItem(storageKey);
      const serializedShortcuts = JSON.stringify(shortcuts);

      localStorage.setItem(storageKey, serializedShortcuts);
      shortcutsWereSaved = true;

      if (gridSettings) {
        persistGridSettings(gridSettings);
      }

      return null;
    } catch {
      if (shortcutsWereSaved) {
        try {
          if (previousShortcutData === null) {
            localStorage.removeItem(storageKey);
          } else {
            localStorage.setItem(storageKey, previousShortcutData);
          }
        } catch {
          return 'The change failed and the saved shortcuts could not be restored. Export your current shortcuts before reloading.';
        }
      }

      return 'The change could not be saved. Your current shortcuts and grid settings are unchanged.';
    }
  }

  async function readShortcutImportFile(selectedShortcutImportFile) {
    const importFileIsTooLarge = selectedShortcutImportFile.size > maximumShortcutImportFileSize;

    if (importFileIsTooLarge) {
      const maximumImportFileSizeInMebibytes = maximumShortcutImportFileSize / (1024 * 1024);
      const fileSizeErrorMessage = `Choose a JSON file no larger than ${maximumImportFileSizeInMebibytes} MiB.`;
      const oversizedFileResult = createShortcutImportFileReadResult(null, fileSizeErrorMessage);
      return oversizedFileResult;
    }

    try {
      const serializedImport = await selectedShortcutImportFile.text();
      const successfulFileReadResult = createShortcutImportFileReadResult(serializedImport, null);
      return successfulFileReadResult;
    } catch {
      const fileReadErrorMessage = 'The selected file could not be read. Try again.';
      const failedFileReadResult = createShortcutImportFileReadResult(null, fileReadErrorMessage);
      return failedFileReadResult;
    }
  }

  function createShortcutImportFileReadResult(serializedImport, errorMessage) {
    const shortcutImportFileReadResult = { serializedImport, errorMessage };
    return shortcutImportFileReadResult;
  }

  function parseShortcutImport(serializedImport) {
    let shortcutImportDocument;

    try {
      shortcutImportDocument = JSON.parse(serializedImport);
    } catch {
      const invalidJsonResult = createShortcutImportResult(null, 'The selected file does not contain valid JSON.');
      return invalidJsonResult;
    }

    const shortcutImportResult = validateShortcutImportDocument(shortcutImportDocument);
    return shortcutImportResult;
  }

  function validateShortcutImportDocument(shortcutImportDocument) {
    const importDocumentIsObject =
      typeof shortcutImportDocument === 'object' &&
      shortcutImportDocument !== null &&
      !Array.isArray(shortcutImportDocument);

    if (!importDocumentIsObject) {
      const invalidDocumentResult = createShortcutImportResult(null, 'The selected file is not a shortcut export.');
      return invalidDocumentResult;
    }

    const hasCurrentVersion = shortcutImportDocument.version === shortcutExportVersion;
    const hasLegacyVersion = shortcutImportDocument.version === legacyShortcutExportVersion;
    const supportedDocumentProperties = hasCurrentVersion
      ? ['format', 'version', 'shortcuts', 'grid']
      : ['format', 'version', 'shortcuts'];
    const hasOnlySupportedDocumentProperties = hasOnlySupportedProperties(
      shortcutImportDocument,
      supportedDocumentProperties
    );

    if (!hasOnlySupportedDocumentProperties) {
      const unsupportedPropertiesResult = createShortcutImportResult(
        null,
        'The selected file contains unsupported shortcut export properties.'
      );
      return unsupportedPropertiesResult;
    }

    const hasSupportedFormat = shortcutImportDocument.format === shortcutExportFormat;

    if (!hasSupportedFormat) {
      const unsupportedFormatResult = createShortcutImportResult(
        null,
        'The selected file uses an unsupported shortcut format.'
      );
      return unsupportedFormatResult;
    }

    const hasSupportedVersion = hasCurrentVersion || hasLegacyVersion;

    if (!hasSupportedVersion) {
      const unsupportedVersionResult = createShortcutImportResult(
        null,
        'The selected file uses an unsupported shortcut version.'
      );
      return unsupportedVersionResult;
    }

    let importedGridSettings = null;

    if (hasCurrentVersion) {
      const importedGrid = shortcutImportDocument.grid;
      const hasValidGridSettings = isValidImportedGridSettings(importedGrid);

      if (!hasValidGridSettings) {
        const invalidGridResult = createShortcutImportResult(
          null,
          'The selected file must contain grid settings with whole numbers from 1 to 100 for columns and rows.'
        );
        return invalidGridResult;
      }

      importedGridSettings = { columns: importedGrid.columns, rows: importedGrid.rows };
    }

    const importedShortcutRecords = shortcutImportDocument.shortcuts;
    const hasShortcutArray = Array.isArray(importedShortcutRecords);

    if (!hasShortcutArray) {
      const missingShortcutsResult = createShortcutImportResult(
        null,
        'The selected file does not contain a shortcut list.'
      );
      return missingShortcutsResult;
    }

    const importedShortcuts = [];
    const occupiedPositions = new Set();

    for (let shortcutIndex = 0; shortcutIndex < importedShortcutRecords.length; shortcutIndex += 1) {
      const importedShortcutRecord = importedShortcutRecords[shortcutIndex];
      const importedShortcutResult = validateImportedShortcut(importedShortcutRecord, shortcutIndex, occupiedPositions);

      if (importedShortcutResult.errorMessage) {
        const invalidShortcutResult = createShortcutImportResult(null, importedShortcutResult.errorMessage);
        return invalidShortcutResult;
      }

      const importedShortcut = importedShortcutResult.shortcut;
      occupiedPositions.add(importedShortcut.position);
      importedShortcuts.push(importedShortcut);
    }

    const validImportResult = createShortcutImportResult(importedShortcuts, null, importedGridSettings);
    return validImportResult;
  }

  function isValidImportedGridSettings(importedGrid) {
    const gridIsArray = Array.isArray(importedGrid);
    const gridIsObject = typeof importedGrid === 'object' && importedGrid !== null && !gridIsArray;

    if (!gridIsObject) {
      return false;
    }

    const supportedGridProperties = ['columns', 'rows'];
    const hasOnlySupportedGridProperties = hasOnlySupportedProperties(importedGrid, supportedGridProperties);
    const hasValidColumns = isValidGridDimension(importedGrid.columns);
    const hasValidRows = isValidGridDimension(importedGrid.rows);
    const hasValidGridSettings = hasOnlySupportedGridProperties && hasValidColumns && hasValidRows;
    return hasValidGridSettings;
  }

  function validateImportedShortcut(importedShortcutRecord, shortcutIndex, occupiedPositions) {
    const shortcutNumber = shortcutIndex + 1;
    const recordIsObject =
      typeof importedShortcutRecord === 'object' &&
      importedShortcutRecord !== null &&
      !Array.isArray(importedShortcutRecord);

    if (!recordIsObject) {
      const invalidRecordMessage = `Shortcut ${shortcutNumber} is not a valid record.`;
      const invalidRecordResult = createImportedShortcutResult(null, invalidRecordMessage);
      return invalidRecordResult;
    }

    const supportedShortcutProperties = ['name', 'url', 'position', 'iconDataUrl', 'iconSource'];
    const hasOnlySupportedShortcutProperties = hasOnlySupportedProperties(
      importedShortcutRecord,
      supportedShortcutProperties
    );

    if (!hasOnlySupportedShortcutProperties) {
      const unsupportedShortcutPropertiesMessage = `Shortcut ${shortcutNumber} contains unsupported properties.`;
      const unsupportedShortcutPropertiesResult = createImportedShortcutResult(
        null,
        unsupportedShortcutPropertiesMessage
      );
      return unsupportedShortcutPropertiesResult;
    }

    const storedName = importedShortcutRecord.name;
    const hasStringName = typeof storedName === 'string';
    const importedName = hasStringName ? storedName.trim() : '';

    if (!importedName) {
      const invalidNameMessage = `Shortcut ${shortcutNumber} does not have a valid name.`;
      const invalidNameResult = createImportedShortcutResult(null, invalidNameMessage);
      return invalidNameResult;
    }

    const storedUrl = importedShortcutRecord.url;
    const hasStringUrl = typeof storedUrl === 'string';
    const trimmedUrl = hasStringUrl ? storedUrl.trim() : '';
    const importedUrl = hasStringUrl ? normalizeShortcutUrl(trimmedUrl) : null;

    if (!importedUrl) {
      const invalidUrlMessage = `Shortcut ${shortcutNumber} does not have a valid HTTP, HTTPS, or file URL.`;
      const invalidUrlResult = createImportedShortcutResult(null, invalidUrlMessage);
      return invalidUrlResult;
    }

    const importedPosition = importedShortcutRecord.position;
    const hasValidPosition = Number.isSafeInteger(importedPosition) && importedPosition >= 0;
    const hasDuplicatePosition = hasValidPosition && occupiedPositions.has(importedPosition);

    if (!hasValidPosition || hasDuplicatePosition) {
      const invalidPositionMessage = `Shortcut ${shortcutNumber} does not have a unique non-negative grid position.`;
      const invalidPositionResult = createImportedShortcutResult(null, invalidPositionMessage);
      return invalidPositionResult;
    }

    const importedIconDataUrl = importedShortcutRecord.iconDataUrl;
    const importedIconSource = importedShortcutRecord.iconSource;
    const hasImportedIcon = typeof importedIconDataUrl !== 'undefined';

    if (!hasImportedIcon && typeof importedIconSource !== 'undefined') {
      const orphanedIconSourceMessage = `Shortcut ${shortcutNumber} has an icon source without icon data.`;
      const orphanedIconSourceResult = createImportedShortcutResult(null, orphanedIconSourceMessage);
      return orphanedIconSourceResult;
    }

    if (hasImportedIcon) {
      const validIconDataUrl = readValidCachedIconDataUrl(importedIconDataUrl);
      const hasValidIconDataUrl = validIconDataUrl === importedIconDataUrl;
      const hasValidIconSource = importedIconSource === apiIconSource || importedIconSource === uploadedIconSource;

      if (!hasValidIconDataUrl || !hasValidIconSource) {
        const invalidIconMessage = `Shortcut ${shortcutNumber} does not have valid embedded icon data.`;
        const invalidIconResult = createImportedShortcutResult(null, invalidIconMessage);
        return invalidIconResult;
      }
    }

    const normalizedIconDataUrl = hasImportedIcon ? importedIconDataUrl : null;
    const normalizedIconSource = hasImportedIcon ? importedIconSource : null;
    const importedShortcut = createStoredShortcut(
      importedName,
      importedUrl,
      normalizedIconDataUrl,
      normalizedIconSource,
      importedPosition
    );
    const validShortcutResult = createImportedShortcutResult(importedShortcut, null);
    return validShortcutResult;
  }

  function createImportedShortcutResult(shortcut, errorMessage) {
    const importedShortcutResult = { shortcut, errorMessage };
    return importedShortcutResult;
  }

  function hasOnlySupportedProperties(value, supportedProperties) {
    const supportedPropertySet = new Set(supportedProperties);
    const valueProperties = Object.keys(value);
    const hasOnlySupportedProperties = valueProperties.every(property => supportedPropertySet.has(property));
    return hasOnlySupportedProperties;
  }

  function createShortcutImportResult(shortcuts, errorMessage, gridSettings = null) {
    const shortcutImportResult = { shortcuts, errorMessage, gridSettings };
    return shortcutImportResult;
  }

  function createShortcutImportConfirmationMessage(shortcuts, importedShortcuts, importedGridSettings) {
    const currentShortcutCount = shortcuts.length;
    const importedShortcutCount = importedShortcuts.length;
    const shortcutReplacementMessage = `Replace ${currentShortcutCount} current shortcuts with ${importedShortcutCount} imported shortcuts?`;
    const gridReplacementMessage = importedGridSettings
      ? ` Grid settings will also be replaced: ${importedGridSettings.columns} columns and ${importedGridSettings.rows} minimum rows.`
      : ' Your current grid settings will be kept.';
    const shortcutImportConfirmationMessage = shortcutReplacementMessage + gridReplacementMessage;
    return shortcutImportConfirmationMessage;
  }

  function replaceShortcutCollection(shortcuts, importedShortcuts) {
    shortcuts.length = 0;

    for (const importedShortcut of importedShortcuts) {
      shortcuts.push(importedShortcut);
    }
  }

  function replaceRenderedShortcutCollection(grid, shortcuts) {
    grid.replaceChildren();
    renderStoredShortcuts(shortcuts, grid);
  }

  function loadShortcuts() {
    try {
      const serializedShortcuts = window.localStorage.getItem(storageKey);
      const shortcutsJson = serializedShortcuts || '[]';
      const storedShortcuts = JSON.parse(shortcutsJson);
      const hasStoredShortcutsArray = Array.isArray(storedShortcuts);

      if (!hasStoredShortcutsArray) {
        return [];
      }

      const occupiedPositions = new Set();
      const validShortcuts = storedShortcuts.reduce((shortcuts, storedShortcut) => {
        const hasStringName = typeof storedShortcut?.name === 'string';
        const storedName = hasStringName ? storedShortcut.name : '';
        const name = storedName.trim();
        const hasStringUrl = typeof storedShortcut?.url === 'string';
        const storedUrl = hasStringUrl ? storedShortcut.url : '';
        const trimmedUrl = storedUrl.trim();
        const url = hasStringUrl ? normalizeShortcutUrl(trimmedUrl) : null;
        const hasValidShortcut = name && url;

        if (hasValidShortcut) {
          const storedIconDataUrl = storedShortcut?.iconDataUrl;
          const iconDataUrl = readValidCachedIconDataUrl(storedIconDataUrl);
          const iconSource = readValidIconSource(storedShortcut?.iconSource, iconDataUrl);
          const position = resolveStoredShortcutPosition(storedShortcut?.position, occupiedPositions);
          const shortcut = createStoredShortcut(name, url, iconDataUrl, iconSource, position);

          occupiedPositions.add(position);
          shortcuts.push(shortcut);
        }

        return shortcuts;
      }, []);

      return validShortcuts;
    } catch {
      return [];
    }
  }

  function saveShortcuts(shortcuts) {
    try {
      const serializedShortcuts = JSON.stringify(shortcuts);
      window.localStorage.setItem(storageKey, serializedShortcuts);
      return true;
    } catch {
      return false;
    }
  }

  function saveShortcutsWithIconFallback(shortcuts, changedShortcutIndex) {
    const shortcut = shortcuts[changedShortcutIndex];
    const shortcutsSaved = saveShortcuts(shortcuts);

    if (shortcutsSaved) {
      return shortcut;
    }

    const hasUploadedIcon = shortcut?.iconSource === uploadedIconSource;

    if (!shortcut?.iconDataUrl || hasUploadedIcon) {
      return null;
    }

    const fallbackShortcut = createStoredShortcut(shortcut.name, shortcut.url, null, null, shortcut.position);
    const fallbackShortcuts = [...shortcuts];
    fallbackShortcuts[changedShortcutIndex] = fallbackShortcut;
    const fallbackShortcutsSaved = saveShortcuts(fallbackShortcuts);
    const savedShortcut = fallbackShortcutsSaved ? fallbackShortcut : null;
    return savedShortcut;
  }

  function createStoredShortcut(name, url, iconDataUrl, iconSource, position) {
    const shortcut = { name, url, position };

    if (iconDataUrl) {
      shortcut.iconDataUrl = iconDataUrl;
      shortcut.iconSource = iconSource;
    }

    return shortcut;
  }

  function resolveStoredShortcutPosition(value, occupiedPositions) {
    const hasValidPosition = Number.isSafeInteger(value) && value >= 0;
    const positionIsAvailable = hasValidPosition && !occupiedPositions.has(value);
    const position = positionIsAvailable ? value : findFirstAvailablePosition(occupiedPositions);
    return position;
  }

  function findFirstAvailableShortcutPosition(shortcuts) {
    const occupiedPositions = new Set();

    for (const shortcut of shortcuts) {
      occupiedPositions.add(shortcut.position);
    }

    const availablePosition = findFirstAvailablePosition(occupiedPositions);
    return availablePosition;
  }

  function findFirstAvailablePosition(occupiedPositions) {
    let availablePosition = 0;

    while (occupiedPositions.has(availablePosition)) {
      availablePosition += 1;
    }

    return availablePosition;
  }

  function readValidIconSource(value, iconDataUrl) {
    if (!iconDataUrl) {
      return null;
    }

    const hasUploadedIconSource = value === uploadedIconSource;
    const iconSource = hasUploadedIconSource ? uploadedIconSource : apiIconSource;
    return iconSource;
  }

  function readValidCachedIconDataUrl(value) {
    const applicationNamespace = window.browserHomepage;
    const shortcutIconCacheApi = applicationNamespace?.shortcutIconCache;
    const isValidCachedIconDataUrl = shortcutIconCacheApi?.isValidCachedIconDataUrl;
    const hasValidIconDataUrl = isValidCachedIconDataUrl ? isValidCachedIconDataUrl(value) : false;
    const iconDataUrl = hasValidIconDataUrl ? value : null;
    return iconDataUrl;
  }

  function renderShortcut(shortcut, shortcutIndex, grid) {
    const item = document.createElement('a');
    item.className = 'shortcut';
    item.href = shortcut.url;
    item.draggable = false;
    item.dataset.shortcutIndex = shortcutIndex;

    const icon = document.createElement('span');
    icon.className = 'shortcut-icon';
    icon.setAttribute('aria-hidden', 'true');

    renderShortcutIconContent(icon, shortcut);

    const label = document.createElement('span');
    label.className = 'shortcut-label';
    label.textContent = shortcut.name;

    item.append(icon, label);
    grid.append(item);
  }

  function renderShortcutIconContent(icon, shortcut) {
    icon.replaceChildren();
    icon.classList.remove('shortcut-initial');

    if (!shortcut.iconDataUrl) {
      renderShortcutInitial(icon, shortcut.name);
      return;
    }

    renderShortcutIconImage(icon, shortcut.iconDataUrl, shortcut.name);
  }

  function renderShortcutIconImage(icon, iconSource, shortcutName) {
    const iconImage = document.createElement('img');
    const applyIconContrast = () => {
      if (iconImage.parentElement !== icon) {
        return;
      }

      const iconCache = window.browserHomepage?.shortcutIconCache;
      const lowContrastTheme = iconCache?.resolveLowContrastTheme(iconImage, iconSource);
      if (lowContrastTheme) {
        iconImage.dataset.lowContrastTheme = lowContrastTheme;
      }
    };
    const renderInitialFallback = () => {
      if (iconImage.parentElement === icon) {
        renderShortcutInitial(icon, shortcutName);
      }
    };

    icon.replaceChildren();
    icon.classList.remove('shortcut-initial');
    iconImage.alt = '';
    iconImage.addEventListener('load', applyIconContrast, { once: true });
    iconImage.addEventListener('error', renderInitialFallback, { once: true });
    iconImage.src = iconSource;
    icon.append(iconImage);
  }

  function renderShortcutInitial(icon, shortcutName) {
    const shortcutInitial = getShortcutInitial(shortcutName);
    const shortcutInitialText = document.createTextNode(shortcutInitial);

    icon.replaceChildren();
    icon.classList.add('shortcut-initial');
    icon.append(shortcutInitialText);

    renderShortcutUploadOverlay(icon);
  }

  function renderShortcutUploadOverlay(icon) {
    const isIconPreview = icon.id === 'shortcut-icon-preview';

    if (!isIconPreview) {
      return;
    }

    const uploadOverlay = document.createElement('span');
    uploadOverlay.className = 'shortcut-upload-overlay';

    const uploadIcon = document.createElement('img');
    uploadIcon.className = 'shortcut-upload-icon';
    uploadIcon.src = './components/shortcuts/upload.svg';
    uploadIcon.alt = '';

    uploadOverlay.append(uploadIcon);
    icon.append(uploadOverlay);
  }

  function getShortcutInitial(shortcutName) {
    const nameCharacters = Array.from(shortcutName);
    const firstCharacter = nameCharacters[0] || '?';
    const shortcutInitial = firstCharacter.toUpperCase();
    return shortcutInitial;
  }

  function releaseIconPreviewObjectUrl(shortcutInteractionState) {
    const iconPreviewObjectUrl = shortcutInteractionState.iconPreviewObjectUrl;

    if (!iconPreviewObjectUrl) {
      return;
    }

    URL.revokeObjectURL(iconPreviewObjectUrl);
    shortcutInteractionState.iconPreviewObjectUrl = null;
  }

  function validateUrl(value) {
    try {
      const url = new URL(value);
      const isHttpUrl = url.protocol === 'http:';
      const isHttpsUrl = url.protocol === 'https:';
      const isFileUrl = url.protocol === 'file:';
      const isSupportedUrl = isHttpUrl || isHttpsUrl || isFileUrl;
      const validatedUrl = isSupportedUrl ? url.href : null;
      return validatedUrl;
    } catch {
      return null;
    }
  }

  function normalizeShortcutUrl(value) {
    const validatedUrl = validateUrl(value);

    if (validatedUrl) {
      return validatedUrl;
    }

    const convertedFileUrl = convertAbsolutePathToFileUrl(value);
    const normalizedFileUrl = convertedFileUrl ? validateUrl(convertedFileUrl) : null;
    return normalizedFileUrl;
  }

  function convertAbsolutePathToFileUrl(value) {
    const isWindowsUncPath = value.startsWith('\\\\');
    const windowsDrivePathPattern = /^[A-Za-z]:[\\/]/;
    const isWindowsDrivePath = windowsDrivePathPattern.test(value);
    const isLinuxAbsolutePath = value.startsWith('/');

    if (isWindowsUncPath) {
      const windowsUncFileUrl = convertWindowsUncPathToFileUrl(value);
      return windowsUncFileUrl;
    }

    if (isWindowsDrivePath) {
      const windowsDriveFileUrl = convertWindowsDrivePathToFileUrl(value);
      return windowsDriveFileUrl;
    }

    if (isLinuxAbsolutePath) {
      const linuxFileUrl = convertLinuxPathToFileUrl(value);
      return linuxFileUrl;
    }

    return null;
  }

  function convertWindowsUncPathToFileUrl(value) {
    const pathWithoutUncPrefix = value.slice(2);
    const normalizedUncPath = pathWithoutUncPrefix.replaceAll('\\', '/');
    const firstPathSeparatorIndex = normalizedUncPath.indexOf('/');
    const hasServerAndShare = firstPathSeparatorIndex > 0;

    if (!hasServerAndShare) {
      return null;
    }

    const serverName = normalizedUncPath.slice(0, firstPathSeparatorIndex);
    const uncSharePath = normalizedUncPath.slice(firstPathSeparatorIndex + 1);

    if (!uncSharePath) {
      return null;
    }

    const encodedServerName = encodeURIComponent(serverName);
    const encodedUncSharePath = encodeFilePath(uncSharePath);
    const windowsUncFileUrl = `file://${encodedServerName}/${encodedUncSharePath}`;
    return windowsUncFileUrl;
  }

  function convertWindowsDrivePathToFileUrl(value) {
    const normalizedWindowsPath = value.replaceAll('\\', '/');
    const drivePrefix = normalizedWindowsPath.slice(0, 2);
    const pathAfterDrivePrefix = normalizedWindowsPath.slice(2);
    const encodedWindowsPath = encodeFilePath(pathAfterDrivePrefix);
    const windowsDriveFileUrl = `file:///${drivePrefix}${encodedWindowsPath}`;
    return windowsDriveFileUrl;
  }

  function convertLinuxPathToFileUrl(value) {
    const encodedLinuxPath = encodeFilePath(value);
    const linuxFileUrl = `file://${encodedLinuxPath}`;
    return linuxFileUrl;
  }

  function encodeFilePath(value) {
    const pathSegments = value.split('/');
    const encodedPathSegments = pathSegments.map(pathSegment => {
      const encodedPathSegment = encodeURIComponent(pathSegment);
      return encodedPathSegment;
    });
    const encodedFilePath = encodedPathSegments.join('/');
    return encodedFilePath;
  }

  function setFieldError(input, errorNode, message) {
    input.setCustomValidity(message);
    input.setAttribute('aria-invalid', 'true');

    if (errorNode) {
      errorNode.textContent = message;
    }
  }

  function clearFieldError(input, errorNode) {
    input.setCustomValidity('');
    input.removeAttribute('aria-invalid');

    if (errorNode) {
      errorNode.textContent = '';
    }
  }

  function setIconError(iconButton, errorNode, message) {
    iconButton.setAttribute('aria-invalid', 'true');
    errorNode.textContent = message;
  }

  function clearIconError(iconButton, errorNode) {
    iconButton.removeAttribute('aria-invalid');
    errorNode.textContent = '';
  }

  function clearFormError(errorNode) {
    errorNode.textContent = '';
  }

  window.addEventListener('DOMContentLoaded', main);
})();
