import { useRef } from 'preact/hooks';
import type { RefObject } from 'preact';
import { directive, isDefaultDirectiveSuffix } from '../hooks';
import { isPlainObject, useLayoutEffect, warn } from '../utils';
import { PENDING_GETTER } from '../proxies/state';
import { warnUniqueIdNotSupported } from './utils/warnings';
import { emptyHTML, isDangerousHTML, getDangerousHTML } from '../html';
import { ownsHtmlContent } from '../vdom';

/**
 * Checks whether a value is `{ wpServerHtml: true }`, the server's
 * representation of a trusted HTML token in the page's data.
 *
 * @param value Value to check.
 *
 * @return Whether the value is the server token representation.
 */
const isServerHTMLRepresentation = ( value: unknown ): boolean =>
	isPlainObject( value ) && value.wpServerHtml === true;

// data-wp-html — Inner HTML binding for explicitly trusted content.
directive(
	'html',
	( { directives: { html: htmlEntries }, element, evaluate } ) => {
		// Default entry; unsupported variants retain their original props.
		const entry = htmlEntries.find( isDefaultDirectiveSuffix );
		// Serialized HTML last applied or rejected; non-token values reset it
		// to empty HTML so returning tokens are applied again after a removal.
		const lastAppliedKey = useRef< string | undefined >( undefined );
		// Fixed at the first render. Preact writes only when creating the node;
		// all later writes, including navigation updates, belong to the effect.
		const preactHtml = useRef< {
			/** Empty HTML or the preserved fallback applied only at creation. */
			__html: string;
		} >();
		// Evaluated value, or undefined when evaluation or its function throws.
		let result;

		if ( ! entry ) {
			if ( globalThis.SCRIPT_DEBUG ) {
				warn(
					'The usage of data-wp-html--suffix is not supported. Please use data-wp-html instead.'
				);
			}
		} else if ( entry.uniqueId ) {
			if ( globalThis.SCRIPT_DEBUG ) {
				warnUniqueIdNotSupported( 'html', entry.uniqueId );
			}
		} else {
			try {
				result = evaluate( entry );
				if ( typeof result === 'function' ) {
					result = result();
				}
			} catch {
				// An unavailable getter or function is a silent empty value.
				result = undefined;
			}
		}

		// Only supported default entries own the element's content.
		const active = !! entry && ownsHtmlContent( entry );
		// Pending values and the server token representation keep content as-is.
		const serverHTMLRepresentation = isServerHTMLRepresentation( result );
		const preserveContent =
			result === PENDING_GETTER || serverHTMLRepresentation;
		// Tokens alone authorize non-empty HTML at the DOM boundary.
		const trusted = isDangerousHTML( result );
		// Current token payload or the policy-free removal value.
		const resolvedValue = trusted ? getDangerousHTML( result ) : emptyHTML;

		// Hydration never writes Preact's __html. Apply the current value only
		// after commit, adopting exactly matching unwritten server nodes.
		useLayoutEffect( () => {
			if ( ! active ) {
				return;
			}
			if ( preserveContent ) {
				// Content kept for the server representation may differ from
				// what was last applied, so the next token is compared with the
				// DOM, as at hydration.
				if ( serverHTMLRepresentation ) {
					lastAppliedKey.current = undefined;
				}
				return;
			}
			if ( ! trusted && result !== null && result !== undefined ) {
				warn(
					'data-wp-html: the value is not trusted HTML. Use asDangerousHTML() to explicitly trust the markup.'
				);
			}
			const key = String( resolvedValue );
			if ( lastAppliedKey.current === key ) {
				return;
			}
			const node = ( element.ref as RefObject< HTMLElement > ).current!;
			if (
				lastAppliedKey.current === undefined &&
				node.innerHTML === key
			) {
				lastAppliedKey.current = key;
				return;
			}
			try {
				// DOM typings do not yet accept native TrustedHTML values.
				node.innerHTML = resolvedValue as unknown as string;
			} catch ( error ) {
				// A rejected token empties the element using the policy-free empty
				// TrustedHTML value. Do not retry until the value changes.
				node.innerHTML = emptyHTML as unknown as string;
				if ( globalThis.SCRIPT_DEBUG ) {
					warn(
						`data-wp-html: the browser rejected this HTML value, so the element was emptied. ${ error }`
					);
				}
			}
			lastAppliedKey.current = key;
		}, [
			result,
			active,
			preserveContent,
			serverHTMLRepresentation,
			trusted,
			resolvedValue,
			element.ref,
		] );

		if ( active ) {
			preactHtml.current ??=
				preserveContent && element.props.dangerouslySetInnerHTML?.__html
					? element.props.dangerouslySetInnerHTML
					: { __html: emptyHTML as unknown as string };
			element.props.dangerouslySetInnerHTML = preactHtml.current;
			element.props.children = undefined;
		}
	}
);
