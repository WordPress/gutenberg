import type { PropsWithChildren } from 'react';
import { privateApis as componentsPrivateApis } from '@wordpress/components';
import { useContext, useLayoutEffect, useState } from '@wordpress/element';
import { unlock } from '../../lock-unlock';

const { ColorPreviewContext } = unlock( componentsPrivateApis );
const canvasSelector =
	'iframe[name="editor-canvas"], .editor-styles-wrapper.block-editor-writing-flow';
const styleBookSelector = 'iframe[name="style-book-canvas"]:not(.is-button)';
const stylesheetSelector = 'style, link[rel="stylesheet"]';

function isStylesheetMutation( mutation: MutationRecord ) {
	const target =
		mutation.type === 'characterData'
			? mutation.target.parentElement
			: mutation.target;
	return (
		( target?.nodeType === Node.ELEMENT_NODE &&
			( target as Element ).matches( stylesheetSelector ) ) ||
		[ ...mutation.addedNodes, ...mutation.removedNodes ].some(
			( node ) =>
				node.nodeType === node.ELEMENT_NODE &&
				( node as Element ).matches( stylesheetSelector )
		)
	);
}

function ObserveCanvasColors( { children }: PropsWithChildren ) {
	const [ source, setSource ] = useState< { scope: Element } | null >( null );

	useLayoutEffect( () => {
		let canvas: Element | null = null;
		let detach = () => {};
		const colorScheme = window.matchMedia?.(
			'(prefers-color-scheme: dark)'
		);

		const connect = () => {
			detach();
			detach = () => {};
			const editorCanvases = document.querySelectorAll( canvasSelector );
			const canvases = editorCanvases.length
				? editorCanvases
				: document.querySelectorAll( styleBookSelector );
			// A document with multiple editors has no single preview scope.
			canvas = canvases.length === 1 ? canvases[ 0 ] : null;
			const scope =
				canvas instanceof HTMLIFrameElement
					? canvas.contentDocument?.body
					: canvas;
			const ownerDocument = scope?.ownerDocument;

			if ( ! scope || ! ownerDocument ) {
				setSource( null );
				return;
			}

			const refresh = () => setSource( { scope } );
			const styles = new MutationObserver( ( mutations ) => {
				if ( ! scope.isConnected ) {
					connect();
				} else if ( mutations.some( isStylesheetMutation ) ) {
					refresh();
				}
			} );
			styles.observe( ownerDocument.documentElement, {
				childList: true,
				characterData: true,
				subtree: true,
			} );
			const onStylesheetLoad = ( { target }: Event ) => {
				if (
					( target as Element | null )?.matches?.(
						stylesheetSelector
					)
				) {
					refresh();
				}
			};
			ownerDocument.addEventListener( 'load', onStylesheetLoad, true );
			colorScheme?.addEventListener( 'change', refresh );
			refresh();

			detach = () => {
				styles.disconnect();
				ownerDocument.removeEventListener(
					'load',
					onStylesheetLoad,
					true
				);
				colorScheme?.removeEventListener( 'change', refresh );
			};
		};

		const previewSelector = `${ canvasSelector }, ${ styleBookSelector }`;
		const canvases = new MutationObserver( ( mutations ) => {
			if (
				! canvas?.isConnected ||
				mutations.some( ( { addedNodes } ) =>
					[ ...addedNodes ].some(
						( node ) =>
							node instanceof Element &&
							( node.matches( previewSelector ) ||
								node.querySelector( previewSelector ) )
					)
				)
			) {
				connect();
			}
		} );
		const onLoad = ( event: Event ) => {
			if (
				event.target === canvas &&
				canvas instanceof HTMLIFrameElement
			) {
				connect();
			}
		};
		canvases.observe( document.body, { childList: true, subtree: true } );
		document.addEventListener( 'load', onLoad, true );
		connect();

		return () => {
			detach();
			canvases.disconnect();
			document.removeEventListener( 'load', onLoad, true );
		};
	}, [] );

	return (
		<ColorPreviewContext.Provider value={ source }>
			{ children }
		</ColorPreviewContext.Provider>
	);
}

// Block Editor and Components can be loaded from different releases.
export default ColorPreviewContext
	? function CanvasColorPreviewProvider( { children }: PropsWithChildren ) {
			const parent = useContext( ColorPreviewContext );
			return parent === undefined ? (
				<ObserveCanvasColors>{ children }</ObserveCanvasColors>
			) : (
				children
			);
		}
	: function CanvasColorPreviewFallback( { children }: PropsWithChildren ) {
			return children;
		};
