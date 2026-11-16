import { formatFileSize, getFileType, splitFilename } from './file.utils';

describe('file utils', () => {
  describe('getFileType', () => {
    const byMime: Array<[string, string]> = [
      ['application/pdf', 'PDF'],
      ['image/png', 'PNG'],
      ['image/jpeg', 'JPG'],
      ['image/jpg', 'JPG'],
      ['image/webp', 'WEBP'],
      ['application/vnd.ms-excel', 'XLS'],
      ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'XLS'],
      ['application/msword', 'DOC'],
      ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'DOC'],
      ['text/csv', 'CSV'],
      ['text/plain', 'TXT']
    ];

    byMime.forEach(([mime, label]) => {
      it(`labels ${mime} as ${label}`, () => {
        expect(getFileType(mime, 'ignored.bin')).toBe(label);
      });
    });

    it('prefers the MIME type over the file extension', () => {
      expect(getFileType('application/pdf', 'scan.png')).toBe('PDF');
    });

    it('falls back to the upper-cased extension for an unknown MIME type', () => {
      expect(getFileType('application/zip', 'archive.zip')).toBe('ZIP');
      expect(getFileType('application/octet-stream', 'drawing.final.dwg')).toBe('DWG');
    });

    it('falls back to the extension when the MIME type is empty', () => {
      expect(getFileType('', 'photo.jpeg')).toBe('JPEG');
    });

    it('returns FILE when neither the MIME type nor the filename gives a type', () => {
      expect(getFileType('', '')).toBe('FILE');
      expect(getFileType('', 'trailing-dot.')).toBe('FILE');
      expect(getFileType('', undefined as unknown as string)).toBe('FILE');
      expect(getFileType(null as unknown as string, null as unknown as string)).toBe('FILE');
    });
  });

  describe('formatFileSize', () => {
    it('formats zero bytes', () => {
      expect(formatFileSize(0)).toBe('0 B');
    });

    it('keeps sizes below one kilobyte in bytes', () => {
      expect(formatFileSize(1)).toBe('1 B');
      expect(formatFileSize(1023)).toBe('1023 B');
    });

    it('switches unit at each power of 1024', () => {
      expect(formatFileSize(1024)).toBe('1 KB');
      expect(formatFileSize(1024 * 1024)).toBe('1 MB');
      expect(formatFileSize(1024 * 1024 * 1024)).toBe('1 GB');
    });

    it('rounds to one decimal and drops a trailing zero', () => {
      expect(formatFileSize(1536)).toBe('1.5 KB');
      expect(formatFileSize(1.5 * 1024 * 1024)).toBe('1.5 MB');
      expect(formatFileSize(2048)).toBe('2 KB');
      expect(formatFileSize(1100)).toBe('1.1 KB');
      expect(formatFileSize(5 * 1024 * 1024 + 1)).toBe('5 MB');
    });

    it('formats sizes of one terabyte and more with a unit', () => {
      expect(formatFileSize(1024 ** 4)).toBe('1 TB');
    });
  });

  describe('splitFilename', () => {
    it('splits a simple filename into name and extension', () => {
      expect(splitFilename('report.pdf')).toEqual({ name: 'report', ext: 'pdf' });
    });

    it('splits at the last dot only', () => {
      expect(splitFilename('archive.tar.gz')).toEqual({ name: 'archive.tar', ext: 'gz' });
    });

    it('returns an empty extension when there is no dot', () => {
      expect(splitFilename('README')).toEqual({ name: 'README', ext: '' });
    });

    it('treats a leading dot as part of the name', () => {
      expect(splitFilename('.htaccess')).toEqual({ name: '.htaccess', ext: '' });
    });

    it('returns an empty extension for a trailing dot', () => {
      expect(splitFilename('draft.')).toEqual({ name: 'draft', ext: '' });
    });

    it('handles an empty filename', () => {
      expect(splitFilename('')).toEqual({ name: '', ext: '' });
    });

    it('lets a rename keep the extension', () => {
      const { ext } = splitFilename('Invoice 2025.PDF');
      expect(`renamed.${ext}`).toBe('renamed.PDF');
    });
  });
});
