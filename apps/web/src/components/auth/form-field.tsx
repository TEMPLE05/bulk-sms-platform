import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export function FormField({
  id,
  label,
  errors,
  hint,
  ...inputProps
}: React.ComponentProps<typeof Input> & { id: string; label: string; errors?: string[]; hint?: string }) {
  const error = errors?.[0];
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        name={id}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-error` : undefined}
        {...inputProps}
      />
      {error ? (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </p>
      ) : hint ? (
        <p className="text-sm text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}
