import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { RECEIPT_UOMS } from '../../api/backend';
import { PhotoPicker } from '../../components/PhotoPicker';
import {
  AppBar,
  Badge,
  Button,
  Chip,
  Input,
  Screen,
  SectionHeader,
} from '../../components/ui';
import type { RootStackParamList } from '../../navigation/types';
import { useApp } from '../../store/AppContext';
import { colors, radius, spacing, type } from '../../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'ReceiptForm'>;

export default function ReceiptFormScreen({ navigation }: Props) {
  const { addReceipt, user } = useApp();
  const [vehicleNo, setVehicleNo] = React.useState('');
  const [challanNo, setChallanNo] = React.useState('');
  const [lrNo, setLrNo] = React.useState('');
  const [supplier, setSupplier] = React.useState('');
  const [material, setMaterial] = React.useState('');
  const [qty, setQty] = React.useState('');
  const [uom, setUom] = React.useState(RECEIPT_UOMS[0]);
  const [invoiceNo, setInvoiceNo] = React.useState('');
  const [gate, setGate] = React.useState('Gate 1');
  const [photos, setPhotos] = React.useState<string[]>([]);
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  const allowed = user?.role === 'engineer' || user?.role === 'supervisor' || user?.role === 'admin';

  const submit = async () => {
    setError(null);
    if (!vehicleNo.trim() || !challanNo.trim() || !material.trim()) {
      setError('Vehicle number, challan number and material are required.');
      return;
    }
    if (!qty.trim() || Number.isNaN(Number(qty)) || Number(qty) <= 0) {
      setError('Enter the received quantity as a number.');
      return;
    }
    setSaving(true);
    try {
      await addReceipt({
        vehicleNo: vehicleNo.trim().toUpperCase(),
        challanNo: challanNo.trim(),
        lrNo: lrNo.trim(),
        supplier: supplier.trim(),
        material: material.trim(),
        qty: Number(qty),
        uom,
        invoiceNo: invoiceNo.trim(),
        gate: gate.trim(),
        photos,
      });
      Alert.alert('Vehicle recorded', 'The receipt is stored against this site and available to the admin.', [
        { text: 'Done', onPress: () => navigation.goBack() },
      ]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the receipt.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <AppBar
        title="Vehicle receiving"
        subtitle="Challan, LR and material at the gate"
        onBack={() => navigation.goBack()}
        right={<View style={{ width: 8 }} />}
      />
      <Screen edges={[]}>
        {!allowed ? (
          <View style={styles.restricted}>
            <MaterialCommunityIcons name="lock-outline" size={16} color={colors.warning} />
            <Text style={[type.small, { color: colors.ink2, marginLeft: 8, flex: 1 }]}>
              Recording vehicle receiving is limited to site engineers and supervisors. The server
              rejects this request for other roles.
            </Text>
          </View>
        ) : null}

        <SectionHeader title="Vehicle & documents" style={{ marginTop: spacing.md }} />
        <Input
          label="Vehicle number"
          required
          value={vehicleNo}
          onChangeText={setVehicleNo}
          placeholder="PB 65 AK 4021"
          autoCapitalize="characters"
          icon="truck-outline"
        />
        <View style={styles.twoCol}>
          <View style={{ flex: 1 }}>
            <Input
              label="Challan no."
              required
              value={challanNo}
              onChangeText={setChallanNo}
              placeholder="CH-10482"
              autoCapitalize="characters"
            />
          </View>
          <View style={{ flex: 1 }}>
            <Input
              label="LR / docket no."
              value={lrNo}
              onChangeText={setLrNo}
              placeholder="LR-90412"
              autoCapitalize="characters"
            />
          </View>
        </View>
        <View style={styles.twoCol}>
          <View style={{ flex: 1 }}>
            <Input
              label="Invoice no."
              value={invoiceNo}
              onChangeText={setInvoiceNo}
              placeholder="INV-2026-8841"
              autoCapitalize="characters"
            />
          </View>
          <View style={{ flex: 1 }}>
            <Input label="Gate" value={gate} onChangeText={setGate} placeholder="Gate 1" />
          </View>
        </View>

        <SectionHeader title="Material" />
        <Input
          label="Supplier"
          value={supplier}
          onChangeText={setSupplier}
          placeholder="Ambuja Cement — Mohali depot"
          icon="factory"
        />
        <Input
          label="Material"
          required
          value={material}
          onChangeText={setMaterial}
          placeholder="OPC 53 grade cement"
          icon="package-variant-closed"
        />
        <View style={styles.twoCol}>
          <View style={{ flex: 1 }}>
            <Input
              label="Quantity"
              required
              value={qty}
              onChangeText={(v) => setQty(v.replace(/[^0-9.]/g, ''))}
              placeholder="320"
              keyboardType="decimal-pad"
            />
          </View>
          <View style={{ flex: 1, marginBottom: spacing.lg }}>
            <Text style={styles.unitLabel}>Unit</Text>
            <View style={styles.unitWrap}>
              {RECEIPT_UOMS.map((unit) => (
                <Chip key={unit} label={unit} selected={uom === unit} onPress={() => setUom(unit)} />
              ))}
            </View>
          </View>
        </View>

        <PhotoPicker
          photos={photos}
          onChange={setPhotos}
          label="Challan, LR and vehicle photos"
          max={4}
          hint="Photograph the challan and the loaded vehicle. Documents are private to this site."
        />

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
            label="Save receipt"
            onPress={submit}
            loading={saving}
            disabled={!allowed}
            icon="content-save-check-outline"
          />
        </View>
        <View style={{ alignItems: 'center', marginTop: 10 }}>
          <Badge label="Entries can be voided by the admin, never deleted" tone="neutral" />
        </View>
      </Screen>
    </View>
  );
}

const styles = StyleSheet.create({
  restricted: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.warningSoft,
    borderRadius: radius.sm,
    padding: spacing.md,
    marginTop: spacing.md,
  },
  twoCol: { flexDirection: 'row', gap: spacing.md },
  unitLabel: { ...type.smallStrong, color: colors.ink2, marginBottom: 7 },
  unitWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.dangerSoft,
    borderRadius: radius.sm,
    padding: spacing.md,
  },
});
