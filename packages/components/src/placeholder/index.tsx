import clsx from 'clsx';
import type * as React from 'react';
import {
	useMergeRefs,
	useRefEffect,
	useResizeObserver,
} from '@wordpress/compose';
import { SVG, Path } from '@wordpress/primitives';
import { speak } from '@wordpress/a11y';
import Icon from '../icon';
import type { PlaceholderProps } from './types';
import type { WordPressComponentProps } from '../context';

const PlaceholderIllustration = (
	<SVG
		className="components-placeholder__illustration"
		fill="none"
		xmlns="http://www.w3.org/2000/svg"
		viewBox="0 0 60 60"
		preserveAspectRatio="none"
	>
		<Path vectorEffect="non-scaling-stroke" d="M60 60 0 0" />
	</SVG>
);

/**
 * Renders a placeholder. Normally used by blocks to render their empty state.
 *
 * ```jsx
 * import { Placeholder } from '@wordpress/components';
 * import { more } from '@wordpress/icons';
 *
 * const MyPlaceholder = () => <Placeholder icon={ more } label="Placeholder" />;
 * ```
 */
export function Placeholder(
	props: WordPressComponentProps< PlaceholderProps, 'div', false > & {
		ref?: React.Ref< HTMLDivElement >;
	}
) {
	const {
		icon,
		children,
		label,
		instructions,
		className,
		notices,
		preview,
		isColumnLayout,
		withIllustration,
		ref,
		...additionalProps
	} = props;
	const [ resizeListener, { width } ] = useResizeObserver();

	// Since `useResizeObserver` will report a width of `null` until after the
	// first render, avoid applying any modifier classes until width is known.
	let modifierClassNames;
	if ( typeof width === 'number' ) {
		modifierClassNames = {
			'is-large': width >= 480,
			'is-medium': width >= 160 && width < 480,
			'is-small': width < 160,
		};
	}

	const classes = clsx(
		'components-placeholder',
		className,
		modifierClassNames,
		withIllustration ? 'has-illustration' : null
	);

	const fieldsetClasses = clsx( 'components-placeholder__fieldset', {
		'is-column-layout': isColumnLayout,
	} );

	// Announce the instructions once, when focus first reaches the placeholder.
	// Announcing them on mount would interrupt other messages, and several
	// placeholders could speak at once.
	const announceRef = useRefEffect< HTMLDivElement >(
		( node ) => {
			if ( ! instructions ) {
				return;
			}

			// A placeholder may have nothing focusable inside. In that case,
			// focus lands on its container, such as the block wrapper.
			const container =
				node.parentElement?.closest( '[tabindex]' ) ?? node;

			const announceIfFocused = () => {
				const { activeElement } = node.ownerDocument;
				if (
					activeElement !== container &&
					! node.contains( activeElement )
				) {
					return;
				}
				container.removeEventListener( 'focusin', announceIfFocused );
				speak( instructions );
			};

			container.addEventListener( 'focusin', announceIfFocused );
			announceIfFocused();

			return () =>
				container.removeEventListener( 'focusin', announceIfFocused );
		},
		[ instructions ]
	);
	const mergedRef = useMergeRefs( [ ref, announceRef ] );

	return (
		<div { ...additionalProps } ref={ mergedRef } className={ classes }>
			{ withIllustration ? PlaceholderIllustration : null }
			{ resizeListener }
			{ notices }
			{ preview && (
				<div className="components-placeholder__preview">
					{ preview }
				</div>
			) }
			<div className="components-placeholder__label">
				<Icon icon={ icon } />
				{ label }
			</div>
			{ !! instructions && (
				<div className="components-placeholder__instructions">
					{ instructions }
				</div>
			) }
			<div className={ fieldsetClasses }>{ children }</div>
		</div>
	);
}

export default Placeholder;
