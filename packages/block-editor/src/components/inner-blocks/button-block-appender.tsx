import clsx from 'clsx';
import BaseButtonBlockAppender from '../button-block-appender';
import { useBlockEditContext } from '../block-edit/context';
import type { InnerBlocksButtonBlockAppenderProps } from './types';

export default function ButtonBlockAppender( {
	isToggle,
}: InnerBlocksButtonBlockAppenderProps ) {
	const { clientId } = useBlockEditContext();
	return (
		<BaseButtonBlockAppender
			className={ clsx( {
				'block-list-appender__toggle': isToggle,
			} ) }
			rootClientId={ clientId }
		/>
	);
}
