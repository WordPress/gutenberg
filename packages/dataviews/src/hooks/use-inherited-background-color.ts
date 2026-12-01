import { useRefEffect } from '@wordpress/compose';

const INHERITED_BG_PROPERTY = '--dataviews-inherited-background';

function isTransparent( color: string ): boolean {
	return (
		! color ||
		color === 'transparent' ||
		/^rgba?\([^)]*,\s*0(?:\.0+)?\s*\)$/.test( color ) ||
		/\/\s*0(?:\.0+)?%?\s*\)$/.test( color )
	);
}

/**
 * Detects the nearest non-transparent background color from ancestor elements
 * and sets it as a local CSS custom property on the target element so sticky
 * descendants (footer, table headers, bulk actions) inherit it cleanly.
 */
export default function useInheritedBackgroundColor< T extends HTMLElement >() {
	return useRefEffect< T >( ( node ) => {
		const win = node.ownerDocument.defaultView;
		if ( ! win ) {
			return;
		}

		let ancestor = node.parentElement;
		let inheritedColor = '';

		while ( ancestor ) {
			const bg = win.getComputedStyle( ancestor ).backgroundColor;
			if ( ! isTransparent( bg ) ) {
				inheritedColor = bg;
				break;
			}
			ancestor = ancestor.parentElement;
		}

		if ( inheritedColor ) {
			node.style.setProperty( INHERITED_BG_PROPERTY, inheritedColor );
		}

		return () => {
			node.style.removeProperty( INHERITED_BG_PROPERTY );
		};
	}, [] );
}
