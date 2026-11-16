import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FileUploadComponent, RejectedFile, UploadedFile } from './file-upload.component';

describe('FileUploadComponent', () => {
  let fixture: ComponentFixture<FileUploadComponent>;
  let host: HTMLElement;
  let selected: File[][];
  let rejected: RejectedFile[][];
  let removed: UploadedFile[];

  function create(inputs: Record<string, unknown> = {}): void {
    fixture = TestBed.createComponent(FileUploadComponent);
    host = fixture.nativeElement;
    selected = [];
    rejected = [];
    removed = [];
    fixture.componentInstance.filesSelected.subscribe(files => selected.push(files));
    fixture.componentInstance.filesRejected.subscribe(files => rejected.push(files));
    fixture.componentInstance.fileRemoved.subscribe(file => removed.push(file));
    Object.entries(inputs).forEach(([name, value]) => fixture.componentRef.setInput(name, value));
    fixture.detectChanges();
  }

  function file(name: string, size = 4, type = 'application/pdf'): File {
    return new File([new Uint8Array(size)], name, { type });
  }

  function dropzone(): HTMLElement {
    return host.querySelector<HTMLElement>('.ui-file-upload__dropzone')!;
  }

  function nativeInput(): HTMLInputElement {
    return host.querySelector<HTMLInputElement>('.ui-file-upload__input')!;
  }

  function dragEvent(type: string, files: File[] = []): Event {
    const event = new Event(type, { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'dataTransfer', { value: { files } });
    return event;
  }

  function drop(...files: File[]): Event {
    const event = dragEvent('drop', files);
    dropzone().dispatchEvent(event);
    fixture.detectChanges();
    return event;
  }

  // Goes through the native input, as the file picker does.
  function pick(...files: File[]): void {
    const transfer = new DataTransfer();
    files.forEach(f => transfer.items.add(f));
    nativeInput().files = transfer.files;
    nativeInput().dispatchEvent(new Event('change'));
    fixture.detectChanges();
  }

  function listedNames(): string[] {
    return Array.from(host.querySelectorAll('.ui-file-upload__file-name')).map(el => el.textContent!.trim());
  }

  function names(files: File[]): string[] {
    return files.map(f => f.name);
  }

  function rejections(batch: RejectedFile[]): Array<[string, string]> {
    return batch.map(r => [r.file.name, r.reason]);
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [FileUploadComponent] });
    spyOn(URL, 'createObjectURL').and.returnValue('blob:preview');
  });

  describe('picking files', () => {
    it('opens the native file picker when the dropzone is clicked', () => {
      create();
      const click = spyOn(nativeInput(), 'click');

      dropzone().click();

      expect(click).toHaveBeenCalledTimes(1);
    });

    it('passes accept and multiple to the native input', () => {
      create({ accept: '.pdf,image/*', multiple: true });

      expect(nativeInput().accept).toBe('.pdf,image/*');
      expect(nativeInput().multiple).toBeTrue();
    });

    it('emits and lists a picked file', () => {
      create();

      pick(file('manual.pdf', 2048));

      expect(selected.map(names)).toEqual([['manual.pdf']]);
      expect(rejected).toEqual([]);
      expect(listedNames()).toEqual(['manual.pdf']);
      expect(host.querySelector('.ui-file-upload__file-size')!.textContent!.trim()).toBe('2.0 KB');
    });

    it('emits the same file again when it is picked a second time', () => {
      create();

      pick(file('manual.pdf'));
      pick(file('manual.pdf'));

      expect(selected.map(names)).toEqual([['manual.pdf'], ['manual.pdf']]);
      expect(nativeInput().value).toBe('');
    });

    it('shows an image preview for images and none for other files', () => {
      create({ multiple: true });

      drop(file('photo.png', 4, 'image/png'), file('manual.pdf'));

      const previews = host.querySelectorAll('.ui-file-upload__file-preview');
      expect(previews[0].querySelector('img')!.getAttribute('alt')).toBe('photo.png');
      expect(previews[1].querySelector('img')).toBeNull();
    });
  });

  describe('single file mode', () => {
    it('replaces the listed file with a newer one', () => {
      create();

      drop(file('first.pdf'));
      drop(file('second.pdf'));

      expect(listedNames()).toEqual(['second.pdf']);
      expect(selected.map(names)).toEqual([['first.pdf'], ['second.pdf']]);
    });

    it('accepts only the first of several dropped files and rejects the rest', () => {
      create();

      drop(file('a.pdf'), file('b.pdf'), file('c.pdf'));

      expect(selected.map(names)).toEqual([['a.pdf']]);
      expect(rejected.map(rejections)).toEqual([[['b.pdf', 'count'], ['c.pdf', 'count']]]);
      expect(listedNames()).toEqual(['a.pdf']);
    });
  });

  describe('size limit', () => {
    it('rejects a file over the limit and emits no selection', () => {
      create({ maxSize: 10 });

      drop(file('big.pdf', 11));

      expect(rejected.map(rejections)).toEqual([[['big.pdf', 'size']]]);
      expect(selected).toEqual([]);
      expect(listedNames()).toEqual([]);
    });

    it('accepts a file of exactly the limit', () => {
      create({ maxSize: 10 });

      drop(file('exact.pdf', 10));

      expect(selected.map(names)).toEqual([['exact.pdf']]);
      expect(rejected).toEqual([]);
    });

    it('keeps the valid files of a mixed selection', () => {
      create({ maxSize: 10, multiple: true });

      drop(file('small.pdf', 5), file('big.pdf', 50), file('other.pdf', 1));

      expect(selected.map(names)).toEqual([['small.pdf', 'other.pdf']]);
      expect(rejected.map(rejections)).toEqual([[['big.pdf', 'size']]]);
      expect(listedNames()).toEqual(['small.pdf', 'other.pdf']);
    });

    it('defaults to ten megabytes', () => {
      create();
      const tooBig = file('huge.pdf', 1);
      Object.defineProperty(tooBig, 'size', { value: 10 * 1024 * 1024 + 1 });

      drop(tooBig);

      expect(rejected.map(rejections)).toEqual([[['huge.pdf', 'size']]]);
    });
  });

  describe('file count limit', () => {
    it('truncates a selection beyond the limit and reports the rest', () => {
      create({ multiple: true, maxFiles: 2 });

      drop(file('a.pdf'), file('b.pdf'), file('c.pdf'));

      expect(selected.map(names)).toEqual([['a.pdf', 'b.pdf']]);
      expect(rejected.map(rejections)).toEqual([[['c.pdf', 'count']]]);
      expect(listedNames()).toEqual(['a.pdf', 'b.pdf']);
    });

    it('counts files that are already listed', () => {
      create({ multiple: true, maxFiles: 3 });
      drop(file('a.pdf'), file('b.pdf'));

      drop(file('c.pdf'), file('d.pdf'));

      expect(selected.map(names)).toEqual([['a.pdf', 'b.pdf'], ['c.pdf']]);
      expect(rejected.map(rejections)).toEqual([[['d.pdf', 'count']]]);
      expect(listedNames()).toEqual(['a.pdf', 'b.pdf', 'c.pdf']);
    });

    it('rejects everything once the list is full', () => {
      create({ multiple: true, maxFiles: 1 });
      drop(file('a.pdf'));

      drop(file('b.pdf'));

      expect(selected.map(names)).toEqual([['a.pdf']]);
      expect(rejected.map(rejections)).toEqual([[['b.pdf', 'count']]]);
    });

    it('frees a slot when a listed file is removed', () => {
      create({ multiple: true, maxFiles: 1 });
      drop(file('a.pdf'));
      host.querySelector<HTMLButtonElement>('.ui-file-upload__file-remove')!.click();
      fixture.detectChanges();

      drop(file('b.pdf'));

      expect(listedNames()).toEqual(['b.pdf']);
      expect(rejected).toEqual([]);
    });

    it('reports count and size rejections of one selection together', () => {
      create({ multiple: true, maxFiles: 2, maxSize: 10 });

      drop(file('big.pdf', 50), file('ok.pdf', 1), file('extra.pdf', 1));

      expect(selected.map(names)).toEqual([['ok.pdf']]);
      expect(rejected.length).toBe(1);
      expect(rejections(rejected[0])).toEqual(jasmine.arrayWithExactContents([
        ['extra.pdf', 'count'],
        ['big.pdf', 'size']
      ]));
    });
  });

  describe('without its own file list', () => {
    it('emits files but lists none', () => {
      create({ multiple: true, showFileList: false });

      drop(file('a.pdf'), file('b.pdf'));

      expect(selected.map(names)).toEqual([['a.pdf', 'b.pdf']]);
      expect(listedNames()).toEqual([]);
    });

    it('applies the count limit to each selection on its own', () => {
      create({ multiple: true, showFileList: false, maxFiles: 2 });

      drop(file('a.pdf'), file('b.pdf'), file('c.pdf'));
      drop(file('d.pdf'), file('e.pdf'));

      expect(selected.map(names)).toEqual([['a.pdf', 'b.pdf'], ['d.pdf', 'e.pdf']]);
      expect(rejected.map(rejections)).toEqual([[['c.pdf', 'count']]]);
    });
  });

  describe('removing', () => {
    it('removes the file from the list, emits it and does not open the picker', () => {
      create({ multiple: true });
      drop(file('a.pdf'), file('b.pdf'));
      const click = spyOn(nativeInput(), 'click');

      host.querySelectorAll<HTMLButtonElement>('.ui-file-upload__file-remove')[0].click();
      fixture.detectChanges();

      expect(listedNames()).toEqual(['b.pdf']);
      expect(removed.map(r => r.file.name)).toEqual(['a.pdf']);
      expect(click).not.toHaveBeenCalled();
    });
  });

  describe('drag and drop', () => {
    it('highlights the dropzone while a file is dragged over it', () => {
      create();

      const over = dragEvent('dragover');
      dropzone().dispatchEvent(over);
      fixture.detectChanges();

      expect(over.defaultPrevented).toBeTrue();
      expect(dropzone().classList).toContain('ui-file-upload__dropzone--dragging');

      dropzone().dispatchEvent(dragEvent('dragleave'));
      fixture.detectChanges();

      expect(dropzone().classList).not.toContain('ui-file-upload__dropzone--dragging');
    });

    it('takes the dropped files, prevents the browser from opening them and removes the highlight', () => {
      create();
      dropzone().dispatchEvent(dragEvent('dragover'));
      fixture.detectChanges();

      const event = drop(file('dropped.pdf'));

      expect(event.defaultPrevented).toBeTrue();
      expect(selected.map(names)).toEqual([['dropped.pdf']]);
      expect(dropzone().classList).not.toContain('ui-file-upload__dropzone--dragging');
    });

    it('emits nothing for a drop without files', () => {
      create();

      drop();

      expect(selected).toEqual([]);
      expect(rejected).toEqual([]);
    });
  });

  describe('accepted types', () => {
    it('rejects a dropped file whose type is not accepted', () => {
      create({ accept: 'image/png,image/jpeg', multiple: true });

      drop(file('photo.png', 4, 'image/png'), file('script.exe', 4, 'application/x-msdownload'));

      expect(selected.map(names)).toEqual([['photo.png']]);
      expect(rejected.map(rejections)).toEqual([[['script.exe', 'type']]]);
      expect(listedNames()).toEqual(['photo.png']);
    });

    it('emits no selection when every dropped file has the wrong type', () => {
      create({ accept: 'image/png' });

      drop(file('manual.pdf'));

      expect(selected).toEqual([]);
      expect(rejected.map(rejections)).toEqual([[['manual.pdf', 'type']]]);
    });

    it('understands wildcard types and file extensions', () => {
      create({ accept: 'image/*, .CSV', multiple: true });

      drop(
        file('photo.webp', 4, 'image/webp'),
        file('prices.csv', 4, ''),
        file('notes.txt', 4, 'text/plain')
      );

      expect(selected.map(names)).toEqual([['photo.webp', 'prices.csv']]);
      expect(rejected.map(rejections)).toEqual([[['notes.txt', 'type']]]);
    });

    it('does not let a file of the wrong type use up the file count limit', () => {
      create({ accept: 'image/png', multiple: true, maxFiles: 1 });

      drop(file('manual.pdf'), file('photo.png', 4, 'image/png'));

      expect(selected.map(names)).toEqual([['photo.png']]);
      expect(rejected.map(rejections)).toEqual([[['manual.pdf', 'type']]]);
    });

    it('accepts every type by default', () => {
      create({ multiple: true });

      drop(file('anything.bin', 4, 'application/octet-stream'), file('untyped', 4, ''));

      expect(selected.map(names)).toEqual([['anything.bin', 'untyped']]);
      expect(rejected).toEqual([]);
    });
  });

  describe('disabled', () => {
    it('disables the native input and marks the dropzone', () => {
      create({ disabled: true });

      expect(nativeInput().disabled).toBeTrue();
      expect(dropzone().classList).toContain('ui-file-upload__dropzone--disabled');
    });

    it('does not open the picker', () => {
      create({ disabled: true });
      const click = spyOn(nativeInput(), 'click');

      dropzone().click();

      expect(click).not.toHaveBeenCalled();
    });

    it('ignores dragged and dropped files but still keeps the browser from opening them', () => {
      create({ disabled: true });

      dropzone().dispatchEvent(dragEvent('dragover'));
      fixture.detectChanges();
      expect(dropzone().classList).not.toContain('ui-file-upload__dropzone--dragging');

      const event = drop(file('dropped.pdf'));

      expect(event.defaultPrevented).toBeTrue();
      expect(selected).toEqual([]);
      expect(rejected).toEqual([]);
      expect(listedNames()).toEqual([]);
    });

    it('reacts when it is disabled later', () => {
      create();

      fixture.componentRef.setInput('disabled', true);
      fixture.detectChanges();

      expect(dropzone().classList).toContain('ui-file-upload__dropzone--disabled');
      expect(nativeInput().disabled).toBeTrue();
    });
  });

  describe('messages', () => {
    it('shows label and hint', () => {
      create({ label: 'Documents', hint: 'PDF up to 10 MB' });

      expect(host.querySelector('.ui-file-upload__label')!.textContent!.trim()).toBe('Documents');
      expect(host.querySelector('.ui-file-upload__hint')!.textContent!.trim()).toBe('PDF up to 10 MB');
    });

    it('shows an error passed by the parent and marks the dropzone', () => {
      create();
      expect(host.querySelector('.ui-file-upload__error')).toBeNull();

      fixture.componentRef.setInput('error', 'The file is too large');
      fixture.detectChanges();

      expect(host.querySelector('.ui-file-upload__error')!.textContent!.trim()).toBe('The file is too large');
      expect(dropzone().classList).toContain('ui-file-upload__dropzone--error');
    });
  });

  describe('file size formatting', () => {
    it('formats bytes, kilobytes and megabytes', () => {
      create();
      const component = fixture.componentInstance;

      expect(component.formatFileSize(0)).toBe('0 B');
      expect(component.formatFileSize(1023)).toBe('1023 B');
      expect(component.formatFileSize(1024)).toBe('1.0 KB');
      expect(component.formatFileSize(1536)).toBe('1.5 KB');
      expect(component.formatFileSize(1024 * 1024)).toBe('1.0 MB');
      expect(component.formatFileSize(5.5 * 1024 * 1024)).toBe('5.5 MB');
    });
  });
});
