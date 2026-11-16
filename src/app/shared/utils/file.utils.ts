/** Short type label for a document row, taken from the MIME type or else the file extension. */
export function getFileType(mimeType: string, filename: string): string {
  if (mimeType) {
    if (mimeType.includes('pdf')) return 'PDF';
    if (mimeType.includes('png')) return 'PNG';
    if (mimeType.includes('jpeg') || mimeType.includes('jpg')) return 'JPG';
    if (mimeType.includes('webp')) return 'WEBP';
    if (mimeType.includes('spreadsheet') || mimeType.includes('excel')) return 'XLS';
    if (mimeType.includes('word')) return 'DOC';
    if (mimeType.includes('csv')) return 'CSV';
    if (mimeType.includes('text')) return 'TXT';
  }
  const ext = filename?.split('.').pop()?.toUpperCase();
  return ext || 'FILE';
}

/** Human-readable size, for example "1.5 MB". */
export function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return parseFloat((bytes / Math.pow(1024, i)).toFixed(1)) + ' ' + units[i];
}

/** Splits "report.pdf" into name and extension so a rename keeps the extension. */
export function splitFilename(filename: string): { name: string; ext: string } {
  const lastDot = filename.lastIndexOf('.');
  if (lastDot <= 0) return { name: filename, ext: '' };
  return { name: filename.substring(0, lastDot), ext: filename.substring(lastDot + 1) };
}
