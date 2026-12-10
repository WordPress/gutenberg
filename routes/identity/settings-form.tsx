import apiFetch from '@wordpress/api-fetch';
import { useDispatch, useSelect } from '@wordpress/data';
import { store as coreStore, useEntityRecords } from '@wordpress/core-data';
import {
	DataForm,
	useFormValidity,
	type Field,
	type Form,
} from '@wordpress/dataviews';
import { useEffect, useId, useMemo, useState } from '@wordpress/element';
import { decodeEntities } from '@wordpress/html-entities';
import { __, sprintf } from '@wordpress/i18n';
import { fields as identityFields, type SiteSettings } from './fields';
import styles from './settings-form.module.scss';

// The formats Settings › General offers, besides a custom one.
const DATE_FORMATS = [ 'F j, Y', 'Y-m-d', 'm/d/Y', 'd/m/Y' ];
const TIME_FORMATS = [ 'g:i a', 'g:i A', 'H:i' ];

/*
 * An example of a PHP date format, for the tokens the preset formats use. A
 * custom format shows as written.
 */
function formatExample( format: string, date: Date ) {
	const pad = ( value: number ) => String( value ).padStart( 2, '0' );
	const hours = date.getHours();
	const tokens: Record< string, () => string > = {
		F: () =>
			new Intl.DateTimeFormat( undefined, { month: 'long' } ).format(
				date
			),
		j: () => String( date.getDate() ),
		d: () => pad( date.getDate() ),
		m: () => pad( date.getMonth() + 1 ),
		Y: () => String( date.getFullYear() ),
		g: () => String( hours % 12 || 12 ),
		H: () => pad( hours ),
		i: () => pad( date.getMinutes() ),
		a: () => ( hours < 12 ? 'am' : 'pm' ),
		A: () => ( hours < 12 ? 'AM' : 'PM' ),
	};
	return format
		.split( '' )
		.map( ( char ) => tokens[ char ]?.() ?? char )
		.join( '' );
}

function formatElements( presets: string[], current?: string ) {
	const now = new Date();
	const elements = presets.map( ( format ) => ( {
		value: format,
		label: formatExample( format, now ),
	} ) );
	if ( current && ! presets.includes( current ) ) {
		elements.push( {
			value: current,
			label: sprintf(
				/* translators: %s: A custom PHP date or time format. */
				__( 'Custom: %s' ),
				current
			),
		} );
	}
	return elements;
}

// A locale code, such as `de_DE`, named in the user's language.
function languageName( locale: string ) {
	if ( ! locale || locale === 'en_US' ) {
		return 'English (United States)';
	}
	try {
		const names = new Intl.DisplayNames( undefined, {
			type: 'language',
		} );
		return names.of( locale.replace( /_/g, '-' ) ) ?? locale;
	} catch {
		return locale;
	}
}

/*
 * The installed languages, from the settings schema. The server lists them
 * there for this form; without that list only the current one is offered.
 */
function useInstalledLanguages() {
	const [ languages, setLanguages ] = useState< string[] >( [] );
	useEffect( () => {
		let isMounted = true;
		apiFetch< { schema?: { properties?: Record< string, any > } } >( {
			path: '/wp/v2/settings',
			method: 'OPTIONS',
		} )
			.then( ( response ) => {
				const values = response?.schema?.properties?.language?.enum;
				if ( isMounted && Array.isArray( values ) ) {
					setLanguages(
						values.filter(
							( value ): value is string =>
								typeof value === 'string'
						)
					);
				}
			} )
			.catch( () => {} );
		return () => {
			isMounted = false;
		};
	}, [] );
	return languages;
}

function timezoneElements( current?: string ) {
	const zones: string[] =
		( Intl as any ).supportedValuesOf?.( 'timeZone' ) ?? [];
	const all = [ 'UTC', ...zones.filter( ( zone ) => zone !== 'UTC' ) ];
	if ( current && ! all.includes( current ) ) {
		all.unshift( current );
	}
	return all.map( ( zone ) => ( {
		value: zone,
		label: zone.replace( /_/g, ' ' ),
	} ) );
}

function utcOffsetLabel( offset: unknown ) {
	const hours = Number( offset ) || 0;
	const sign = hours < 0 ? '-' : '+';
	const absolute = Math.abs( hours );
	const minutes = Math.round( ( absolute % 1 ) * 60 );
	return `UTC${ sign }${ Math.floor( absolute ) }${
		minutes ? `:${ String( minutes ).padStart( 2, '0' ) }` : ''
	}`;
}

type Attachment = {
	source_url?: string;
	media_details?: {
		sizes?: Record< string, { source_url?: string } >;
	};
};

/*
 * A media setting's image, small, as its panel row's summary. A setting whose
 * attachment is gone, or was never set, shows as none.
 */
function MediaSummary( { id }: { id?: number } ) {
	const { url, isLoading } = useSelect(
		( select ) => {
			if ( ! id ) {
				return { url: undefined, isLoading: false };
			}
			const args = [ 'postType', 'attachment', id ] as const;
			const media = select( coreStore ).getEntityRecord( ...args ) as
				Attachment | undefined;
			return {
				url:
					media?.media_details?.sizes?.thumbnail?.source_url ??
					media?.source_url,
				isLoading: ! select( coreStore ).hasFinishedResolution(
					'getEntityRecord',
					args
				),
			};
		},
		[ id ]
	);
	if ( url ) {
		return (
			<img className={ styles[ 'media-summary' ] } src={ url } alt="" />
		);
	}
	return isLoading ? null : <>{ __( 'None' ) }</>;
}

// Rows that open their setting in a modal, which applies on confirm.
const PANEL: Form[ 'layout' ] = {
	type: 'panel',
	labelPosition: 'side',
	openAs: 'modal',
};

/*
 * A group of settings, like the block's tools panels: a stroke above it and a
 * plain title, then its form, which shows its own fields' problems.
 */
function Group( {
	title,
	data,
	fields,
	form,
	onChange,
}: {
	title: string;
	data: SiteSettings;
	fields: Field< SiteSettings >[];
	form: Form;
	onChange: ( edits: Record< string, any > ) => void;
} ) {
	const headingId = useId();
	const { validity } = useFormValidity( data, fields, form );
	return (
		<section className={ styles.group } aria-labelledby={ headingId }>
			<h3 id={ headingId } className={ styles[ 'group-title' ] }>
				{ title }
			</h3>
			<DataForm< SiteSettings >
				data={ data }
				fields={ fields }
				form={ form }
				onChange={ onChange }
				validity={ validity }
			/>
		</section>
	);
}

/**
 * The site's settings, for the site editor's rail: its identity, its
 * homepage, and the settings that change what visitors see. What people type
 * shows as fields; the rest are rows that open to edit, as the document's
 * settings do. Edits go to the site entity, and save with the editor's other
 * changes.
 */
export function SettingsForm() {
	const data = useSelect(
		( select ) =>
			select( coreStore ).getEditedEntityRecord(
				'root',
				'site',
				// The site entity is a singleton and has no record key.
				undefined
			) as SiteSettings | undefined,
		[]
	);
	const { editEntityRecord } = useDispatch( coreStore );
	const onChange = ( edits: Record< string, any > ) =>
		editEntityRecord( 'root', 'site', undefined, edits );

	// Like Settings › Reading, only published pages.
	const { records: pages } = useEntityRecords< {
		id: number;
		title: { rendered: string };
	} >( 'postType', 'page', {
		status: 'publish',
		per_page: -1,
		_fields: 'id,title',
		orderby: 'title',
		order: 'asc',
	} );
	const installedLanguages = useInstalledLanguages();

	const fields = useMemo( (): Field< SiteSettings >[] => {
		const pageElements = ( pages ?? [] ).map( ( { id, title } ) => ( {
			value: id,
			label:
				decodeEntities( title?.rendered ?? '' ) || __( '(no title)' ),
		} ) );
		const isStatic = ( item: SiteSettings ) =>
			item.show_on_front === 'page';

		const current = data?.language ?? '';
		const locales = new Set( [
			'',
			...installedLanguages.filter( ( value ) => value !== 'en_US' ),
		] );
		if ( current !== 'en_US' ) {
			locales.add( current );
		}

		return [
			...identityFields.map( ( field ) =>
				field.type === 'media'
					? {
							...field,
							render: ( { item }: { item: SiteSettings } ) => (
								<MediaSummary
									id={
										item[
											field.id as keyof SiteSettings
										] as number | undefined
									}
								/>
							),
						}
					: field
			),
			{
				id: 'show_on_front',
				type: 'text',
				label: __( 'Homepage displays' ),
				elements: [
					{ value: 'posts', label: __( 'Latest posts' ) },
					{ value: 'page', label: __( 'A static page' ) },
				],
				Edit: 'radio',
			},
			{
				id: 'page_on_front',
				type: 'integer',
				label: __( 'Homepage' ),
				elements: pageElements,
				isVisible: isStatic,
			},
			{
				id: 'page_for_posts',
				type: 'integer',
				label: __( 'Posts page' ),
				elements: [
					{ value: 0, label: __( 'None' ) },
					...pageElements,
				],
				isVisible: isStatic,
				isValid: {
					custom: ( item ) =>
						isStatic( item ) &&
						!! Number( item.page_for_posts ) &&
						Number( item.page_for_posts ) ===
							Number( item.page_on_front )
							? __(
									'The homepage and the posts page are the same page.'
								)
							: null,
				},
			},
			{
				id: 'posts_per_page',
				type: 'integer',
				label: __( 'Posts per page' ),
				isValid: { min: 1 },
			},
			{
				id: 'language',
				type: 'text',
				label: __( 'Language' ),
				getValue: ( { item } ) => item.language || 'en_US',
				setValue: ( { value } ) => ( {
					language: ! value || value === 'en_US' ? '' : value,
				} ),
				elements: [ ...locales ].map( ( locale ) => ( {
					value: locale || 'en_US',
					label: languageName( locale ),
				} ) ),
			},
			{
				id: 'timezone',
				type: 'text',
				label: __( 'Timezone' ),
				elements: timezoneElements( data?.timezone ),
				placeholder: utcOffsetLabel( data?.gmt_offset ),
			},
			{
				id: 'date_format',
				type: 'text',
				label: __( 'Date format' ),
				elements: formatElements( DATE_FORMATS, data?.date_format ),
			},
			{
				id: 'time_format',
				type: 'text',
				label: __( 'Time format' ),
				elements: formatElements( TIME_FORMATS, data?.time_format ),
			},
			{
				id: 'blog_public',
				type: 'text',
				label: __( 'Search engines' ),
				getValue: ( { item } ) =>
					Number( item.blog_public ) === 0 ? 'discourage' : 'allow',
				setValue: ( { value } ) => ( {
					blog_public: value === 'discourage' ? 0 : 1,
				} ),
				elements: [
					{ value: 'allow', label: __( 'Allowed' ) },
					{
						value: 'discourage',
						label: __( 'Discouraged' ),
						description: __(
							'Asks search engines not to index the site. They decide whether to honor it.'
						),
					},
				],
				Edit: 'radio',
			},
		] as Field< SiteSettings >[];
	}, [
		pages,
		installedLanguages,
		data?.language,
		data?.timezone,
		data?.gmt_offset,
		data?.date_format,
		data?.time_format,
	] );

	if ( ! data ) {
		return null;
	}

	const groups: Array< { title: string; form: Form } > = [
		{
			title: __( 'Identity' ),
			form: {
				layout: { type: 'regular', labelPosition: 'top' },
				fields: [
					'title',
					'description',
					{ id: 'site_logo', layout: PANEL },
					{ id: 'site_icon', layout: PANEL },
				],
			},
		},
		{
			title: __( 'Homepage' ),
			form: {
				layout: PANEL,
				fields: [
					'show_on_front',
					'page_on_front',
					'page_for_posts',
					'posts_per_page',
				],
			},
		},
		{
			title: __( 'Language and time' ),
			form: {
				layout: PANEL,
				fields: [
					'language',
					'timezone',
					'date_format',
					'time_format',
				],
			},
		},
		{
			title: __( 'Visibility' ),
			form: { layout: PANEL, fields: [ 'blog_public' ] },
		},
	];

	return (
		<>
			{ groups.map( ( { title, form } ) => (
				<Group
					key={ title }
					title={ title }
					data={ data }
					fields={ fields }
					form={ form }
					onChange={ onChange }
				/>
			) ) }
		</>
	);
}
