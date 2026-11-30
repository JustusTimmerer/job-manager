import { useState } from 'react';

import {
  columnByKey,
  type ColumnKey,
  COLUMNS,
  type ColumnWidths,
  MAX_COLUMN_WIDTH,
  MIN_COLUMN_WIDTH,
} from '../logic/columns';

const LINK_COLUMN_WIDTH = 44;

export interface ResizeStart {
  handle: HTMLElement;
  clientX: number;
  pointerId: number;
}

// While a drag runs, the body carries draggingClass, so the resize cursor
// stays when the pointer leaves the handle.
export function useColumnResize(
  columnWidths: ColumnWidths,
  onColumnWidthsChange: (widths: ColumnWidths) => void,
  draggingClass: string | undefined,
) {
  const [dragWidth, setDragWidth] = useState<{
    key: ColumnKey;
    width: number;
  } | null>(null);

  const widthOf = (key: ColumnKey) =>
    dragWidth?.key === key
      ? dragWidth.width
      : (columnWidths[key] ?? columnByKey(key).defaultWidth);
  const totalWidth =
    COLUMNS.reduce((sum, c) => sum + widthOf(c.key), 0) + LINK_COLUMN_WIDTH;

  const startResize = (
    key: ColumnKey,
    { handle, clientX: startX, pointerId }: ResizeStart,
  ) => {
    const startWidth = widthOf(key);
    let width = startWidth;
    handle.setPointerCapture(pointerId);
    if (draggingClass) document.body.classList.add(draggingClass);

    const move = (moveEvent: PointerEvent) => {
      width = Math.min(
        MAX_COLUMN_WIDTH,
        Math.max(
          MIN_COLUMN_WIDTH,
          Math.round(startWidth + moveEvent.clientX - startX),
        ),
      );
      setDragWidth({ key, width });
    };
    const end = () => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', end);
      handle.removeEventListener('pointercancel', end);
      if (draggingClass) document.body.classList.remove(draggingClass);
      setDragWidth(null);
      if (width !== startWidth)
        onColumnWidthsChange({ ...columnWidths, [key]: width });
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  };

  const resetWidth = (key: ColumnKey) => {
    if (columnWidths[key] === undefined) return;
    const { [key]: _removed, ...others } = columnWidths;
    onColumnWidthsChange(others);
  };

  return { widthOf, totalWidth, startResize, resetWidth };
}
