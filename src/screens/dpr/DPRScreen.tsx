import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Badge, Button, Card, EmptyState, Screen, SectionHeader } from '../../components/ui';
import { dprStatusMeta } from '../../lib/status';
import { formatDayLabel, formatTime, sum } from '../../lib/utils';
import type { RootStackParamList } from '../../navigation/types';
import { useApp } from '../../store/AppContext';
import { colors, spacing, type } from '../../theme';

type Nav = NativeStackNavigationProp<RootStackParamList>;

export default function DPRScreen() {
  const navigation = useNavigation<Nav>();
  const { snapshot, todayDpr, todayAttendance, user } = useApp();

  const dprs = snapshot?.dprs ?? [];
  const past = dprs.filter((d) => d.workDate !== snapshot?.today);

  return (
    <Screen edges={['top']}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={[type.h1, { color: colors.ink }]}>Daily progress</Text>
          <Text style={[type.small, { color: colors.ink3, marginTop: 2 }]}>
            {user?.role === 'admin' ? 'All site reports' : 'Your reports · one per working day'}
          </Text>
        </View>
      </View>

      {todayDpr ? (
        <Card style={{ marginTop: spacing.lg }}>
          <View style={styles.rowBetween}>
            <Badge label="TODAY’S DPR" tone="accent" />
            <Badge label={dprStatusMeta[todayDpr.status].label} tone={dprStatusMeta[todayDpr.status].tone} />
          </View>
          <Text style={[type.h2, { color: colors.ink, marginTop: 12 }]}>Submitted</Text>
          <Text style={[type.small, { color: colors.ink3, marginTop: 2 }]}>
            {formatDayLabel(todayDpr.workDate)} at {formatTime(todayDpr.submittedAt)} · revision{' '}
            {todayDpr.revisionNo}
          </Text>
          <Text
            numberOfLines={3}
            style={[type.body, { color: colors.ink2, marginTop: spacing.md }]}
          >
            {todayDpr.workDone}
          </Text>
          <View style={styles.metaStrip}>
            <Meta icon="account-hard-hat" text={`${sum(Object.values(todayDpr.manpower))} workers`} />
            <Meta icon="weather-partly-cloudy" text={todayDpr.weather} />
            <Meta icon="image-multiple-outline" text={`${todayDpr.photos.length} photos`} />
          </View>
          <View style={{ marginTop: spacing.lg }}>
            <Button
              label="View report"
              variant="secondary"
              size="md"
              icon="eye-outline"
              onPress={() => navigation.navigate('DPRForm', { dprId: todayDpr.id })}
            />
          </View>
        </Card>
      ) : (
        <Card style={{ marginTop: spacing.lg }}>
          <View style={styles.rowBetween}>
            <Badge label="DUE TODAY" tone="warning" dot />
            {todayAttendance ? (
              <Text style={[type.small, { color: colors.ink3 }]}>
                On site since {formatTime(todayAttendance.checkInAt)}
              </Text>
            ) : null}
          </View>
          <Text style={[type.h2, { color: colors.ink, marginTop: 12 }]}>
            Today’s DPR is not filed
          </Text>
          <Text style={[type.small, { color: colors.ink3, marginTop: 4 }]}>
            Progress, manpower and material used must be recorded before you can check out. The
            report is sent to the project owner immediately.
          </Text>
          <View style={{ marginTop: spacing.lg }}>
            <Button
              label="File daily progress report"
              variant="accent"
              icon="clipboard-plus-outline"
              onPress={() => navigation.navigate('DPRForm')}
            />
          </View>
        </Card>
      )}

      <SectionHeader title="Previous reports" />
      {past.length > 0 ? (
        <View style={{ gap: 10 }}>
          {past.map((dpr) => (
            <Card
              key={dpr.id}
              onPress={() => navigation.navigate('DPRForm', { dprId: dpr.id })}
              style={styles.historyCard}
            >
              <View style={styles.dateCol}>
                <Text style={[type.h3, { color: colors.ink }]}>
                  {formatDayLabel(dpr.workDate)}
                </Text>
                <Text style={[type.small, { color: colors.ink3, marginTop: 2 }]}>
                  {formatTime(dpr.submittedAt)} · {sum(Object.values(dpr.manpower))} workers
                </Text>
              </View>
              <Badge label={dprStatusMeta[dpr.status].label} tone={dprStatusMeta[dpr.status].tone} />
            </Card>
          ))}
        </View>
      ) : (
        <EmptyState
          icon="clipboard-text-clock-outline"
          title="No previous reports"
          message="Reports you submit will be listed here with their review status."
        />
      )}
    </Screen>
  );
}

function Meta({
  icon,
  text,
}: {
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  text: string;
}) {
  return (
    <View style={styles.meta}>
      <MaterialCommunityIcons name={icon} size={14} color={colors.ink3} />
      <Text style={[type.small, { color: colors.ink2, marginLeft: 5 }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.md },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  metaStrip: {
    flexDirection: 'row',
    gap: spacing.lg,
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
  },
  meta: { flexDirection: 'row', alignItems: 'center' },
  historyCard: { flexDirection: 'row', alignItems: 'center' },
  dateCol: { flex: 1, paddingRight: 8 },
});
