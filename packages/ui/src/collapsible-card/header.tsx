import { mergeProps, useRender } from '@base-ui/react';
import clsx from 'clsx';
import { useIsomorphicLayoutEffect } from '@wordpress/compose';
import {
	forwardRef,
	useCallback,
	useMemo,
	useRef,
	useState,
} from '@wordpress/element';
import { chevronDown } from '@wordpress/icons';
import * as Card from '../card';
import * as Collapsible from '../collapsible';
import { Icon } from '../icon';
import styles from './style.module.scss';
import defenseStyles from '../utils/css/global-css-defense.module.css';
import { HeaderDescriptionIdContext } from './context';
import type { HeaderProps } from './types';

/**
 * The header of a collapsible card. Always visible, and acts as the
 * toggle trigger — clicking anywhere on it expands or collapses the
 * card's content.
 *
 * Defaults to a `<div>` wrapper around the trigger. Since the right heading
 * level depends on the surrounding document outline, the consumer is
 * expected to opt in to heading semantics. Pass `role="heading"` and
 * `aria-level` (e.g. `role="heading" aria-level={ 2 }`) to expose the
 * wrapper as a heading around the trigger, following the W3C APG accordion
 * pattern (heading wraps button). Avoid rendering the wrapper as a native
 * `<h1>`–`<h6>` element: the trigger is a `<div>`, which a native heading
 * can't contain.
 *
 * The trigger is a button. Its text content is the button's accessible
 * name, and any `CollapsibleCard.HeaderDescription` is its accessible
 * description. As a result:
 *
 * - Don't place interactive elements (links, buttons, inputs) in the header.
 *   A button can't contain them, and stopping event propagation doesn't
 *   change that.
 * - Don't place rich content (headings, lists, paragraphs) in the header.
 *   A button's children are presentational, so assistive technologies may
 *   not convey their structure.
 * - Keep it short. When the header receives focus, a screen reader may
 *   announce both its name and its description.
 *
 * Use the header to say what the section is, and optionally what state it is
 * in or what it is for.
 * Place everything else, including links and full-bleed media, in
 * `CollapsibleCard.Content`.
 */
export const Header = forwardRef< HTMLDivElement, HeaderProps >(
	function CollapsibleCardHeader(
		{
			children,
			className,
			render,
			'aria-describedby': ariaDescribedByProp,
			...restProps
		},
		ref
	) {
		const [ descriptionIds, setDescriptionIds ] = useState< string[] >(
			[]
		);
		const [ orderedDescriptionIds, setOrderedDescriptionIds ] = useState<
			string[]
		>( [] );
		const headerContentRef = useRef< HTMLDivElement >( null );

		const registerDescriptionId = useCallback( ( id: string ) => {
			setDescriptionIds( ( currentDescriptionIds ) => {
				if ( currentDescriptionIds.includes( id ) ) {
					return currentDescriptionIds;
				}

				return [ ...currentDescriptionIds, id ];
			} );

			return () => {
				setDescriptionIds( ( currentDescriptionIds ) =>
					currentDescriptionIds.filter(
						( descriptionId ) => descriptionId !== id
					)
				);
			};
		}, [] );

		const contextValue = useMemo(
			() => ( { registerDescriptionId } ),
			[ registerDescriptionId ]
		);

		useIsomorphicLayoutEffect( () => {
			const registeredDescriptionIds = new Set( descriptionIds );
			const nextDescriptionIds = Array.from(
				headerContentRef.current?.querySelectorAll( '[id]' ) ?? []
			)
				.map( ( element ) => element.id )
				.filter( ( id ) => registeredDescriptionIds.has( id ) );

			setOrderedDescriptionIds( ( currentDescriptionIds ) => {
				if (
					currentDescriptionIds.length ===
						nextDescriptionIds.length &&
					currentDescriptionIds.every(
						( id, index ) => id === nextDescriptionIds[ index ]
					)
				) {
					return currentDescriptionIds;
				}

				return nextDescriptionIds;
			} );
		} );

		const ariaDescribedBy =
			Array.from(
				new Set( [
					...( ariaDescribedByProp
						?.split( /\s+/ )
						.filter( Boolean ) ?? [] ),
					...orderedDescriptionIds,
				] )
			).join( ' ' ) || undefined;

		return useRender( {
			defaultTagName: 'div',
			render,
			ref,
			props: mergeProps< 'div' >( restProps, {
				className: clsx(
					defenseStyles.heading,
					styles[ 'heading-wrapper' ],
					className
				),
				children: (
					<HeaderDescriptionIdContext.Provider value={ contextValue }>
						<Collapsible.Trigger
							className={ styles.header }
							render={ <Card.Header /> }
							nativeButton={ false }
							aria-describedby={ ariaDescribedBy }
						>
							<div
								ref={ headerContentRef }
								className={ styles[ 'header-content' ] }
							>
								{ children }
							</div>
							<div
								className={ clsx(
									styles[ 'header-trigger-positioner' ]
								) }
							>
								<div
									className={ clsx(
										styles[ 'header-trigger-wrapper' ],
										defenseStyles.div
									) }
								>
									<Icon
										icon={ chevronDown }
										className={ styles[ 'header-trigger' ] }
									/>
								</div>
							</div>
						</Collapsible.Trigger>
					</HeaderDescriptionIdContext.Provider>
				),
			} ),
		} );
	}
);
