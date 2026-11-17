import { alignmentToClasses, applyAlignmentClasses } from './text-alignment.utils';

describe('text alignment utils', () => {
  describe('alignmentToClasses', () => {
    it('turns an inline text alignment into a class and drops the emptied style', () => {
      expect(alignmentToClasses('<div style="text-align: center;">centered</div>'))
        .toBe('<div class="text-align-center">centered</div>');
    });

    it('supports left, center, right and justify', () => {
      const html = ['left', 'center', 'right', 'justify']
        .map(a => `<p style="text-align:${a}">x</p>`)
        .join('');

      expect(alignmentToClasses(html)).toBe(
        '<p class="text-align-left">x</p><p class="text-align-center">x</p>' +
        '<p class="text-align-right">x</p><p class="text-align-justify">x</p>'
      );
    });

    it('reads the align attribute some browsers write', () => {
      expect(alignmentToClasses('<p align="right">x</p>')).toBe('<p class="text-align-right">x</p>');
    });

    it('drops an alignment outside the allow-list', () => {
      expect(alignmentToClasses('<p style="text-align: start">x</p>')).toBe('<p>x</p>');
      expect(alignmentToClasses('<p align="middle">x</p>')).toBe('<p>x</p>');
    });

    it('keeps other inline styles for the sanitizer to judge', () => {
      expect(alignmentToClasses('<p style="color: red; text-align: right;">x</p>'))
        .toBe('<p style="color: red;" class="text-align-right">x</p>');
    });

    it('replaces an earlier alignment class', () => {
      expect(alignmentToClasses('<p class="text-align-left" style="text-align: center">x</p>'))
        .toBe('<p class="text-align-center">x</p>');
    });

    it('leaves content without alignment unchanged', () => {
      const html = '<p>Stored <b>description</b></p><ul><li>one</li></ul>';

      expect(alignmentToClasses(html)).toBe(html);
      expect(alignmentToClasses('')).toBe('');
    });

    it('does not run scripts or load images while parsing', () => {
      (window as unknown as { alignmentProbe?: boolean }).alignmentProbe = false;

      alignmentToClasses('<img src="x" onerror="window.alignmentProbe = true"><script>window.alignmentProbe = true</script>');

      expect((window as unknown as { alignmentProbe?: boolean }).alignmentProbe).toBeFalse();
    });
  });

  describe('applyAlignmentClasses', () => {
    function render(html: string): HTMLElement {
      const root = document.createElement('div');
      root.innerHTML = html;
      applyAlignmentClasses(root);
      return root;
    }

    it('applies an alignment class as an inline style and removes the class', () => {
      const root = render('<p class="text-align-center">x</p>');

      expect((root.firstElementChild as HTMLElement).style.textAlign).toBe('center');
      expect(root.firstElementChild!.hasAttribute('class')).toBeFalse();
    });

    it('removes classes it does not know and applies no style for them', () => {
      const root = render('<p class="text-align-evil admin-only">x</p>');

      expect(root.innerHTML).toBe('<p>x</p>');
    });
  });
});
