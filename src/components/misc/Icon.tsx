/**
 *  © 2025 Nova Bowley. Licensed under the MIT License. See LICENSE.
 */
'use client';

import { useEffect, useState } from 'react';

const ICON_CACHE = new Map<string, string>();

async function fetchIcon(icon: string): Promise<string> {
	if (ICON_CACHE.has(icon)) {
		// biome-ignore lint/style/noNonNullAssertion: value is guaranteed to exist
		return ICON_CACHE.get(icon)!;
	}

	try {
		const [prefix, name] = icon.split(':');
		const response = await fetch(
			`https://api.iconify.design/${prefix}/${name}.svg`,
		);
		if (!response.ok) {
			throw new Error(`Failed to fetch icon: ${response.status}`);
		}
		const svg = await response.text();
		// Replace the SVG tag to remove width/height and add our own
		const processed = svg
			.replace(/<svg\s+([^>]*)>/i, (_match, attrs) => {
				// Remove width and height attributes
				const cleaned = attrs.replace(
					/\s*(?:width|height)=["'][^"']*["']/gi,
					'',
				);
				return `<svg ${cleaned}>`;
			})
			.replace(/^<svg/i, '<svg width="1em" height="1em"');
		ICON_CACHE.set(icon, processed);
		return processed;
	} catch (e) {
		console.error('Icon fetch error:', icon, e);
		return '';
	}
}

export function Icon({
	icon,
	className,
	...props
}: {
	icon: string;
	className?: string;
	[key: string]: unknown;
}) {
	const [svg, setSvg] = useState<string>('');

	useEffect(() => {
		let cancelled = false;
		fetchIcon(icon).then((svgContent) => {
			if (!cancelled) {
				setSvg(svgContent);
			}
		});
		return () => {
			cancelled = true;
		};
	}, [icon]);

	if (!svg) {
		return <span className={className} {...props} suppressHydrationWarning />;
	}

	const style = {
		display: 'inline-flex' as const,
		alignItems: 'center' as const,
		justifyContent: 'center' as const,
		...((props.style as React.CSSProperties) || {}),
	};

	return (
		<span
			className={className}
			{...props}
			suppressHydrationWarning
			style={style}
			// biome-ignore lint/security/noDangerouslySetInnerHtml: trusted SVG from Iconify API
			dangerouslySetInnerHTML={{ __html: svg }}
		/>
	);
}
