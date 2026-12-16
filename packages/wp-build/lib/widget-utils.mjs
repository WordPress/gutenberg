import { readdirSync, existsSync, readFileSync } from 'fs';
import path from 'path';

/**
 * Get all widget names from the widgets directory.
 *
 * @param {string} rootDir Root directory of the project.
 * @return {string[]} Array of widget directory names.
 */
export function getAllWidgets( rootDir ) {
	const widgetsPath = path.join( rootDir, 'widgets' );

	try {
		return readdirSync( widgetsPath, { withFileTypes: true } )
			.filter( ( dirent ) => dirent.isDirectory() )
			.map( ( dirent ) => dirent.name );
	} catch {
		// Widgets directory doesn't exist, return empty array
		return [];
	}
}

/**
 * @typedef {Object} WidgetHelpLinkMetadata
 * @property {string} label Link label.
 * @property {string} href  Link destination.
 */

/**
 * @typedef {Object} WidgetHelpMetadata
 * @property {string}                   content Help content; may carry `em`/`strong`.
 * @property {WidgetHelpLinkMetadata[]} [links] Links contextual to the note.
 */

/**
 * @typedef {Object} WidgetActionMetadata
 * @property {string}                id             Stable identifier, local to the widget type.
 * @property {string}                label          Human-readable label. Translatable.
 * @property {string}                [icon]         Registered icon name (`collection/icon-name`).
 * @property {'high'|'medium'|'low'} [relevance]    How relevant the action is among the widget's actions.
 * @property {string}                href           Destination the action points at.
 * @property {string|boolean}        [download]     Download the destination; a string sets the filename.
 * @property {boolean}               [openInNewTab] Open the destination in a new browser tab.
 */

/**
 * @typedef {Object} WidgetAttributeMetadata
 * @property {string}                id            Attribute key, unique within the widget.
 * @property {string}                [type]        DataViews field type, or a registered field type name.
 * @property {string}                [label]       Human-readable label. Translatable.
 * @property {string}                [description] Longer description. Translatable.
 * @property {'high'|'medium'|'low'} [relevance]   How prominently a host surfaces the attribute.
 */

/**
 * @typedef {Object} WidgetExampleMetadata
 * @property {Record<string, unknown>} [attributes] Attribute values hosts preview the widget with, and apply to a new instance.
 */

/**
 * @typedef {Object} WidgetMetadata
 * @property {string}                                    name                  Widget namespaced identifier.
 * @property {string}                                    [title]               Human-readable title.
 * @property {string}                                    [description]         Short description.
 * @property {WidgetHelpMetadata}                        [help]                Contextual help note for compact surfaces.
 * @property {string}                                    [icon]                Registered icon name (`collection/icon-name`).
 * @property {WidgetActionMetadata[]}                    [actions]             Declarative actions the widget exposes.
 * @property {WidgetAttributeMetadata[]}                 [attributes]          Attribute schema, the JSON-expressible subset of a DataViews `Field`.
 * @property {WidgetExampleMetadata}                     [example]             Structured example: `attributes` as plain JSON values.
 * @property {string}                                    [category]            Grouping category.
 * @property {'framed' | 'content-bleed' | 'full-bleed'} [presentation]        Authoring intent about how the widget wants to render.
 * @property {boolean}                                   [hideTitleFromVision] Hide the title from view, keeping it for assistive technology.
 * @property {string[]}                                  [keywords]            Search aliases used to match the widget.
 * @property {string}                                    [textdomain]          Gettext text domain for translations.
 */

/**
 * Get widget metadata from widget.json.
 *
 * @param {string} rootDir    Root directory of the project.
 * @param {string} widgetName Widget name.
 * @return {WidgetMetadata|null} Widget metadata object or null if not found.
 */
export function getWidgetMetadata( rootDir, widgetName ) {
	const widgetJsonPath = path.join(
		rootDir,
		'widgets',
		widgetName,
		'widget.json'
	);

	if ( ! existsSync( widgetJsonPath ) ) {
		return null;
	}

	let metadata;
	try {
		metadata = /** @type {WidgetMetadata} */ (
			JSON.parse( readFileSync( widgetJsonPath, 'utf8' ) )
		);
	} catch {
		return null;
	}

	if ( ! metadata || ! metadata.name ) {
		return null;
	}

	return metadata;
}

/**
 * Supported source extensions for widget entry files, in priority order.
 * Must stay aligned with SOURCE_EXTENSIONS in source-files.mjs.
 */
const WIDGET_EXTENSIONS = [
	'tsx',
	'ts',
	'mts',
	'cts',
	'jsx',
	'js',
	'mjs',
	'cjs',
];

/**
 * @typedef {Object} WidgetFiles
 * @property {boolean} hasRender Whether render entry file exists.
 * @property {boolean} hasWidget Whether widget entry file exists.
 */

/**
 * Check if a widget has specific files.
 *
 * @param {string} widgetDirectory Widget directory path.
 * @return {WidgetFiles} Object with boolean flags for widget files.
 */
export function getWidgetFiles( widgetDirectory ) {
	const entries = readdirSync( widgetDirectory );

	/** @param {string} baseName */
	const hasEntry = ( baseName ) =>
		WIDGET_EXTENSIONS.some( ( ext ) =>
			entries.includes( `${ baseName }.${ ext }` )
		);

	return {
		hasRender: hasEntry( 'render' ),
		hasWidget: hasEntry( 'widget' ),
	};
}
