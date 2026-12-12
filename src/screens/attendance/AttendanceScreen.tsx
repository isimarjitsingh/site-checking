import { MaterialCommunityIcons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AttendanceSheet } from '../../components/AttendanceSheet';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Screen,
  SectionHeader,
  Sheet,
} from '../../components/ui';
import { elapsedLabel, formatDayLabel, formatTime } from '../../lib/utils';
import { useApp } from '../../store/AppContext';
import { colors, spacing, type } from '../../theme';

export default function AttendanceScreen() {
  const { snapshot, today, todayAttendance, todayDpr, user, overrideCheckout } = useApp();
  const [sheet, setSheet] = React.useState<'in' | 'out' | null>(null);
  const [overrideTarget, setOverrideTarget] = React.useState<string | null>(null);
  const [overrideReason, setOverrideReason] = React.useState('');
  const [overriding, setOverriding] = React.useState(false);

  const month = today.slice(0, 7);
  const monthRecords = (snapshot?.attendance ?? []).filter((a) => a.workDate.startsWith(month));
  const closed = monthRecords.filter((a) => a.checkOutAt);
  const totalMinutes = closed.reduce(
    (acc, a) => acc + (new Date(a.checkOutAt!).getTime() - new Date(a.checkInAt).getTime()) / 60000,
    0,
  );
  const avgHours = closed.length ? totalMinutes / closed.length / 60 : 0;

  const status = todayAttendance?.checkOutAt
    ? { label: 'Day complete', tone: 'success' as const }
    : todayAttendance
      ? { label: 'On site', tone: 'success' as const }
      : { label: 'Not checked in', tone: 'warning' as const };

  return (
    <Screen edges={['top']}>
      <View style={styles.header}>
        <View>
          <Text style={[type.h1, { color: colors.ink }]}>Attendance</Text>
          <Text style={[type.small, { color: colors.ink3, marginTop: 2 }]}>
            {snapshot?.site.name ?? 'No site'} · {user?.role}
          </Text>
        </View>
        <Badge label={status.label.toUpperCase()} tone={status.tone} dot />
      </View>

      <Card style={{ marginTop: spacing.lg }}>
        <Text style={[type.caption, { color: colors.ink3 }]}>TODAY · {formatDayLabel(today)}</Text>
        {todayAttendance ? (
          <>
            <View style={styles.timeRow}>
              <TimeBlock label="Check in" value={formatTime(todayAttendance.checkInAt)} />
              <MaterialCommunityIcons name="arrow-right" size={18} color={colors.lineStrong} />
              <TimeBlock
                label="Check out"
                value={todayAttendance.checkOutAt ? formatTime(todayAttendance.checkOutAt) : '—'}
                muted={!todayAttendance.checkOutAt}
              />
              <View style={{ flex: 1 }} />
            </View>

            <View style={styles.geoRow}>
              <MaterialCommunityIcons name="map-marker-check-outline" size={15} color={colors.success} />
              <Text style={[type.small, { color: colors.ink2, marginLeft: 6 }]}>
                Verified inside geofence · {todayAttendance.distanceM} m from centre
              </Text>
            </View>

            {todayAttendance.checkOutAt ? (
              <Text style={[type.small, { color: colors.ink3, marginTop: 6 }]}>
                {elapsedLabel(todayAttendance.checkInAt, todayAttendance.checkOutAt)} on site today.
              </Text>
            ) : (
              <>
                <Text style={[type.small, { color: colors.ink3, marginTop: 6 }]}>
                  {elapsedLabel(todayAttendance.checkInAt)} on site.
                </Text>
                <View style={{ marginTop: spacing.lg }}>
                  <Button
                    label={todayDpr ? 'Check out' : 'Check out · DPR required'}
                    variant={todayDpr ? 'primary' : 'outline'}
                    icon={todayDpr ? 'logout' : 'lock-outline'}
                    onPress={() => setSheet('out')}
                  />
                </View>
                {!todayDpr ? (
                  <Text style={[type.small, { color: colors.warning, marginTop: 8, textAlign: 'center' }]}>
                    The server rejects check-out until today’s DPR is submitted.
                  </Text>
                ) : null}
              </>
            )}
          </>
        ) : (
          <>
            <Text style={[type.h1, { color: colors.ink, marginTop: 8, marginBottom: 4 }]}>
              You have not checked in
            </Text>
            <Text style={[type.small, { color: colors.ink3 }]}>
              Your position is checked against the site geofence before attendance is recorded.
            </Text>
            <View style={{ marginTop: spacing.lg }}>
              <Button label="Check in now" variant="accent" icon="login" onPress={() => setSheet('in')} />
            </View>
          </>
        )}
      </Card>

      <SectionHeader title="This month" actionLabel={undefined} />
      <Card style={styles.summaryRow}>
        <Summary value={`${monthRecords.length}`} label="days marked" />
        <View style={styles.vDivider} />
        <Summary value={`${Math.round(avgHours)}h`} label="avg / day" />
        <View style={styles.vDivider} />
        <Summary
          value={`${closed.length}`}
          label="completed"
          tone={closed.length === monthRecords.length ? colors.success : colors.warning}
        />
      </Card>

      <SectionHeader title="History" />
      {snapshot && snapshot.attendance.length > 0 ? (
        <View style={{ gap: 10 }}>
          {snapshot.attendance.map((record) => (
            <Card key={record.id} style={styles.historyCard}>
              <View style={{ flex: 1 }}>
                <Text style={[type.bodyStrong, { color: colors.ink }]}>
                  {formatDayLabel(record.workDate)}
                </Text>
                <Text style={[type.small, { color: colors.ink3, marginTop: 3 }]}>
                  {formatTime(record.checkInAt)} –{' '}
                  {record.checkOutAt ? formatTime(record.checkOutAt) : 'open'} ·{' '}
                  {elapsedLabel(record.checkInAt, record.checkOutAt)}
                </Text>
              </View>
              <Badge
                label={
                  record.status === 'admin_corrected'
                    ? 'Admin closed'
                    : record.checkOutAt
                      ? 'Completed'
                      : 'On site'
                }
                tone={record.checkOutAt ? 'neutral' : 'success'}
              />
              {user?.role === 'admin' && !record.checkOutAt ? (
                <Button
                  label="Override"
                  size="sm"
                  variant="outline"
                  full={false}
                  onPress={() => {
                    setOverrideTarget(record.id);
                    setOverrideReason('');
                  }}
                />
              ) : null}
            </Card>
          ))}
        </View>
      ) : (
        <EmptyState
          icon="calendar-blank-outline"
          title="No attendance yet"
          message="Your check-ins will appear here once you mark attendance at the site."
        />
      )}

      <AttendanceSheet
        visible={sheet !== null}
        mode={sheet ?? 'in'}
        onClose={() => setSheet(null)}
        onDone={() => setSheet(null)}
      />

      <Sheet
        visible={overrideTarget !== null}
        onClose={() => setOverrideTarget(null)}
        title="Override check-out"
      >
        <Text style={[type.small, { color: colors.ink3, marginBottom: spacing.md }]}>
          Closes this attendance without a DPR. The reason is recorded and the user is notified.
        </Text>
        <Input
          label="Reason (required)"
          value={overrideReason}
          onChangeText={setOverrideReason}
          placeholder="e.g. DPR submitted on paper, verified by PM"
          multiline
        />
        <Button
          label="Close attendance with override"
          loading={overriding}
          disabled={overrideReason.trim().length < 4}
          onPress={async () => {
            if (!overrideTarget) return;
            setOverriding(true);
            try {
              await overrideCheckout(overrideTarget, overrideReason.trim());
              setOverrideTarget(null);
            } catch {
              // stays open so the admin can retry; refresh failure is silent in guard()
            } finally {
              setOverriding(false);
            }
          }}
        />
      </Sheet>
    </Screen>
  );
}

function TimeBlock({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return (
    <View style={{ minWidth: 92 }}>
      <Text style={[type.caption, { color: colors.ink3 }]}>{label.toUpperCase()}</Text>
      <Text
        style={[
          type.h2,
          { color: muted ? colors.ink3 : colors.ink, marginTop: 2, fontSize: 20 },
        ]}
      >
        {value}
      </Text>
    </View>
  );
}

function Summary({ value, label, tone }: { value: string; label: string; tone?: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Text style={[type.h2, { color: tone ?? colors.ink, fontSize: 22 }]}>{value}</Text>
      <Text style={[type.small, { color: colors.ink3, marginTop: 2 }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.md,
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  geoRow: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.md },
  summaryRow: { flexDirection: 'row', alignItems: 'center' },
  vDivider: {
    width: StyleSheet.hairlineWidth,
    height: 32,
    backgroundColor: colors.line,
    marginHorizontal: 4,
  },
  historyCard: { flexDirection: 'row', alignItems: 'center' },
});
