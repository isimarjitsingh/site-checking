import { MaterialCommunityIcons } from '@expo/vector-icons';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Screen,
  SectionHeader,
  Segmented,
} from '../../components/ui';
import { AuthImage, isPdf } from '../../components/AuthImage';
import { handoverStatusMeta, receiptStatusMeta } from '../../lib/status';
import { formatDate, formatTime, timeAgo } from '../../lib/utils';
import type { DocumentSegment, RootStackParamList, TabParamList } from '../../navigation/types';
import { useApp } from '../../store/AppContext';
import { colors, radius, shadow, spacing, type } from '../../theme';

type Nav = NativeStackNavigationProp<RootStackParamList>;

export default function DocumentsScreen() {
  const navigation = useNavigation<Nav>();
  const route = useRoute<RouteProp<TabParamList, 'Documents'>>();
  const { snapshot, user, ackHandover, voidReceipt } = useApp();
  const [expandedChecklist, setExpandedChecklist] = React.useState<string | null>(null);
  const [segment, setSegment] = React.useState<DocumentSegment>(
    route.params?.segment ?? 'receipts',
  );

  React.useEffect(() => {
    if (route.params?.segment) setSegment(route.params.segment);
  }, [route.params?.segment]);

  const canReceive = user?.role === 'engineer' || user?.role === 'supervisor' || user?.role === 'admin';
  const receipts = snapshot?.receipts ?? [];
  const handovers = snapshot?.handovers ?? [];
  const pendingAcks = handovers.filter(
    (h) => h.toUserId === user?.id && h.status === 'pending_ack',
  ).length;
  const checklists = snapshot?.checklists ?? [];
  const templates = snapshot?.templates ?? [];

  const confirmAck = (id: string) => {
    Alert.alert(
      'Acknowledge handover',
      'Confirm that the listed material was physically received by you. This is recorded with your name and time.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Confirm received',
          onPress: async () => {
            try {
              await ackHandover(id, 'in_app');
            } catch (e) {
              Alert.alert('Could not acknowledge', e instanceof Error ? e.message : 'Try again.');
            }
          },
        },
      ],
    );
  };

  return (
    <Screen edges={['top']}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={[type.h1, { color: colors.ink }]}>Documents</Text>
          <Text style={[type.small, { color: colors.ink3, marginTop: 2 }]}>
            Receipts, handovers and quality checklists
          </Text>
        </View>
        {segment !== 'checklists' ? (
          <Pressable
            onPress={() =>
              navigation.navigate(segment === 'receipts' ? 'ReceiptForm' : 'HandoverForm')
            }
            style={styles.newButton}
            accessibilityLabel="New document"
          >
            <MaterialCommunityIcons name="plus" size={20} color={colors.inkInverse} />
          </Pressable>
        ) : null}
      </View>

      <View style={{ marginTop: spacing.lg }}>
        <Segmented
          value={segment}
          onChange={setSegment}
          options={[
            { value: 'receipts', label: `Receipts ${receipts.length}` },
            { value: 'handovers', label: pendingAcks ? `Handovers ${pendingAcks} new` : 'Handovers' },
            { value: 'checklists', label: 'Checklists' },
          ]}
        />
      </View>

      {!canReceive && segment === 'receipts' ? (
        <Card style={{ marginTop: spacing.lg, backgroundColor: colors.warningSoft }}>
          <Text style={[type.smallStrong, { color: colors.warning }]}>Restricted upload</Text>
          <Text style={[type.small, { color: colors.ink2, marginTop: 4 }]}>
            Only site engineers and supervisors can record vehicle receiving. You can still view
            what has been received.
          </Text>
        </Card>
      ) : null}

      {segment === 'receipts' ? (
        <>
          <SectionHeader title="Vehicle receiving" actionLabel={canReceive ? 'Record' : undefined} onAction={() => navigation.navigate('ReceiptForm')} />
          {receipts.length === 0 ? (
            <EmptyState
              icon="truck-delivery-outline"
              title="No vehicles recorded"
              message="Log the challan, LR and material when a vehicle enters the site."
              actionLabel={canReceive ? 'Record a vehicle' : undefined}
              onAction={() => navigation.navigate('ReceiptForm')}
            />
          ) : (
            <View style={{ gap: 10 }}>
              {receipts.map((receipt) => {
                const meta = receiptStatusMeta[receipt.status];
                const receiver = snapshot?.users.find((u) => u.id === receipt.receivedBy);
                return (
                  <Card key={receipt.id} style={styles.docCard}>
                    <View style={styles.docHeader}>
                      <View style={styles.vehicleIcon}>
                        <MaterialCommunityIcons
                          name="truck-delivery-outline"
                          size={20}
                          color={colors.info}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[type.bodyStrong, { color: colors.ink }]}>
                          {receipt.vehicleNo}
                        </Text>
                        <Text style={[type.small, { color: colors.ink3, marginTop: 1 }]}>
                          {receipt.supplier}
                        </Text>
                      </View>
                      <Badge label={meta.label} tone={meta.tone} />
                    </View>

                    <View style={styles.docMeta}>
                      <DocMeta label="Challan" value={receipt.challanNo} />
                      <DocMeta label="LR" value={receipt.lrNo || '—'} />
                      <DocMeta label="Material" value={receipt.material} />
                      <DocMeta label="Quantity" value={`${receipt.qty} ${receipt.uom}`} />
                    </View>

                    <Text style={[type.small, { color: colors.ink3, marginTop: spacing.md }]}>
                      {formatDate(receipt.receivedAt)} · {formatTime(receipt.receivedAt)} ·{' '}
                      {receiver?.name ?? 'Site team'} · {receipt.gate}
                    </Text>

                    {receipt.photos.length > 0 ? (
                      <View style={styles.photoRow}>
                        {receipt.photos.map((uri) =>
                          isPdf(uri) ? (
                            <View key={uri} style={styles.pdfTile}>
                              <MaterialCommunityIcons name="file-pdf-box" size={22} color={colors.danger} />
                              <Text style={[type.caption, { color: colors.ink3 }]}>PDF</Text>
                            </View>
                          ) : (
                            <AuthImage key={uri} uri={uri} style={styles.docPhoto} />
                          ),
                        )}
                      </View>
                    ) : null}

                    {user?.role === 'admin' && receipt.status === 'active' ? (
                      <View style={{ marginTop: spacing.md }}>
                        <Button
                          label="Void receipt"
                          size="md"
                          variant="outline"
                          icon="cancel"
                          onPress={() =>
                            Alert.alert('Void this receipt?', 'The entry is kept for audit but marked void.', [
                              { text: 'Cancel', style: 'cancel' },
                              {
                                text: 'Void',
                                style: 'destructive',
                                onPress: () =>
                                  void voidReceipt(receipt.id).catch((e) =>
                                    Alert.alert(
                                      'Could not void',
                                      e instanceof Error ? e.message : 'Try again.',
                                    ),
                                  ),
                              },
                            ])
                          }
                        />
                      </View>
                    ) : null}
                  </Card>
                );
              })}
            </View>
          )}
        </>
      ) : null}

      {segment === 'handovers' ? (
        <>
          <SectionHeader
            title="Material handovers"
            actionLabel="New handover"
            onAction={() => navigation.navigate('HandoverForm')}
          />
          {handovers.length === 0 ? (
            <EmptyState
              icon="swap-horizontal"
              title="No handovers yet"
              message="Issue or return material and the receiver acknowledges it in the app."
              actionLabel="Create handover"
              onAction={() => navigation.navigate('HandoverForm')}
            />
          ) : (
            <View style={{ gap: 10 }}>
              {handovers.map((handover) => {
                const meta = handoverStatusMeta[handover.status];
                const from = snapshot?.users.find((u) => u.id === handover.fromUserId);
                const mine = handover.toUserId === user?.id;
                return (
                  <Card key={handover.id}>
                    <View style={styles.docHeader}>
                      <View style={[styles.vehicleIcon, { backgroundColor: `${colors.accent}16` }]}>
                        <MaterialCommunityIcons
                          name="swap-horizontal"
                          size={20}
                          color={colors.accentInk}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[type.bodyStrong, { color: colors.ink }]}>
                          {from?.name ?? 'Site'} → {handover.toPartyName}
                        </Text>
                        <Text style={[type.small, { color: colors.ink3, marginTop: 1 }]}>
                          {timeAgo(handover.createdAt)} · {handover.items.length} material line(s)
                        </Text>
                      </View>
                      <Badge label={meta.label} tone={meta.tone} dot={handover.status === 'pending_ack'} />
                    </View>

                    <View style={styles.itemList}>
                      {handover.items.map((item) => (
                        <View key={item.id} style={styles.itemRow}>
                          <Text style={[type.small, { color: colors.ink2 }]}>{item.material}</Text>
                          <Text style={[type.smallStrong, { color: colors.ink }]}>
                            {item.qty} {item.uom}
                          </Text>
                        </View>
                      ))}
                    </View>

                    {handover.notes ? (
                      <Text style={[type.small, { color: colors.ink3, marginTop: 8 }]}>
                        “{handover.notes}”
                      </Text>
                    ) : null}

                    {mine && handover.status === 'pending_ack' ? (
                      <View style={{ marginTop: spacing.md }}>
                        <Button
                          label="Acknowledge receipt"
                          size="md"
                          variant="accent"
                          icon="check-decagram-outline"
                          onPress={() => confirmAck(handover.id)}
                        />
                      </View>
                    ) : handover.acknowledgedAt ? (
                      <Text style={[type.small, { color: colors.success, marginTop: 8 }]}>
                        Acknowledged {timeAgo(handover.acknowledgedAt)} via{' '}
                        {handover.ackMethod === 'otp' ? 'OTP' : 'in-app confirmation'}
                      </Text>
                    ) : null}
                  </Card>
                );
              })}
            </View>
          )}
        </>
      ) : null}

      {segment === 'checklists' ? (
        <>
          <SectionHeader title="Start a checklist" />
          <View style={{ gap: 10 }}>
            {templates.map((template) => (
              <Pressable
                key={template.id}
                onPress={() => navigation.navigate('ChecklistRun', { templateId: template.id })}
                style={({ pressed }) => [pressed && { opacity: 0.85 }]}
              >
                <Card style={styles.templateCard}>
                  <View style={styles.templateIcon}>
                    <MaterialCommunityIcons
                      name="clipboard-check-outline"
                      size={20}
                      color={colors.success}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[type.bodyStrong, { color: colors.ink }]}>{template.name}</Text>
                    <Text style={[type.small, { color: colors.ink3, marginTop: 2 }]}>
                      {template.items.length} checks · {template.type}
                    </Text>
                  </View>
                  <MaterialCommunityIcons name="chevron-right" size={20} color={colors.ink3} />
                </Card>
              </Pressable>
            ))}
          </View>

          <SectionHeader title="Submitted checklists" />
          {checklists.length === 0 ? (
            <EmptyState
              icon="clipboard-text-outline"
              title="No checklists submitted"
              message="Completed quality and safety checklists appear here for the admin to review."
            />
          ) : (
            <View style={{ gap: 10 }}>
              {checklists.map((checklist) => {
                const failed = checklist.items.filter((i) => i.result === 'fail').length;
                const expanded = expandedChecklist === checklist.id;
                return (
                  <Pressable
                    key={checklist.id}
                    onPress={() => setExpandedChecklist(expanded ? null : checklist.id)}
                  >
                    <Card>
                      <View style={styles.docHeader}>
                        <View style={{ flex: 1 }}>
                          <Text style={[type.bodyStrong, { color: colors.ink }]}>
                            {checklist.templateName}
                          </Text>
                          <Text style={[type.small, { color: colors.ink3, marginTop: 1 }]}>
                            {checklist.location}
                          </Text>
                        </View>
                        <Badge
                          label={failed ? `${failed} failed` : 'All clear'}
                          tone={failed ? 'danger' : 'success'}
                        />
                        <MaterialCommunityIcons
                          name={expanded ? 'chevron-up' : 'chevron-down'}
                          size={18}
                          color={colors.ink3}
                        />
                      </View>
                      <Text style={[type.small, { color: colors.ink3, marginTop: spacing.md }]}>
                        {checklist.items.length} items · submitted{' '}
                        {checklist.submittedAt ? timeAgo(checklist.submittedAt) : 'as draft'} ·{' '}
                        {checklist.activity}
                      </Text>
                      {expanded ? (
                        <View style={styles.checklistDetail}>
                          {checklist.items.map((item) => (
                            <View key={item.id} style={styles.checkItem}>
                              <Text style={[type.small, { color: colors.ink, flex: 1 }]}>
                                {item.seq}. {item.description}
                                {item.remark ? (
                                  <Text style={{ color: colors.danger }}> — {item.remark}</Text>
                                ) : null}
                              </Text>
                              <Badge
                                label={(item.result ?? 'pending').toUpperCase()}
                                tone={
                                  item.result === 'fail'
                                    ? 'danger'
                                    : item.result === 'pass'
                                      ? 'success'
                                      : 'neutral'
                                }
                              />
                              {item.photo ? (
                                isPdf(item.photo) ? (
                                  <View style={styles.pdfTileSmall}>
                                    <MaterialCommunityIcons name="file-pdf-box" size={16} color={colors.danger} />
                                  </View>
                                ) : (
                                  <AuthImage uri={item.photo} style={styles.checkPhoto} />
                                )
                              ) : null}
                            </View>
                          ))}
                        </View>
                      ) : null}
                    </Card>
                  </Pressable>
                );
              })}
            </View>
          )}
        </>
      ) : null}
    </Screen>
  );
}

function DocMeta({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.docMetaItem}>
      <Text style={[type.caption, { color: colors.ink3 }]}>{label.toUpperCase()}</Text>
      <Text numberOfLines={2} style={[type.smallStrong, { color: colors.ink, marginTop: 2 }]}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  photoRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: spacing.md },
  docPhoto: { width: 76, height: 76, borderRadius: radius.sm, backgroundColor: colors.surfaceAlt },
  pdfTile: {
    width: 76,
    height: 76,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  pdfTileSmall: {
    width: 40,
    height: 40,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checklistDetail: { marginTop: spacing.md, gap: 8 },
  checkItem: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  checkPhoto: { width: 40, height: 40, borderRadius: radius.sm, backgroundColor: colors.surfaceAlt },
  header: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.md },
  newButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.navy,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.card,
  },
  docCard: {},
  docHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  vehicleIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.infoSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  docMeta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
  },
  docMetaItem: { width: '46%' },
  itemList: {
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
    gap: 6,
  },
  itemRow: { flexDirection: 'row', justifyContent: 'space-between' },
  templateCard: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  templateIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.successSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
