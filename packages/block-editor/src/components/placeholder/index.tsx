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
import { adoptAdminStyles } from './adopt-admin-styles';

type PlaceholderProps = ComponentProps< typeof WCPlaceholder >;

const CONTEXT_KEYS = [
	'Tab',
	'ArrowUp',
	'ArrowDown',
	'ArrowLeft',
	'ArrowRight',
];

function focusFirstTabbable( context: Element ) {
	focus.tabbable.find( context )[ 0 ]?.focus();
}

// The text belongs to the field, not to the selected block.
function keepInTextField( event: Event ) {
	if ( isTextField( event.composedPath()[ 0 ] as Element ) ) {
		event.stopPropagation();
	}
}

/**
 * Placeholder for use in blocks. It renders in shadow DOM with the styles of
 * the admin page, so styles for the content don't apply to it. To the keyboard
 * it is a single stop: Enter or Space moves focus inside, and Escape moves it
 * back.
 *
 * @param props           Component props.
 * @param props.className Class name for the placeholder.
 */
export default function Placeholder( {
	className,
	...props
}: PlaceholderProps ) {
	const [ shadowRoot, setShadowRoot ] = useState< ShadowRoot >();
	const stopRef = useRef< HTMLButtonElement >( null );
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
				stopRef.current?.focus();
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

	// The block moved focus to the stop before there was anything to enter.
	const focusOnMountRef = useRefEffect< HTMLDivElement >( ( node ) => {
		if ( node.ownerDocument.activeElement === stopRef.current ) {
			focusFirstTabbable( node );
		}
	}, [] );

	const contentRefs = useMergeRefs( [
		contentRef,
		useConstrainedTabbing(),
		focusOnMountRef,
	] );

	return (
		<div className={ clsx( 'block-editor-placeholder', className ) }>
			<button
				ref={ stopRef }
				type="button"
				className="block-editor-placeholder__stop"
				aria-label={ name }
				aria-haspopup="dialog"
				onClick={ () => focusFirstTabbable( contentRef.current! ) }
			/>
			<div ref={ hostRef } className="block-editor-placeholder__host">
				{ shadowRoot &&
					createPortal(
						<div
							ref={ contentRefs }
							role="dialog"
							aria-label={ name }
							className="block-editor-placeholder__content"
						>
							<WCPlaceholder
								className={ className }
								{ ...props }
							/>
						</div>,
						shadowRoot
					) }
			</div>
		</div>
	);
}
