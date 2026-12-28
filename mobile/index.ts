// Tester tools fake clock: must load before anything reads the date (no-op in store builds)
import './src/devTools/clockInstall';
import { registerRootComponent } from 'expo';

import App from './App';
import './src/services/medicineAlarmActions';

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
