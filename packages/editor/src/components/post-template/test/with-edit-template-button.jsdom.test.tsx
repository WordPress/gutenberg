import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { forwardRef, memo } from '@wordpress/element';
import { createRegistry, RegistryProvider } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { store as noticesStore } from '@wordpress/notices';
import { store as preferencesStore } from '@wordpress/preferences';
import { store as editorStore } from '../../../store';
import {
	isEditComponent,
	withEditTemplateButton,
} from '../with-edit-template-button';

vi.hoisted( () => globalThis.wpVitest.mockMatchMedia() );

const TEMPLATE_ID = 'twentytwentyfive//page';

function TemplateSelect() {
	return <select aria-label="Template" />;
}

const EditWithButton = withEditTemplateButton( TemplateSelect );

function setup( {
	templateId = TEMPLATE_ID,
	canCreateTemplate = true,
	onNavigateToEntityRecord = vi.fn(),
	onNavigateToPreviousEntityRecord,
	hasSeenTemplateGuide = false,
}: {
	templateId?: string | null;
	canCreateTemplate?: boolean;
	onNavigateToEntityRecord?: ReturnType< typeof vi.fn > | null;
	onNavigateToPreviousEntityRecord?: () => void;
	hasSeenTemplateGuide?: boolean;
} = {} ) {
	const createSuccessNotice = vi.fn();
	const registry = createRegistry();
	registry.registerStore( editorStore.name, {
		reducer: ( state = {} ) => state,
		selectors: {
			getCurrentTemplateId: () => templateId,
			getEditorSettings: () => ( {
				onNavigateToEntityRecord: onNavigateToEntityRecord ?? undefined,
				onNavigateToPreviousEntityRecord,
			} ),
		},
	} );
	registry.registerStore( coreStore.name, {
		reducer: ( state = {} ) => state,
		selectors: { canUser: () => canCreateTemplate },
	} );
	registry.registerStore( preferencesStore.name, {
		reducer: ( state = {} ) => state,
		selectors: { get: () => hasSeenTemplateGuide },
	} );
	registry.registerStore( noticesStore.name, {
		reducer: ( state = {} ) => state,
		actions: {
			createSuccessNotice: ( ...args: unknown[] ) => {
				createSuccessNotice( ...args );
				return { type: 'NOOP' };
			},
		},
	} );
	render(
		<RegistryProvider value={ registry }>
			<EditWithButton
				data={ {} }
				field={ {} as any }
				onChange={ () => {} }
			/>
		</RegistryProvider>
	);
	return { onNavigateToEntityRecord, createSuccessNotice };
}

describe( 'withEditTemplateButton', () => {
	beforeEach( () => {
		vi.clearAllMocks();
	} );

	it( 'returns the same wrapper for the same control', () => {
		expect( withEditTemplateButton( TemplateSelect ) ).toBe(
			EditWithButton
		);
	} );

	it( 'renders the control followed by an Open template button', () => {
		setup();
		expect(
			screen.getByRole( 'combobox', { name: 'Template' } )
		).toBeInTheDocument();
		expect(
			screen.getByRole( 'button', { name: 'Open template' } )
		).toBeInTheDocument();
	} );

	it( 'opens the current template and shows a notice', async () => {
		const user = userEvent.setup();
		const { onNavigateToEntityRecord, createSuccessNotice } = setup();
		await user.click(
			screen.getByRole( 'button', { name: 'Open template' } )
		);
		expect( onNavigateToEntityRecord ).toHaveBeenCalledWith( {
			postId: TEMPLATE_ID,
			postType: 'wp_template',
		} );
		expect( createSuccessNotice ).toHaveBeenCalledWith(
			'Editing template. Changes made here affect all posts and pages that use the template.',
			{ type: 'snackbar', actions: undefined }
		);
	} );

	it( 'offers to go back when the editor can navigate back', async () => {
		const user = userEvent.setup();
		const onNavigateToPreviousEntityRecord = vi.fn();
		const { createSuccessNotice } = setup( {
			onNavigateToPreviousEntityRecord,
		} );
		await user.click(
			screen.getByRole( 'button', { name: 'Open template' } )
		);
		const [ , options ] = createSuccessNotice.mock.calls[ 0 ];
		expect( options.actions ).toEqual( [
			{ label: 'Back', onClick: expect.any( Function ) },
		] );
		options.actions[ 0 ].onClick();
		expect( onNavigateToPreviousEntityRecord ).toHaveBeenCalled();
	} );

	it( 'skips the notice once the template welcome guide was seen', async () => {
		const user = userEvent.setup();
		const { onNavigateToEntityRecord, createSuccessNotice } = setup( {
			hasSeenTemplateGuide: true,
		} );
		await user.click(
			screen.getByRole( 'button', { name: 'Open template' } )
		);
		expect( onNavigateToEntityRecord ).toHaveBeenCalled();
		expect( createSuccessNotice ).not.toHaveBeenCalled();
	} );

	it.each( [
		[ 'the user cannot edit templates', { canCreateTemplate: false } ],
		[ 'the post resolves to no template', { templateId: null } ],
		[
			'the editor cannot navigate to the template',
			{ onNavigateToEntityRecord: null },
		],
	] )( 'hides the button when %s', ( _, options ) => {
		setup( options );
		expect(
			screen.getByRole( 'combobox', { name: 'Template' } )
		).toBeInTheDocument();
		expect(
			screen.queryByRole( 'button', { name: 'Open template' } )
		).not.toBeInTheDocument();
	} );
} );

describe( 'isEditComponent', () => {
	it( 'accepts function, memo and forwardRef components', () => {
		expect( isEditComponent( TemplateSelect ) ).toBe( true );
		expect( isEditComponent( memo( TemplateSelect ) ) ).toBe( true );
		expect(
			isEditComponent( forwardRef( () => <TemplateSelect /> ) )
		).toBe( true );
	} );

	it( 'rejects control names and Edit config objects', () => {
		expect( isEditComponent( 'text' ) ).toBe( false );
		expect( isEditComponent( { control: 'textarea', rows: 3 } ) ).toBe(
			false
		);
		expect( isEditComponent( undefined ) ).toBe( false );
	} );
} );
