import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { GlobalStylesChanges } from '../entity-type-list';

describe( 'GlobalStylesChanges', () => {
	it( 'renders nothing without changes', () => {
		const { container } = render(
			<GlobalStylesChanges changeGroups={ [] } />
		);

		expect( container ).toBeEmptyDOMElement();
	} );

	it( 'groups changes by viewport and keeps pseudo states as badges', () => {
		render(
			<GlobalStylesChanges
				changeGroups={ [
					{
						group: 'blocks',
						items: [
							{ label: 'Title', stateKeys: [ '@mobile' ] },
							{ label: 'Title', stateKeys: [ ':hover' ] },
							{ label: 'Button', stateKeys: [] },
							{
								label: 'Heading',
								stateKeys: [ '@tablet', ':hover' ],
							},
						],
					},
					{
						group: 'elements',
						items: [ { label: 'Link', stateKeys: [ ':hover' ] } ],
					},
				] }
			/>
		);

		expect(
			screen.getByRole( 'heading', { name: 'Tablet', level: 4 } )
		).toBeInTheDocument();
		expect(
			screen.getByRole( 'heading', { name: 'Mobile', level: 4 } )
		).toBeInTheDocument();
		expect(
			screen.queryByRole( 'heading', { name: 'Default' } )
		).not.toBeInTheDocument();

		const [ defaultTitle, buttonItem, linkItem, tabletItem, mobileItem ] =
			screen.getAllByRole( 'listitem' );

		expect( defaultTitle ).toHaveTextContent( /^Title block\.\s*Hover$/ );
		expect( buttonItem ).toHaveTextContent( /^Button block\.$/ );
		expect( linkItem ).toHaveTextContent( /^Link element\.\s*Hover$/ );
		expect( tabletItem ).toHaveTextContent( /^Heading block\.\s*Hover$/ );
		expect( mobileItem ).toHaveTextContent( /^Title block\.$/ );
		expect( mobileItem ).not.toHaveTextContent( 'Mobile' );
	} );
} );
