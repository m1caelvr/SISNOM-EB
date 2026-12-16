export function historyOf(initial) {
  let current = initial, undo = [], redo = [], lastKey = '';
  return {
    get state() { return current; },
    get canUndo() { return undo.length > 0; },
    get canRedo() { return redo.length > 0; },
    update(next, key = '') {
      if (!key || key !== lastKey) {
        undo.push(current);
        if (undo.length > 100) undo.shift();
      }
      redo = [];
      lastKey = key;
      current = next;
    },
    endGroup() { lastKey = ''; },
    undo() {
      if (!undo.length) return;
      redo.push(current);
      current = undo.pop();
      lastKey = '';
    },
    redo() {
      if (!redo.length) return;
      undo.push(current);
      current = redo.pop();
      lastKey = '';
    },
  };
}
