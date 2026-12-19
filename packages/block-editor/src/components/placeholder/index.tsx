import clsx from 'clsx';
import type { ComponentProps } from 'react';
import { Placeholder as WCPlaceholder } from '@wordpress/components';
import {
	useConstrainedTabbing,
	useMergeRefs,
	useRefEffect,
} from '@wordpress/compose';
import { focus, isTextField } from '@wordpress/dom';
import { createPortal, useRef, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { isKeyboardEvent, withIgnoreIMEEvents } from '@wordpress/keycodes';
import { useBlockEditContext } from '../block-edit/context';
import { useBlockElementRef } from '../block-list/use-block-props/use-block-refs';
import { adoptAdminStyles } from './adopt-admin-styles';

type PlaceholderProps = ComponentProps< typeof WCPlaceholder >;

// The keys that move focus from the block into the placeholder.
const ENTER_KEYS = [ 'Enter', ' ', 'F2' ];

const CONTEXT_KEYS = [
	'Tab',
	'ArrowUp',
	'ArrowDown',
	'ArrowLeft',
	'ArrowRight',
];

function focusFirstTabbable( context: Element ) {
	const [ first ] = focus.tabbable.find( context );
	first?.focus();
	return !! first;
}

// The text belongs to the field, not to the selected block.
function keepInTextField( event: Event ) {
	if ( isTextField( event.composedPath()[ 0 ] as Element ) ) {
		event.stopPropagation();
	}
}

/**
 * Placeholder for use in blocks. It renders in shadow DOM with the styles of
 * the admin page, so styles for the content don't apply to it. Enter, Space or
 * F2 on the block moves focus inside, and Escape moves it back to the block.
 *
 * @param props           Component props.
 * @param props.className Class name for the placeholder.
 * @param props.style     Styles for the box, such as the size and border of
 *                        the image it stands in for.
 */
export default function Placeholder( {
	className,
	style,
	...props
}: PlaceholderProps ) {
	const [ shadowRoot, setShadowRoot ] = useState< ShadowRoot >();
	const blockRef = useRef< HTMLElement >( null );
	const contentRef = useRef< HTMLDivElement >( null );
	const { label } = props;
	const name = label
		? sprintf(
				/* translators: %s: What the placeholder is for, e.g. "Table". */
				__( 'Placeholder: %s' ),
				label
			)
		: __( 'Placeholder' );

	const hostRef = useRefEffect< HTMLDivElement >( ( host ) => {
		let root = host.shadowRoot;
		if ( ! root ) {
			root = host.attachShadow( { mode: 'open' } );
			adoptAdminStyles( root );
		}
		setShadowRoot( root );

		// Listen on the host, so that the components inside handle events first.
		const onKeyDown = withIgnoreIMEEvents( ( event: KeyboardEvent ) => {
			if ( event.defaultPrevented ) {
				return;
			}

			if ( event.key === 'Escape' ) {
				event.preventDefault();
				blockRef.current?.focus();
			} else if ( CONTEXT_KEYS.includes( event.key ) ) {
				// Writing flow must not move focus out of the placeholder.
				event.stopPropagation();
			} else if ( isKeyboardEvent.primary( event, 'a' ) ) {
				keepInTextField( event );
			}
		} );

		host.addEventListener( 'keydown', onKeyDown );
		host.addEventListener( 'copy', keepInTextField );
		host.addEventListener( 'cut', keepInTextField );
		host.addEventListener( 'paste', keepInTextField );

		return () => {
			host.removeEventListener( 'keydown', onKeyDown );
			host.removeEventListener( 'copy', keepInTextField );
			host.removeEventListener( 'cut', keepInTextField );
			host.removeEventListener( 'paste', keepInTextField );
		};
	}, [] );

	const enterRef = useRefEffect< HTMLElement >( ( block ) => {
		function onKeyDown( event: KeyboardEvent ) {
			if (
				! event.defaultPrevented &&
				event.target === block &&
				ENTER_KEYS.includes( event.key ) &&
				// With nothing to focus, Enter keeps adding a block after.
				focusFirstTabbable( contentRef.current! )
			) {
				event.preventDefault();
			}
		}

		block.addEventListener( 'keydown', onKeyDown );
		return () => block.removeEventListener( 'keydown', onKeyDown );
	}, [] );

	const { clientId, isSelected } = useBlockEditContext();
	// Outside a block, no element matches the undefined client ID.
	useBlockElementRef(
		clientId as string,
		useMergeRefs( [ blockRef, enterRef ] )
	);

	// The block took focus before there was anything to enter.
	const focusOnMountRef = useRefEffect< HTMLDivElement >( ( node ) => {
		if ( node.ownerDocument.activeElement === blockRef.current ) {
			focusFirstTabbable( node );
		}
	}, [] );

	const contentRefs = useMergeRefs( [
		contentRef,
		useConstrainedTabbing(),
		focusOnMountRef,
	] );

	return (
		<div
			ref={ hostRef }
			className={ clsx(
				'block-editor-placeholder',
				// Styles of blocks and themes target the box by this class.
				'components-placeholder',
				className,
				{ 'has-illustration': props.withIllustration }
			) }
			style={ style }
		>
			{ shadowRoot &&
				createPortal(
					<div
						ref={ contentRefs }
						role="group"
						aria-label={ name }
						// Styles of the placeholder depend on the block's selection.
						className={ clsx( 'block-editor-placeholder__content', {
							'is-selected': isSelected,
						} ) }
					>
						<WCPlaceholder className={ className } { ...props } />
					</div>,
					shadowRoot
				) }
		</div>
	);
}
