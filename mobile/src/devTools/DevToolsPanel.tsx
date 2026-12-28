import React from 'react';
import { View } from 'react-native';
import { CollapsibleSection } from '../components/CommonUI/Collapsible';
import { DEV_TOOLS_ALLOWED } from './flags';
import { DataSection } from './sections/DataSection';
import { InspectorSection } from './sections/InspectorSection';
import { ClockSection } from './sections/ClockSection';
import { NotifySection } from './sections/NotifySection';
import { AlphiSection } from './sections/AlphiSection';
import { NetworkSection } from './sections/NetworkSection';
import { ChecklistSection } from './sections/ChecklistSection';
import { NavSection } from './sections/NavSection';

/**
 * Tester tools under Advanced & Demo Tools. English only: they are for the team, never users.
 * Each section opens in place; all start closed.
 */
export function DevToolsPanel() {
  if (!DEV_TOOLS_ALLOWED) return null;
  return (
    <View style={{ marginTop: 6 }}>
      <CollapsibleSection title="Reset and snapshots" subtitle="Wipe data, save and restore named states">
        <DataSection />
      </CollapsibleSection>
      <CollapsibleSection title="Navigation" subtitle="Show every tab, whatever the phase">
        <NavSection />
      </CollapsibleSection>
      <CollapsibleSection title="Fake today" subtitle="Move the app's date to test due and missed items">
        <ClockSection />
      </CollapsibleSection>
      <CollapsibleSection title="Notifications" subtitle="Fire a reminder now, list scheduled alarms">
        <NotifySection />
      </CollapsibleSection>
      <CollapsibleSection title="State inspector" subtitle="Phase, tabs, open records, row counts">
        <InspectorSection />
      </CollapsibleSection>
      <CollapsibleSection title="Alphi debug" subtitle="Force mode, fake a model failure, show answer path">
        <AlphiSection />
      </CollapsibleSection>
      <CollapsibleSection title="Network faults" subtitle="Slow down or fail API calls">
        <NetworkSection />
      </CollapsibleSection>
      <CollapsibleSection title="Test checklist" subtitle="Phone test steps with pass or fail">
        <ChecklistSection />
      </CollapsibleSection>
    </View>
  );
}
