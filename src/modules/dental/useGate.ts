import { useSessions } from "@/auth/SessionProvider";
import { dentalChartingVisible, dentalVisible } from "./logic";

/** Screen-level guard (defence in depth: the tiles are already hidden, but a deep link must not open a switched-off module). */
export function useDentalGate() {
  const { sessions } = useSessions();
  const b = sessions.clinic?.bootstrap;
  return { module: dentalVisible(b), charting: dentalChartingVisible(b) };
}
