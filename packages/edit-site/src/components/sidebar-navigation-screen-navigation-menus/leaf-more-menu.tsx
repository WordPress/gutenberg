import { moreVertical } from '@wordpress/icons';
import { DropdownMenu, MenuItem, MenuGroup } from '@wordpress/components';
import { useDispatch, useSelect } from '@wordpress/data';
import { useCallback } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import {
	BlockTitle,
	store as blockEditorStore,
	privateApis as blockEditorPrivateApis,
} from '@wordpress/block-editor';
import { privateApis as routerPrivateApis } from '@wordpress/router';
import { privateApis as blockLibraryPrivateApis } from '@wordpress/block-library';
const POPOVER_PROPS = {
	className: 'block-editor-block-settings-menu__popover',
	placement: 'bottom-start',
} as const;
import { unlock } from '../../lock-unlock';
import type { LeafMoreMenuProps, NavigationItemAttributes } from './types';

const { useHistory, useLocation } = unlock( routerPrivateApis );
const { ListViewMoveMenuItems } = unlock( blockEditorPrivateApis );
const { AddSubmenuItem, CreateSubmenuMenuGroup } = unlock(
	blockLibraryPrivateApis
);

export default function LeafMoreMenu( {
	updateExpansion,
	setInsertedBlockClientId,
	...props
}: LeafMoreMenuProps ) {
	const history = useHistory();
	const { path } = useLocation();
	const { clientId } = props;
	const { removeBlocks } = useDispatch( blockEditorStore );

	const removeLabel = sprintf(
		/* translators: %s: block name */
		__( 'Remove %s' ),
		BlockTitle( { clientId, maximumLength: 25 } )!
	);

	const goToLabel = sprintf(
		/* translators: %s: block name */
		__( 'Go to %s' ),
		BlockTitle( { clientId, maximumLength: 25 } )!
	);

	const { blockName, attributes } = useSelect(
		( select ) => {
			const { getBlockName, getBlockAttributes } =
				select( blockEditorStore );

			return {
				blockName: getBlockName( clientId ),
				attributes: getBlockAttributes(
					clientId
				) as NavigationItemAttributes,
			};
		},
		[ clientId ]
	);

	const onGoToPage = useCallback( () => {
		if (
			attributes.kind === 'post-type' &&
			attributes.id &&
			attributes.type &&
			history
		) {
			history.navigate(
				`/${ attributes.type }/${ attributes.id }?canvas=edit`,
				{
					state: { backPath: path },
				}
			);
		}
		if ( blockName === 'core/page-list-item' && attributes.id && history ) {
			history.navigate( `/page/${ attributes.id }?canvas=edit`, {
				state: { backPath: path },
			} );
		}
	}, [ path, history, attributes, blockName ] );

	return (
		<DropdownMenu
			icon={ moreVertical }
			label={ __( 'Options' ) }
			className="block-editor-block-settings-menu"
			popoverProps={ POPOVER_PROPS }
			noIcons
			{ ...props }
		>
			{ ( { onClose } ) => (
				<>
					<MenuGroup>
						<ListViewMoveMenuItems
							clientIds={ [ clientId ] }
							onClose={ onClose }
						/>
						<AddSubmenuItem
							clientId={ clientId }
							onClose={ onClose }
							updateExpansion={ updateExpansion }
							setInsertedBlockClientId={
								setInsertedBlockClientId
							}
						/>
						{ attributes?.type === 'page' && attributes?.id && (
							<MenuItem
								onClick={ () => {
									onGoToPage();
									onClose();
								} }
							>
								{ goToLabel }
							</MenuItem>
						) }
					</MenuGroup>
					<CreateSubmenuMenuGroup
						clientId={ clientId }
						onClose={ onClose }
						updateExpansion={ updateExpansion }
						setInsertedBlockClientId={ setInsertedBlockClientId }
					/>
					<MenuGroup>
						<MenuItem
							onClick={ () => {
								removeBlocks( [ clientId ], false );
								onClose();
							} }
						>
							{ removeLabel }
						</MenuItem>
					</MenuGroup>
				</>
			) }
		</DropdownMenu>
	);
}
