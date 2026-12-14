import React from 'react';
import { ScrollView, Text } from 'react-native';
import { styles } from '../styles';

/**
 * Every full-sheet state in the chat (not available, setup/download, starting, failed) uses
 * this one layout: title, text and actions, centered in the sheet. Alphi sits above the sheet.
 */
export function StatusPanel({ title, body, children }: { title: string; body?: string; children?: React.ReactNode }) {
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.setup}>
      <Text style={styles.setupTitle}>{title}</Text>
      {body ? <Text style={styles.setupBody}>{body}</Text> : null}
      {children}
    </ScrollView>
  );
}
