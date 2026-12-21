import { useEvent, useMergeRefs, useRefEffect } from '@wordpress/compose';
import { createPortal, forwardRef, useRef, useState } from '@wordpress/element';
import { Stack } from '../stack';
import { VisuallyHidden } from '../visually-hidden';
import type { ListProps, RootProps } from './types';
import styles from './style.module.css';

const LIST_SELECTOR = '[data-wp-ui-notice-list]';
const CONTENT_BOUNDARY = `.${ styles.notice }, .${ styles.actions }, ${ LIST_SELECTOR }`;
const HIDDEN_CONTENT = '[hidden], [aria-hidden="true"]';
// Elements that start a new line with default styles. Text alone would join
// the words on either side, such as `Retry<br>later`.
const LINE_BREAKING =
	'address, article, aside, blockquote, br, caption, dd, details, div, dl, dt, fieldset, figcaption, figure, footer, form, h1, h2, h3, h4, h5, h6, header, hgroup, hr, legend, li, main, menu, nav, ol, p, pre, search, section, summary, table, td, th, tr, ul';

type Announcement = {
	id: number;
	message: string;
	politeness: NonNullable< RootProps[ 'politeness' ] >;
};

function getComposedParent( element: Element ): Element | null {
	const ShadowRoot = element.ownerDocument.defaultView?.ShadowRoot;
	return (
		element.assignedSlot ??
		element.parentElement ??
		( ShadowRoot && element.parentNode instanceof ShadowRoot
			? element.parentNode.host
			: null )
	);
}

function isHidden( element: Element, root: Element ) {
	for (
		let current: Element | null = element;
		current;
		current = current.parentElement
	) {
		if ( current.matches( HIDDEN_CONTENT ) ) {
			return true;
		}
		if ( current === root ) {
			break;
		}
	}
	return false;
}

// Best-effort fallback for notices without `spokenMessage`. Keep it limited to
// plain text and default HTML structure, such as the line breaks below. Content
// this can't read correctly should set `spokenMessage`, so don't add CSS or
// layout handling here.
function readMessage( root: HTMLElement ) {
	function readText( kind: 'title' | 'description' ) {
		return Array.from(
			root.querySelectorAll< HTMLElement >( `.${ styles[ kind ] }` )
		)
			.filter(
				( element ) =>
					element.closest( CONTENT_BOUNDARY ) === root &&
					! isHidden( element, root )
			)
			.map( ( element ) => {
				let text = '';
				let needsSpace = false;
				function read( node: Node ) {
					if ( node.nodeType === Node.TEXT_NODE ) {
						const value = node.textContent ?? '';
						if ( ! value ) {
							return;
						}
						// Keep words apart across line breaks and block elements.
						if (
							needsSpace &&
							/\S$/.test( text ) &&
							/^\S/.test( value )
						) {
							text += ' ';
						}
						needsSpace = false;
						text += value;
						return;
					}
					if (
						node.nodeType !== Node.ELEMENT_NODE ||
						( node as Element ).matches( HIDDEN_CONTENT )
					) {
						return;
					}
					const breaksLine = ( node as Element ).matches(
						LINE_BREAKING
					);
					needsSpace ||= breaksLine;
					node.childNodes.forEach( read );
					needsSpace ||= breaksLine;
				}
				element.childNodes.forEach( read );
				return text.trim();
			} )
			.filter( Boolean )
			.join( ' ' );
	}
	const title = readText( 'title' );
	return [ title, readText( 'description' ) ]
		.filter( Boolean )
		.join( /\p{Sentence_Terminal}$/u.test( title ) ? ' ' : '. ' );
}

/**
 * Stacks notices and announces their added or changed messages. Mount the list
 * before adding notices. Initial notices are silent. Removing a notice does not
 * announce it. Set `politeness="off"` on notices that receive focus to avoid
 * duplicate announcements.
 */
export const List = forwardRef< HTMLDivElement, ListProps >(
	function NoticeList( { children, liveRegionContainer, ...props }, ref ) {
		const [ announcements, setAnnouncements ] = useState(
			new Map< HTMLElement, Announcement >()
		);
		const refreshRef = useRef< () => void >( undefined );
		const getNoticeVisibility = useEvent(
			( notice: HTMLElement, list: HTMLElement ) => {
				if ( ! liveRegionContainer ) {
					return isHidden( notice, list ) ? 'hidden' : 'visible';
				}
				// Explicit messages can announce outside an aria-hidden background.
				// Text derived from a notice must still be accessible in the list.
				const selector =
					notice.dataset.wpUiNoticeSpokenMessage === undefined
						? HIDDEN_CONTENT
						: '[hidden]';
				for (
					let current: Element | null = notice;
					current;
					current = getComposedParent( current )
				) {
					if ( current.matches( selector ) ) {
						return current !== list && list.contains( current )
							? 'hidden'
							: 'list-hidden';
					}
				}
				return 'visible';
			}
		);
		const observerRef = useRefEffect< HTMLDivElement >(
			( element ) => {
				let nextId = 0;
				let previous = new Map< HTMLElement, Announcement >();
				const readNotices = () => {
					const current = new Map<
						HTMLElement,
						Announcement & { listHidden: boolean }
					>();
					for ( const notice of element.querySelectorAll< HTMLElement >(
						`.${ styles.notice }`
					) ) {
						if ( notice.closest( LIST_SELECTOR ) !== element ) {
							continue;
						}
						const visibility = getNoticeVisibility(
							notice,
							element
						);
						if ( visibility === 'hidden' ) {
							continue;
						}
						// Keep the message in the comparison while its list is hidden.
						// Revealing the list alone must not replay it.
						current.set( notice, {
							id: previous.get( notice )?.id ?? nextId++,
							message:
								notice.dataset.wpUiNoticeSpokenMessage ??
								readMessage( notice ),
							politeness: notice.dataset
								.wpUiNoticePoliteness as Announcement[ 'politeness' ],
							listHidden: visibility === 'list-hidden',
						} );
					}
					return current;
				};
				// Establish initial content without populating the live regions.
				previous = readNotices();
				setAnnouncements( ( existing ) =>
					existing.size ? new Map() : existing
				);
				// Descendant components can change their own text without re-rendering
				// Notice.Root. Observe message props and content in the same DOM batch.
				const refresh = () => {
					const current = readNotices();
					const changed = new Map< HTMLElement, Announcement >();
					for ( const [ notice, announcement ] of current ) {
						const before = previous.get( notice );
						if (
							announcement.message &&
							! announcement.listHidden &&
							announcement.politeness !== 'off' &&
							( announcement.message !== before?.message ||
								announcement.politeness !== before?.politeness )
						) {
							changed.set( notice, announcement );
						}
					}
					previous = current;
					setAnnouncements( ( existing ) => {
						const next = new Map( existing );
						for ( const notice of existing.keys() ) {
							const announcement = current.get( notice );
							if (
								! announcement?.message ||
								announcement.listHidden ||
								announcement.politeness === 'off'
							) {
								next.delete( notice );
							}
						}
						for ( const [ notice, announcement ] of changed ) {
							next.set( notice, announcement );
						}
						return changed.size || next.size !== existing.size
							? next
							: existing;
					} );
				};
				refreshRef.current = refresh;
				const observer = new MutationObserver( refresh );
				observer.observe( element, {
					childList: true,
					characterData: true,
					subtree: true,
					attributeFilter: [
						'hidden',
						'aria-hidden',
						'data-wp-ui-notice-politeness',
						'data-wp-ui-notice-spoken-message',
					],
				} );
				return () => {
					observer.disconnect();
					refreshRef.current = undefined;
				};
			},
			[ getNoticeVisibility ]
		);
		const ancestorRef = useRefEffect< HTMLElement >( ( list ) => {
			const observer = new MutationObserver( () =>
				refreshRef.current?.()
			);
			for (
				let parent = getComposedParent( list );
				parent;
				parent = getComposedParent( parent )
			) {
				observer.observe( parent, {
					attributeFilter: [ 'hidden', 'aria-hidden' ],
				} );
			}
			return () => observer.disconnect();
		}, [] );
		const mergedRef = useMergeRefs( [
			ref,
			observerRef,
			liveRegionContainer ? ancestorRef : null,
		] );

		const liveRegions = (
			// Modals can leave explicit aria-live content visible to assistive
			// technology. Some modals only check the container, and others skip
			// aria-live="off", so both the container and each region declare it.
			// Each region's value matches the implicit value of its role.
			<VisuallyHidden
				aria-live={ liveRegionContainer ? 'off' : undefined }
			>
				{ ( [ 'polite', 'assertive' ] as const ).map(
					( politeness ) => (
						<div
							key={ politeness }
							role={
								politeness === 'polite' ? 'status' : 'alert'
							}
							aria-live={
								liveRegionContainer ? politeness : undefined
							}
							aria-atomic={ false }
							aria-relevant="additions text"
						>
							{ Array.from(
								announcements.values(),
								( announcement ) =>
									announcement.politeness === politeness ? (
										<div
											key={ announcement.id }
											aria-atomic="true"
										>
											{ announcement.message }
										</div>
									) : null
							) }
						</div>
					)
				) }
			</VisuallyHidden>
		);

		return (
			<Stack
				ref={ mergedRef }
				direction="column"
				gap="sm"
				{ ...props }
				data-wp-ui-notice-list=""
			>
				<>{ children }</>
				{ liveRegionContainer
					? createPortal( liveRegions, liveRegionContainer )
					: liveRegions }
			</Stack>
		);
	}
);
