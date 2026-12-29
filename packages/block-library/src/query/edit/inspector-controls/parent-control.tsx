import { __ } from '@wordpress/i18n';
import { FormTokenField } from '@wordpress/components';
import { useSelect } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { useState, useEffect, useMemo } from '@wordpress/element';
import { useDebounce } from '@wordpress/compose';
import { getEntitiesInfo, mapToIHasNameAndId } from '../../utils';
import type {
	IHasNameAndId,
	ParentControlProps,
	ParentTokenValue,
	QueryEntitiesInfo,
	TokenValue,
} from '../../types';

const EMPTY_ARRAY: never[] = [];
const BASE_QUERY = {
	order: 'asc',
	_fields: 'id,title',
	context: 'view',
};

function ParentControl( { parents, postType, onChange }: ParentControlProps ) {
	const [ search, setSearch ] = useState( '' );
	const [ value, setValue ] = useState< TokenValue[] >( EMPTY_ARRAY );
	const [ suggestions, setSuggestions ] = useState< string[] >( EMPTY_ARRAY );
	const debouncedSearch = useDebounce( setSearch, 250 );
	const { searchResults, searchHasResolved } = useSelect(
		( select ) => {
			if ( ! search ) {
				return { searchResults: EMPTY_ARRAY, searchHasResolved: true };
			}
			const { getEntityRecords, hasFinishedResolution } =
				select( coreStore );
			const selectorArgs: [ string, string, Record< string, unknown > ] =
				[
					'postType',
					postType,
					{
						...BASE_QUERY,
						search,
						orderby: 'relevance',
						exclude: parents,
						per_page: 20,
					},
				];
			return {
				searchResults: getEntityRecords( ...selectorArgs ) as
					( Record< string, unknown > & { id: number } )[] | null,
				searchHasResolved: hasFinishedResolution(
					'getEntityRecords',
					selectorArgs
				),
			};
		},
		[ search, postType, parents ]
	);
	const currentParents = useSelect(
		( select ) => {
			if ( ! parents?.length ) {
				return EMPTY_ARRAY;
			}
			const { getEntityRecords } = select( coreStore );
			return getEntityRecords( 'postType', postType, {
				...BASE_QUERY,
				include: parents,
				per_page: parents.length,
			} ) as ( Record< string, unknown > & { id: number } )[] | null;
		},
		[ parents, postType ]
	);
	// Update the `value` state only after the selectors are resolved
	// to avoid emptying the input when we're changing parents.
	useEffect( () => {
		if ( ! parents?.length ) {
			setValue( EMPTY_ARRAY );
		}
		if ( ! currentParents?.length ) {
			return;
		}
		const currentParentsInfo = getEntitiesInfo(
			mapToIHasNameAndId( currentParents, 'title.rendered' )
		);
		// Returns only the existing entity ids. This prevents the component
		// from crashing in the editor, when non existing ids are provided.
		const sanitizedValue = parents!.reduce( ( accumulator, id ) => {
			const entity = currentParentsInfo.mapById[ id ];
			if ( entity ) {
				accumulator.push( {
					id,
					value: entity.name,
				} );
			}
			return accumulator;
		}, [] as TokenValue[] );
		setValue( sanitizedValue );
	}, [ parents, currentParents ] );

	const entitiesInfo = useMemo( () => {
		if ( ! searchResults?.length ) {
			return EMPTY_ARRAY as Partial<
				QueryEntitiesInfo< IHasNameAndId & { id: number } >
			>;
		}
		return getEntitiesInfo(
			mapToIHasNameAndId( searchResults, 'title.rendered' )
		);
	}, [ searchResults ] );
	// Update suggestions only when the query has resolved.
	useEffect( () => {
		if ( ! searchHasResolved ) {
			return;
		}
		setSuggestions( entitiesInfo.names! );
	}, [ entitiesInfo.names, searchHasResolved ] );

	const getIdByValue = (
		entitiesMappedByName:
			Record< string, { id: number; name: string } > | undefined,
		entity: string | ParentTokenValue
	) => {
		const id =
			( entity as { id?: number } )?.id ||
			entitiesMappedByName?.[ entity as string ]?.id;
		if ( id ) {
			return id;
		}
		return undefined;
	};
	const onParentChange = ( newValue: ( string | ParentTokenValue )[] ) => {
		const ids = Array.from(
			newValue.reduce( ( accumulator, entity ) => {
				// Verify that new values point to existing entities.
				const id = getIdByValue( entitiesInfo.mapByName, entity );
				if ( id ) {
					accumulator.add( id );
				}
				return accumulator;
			}, new Set< number >() )
		);
		setSuggestions( EMPTY_ARRAY );
		onChange( { parents: ids } );
	};
	return (
		<FormTokenField
			label={ __( 'Parents' ) }
			value={ value }
			onInputChange={ debouncedSearch }
			suggestions={ suggestions }
			onChange={ onParentChange }
			help=""
		/>
	);
}

export default ParentControl;
