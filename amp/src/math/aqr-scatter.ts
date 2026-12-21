import { dot, drawing, line, mark } from "./discrete-visual";
import { act, lessonStep } from "./scene/author";
import type { Element } from "./scene/spec";

/** Preserve the temperature spacing, center symmetry, and signed distance
 * to the fitted line. Both axes use the actual readings as tick labels. */
export function powerPlot(center: number, readings: number[], focus: number) {
  const floor = Math.min(...readings);
  const top = Math.max(...readings);
  const prediction = readings.reduce((a, b) => a + b, 0) / readings.length;
  const y = (value: number) => (144 * (value - floor)) / (top - floor);
  const x = (i: number) => 60 * i;
  const parts: Element[] = [mark([-40, 174], "kW")];
  const levels = new Set([...readings, prediction]);
  for (const value of levels) {
    parts.push(
      mark([-40, y(value)], String(value)),
      line([-14, y(value)], [254, y(value)], "guide" + value, "grid", 1),
    );
  }
  parts.push(
    line(
      [-14, y(prediction)],
      [254, y(prediction)],
      "forecast",
      "axis",
      2,
      true,
    ),
    line(
      [x(focus), y(prediction)],
      [x(focus), y(readings[focus]!)],
      "error",
      "warm",
      5,
    ),
  );
  const labels = readings.map((value, i) => {
    const label = `${center + i - 2}°C`;
    parts.push(
      mark([x(i), -32], label),
      dot([x(i), y(value)], 5, "paper", "accent", "reading" + i),
    );
    return `${label} gives ${value} kW`;
  });
  return drawing(
    "Power use by temperature",
    parts,
    [
      lessonStep(
        "The same power appears at equal distances from the middle temperature.",
        ...readings.map((_, i) => act.highlight("reading" + i)),
      ),
      lessonStep(
        `The dashed line predicts ${prediction} kilowatts at every temperature.`,
        act.trace("forecast"),
      ),
      lessonStep(
        `At ${center + focus - 2} degrees the point is ${readings[focus]! < prediction ? "below" : "above"} the line. Measure from the line to the point.`,
        act.trace("error"),
        act.highlight("reading" + focus),
      ),
    ],
    labels.join(", ") + `. The line is at ${prediction} kW.`,
  );
}
