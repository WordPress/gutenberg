import { FormTokenField } from '@wordpress/components';
import { useSelect } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { useState, useEffect, useMemo } from '@wordpress/element';
import { useDebounce } from '@wordpress/compose';
import { decodeEntities } from '@wordpress/html-entities';
import type { IncludeControlProps, TermRecord, TokenValue } from '../../types';

const EMPTY_ARRAY: never[] = [];
const BASE_QUERY = {
	order: 'asc',
	_fields: 'id,name',
	context: 'view',
};

export default function IncludeControl( {
	value: include,
	taxonomy,
	onChange,
	...props
}: IncludeControlProps ) {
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
					'taxonomy',
					taxonomy,
					{
						...BASE_QUERY,
						search,
						orderby: 'name',
						exclude: include,
						per_page: 20,
					},
				];
			return {
				searchResults: getEntityRecords( ...selectorArgs ) as
					TermRecord[] | null,
				searchHasResolved: hasFinishedResolution(
					'getEntityRecords',
					selectorArgs
				),
			};
		},
		[ search, taxonomy, include ]
	);

	const currentTerms = useSelect(
		( select ) => {
			if ( ! include?.length ) {
				return EMPTY_ARRAY;
			}
			const { getEntityRecords } = select( coreStore );
			return getEntityRecords( 'taxonomy', taxonomy, {
				...BASE_QUERY,
				include,
				per_page: include.length,
			} ) as TermRecord[] | null;
		},
		[ include, taxonomy ]
	);

	// Update the `value` state only after the selectors are resolved
	// to avoid emptying the input when we're changing terms.
	useEffect( () => {
		if ( ! include?.length ) {
			setValue( EMPTY_ARRAY );
		}
		if ( ! currentTerms?.length ) {
			return;
		}
		// Returns only the existing entity ids. This prevents the component
		// from crashing in the editor, when non existing ids are provided.
		const sanitizedValue = include.reduce< TokenValue[] >(
			( accumulator, id ) => {
				const entity = currentTerms.find( ( term ) => term.id === id );
				if ( entity ) {
					accumulator.push( {
						id,
						value: decodeEntities( entity.name ),
					} );
				}
				return accumulator;
			},
			[]
		);
		setValue( sanitizedValue );
	}, [ include, currentTerms ] );

	const entitiesInfo = useMemo( () => {
		if ( ! searchResults?.length ) {
			return {
				names: EMPTY_ARRAY,
				mapByName: {} as Record< string, TermRecord >,
			};
		}
		const names: string[] = [];
		const mapByName: Record< string, TermRecord > = {};
		searchResults.forEach( ( result ) => {
			const decodedName = decodeEntities( result.name );
			names.push( decodedName );
			mapByName[ decodedName ] = result;
		} );
		return { names, mapByName };
	}, [ searchResults ] );

	// Update suggestions only when the query has resolved.
	useEffect( () => {
		if ( ! searchHasResolved ) {
			return;
		}
		setSuggestions( entitiesInfo.names );
	}, [ entitiesInfo.names, searchHasResolved ] );

	const getIdByValue = (
		entitiesMappedByName: Record< string, TermRecord >,
		entity: string | { value: string; id?: number }
	) =>
		typeof entity === 'string'
			? entitiesMappedByName?.[ entity ]?.id
			: entity?.id;

	const onTermChange = (
		newValue: ( string | { value: string; id?: number } )[]
	) => {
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
		onChange( ids );
	};

	return (
		<FormTokenField
			value={ value }
			onInputChange={ debouncedSearch }
			suggestions={ suggestions }
			onChange={ onTermChange }
			help=""
			{ ...props }
		/>
	);
}
