export const calculatorTool = {
  type: 'function',
  function: {
    name: 'calculate',
    description: 'Evaluate a simple arithmetic expression such as 11**2 or 10*(2+3).',
    parameters: {
      type: 'object',
      properties: {
        expression: {
          type: 'string',
          description: 'A math expression. Allowed operators: +, -, *, /, parentheses, decimals, and **.',
        },
      },
      required: ['expression'],
    },
  },
};

// Allowlist of safe Math methods that can appear in expressions.
const MATH_FUNCS = /^[\d\s+\-*/().,**]+$|Math\.(sqrt|abs|ceil|floor|round|pow|log|exp|PI|min|max)\b/;
const BLOCKED_KEYWORDS = /\b(prototype|constructor|__proto__|process|require|import|eval|Function|global|window|self|this|fetch|XMLHttpRequest)\b/i;

// Characters allowed in an expression (after Math.* substitution):
// digits, operators, whitespace, parentheses, dot (for decimals), comma (for pow/min/max)
const SAFE_CHARS = /^[0-9+\-*/().,\s]+$/;

export const runCalculator = (rawExpression) => {
  const expression = String(rawExpression || '')
    .replace(/\^/g, '**')
    .replace(/sqrt\(/g, 'Math.sqrt(')
    .replace(/\bpi\b/gi, 'Math.PI');

  // Reject anything containing dangerous identifiers.
  if (BLOCKED_KEYWORDS.test(expression)) {
    return { expression, result: '計算失敗：包含不允許的關鍵字。' };
  }

  // Strip all whitelisted Math.* tokens, then check remaining chars are safe.
  const stripped = expression.replace(/\bMath\.(sqrt|abs|ceil|floor|round|pow|log|exp|PI|min|max)\b/g, '0');
  if (!SAFE_CHARS.test(stripped)) {
    return { expression, result: '計算失敗：只支援數字、四則運算與基本數學函式（sqrt, abs, ceil, floor, round, pow, log, exp, min, max, PI）。' };
  }

  try {
    // new Function runs in strict mode and has no closure over local variables,
    // which greatly limits its attack surface compared to plain eval().
    const result = new Function('"use strict"; return (' + expression + ')')();
    if (typeof result !== 'number' || !isFinite(result)) {
      return { expression, result: '計算失敗：結果不是有效數字。' };
    }
    return { expression, result: String(result) };
  } catch (error) {
    return { expression, result: `計算失敗：${error.message}` };
  }
};
