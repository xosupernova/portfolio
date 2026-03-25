/**
 *  © 2025 Nova Bowley. Licensed under the MIT License. See LICENSE.
 */

import { useCallback, useEffect, useState } from 'react';

export type Theme = 'light' | 'dark';

function getInitialTheme(): Theme {
	if (typeof window === 'undefined') return 'light';
	try {
		// Check cookie first (set by SSR)
		const match = document.cookie.match(/(?:^|; )theme=([^;]+)/);
		if (match) {
			const theme = decodeURIComponent(match[1]) as Theme;
			if (theme === 'light' || theme === 'dark') return theme;
		}
		// Fallback to localStorage
		const stored = localStorage.getItem('theme');
		if (stored === 'light' || stored === 'dark') return stored;
		// Fallback to system preference
		if (window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
			return 'dark';
		}
	} catch (_e) {
		// ignore
	}
	return 'light';
}

export function useTheme() {
	const [theme, setTheme] = useState<Theme>('light');

	useEffect(() => {
		const initial = getInitialTheme();
		setTheme(initial);
		document.documentElement.classList.toggle('dark', initial === 'dark');
	}, []);

	const toggle = useCallback(() => {
		setTheme((current) => {
			const next = current === 'dark' ? 'light' : 'dark';
			// Set both cookie and localStorage
			// biome-ignore lint/suspicious/noDocumentCookie: cookie needed for SSR theme detection
			document.cookie = `theme=${next};path=/;max-age=31536000`;
			localStorage.setItem('theme', next);
			document.documentElement.classList.toggle('dark', next === 'dark');
			return next;
		});
	}, []);

	return {
		mounted: true,
		theme,
		isDark: theme === 'dark',
		setTheme,
		toggle,
	};
}
