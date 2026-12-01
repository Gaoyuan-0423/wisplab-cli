const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);

// Validate the JSON Schema subset used by this server's fixed tool definitions.
export function validate(value, schema, label = "arguments") {
  if (schema.anyOf) {
    for (const option of schema.anyOf) {
      try { validate(value, option, label); return; } catch {}
    }
    throw new Error(`${label}: expected one of ${schema.anyOf.map(option => option.type).join(" | ")}`);
  }
  const validType = schema.type === "object" ? isObject(value)
    : schema.type === "array" ? Array.isArray(value)
    : schema.type === "integer" ? Number.isInteger(value)
    : schema.type === "number" ? typeof value === "number" && Number.isFinite(value)
    : typeof value === schema.type;
  if (!validType) throw new Error(`${label}: expected ${schema.type}`);
  if (schema.enum && !schema.enum.includes(value)) throw new Error(`${label}: expected ${schema.enum.join(" | ")}`);
  if (schema.minimum !== undefined && value < schema.minimum) throw new Error(`${label}: must be >= ${schema.minimum}`);
  if (schema.exclusiveMinimum !== undefined && value <= schema.exclusiveMinimum) throw new Error(`${label}: must be > ${schema.exclusiveMinimum}`);
  if (schema.minLength && value.trim().length < schema.minLength) throw new Error(`${label}: must not be empty`);
  if (schema.type === "array") {
    if (schema.minItems && value.length < schema.minItems) throw new Error(`${label}: at least ${schema.minItems} item required`);
    if (schema.maxItems && value.length > schema.maxItems) throw new Error(`${label}: at most ${schema.maxItems} items allowed`);
    value.forEach((item, i) => validate(item, schema.items, `${label}[${i}]`));
  }
  if (schema.type === "object") {
    for (const key of schema.required ?? []) if (!Object.hasOwn(value, key)) throw new Error(`${label}.${key}: required`);
    for (const [key, item] of Object.entries(value)) {
      const child = schema.properties?.[key];
      if (child) validate(item, child, `${label}.${key}`);
      else if (schema.additionalProperties === false) throw new Error(`${label}.${key}: unknown argument`);
      else if (isObject(schema.additionalProperties)) validate(item, schema.additionalProperties, `${label}.${key}`);
    }
  }
}
