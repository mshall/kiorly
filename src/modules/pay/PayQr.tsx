import { useMemo, type ReactNode } from "react";
import { View } from "react-native";
import Svg, { Rect } from "react-native-svg";
import QRCode from "qrcode";

/** Payment link as a QR code for the patient to scan at the desk. Always dark on white (scanners need contrast), also in dark mode. */
export default function PayQr({ value, size = 220, label }: { value: string; size?: number; label: string }) {
  const m = useMemo(() => { try { return QRCode.create(value, { errorCorrectionLevel: "M" }).modules; } catch { return null; } }, [value]);
  if (!m) return null;
  const n = m.size; const q = 2; const cell = size / (n + q * 2); const rects: ReactNode[] = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (m.get(y, x)) rects.push(<Rect key={`${x}-${y}`} x={(x + q) * cell} y={(y + q) * cell} width={cell + 0.4} height={cell + 0.4} fill="#000" />);
  return <View accessible accessibilityRole="image" accessibilityLabel={label} testID="pay-qr" style={{ alignSelf: "center", backgroundColor: "#fff", padding: 6, borderRadius: 12 }}><Svg width={size} height={size}><Rect x={0} y={0} width={size} height={size} fill="#fff" />{rects}</Svg></View>;
}
