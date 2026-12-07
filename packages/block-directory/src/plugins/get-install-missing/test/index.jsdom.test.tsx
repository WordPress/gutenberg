import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { store as blockEditorStore } from '@wordpress/block-editor';
import {
	getBlockType,
	registerBlockType,
	unregisterBlockType,
} from '@wordpress/blocks';
import { store as coreStore } from '@wordpress/core-data';
import { useDispatch, useSelect } from '@wordpress/data';
import getInstallMissing from '../';
import { store as blockDirectoryStore } from '../../../store';
import { plugin } from '../../../components/test/fixtures';
import type { MissingEditProps } from '../types';

vi.mock( import( '@wordpress/data' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	useSelect: vi.fn(),
	useDispatch: vi.fn(),
} ) );

vi.mock( import( '@wordpress/block-editor' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	useBlockProps: ( () => ( {} ) ) as never,
} ) );

const mockedUseSelect = useSelect as Mock;
const mockedUseDispatch = useDispatch as Mock;

const OriginalComponent = () => <div>Original component</div>;
const EnhancedComponent = getInstallMissing( OriginalComponent );

const baseProps: MissingEditProps = {
	clientId: 'missing-client-id',
	name: 'core/missing',
	className: '',
	isSelected: false,
	attributes: {
		originalName: plugin.name,
		originalUndelimitedContent: '<p>Saved content</p>',
		originalContent: '<p>Saved content</p>',
	},
	setAttributes: vi.fn(),
	insertBlocksAfter: vi.fn(),
	onReplace: vi.fn(),
	onRemove: vi.fn(),
	mergeBlocks: vi.fn(),
	toggleSelection: vi.fn(),
	context: {},
};

function setupStores( {
	getBlockRootClientId,
	canInsertBlockType,
	replaceBlock = vi.fn(),
}: {
	getBlockRootClientId: ( clientId: string ) => string | null;
	canInsertBlockType: (
		blockName: string,
		rootClientId?: string | null
	) => boolean;
	replaceBlock?: Mock;
} ) {
	const storeMap = new Map< unknown, Record< string, unknown > >( [
		[
			blockDirectoryStore,
			{
				getDownloadableBlocks: () => [ plugin ],
				isInstalling: () => false,
			},
		],
		[
			coreStore,
			{
				canUser: () => true,
			},
		],
		[
			blockEditorStore,
			{
				getBlockRootClientId,
				canInsertBlockType,
			},
		],
	] );

	mockedUseSelect.mockImplementation( ( callback ) =>
		typeof callback === 'function'
			? callback( ( store: unknown ) => storeMap.get( store ) ?? {} )
			: ( storeMap.get( callback ) ?? {} )
	);
	mockedUseDispatch.mockImplementation( () => ( {
		installBlockType: vi.fn(),
		replaceBlock,
	} ) );
}

describe( 'getInstallMissing / ModifiedWarning', () => {
	let registeredHtmlBlock = false;

	beforeAll( () => {
		if ( ! getBlockType( 'core/html' ) ) {
			registerBlockType( 'core/html', {
				apiVersion: 3,
				title: 'Custom HTML',
			} );
			registeredHtmlBlock = true;
		}
	} );

	afterAll( () => {
		if ( registeredHtmlBlock ) {
			unregisterBlockType( 'core/html' );
		}
	} );

	it( 'checks parent container instead of root before offering "Keep as HTML"', () => {
		const getBlockRootClientId = vi.fn( ( clientId: string ) =>
			clientId === 'missing-client-id' ? 'parent-client-id' : ''
		);
		const canInsertBlockType = vi.fn(
			( _name: string, rootClientId?: string | null ) =>
				rootClientId === ''
		);

		setupStores( { getBlockRootClientId, canInsertBlockType } );

		render( <EnhancedComponent { ...baseProps } /> );

		expect( getBlockRootClientId ).toHaveBeenCalledWith(
			'missing-client-id'
		);
		expect( canInsertBlockType ).toHaveBeenCalledWith(
			'core/html',
			'parent-client-id'
		);
		expect(
			screen.queryByRole( 'button', { name: 'Keep as HTML' } )
		).not.toBeInTheDocument();
	} );

	it( 'offers "Keep as HTML" and replaces the missing block when allowed in parent', async () => {
		const user = userEvent.setup();
		const replaceBlock = vi.fn();
		const getBlockRootClientId = vi.fn( ( clientId: string ) =>
			clientId === 'missing-client-id' ? 'parent-client-id' : ''
		);
		const canInsertBlockType = vi.fn(
			( _name: string, rootClientId?: string | null ) =>
				rootClientId === 'parent-client-id'
		);

		setupStores( {
			getBlockRootClientId,
			canInsertBlockType,
			replaceBlock,
		} );

		render( <EnhancedComponent { ...baseProps } /> );

		const keepAsHtmlButton = screen.getByRole( 'button', {
			name: 'Keep as HTML',
		} );
		expect( keepAsHtmlButton ).toBeInTheDocument();

		await user.click( keepAsHtmlButton );

		expect( replaceBlock ).toHaveBeenCalledWith(
			'missing-client-id',
			expect.objectContaining( {
				name: 'core/html',
				innerContent: [ '<p>Saved content</p>' ],
			} )
		);
	} );
} );
