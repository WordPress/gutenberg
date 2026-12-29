import {
	afterEach,
	beforeEach,
	describe,
	expect,
	it,
	onTestFinished,
	vi,
} from 'vitest';
import { cleanup, render } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';
import { __experimentalToolsPanel as ToolsPanel } from '@wordpress/components';
import {
	registerBlockBindingsSource,
	registerBlockType,
	unregisterBlockBindingsSource,
	unregisterBlockType,
} from '@wordpress/blocks';
import { dispatch, useSelect } from '@wordpress/data';
import type { select as dataSelect } from '@wordpress/data';
import type { Mock } from 'vitest';
import useBlockBindingsUtils from '../use-block-bindings-utils';
import BlockBindingsAttributeControl from '../attribute-control';
import { store as blockEditorStore } from '../../../store';
import type { Binding } from '../../../utils/block-bindings';
import type { BlockBindingsField } from '../types';

vi.mock( import( '@wordpress/data' ), { spy: true } );

vi.mock( import( '../use-block-bindings-utils' ), () => ( {
	default: vi.fn(),
} ) );

const updateBlockBindings = vi.fn();
const field = {
	args: { key: 'seo_title' },
	key: 'seo_title',
	label: 'SEO title',
	type: 'string',
};
const source = {
	name: 'test/post-meta',
	getValues: () => ( {} ),
	getFieldsList: () => [ field ],
	label: 'Post meta',
};
const settingsSource = {
	name: 'test/settings',
	label: 'Settings',
	getValues: () => ( {} ),
	getFieldsList: ( { select }: { select: unknown } ) =>
		( select as typeof dataSelect )( blockEditorStore ).getSettings()
			.bindingsTestFields,
};

async function renderControlWithStore( binding: Binding ) {
	( useBlockBindingsUtils as Mock ).mockReturnValue( {
		updateBlockBindings,
	} );
	await render(
		<ToolsPanel label="Attributes" resetAll={ () => {} }>
			<BlockBindingsAttributeControl
				attribute="content"
				binding={ binding }
				blockName="test/bindable"
			/>
		</ToolsPanel>
	);
}

async function renderControl(
	binding?: Binding,
	availableFields: BlockBindingsField[] = [ field ]
) {
	vi.mocked( useSelect ).mockImplementation(
		( _mapSelect: unknown, dependencies?: unknown[] ) => {
			if ( dependencies?.length === 3 ) {
				return { [ source.name ]: availableFields };
			}
			if ( dependencies?.length === 4 ) {
				return {};
			}
			return { canUpdateBlockBindings: true };
		}
	);
	( useBlockBindingsUtils as Mock ).mockReturnValue( {
		updateBlockBindings,
	} );

	await render(
		<ToolsPanel label="Attributes" resetAll={ () => {} }>
			<BlockBindingsAttributeControl
				attribute="content"
				binding={ binding }
				blockName="test/bindable"
			/>
		</ToolsPanel>
	);
	if ( ! binding ) {
		await userEvent.click(
			page.getByRole( 'button', { name: /Attributes.*options/i } )
		);
		await userEvent.click(
			page.getByRole( 'menuitemcheckbox', { name: 'content, show' } )
		);
		await userEvent.keyboard( '{Escape}' );
	}
}

async function openFieldMenu( user: ReturnType< typeof userEvent.setup > ) {
	await user.click( page.getByRole( 'button', { name: /content/i } ) );
	await user.click( page.getByRole( 'menuitem', { name: 'Post meta' } ) );
	return page.getByRole( 'menuitemcheckbox', { name: 'SEO title' } );
}

describe( 'BlockBindingsAttributeControl', () => {
	beforeEach( () => {
		updateBlockBindings.mockReset();
		registerBlockBindingsSource( source );
		registerBlockType( 'test/bindable', {
			apiVersion: 3,
			title: 'Bindable',
			attributes: { content: { type: 'rich-text' } },
			save: () => null,
		} );
	} );

	afterEach( async () => {
		await cleanup();
		unregisterBlockBindingsSource( source.name );
		unregisterBlockType( 'test/bindable' );
	} );

	it( 'selects a source field', async () => {
		const user = userEvent.setup();
		await renderControl();

		const fieldItem = await openFieldMenu( user );
		await user.click( fieldItem );

		expect( updateBlockBindings ).toHaveBeenCalledWith( {
			content: {
				source: 'test/post-meta',
				args: field.args,
			},
		} );
	} );

	it( 'clears the selected source field', async () => {
		const user = userEvent.setup();
		await renderControl( {
			source: 'test/post-meta',
			args: field.args,
		} );

		const fieldItem = await openFieldMenu( user );
		await user.click( fieldItem );

		expect( updateBlockBindings ).toHaveBeenCalledWith( {
			content: undefined,
		} );
	} );

	it( 'shows the selected legacy field label', async () => {
		await renderControl(
			{ source: source.name, args: { key: field.key } },
			[ { key: field.key, label: field.label, type: field.type } ]
		);
		await expect
			.element( page.getByRole( 'button', { name: /content/i } ) )
			.toHaveTextContent( field.label );
	} );

	it( 'shows the fields a source returns after the store changes', async () => {
		registerBlockBindingsSource( settingsSource );
		onTestFinished( () => {
			unregisterBlockBindingsSource( settingsSource.name );
			dispatch( blockEditorStore ).updateSettings( {
				bindingsTestFields: undefined,
			} );
		} );
		dispatch( blockEditorStore ).updateSettings( {
			bindingsTestFields: [ field ],
		} );
		await renderControlWithStore( {
			source: settingsSource.name,
			args: field.args,
		} );
		const control = page.getByRole( 'button', { name: /content/i } );
		await expect.element( control ).toHaveTextContent( field.label );

		dispatch( blockEditorStore ).updateSettings( {
			bindingsTestFields: [ { ...field, label: 'SEO headline' } ],
		} );
		await expect.element( control ).toHaveTextContent( 'SEO headline' );
		expect( console ).not.toHaveWarned();
	} );

	it( 'shows a field that refers to itself', async () => {
		registerBlockBindingsSource( {
			...source,
			name: 'test/cyclic',
			getFieldsList: () => {
				const cyclicField: Record< string, unknown > = { ...field };
				cyclicField.self = cyclicField;
				return [ cyclicField ];
			},
		} );
		onTestFinished( () => unregisterBlockBindingsSource( 'test/cyclic' ) );
		await renderControlWithStore( {
			source: 'test/cyclic',
			args: field.args,
		} );

		await expect
			.element( page.getByRole( 'button', { name: /content/i } ) )
			.toHaveTextContent( field.label );
	} );

	it( 'uses all explicit arguments to find the selected field label', async () => {
		const fieldsWithSharedKey = [
			{ ...field, args: { key: field.key, scope: 'title' } },
			{
				...field,
				args: { key: field.key, scope: 'description' },
				label: 'SEO description',
			},
		];
		await renderControl(
			{ source: source.name, args: fieldsWithSharedKey[ 1 ].args },
			fieldsWithSharedKey
		);
		await expect
			.element( page.getByRole( 'button', { name: /content/i } ) )
			.toHaveTextContent( 'SEO description' );
	} );
} );
