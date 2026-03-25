/*
 *  © 2025 Nova Bowley. Licensed under the MIT License. See LICENSE.
 */
/** Radix UI module type shims */
declare module '@radix-ui/react-navigation-menu' {
	export * from '@radix-ui/react-navigation-menu/dist';
}

/** Iconify web component type shims */
declare namespace JSX {
	interface IntrinsicElements {
		'iconify-icon': React.DetailedHTMLProps<
			React.HTMLAttributes<HTMLElement> & {
				icon?: string;
				class?: string;
			},
			HTMLElement
		>;
	}
}
