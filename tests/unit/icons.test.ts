import { describe, expect, it } from 'vitest';
import {
  ABOUT_FOCUS_AREAS,
  HARDWARE_SPECS,
  NAV_ITEMS,
  POWERED_BY_VARIANTS,
  SKILL_GROUPS,
  SOCIALS,
} from '@/data/site';
import { renderIconSvg } from '@/lib/icons';

describe('renderIconSvg', () => {
  it('renders every icon referenced across site data without throwing', () => {
    const iconNames = new Set<string>([
      'custom:equalizer',
      'custom:shark',
      'custom:fluxer',
      'line-md:menu',
      'line-md:arrows-diagonal',
    ]);

    for (const item of NAV_ITEMS) iconNames.add(item.icon);
    for (const item of SOCIALS) iconNames.add(item.icon);
    for (const area of ABOUT_FOCUS_AREAS) iconNames.add(area.icon);
    for (const machine of HARDWARE_SPECS) iconNames.add(machine.icon);
    for (const group of SKILL_GROUPS) {
      for (const skill of group.items) iconNames.add(skill.icon);
    }
    for (const variant of POWERED_BY_VARIANTS) {
      for (const part of variant) {
        if (typeof part === 'object' && 'icon' in part) {
          iconNames.add(part.icon);
        }
      }
    }

    for (const name of iconNames) {
      const svg = renderIconSvg(name, 'size-5');
      expect(svg, `Expected valid SVG for ${name}`).toContain('<svg');
      expect(svg).toContain('aria-hidden="true"');
      expect(svg).toContain('size-5');
    }
  });

  it('applies custom strokeWidth when provided', () => {
    const svg = renderIconSvg('line-md:home', 'size-4', 2.5);
    expect(svg).toContain('stroke-width="2.5"');
  });

  it('throws for unknown collections or icon names', () => {
    expect(() => renderIconSvg('unknown:foo')).toThrow(
      /Unknown icon collection/,
    );
    expect(() => renderIconSvg('line-md:definitely-not-an-icon')).toThrow(
      /not found/,
    );
  });
});
