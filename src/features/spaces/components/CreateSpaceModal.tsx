import { Button, Form, Input, Modal, Segmented, message } from 'antd';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { api } from '@/api/client';
import { queryKeys } from '@/api/queryKeys';
import { FormField } from '@/components/FormField';
import { errorText } from '@/lib/errors';
import {
  SPACE_KEY_PATTERN,
  SPACE_KIND_LABEL,
  SPACE_KIND_ORDER,
  SPACE_NAME_MAX,
} from '@/lib/spacesConstants';
import type { SpaceKind, SpaceSummary } from '../types';
import { suggestSpaceKey } from '../utils/spaceKey';

type Values = { kind: SpaceKind; name: string; key: string };

const KIND_OPTIONS = SPACE_KIND_ORDER.map((kind) => ({ value: kind, label: SPACE_KIND_LABEL[kind] }));

export function CreateSpaceModal(props: {
  open: boolean;
  onClose: () => void;
  onCreated: (space: SpaceSummary) => void;
}) {
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState(false);
  // The key follows the name until the user edits the key field
  const keyTouched = useRef(false);
  const {
    control,
    handleSubmit,
    reset,
    setValue,
    formState: { isValid },
  } = useForm<Values>({ mode: 'onChange', defaultValues: { kind: 'team', name: '', key: '' } });

  useEffect(() => {
    if (props.open) {
      keyTouched.current = false;
      reset({ kind: 'team', name: '', key: '' });
    }
  }, [props.open, reset]);

  const submit = async (values: Values) => {
    setSaving(true);
    try {
      const space = await api.createSpace({ kind: values.kind, name: values.name.trim(), key: values.key });
      await queryClient.invalidateQueries({ queryKey: queryKeys.spaces });
      props.onCreated(space);
      props.onClose();
    } catch (err) {
      message.error(errorText(err, 'Không tạo được không gian'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={props.open}
      title="Tạo không gian"
      onCancel={props.onClose}
      destroyOnHidden
      footer={[
        <Button key="cancel" onClick={props.onClose}>
          Hủy
        </Button>,
        <Button
          key="submit"
          type="primary"
          loading={saving}
          disabled={!isValid}
          onClick={() => void handleSubmit(submit)()}
        >
          Tạo
        </Button>,
      ]}
    >
      <Form layout="vertical" className="space-create-form">
        <FormField control={control} name="kind" label="Loại">
          <Segmented<SpaceKind> options={KIND_OPTIONS} block />
        </FormField>
        <FormField
          control={control}
          name="name"
          label="Tên"
          rules={{ required: true, validate: (value) => Boolean(value.trim()) }}
        >
          <Input
            placeholder="Ví dụ: Team Tech VCB"
            maxLength={SPACE_NAME_MAX}
            autoFocus
            onChange={(event) => {
              if (!keyTouched.current) {
                setValue('key', suggestSpaceKey(event.target.value), { shouldValidate: true });
              }
            }}
          />
        </FormField>
        <FormField
          control={control}
          name="key"
          label="Mã"
          extra="Tiền tố của mã việc (VCB → VCB-1). Không đổi được sau khi tạo."
          rules={{
            required: true,
            pattern: { value: SPACE_KEY_PATTERN, message: '2–10 chữ in hoa hoặc số, bắt đầu bằng chữ' },
          }}
        >
          <Input
            className="space-key-input"
            placeholder="VCB"
            maxLength={10}
            onChange={(event) => {
              keyTouched.current = true;
              setValue('key', event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''), {
                shouldValidate: true,
              });
            }}
          />
        </FormField>
      </Form>
    </Modal>
  );
}
