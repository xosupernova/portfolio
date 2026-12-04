import type { IconifyJSON } from '@iconify/types';
import { getIconData, iconToHTML, iconToSVG, replaceIDs } from '@iconify/utils';
import { icons as devicon } from '@iconify-json/devicon';
import { icons as lineMd } from '@iconify-json/line-md';
import { customIcons } from './custom-icons';

const COLLECTIONS: Record<string, IconifyJSON> = {
  custom: customIcons,
  devicon,
  'line-md': lineMd,
};

export function renderIconSvg(
  name: string,
  className?: string,
  strokeWidth?: number | string,
): string {
  const [prefix, iconName] = name.split(':');
  const collection = prefix ? COLLECTIONS[prefix] : undefined;
  if (!collection || !iconName) {
    throw new Error(`Unknown icon collection in "${name}"`);
  }

  const iconData = getIconData(collection, iconName);
  if (!iconData) {
    throw new Error(`Icon "${iconName}" not found in "${prefix}"`);
  }

  const renderData = iconToSVG(iconData, { height: '1em' });
  const body = replaceIDs(renderData.body);
  const classes = ['inline-block shrink-0 align-middle', className]
    .filter(Boolean)
    .join(' ');

  return iconToHTML(body, {
    ...renderData.attributes,
    width: '1em',
    height: '1em',
    ...(strokeWidth !== undefined
      ? { 'stroke-width': String(strokeWidth) }
      : {}),
    class: classes,
    'aria-hidden': 'true',
    focusable: 'false',
  });
}
