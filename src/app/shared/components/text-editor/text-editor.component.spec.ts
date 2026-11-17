import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { TextEditorComponent } from './text-editor.component';

/** Inline one-pixel image, so no payload triggers a network request. */
const PIXEL = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';

/** Lists every piece of markup inside the element that could run script. */
function unsafeMarkup(root: HTMLElement): string[] {
  const findings: string[] = [];
  const forbiddenTags = ['script', 'iframe', 'object', 'embed', 'style', 'link', 'meta', 'base', 'form', 'svg'];
  root.querySelectorAll('*').forEach(el => {
    const tag = el.tagName.toLowerCase();
    if (forbiddenTags.includes(tag)) {
      findings.push(`<${tag}>`);
    }
    Array.from(el.attributes).forEach(attr => {
      const name = attr.name.toLowerCase();
      const value = attr.value.replace(/[\s\u0000-\u001f]/g, '').toLowerCase();
      if (name.startsWith('on')) {
        findings.push(`${tag}[${name}]`);
      }
      if (['href', 'src', 'action', 'formaction', 'xlink:href', 'srcdoc'].includes(name)
        && (value.startsWith('javascript:') || value.startsWith('data:text/html') || value.startsWith('vbscript:'))) {
        findings.push(`${tag}[${name}=${attr.value}]`);
      }
    });
  });
  return findings;
}

describe('TextEditorComponent', () => {
  let fixture: ComponentFixture<TextEditorComponent>;
  let component: TextEditorComponent;
  let emitted: string[];

  function create(initialContent?: string | null): void {
    fixture = TestBed.createComponent(TextEditorComponent);
    component = fixture.componentInstance;
    emitted = [];
    component.contentChange.subscribe(html => emitted.push(html));
    if (initialContent !== undefined) {
      fixture.componentRef.setInput('initialContent', initialContent);
    }
    fixture.detectChanges();
  }

  function editor(): HTMLElement {
    return fixture.nativeElement.querySelector('.text-editor__content');
  }

  function toolbarButton(title: string): HTMLButtonElement {
    return fixture.nativeElement.querySelector(`button[title="${title}"]`);
  }

  beforeEach(() => {
    // The Angular sanitizer reports stripped content on the console in dev mode.
    spyOn(console, 'warn');
    TestBed.configureTestingModule({ imports: [TextEditorComponent] });
    delete (window as any).__textEditorXss;
  });

  afterEach(() => {
    delete (window as any).__textEditorXss;
  });

  describe('sanitising stored HTML', () => {
    const payloads: Array<[string, string]> = [
      ['a script element', '<p>Intro</p><script>window.__textEditorXss = true;</script>'],
      ['an onerror handler on an image', '<p>Intro</p><img src="' + PIXEL + '" onerror="window.__textEditorXss = true">'],
      ['an onclick handler on formatting', '<p>Intro</p><b onclick="window.__textEditorXss = true">bold</b>'],
      ['an onmouseover handler on a link', '<p>Intro</p><a href="https://example.com" onmouseover="window.__textEditorXss = true">link</a>'],
      ['a javascript: URL in href', '<p>Intro</p><a href="javascript:window.__textEditorXss = true">link</a>'],
      ['a mixed-case javascript: URL in href', '<p>Intro</p><a href="JaVaScRiPt:window.__textEditorXss = true">link</a>'],
      ['a javascript: URL with whitespace in href', '<p>Intro</p><a href=" java\tscript:window.__textEditorXss = true">link</a>'],
      ['a javascript: URL in src', '<p>Intro</p><img src="javascript:window.__textEditorXss = true">'],
      ['an iframe', '<p>Intro</p><iframe src="javascript:window.__textEditorXss = true"></iframe>'],
      ['an iframe with srcdoc', '<p>Intro</p><iframe srcdoc="<script>parent.__textEditorXss = true</script>"></iframe>'],
      ['an svg onload handler', '<p>Intro</p><svg onload="window.__textEditorXss = true"><circle r="1"></circle></svg>'],
      ['an object element', '<p>Intro</p><object data="javascript:window.__textEditorXss = true"></object>'],
      ['a form with a javascript: action', '<p>Intro</p><form action="javascript:window.__textEditorXss = true"><button>go</button></form>'],
      ['a style element', '<p>Intro</p><style>body { display: none; }</style>'],
      ['a script hidden in a malformed tag', '<p>Intro</p><img src="' + PIXEL + '" onerror=window.__textEditorXss=true //><scr<script>ipt>window.__textEditorXss = true</script>']
    ];

    payloads.forEach(([label, html]) => {
      it(`removes ${label} from the initial content`, () => {
        create(html);

        expect(unsafeMarkup(editor())).toEqual([]);
        expect(editor().textContent).toContain('Intro');
        expect((window as any).__textEditorXss).toBeUndefined();
      });

      it(`removes ${label} from content that arrives after the first render`, () => {
        create('');

        fixture.componentRef.setInput('initialContent', html);
        fixture.detectChanges();

        expect(unsafeMarkup(editor())).toEqual([]);
        expect(editor().textContent).toContain('Intro');
        expect((window as any).__textEditorXss).toBeUndefined();
      });
    });

    it('keeps the text of an element whose handler is removed', () => {
      create('<b onclick="window.__textEditorXss = true">bold text</b>');

      const bold = editor().querySelector('b')!;
      expect(bold.textContent).toBe('bold text');
      expect(bold.attributes.length).toBe(0);
    });

    it('keeps the formatting the toolbar can produce', () => {
      create(
        '<h1>Title</h1><h2>Sub</h2><h3>Minor</h3>' +
        '<p><b>bold</b> <i>italic</i> <u>underline</u> <strong>strong</strong> <em>em</em></p>' +
        '<ul><li>one</li></ul><ol><li>first</li></ol>' +
        '<blockquote>quote</blockquote><pre>code</pre>' +
        '<font size="4">large</font><br>'
      );

      const root = editor();
      ['h1', 'h2', 'h3', 'p', 'b', 'i', 'u', 'strong', 'em', 'ul', 'ol', 'li', 'blockquote', 'pre', 'font', 'br'].forEach(tag => {
        expect(root.querySelector(tag)).withContext(tag).not.toBeNull();
      });
      expect(root.querySelector('h1')!.textContent).toBe('Title');
      expect(root.querySelector('ol li')!.textContent).toBe('first');
      expect(root.querySelector('font')!.getAttribute('size')).toBe('4');
    });

    it('keeps http and https links', () => {
      create('<a href="https://example.com/page?a=1">secure</a><a href="http://example.com/">plain</a>');

      const links = Array.from(editor().querySelectorAll('a')).map(a => a.getAttribute('href'));
      expect(links).toEqual(['https://example.com/page?a=1', 'http://example.com/']);
    });

    it('keeps images', () => {
      // An inline image keeps the test off the network.
      create('<img src="' + PIXEL + '" alt="Logo">');

      const img = editor().querySelector('img')!;
      expect(img.getAttribute('src')).toBe(PIXEL);
      expect(img.getAttribute('alt')).toBe('Logo');
    });

    it('keeps the text alignment the toolbar applies', () => {
      create('<div style="text-align: center;">centered</div>');

      expect((editor().querySelector('div') as HTMLElement).style.textAlign).toBe('center');
    });

    it('restores the alignment stored as a class', () => {
      create('<p class="text-align-right">right</p><p class="text-align-justify">full</p>');

      const paragraphs = Array.from(editor().querySelectorAll<HTMLElement>('p'));
      expect(paragraphs.map(p => p.style.textAlign)).toEqual(['right', 'justify']);
    });

    it('still removes every other inline style and unknown class', () => {
      create('<p style="text-align: center; position: fixed; color: red" class="admin-only">x</p>');

      const paragraph = editor().querySelector<HTMLElement>('p')!;
      expect(paragraph.getAttribute('style')).toBe('text-align: center;');
      expect(paragraph.hasAttribute('class')).toBeFalse();
    });

    it('emits alignment as a class, the form that survives sanitizing', () => {
      create('<p class="text-align-center">centered</p>');
      const emitted: string[] = [];
      fixture.componentInstance.contentChange.subscribe((html: string) => emitted.push(html));

      fixture.componentInstance.emitContentChange();

      expect(emitted).toEqual(['<p class="text-align-center">centered</p>']);
    });
  });

  describe('writing an external value', () => {
    it('renders the initial content', () => {
      create('<p>Stored <b>description</b></p>');

      expect(editor().innerHTML).toBe('<p>Stored <b>description</b></p>');
    });

    it('stays empty for a null or empty value', () => {
      create(null);
      expect(editor().innerHTML).toBe('');

      create('');
      expect(editor().innerHTML).toBe('');
    });

    it('writes content that arrives after the first render into the empty editor', () => {
      create('');

      fixture.componentRef.setInput('initialContent', '<p>Loaded later</p>');
      fixture.detectChanges();

      expect(editor().innerHTML).toBe('<p>Loaded later</p>');
    });

    it('does not emit a change when an external value is written', () => {
      create('<p>Stored</p>');
      fixture.componentRef.setInput('initialContent', '<p>Stored</p><p>More</p>');
      fixture.detectChanges();

      expect(emitted).toEqual([]);
    });

    it('does not rebuild the content when the parent feeds the typed value back', () => {
      create('');
      editor().innerHTML = '<p>typed</p>';
      const typedNode = editor().firstChild;
      editor().dispatchEvent(new Event('input'));

      fixture.componentRef.setInput('initialContent', emitted[emitted.length - 1]);
      fixture.detectChanges();

      // The same DOM node is still there, so the caret position is not lost.
      expect(editor().firstChild).toBe(typedNode);
      expect(editor().innerHTML).toBe('<p>typed</p>');
    });
  });

  describe('emitting changes', () => {
    it('emits the editor HTML when the user types', () => {
      create('<p>Stored</p>');

      editor().innerHTML = '<p>Stored and <b>edited</b></p>';
      editor().dispatchEvent(new Event('input'));

      expect(emitted.length).toBeGreaterThan(0);
      expect(emitted[emitted.length - 1]).toBe('<p>Stored and <b>edited</b></p>');
    });

    it('emits an empty string when the content is removed', () => {
      create('<p>Stored</p>');

      editor().innerHTML = '';
      editor().dispatchEvent(new Event('input'));

      expect(emitted[emitted.length - 1]).toBe('');
    });

    it('emits once for each input event', () => {
      create('');

      editor().innerHTML = '<p>a</p>';
      editor().dispatchEvent(new Event('input'));

      expect(emitted).toEqual(['<p>a</p>']);
    });
  });

  describe('toolbar', () => {
    let execCommand: jasmine.Spy;

    beforeEach(() => {
      execCommand = spyOn(document, 'execCommand').and.returnValue(true);
    });

    const simpleCommands: Array<[string, string]> = [
      ['Bold', 'bold'],
      ['Italic', 'italic'],
      ['Underline', 'underline'],
      ['Ordered List', 'insertOrderedList'],
      ['Unordered List', 'insertUnorderedList'],
      ['Align Left', 'justifyLeft'],
      ['Align Center', 'justifyCenter'],
      ['Align Right', 'justifyRight'],
      ['Justify', 'justifyFull']
    ];

    simpleCommands.forEach(([title, command]) => {
      it(`runs ${command} when "${title}" is clicked and emits the content`, () => {
        create('<p>Stored</p>');

        toolbarButton(title).click();

        expect(execCommand).toHaveBeenCalledOnceWith(command, false, undefined);
        expect(emitted[emitted.length - 1]).toBe('<p>Stored</p>');
      });
    });

    it('marks the chosen alignment button as active', () => {
      create('');

      toolbarButton('Align Center').click();
      fixture.detectChanges();

      expect(toolbarButton('Align Center').classList).toContain('text-editor__button--active');
      expect(toolbarButton('Align Left').classList).not.toContain('text-editor__button--active');
    });

    it('inserts a link for an https URL entered in the prompt', () => {
      spyOn(window, 'prompt').and.returnValue('https://example.com/docs');
      create('');

      toolbarButton('Insert Link').click();

      expect(execCommand).toHaveBeenCalledOnceWith('createLink', false, 'https://example.com/docs');
    });

    it('inserts an image for an http URL entered in the prompt', () => {
      spyOn(window, 'prompt').and.returnValue('http://example.com/a.png');
      create('');

      toolbarButton('Insert Image').click();

      expect(execCommand).toHaveBeenCalledOnceWith('insertImage', false, 'http://example.com/a.png');
    });

    const rejectedUrls: Array<[string, string | null]> = [
      ['a javascript: URL', 'javascript:alert(1)'],
      ['a mixed-case javascript: URL', 'JavaScript:alert(1)'],
      ['a data: URL', 'data:text/html,<script>alert(1)</script>'],
      ['a relative path', '/admin/products'],
      ['plain text', 'not a url'],
      ['an empty value', ''],
      ['a cancelled prompt', null]
    ];

    rejectedUrls.forEach(([label, url]) => {
      it(`does not insert a link for ${label}`, () => {
        spyOn(window, 'prompt').and.returnValue(url);
        create('');

        toolbarButton('Insert Link').click();

        expect(execCommand).not.toHaveBeenCalled();
        expect(emitted).toEqual([]);
      });

      it(`does not insert an image for ${label}`, () => {
        spyOn(window, 'prompt').and.returnValue(url);
        create('');

        toolbarButton('Insert Image').click();

        expect(execCommand).not.toHaveBeenCalled();
        expect(emitted).toEqual([]);
      });
    });

    it('applies the chosen text style as a block format', fakeAsync(() => {
      create('');
      tick();
      const select: HTMLSelectElement = fixture.nativeElement.querySelector('select[title="Text Style"]');

      select.value = 'h2';
      select.dispatchEvent(new Event('change'));

      expect(execCommand.calls.allArgs()).toEqual([
        ['removeFormat', false, undefined],
        ['formatBlock', false, '<h2>']
      ]);
    }));

    it('applies a paragraph when the style is set back to Normal', fakeAsync(() => {
      create('');
      tick();
      const select: HTMLSelectElement = fixture.nativeElement.querySelector('select[title="Text Style"]');
      select.value = 'blockquote';
      select.dispatchEvent(new Event('change'));
      execCommand.calls.reset();

      select.value = 'normal';
      select.dispatchEvent(new Event('change'));

      expect(execCommand.calls.allArgs()).toEqual([
        ['removeFormat', false, undefined],
        ['formatBlock', false, '<p>']
      ]);
    }));

    it('applies the chosen font size', fakeAsync(() => {
      create('');
      tick();
      const select: HTMLSelectElement = fixture.nativeElement.querySelector('select[title="Font Size"]');

      select.value = '5';
      select.dispatchEvent(new Event('change'));

      expect(execCommand).toHaveBeenCalledOnceWith('fontSize', false, '5');
    }));

    it('offers the text styles and font sizes', fakeAsync(() => {
      create('');
      tick();
      fixture.detectChanges();
      const labels = (title: string) =>
        Array.from(fixture.nativeElement.querySelectorAll(`select[title="${title}"] option`) as NodeListOf<HTMLOptionElement>)
          .map(option => option.textContent!.trim());

      expect(labels('Text Style')).toEqual(['Normal', 'Heading 1', 'Heading 2', 'Heading 3', 'Code', 'Quote']);
      expect(labels('Font Size')).toEqual(['Small', 'Medium', 'Large', 'X-Large', 'XX-Large']);
    }));

    it('toggles fullscreen mode', () => {
      create('');
      const root: HTMLElement = fixture.nativeElement.querySelector('.text-editor');

      toolbarButton('Fullscreen').click();
      fixture.detectChanges();
      expect(root.classList).toContain('text-editor--fullscreen');

      toolbarButton('Fullscreen').click();
      fixture.detectChanges();
      expect(root.classList).not.toContain('text-editor--fullscreen');
    });
  });

  it('shows the placeholder on the editable area', () => {
    fixture = TestBed.createComponent(TextEditorComponent);
    fixture.componentRef.setInput('placeholder', 'Describe the product');
    fixture.detectChanges();

    expect(editor().getAttribute('placeholder')).toBe('Describe the product');
    expect(editor().getAttribute('contenteditable')).toBe('true');
  });
});
