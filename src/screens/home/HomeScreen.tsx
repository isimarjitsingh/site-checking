import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { DocumentSegment, RootStackParamList } from '../../navigation/types';
import { useApp } from '../../store/AppContext';
import { colors, radius, shadow, spacing, type } from '../../theme';
import {
  elapsedLabel,
  formatDayLabel,
  formatTime,
  timeAgo,
  workDate,
} from '../../lib/utils';
import { AttendanceSheet } from '../../components/AttendanceSheet';
import { FocusStatusBar } from '../../components/FocusStatusBar';
import { Avatar, Badge, Button, Card, ProgressBar, Row, SectionHeader } from '../../components/ui';

type Nav = NativeStackNavigationProp<RootStackParamList>;

export default function HomeScreen() {
  const navigation = useNavigation<Nav>();
  const { user, snapshot, today, todayAttendance, todayDpr, unreadNotifications, pendingCount } =
    useApp();
  const [sheet, setSheet] = React.useState<'in' | 'out' | null>(null);
  const [, setTick] = React.useState(0);

  React.useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 30000);
    return () => clearInterval(id);
  }, []);

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const site = snapshot?.site;
  const isAdmin = user?.role === 'admin';

  const presentToday =
    snapshot?.attendance.filter((a) => a.workDate === today).length ?? 0;
  const dprsToday = snapshot?.dprs.filter((d) => d.workDate === today).length ?? 0;
  const openDefects =
    snapshot?.defects.filter((d) => d.status !== 'closed' && d.status !== 'rejected').length ?? 0;
  const receiptsToday =
    snapshot?.receipts.filter((r) => workDate(new Date(r.receivedAt)) === today).length ?? 0;

  const monthPrefix = today.slice(0, 7);
  const daysPresent =
    snapshot?.attendance.filter((a) => a.workDate.startsWith(monthPrefix)).length ?? 0;

  const go = (segment?: DocumentSegment) => {
    if (segment) navigation.navigate('Tabs', { screen: 'Documents', params: { segment } });
    else navigation.navigate('Tabs', { screen: 'Documents' });
  };

  const actions: {
    label: string;
    icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
    tone: string;
    onPress: () => void;
  }[] = [
    {
      label: 'Vehicle receiving',
      icon: 'truck-delivery-outline',
      tone: colors.info,
      onPress: () => go('receipts'),
    },
    {
      label: 'Material handover',
      icon: 'swap-horizontal',
      tone: colors.accentInk,
      onPress: () => go('handovers'),
    },
    {
      label: 'Checklist',
      icon: 'clipboard-check-outline',
      tone: colors.success,
      onPress: () => go('checklists'),
    },
    {
      label: 'Report defect',
      icon: 'alert-octagon-outline',
      tone: colors.danger,
      onPress: () => navigation.navigate('DefectForm'),
    },
  ];

  const activity = React.useMemo(() => {
    if (!snapshot) return [];
    const items: { id: string; at: string; title: string; sub: string; icon: string; tone: string }[] = [];
    for (const a of snapshot.attendance.slice(0, 4)) {
      items.push({
        id: `att-${a.id}`,
        at: a.checkInAt,
        title: `Checked in at ${formatTime(a.checkInAt)}`,
        sub: `${formatDayLabel(a.workDate)} · ${a.distanceM} m from site centre`,
        icon: 'login',
        tone: colors.success,
      });
      if (a.checkOutAt) {
        items.push({
          id: `out-${a.id}`,
          at: a.checkOutAt,
          title: `Checked out at ${formatTime(a.checkOutAt)}`,
          sub: `${formatDayLabel(a.workDate)} · ${elapsedLabel(a.checkInAt, a.checkOutAt)} on site`,
          icon: 'logout',
          tone: colors.ink3,
        });
      }
    }
    for (const d of snapshot.defects.slice(0, 3)) {
      items.push({
        id: `def-${d.id}`,
        at: d.createdAt,
        title: `${d.code} reported`,
        sub: `${d.material || d.category} · ${d.location}`,
        icon: 'alert-octagon-outline',
        tone: colors.danger,
      });
    }
    for (const r of snapshot.receipts.slice(0, 2)) {
      items.push({
        id: `rcp-${r.id}`,
        at: r.receivedAt,
        title: `${r.material} received`,
        sub: `${r.vehicleNo} · challan ${r.challanNo}`,
        icon: 'truck-delivery-outline',
        tone: colors.info,
      });
    }
    return items.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 4);
  }, [snapshot]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <FocusStatusBar style="light" />
      <View style={styles.hero}>
        <SafeAreaView edges={['top']}>
          <View style={styles.heroInner}>
            <View style={{ flex: 1 }}>
              <Text style={styles.greet}>{greeting},</Text>
              <Text style={styles.name} numberOfLines={1}>
                {user?.name ?? 'Site team'}
              </Text>
              <View style={styles.siteRow}>
                <MaterialCommunityIcons
                  name="map-marker-radius-outline"
                  size={13}
                  color="#9FB4D0"
                />
                <Text style={styles.siteText} numberOfLines={1}>
                  {site?.name ?? 'No site assigned'} · {formatDayLabel(today)}
                </Text>
              </View>
            </View>
            <Pressable
              onPress={() => navigation.navigate('Notifications')}
              hitSlop={8}
              style={styles.bellBtn}
              accessibilityLabel="Notifications"
            >
              <MaterialCommunityIcons name="bell-outline" size={22} color={colors.inkInverse} />
              {unreadNotifications > 0 ? (
                <View style={styles.bellBadge}>
                  <Text style={styles.bellBadgeText}>
                    {unreadNotifications > 9 ? '9+' : unreadNotifications}
                  </Text>
                </View>
              ) : null}
            </Pressable>
            <Pressable onPress={() => navigation.navigate('Profile')} hitSlop={8}>
              <Avatar name={user?.name ?? 'S E'} size={44} />
            </Pressable>
          </View>
        </SafeAreaView>
      </View>

      <ScrollView
        contentContainerStyle={{ paddingBottom: 120 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={{ paddingHorizontal: spacing.lg, marginTop: -spacing.xxl }}>
          {pendingCount > 0 ? (
            <Card style={{ marginBottom: spacing.md, backgroundColor: colors.warningSoft }}>
              <Text style={[type.smallStrong, { color: colors.warning }]}>
                {pendingCount} item{pendingCount === 1 ? '' : 's'} waiting to sync
              </Text>
              <Text style={[type.small, { color: colors.ink2, marginTop: 2 }]}>
                Saved on this device. They will upload automatically when the connection returns.
              </Text>
            </Card>
          ) : null}
          {isAdmin ? (
            <Card style={styles.statusCard}>
              <View style={styles.cardTopRow}>
                <Badge label="ADMIN" tone="accent" />
                <Text style={[type.small, { color: colors.ink3 }]}>{site?.code}</Text>
              </View>
              <Text style={[type.h1, { color: colors.ink, marginTop: 10 }]}>
                {presentToday} on site today
              </Text>
              <Text style={[type.small, { color: colors.ink3, marginTop: 4 }]}>
                {dprsToday} DPRs submitted · {openDefects} open defects
              </Text>
              <View style={styles.adminStats}>
                <MiniStat label="Present" value={`${presentToday}`} tone={colors.success} />
                <MiniStat label="DPRs" value={`${dprsToday}`} tone={colors.info} />
                <MiniStat label="Defects" value={`${openDefects}`} tone={colors.danger} />
              </View>
              <View style={{ marginTop: spacing.lg }}>
                <Button
                  label="Open defect tracking"
                  variant="primary"
                  size="md"
                  icon="alert-octagon-outline"
                  onPress={() => navigation.navigate('Tabs', { screen: 'Defects' })}
                />
              </View>
            </Card>
          ) : (
            <Card style={styles.statusCard}>
              <View style={styles.cardTopRow}>
                {todayAttendance?.checkOutAt ? (
                  <Badge label="DAY COMPLETE" tone="success" dot />
                ) : todayAttendance ? (
                  <Badge label="ON SITE" tone="success" dot />
                ) : (
                  <Badge label="NOT CHECKED IN" tone="warning" dot />
                )}
                <Text style={[type.small, { color: colors.ink3 }]}>{site?.code}</Text>
              </View>

              {todayAttendance ? (
                <>
                  <Text style={[type.h1, { color: colors.ink, marginTop: 10 }]}>
                    {todayAttendance.checkOutAt
                      ? `Checked out at ${formatTime(todayAttendance.checkOutAt)}`
                      : `Checked in at ${formatTime(todayAttendance.checkInAt)}`}
                  </Text>
                  <Text style={[type.small, { color: colors.ink3, marginTop: 4 }]}>
                    {todayAttendance.checkOutAt
                      ? `${elapsedLabel(todayAttendance.checkInAt, todayAttendance.checkOutAt)} on site today`
                      : `${elapsedLabel(todayAttendance.checkInAt)} on site · ${todayAttendance.distanceM} m from the centre`}
                  </Text>

                  {!todayAttendance.checkOutAt ? (
                    <>
                      <View style={{ marginTop: spacing.lg }}>
                        <ProgressBar ratio={todayDpr ? 1 : 0.45} tone={todayDpr ? colors.success : colors.accent} />
                      </View>
                      <Text style={[type.small, { color: todayDpr ? colors.success : colors.ink3, marginTop: 8 }]}>
                        {todayDpr
                          ? 'DPR submitted — check-out unlocked'
                          : 'Check-out stays locked until you submit the DPR'}
                      </Text>
                      <View style={{ marginTop: spacing.lg }}>
                        <Button
                          label="Check out"
                          variant="primary"
                          icon="logout"
                          onPress={() => setSheet('out')}
                        />
                      </View>
                    </>
                  ) : null}
                </>
              ) : (
                <>
                  <Text style={[type.h1, { color: colors.ink, marginTop: 10 }]}>
                    Start your day on site
                  </Text>
                  <Text style={[type.small, { color: colors.ink3, marginTop: 4 }]}>
                    Check-in is verified against the site geofence ({site?.radiusM} m radius).
                  </Text>
                  <View style={{ marginTop: spacing.lg }}>
                    <Button
                      label="Check in"
                      variant="accent"
                      icon="login"
                      onPress={() => setSheet('in')}
                    />
                  </View>
                </>
              )}
            </Card>
          )}

          {!isAdmin ? (
            <Card style={{ marginTop: spacing.md, paddingVertical: 4 }}>
              <RequirementRow
                icon="login"
                title="Check in at site"
                done={Boolean(todayAttendance)}
                detail={todayAttendance ? `at ${formatTime(todayAttendance.checkInAt)}` : 'Location verified'}
              />
              <RequirementRow
                icon="clipboard-text-outline"
                title="Submit daily progress report"
                done={Boolean(todayDpr)}
                detail={todayDpr ? `submitted ${formatTime(todayDpr.submittedAt)}` : 'Required before check-out'}
              />
              <RequirementRow
                icon="logout"
                title="Check out"
                done={Boolean(todayAttendance?.checkOutAt)}
                detail={
                  todayAttendance?.checkOutAt
                    ? `at ${formatTime(todayAttendance.checkOutAt)}`
                    : todayDpr
                      ? 'unlocked'
                      : 'locked until DPR'
                }
                last
              />
            </Card>
          ) : null}

          <SectionHeader title="Quick actions" />
          <View style={styles.actionsGrid}>
            {actions.map((action) => (
              <Pressable
                key={action.label}
                onPress={action.onPress}
                style={({ pressed }) => [styles.actionTile, pressed && { opacity: 0.8 }]}
              >
                <View style={[styles.actionIcon, { backgroundColor: `${action.tone}14` }]}>
                  <MaterialCommunityIcons name={action.icon} size={22} color={action.tone} />
                </View>
                <Text style={[type.smallStrong, { color: colors.ink, marginTop: 10 }]}>
                  {action.label}
                </Text>
              </Pressable>
            ))}
          </View>

          <SectionHeader title="This month" />
          <Card style={styles.statsCard}>
            <View style={styles.statBlock}>
              <Text style={[type.h1, { color: colors.ink }]}>{daysPresent}</Text>
              <Text style={[type.small, { color: colors.ink3 }]}>days on site</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statBlock}>
              <Text style={[type.h1, { color: colors.ink }]}>{receiptsToday}</Text>
              <Text style={[type.small, { color: colors.ink3 }]}>receipts today</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statBlock}>
              <Text style={[type.h1, { color: openDefects ? colors.danger : colors.ink }]}>
                {openDefects}
              </Text>
              <Text style={[type.small, { color: colors.ink3 }]}>open defects</Text>
            </View>
          </Card>

          <SectionHeader
            title="Recent activity"
            actionLabel={openDefects ? 'View defects' : undefined}
            onAction={() => navigation.navigate('Tabs', { screen: 'Defects' })}
          />
          <Card padded={false} style={{ overflow: 'hidden' }}>
            {activity.length === 0 ? (
              <Text style={[type.small, { color: colors.ink3, padding: spacing.lg }]}>
                No activity yet today.
              </Text>
            ) : (
              activity.map((item, index) => (
                <Row
                  key={item.id}
                  icon={item.icon as React.ComponentProps<typeof MaterialCommunityIcons>['name']}
                  tone={item.tone}
                  title={item.title}
                  subtitle={item.sub}
                  value={timeAgo(item.at)}
                  last={index === activity.length - 1}
                />
              ))
            )}
          </Card>
        </View>
      </ScrollView>

      <AttendanceSheet
        visible={sheet !== null}
        mode={sheet ?? 'in'}
        onClose={() => setSheet(null)}
        onDone={() => setSheet(null)}
      />
    </View>
  );
}

function MiniStat({ label, value, tone }: { label: string; value: string; tone: string }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={{ fontSize: 20, fontWeight: '700', color: tone }}>{value}</Text>
      <Text style={[type.small, { color: colors.ink3 }]}>{label}</Text>
    </View>
  );
}

function RequirementRow({
  icon,
  title,
  detail,
  done,
  last = false,
}: {
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  title: string;
  detail: string;
  done: boolean;
  last?: boolean;
}) {
  return (
    <View
      style={[
        styles.reqRow,
        !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
      ]}
    >
      <View
        style={[
          styles.reqDot,
          { backgroundColor: done ? colors.successSoft : colors.surfaceAlt },
        ]}
      >
        <MaterialCommunityIcons
          name={done ? 'check' : icon}
          size={14}
          color={done ? colors.success : colors.ink3}
        />
      </View>
      <Text
        style={[
          type.smallStrong,
          { color: done ? colors.ink3 : colors.ink, flex: 1, textDecorationLine: done ? 'line-through' : 'none' },
        ]}
      >
        {title}
      </Text>
      <Text style={[type.small, { color: done ? colors.success : colors.ink3 }]}>{detail}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    backgroundColor: colors.navy,
    borderBottomLeftRadius: 26,
    borderBottomRightRadius: 26,
    paddingBottom: 46,
  },
  heroInner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
  greet: { ...type.small, color: '#9FB4D0', fontWeight: '500' },
  name: { ...type.h1, color: colors.inkInverse, marginTop: 1 },
  bellBtn: { marginRight: spacing.md, padding: 4 },
  bellBadge: {
    position: 'absolute',
    top: 0,
    right: 0,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  bellBadgeText: { fontSize: 10, fontWeight: '700', color: colors.navy },
  siteRow: { flexDirection: 'row', alignItems: 'center', marginTop: 6, gap: 4 },
  siteText: { ...type.small, color: '#9FB4D0', flex: 1 },

  statusCard: { marginTop: spacing.xs, ...shadow.floating },
  cardTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  adminStats: {
    flexDirection: 'row',
    marginTop: spacing.lg,
    paddingTop: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
  },

  reqRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    paddingHorizontal: spacing.md,
    gap: 10,
  },
  reqDot: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },

  actionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  actionTile: {
    width: '47.7%',
    flexGrow: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    padding: spacing.lg,
    ...shadow.card,
  },
  actionIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },

  statsCard: { flexDirection: 'row', alignItems: 'center' },
  statBlock: { flex: 1 },
  statDivider: {
    width: StyleSheet.hairlineWidth,
    height: 34,
    backgroundColor: colors.line,
    marginHorizontal: spacing.md,
  },
});
