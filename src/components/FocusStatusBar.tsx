import { useIsFocused } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import React from 'react';

/**
 * Only one status bar instance may be mounted at a time. Screens with a dark
 * header mount a light one; tab screens stay mounted, so focus decides.
 */
export function FocusStatusBar({ style }: { style: 'light' | 'dark' }) {
  const focused = useIsFocused();
  return focused ? <StatusBar style={style} /> : null;
}
