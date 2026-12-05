import { DateTimePicker } from "@expo/ui/community/datetime-picker";
import { createElement, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";

import {
  formatHongKongDateTime,
  hongKongDateTimeLocalMin,
  mergeHongKongLocalDate,
  mergeHongKongLocalTime,
  parseFulfillAt,
  pickerDateFromHongKongLocal,
  toHongKongDateTimeLocal,
} from "@/lib/fulfill-time";

type Props = {
  valueLocal: string;
  onChangeLocal: (value: string) => void;
};

export function FulfillAtPicker({ valueLocal, onChangeLocal }: Props) {
  const parsed = parseFulfillAt(valueLocal);
  const label = parsed.ok ? formatHongKongDateTime(parsed.iso) : null;

  if (Platform.OS === "web") {
    return (
      <View>
        <Text style={styles.label}>交收時間</Text>
        {createElement("input", {
          type: "datetime-local",
          required: true,
          min: hongKongDateTimeLocalMin(),
          value: valueLocal,
          onChange: (event: { target: { value: string } }) => onChangeLocal(event.target.value),
          style: webInputStyle,
        })}
        {label ? <Text style={styles.chosen}>{label}</Text> : null}
      </View>
    );
  }

  if (Platform.OS === "android") {
    return <AndroidFulfillAtPicker valueLocal={valueLocal} onChangeLocal={onChangeLocal} label={label} />;
  }

  return <IosFulfillAtPicker valueLocal={valueLocal} onChangeLocal={onChangeLocal} label={label} />;
}

function IosFulfillAtPicker({
  valueLocal,
  onChangeLocal,
  label,
}: Props & { label: string | null }) {
  const [open, setOpen] = useState(false);
  const [minimumDate] = useState(() => new Date());
  const parsed = parseFulfillAt(valueLocal);
  const value = parsed.ok ? new Date(parsed.iso) : new Date();

  function confirmIfNeeded() {
    if (!valueLocal) {
      const local = toHongKongDateTimeLocal(value.toISOString());
      if (local) onChangeLocal(local);
    }
    setOpen(false);
  }

  return (
    <View>
      <Text style={styles.label}>交收時間</Text>
      <Pressable
        accessibilityRole="button"
        style={styles.button}
        onPress={() => setOpen((current) => !current)}
      >
        <Text style={styles.buttonText}>{label ?? "選擇交收時間"}</Text>
      </Pressable>
      {open ? (
        <View>
          <DateTimePicker
            value={value}
            mode="datetime"
            display="spinner"
            locale="zh-HK"
            timeZoneName="Asia/Hong_Kong"
            is24Hour
            minimumDate={minimumDate}
            onValueChange={(_, date) => {
              const local = toHongKongDateTimeLocal(date.toISOString());
              if (local) onChangeLocal(local);
            }}
          />
          <Pressable accessibilityRole="button" style={styles.button} onPress={confirmIfNeeded}>
            <Text style={styles.buttonText}>完成</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

function AndroidFulfillAtPicker({
  valueLocal,
  onChangeLocal,
  label,
}: Props & { label: string | null }) {
  const [step, setStep] = useState<"date" | "time" | null>(null);
  const [pendingLocal, setPendingLocal] = useState(valueLocal);
  const pickerLocal = pendingLocal || hongKongDateTimeLocalMin();
  const pickerValue = pickerDateFromHongKongLocal(pickerLocal);
  const minimumDate = pickerDateFromHongKongLocal(hongKongDateTimeLocalMin());

  function open() {
    setPendingLocal(valueLocal);
    setStep("date");
  }

  return (
    <View>
      <Text style={styles.label}>交收時間</Text>
      <Pressable accessibilityRole="button" style={styles.button} onPress={open}>
        <Text style={styles.buttonText}>{label ?? "選擇交收時間"}</Text>
      </Pressable>
      {step ? (
        <DateTimePicker
          key={step}
          value={pickerValue}
          mode={step}
          display="default"
          presentation="dialog"
          is24Hour
          minimumDate={minimumDate}
          onValueChange={(_, date) => {
            if (step === "date") {
              setPendingLocal(mergeHongKongLocalDate(pendingLocal || pickerLocal, date));
              setStep("time");
              return;
            }
            const next = mergeHongKongLocalTime(pendingLocal || pickerLocal, date);
            setPendingLocal(next);
            onChangeLocal(next);
            setStep(null);
          }}
          onDismiss={() => setStep(null)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  label: { fontWeight: "800", marginTop: 6 },
  button: { borderWidth: 2, borderColor: "#1a1612", backgroundColor: "#fffaf2", padding: 14 },
  buttonText: { fontWeight: "800", textAlign: "center" },
  chosen: { fontWeight: "700" },
});

const webInputStyle = {
  borderWidth: 2,
  borderColor: "#1a1612",
  backgroundColor: "#fffaf2",
  padding: 10,
  fontSize: 16,
  width: "100%",
  boxSizing: "border-box" as const,
};
