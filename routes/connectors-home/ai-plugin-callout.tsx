import { Button } from '@wordpress/components';
import { store as coreStore } from '@wordpress/core-data';
import { useSelect, useDispatch } from '@wordpress/data';
import {
	createInterpolateElement,
	useEffect,
	useRef,
	useState,
} from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';
import { addQueryArgs } from '@wordpress/url';
import { Card, Link, Stack, Text } from '@wordpress/ui';
import { getConnectorData } from './default-connectors';
import { WpLogoDecoration } from './wp-logo-decoration';
import {
	installPluginViaWpUpdates,
	isFilesystemUnavailableError,
} from './use-connector-plugin';
import type {
	InstallButtonClickEvent,
	PluginStatus,
} from './use-connector-plugin';

const AI_PLUGIN_SLUG = 'ai';
const AI_PLUGIN_PAGE_SLUG = 'ai-wp-admin';
const AI_PLUGIN_ID = 'ai/ai';
const AI_PLUGIN_URL = 'https://wordpress.org/plugins/ai/';

const connectorDataValues = Object.values( getConnectorData() );
const hasAiProviders = connectorDataValues.some(
	( c ) => c.type === 'ai_provider'
);
const aiProviderSettingNames: string[] = [];
for ( const c of connectorDataValues ) {
	if ( c.type === 'ai_provider' && c.authentication.method === 'api_key' ) {
		aiProviderSettingNames.push( c.authentication.settingName );
	}
}

export function AiPluginCallout() {
	const [ isBusy, setIsBusy ] = useState( false );
	const [ justActivated, setJustActivated ] = useState( false );
	const actionButtonRef = useRef< HTMLButtonElement >( null );

	// Restore focus to the button after install/activate completes.
	useEffect( () => {
		if ( justActivated ) {
			actionButtonRef.current?.focus();
		}
	}, [ justActivated ] );

	// Server-side initial state — true if any provider was already connected at page load.
	const initialHasConnectedProvider = useRef(
		connectorDataValues.some(
			( c ) =>
				c.type === 'ai_provider' &&
				c.authentication.method === 'api_key' &&
				c.authentication.isConnected
		)
	).current;

	const {
		pluginStatus,
		canInstallPlugins,
		canManagePlugins,
		hasConnectedProvider,
	} = useSelect( ( select ) => {
		const store = select( coreStore );

		const canCreate = !! store.canUser( 'create', {
			kind: 'root',
			name: 'plugin',
		} );

		// Reactive check: any AI provider setting has a non-empty value.
		const siteSettings = store.getEntityRecord( 'root', 'site' ) as
			Record< string, string > | undefined;
		const hasConnected =
			initialHasConnectedProvider ||
			aiProviderSettingNames.some(
				( name ) => !! siteSettings?.[ name ]
			);

		const plugin = store.getEntityRecord(
			'root',
			'plugin',
			AI_PLUGIN_ID
		) as { plugin: string; status: string } | undefined;

		const hasFinished = store.hasFinishedResolution( 'getEntityRecord', [
			'root',
			'plugin',
			AI_PLUGIN_ID,
		] );

		if ( ! hasFinished ) {
			return {
				pluginStatus: 'checking' as PluginStatus,
				canInstallPlugins: canCreate,
				canManagePlugins: undefined as boolean | undefined,
				hasConnectedProvider: hasConnected,
			};
		}

		if ( ! plugin ) {
			return {
				pluginStatus: 'not-installed' as PluginStatus,
				canInstallPlugins: canCreate,
				canManagePlugins: canCreate,
				hasConnectedProvider: hasConnected,
			};
		}

		return {
			pluginStatus: ( plugin.status === 'active'
				? 'active'
				: 'inactive' ) as PluginStatus,
			canInstallPlugins: canCreate,
			canManagePlugins: true,
			hasConnectedProvider: hasConnected,
		};
	}, [] );

	const { saveEntityRecord } = useDispatch( coreStore );
	const { createSuccessNotice, createErrorNotice } =
		useDispatch( noticesStore );

	const installPlugin = async ( event: InstallButtonClickEvent ) => {
		/*
		 * `currentTarget` is only set while the event is being handled, so
		 * read it before the first `await`.
		 */
		const trigger = event.currentTarget;
		setIsBusy( true );
		try {
			try {
				await saveEntityRecord(
					'root',
					'plugin',
					{ slug: AI_PLUGIN_SLUG, status: 'active' },
					{ throwOnError: true }
				);
			} catch ( error ) {
				/*
				 * The REST plugin endpoint rejects installs up front with
				 * `fs_unavailable` when FS_METHOD is not 'direct' and
				 * credentials have not been stored. Fall back to
				 * wp.updates.installPlugin() so the standard "Connection
				 * Information" modal handles credential entry, then activate
				 * via REST.
				 */
				if ( ! isFilesystemUnavailableError( error ) ) {
					throw error;
				}
				const outcome = await installPluginViaWpUpdates(
					AI_PLUGIN_SLUG,
					trigger
				);
				if ( outcome === 'canceled' ) {
					// User closed the credentials modal; abort silently.
					return;
				}
				await saveEntityRecord(
					'root',
					'plugin',
					{ plugin: AI_PLUGIN_ID, status: 'active' },
					{ throwOnError: true }
				);
			}
			setJustActivated( true );
			createSuccessNotice(
				__( 'AI plugin installed and activated successfully.' ),
				{
					id: 'ai-plugin-install-success',
					type: 'snackbar',
				}
			);
		} catch {
			createErrorNotice( __( 'Failed to install the AI plugin.' ), {
				id: 'ai-plugin-install-error',
				type: 'snackbar',
			} );
		} finally {
			setIsBusy( false );
		}
	};

	const activatePlugin = async () => {
		setIsBusy( true );
		try {
			await saveEntityRecord(
				'root',
				'plugin',
				{ plugin: AI_PLUGIN_ID, status: 'active' },
				{ throwOnError: true }
			);
			setJustActivated( true );
			createSuccessNotice( __( 'AI plugin activated successfully.' ), {
				id: 'ai-plugin-activate-success',
				type: 'snackbar',
			} );
		} catch {
			createErrorNotice( __( 'Failed to activate the AI plugin.' ), {
				id: 'ai-plugin-activate-error',
				type: 'snackbar',
			} );
		} finally {
			setIsBusy( false );
		}
	};

	// Only show when at least one AI provider connector is registered.
	if ( ! hasAiProviders ) {
		return null;
	}

	// Hide while checking to avoid flash.
	if ( pluginStatus === 'checking' ) {
		return null;
	}

	// Already connected at page load — nothing to show.
	if (
		pluginStatus === 'active' &&
		initialHasConnectedProvider &&
		! justActivated
	) {
		return null;
	}

	// Installed but can't activate (no manage permissions).
	if ( pluginStatus === 'inactive' && canManagePlugins === false ) {
		return null;
	}

	const isActiveNoProvider =
		pluginStatus === 'active' && ! hasConnectedProvider;
	const isJustConnected =
		pluginStatus === 'active' &&
		hasConnectedProvider &&
		( ! initialHasConnectedProvider || justActivated );
	const showInstallActivate =
		pluginStatus === 'not-installed' || pluginStatus === 'inactive';
	const hideButtons =
		pluginStatus === 'not-installed' && canInstallPlugins === false;

	const getMessage = () => {
		if ( isJustConnected ) {
			return __(
				'The <strong>AI plugin</strong> is ready to use. You can use it to generate featured images, alt text, titles, excerpts and more. <a>Learn more</a>'
			);
		}
		if ( isActiveNoProvider ) {
			return __(
				'The <strong>AI plugin</strong> is installed. Connect an AI provider below to generate featured images, alt text, titles, excerpts, and more. <a>Learn more</a>'
			);
		}
		return __(
			'The <strong>AI plugin</strong> can use your AI connectors to generate featured images, alt text, titles, excerpts and more. <a>Learn more</a>'
		);
	};

	const getPrimaryButtonProps = () => {
		if ( pluginStatus === 'not-installed' ) {
			return {
				label: isBusy
					? __( 'Installing…' )
					: __( 'Install the AI plugin' ),
				disabled: isBusy,
				onClick: isBusy ? undefined : installPlugin,
			};
		}
		// inactive
		return {
			label: isBusy
				? __( 'Activating…' )
				: __( 'Activate the AI plugin' ),
			disabled: isBusy,
			onClick: isBusy ? undefined : activatePlugin,
		};
	};

	return (
		<Card.Root className="ai-plugin-callout">
			<Card.Content>
				<Card.FullBleed className="ai-plugin-callout__surface">
					<Stack direction="column" align="flex-start" gap="md">
						<Text variant="body-md" render={ <p /> }>
							{ createInterpolateElement( getMessage(), {
								strong: <strong />,
								a: <Link href={ AI_PLUGIN_URL } openInNewTab />,
							} ) }
						</Text>
						{ ! hideButtons &&
							( showInstallActivate ? (
								<Button
									variant="primary"
									size="compact"
									isBusy={ isBusy }
									disabled={
										getPrimaryButtonProps().disabled
									}
									accessibleWhenDisabled
									onClick={ getPrimaryButtonProps().onClick }
								>
									{ getPrimaryButtonProps().label }
								</Button>
							) : (
								<Button
									ref={ actionButtonRef }
									variant="secondary"
									size="compact"
									href={ addQueryArgs(
										'options-general.php',
										{
											page: AI_PLUGIN_PAGE_SLUG,
										}
									) }
								>
									{ __(
										'Control features in the AI plugin'
									) }
								</Button>
							) ) }
					</Stack>
					<WpLogoDecoration />
				</Card.FullBleed>
			</Card.Content>
		</Card.Root>
	);
}
