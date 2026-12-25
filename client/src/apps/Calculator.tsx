import { useState } from "react";
import { calculate, formatNumber } from "@/lib/calculate";

const keys = "C ( ) ⌫ 7 8 9 ÷ 4 5 6 × 1 2 3 − 0 . ^ + % =".split(" ");
const names: Record<string, string> = {
  C: "Clear",
  "⌫": "Backspace",
  "÷": "Divide",
  "×": "Multiply",
  "−": "Subtract",
  "+": "Add",
  "^": "Power",
  "%": "Remainder",
  "=": "Equals",
};

export default function Calculator() {
  const [input, setInput] = useState("");
  const [error, setError] = useState("");
  const [log, setLog] = useState<[string, string][]>([]);

  const press = (key: string) => {
    setError("");
    if (key === "C") setInput("");
    else if (key === "⌫") setInput(input.slice(0, -1));
    else if (key === "=") {
      if (!input) return;
      try {
        const result = formatNumber(calculate(input));
        setLog([...log, [input, result] as [string, string]].slice(-20));
        setInput(result);
      } catch (problem) {
        setError((problem as Error).message);
      }
    } else setInput(input + key);
  };

  return (
    <div className="calculator">
      <ol aria-label="History">
        {log.map(([expression, result], index) => (
          <li key={index}>
            <button onClick={() => setInput(result)}>
              {expression} = <b>{result}</b>
            </button>
          </li>
        ))}
      </ol>
      <input
        aria-label="Expression"
        inputMode="decimal"
        placeholder="0"
        value={input}
        onChange={event => setInput(event.target.value)}
        onKeyDown={event => event.key === "Enter" && press("=")}
      />
      <p role="alert">{error}</p>
      <div className="keys">
        {keys.map(key => (
          <button
            key={key}
            aria-label={names[key]}
            data-kind={
              key === "=" ? "equals" : /[\d.]/.test(key) ? "digit" : "operator"
            }
            onClick={() => press(key)}
          >
            {key}
          </button>
        ))}
      </div>
    </div>
  );
}
