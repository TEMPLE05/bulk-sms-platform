import { BadRequestException, PipeTransform } from '@nestjs/common';
import { ZodType, z } from 'zod';

/** Validates and transforms a request body/query with a zod schema from @bulksms/shared. */
export class ZodValidationPipe<T extends ZodType> implements PipeTransform<unknown, z.output<T>> {
  constructor(private readonly schema: T) {}

  transform(value: unknown): z.output<T> {
    const result = this.schema.safeParse(value);
    if (result.success) return result.data;
    const errors: Record<string, string[]> = {};
    for (const issue of result.error.issues) {
      const key = issue.path.join('.') || '_';
      (errors[key] ??= []).push(issue.message);
    }
    throw new BadRequestException({ statusCode: 400, message: 'Validation failed', errors });
  }
}
