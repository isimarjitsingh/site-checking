import { MaterialCommunityIcons } from '@expo/vector-icons';
import { DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../store/AppContext';
import { colors, spacing, type } from '../theme';

import LoginScreen from '../screens/auth/LoginScreen';
import HomeScreen from '../screens/home/HomeScreen';
import AttendanceScreen from '../screens/attendance/AttendanceScreen';
import DPRScreen from '../screens/dpr/DPRScreen';
import DPRFormScreen from '../screens/dpr/DPRFormScreen';
import DocumentsScreen from '../screens/documents/DocumentsScreen';
import ReceiptFormScreen from '../screens/documents/ReceiptFormScreen';
import HandoverFormScreen from '../screens/documents/HandoverFormScreen';
import ChecklistRunScreen from '../screens/documents/ChecklistRunScreen';
import DefectsScreen from '../screens/defects/DefectsScreen';
import DefectFormScreen from '../screens/defects/DefectFormScreen';
import DefectDetailScreen from '../screens/defects/DefectDetailScreen';
import ProfileScreen from '../screens/profile/ProfileScreen';
import NotificationsScreen from '../screens/notifications/NotificationsScreen';
import AdminScreen from '../screens/admin/AdminScreen';

import type { RootStackParamList, TabParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<TabParamList>();

const navTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: colors.canvas,
    card: colors.surface,
    text: colors.ink,
    border: colors.line,
    primary: colors.accent,
    notification: colors.danger,
  },
};

const TAB_ICONS: Record<
  keyof TabParamList,
  { active: React.ComponentProps<typeof MaterialCommunityIcons>['name']; inactive: React.ComponentProps<typeof MaterialCommunityIcons>['name'] }
> = {
  Home: { active: 'home-variant', inactive: 'home-variant-outline' },
  Attendance: { active: 'map-marker-radius', inactive: 'map-marker-radius-outline' },
  DPR: { active: 'clipboard-text', inactive: 'clipboard-text-outline' },
  Documents: { active: 'folder-multiple', inactive: 'folder-multiple-outline' },
  Defects: { active: 'alert-octagon', inactive: 'alert-octagon-outline' },
};

function Tabs() {
  const { snapshot, user } = useApp();
  const pendingAcks =
    snapshot?.handovers.filter((h) => h.toUserId === user?.id && h.status === 'pending_ack')
      .length ?? 0;

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: colors.navy,
        tabBarInactiveTintColor: colors.ink3,
        tabBarStyle: styles.tabBar,
        tabBarLabelStyle: styles.tabLabel,
        tabBarItemStyle: { paddingTop: 2 },
        tabBarIcon: ({ focused, color }) => (
          <MaterialCommunityIcons
            name={focused ? TAB_ICONS[route.name].active : TAB_ICONS[route.name].inactive}
            size={23}
            color={color}
          />
        ),
      })}
    >
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="Attendance" component={AttendanceScreen} />
      <Tab.Screen name="DPR" component={DPRScreen} options={{ title: 'Report' }} />
      <Tab.Screen
        name="Documents"
        component={DocumentsScreen}
        options={{ tabBarBadge: pendingAcks || undefined, tabBarBadgeStyle: { backgroundColor: colors.accent, color: colors.navy } }}
      />
      <Tab.Screen name="Defects" component={DefectsScreen} />
    </Tab.Navigator>
  );
}

function BootScreen() {
  return (
    <View style={styles.boot}>
      <View style={styles.bootLogo}>
        <MaterialCommunityIcons name="hard-hat" size={30} color={colors.navy} />
      </View>
      <Text style={[type.h2, { color: colors.inkInverse, marginTop: spacing.lg }]}>
        Site Execution
      </Text>
      <Text style={[type.small, { color: '#8FA3BF', marginTop: 4 }]}>
        Loading your site data…
      </Text>
      <ActivityIndicator color={colors.accent} style={{ marginTop: spacing.xxl }} />
    </View>
  );
}

export function RootNavigator() {
  const { user, booting } = useApp();

  if (booting) return <BootScreen />;

  return (
    <NavigationContainer theme={navTheme}>
      <Stack.Navigator
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.canvas },
          animation: 'slide_from_right',
        }}
      >
        {!user ? (
          <Stack.Screen name="Login" component={LoginScreen} options={{ animation: 'fade' }} />
        ) : (
          <>
            <Stack.Screen name="Tabs" component={Tabs} options={{ animation: 'fade' }} />
            <Stack.Screen name="DPRForm" component={DPRFormScreen} />
            <Stack.Screen name="ReceiptForm" component={ReceiptFormScreen} />
            <Stack.Screen name="HandoverForm" component={HandoverFormScreen} />
            <Stack.Screen name="ChecklistRun" component={ChecklistRunScreen} />
            <Stack.Screen name="DefectForm" component={DefectFormScreen} />
            <Stack.Screen name="DefectDetail" component={DefectDetailScreen} />
            <Stack.Screen name="Profile" component={ProfileScreen} />
            <Stack.Screen name="Notifications" component={NotificationsScreen} />
            <Stack.Screen name="Admin" component={AdminScreen} />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    backgroundColor: colors.surface,
    borderTopColor: colors.line,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 4,
    elevation: 12,
    shadowColor: colors.navy,
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
  },
  tabLabel: { fontSize: 10.5, fontWeight: '600', letterSpacing: 0.1 },
  boot: {
    flex: 1,
    backgroundColor: colors.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bootLogo: {
    width: 60,
    height: 60,
    borderRadius: 18,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
