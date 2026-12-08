import type { ComponentType } from 'react';
import { useSelect } from '@wordpress/data';
import { useEffect, useState } from '@wordpress/element';
import { store as coreStore } from '@wordpress/core-data';
import { plus } from '@wordpress/icons';
import {
	// The rail's views are built with `@wordpress/ui` throughout.
	// eslint-disable-next-line @wordpress/use-recommended-components
	IconButton,
} from '@wordpress/ui';
import { HeaderAction } from './header-action';
import { loadRouteStage } from './route-module';

/**
 * Whether the current user can create items of a post type.
 *
 * @param postType The post type, such as `page`.
 * @return Whether they can, or `undefined` until it's known.
 */
export function useCanCreate( postType: string ) {
	return useSelect(
		( select ) =>
			select( coreStore ).canUser( 'create', {
				kind: 'postType',
				name: postType,
			} ),
		[ postType ]
	);
}

/**
 * A view's button for adding an item, a "+" in its panel's header. It shows
 * only to people who can create items of the post type.
 *
 * @param props           Component props.
 * @param props.postType  The post type the button adds to.
 * @param props.label     What the button says, such as "Add page".
 * @param props.onClick   Starts adding.
 * @param props.onPrepare Starts loading what adding needs, ahead of a click.
 * @param props.isDialog  Whether the button opens a dialog.
 */
export function AddButton( {
	postType,
	label,
	onClick,
	onPrepare,
	isDialog,
}: {
	postType: string;
	label: string;
	onClick: () => void;
	onPrepare?: () => void;
	isDialog?: boolean;
} ) {
	if ( ! useCanCreate( postType ) ) {
		return null;
	}
	return (
		<HeaderAction>
			<IconButton
				icon={ plus }
				label={ label }
				size="compact"
				variant="minimal"
				tone="neutral"
				aria-haspopup={ isDialog ? 'dialog' : undefined }
				onPointerEnter={ onPrepare }
				onFocus={ onPrepare }
				onClick={ onClick }
			/>
		</HeaderAction>
	);
}

/**
 * A list route's modal for adding an item, such as the one for naming a new
 * menu. It travels with the route's content module, as `stage.AddModal`, and
 * loads the first time it's opened.
 *
 * @param props         Component props.
 * @param props.module  The list route's content module.
 * @param props.open    Whether the modal is open.
 * @param props.onClose Closes the modal.
 */
export function AddModal( {
	module,
	open,
	onClose,
}: {
	module: string;
	open: boolean;
	onClose: () => void;
} ) {
	const [ Modal, setModal ] = useState< ComponentType< {
		onClose: () => void;
	} > | null >( null );
	useEffect( () => {
		if ( ! open || Modal ) {
			return;
		}
		let isMounted = true;
		loadRouteStage( module ).then( ( stage ) => {
			if ( isMounted ) {
				setModal( () => stage.AddModal );
			}
		} );
		return () => {
			isMounted = false;
		};
	}, [ open, Modal, module ] );
	if ( ! open || ! Modal ) {
		return null;
	}
	return <Modal onClose={ onClose } />;
}
