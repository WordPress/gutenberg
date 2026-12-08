import type { Decorator } from '@storybook/react-vite';
import type { RefObject } from 'react';
import { addFilter, removeFilter } from '@wordpress/hooks';
import { useEffect, useRef, useState } from '@wordpress/element';
import CONFIG from '../package-styles/config';
import { useSharedStyle } from './utils/use-shared-style';

export const WithRTL: Decorator = ( Story, context ) => {
	const [ rerenderKey, setRerenderKey ] = useState( 0 );
	const ref = useRef< HTMLDivElement >( undefined );

	useEffect( () => {
		// Override the return value of i18n.isRTL()
		addFilter(
			'i18n.gettext_with_context',
			'storybook',
			( translation, text, _context ) => {
				if ( text === 'ltr' && _context === 'text direction' ) {
					return context.globals.direction;
				}
				return translation;
			}
		);

		ref.current!.ownerDocument.documentElement.setAttribute(
			'dir',
			context.globals.direction
		);

		setRerenderKey( ( prevValue ) => prevValue + 1 );

		return ( () =>
			removeFilter(
				'i18n.gettext_with_context',
				'storybook'
			) ) as () => void;
	}, [ context.globals.direction ] );

	const stylesToUse: string[] = [];

	CONFIG.forEach( ( item ) => {
		if ( item.componentIdMatcher.test( context.componentId ) ) {
			stylesToUse.push(
				...item[ context.globals.direction as 'ltr' | 'rtl' ]
			);
		}
	} );

	useSharedStyle( stylesToUse.join( '\n' ) );

	return (
		<div ref={ ref as RefObject< HTMLDivElement > } key={ rerenderKey }>
			<Story { ...context } />
		</div>
	);
};
