import { useEffect, useState } from 'react';
import {
  Checkbox,
  Form,
  Input,
  InputNumber,
  Modal,
  Radio,
  message as antMessage,
} from 'antd';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/client';
import { queryKeys } from '@/api/queryKeys';
import { errorText } from '@/lib/errors';
import { periodTitle } from '@/lib/reports';
import type { ReportAnswerValue, ReportField, ReportTemplateView } from '@/types';

function renderFieldInput(field: ReportField) {
  if (field.type === 'text') {
    return <Input maxLength={500} placeholder="Nhập câu trả lời" />;
  }
  if (field.type === 'paragraph') {
    return (
      <Input.TextArea
        autoSize={{ minRows: 2, maxRows: 6 }}
        maxLength={5000}
        placeholder="Nhập câu trả lời"
      />
    );
  }
  if (field.type === 'number') {
    return <InputNumber style={{ width: '100%' }} placeholder="Nhập số" />;
  }
  if (field.type === 'single') {
    const options = (field.options ?? []).map((opt) => ({ label: opt, value: opt }));
    return <Radio.Group options={options} />;
  }
  const options = (field.options ?? []).map((opt) => ({ label: opt, value: opt }));
  return <Checkbox.Group options={options} />;
}

export function ReportSubmitModal({
  open,
  template,
  onClose,
}: {
  open: boolean;
  template: ReportTemplateView;
  onClose: () => void;
}) {
  const [form] = Form.useForm<Record<string, unknown>>();
  const [submitting, setSubmitting] = useState(false);
  const queryClient = useQueryClient();
  const existing = template.today?.mySubmission ?? null;
  const isEditing = existing !== null;

  useEffect(() => {
    if (!open) {
      return;
    }
    form.resetFields();
    if (!existing) {
      return;
    }
    const fieldById = new Map(template.fields.map((f) => [f.id, f]));
    const initial: Record<string, unknown> = {};
    for (const answer of existing.answers) {
      const field = fieldById.get(answer.fieldId);
      if (field && field.type === answer.type) {
        initial[answer.fieldId] = answer.value;
      }
    }
    form.setFieldsValue(initial);
  }, [open, template.id, template.fields, existing, form]);

  const handleSubmit = async () => {
    let rawValues: Record<string, unknown>;
    try {
      rawValues = await form.validateFields();
    } catch {
      return;
    }

    const answers: Record<string, ReportAnswerValue> = {};
    for (const field of template.fields) {
      const val = rawValues[field.id];
      if (val === undefined || val === null) {
        continue;
      }
      if (field.type === 'text' || field.type === 'paragraph' || field.type === 'single') {
        if (typeof val === 'string' && val.trim() !== '') {
          answers[field.id] = val;
        }
        continue;
      }
      if (field.type === 'number') {
        if (typeof val === 'number' && Number.isFinite(val)) {
          answers[field.id] = val;
        }
        continue;
      }
      if (Array.isArray(val) && val.length > 0) {
        answers[field.id] = val as string[];
      }
    }

    setSubmitting(true);
    try {
      await api.submitReport(template.id, answers);
      void queryClient.invalidateQueries({
        queryKey: queryKeys.reportTemplates(template.roomId),
      });
      void queryClient.invalidateQueries({ queryKey: ['reportStats'] });
      antMessage.success(isEditing ? 'Đã cập nhật báo cáo.' : 'Đã nộp báo cáo.');
      onClose();
    } catch (err) {
      antMessage.error(errorText(err, 'Không nộp được báo cáo.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      title={
        template.today
          ? `${template.title} · ${periodTitle(template.period, template.today.periodLabel)}`
          : template.title
      }
      okText={isEditing ? 'Cập nhật' : 'Nộp báo cáo'}
      cancelText="Huỷ"
      confirmLoading={submitting}
      onOk={() => void handleSubmit()}
      onCancel={onClose}
      destroyOnHidden
    >
      {template.recipientIds.length > 0 ? (
        <p className="report-submit-note">Bài nộp chỉ người nhận báo cáo xem được.</p>
      ) : null}
      <Form form={form} layout="vertical">
        {template.fields.map((field) => {
          const isText = field.type === 'text' || field.type === 'paragraph';
          return (
            <Form.Item
              key={field.id}
              name={field.id}
              label={field.label}
              rules={
                field.required
                  ? [
                      {
                        required: true,
                        ...(isText ? { whitespace: true } : {}),
                        message: `Vui lòng trả lời “${field.label}”.`,
                      },
                    ]
                  : undefined
              }
            >
              {renderFieldInput(field)}
            </Form.Item>
          );
        })}
      </Form>
    </Modal>
  );
}
