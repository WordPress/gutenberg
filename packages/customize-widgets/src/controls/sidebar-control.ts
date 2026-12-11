import { dispatch } from '@wordpress/data';
import SidebarAdapter from '../components/sidebar-block-editor/sidebar-adapter';
import getInserterOuterSection from './inserter-outer-section';
import { store as customizeWidgetsStore } from '../store';
import type { CustomizeControl, CustomizeWindow, ExpandArgs } from '../types';
import type {
	InserterOuterSectionInstance,
	InspectorSectionInstance,
	SectionExpandedSubscriber,
	SidebarSectionInstance,
} from './types';

const getInserterId = ( controlId: string ) =>
	`widgets-inserter-${ controlId }`;

export default function getSidebarControl() {
	const {
		wp: { customize },
	} = window as unknown as CustomizeWindow;

	return class SidebarControl extends customize.Control {
		declare subscribers: Set< SectionExpandedSubscriber >;
		declare inserter: InserterOuterSectionInstance;
		declare sectionInstance: SidebarSectionInstance;
		declare inspector: InspectorSectionInstance;
		declare sidebarAdapter: SidebarAdapter;

		constructor(
			...args: ConstructorParameters< typeof CustomizeControl >
		) {
			super( ...args );

			this.subscribers = new Set();
		}

		ready() {
			const InserterOuterSection = getInserterOuterSection();
			this.inserter = new InserterOuterSection(
				getInserterId( this.id ),
				{}
			);
			customize.section.add( this.inserter );

			this.sectionInstance = customize.section(
				this.section()
			) as SidebarSectionInstance;

			this.inspector = this.sectionInstance.inspector;

			this.sidebarAdapter = new SidebarAdapter( this.setting, customize );
		}

		subscribe( callback: SectionExpandedSubscriber ) {
			this.subscribers.add( callback );

			return () => {
				this.subscribers.delete( callback );
			};
		}

		onChangeSectionExpanded( expanded: boolean, args: ExpandArgs ) {
			if ( ! args.unchanged ) {
				// Close the inserter when the section collapses.
				if ( ! expanded ) {
					dispatch( customizeWidgetsStore ).setIsInserterOpened(
						false
					);
				}

				this.subscribers.forEach( ( subscriber ) =>
					subscriber( expanded, args )
				);
			}
		}
	};
}
