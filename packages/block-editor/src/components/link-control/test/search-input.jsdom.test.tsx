import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import LinkControlSearchInput from '../search-input';
import type { URLInputProps } from '../../url-input/types';

vi.mock( import( '../../url-input' ), () => ( {
	default: ( {
		className,
		disableSuggestions,
	}: Pick< URLInputProps, 'className' | 'disableSuggestions' > ) => (
		<div
			data-testid="mock-url-input"
			data-disable-suggestions={ String( disableSuggestions ) }
			className={ className ?? undefined }
		/>
	),
} ) );

describe( 'LinkControlSearchInput', () => {
	it( 'should disable suggestions and omit `has-suggestions` when `showSuggestions` is false', () => {
		const { rerender } = render(
			<LinkControlSearchInput
				value="https://example.org"
				currentLink={ { url: 'https://example.com' } }
				showSuggestions={ false }
			/>
		);

		const urlInput = screen.getByTestId( 'mock-url-input' );
		expect( urlInput ).toHaveAttribute(
			'data-disable-suggestions',
			'true'
		);
		expect( urlInput ).not.toHaveClass( 'has-suggestions' );

		rerender(
			<LinkControlSearchInput
				value="https://example.com"
				currentLink={ { url: 'https://example.com' } }
				showSuggestions
			/>
		);

		expect( urlInput ).toHaveAttribute(
			'data-disable-suggestions',
			'true'
		);
		expect( urlInput ).toHaveClass( 'has-suggestions' );

		rerender(
			<LinkControlSearchInput
				value="https://example.org"
				currentLink={ { url: 'https://example.com' } }
				showSuggestions
			/>
		);

		expect( urlInput ).toHaveAttribute(
			'data-disable-suggestions',
			'false'
		);
		expect( urlInput ).toHaveClass( 'has-suggestions' );
	} );
} );
