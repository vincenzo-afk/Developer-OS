/** Evaluates + - * / % ^ and parentheses. Throws on anything else. */
export function calculate(source: string): number {
  const tokens = source
    .replace(/×/g, "*")
    .replace(/[÷]/g, "/")
    .replace(/−/g, "-")
    .match(/\d+\.?\d*(?:e[+-]?\d+)?|\.\d+|[-+*/%^()]|\S/gi);
  if (!tokens) throw new Error("empty expression");
  let at = 0;
  const peek = () => tokens[at];

  const primary = (): number => {
    const token = tokens[at++];
    if (token === "(") {
      const value = sum();
      if (tokens[at++] !== ")") throw new Error("missing )");
      return value;
    }
    if (token === "-") return -power();
    if (token === "+") return power();
    if (token === undefined || !/^[\d.]/.test(token) || token === ".") {
      throw new Error(`unexpected ${token ?? "end of expression"}`);
    }
    return Number(token);
  };
  const power = (): number => {
    const base = primary();
    if (peek() !== "^") return base;
    at += 1;
    return base ** power();
  };
  const product = (): number => {
    let value = power();
    while (peek() === "*" || peek() === "/" || peek() === "%") {
      const operator = tokens[at++];
      const right = power();
      if (operator === "*") value *= right;
      else if (right === 0) throw new Error("division by zero");
      else value = operator === "/" ? value / right : value % right;
    }
    return value;
  };
  const sum = (): number => {
    let value = product();
    while (peek() === "+" || peek() === "-") {
      value = tokens[at++] === "+" ? value + product() : value - product();
    }
    return value;
  };

  const result = sum();
  if (at < tokens.length) throw new Error(`unexpected ${peek()}`);
  return result;
}

export const formatNumber = (value: number) =>
  String(Number(value.toPrecision(12)));
