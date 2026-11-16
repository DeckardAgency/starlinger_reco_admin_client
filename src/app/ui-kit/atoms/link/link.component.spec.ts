import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LinkComponent } from './link.component';

@Component({
  standalone: true,
  imports: [LinkComponent],
  template: `
    <ui-link
      [href]="href"
      [routerLink]="routerLink"
      [external]="external"
      [showExternalIcon]="showExternalIcon"
      [disabled]="disabled"
      [variant]="variant"
      [size]="size"
    >Read more</ui-link>
  `
})
class HostComponent {
  href?: string;
  routerLink?: string | string[];
  external = false;
  showExternalIcon = true;
  disabled = false;
  variant: 'default' | 'primary' | 'muted' = 'default';
  size: 'sm' | 'md' | 'lg' = 'md';
}

describe('LinkComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  let hostComponent: HostComponent;
  let host: HTMLElement;

  function anchors(): HTMLAnchorElement[] {
    return Array.from(host.querySelectorAll('a'));
  }

  function anchor(): HTMLAnchorElement {
    return anchors()[0];
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [provideRouter([])]
    });
    fixture = TestBed.createComponent(HostComponent);
    hostComponent = fixture.componentInstance;
    host = fixture.nativeElement;
  });

  it('renders a plain link that opens in the same tab', () => {
    hostComponent.href = '/docs/terms.pdf';
    fixture.detectChanges();

    expect(anchors().length).toBe(1);
    expect(anchor().getAttribute('href')).toBe('/docs/terms.pdf');
    expect(anchor().target).toBe('_self');
    expect(anchor().textContent!.trim()).toBe('Read more');
    expect(host.querySelector('.ui-link__external-icon')).toBeNull();
  });

  it('sets no rel attribute on a link that opens in the same tab', () => {
    hostComponent.href = '/docs/terms.pdf';
    fixture.detectChanges();

    expect(anchor().getAttribute('rel')).toBeNull();
  });

  it('opens an external link in a new tab without access to the opener', () => {
    hostComponent.href = 'https://example.com/help';
    hostComponent.external = true;
    fixture.detectChanges();

    expect(anchor().getAttribute('href')).toBe('https://example.com/help');
    expect(anchor().target).toBe('_blank');
    expect(anchor().rel).toBe('noopener noreferrer');
    expect(host.querySelector('.ui-link__external-icon')).not.toBeNull();
  });

  it('hides the external icon when configured', () => {
    hostComponent.href = 'https://example.com/help';
    hostComponent.external = true;
    hostComponent.showExternalIcon = false;
    fixture.detectChanges();

    expect(host.querySelector('.ui-link__external-icon')).toBeNull();
    expect(anchor().target).toBe('_blank');
  });

  it('renders an application link for a route', () => {
    hostComponent.routerLink = ['/admin', 'products'];
    fixture.detectChanges();

    expect(anchors().length).toBe(1);
    expect(anchor().getAttribute('href')).toBe('/admin/products');
    expect(anchor().textContent!.trim()).toBe('Read more');
  });

  it('prefers the route when both a route and an address are set', () => {
    hostComponent.routerLink = '/admin/products';
    hostComponent.href = 'https://example.com/help';
    fixture.detectChanges();

    expect(anchors().length).toBe(1);
    expect(anchor().getAttribute('href')).toBe('/admin/products');
  });

  it('applies variant, size and the disabled state', () => {
    hostComponent.href = '/docs';
    hostComponent.variant = 'primary';
    hostComponent.size = 'lg';
    hostComponent.disabled = true;
    fixture.detectChanges();

    expect(anchor().classList).toContain('ui-link--primary');
    expect(anchor().classList).toContain('ui-link--lg');
    expect(anchor().classList).toContain('ui-link--disabled');
  });
});
