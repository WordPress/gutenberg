import type {
	Context,
	ContextualField,
	OmitNevers,
	PostStatus,
	RenderedText,
	Updatable,
} from './helpers';
import type { Attachment } from './attachment';
import type { Base, TemplatePartArea, TemplateType } from './base';
import type { Comment } from './comment';
import type {
	FontCollection,
	CollectionFontFamily,
	CollectionFontFace,
} from './font-collection';
import type { FontFamily, FontFace, WpFontFamily } from './font-family';
import type { GlobalStyles, GlobalStylesUpdate } from './global-styles';
import type { GlobalStylesRevision } from './global-styles-revision';
import type { Icon } from './icon';
import type { IconCollection } from './icon-collection';
import type { MenuLocation } from './menu-location';
import type { NavMenu } from './nav-menu';
import type { NavMenuItem } from './nav-menu-item';
import type { Page } from './page';
import type { Plugin } from './plugin';
import type { Post } from './post';
import type { PostStatusObject } from './post-status';
import type { PostRevision } from './post-revision';
import type { Settings } from './settings';
import type { Sidebar } from './sidebar';
import type { Taxonomy } from './taxonomy';
import type { Term } from './term';
import type { Theme } from './theme';
import type { User } from './user';
import type { Type } from './type';
import type { Widget } from './widget';
import type { WidgetType } from './widget-type';
import type { Block } from './block';
import type {
	MEDIA_RAW_ATTRIBUTES,
	MENU_ITEM_RAW_ATTRIBUTES,
	POST_RAW_ATTRIBUTES,
} from '../entities';
import type { Navigation } from './navigation';
import type { WpTemplate } from './wp-template';
import type { WpTemplatePart } from './wp-template-part';

export type { BaseEntityRecords } from './base-entity-records';

export type {
	Attachment,
	Base as UnstableBase,
	Block,
	CollectionFontFace,
	CollectionFontFamily,
	Comment,
	Context,
	ContextualField,
	FontCollection,
	FontFace,
	FontFamily,
	GlobalStyles,
	GlobalStylesUpdate,
	GlobalStylesRevision,
	Icon,
	IconCollection,
	MenuLocation,
	NavMenu,
	NavMenuItem,
	Navigation,
	OmitNevers,
	Page,
	Plugin,
	Post,
	PostRevision,
	PostStatus,
	PostStatusObject,
	RenderedText,
	Settings,
	Sidebar,
	Taxonomy,
	TemplatePartArea,
	TemplateType,
	Term,
	Theme,
	Type,
	Updatable,
	User,
	Widget,
	WidgetType,
	WpFontFamily,
	WpTemplate,
	WpTemplatePart,
};

/**
 * An interface that may be extended to add types for new entities. Each entry
 * must be a union of entity definitions adhering to the EntityInterface type.
 *
 * Example:
 *
 * ```ts
 * import type { Context } from '@wordpress/core-data';
 * // ...
 *
 * interface Client {
 *   id: number;
 *   name: string;
 *   // ...
 * }
 *
 * interface Order< C extends Context > {
 *   id: number;
 *   name: string;
 *   // ...
 * }
 *
 * declare module '@wordpress/core-data' {
 *     export interface PerPackageEntityRecords< C extends Context > {
 *         myPlugin: Client | Order<C>>
 *     }
 * }
 *
 * const c = getEntityRecord<Order>( 'myPlugin', 'order', 15 );
 * // c is of the type Order
 * ```
 */
export interface PerPackageEntityRecords< C extends Context > {
	core:
		| Base< C >
		| Attachment< C >
		| Comment< C >
		| FontCollection< C >
		| GlobalStyles< C >
		| GlobalStylesRevision< C >
		| Icon< C >
		| IconCollection< C >
		| MenuLocation< C >
		| NavMenu< C >
		| NavMenuItem< C >
		| Page< C >
		| Plugin< C >
		| Post< C >
		| PostStatusObject< C >
		| PostRevision< C >
		| Settings< C >
		| Sidebar< C >
		| Taxonomy< C >
		| Term< C >
		| Theme< C >
		| User< C >
		| Type< C >
		| Widget< C >
		| WidgetType< C >
		| WpFontFamily< C >
		| Block< C >
		| Navigation< C >
		| WpTemplate< C >
		| WpTemplatePart< C >;
}

/**
 * A union of all known record types.
 */
export type EntityRecord< C extends Context = 'edit' > =
	PerPackageEntityRecords< C >[ keyof PerPackageEntityRecords< C > ];

/**
 * The names the `root` kind knows about, and the record each one returns.
 *
 * Declared separately from `EntityRecordTypes` so a plugin can merge a name
 * into this kind on its own. Redeclaring `root` on `EntityRecordTypes` itself
 * would fail, because merged interface properties have to have identical
 * types.
 */
export interface RootEntityRecordTypes< C extends Context > {
	comment: Comment< C >;
	fontCollection: FontCollection< C >;
	globalStyles: GlobalStyles< C >;
	icon: Icon< C >;
	iconCollection: IconCollection< C >;
	menu: NavMenu< C >;
	/*
	 * The settings endpoint returns every setting registered with
	 * `show_in_rest`, including those added by plugins, so keys beyond the
	 * core settings are readable as `unknown`.
	 */
	site: Settings< C > & { [ setting: string ]: unknown };
	taxonomy: Taxonomy< C >;
	widgetType: WidgetType< C >;
}

/**
 * The post types the map knows about, and the record each one returns.
 *
 * A custom post type is added by merging into this interface.
 *
 * @see RootEntityRecordTypes
 */
export interface PostTypeEntityRecordTypes< C extends Context > {
	attachment: Attachment< C >;
	page: Page< C >;
	post: Post< C >;
	wp_block: Block< C >;
	wp_font_family: WpFontFamily< C >;
	wp_navigation: Navigation< C >;
	wp_template: WpTemplate< C >;
	wp_template_part: WpTemplatePart< C >;
}

/**
 * The taxonomies the map knows about, and the record each one returns.
 *
 * `loadTaxonomyEntities` registers every taxonomy the REST API lists, and
 * unless a taxonomy sets its own `rest_controller_class`, the terms controller
 * serves it. So any taxonomy name resolves to `Term`, including a name only
 * known at runtime, such as one read from a block attribute. A plugin whose
 * taxonomy adds fields merges in a record that extends `Term`. One served by a
 * controller that returns a different shape is not described by `Term`.
 *
 * @see RootEntityRecordTypes
 */
export interface TaxonomyEntityRecordTypes< C extends Context > {
	[ name: string ]: Term< C >;
}

/**
 * Maps an entity's `kind` and `name` to the record type it returns.
 *
 * `getEntityRecord( 'postType', 'post', 1 )` names the record it wants with
 * two strings. Without this map those strings are just `string`, so the
 * selector can only promise `EntityRecord` — the union of every known record
 * type — and reading a property off the result fails unless that property
 * exists on all of them.
 *
 * The map is intentionally open: entities are registered at runtime, so a
 * `kind`/`name` pair missing here keeps resolving to the union rather than
 * raising an error. Custom post types and plugin entities therefore behave
 * exactly as they did before.
 *
 * A plugin registering a whole new kind merges into this interface, the same
 * way it would extend `PerPackageEntityRecords`:
 *
 * ```ts
 * declare module '@wordpress/core-data' {
 *     export interface EntityRecordTypes< C extends Context > {
 *         myPlugin: { order: Order< C > };
 *     }
 * }
 * ```
 *
 * A plugin adding a name to a kind that already exists merges into that
 * kind's own interface instead:
 *
 * ```ts
 * declare module '@wordpress/core-data' {
 *     export interface PostTypeEntityRecordTypes< C extends Context > {
 *         product: Product< C >;
 *     }
 *     export interface TaxonomyEntityRecordTypes< C extends Context > {
 *         genre: Term< C >;
 *     }
 * }
 * ```
 *
 * @see EntityRecordOf
 */
export interface EntityRecordTypes< C extends Context > {
	root: RootEntityRecordTypes< C >;
	postType: PostTypeEntityRecordTypes< C >;
	taxonomy: TaxonomyEntityRecordTypes< C >;
}

/**
 * The entity kinds the map knows about. Keys do not vary by context, so the
 * lookup is done against a single context.
 */
export type EntityKind = keyof EntityRecordTypes< 'edit' >;

/**
 * The entity names the map knows about for a given kind.
 */
export type EntityNameOf< Kind extends EntityKind > =
	keyof EntityRecordTypes< 'edit' >[ Kind ] & string;

/**
 * Resolves a `kind`/`name` pair to the record type it returns.
 *
 * Only accepts pairs the map knows about. Selectors express the fallback for
 * everything else through overload resolution instead: a pair that fails these
 * constraints matches the original, wider signature, so entities registered at
 * runtime behave exactly as they did before the map existed.
 */
export type EntityRecordOf<
	Kind extends EntityKind,
	Name extends EntityNameOf< Kind >,
	C extends Context = 'edit',
	/*
	 * `Name` is constrained against the `'edit'` map. The keys do not vary by
	 * context, but TypeScript cannot see that, so the lookup is re-narrowed
	 * against the map for the context actually being resolved.
	 */
> = EntityRecordTypes< C >[ Kind ][ LookupName<
	keyof EntityRecordTypes< C >[ Kind ],
	Name
> &
	keyof EntityRecordTypes< C >[ Kind ] ];

/**
 * The name to look up in a kind's map.
 *
 * A JavaScript caller often passes a name typed `any`, such as a block
 * attribute. When every name of the kind resolves to the same record, as with
 * taxonomies, `any` is looked up as `string` and resolves to that record.
 * Otherwise it stays `any`, as before the map existed.
 */
type LookupName< Keys, Name > = 0 extends 1 & Name
	? string extends Keys
		? string
		: any
	: Name;

/**
 * The context a `root` entity is fetched in when the call names none.
 *
 * Mirrors the `baseURLParams` each entity is registered with in
 * `entities.js`. An entity registered without a `context` sends no such
 * parameter, so the REST API applies its own default of `view`.
 *
 * @see EntityContextDefaults
 */
export interface RootEntityContexts {
	comment: 'edit';
	fontCollection: 'view';
	globalStyles: 'edit';
	icon: 'view';
	iconCollection: 'view';
	menu: 'edit';
	site: 'view';
	taxonomy: 'edit';
	widgetType: 'edit';
}

/**
 * The context a post type is fetched in when the call names none.
 *
 * `loadPostTypeEntities` registers every post type with `context: 'edit'`, so
 * each post type the map knows about is listed with it. A post type a plugin
 * adds declares its own, since it may be registered with `addEntities` in
 * another context. One that declares none resolves to every context.
 *
 * @see EntityContextDefaults
 */
export interface PostTypeEntityContexts {
	attachment: 'edit';
	page: 'edit';
	post: 'edit';
	wp_block: 'edit';
	wp_font_family: 'edit';
	wp_navigation: 'edit';
	wp_template: 'edit';
	wp_template_part: 'edit';
}

/**
 * The context a taxonomy is fetched in when the call names none.
 *
 * `loadTaxonomyEntities` registers every taxonomy with `context: 'edit'`.
 *
 * @see EntityContextDefaults
 */
export interface TaxonomyEntityContexts {
	[ name: string ]: 'edit';
}

/**
 * Maps a `kind`/`name` pair to the context it is fetched in when the call
 * names none.
 *
 * A call passes no `context` far more often than it passes one, so the type it
 * gets back in that case is decided here rather than assumed. `addEntities()`
 * takes a `baseURLParams`, and an entity registered with `context: 'view'`
 * serialises the view fields however the call is written -- typing those
 * results as `edit` would offer fields the response does not carry.
 *
 * A pair with no entry resolves to every context, so the fields common to all
 * three stay readable and the edit-only ones do not. A plugin narrows that by
 * merging its own pairs in, the same way it extends `EntityRecordTypes`.
 *
 * @see DefaultContextOf
 */
export interface EntityContextDefaults {
	root: RootEntityContexts;
	postType: PostTypeEntityContexts;
	taxonomy: TaxonomyEntityContexts;
}

/**
 * The context a `kind`/`name` pair is fetched in when the call names none.
 *
 * Falls back to every context for a pair the map does not cover, which is the
 * conservative answer: the entity is registered at runtime, so its
 * `baseURLParams` are not knowable here.
 */
export type DefaultContextOf<
	Kind extends EntityKind,
	Name extends EntityNameOf< Kind >,
> = DefaultContextOfName< Kind, Name >;

/*
 * Kept separate from `DefaultContextOf` so `Name` carries no constraint here:
 * TypeScript resolves an `any` name against the constraint rather than the
 * map, which would lose the taxonomy context.
 */
type DefaultContextOfName< Kind, Name > =
	Kind extends keyof EntityContextDefaults
		? ContextOfName<
				EntityContextDefaults[ Kind ],
				LookupName< keyof EntityContextDefaults[ Kind ], Name >
			>
		: Context;

type ContextOfName< Contexts, Key > = Key extends keyof Contexts
	? Contexts[ Key ] extends Context
		? Contexts[ Key ]
		: Context
	: Context;

/**
 * The contexts a query's `context` property can hold.
 *
 * A literal, or a union of them, is the context the request will use. Anything
 * wider -- `string`, `any`, an optional property -- could still be any of the
 * three at runtime.
 */
type ContextsOf< Requested > = Context extends Requested
	? Context
	: Requested extends Context
		? Requested
		: Context;

/**
 * Resolves the context a query asks for.
 *
 * Only an inline object keeps `context` as a literal: assigning that same
 * object to a variable widens the property to `string` at the declaration,
 * before the call is made. A query with no `context` falls back to `Default`,
 * the context the entity is registered to be fetched in.
 *
 * Each member of a union query is resolved on its own, because `keyof` over a
 * union is the intersection of its keys -- a `{ context: 'view' } | { per_page:
 * number }` query would otherwise look like it carries no `context` at all and
 * fall back to the default.
 */
type ContextOfQuery< Query, Default extends Context > = Query extends unknown
	? 'context' extends keyof Query
		? ContextsOf< Query[ 'context' & keyof Query ] >
		: Default
	: never;

/**
 * Resolves a `kind`/`name` pair to its record in each of the given contexts.
 *
 * `ContextualField` distributes over the contexts a field is available in, not
 * over `C`, so a record instantiated at `'view' | 'edit'` would carry the
 * edit-only fields. Distributing here returns a union of records instead, so
 * only the fields every context serialises can be read.
 */
type EntityRecordInContexts<
	Kind extends EntityKind,
	Name extends EntityNameOf< Kind >,
	C extends Context,
> = C extends Context ? EntityRecordOf< Kind, Name, C > : never;

/**
 * The fields an entity lists in its `rawAttributes` config in `entities.ts`.
 * `getRawEntityRecord`, and so `getEditedEntityRecord`, replaces only these
 * fields with their `raw` string; every other field keeps the shape the REST
 * API returned.
 */
export type RawAttributesOf< Kind, Name > = Kind extends 'postType'
	? ( typeof POST_RAW_ATTRIBUTES )[ number ]
	: Kind extends 'root'
		? Name extends 'media'
			? ( typeof MEDIA_RAW_ATTRIBUTES )[ number ]
			: Name extends 'menuItem'
				? ( typeof MENU_ITEM_RAW_ATTRIBUTES )[ number ]
				: never
		: never;

/**
 * A field listed in `rawAttributes`, as `getRawEntityRecord` returns it: when
 * the value carries `raw`, the selector replaces it with that string, with or
 * without `rendered` beside it. A value without `raw`, such as a title in the
 * view context, is kept as the REST API returned it.
 */
type RawValue< Value > = Value extends { raw: infer Raw } ? Raw : Value;

/**
 * A record as `getRawEntityRecord` returns it. A field listed in `RawFields`
 * holds its raw string; every other field keeps the shape the REST API
 * returned.
 */
export type RawRecord< RecordType, RawFields extends PropertyKey > = {
	[ K in keyof RecordType ]: K extends RawFields
		? RawValue< RecordType[ K ] >
		: RecordType[ K ];
};

/**
 * A record merged with its edits, as `getEditedEntityRecord` returns it. A
 * field listed in `RawFields` holds its raw string. Any other rendered field
 * keeps its object until it is edited, and edits pass a string, so it may
 * hold either.
 */
export type EditedRecord< RecordType, RawFields extends PropertyKey > = {
	[ K in keyof RecordType ]: K extends RawFields
		? RawValue< RecordType[ K ] >
		: RecordType[ K ] extends RenderedText< any >
			? RecordType[ K ] | string
			: RecordType[ K ];
};

/**
 * Resolves a `kind`/`name` pair against the query it was requested with.
 *
 * `context` selects which fields the REST API serialises, so a `'view'`
 * request must not be typed with the edit-context fields.
 *
 * `_fields` limits the record to the fields it names. When those names are
 * literal, as in `{ _fields: 'id,slug' }`, the record is narrowed to exactly
 * those fields. When they are not known at compile time, any field may be
 * missing, so the record is recursively partial instead.
 */
export type EntityRecordOfQuery<
	Kind extends EntityKind,
	Name extends EntityNameOf< Kind >,
	Query,
> = Query extends unknown
	? '_fields' extends keyof Query
		? ProjectedFields<
				EntityRecordInContexts<
					Kind,
					Name,
					ContextOfQuery< Query, DefaultContextOf< Kind, Name > >
				>,
				Query[ '_fields' & keyof Query ]
			>
		: EntityRecordInContexts<
				Kind,
				Name,
				ContextOfQuery< Query, DefaultContextOf< Kind, Name > >
			>
	: never;

/**
 * The record `getEntityRecord` returns for a query. With `_fields`, the
 * selector projects whatever an earlier request cached for that ID, without
 * waiting for the fields this query names, so each of them may still be
 * missing while it loads. Without `_fields`, it returns only a complete
 * record. `getEntityRecords` stores its results per query, so it uses
 * `EntityRecordOfQuery` directly.
 */
export type EntityRecordOfSingleQuery<
	Kind extends EntityKind,
	Name extends EntityNameOf< Kind >,
	Query,
> = Query extends unknown
	? '_fields' extends keyof Query
		? MayBePending< Kind, Name, Query, Query[ '_fields' & keyof Query ] >
		: EntityRecordOfQuery< Kind, Name, Query >
	: never;

/**
 * Makes the fields of each `_fields` alternative optional, keeping an
 * `undefined` alternative, which requests the full record, complete.
 */
type MayBePending<
	Kind extends EntityKind,
	Name extends EntityNameOf< Kind >,
	Query,
	Fields,
> = 0 extends 1 & Fields
	? EntityRecordOfQuery< Kind, Name, Query >
	: Fields extends undefined
		? EntityRecordOfQuery< Kind, Name, Omit< Query, '_fields' > >
		: Partial<
				EntityRecordOfQuery<
					Kind,
					Name,
					Omit< Query, '_fields' > & { _fields: Fields }
				>
			>;

/**
 * Makes projected object fields optional. Arrays stay intact because the
 * runtime `_fields` projection treats them as terminal values rather than
 * projecting fields within each element.
 */
type DeepPartial< T > = T extends readonly unknown[]
	? T
	: T extends object
		? { [ K in keyof T ]?: DeepPartial< T[ K ] > }
		: T;

/**
 * Splits a comma-separated `_fields` string the way the runtime does: on the
 * commas alone, without trimming, so `'id, slug'` names `' slug'`.
 */
type SplitFields< S extends string > =
	S extends `${ infer Head },${ infer Tail }`
		? Head | SplitFields< Tail >
		: S;

/**
 * Projects the record once for each value `_fields` may hold, so
 * `cond ? 'id,slug' : 'id,title'` gives one shape per branch rather than one
 * that requires every field either branch names. An `undefined` value applies
 * no projection, so it keeps the full record.
 */
type ProjectedFields< RecordType, Fields > = 0 extends 1 & Fields
	? DeepPartial< RecordType >
	: Fields extends undefined
		? RecordType
		: Fields extends unknown
			? ProjectedRecord< RecordType, FieldPathsOf< Fields > >
			: never;

/**
 * The field paths a `_fields` value names, as a comma-separated string or a
 * tuple. Resolves to `never` when the names are not known at compile time,
 * which includes an array that is not a tuple: `( 'id' | 'title' )[]` may hold
 * only `'id'`, so it does not promise that `title` is present.
 */
type FieldPathsOf< Fields > = Fields extends string
	? string extends Fields
		? never
		: SplitFields< Fields >
	: Fields extends readonly ( infer Field )[]
		? number extends Fields[ 'length' ]
			? never
			: Field extends string
				? string extends Field
					? never
					: Field
				: never
		: never;

/**
 * The top-level field a path such as `_links.version-history.href` reads.
 */
type TopLevelField< Path extends string > =
	Path extends `${ infer Field }.${ string }` ? Field : Path;

/**
 * Keeps only the fields `_fields` names. A field named in full keeps its
 * type; a field named only through a nested path keeps just what that path
 * reaches, so it becomes recursively partial.
 */
type ProjectedRecord< RecordType, Paths > = [ Paths ] extends [ never ]
	? DeepPartial< RecordType >
	: RecordType extends unknown
		? {
				[
					K in keyof RecordType as K extends TopLevelField<
						Paths & string
					>
						? K
						: never
				]: K extends Paths
					? RecordType[ K ]
					: DeepPartial< RecordType[ K ] >;
			} & ProjectedIndexedFields< RecordType, Paths >
		: never;

/**
 * The fields `_fields` names that only a string index signature covers, such
 * as a plugin's setting on the `site` record. They keep the index signature's
 * value type, so `_fields: 'gutenberg-experiments'` can still read that
 * setting. A record without an index signature gains nothing.
 */
type ProjectedIndexedFields< RecordType, Paths > =
	string extends keyof RecordType
		? {
				[
					K in Exclude<
						TopLevelField< Paths & string >,
						DeclaredKeys< RecordType >
					>
				]: K extends Paths
					? RecordType[ K & keyof RecordType ]
					: DeepPartial< RecordType[ K & keyof RecordType ] >;
			}
		: unknown;

/**
 * The keys a record declares by name, leaving out its index signatures.
 */
type DeclaredKeys< RecordType > = keyof {
	[
		K in keyof RecordType as string extends K
			? never
			: number extends K
				? never
				: K
	]: unknown;
};
