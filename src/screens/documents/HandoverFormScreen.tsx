import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { RECEIPT_UOMS } from '../../api/backend';
import { HandoverItem } from '../../api/types';
import { PhotoPicker } from '../../components/PhotoPicker';
import {
  AppBar,
  Button,
  Chip,
  Input,
  Screen,
  SectionHeader,
} from '../../components/ui';
import type { RootStackParamList } from '../../navigation/types';
import { useApp } from '../../store/AppContext';
import { colors, radius, spacing, type } from '../../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'HandoverForm'>;

export default function HandoverFormScreen({ navigation }: Props) {
  const { snapshot, addHandover, user } = useApp();
  const teammates = (snapshot?.users ?? []).filter((u) => u.id !== user?.id && u.active);

  const [recipientId, setRecipientId] = React.useState<string | null>(null);
  const [external, setExternal] = React.useState(false);
  const [manualName, setManualName] = React.useState('');
  const [items, setItems] = React.useState<HandoverItem[]>([
    { id: '1', material: '', qty: 0, uom: 'Bags' },
  ]);
  const [notes, setNotes] = React.useState('');
  const [photos, setPhotos] = React.useState<string[]>([]);
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  const recipient = teammates.find((u) => u.id === recipientId);
  const toPartyName = external ? manualName : recipient?.name ?? '';

  const updateItem = (id: string, patch: Partial<HandoverItem>) => {
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const submit = async () => {
    setError(null);
    if (!toPartyName.trim()) {
      setError('Select the person receiving the material.');
      return;
    }
    const validItems = items.filter((item) => item.material.trim() && item.qty > 0);
    if (validItems.length === 0) {
      setError('Add at least one material line with a quantity.');
      return;
    }
    setSaving(true);
    try {
      await addHandover({
        toUserId: external ? null : recipientId,
        toPartyName: toPartyName.trim(),
        toPartyCompany: recipient ? 'Site Execution' : 'External',
        items: validItems.map((item) => ({ ...item, material: item.material.trim() })),
        notes,
        photos,
      });
      Alert.alert(
        'Handover created',
        external
          ? 'Saved. External receivers are acknowledged by the admin.'
          : `${toPartyName} has been asked to acknowledge receipt in the app.`,
        [{ text: 'Done', onPress: () => navigation.goBack() }],
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the handover.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <AppBar
        title="Material handover"
        subtitle="Issue or return material with acknowledgement"
        onBack={() => navigation.goBack()}
        right={<View style={{ width: 8 }} />}
      />
      <Screen edges={[]}>
        <SectionHeader title="Receiving person" style={{ marginTop: spacing.md }} />
        <View style={styles.chipWrap}>
          {teammates.map((mate) => (
            <Chip
              key={mate.id}
              label={mate.name}
              selected={!external && recipientId === mate.id}
              onPress={() => {
                setExternal(false);
                setRecipientId(mate.id);
                setError(null);
              }}
            />
          ))}
          <Chip
            label="External party"
            icon="account-arrow-right-outline"
            selected={external}
            onPress={() => {
              setExternal(true);
              setRecipientId(null);
            }}
          />
        </View>

        {external ? (
          <View style={{ marginTop: spacing.lg }}>
            <Input
              label="Name of the person / vendor"
              value={manualName}
              onChangeText={setManualName}
              placeholder="e.g. Gurpreet — Sharma Traders"
              icon="account-outline"
            />
          </View>
        ) : recipient ? (
          <Text style={[type.small, { color: colors.ink3, marginTop: spacing.md }]}>
            {recipient.name} will get a notification and must acknowledge receipt.
          </Text>
        ) : null}

        <SectionHeader
          title="Material issued"
          actionLabel="Add line"
          onAction={() =>
            setItems((prev) => [
              ...prev,
              { id: String(Date.now()), material: '', qty: 0, uom: 'Bags' },
            ])
          }
        />

        {items.map((item, index) => (
          <View key={item.id} style={styles.itemCard}>
            <View style={styles.itemHeader}>
              <Text style={[type.caption, { color: colors.ink3 }]}>LINE {index + 1}</Text>
              {items.length > 1 ? (
                <Pressable
                  onPress={() => setItems((prev) => prev.filter((i) => i.id !== item.id))}
                  hitSlop={8}
                >
                  <MaterialCommunityIcons name="trash-can-outline" size={17} color={colors.ink3} />
                </Pressable>
              ) : null}
            </View>
            <TextInput
              value={item.material}
              onChangeText={(v) => updateItem(item.id, { material: v })}
              placeholder="Material description"
              placeholderTextColor={colors.ink3}
              style={styles.itemInput}
            />
            <View style={styles.qtyRow}>
              <TextInput
                value={item.qty ? String(item.qty) : ''}
                onChangeText={(v) =>
                  updateItem(item.id, { qty: Number(v.replace(/[^0-9.]/g, '')) })
                }
                placeholder="Qty"
                placeholderTextColor={colors.ink3}
                keyboardType="decimal-pad"
                style={[styles.itemInput, { flex: 1, marginBottom: 0 }]}
              />
              <View style={styles.uomWrap}>
                {RECEIPT_UOMS.slice(0, 4).map((unit) => (
                  <Chip
                    key={unit}
                    label={unit}
                    selected={item.uom === unit}
                    onPress={() => updateItem(item.id, { uom: unit })}
                  />
                ))}
              </View>
            </View>
          </View>
        ))}

        <View style={{ marginTop: spacing.lg }}>
          <Input
            label="Notes"
            value={notes}
            onChangeText={setNotes}
            placeholder="Purpose, location or condition of the material"
            multiline
          />
        </View>

        <PhotoPicker photos={photos} onChange={setPhotos} max={3} label="Handover photos" />

        {error ? (
          <View style={styles.errorBox}>
            <MaterialCommunityIcons name="alert-circle-outline" size={16} color={colors.danger} />
            <Text style={[type.small, { color: colors.danger, marginLeft: 6, flex: 1, fontWeight: '600' }]}>
              {error}
            </Text>
          </View>
        ) : null}

        <View style={{ marginTop: spacing.md }}>
          <Button
            label="Send handover"
            onPress={submit}
            loading={saving}
            icon="send-check-outline"
          />
        </View>
      </Screen>
    </View>
  );
}

const styles = StyleSheet.create({
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  itemCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  itemHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  itemInput: {
    height: 44,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceAlt,
    paddingHorizontal: 12,
    fontSize: 14,
    color: colors.ink,
    marginBottom: 8,
    fontWeight: '500',
  },
  qtyRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  uomWrap: { flexDirection: 'row', gap: 4, flex: 2 },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.dangerSoft,
    borderRadius: radius.sm,
    padding: spacing.md,
    marginTop: spacing.md,
  },
});
