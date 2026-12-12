import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import {
  AppBar,
  Avatar,
  Badge,
  Button,
  Card,
  Divider,
  Row,
  Screen,
  SectionHeader,
} from '../../components/ui';
import { shortPhone, titleCase } from '../../lib/utils';
import type { RootStackParamList } from '../../navigation/types';
import { useApp } from '../../store/AppContext';
import { colors, spacing, type } from '../../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Profile'>;

export default function ProfileScreen({ navigation }: Props) {
  const { user, snapshot, signOut, resetDemo, refreshing, refresh, pendingCount, unreadNotifications } =
    useApp();

  const confirmSignOut = () => {
    Alert.alert('Sign out', 'You will need your phone number and password to sign in again.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => void signOut() },
    ]);
  };

  const confirmReset = () => {
    Alert.alert(
      'Reset demo data',
      'This clears all local records and signs you out. Use it before a demo or pilot.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Reset', style: 'destructive', onPress: () => void resetDemo() },
      ],
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <AppBar title="Profile" onBack={() => navigation.goBack()} right={<View style={{ width: 8 }} />} />
      <Screen edges={[]}>
        <Card style={{ marginTop: spacing.md, alignItems: 'center', paddingVertical: spacing.xxl }}>
          <Avatar name={user?.name ?? 'SE'} size={64} />
          <Text style={[type.h2, { color: colors.ink, marginTop: spacing.md }]}>
            {user?.name ?? 'Site staff'}
          </Text>
          <Text style={[type.small, { color: colors.ink3, marginTop: 2 }]}>
            {shortPhone(user?.phone ?? '')}
          </Text>
          <View style={{ marginTop: spacing.sm }}>
            <Badge label={titleCase(user?.role ?? 'staff').toUpperCase()} tone="accent" />
          </View>
        </Card>

        <SectionHeader title="Assignment" />
        <Card padded={false} style={{ overflow: 'hidden' }}>
          <Row
            icon="office-building-marker-outline"
            title={snapshot?.site.name ?? 'No site'}
            subtitle={`${snapshot?.site.code ?? '—'} · ${snapshot?.site.radiusM ?? 0} m geofence`}
          />
          <Row
            icon="map-marker-outline"
            title="Site coordinates"
            subtitle={`${snapshot?.site.latitude.toFixed(5) ?? '—'}, ${snapshot?.site.longitude.toFixed(5) ?? '—'}`}
            last
          />
        </Card>

        {user?.role === 'admin' ? (
          <>
            <SectionHeader title="Administration" />
            <Card padded={false} style={{ overflow: 'hidden' }}>
              <Row
                icon="shield-crown-outline"
                title="Site admin"
                subtitle="Manage sites, team members and checklist templates"
                onPress={() => navigation.navigate('Admin')}
                last
              />
            </Card>
          </>
        ) : null}

        <SectionHeader title="App" />
        <Card padded={false} style={{ overflow: 'hidden' }}>
          <Row
            icon="cloud-check-outline"
            title="Sync status"
            subtitle={
              pendingCount > 0
                ? `${pendingCount} item(s) queued — will sync when online`
                : refreshing
                  ? 'Syncing…'
                  : 'All changes saved to the server'
            }
            value={pendingCount > 0 ? `${pendingCount} pending` : 'Ready'}
          />
          <Row
            icon="refresh"
            title="Refresh data"
            subtitle="Pull the latest records from the server"
            onPress={() => void refresh()}
          />
          <Row
            icon="bell-outline"
            title="Notifications"
            subtitle={unreadNotifications ? `${unreadNotifications} unread` : 'Nothing new'}
            onPress={() => navigation.navigate('Notifications')}
            last={!__DEV__}
          />
          {__DEV__ ? (
            <Row
              icon="database-remove-outline"
              title="Reset demo data"
              subtitle="Clears local records and signs you out"
              onPress={confirmReset}
              last
            />
          ) : null}
        </Card>

        <SectionHeader title="About" />
        <Card>
          <Text style={[type.small, { color: colors.ink2, lineHeight: 20 }]}>
            Site Execution v0.1 · server-backed demo build. Attendance is verified against the site
            geofence, check-out is blocked until the daily progress report is submitted, and every
            record keeps an audit trail. Data is stored by the FastAPI service in the backend
            folder; photos are uploaded and attached to their records.
          </Text>
          <Divider style={{ marginVertical: spacing.md }} />
          <View style={styles.legendRow}>
            <Legend icon="map-marker-check-outline" label="Geofenced attendance" />
            <Legend icon="lock-outline" label="DPR-gated check-out" />
            <Legend icon="shield-check-outline" label="Audit trail" />
          </View>
        </Card>

        <View style={{ marginTop: spacing.xxl }}>
          <Button label="Sign out" variant="outline" icon="logout" onPress={confirmSignOut} />
        </View>
      </Screen>
    </View>
  );
}

function Legend({
  icon,
  label,
}: {
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  label: string;
}) {
  return (
    <View style={styles.legend}>
      <MaterialCommunityIcons name={icon} size={14} color={colors.success} />
      <Text style={[type.small, { color: colors.ink2, marginLeft: 5 }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  legendRow: { gap: 8 },
  legend: { flexDirection: 'row', alignItems: 'center' },
});
