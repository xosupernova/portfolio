/**
 *  © 2025 Nova Bowley. Licensed under the MIT License. See LICENSE.
 */
// Theme toggle is currently disabled - kept for future re-enablement
import { useTheme } from '@/hooks/useTheme';
import { cn } from '@/lib/utils';

export interface ThemeToggleProps {
	forceDesktop?: boolean;
}

export function ThemeToggle({ forceDesktop }: ThemeToggleProps) {
	const { isDark, toggle } = useTheme();

	return (
		<button
			type="button"
			data-testid="theme-trigger"
			aria-label={`Switch to ${isDark ? 'light' : 'dark'} mode`}
			onClick={toggle}
			className={cn(
				forceDesktop ? 'inline-flex' : 'hidden lg:inline-flex',
				'h-9 w-9 items-center justify-center rounded-full border bg-white/60 dark:bg-black/40 backdrop-blur hover:bg-gray-100 dark:hover:bg-gray-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500',
			)}
		>
			<span className="text-lg">{isDark ? '🌙' : '☀️'}</span>
		</button>
	);
}

export function MobileThemeButton() {
	const { isDark, toggle } = useTheme();
	return (
		<button
			className={cn(
				'h-9 flex-1 inline-flex items-center justify-center gap-2 rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/70',
				isDark
					? 'bg-white text-gray-900 hover:bg-white/90 shadow-sm'
					: 'bg-gray-900 text-white hover:bg-gray-800 shadow-sm',
			)}
			onClick={toggle}
			type="button"
		>
			<span className="text-lg">{isDark ? '🌙' : '☀️'}</span>
			{isDark ? 'Dark' : 'Light'} Mode
		</button>
	);
}

export default ThemeToggle;
