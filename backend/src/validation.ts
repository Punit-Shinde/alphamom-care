import { z } from 'zod';

/** Takes `.default()` off a field (also when wrapped in `.optional()`), keeping its checks. */
function withoutDefault(field: z.ZodType): z.ZodType {
  let f = field;
  for (;;) {
    if (f instanceof z.ZodDefault) f = f.unwrap() as z.ZodType;
    else if (f instanceof z.ZodOptional && f.unwrap() instanceof z.ZodDefault) f = f.unwrap() as z.ZodType;
    else return f;
  }
}

/**
 * Schema for a partial update (PATCH/PUT of some fields). Unlike `.partial()` in Zod 4, a field
 * the request leaves out stays undefined instead of taking its create-time default, so an
 * update never resets fields it did not send.
 */
export function patchOf<T extends z.ZodRawShape>(schema: z.ZodObject<T>) {
  const shape = Object.fromEntries(
    Object.entries(schema.shape).map(([key, field]) => [key, withoutDefault(field as z.ZodType).optional()])
  );
  return z.object(shape) as unknown as ReturnType<z.ZodObject<T>['partial']>;
}
