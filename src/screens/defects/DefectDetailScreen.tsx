import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { AuthImage, isPdf } from '../../components/AuthImage';
import { PhotoPicker } from '../../components/PhotoPicker';
import { DefectStatus } from '../../api/types';
import {
  AppBar,
  Badge,
  Button,
  Card,
  Chip,
  Input,
  Screen,
  SectionHeader,
  Sheet,
} from '../../components/ui';
import { defectStatusMeta, severityMeta } from '../../lib/status';
import { formatDate, formatTime, timeAgo } from '../../lib/utils';
import type { RootStackParamList } from '../../navigation/types';
import { useApp } from '../../store/AppContext';
import { colors, radius, spacing, type } from '../../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'DefectDetail'>;

export default function DefectDetailScreen({ navigation, route }: Props) {
  const { snapshot, user, setDefectStatus } = useApp();
  const defect = snapshot?.defects.find((d) => d.id === route.params.defectId);

  const [action, setAction] = React.useState<{ to: DefectStatus; label: string } | null>(null);
  const [note, setNote] = React.useState('');
  const [assignee, setAssignee] = React.useState<string | null>(null);
  const [proofPhotos, setProofPhotos] = React.useState<string[]>([]);
  const [saving, setSaving] = React.useState(false);

  if (!defect) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.canvas }}>
        <AppBar title="Defect" onBack={() => navigation.goBack()} />
        <Screen edges={[]}>
          <Text style={[type.body, { color: colors.ink3, marginTop: spacing.xl }]}>
            This defect no longer exists.
          </Text>
        </Screen>
      </View>
    );
  }

  const status = defectStatusMeta[defect.status];
  const severity = severityMeta[defect.severity];
  const reporter = snapshot?.users.find((u) => u.id === defect.reportedBy);
  const assigned = snapshot?.users.find((u) => u.id === defect.assignedTo);
  const isAdmin = user?.role === 'admin';
  const isMine = defect.assignedTo === user?.id;

  const candidates = (snapshot?.users ?? []).filter(
    (u) => u.role === 'engineer' || u.role === 'supervisor',
  );

  const run = async (
    to: DefectStatus,
    text: string,
    extra?: { assignedTo?: string; dueDate?: string; photos?: string[] },
  ) => {
    try {
      setSaving(true);
      await setDefectStatus(defect.id, to, text, extra);
      setAction(null);
      setNote('');
      setAssignee(null);
      setProofPhotos([]);
    } catch (e) {
      Alert.alert('Could not update', e instanceof Error ? e.message : 'Try again.');
    } finally {
      setSaving(false);
    }
  };

  const confirmAction = () => {
    if (!action) return;
    if (note.trim().length < 4) {
      Alert.alert('Add a note', 'Explain the action so the timeline stays useful.');
      return;
    }
    if (action.to === 'resolved' && defect.photos.length === 0 && proofPhotos.length === 0) {
      Alert.alert('Proof photo needed', 'Attach a photo showing the fix before resolving.');
      return;
    }
    void run(action.to, note.trim(), {
      photos: action.to === 'resolved' ? proofPhotos : undefined,
    });
  };

  const assign = () => {
    const person = candidates.find((u) => u.id === assignee);
    if (!person) {
      Alert.alert('Select a person', 'Choose who should resolve this defect.');
      return;
    }
    // Default due date: three days out, in site-local terms (ISO date string).
    const due = new Date(Date.now() + 3 * 24 * 3600 * 1000).toISOString();
    void run('assigned', `Assigned to ${person.name}.`, {
      assignedTo: person.id,
      dueDate: due,
    });
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <AppBar
        title={defect.code}
        subtitle={`${defect.category} · reported ${timeAgo(defect.createdAt)}`}
        onBack={() => navigation.goBack()}
        right={<View style={{ width: 8 }} />}
      />
      <Screen edges={[]}>
        <Card style={{ marginTop: spacing.md }}>
          <View style={styles.statusRow}>
            <Badge label={status.label} tone={status.tone} dot />
            <Badge label={`${severity.label} severity`} tone={severity.tone} />
            <View style={{ flex: 1 }} />
            {defect.dueDate ? (
              <Badge label={`Due ${formatDate(defect.dueDate)}`} tone="neutral" />
            ) : null}
          </View>

          <Text style={[type.h2, { color: colors.ink, marginTop: spacing.md }]}>
            {defect.material || defect.category}
          </Text>
          <Text style={[type.body, { color: colors.ink2, marginTop: 8 }]}>
            {defect.description}
          </Text>

          <View style={styles.metaGrid}>
            <Meta label="Location" value={defect.location || '—'} icon="map-marker-outline" />
            <Meta label="Supplier" value={defect.supplier || '—'} icon="truck-outline" />
            <Meta label="Reported by" value={reporter?.name ?? '—'} icon="account-outline" />
            <Meta
              label="Assigned to"
              value={assigned?.name ?? 'Unassigned'}
              icon="account-check-outline"
            />
          </View>
        </Card>

        {defect.photos.length > 0 ? (
          <>
            <SectionHeader title="Photos" />
            <View style={styles.photoGrid}>
              {defect.photos.map((uri) =>
                isPdf(uri) ? (
                  <View key={uri} style={[styles.photo, styles.pdfTile]}>
                    <Text style={[type.caption, { color: colors.danger, fontWeight: '700' }]}>
                      PDF
                    </Text>
                  </View>
                ) : (
                  <AuthImage key={uri} uri={uri} style={styles.photo} />
                ),
              )}
            </View>
          </>
        ) : null}

        <SectionHeader title="Timeline" />
        <Card padded={false} style={{ padding: spacing.lg }}>
          {defect.events.map((event, index) => {
            const actor = snapshot?.users.find((u) => u.id === event.actorId);
            const to = defectStatusMeta[event.toStatus];
            const last = index === defect.events.length - 1;
            return (
              <View key={event.id} style={styles.timelineRow}>
                <View style={styles.timelineRail}>
                  <View style={[styles.timelineDot, { backgroundColor: `${colors.navy}14` }]}>
                    <MaterialCommunityIcons
                      name={event.toStatus === 'resolved' ? 'check' : 'circle-small'}
                      size={12}
                      color={colors.navy}
                    />
                  </View>
                  {!last ? <View style={styles.timelineLine} /> : null}
                </View>
                <View style={{ flex: 1, paddingBottom: last ? 0 : spacing.lg }}>
                  <View style={styles.timelineHead}>
                    <Text style={[type.smallStrong, { color: colors.ink }]}>
                      {to.label}
                    </Text>
                    <Text style={[type.small, { color: colors.ink3 }]}>
                      {formatDate(event.at)} · {formatTime(event.at)}
                    </Text>
                  </View>
                  <Text style={[type.small, { color: colors.ink3, marginTop: 2 }]}>
                    {actor?.name ?? 'System'} — {event.note || 'Status updated.'}
                  </Text>
                </View>
              </View>
            );
          })}
        </Card>

        <SectionHeader title="Actions" />
        <View style={{ gap: 10 }}>
          {isAdmin && defect.status === 'open' ? (
            <>
              <Button
                label="Assign for resolution"
                icon="account-check-outline"
                onPress={() => {
                  setAssignee(candidates[0]?.id ?? null);
                  setAction({ to: 'assigned', label: 'Assign' });
                }}
              />
              <Button
                label="Reject as invalid"
                variant="outline"
                icon="close-circle-outline"
                onPress={() => setAction({ to: 'rejected', label: 'Reject' })}
              />
            </>
          ) : null}

          {(isAdmin || isMine) && defect.status === 'assigned' ? (
            <Button
              label="Start work"
              variant="secondary"
              icon="hammer-wrench"
              onPress={() => setAction({ to: 'in_progress', label: 'Start work' })}
            />
          ) : null}

          {(isAdmin || isMine) && (defect.status === 'assigned' || defect.status === 'in_progress') ? (
            <Button
              label="Mark resolved"
              variant="primary"
              icon="check-circle-outline"
              onPress={() => setAction({ to: 'resolved', label: 'Resolve' })}
            />
          ) : null}

          {isAdmin && defect.status === 'resolved' ? (
            <Button
              label="Close defect"
              icon="archive-check-outline"
              onPress={() => setAction({ to: 'closed', label: 'Close' })}
            />
          ) : null}

          {defect.status === 'resolved' && !isAdmin && defect.reportedBy === user?.id ? (
            <Button
              label="Reopen defect"
              variant="outline"
              icon="restore"
              onPress={() => setAction({ to: 'in_progress', label: 'Reopen' })}
            />
          ) : null}

          {defect.status === 'closed' ? (
            <Text style={[type.small, { color: colors.ink3, textAlign: 'center' }]}>
              This defect is closed and stays in the record for audit.
            </Text>
          ) : null}
        </View>
      </Screen>

      <Sheet
        visible={action !== null}
        onClose={() => setAction(null)}
        title={action?.to === 'assigned' ? 'Assign defect' : `${action?.label} defect`}
      >
        {action?.to === 'assigned' ? (
          <>
            <Text style={[type.small, { color: colors.ink3, marginBottom: spacing.md }]}>
              The assignee is notified and the change is logged with your name.
            </Text>
            <View style={styles.chipWrap}>
              {candidates.map((person) => (
                <Chip
                  key={person.id}
                  label={person.name}
                  selected={assignee === person.id}
                  onPress={() => setAssignee(person.id)}
                />
              ))}
            </View>
            <View style={{ marginTop: spacing.lg }}>
              <Button label="Assign" onPress={assign} loading={saving} />
            </View>
          </>
        ) : (
          <>
            <Input
              label="Note"
              value={note}
              onChangeText={setNote}
              placeholder={
                action?.to === 'resolved'
                  ? 'What was done to fix it?'
                  : 'Why is this action being taken?'
              }
              multiline
            />
            {action?.to === 'resolved' ? (
              <PhotoPicker
                photos={proofPhotos}
                onChange={setProofPhotos}
                max={3}
                label="Proof photo (required if none attached yet)"
              />
            ) : null}
            <Button
              label={action?.label ?? 'Confirm'}
              onPress={confirmAction}
              loading={saving}
              variant={action?.to === 'rejected' ? 'danger' : 'primary'}
            />
          </>
        )}
      </Sheet>
    </View>
  );
}

function Meta({
  label,
  value,
  icon,
}: {
  label: string;
  value: string;
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
}) {
  return (
    <View style={styles.metaItem}>
      <MaterialCommunityIcons name={icon} size={14} color={colors.ink3} />
      <View style={{ flex: 1, marginLeft: 6 }}>
        <Text style={[type.caption, { color: colors.ink3 }]}>{label.toUpperCase()}</Text>
        <Text style={[type.smallStrong, { color: colors.ink, marginTop: 1 }]}>{value}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  metaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
    marginTop: spacing.lg,
    paddingTop: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
  },
  metaItem: { flexDirection: 'row', width: '47%' },
  photoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  photo: {
    width: 104,
    height: 104,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceAlt,
  },
  pdfTile: { alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.line },
  timelineRow: { flexDirection: 'row', gap: 10 },
  timelineRail: { alignItems: 'center', width: 22 },
  timelineDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timelineLine: {
    flex: 1,
    width: 1.5,
    backgroundColor: colors.line,
    marginVertical: 3,
  },
  timelineHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
