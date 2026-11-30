// The window saves the file through its own download handling.
export function offerDownload(file: Blob, fileName: string) {
  const address = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = address;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  // WebKit reads the file after the click has returned.
  setTimeout(() => URL.revokeObjectURL(address), 60_000);
}
