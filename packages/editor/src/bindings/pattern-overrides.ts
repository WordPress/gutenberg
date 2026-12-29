import { store as blockEditorStore } from '@wordpress/block-editor';
import { store as coreDataStore } from '@wordpress/core-data';
import type { BlockBindingsSource } from '@wordpress/blocks';
import type {
	BindingDispatch,
	BindingSelect,
	PatternBlock,
	PatternBlockAttributes,
	PatternOverrideBindingEntry,
	PatternOverridesContext,
} from './types';

const CONTENT = 'content';

type ImageRecord = {
	source_url?: string;
	media_details?: { sizes?: Record< string, { source_url?: string } > };
};

export default {
	name: 'core/pattern-overrides',
	getValues( {
		select,
		clientId,
		context,
		bindings,
	}: {
		select: BindingSelect;
		clientId: string;
		context: PatternOverridesContext;
		bindings: Record< string, PatternOverrideBindingEntry >;
	} ) {
		const patternOverridesContent = context[ 'pattern/overrides' ];
		const { getBlockAttributes } = select( blockEditorStore );
		const currentBlockAttributes = getBlockAttributes( clientId ) as
			PatternBlockAttributes | undefined;

		const overridesValues: Record< string, unknown > = {};
		for ( const attributeName of Object.keys( bindings ) ) {
			const overridableValue =
				patternOverridesContent?.[
					currentBlockAttributes?.metadata?.name!
				]?.[ attributeName ];

			// If it has not been overridden, return the original value.
			// Check undefined because empty string is a valid value.
			if ( overridableValue === undefined ) {
				overridesValues[ attributeName ] =
					currentBlockAttributes?.[ attributeName ];
				continue;
			} else {
				overridesValues[ attributeName ] =
					overridableValue === '' ? undefined : overridableValue;
			}
		}

		// An override stores the image URL picked at the pattern's resolution
		// at that time. Resolve it again, as the resolution can change later.
		const sizeSlug = currentBlockAttributes?.sizeSlug as string | undefined;
		const override =
			patternOverridesContent?.[
				currentBlockAttributes?.metadata?.name!
			];
		const imageId = override?.id;
		if (
			'url' in overridesValues &&
			override?.url &&
			sizeSlug &&
			imageId
		) {
			const image = select( coreDataStore ).getEntityRecord(
				'postType',
				'attachment',
				imageId as number,
				{ context: 'view' }
			) as ImageRecord | undefined;
			const resizedUrl =
				image?.media_details?.sizes?.[ sizeSlug ]?.source_url ??
				image?.source_url;
			if ( resizedUrl ) {
				overridesValues.url = resizedUrl;
			}
		}
		return overridesValues;
	},
	setValues( {
		select,
		dispatch,
		clientId,
		bindings,
	}: {
		select: BindingSelect;
		dispatch: BindingDispatch;
		clientId: string;
		bindings: Record< string, PatternOverrideBindingEntry >;
	} ) {
		const { getBlockAttributes, getBlockParentsByBlockName, getBlocks } =
			select( blockEditorStore );
		const currentBlockAttributes = getBlockAttributes( clientId ) as
			PatternBlockAttributes | undefined;
		const blockName = currentBlockAttributes?.metadata?.name;
		if ( ! blockName ) {
			return;
		}

		const [ patternClientId ] = getBlockParentsByBlockName(
			clientId,
			'core/block',
			true
		);

		// Extract the updated attributes from the source bindings.
		const attributes = Object.entries( bindings ).reduce(
			( attrs, [ key, { newValue } ] ) => {
				attrs[ key ] = newValue;
				return attrs;
			},
			{} as Record< string, unknown >
		);

		// If there is no pattern client ID, sync blocks with the same name and same attributes.
		if ( ! patternClientId ) {
			const syncBlocksWithSameName = ( blocks: PatternBlock[] ) => {
				for ( const block of blocks ) {
					if ( block.attributes?.metadata?.name === blockName ) {
						dispatch( blockEditorStore ).updateBlockAttributes(
							block.clientId,
							attributes
						);
					}
					syncBlocksWithSameName( block.innerBlocks );
				}
			};

			syncBlocksWithSameName( getBlocks() as PatternBlock[] );
			return;
		}
		const currentBindingValue = getBlockAttributes( patternClientId )?.[
			CONTENT
		] as Record< string, Record< string, unknown > > | undefined;

		dispatch( blockEditorStore ).updateBlockAttributes( patternClientId, {
			[ CONTENT ]: {
				...currentBindingValue,
				[ blockName ]: {
					...currentBindingValue?.[ blockName ],
					...Object.entries( attributes ).reduce(
						( acc, [ key, value ] ) => {
							// TODO: We need a way to represent `undefined` in the serialized overrides.
							// Also see: https://github.com/WordPress/gutenberg/pull/57249#discussion_r1452987871
							// We use an empty string to represent undefined for now until
							// we support a richer format for overrides and the block bindings API.
							acc[ key ] = value === undefined ? '' : value;
							return acc;
						},
						{} as Record< string, unknown >
					),
				},
			},
		} );
	},
	canUserEditValue: () => true,
} satisfies BlockBindingsSource;
