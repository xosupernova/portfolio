import { describe, expect, it } from 'vitest';
import {
  ABOUT_FOCUS_AREAS,
  formatPageTitle,
  NAV_ITEMS,
  SKILL_GROUPS,
  SOCIALS,
} from '@/data/site';

describe('site data', () => {
  it('formats page titles cleanly for tabs, SEO, and Open Graph', () => {
    expect(formatPageTitle('Home')).toBe('Nova Bowley — Portfolio');
    expect(formatPageTitle()).toBe('Nova Bowley — Portfolio');
    expect(formatPageTitle('About')).toBe('About — Nova Bowley');
    expect(formatPageTitle('Projects')).toBe('Projects — Nova Bowley');
  });

  it('has valid social URLs and navigation routes', () => {
    for (const item of NAV_ITEMS) {
      expect(item.href.startsWith('/')).toBe(true);
    }
    for (const social of SOCIALS) {
      expect(
        social.href.startsWith('https://') || social.href.startsWith('mailto:'),
        `Invalid social href for ${social.label}: ${social.href}`,
      ).toBe(true);
    }
  });

  it('gives every skill a valid HTTPS URL and avoids Lighthouse stopword labels', () => {
    const bannedLinkText = new Set(['go', 'here', 'click here', 'more']);
    for (const group of SKILL_GROUPS) {
      expect(group.items.length).toBeGreaterThan(0);
      for (const skill of group.items) {
        expect(skill.url.startsWith('https://')).toBe(true);
        expect(bannedLinkText.has(skill.label.trim().toLowerCase())).toBe(
          false,
        );
      }
    }
  });

  it('prioritizes infrastructure first in focus areas and skill groups', () => {
    expect(ABOUT_FOCUS_AREAS[0]?.title).toMatch(/Systems & Infrastructure/i);
    expect(SKILL_GROUPS[0]?.title).toMatch(/Infrastructure/i);
  });
});
