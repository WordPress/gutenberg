import type {
	ComponentPropsWithoutRef,
	CSSProperties,
	ReactNode,
	RefObject,
} from 'react';
import type { Popover as WCPopover } from '@wordpress/components';

type PopoverProps = Omit<
	ComponentPropsWithoutRef< typeof WCPopover >,
	'children'
>;

/**
 * Props of `BlockPopover`.
 */
export interface BlockPopoverProps extends PopoverProps {
	/**
	 * The client ID of the block representing the top position of the popover.
	 */
	clientId: string;
	/**
	 * The client ID of the block representing the bottom position of the popover.
	 */
	bottomClientId?: string | null;
	/**
	 * Whether the block popover always shifts into the viewport or remains at
	 * its original position.
	 */
	shift?: boolean;
	/**
	 * The content rendered inside the popover.
	 */
	children?: ReactNode;
}

/**
 * Props shared by the private block popovers.
 */
export interface PrivateBlockPopoverSlotProps {
	/**
	 * The legacy popover slot to render in, rendering in place when unset.
	 */
	__unstablePopoverSlot?: string;
	/**
	 * The canvas content, scrolled when the pointer wheels over the popover.
	 */
	__unstableContentRef?: RefObject< HTMLElement | null >;
}

/**
 * Props of `PrivateBlockPopover`.
 */
export interface PrivateBlockPopoverProps
	extends BlockPopoverProps, PrivateBlockPopoverSlotProps {
	/**
	 * The client ID of a block whose top edge the popover stays above, while
	 * it still lines up with `clientId` horizontally.
	 */
	topEdgeClientId?: string | null;
}

/**
 * Props of `BlockPopoverCover`.
 */
export interface BlockPopoverCoverProps extends PrivateBlockPopoverProps {
	/**
	 * Styles applied to the container covering the block.
	 */
	additionalStyles?: CSSProperties;
}

/**
 * Props of `BlockPopoverInbetween`.
 */
export interface BlockPopoverInbetweenProps
	extends PopoverProps, PrivateBlockPopoverSlotProps {
	/**
	 * The client ID of the block before the popover.
	 */
	previousClientId: string | null | undefined;
	/**
	 * The client ID of the block after the popover.
	 */
	nextClientId: string | null | undefined;
	children?: ReactNode;
	operation?: string;
	nearestSide?: string;
	/**
	 * When true and there is no previous block, place the popover in the gap
	 * above the first block (title-gap inserter).
	 */
	placeBeforeFirstBlock?: boolean;
}
