import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { AppBar, Badge, Card, EmptyState, Screen, SectionHeader } from '../../components/ui';
import { timeAgo } from '../../lib/utils';
import type { RootStackParamList } from '../../navigation/types';
import { useApp } from '../../store/AppContext';
import { colors, radius, spacing, type } from '../../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Notifications'>;

const ICONS: Record<string, React.ComponentProps<typeof MaterialCommunityIcons>['name']> = {
  dpr_submitted: 'clipboard-check-outline',
  dpr_reviewed: 'clipboard-edit-outline',
  dpr_reminder: 'clipboard-text-clock-outline',
  handover_pending: 'swap-horizontal',
  defect_assigned: 'alert-octagon-outline',
  attendance_override: 'lock-open-outline',
};

export default function NotificationsScreen({ navigation }: Props) {
  const { snapshot, markRead, markAllRead, unreadNotifications } = useApp();
  const items = snapshot?.notifications ?? [];

  const open = (id: string, title: string, body: string) => {
    void markRead(id).catch(() => undefined);
    Alert.alert(title, body);
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <AppBar
        title="Notifications"
        subtitle={unreadNotifications ? `${unreadNotifications} unread` : 'All caught up'}
        onBack={() => navigation.goBack()}
        right={
          unreadNotifications > 0 ? (
            <Pressable onPress={() => void markAllRead()} hitSlop={8}>
              <Text style={[type.smallStrong, { color: colors.info }]}>Mark all read</Text>
            </Pressable>
          ) : (
            <View style={{ width: 8 }} />
          )
        }
      />
      <Screen edges={[]}>
        {items.length === 0 ? (
          <EmptyState
            icon="bell-off-outline"
            title="No notifications"
            message="DPR submissions, handovers awaiting you and defect assignments will appear here."
          />
        ) : (
          <>
            <SectionHeader title="Recent" />
            <View style={{ gap: 10 }}>
              {items.map((n) => {
                const unread = !n.readAt;
                return (
                  <Pressable key={n.id} onPress={() => open(n.id, n.title, n.body)}>
                    <Card style={unread ? styles.unread : undefined}>
                      <View style={styles.row}>
                        <View style={styles.iconWrap}>
                          <MaterialCommunityIcons
                            name={ICONS[n.type] ?? 'bell-outline'}
                            size={19}
                            color={unread ? colors.navy : colors.ink3}
                          />
                        </View>
                        <View style={{ flex: 1 }}>
                          <View style={styles.headRow}>
                            <Text
                              style={[
                                type.smallStrong,
                                { color: colors.ink, flex: 1 },
                              ]}
                              numberOfLines={1}
                            >
                              {n.title}
                            </Text>
                            {unread ? <Badge label="NEW" tone="accent" dot /> : null}
                          </View>
                          <Text style={[type.small, { color: colors.ink2, marginTop: 2 }]} numberOfLines={3}>
                            {n.body}
                          </Text>
                          <Text style={[type.caption, { color: colors.ink3, marginTop: 4 }]}>
                            {timeAgo(n.createdAt)}
                          </Text>
                        </View>
                      </View>
                    </Card>
                  </Pressable>
                );
              })}
            </View>
          </>
        )}
      </Screen>
    </View>
  );
}

const styles = StyleSheet.create({
  unread: { borderColor: colors.accent, borderWidth: 1 },
  row: { flexDirection: 'row', gap: 10 },
  iconWrap: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
