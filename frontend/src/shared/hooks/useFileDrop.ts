import { type DragEvent, useState } from 'react';

interface FileDropOptions {
  onFiles: (files: File[]) => void;
  accepts?: () => boolean;
  stopPropagation?: boolean;
}

export const carriesFiles = (event: DragEvent) =>
  [...event.dataTransfer.types].includes('Files');

// Only drags that carry files count, so dragging text or links shows nothing.
// A refused file is never left to the browser, which would open it in place
// of the app.
export function useFileDrop({
  onFiles,
  accepts = () => true,
  stopPropagation = false,
}: FileDropOptions) {
  const [dragging, setDragging] = useState(false);

  const onDragOver = (event: DragEvent) => {
    if (!carriesFiles(event)) return;
    event.preventDefault();
    if (!accepts()) {
      event.dataTransfer.dropEffect = 'none';
      return;
    }
    if (stopPropagation) event.stopPropagation();
    setDragging(true);
  };

  const onDragLeave = (event: DragEvent) => {
    const next = event.relatedTarget;
    if (!(next instanceof Node && event.currentTarget.contains(next)))
      setDragging(false);
  };

  const onDrop = (event: DragEvent) => {
    if (!carriesFiles(event)) return;
    event.preventDefault();
    if (!accepts()) return;
    if (stopPropagation) event.stopPropagation();
    setDragging(false);
    onFiles([...event.dataTransfer.files]);
  };

  return { dragging, onDragOver, onDragLeave, onDrop };
}
