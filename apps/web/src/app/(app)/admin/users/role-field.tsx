"use client";

// ロールのラジオボタン（登録・編集で使う）
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldSet,
  FieldLegend,
} from "@/components/ui/field";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { ROLE_LABELS } from "@/lib/admin/labels";

export function RoleField({
  value,
  onChange,
  error,
  disabled,
  description,
}: {
  value: string;
  onChange: (value: string) => void;
  error?: string | undefined;
  disabled?: boolean;
  description?: string;
}) {
  return (
    <FieldSet data-invalid={!!error}>
      <FieldLegend variant="label">ロール</FieldLegend>
      {description && <FieldDescription>{description}</FieldDescription>}
      <RadioGroup
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        aria-invalid={!!error}
        className="flex gap-6"
      >
        {Object.entries(ROLE_LABELS).map(([role, label]) => (
          <Field key={role} orientation="horizontal" className="w-fit">
            <RadioGroupItem value={role} id={`role-${role}`} />
            <FieldLabel htmlFor={`role-${role}`} className="font-normal">
              {label}
            </FieldLabel>
          </Field>
        ))}
      </RadioGroup>
      <FieldError>{error}</FieldError>
    </FieldSet>
  );
}
