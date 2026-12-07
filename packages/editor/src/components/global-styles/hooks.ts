import { useMemo, useCallback } from '@wordpress/element';
import {
	mergeGlobalStyles,
	getStyle,
	getSetting,
	type GlobalStylesConfig,
} from '@wordpress/global-styles-engine';
import { store as coreStore } from '@wordpress/core-data';
import { useSelect, useDispatch } from '@wordpress/data';
import { __ } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';
import { privateApis as blockEditorPrivateApis } from '@wordpress/block-editor';
import { unlock } from '../../lock-unlock';

const { cleanEmptyObject } = unlock( blockEditorPrivateApis );

/**
 * Hook to fetch and manage user global styles config
 */
function useGlobalStylesUserConfig() {
	const { globalStylesId, isReady, settings, styles, _links } = useSelect(
		( select ) => {
			const {
				getEntityRecord,
				getEditedEntityRecord,
				hasFinishedResolution,
				canUser,
			} = select( coreStore );
			const _globalStylesId =
				select( coreStore ).__experimentalGetCurrentGlobalStylesId();

			let record: GlobalStylesConfig | undefined;

			/*
			 * Ensure that the global styles ID request is complete by testing `_globalStylesId`,
			 * before firing off the `canUser` OPTIONS request for user capabilities, otherwise it will
			 * fetch `/wp/v2/global-styles` instead of `/wp/v2/global-styles/{id}`.
			 * NOTE: Please keep in sync any preload paths sent to `block_editor_rest_api_preload()`,
			 * or set using the `block_editor_rest_api_preload_paths` filter, if this changes.
			 */
			const userCanEditGlobalStyles = _globalStylesId
				? canUser( 'update', {
						kind: 'root',
						name: 'globalStyles',
						id: _globalStylesId,
					} )
				: null;

			if (
				_globalStylesId &&
				/*
				 * Test that the OPTIONS request for user capabilities is complete
				 * before fetching the global styles entity record.
				 * This is to avoid fetching the global styles entity unnecessarily.
				 */
				typeof userCanEditGlobalStyles === 'boolean'
			) {
				/*
				 * Fetch the global styles entity record based on the user's capabilities.
				 * The default context is `edit` for users who can edit global styles.
				 * Otherwise, the context is `view`.
				 * NOTE: There is an equivalent conditional check using `current_user_can()` in the backend
				 * to preload the global styles entity. Please keep in sync any preload paths sent to `block_editor_rest_api_preload()`,
				 * or set using `block_editor_rest_api_preload_paths` filter, if this changes.
				 */
				if ( userCanEditGlobalStyles ) {
					record = getEditedEntityRecord(
						'root',
						'globalStyles',
						_globalStylesId
					) as typeof record;
				} else {
					record = getEntityRecord(
						'root',
						'globalStyles',
						_globalStylesId,
						{ context: 'view' }
					) as typeof record;
				}
			}

			let hasResolved = false;
			if (
				hasFinishedResolution(
					'__experimentalGetCurrentGlobalStylesId'
				)
			) {
				if ( _globalStylesId ) {
					hasResolved = userCanEditGlobalStyles
						? hasFinishedResolution( 'getEditedEntityRecord', [
								'root',
								'globalStyles',
								_globalStylesId,
							] )
						: hasFinishedResolution( 'getEntityRecord', [
								'root',
								'globalStyles',
								_globalStylesId,
								{ context: 'view' },
							] );
				} else {
					hasResolved = true;
				}
			}

			return {
				globalStylesId: _globalStylesId,
				isReady: hasResolved,
				settings: record?.settings,
				styles: record?.styles,
				_links: record?._links,
			};
		},
		[]
	);

	const { getEditedEntityRecord } = useSelect( coreStore );
	const { editEntityRecord } = useDispatch( coreStore );

	const config = useMemo( () => {
		return {
			settings: settings ?? {},
			styles: styles ?? {},
			_links: _links ?? {},
		};
	}, [ settings, styles, _links ] );

	const setConfig = useCallback(
		/**
		 * Set the global styles config.
		 * @param callbackOrObject   If the callbackOrObject is a function, pass the current config to the callback so the consumer can merge values.
		 *                           Otherwise, overwrite the current config with the incoming object.
		 * @param options            Options for editEntityRecord Core selector.
		 * @param options.undoIgnore Whether to ignore the edit in undo history.
		 * @param options.isCached   Whether the edit is cached.
		 */
		(
			callbackOrObject:
				| GlobalStylesConfig
				| ( (
						currentConfig: GlobalStylesConfig
				  ) => GlobalStylesConfig ),
			options: { undoIgnore?: boolean; isCached?: boolean } = {}
		) => {
			const record = getEditedEntityRecord(
				'root',
				'globalStyles',
				globalStylesId!
			) as GlobalStylesConfig | undefined;

			const currentConfig = {
				styles: record?.styles ?? {},
				settings: record?.settings ?? {},
				_links: record?._links ?? {},
			};

			const updatedConfig =
				typeof callbackOrObject === 'function'
					? callbackOrObject( currentConfig )
					: callbackOrObject;

			editEntityRecord(
				'root',
				'globalStyles',
				globalStylesId!,
				{
					styles: cleanEmptyObject( updatedConfig.styles ) || {},
					settings: cleanEmptyObject( updatedConfig.settings ) || {},
					_links: cleanEmptyObject( updatedConfig._links ) || {},
				},
				options
			);
		},
		[ globalStylesId, editEntityRecord, getEditedEntityRecord ]
	);

	return [ isReady, config, setConfig ] as const;
}

/**
 * Hook to fetch base/theme global styles config
 */
function useGlobalStylesBaseConfig() {
	const baseConfig = useSelect(
		( select ) =>
			select(
				coreStore
			).__experimentalGetCurrentThemeBaseGlobalStyles() as
				GlobalStylesConfig | undefined,
		[]
	);
	return [ !! baseConfig, baseConfig ] as const;
}

/**
 * Hook to get merged global styles configuration
 *
 * @return Object containing merged, base, user configs and setUser function
 *         { merged, base, user, setUser }
 */
export function useGlobalStyles() {
	const [ isUserConfigReady, userConfig, setUserConfig ] =
		useGlobalStylesUserConfig();
	const [ isBaseConfigReady, baseConfig ] = useGlobalStylesBaseConfig();

	const merged = useMemo( () => {
		if ( ! isUserConfigReady || ! isBaseConfigReady ) {
			return {};
		}
		return mergeGlobalStyles( baseConfig || {}, userConfig );
	}, [ isUserConfigReady, isBaseConfigReady, baseConfig, userConfig ] );

	return {
		merged,
		base: baseConfig || {},
		user: userConfig,
		setUser: setUserConfig,
		isReady: isUserConfigReady && isBaseConfigReady,
	};
}

/**
 * Hook to clear the global styles customizations, with a snackbar that puts
 * them back.
 *
 * What is being cleared is read from the store at the moment of the reset
 * rather than from the last render, so the snackbar also restores
 * customizations that are already saved in the database and have no unsaved
 * edits.
 *
 * @return {Object} Object containing whether there is anything to reset and the
 *                  reset function { canReset, resetGlobalStyles }
 */
export function useGlobalStylesReset() {
	const { user: userConfig, setUser: setUserConfig } = useGlobalStyles();
	const { createSuccessNotice } = useDispatch( noticesStore );

	const canReset =
		Object.keys( userConfig?.styles ?? {} ).length > 0 ||
		Object.keys( userConfig?.settings ?? {} ).length > 0;

	const resetGlobalStyles = useCallback( () => {
		let customizations: Pick< GlobalStylesConfig, 'styles' | 'settings' >;

		setUserConfig( ( currentConfig ) => {
			// The callback receives the config as it stands in the store, which
			// includes anything saved in the database that has no unsaved
			// edits. Hold on to it so the notice can put it back.
			customizations = {
				styles: currentConfig.styles,
				settings: currentConfig.settings,
			};

			// Spread the current config so that `_links` is left as it is: it
			// describes the record, and is not a customization to clear.
			return { ...currentConfig, styles: {}, settings: {} };
		} );

		createSuccessNotice( __( 'Custom styles reset.' ), {
			type: 'snackbar',
			id: 'global-styles-reset',
			actions: [
				{
					label: __( 'Undo' ),
					onClick: () =>
						setUserConfig( ( currentConfig ) => ( {
							...currentConfig,
							...customizations,
						} ) ),
				},
			],
		} );
	}, [ setUserConfig, createSuccessNotice ] );

	return { canReset, resetGlobalStyles };
}

/**
 * Hook to get a style value from global styles
 *
 * @param path      Style path (e.g., 'color.background')
 * @param blockName Optional block name
 * @return Style value
 */
export function useStyle( path: string, blockName?: string ) {
	const { merged } = useGlobalStyles();
	return useMemo(
		() => getStyle( merged, path, blockName ),
		[ merged, path, blockName ]
	);
}

/**
 * Hook to get a setting value from global styles
 *
 * @param path      Setting path (e.g., 'spacing.blockGap')
 * @param blockName Optional block name
 * @return Setting value
 */
export function useSetting( path: string, blockName?: string ) {
	const { merged } = useGlobalStyles();
	return useMemo(
		() => getSetting( merged, path, blockName ),
		[ merged, path, blockName ]
	);
}
