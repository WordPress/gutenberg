import clsx from 'clsx';
import type { ComponentProps } from 'react';
import {
	Placeholder as WCPlaceholder,
	__experimentalStyleProvider as StyleProvider,
} from '@wordpress/components';
import {
	useConstrainedTabbing,
	useMergeRefs,
	useRefEffect,
} from '@wordpress/compose';
import { useSelect } from '@wordpress/data';
import { focus, isTextField } from '@wordpress/dom';
import { createPortal, useRef, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { isKeyboardEvent, withIgnoreIMEEvents } from '@wordpress/keycodes';
import { store as blockEditorStore } from '../../store';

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

function IsolatedPlaceholder( {
	uiStyles,
	className,
	...props
}: PlaceholderProps & { uiStyles: string } ) {
	const [ shadowRoot, setShadowRoot ] = useState< ShadowRoot >();
	const [ isStyled, setIsStyled ] = useState( false );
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
		let isMounted = true;
		const root = host.shadowRoot ?? host.attachShadow( { mode: 'open' } );
		root.innerHTML = uiStyles;
		setShadowRoot( root );
		Promise.all(
			Array.from(
				root.querySelectorAll( 'link' ),
				( link ) =>
					new Promise( ( resolve ) => {
						link.addEventListener( 'load', resolve );
						link.addEventListener( 'error', resolve );
					} )
			)
		).then( () => {
			if ( isMounted ) {
				setIsStyled( true );
			}
		} );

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
			isMounted = false;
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
						<StyleProvider document={ shadowRoot }>
							<div
								ref={ contentRefs }
								role="dialog"
								aria-label={ name }
								className="block-editor-placeholder__content"
								// Takes focus and keys before the styles load.
								style={ { opacity: isStyled ? 1 : 0 } }
							>
								<WCPlaceholder
									className={ className }
									{ ...props }
								/>
							</div>
						</StyleProvider>,
						shadowRoot
					) }
			</div>
		</div>
	);
}

/**
 * Placeholder for use in blocks. It renders in shadow DOM with the editor UI
 * styles, so theme styles don't apply to it. To the keyboard it is a single
 * stop: Enter or Space moves focus inside, and Escape moves it back.
 *
 * Without UI styles in the editor settings, it renders like the `Placeholder`
 * of `@wordpress/components`.
 *
 * @param props Component props.
 */
export default function Placeholder( props: PlaceholderProps ) {
	const uiStyles = useSelect(
		( select ) =>
			select( blockEditorStore ).getSettings().__unstableResolvedAssets
				?.uiStyles,
		[]
	);

	if ( ! uiStyles ) {
		return <WCPlaceholder { ...props } />;
	}

	return <IsolatedPlaceholder { ...props } uiStyles={ uiStyles } />;
}
