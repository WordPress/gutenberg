import { useRefEffect } from '@wordpress/compose';

const INHERITED_BG_PROPERTY = '--dataviews-inherited-background';

function isOpaqueColor( color: string ): boolean {
	if ( ! color || color === 'transparent' ) {
		return false;
	}

	const rgbaMatch = color.match(
		/^rgba\(\s*[^,]+,\s*[^,]+,\s*[^,]+,\s*([0-9.]+)(%?)\s*\)$/
	);
	if ( rgbaMatch ) {
		const alpha = parseFloat( rgbaMatch[ 1 ] );
		return rgbaMatch[ 2 ] === '%' ? alpha >= 100 : alpha >= 1;
	}

	const slashMatch = color.match( /\/\s*([0-9.]+)(%?)\s*\)$/ );
	if ( slashMatch ) {
		const alpha = parseFloat( slashMatch[ 1 ] );
		return slashMatch[ 2 ] === '%' ? alpha >= 100 : alpha >= 1;
	}

	return true;
}

/**
 * Detects the nearest opaque background color from ancestor elements and sets
 * it as a local CSS custom property on the target element so sticky
 * descendants (footer, table headers, bulk actions) inherit it cleanly.
 */
export default function useInheritedBackgroundColor< T extends HTMLElement >() {
	return useRefEffect< T >( ( node ) => {
		const win = node.ownerDocument.defaultView;
		if ( ! win ) {
			return;
		}

		const updateBackground = () => {
			let ancestor = node.parentElement;
			let inheritedColor = '';

			while ( ancestor ) {
				const bg = win.getComputedStyle( ancestor ).backgroundColor;
				if ( isOpaqueColor( bg ) ) {
					inheritedColor = bg;
					break;
				}
				ancestor = ancestor.parentElement;
			}

			if ( inheritedColor ) {
				node.style.setProperty( INHERITED_BG_PROPERTY, inheritedColor );
			} else {
				node.style.removeProperty( INHERITED_BG_PROPERTY );
			}
		};

		updateBackground();

		const observer = new win.MutationObserver( updateBackground );
		let ancestor = node.parentElement;
		while ( ancestor ) {
			observer.observe( ancestor, {
				attributes: true,
				attributeFilter: [ 'style', 'class' ],
			} );
			ancestor = ancestor.parentElement;
		}

		return () => {
			observer.disconnect();
			node.style.removeProperty( INHERITED_BG_PROPERTY );
		};
	}, [] );
}
