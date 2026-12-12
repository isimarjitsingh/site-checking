import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { DefectStatus } from '../../api/types';
import { Badge, Card, EmptyState, Screen } from '../../components/ui';
import { defectStatusMeta, severityMeta } from '../../lib/status';
import { formatDate, timeAgo } from '../../lib/utils';
import type { RootStackParamList } from '../../navigation/types';
import { useApp } from '../../store/AppContext';
import { colors, shadow, spacing, type } from '../../theme';

type Nav = NativeStackNavigationProp<RootStackParamList>;
type Filter = 'all' | DefectStatus;

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'open', label: 'Open' },
  { value: 'assigned', label: 'Assigned' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'closed', label: 'Closed' },
];

export default function DefectsScreen() {
  const navigation = useNavigation<Nav>();
  const { snapshot, user } = useApp();
  const [filter, setFilter] = React.useState<Filter>('all');

  const all = snapshot?.defects ?? [];
  const visible = filter === 'all' ? all : all.filter((d) => d.status === filter);
  const open = all.filter((d) => d.status !== 'closed' && d.status !== 'rejected').length;
  const overdue = all.filter(
    (d) =>
      d.dueDate &&
      d.status !== 'closed' &&
      d.status !== 'resolved' &&
      new Date(d.dueDate).getTime() < Date.now(),
  ).length;

  const countFor = (value: Filter) =>
    value === 'all' ? all.length : all.filter((d) => d.status === value).length;

  return (
    <Screen edges={['top']} padded={false}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={[type.h1, { color: colors.ink }]}>Defect tracking</Text>
          <Text style={[type.small, { color: colors.ink3, marginTop: 2 }]}>
            {open} open · {overdue} overdue · {all.length} total
          </Text>
        </View>
        <Pressable
          onPress={() => navigation.navigate('DefectForm')}
          style={styles.newButton}
          accessibilityLabel="Report defect"
        >
          <MaterialCommunityIcons name="plus" size={20} color={colors.inkInverse} />
        </Pressable>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterRow}
      >
        {FILTERS.map((item) => {
          const active = filter === item.value;
          return (
            <Pressable
              key={item.value}
              onPress={() => setFilter(item.value)}
              style={[
                styles.filterChip,
                {
                  backgroundColor: active ? colors.navy : colors.surface,
                  borderColor: active ? colors.navy : colors.lineStrong,
                },
              ]}
            >
              <Text
                style={[
                  type.smallStrong,
                  { color: active ? colors.inkInverse : colors.ink2 },
                ]}
              >
                {item.label} {countFor(item.value)}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.md }}>
        {visible.length === 0 ? (
          <EmptyState
            icon="alert-octagon-outline"
            title="Nothing here"
            message="No defects match this filter. Report a material or workmanship issue with a photo and it appears here for the admin."
            actionLabel="Report a defect"
            onAction={() => navigation.navigate('DefectForm')}
          />
        ) : (
          <View style={{ gap: 10 }}>
            {visible.map((defect) => {
              const status = defectStatusMeta[defect.status];
              const severity = severityMeta[defect.severity];
              const reporter = snapshot?.users.find((u) => u.id === defect.reportedBy);
              const assignee = snapshot?.users.find((u) => u.id === defect.assignedTo);
              const isOverdue =
                defect.dueDate &&
                defect.status !== 'closed' &&
                defect.status !== 'resolved' &&
                new Date(defect.dueDate).getTime() < Date.now();
              return (
                <Card
                  key={defect.id}
                  onPress={() => navigation.navigate('DefectDetail', { defectId: defect.id })}
                >
                  <View style={styles.cardTop}>
                    <Text style={[type.mono, { color: colors.ink3 }]}>{defect.code}</Text>
                    <Badge label={severity.label} tone={severity.tone} />
                    <View style={{ flex: 1 }} />
                    <Badge label={status.label} tone={status.tone} dot={defect.status === 'open'} />
                  </View>

                  <Text
                    numberOfLines={2}
                    style={[type.body, { color: colors.ink, marginTop: 10 }]}
                  >
                    {defect.description}
                  </Text>

                  <View style={styles.metaRow}>
                    <MaterialCommunityIcons name="map-marker-outline" size={13} color={colors.ink3} />
                    <Text numberOfLines={1} style={styles.metaText}>
                      {defect.location || 'Location not set'}
                    </Text>
                    <Text style={styles.dot}>·</Text>
                    <Text style={styles.metaText}>{timeAgo(defect.createdAt)}</Text>
                  </View>

                  <View style={styles.footerRow}>
                    <Text style={[type.small, { color: colors.ink3 }]} numberOfLines={1}>
                      {reporter?.name ?? 'Unknown'} → {assignee?.name ?? 'unassigned'}
                    </Text>
                    {isOverdue ? (
                      <Badge label={`Due ${formatDate(defect.dueDate)}`} tone="danger" />
                    ) : defect.dueDate ? (
                      <Badge label={`Due ${formatDate(defect.dueDate)}`} tone="neutral" />
                    ) : null}
                  </View>

                  {defect.photos.length > 0 ? (
                    <View style={styles.photoNote}>
                      <MaterialCommunityIcons
                        name="image-multiple-outline"
                        size={13}
                        color={colors.info}
                      />
                      <Text style={[type.small, { color: colors.info, marginLeft: 5 }]}>
                        {defect.photos.length} photo(s) attached
                      </Text>
                    </View>
                  ) : null}

                  {user?.role === 'admin' && defect.status === 'open' ? (
                    <Text style={[type.small, { color: colors.warning, marginTop: 8 }]}>
                      Needs assignment
                    </Text>
                  ) : null}
                </Card>
              );
            })}
          </View>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    marginTop: spacing.md,
  },
  newButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.navy,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.card,
  },
  filterRow: { paddingHorizontal: spacing.lg, gap: 8, paddingVertical: spacing.lg },
  filterChip: {
    height: 34,
    paddingHorizontal: 13,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  metaRow: { flexDirection: 'row', alignItems: 'center', marginTop: 10, gap: 4 },
  metaText: { ...type.small, color: colors.ink3, flexShrink: 1 },
  dot: { color: colors.ink3, marginHorizontal: 2 },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
    gap: 8,
  },
  photoNote: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
});
