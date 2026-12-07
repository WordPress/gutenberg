import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRegistry, useSelect } from '@wordpress/data';
import type { DataFormControlProps } from '@wordpress/dataviews';
import TemplateFieldEdit from '../template-field-edit';

vi.mock( import( '@wordpress/data' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	useSelect: vi.fn(),
} ) );

function mockEditor( {
	templateId,
	onNavigateToEntityRecord,
}: {
	templateId?: string;
	onNavigateToEntityRecord?: () => void;
} ) {
	vi.mocked( useSelect ).mockImplementation( ( mapSelect ) => {
		if ( typeof mapSelect !== 'function' ) {
			throw new Error( 'Expected a selector callback' );
		}
		return mapSelect(
			vi.fn().mockReturnValue( {
				getCurrentTemplateId: () => templateId,
				getEditorSettings: () => ( { onNavigateToEntityRecord } ),
			} ),
			createRegistry()
		);
	} );
}

const TemplateEdit = () => <select aria-label="Template" />;

const props = {
	data: {},
	field: { id: 'template' },
	onChange: vi.fn(),
} as unknown as DataFormControlProps< object >;

describe( 'TemplateFieldEdit', () => {
	it( 'renders the template control with an "Edit template" button that opens the template', async () => {
		const onNavigateToEntityRecord = vi.fn();
		mockEditor( {
			templateId: 'theme//front-page',
			onNavigateToEntityRecord,
		} );

		render(
			<TemplateFieldEdit { ...props } TemplateEdit={ TemplateEdit } />
		);

		expect(
			screen.getByRole( 'combobox', { name: 'Template' } )
		).toBeInTheDocument();

		await userEvent.click(
			screen.getByRole( 'button', { name: 'Edit template' } )
		);

		expect( onNavigateToEntityRecord ).toHaveBeenCalledWith( {
			postId: 'theme//front-page',
			postType: 'wp_template',
		} );
	} );

	it( 'does not render the button when the editor cannot navigate to the template', () => {
		mockEditor( { templateId: 'theme//page' } );

		render(
			<TemplateFieldEdit { ...props } TemplateEdit={ TemplateEdit } />
		);

		expect(
			screen.queryByRole( 'button', { name: 'Edit template' } )
		).not.toBeInTheDocument();
	} );
} );
