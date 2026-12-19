import { useSelect } from '@wordpress/data';
import { privateApis as coreDataPrivateApis } from '@wordpress/core-data';
import { __, isRTL } from '@wordpress/i18n';
import { chevronLeft, chevronRight } from '@wordpress/icons';
import {
	// eslint-disable-next-line @wordpress/use-recommended-components
	ButtonLink,
} from '@wordpress/ui';
import Navigation from '../navigation';
import SaveButton from '../save-button';
import ExitSaveModal from '../save-panel/exit-save-modal';
import { unlock } from '../../lock-unlock';
import { store as bootStore } from '../../store';
import styles from './style.module.scss';

const { useExitWithUnsavedChanges } = unlock( coreDataPrivateApis );

function DashboardBackButton() {
	const dashboardLink = useSelect(
		( select ) => select( bootStore ).getDashboardLink(),
		[]
	);
	const { onExitClick, pendingExit } = useExitWithUnsavedChanges();
	return (
		<>
			<ButtonLink
				variant="minimal"
				tone="neutral"
				className={ styles[ 'back-button' ] }
				href={ dashboardLink || '/' }
				aria-label={ __( 'Go to the Dashboard' ) }
				onClick={ onExitClick }
			>
				<ButtonLink.Icon
					icon={ isRTL() ? chevronRight : chevronLeft }
				/>
				{ __( 'Dashboard' ) }
			</ButtonLink>
			{ pendingExit && <ExitSaveModal pendingExit={ pendingExit } /> }
		</>
	);
}

export default function Sidebar() {
	return (
		<div className={ styles.scrollable }>
			<DashboardBackButton />
			<div className={ styles.content }>
				<Navigation />
			</div>
			<div className={ styles.footer }>
				<SaveButton />
			</div>
		</div>
	);
}
