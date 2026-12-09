import type { ReactNode } from 'react';
import apiFetch from '@wordpress/api-fetch';
import {
	dispatch,
	select,
	subscribe,
	useDispatch,
	useSelect,
} from '@wordpress/data';
import { store as coreStore, useEntityRecords } from '@wordpress/core-data';
import { useEffect, useId, useMemo, useState } from '@wordpress/element';
import { decodeEntities } from '@wordpress/html-entities';
import { __, sprintf } from '@wordpress/i18n';
import {
	// The rail's views are built with `@wordpress/ui` throughout.
	InputControl,
	Link,
	Notice,
	RadioGroupControl,
	// eslint-disable-next-line @wordpress/use-recommended-components
	SearchableSelectControl,
	SelectControl,
	Stack,
	SwitchControl,
} from '@wordpress/ui';
import { IdentityView } from './identity';
import styles from './list.module.scss';

interface SiteSettings {
	show_on_front?: string;
	page_on_front?: number;
	page_for_posts?: number;
	posts_per_page?: number;
	blog_public?: number;
	language?: string;
	timezone?: string;
	gmt_offset?: number | string;
	date_format?: string;
	time_format?: string;
}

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

function formatItems( presets: string[], current?: string ) {
	const now = new Date();
	const items = presets.map( ( format ) => ( {
		value: format,
		label: formatExample( format, now ),
	} ) );
	if ( current && ! presets.includes( current ) ) {
		items.push( {
			value: current,
			label: sprintf(
				/* translators: %s: A custom PHP date or time format. */
				__( 'Custom: %s' ),
				current
			),
		} );
	}
	return items;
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
 * there for this view; without that list only the current one is offered.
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

function timezoneItems( current?: string ) {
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

/*
 * A group of settings, like the block's tools panels: a stroke above it and a
 * plain title, with the settings under it.
 */
function Group( { title, children }: { title: string; children: ReactNode } ) {
	const headingId = useId();
	return (
		<section className={ styles.panel } aria-labelledby={ headingId }>
			<Stack direction="column" gap="xl">
				<h3 id={ headingId } className={ styles[ 'panel-title' ] }>
					{ title }
				</h3>
				{ children }
			</Stack>
		</section>
	);
}

/**
 * The site's settings: its identity, its homepage, and the settings that
 * change what visitors see. Edits save with the editor's other changes, as
 * site changes.
 */
export function SettingsView() {
	const settings = useSelect(
		( selectStore ) =>
			selectStore( coreStore ).getEditedEntityRecord(
				'root',
				'site',
				// The site entity is a singleton and has no record key.
				undefined
			) as SiteSettings | undefined,
		[]
	);
	const { editEntityRecord } = useDispatch( coreStore );
	const edit = ( edits: Partial< SiteSettings > ) =>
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
	const pageItems = useMemo(
		() =>
			( pages ?? [] ).map( ( { id, title } ) => ( {
				value: String( id ),
				label:
					decodeEntities( title?.rendered ?? '' ) ||
					__( '(no title)' ),
			} ) ),
		[ pages ]
	);
	const noPage = { value: '0', label: __( 'None' ) };
	const pageItemFor = ( id: unknown ) =>
		pageItems.find( ( item ) => item.value === String( id ) ) ?? null;
	const isStatic = settings?.show_on_front === 'page';
	const isSamePage =
		isStatic &&
		!! Number( settings?.page_on_front ) &&
		Number( settings?.page_on_front ) ===
			Number( settings?.page_for_posts );

	const installedLanguages = useInstalledLanguages();
	const languageItems = useMemo( () => {
		const current = settings?.language ?? '';
		const locales = new Set( [
			'',
			...installedLanguages.filter( ( value ) => value !== 'en_US' ),
		] );
		if ( current !== 'en_US' ) {
			locales.add( current );
		}
		return [ ...locales ].map( ( locale ) => ( {
			// An empty value would read as no selection.
			value: locale || 'en_US',
			label: languageName( locale ),
		} ) );
	}, [ installedLanguages, settings?.language ] );

	const timezones = useMemo(
		() => timezoneItems( settings?.timezone ),
		[ settings?.timezone ]
	);
	const timezone =
		timezones.find( ( item ) => item.value === settings?.timezone ) ?? null;

	if ( ! settings ) {
		return null;
	}

	return (
		<div>
			<Group title={ __( 'Identity' ) }>
				<IdentityView />
			</Group>
			<Group title={ __( 'Homepage' ) }>
				<RadioGroupControl
					label={ __( 'Your homepage displays' ) }
					value={ isStatic ? 'page' : 'posts' }
					onValueChange={ ( value ) =>
						edit( { show_on_front: String( value ) } )
					}
					items={ [
						{ value: 'posts', label: __( 'Your latest posts' ) },
						{ value: 'page', label: __( 'A static page' ) },
					] }
				/>
				{ isStatic && (
					<>
						<SearchableSelectControl
							label={ __( 'Homepage' ) }
							items={ pageItems }
							value={ pageItemFor( settings.page_on_front ) }
							onValueChange={ ( item ) =>
								edit( {
									page_on_front: Number( item?.value ?? 0 ),
								} )
							}
							placeholder={ __( 'Choose a page' ) }
							searchPlaceholder={ __( 'Search pages' ) }
						/>
						<SearchableSelectControl
							label={ __( 'Posts page' ) }
							items={ [ noPage, ...pageItems ] }
							value={
								pageItemFor( settings.page_for_posts ) ?? noPage
							}
							onValueChange={ ( item ) =>
								edit( {
									page_for_posts: Number( item?.value ?? 0 ),
								} )
							}
							searchPlaceholder={ __( 'Search pages' ) }
						/>
					</>
				) }
				{ isSamePage && (
					<Notice.Root intent="warning">
						<Notice.Description>
							{ __(
								'The homepage and the posts page are the same page. Choose a different page for one of them.'
							) }
						</Notice.Description>
					</Notice.Root>
				) }
				<InputControl
					label={ __( 'Posts per page' ) }
					description={ __(
						'How many posts show on the posts page and in archives.'
					) }
					type="number"
					min={ 1 }
					value={ String( settings.posts_per_page ?? '' ) }
					onValueChange={ ( value: string ) => {
						const count = parseInt( value, 10 );
						if ( count > 0 ) {
							edit( { posts_per_page: count } );
						}
					} }
				/>
			</Group>
			<Group title={ __( 'Language and time' ) }>
				<SelectControl
					label={ __( 'Site language' ) }
					description={ __(
						'The language of text your theme and blocks show to visitors.'
					) }
					items={ languageItems }
					value={ settings.language || 'en_US' }
					onValueChange={ ( value ) =>
						edit( {
							language: ! value || value === 'en_US' ? '' : value,
						} )
					}
				/>
				<SearchableSelectControl
					label={ __( 'Timezone' ) }
					items={ timezones }
					value={ timezone }
					onValueChange={ ( item ) =>
						item?.value && edit( { timezone: item.value } )
					}
					placeholder={ utcOffsetLabel( settings.gmt_offset ) }
					searchPlaceholder={ __( 'Search timezones' ) }
				/>
				<SelectControl
					label={ __( 'Date format' ) }
					items={ formatItems( DATE_FORMATS, settings.date_format ) }
					value={ settings.date_format ?? null }
					onValueChange={ ( value ) =>
						value && edit( { date_format: value } )
					}
				/>
				<SelectControl
					label={ __( 'Time format' ) }
					items={ formatItems( TIME_FORMATS, settings.time_format ) }
					value={ settings.time_format ?? null }
					onValueChange={ ( value ) =>
						value && edit( { time_format: value } )
					}
				/>
			</Group>
			<Group title={ __( 'Visibility' ) }>
				<SwitchControl
					label={ __( 'Discourage search engines from indexing' ) }
					description={ __(
						'Search engines decide whether to honor this request.'
					) }
					checked={ Number( settings.blog_public ) === 0 }
					onCheckedChange={ ( checked: boolean ) =>
						edit( { blog_public: checked ? 0 : 1 } )
					}
				/>
			</Group>
			<div className={ styles[ 'panel-footer' ] }>
				<Link href="options-general.php" openInNewTab>
					{ __( 'All settings' ) }
				</Link>
			</div>
		</div>
	);
}

const HOMEPAGE_KEYS = [ 'show_on_front', 'page_on_front', 'page_for_posts' ];

/**
 * Refreshes what the editor knows about the homepage whenever the saved
 * homepage settings change, whatever saved them. The editor and the Pages
 * list read the homepage from the site's base record, which saving the
 * settings doesn't update by itself.
 */
export function refreshHomepageOnSave() {
	let previous: string | undefined;
	subscribe( () => {
		const saved = select( coreStore ).getEntityRecord(
			'root',
			'site',
			// The site entity is a singleton and has no record key.
			undefined
		) as Record< string, unknown > | undefined;
		if ( ! saved ) {
			return;
		}
		const current = JSON.stringify(
			HOMEPAGE_KEYS.map( ( key ) => saved[ key ] )
		);
		const hasChanged = previous !== undefined && previous !== current;
		// Note the values first: the refresh below notifies this listener
		// again, straight away.
		previous = current;
		if ( hasChanged ) {
			dispatch( coreStore ).invalidateResolution( 'getEntityRecord', [
				'root',
				'__unstableBase',
			] );
		}
	}, coreStore );
}
