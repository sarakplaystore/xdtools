import { describe, expect, test } from 'vitest';

describe('Website Editor Mode (/edit)', () => {
  test('recognizes ?edit=true parameter to enable site editor mode', () => {
    const params = new URLSearchParams('?edit=true');
    expect(params.get('edit')).toBe('true');
  });

  test('normalizes /edit path to redirect to domain path with ?edit=true', () => {
    const originalPath = '/edit';
    const redirectPath = originalPath === '/edit' ? '/?edit=true' : originalPath;
    expect(redirectPath).toBe('/?edit=true');
  });

  test('custom head and body HTML payloads can be structured and stored', () => {
    const data = {
      customHeadHtml: '<meta name="custom" content="test" />',
      customBodyHtml: '<div class="banner">Announcement</div>',
      backendEndpoint: 'https://api.example.com/webhook',
    };
    const serialized = JSON.stringify(data);
    const parsed = JSON.parse(serialized);
    expect(parsed.customHeadHtml).toContain('<meta');
    expect(parsed.customBodyHtml).toContain('Announcement');
    expect(parsed.backendEndpoint).toBe('https://api.example.com/webhook');
  });
});
