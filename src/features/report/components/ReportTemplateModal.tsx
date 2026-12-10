import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  CloseOutlined,
  DeleteOutlined,
  PlusOutlined,
} from '@ant-design/icons';
import {
  Button,
  Checkbox,
  Input,
  Modal,
  Segmented,
  Select,
  message as antMessage,
} from 'antd';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { api } from '@/api/client';
import { queryKeys } from '@/api/queryKeys';
import { errorText } from '@/lib/errors';
import {
  REPORT_DEFAULT_DUE_TIME,
  REPORT_DEFAULT_FIELDS,
  REPORT_DEFAULT_MONTH_DAY,
  REPORT_DEFAULT_WEEKDAYS,
  REPORT_DEFAULT_WEEKLY_DAY,
  REPORT_FIELD_TYPE_LABEL,
  REPORT_PERIOD_OPTIONS,
  REPORT_REMIND_OPTIONS,
  REPORT_WEEKDAY_LABEL,
  REPORT_WEEKDAY_NAME,
} from '@/lib/reportConstants';
import { newFieldId } from '@/lib/reports';
import { TOPIC_GENERAL_KEY, TOPIC_GENERAL_TITLE } from '@/lib/topicConstants';
import type {
  ReportField,
  ReportFieldType,
  ReportPeriod,
  ReportTemplateInput,
  ReportTemplateView,
  RoomMember,
} from '@/types';

type FieldDraft = {
  id: string;
  type: ReportFieldType;
  label: string;
  required: boolean;
  options: string[];
};

const FIELD_TYPE_OPTIONS = (Object.keys(REPORT_FIELD_TYPE_LABEL) as ReportFieldType[]).map(
  (value) => ({ value, label: REPORT_FIELD_TYPE_LABEL[value] }),
);

const WEEKDAY_OPTIONS = REPORT_WEEKDAY_LABEL.map((label, idx) => ({
  value: idx + 1,
  label,
}));

const WEEKDAY_NAME_OPTIONS = REPORT_WEEKDAY_NAME.map((label, idx) => ({
  value: idx + 1,
  label,
}));

const MONTH_DAY_OPTIONS = Array.from({ length: 31 }, (_, i) => ({
  value: i + 1,
  label: `Ngày ${i + 1}`,
}));

const TIME_OPTIONS = Array.from({ length: 96 }, (_, i) => {
  const hh = String(Math.floor(i / 4)).padStart(2, '0');
  const mm = String((i % 4) * 15).padStart(2, '0');
  const value = `${hh}:${mm}`;
  return { value, label: value };
});

const REMIND_OPTIONS = REPORT_REMIND_OPTIONS.map((item) => ({
  value: item.value,
  label: item.label,
}));

function isChoiceType(type: ReportFieldType): boolean {
  return type === 'single' || type === 'multi';
}

function buildInitialFields(template?: ReportTemplateView): FieldDraft[] {
  if (template) {
    return template.fields.map((f) => ({
      id: f.id,
      type: f.type,
      label: f.label,
      required: f.required,
      options: f.options ? [...f.options] : ['', ''],
    }));
  }
  return REPORT_DEFAULT_FIELDS.map((f) => ({
    id: newFieldId(),
    type: f.type,
    label: f.label,
    required: f.required,
    options: ['', ''],
  }));
}

export function ReportTemplateModal({
  open,
  roomId,
  isForum,
  members,
  template,
  onClose,
}: {
  open: boolean;
  roomId: string;
  isForum: boolean;
  members: RoomMember[];
  template?: ReportTemplateView;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const { data: topics = [], isLoading: topicsLoading, isError: topicsError } = useQuery({
    queryKey: queryKeys.topics(roomId),
    queryFn: () => api.topics(roomId),
    enabled: isForum,
  });
  const [title, setTitle] = useState('');
  const [topicId, setTopicId] = useState<string | null>(null);
  const [fields, setFields] = useState<FieldDraft[]>([]);
  const [period, setPeriod] = useState<ReportPeriod>('daily');
  const [weekdays, setWeekdays] = useState<number[]>(REPORT_DEFAULT_WEEKDAYS);
  const [weeklyDay, setWeeklyDay] = useState(REPORT_DEFAULT_WEEKLY_DAY);
  const [monthDay, setMonthDay] = useState(REPORT_DEFAULT_MONTH_DAY);
  const [dueTime, setDueTime] = useState(REPORT_DEFAULT_DUE_TIME);
  const [remindBefore, setRemindBefore] = useState<number>(30);
  const [excludedUserIds, setExcludedUserIds] = useState<string[]>([]);
  const [recipientIds, setRecipientIds] = useState<string[]>([]);
  const [ccIds, setCcIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }
    setTitle(template ? template.title : '');
    setTopicId(template?.topicId ?? null);
    setFields(buildInitialFields(template));
    setPeriod(template ? template.period : 'daily');
    setWeekdays(
      template && template.period === 'daily'
        ? [...template.weekdays]
        : [...REPORT_DEFAULT_WEEKDAYS],
    );
    setWeeklyDay(
      template && template.period === 'weekly'
        ? (template.weekdays[0] ?? REPORT_DEFAULT_WEEKLY_DAY)
        : REPORT_DEFAULT_WEEKLY_DAY,
    );
    setMonthDay(template?.monthDay ?? REPORT_DEFAULT_MONTH_DAY);
    setDueTime(template ? template.dueTime : REPORT_DEFAULT_DUE_TIME);
    setRemindBefore(template ? template.remindBefore : 30);
    setExcludedUserIds(template ? [...template.excludedUserIds] : []);
    setRecipientIds(template ? [...template.recipientIds] : []);
    setCcIds(template ? [...template.ccIds] : []);
  }, [open, template]);

  const updateField = (index: number, patch: Partial<FieldDraft>) => {
    setFields((current) =>
      current.map((item, i) => {
        if (i !== index) {
          return item;
        }
        const next = { ...item, ...patch };
        if (patch.type && isChoiceType(patch.type) && next.options.length < 2) {
          next.options = ['', ''];
        }
        return next;
      }),
    );
  };

  const moveField = (index: number, delta: -1 | 1) => {
    setFields((current) => {
      const target = index + delta;
      if (target < 0 || target >= current.length) {
        return current;
      }
      const next = [...current];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const removeField = (index: number) => {
    setFields((current) => current.filter((_, i) => i !== index));
  };

  const addField = () => {
    if (fields.length >= 20) {
      return;
    }
    setFields((current) => [
      ...current,
      { id: newFieldId(), type: 'text', label: '', required: false, options: ['', ''] },
    ]);
  };

  const updateOption = (fieldIdx: number, optIdx: number, value: string) => {
    setFields((current) =>
      current.map((f, i) =>
        i === fieldIdx
          ? { ...f, options: f.options.map((o, j) => (j === optIdx ? value : o)) }
          : f,
      ),
    );
  };

  const addOption = (fieldIdx: number) => {
    setFields((current) =>
      current.map((f, i) =>
        i === fieldIdx && f.options.length < 20
          ? { ...f, options: [...f.options, ''] }
          : f,
      ),
    );
  };

  const removeOption = (fieldIdx: number, optIdx: number) => {
    setFields((current) =>
      current.map((f, i) =>
        i === fieldIdx
          ? { ...f, options: f.options.filter((_, j) => j !== optIdx) }
          : f,
      ),
    );
  };

  const handleSave = async () => {
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      antMessage.error('Tên báo cáo không được trống.');
      return;
    }
    if (fields.length < 1 || fields.length > 20) {
      antMessage.error('Mẫu cần từ 1 đến 20 câu hỏi.');
      return;
    }

    const normalizedFields: ReportField[] = [];
    for (const f of fields) {
      const label = f.label.trim();
      if (!label) {
        antMessage.error('Tên câu hỏi không được trống và tối đa 200 ký tự.');
        return;
      }
      if (isChoiceType(f.type)) {
        const opts = f.options.map((o) => o.trim()).filter(Boolean);
        const unique = new Set(opts);
        if (opts.length < 2 || opts.length > 20 || unique.size !== opts.length) {
          antMessage.error(
            'Câu hỏi chọn cần 2–20 lựa chọn, không trống, không trùng, tối đa 100 ký tự.',
          );
          return;
        }
        normalizedFields.push({
          id: f.id,
          type: f.type,
          label,
          required: f.required,
          options: opts,
        });
      } else {
        normalizedFields.push({
          id: f.id,
          type: f.type,
          label,
          required: f.required,
        });
      }
    }

    if (period === 'daily' && weekdays.length === 0) {
      antMessage.error('Vui lòng chọn ít nhất một ngày nộp.');
      return;
    }

    const payload: ReportTemplateInput = {
      title: trimmedTitle,
      ...(isForum && (!template || topicId !== (template.topicId ?? null)) ? { topicId } : {}),
      fields: normalizedFields,
      // Chu kỳ không đổi được sau khi tạo: chỉ gửi lúc tạo
      ...(template ? {} : { period }),
      weekdays:
        period === 'daily'
          ? [...weekdays].sort((a, b) => a - b)
          : period === 'weekly'
            ? [weeklyDay]
            : [],
      ...(period === 'monthly' ? { monthDay } : {}),
      dueTime,
      remindBefore,
      excludedUserIds,
      recipientIds,
      ccIds: recipientIds.length > 0 ? ccIds : [],
    };

    setSaving(true);
    try {
      if (template) {
        await api.updateReportTemplate(template.id, payload);
      } else {
        await api.createReportTemplate(roomId, payload);
      }
      void queryClient.invalidateQueries({ queryKey: queryKeys.reportTemplates(roomId) });
      antMessage.success(template ? 'Đã cập nhật mẫu báo cáo.' : 'Đã tạo mẫu báo cáo.');
      onClose();
    } catch (err) {
      antMessage.error(errorText(err, 'Không lưu được mẫu báo cáo.'));
    } finally {
      setSaving(false);
    }
  };

  const memberOptions = members.map((m) => ({
    value: m.id,
    label: m.displayName || m.nickname || m.name,
  }));
  const topicOptions = [
    { value: TOPIC_GENERAL_KEY, label: TOPIC_GENERAL_TITLE },
    ...(topicsError ? [] : topics).flatMap((topic) => topic.id === null ? [] : [{
      value: topic.id,
      label: topic.closedAt ? `${topic.title} (đã đóng)` : topic.title,
    }]),
  ];
  const selectedTopic = topicOptions.find((option) => option.value === (topicId ?? TOPIC_GENERAL_KEY));

  return (
    <Modal
      open={open}
      title={template ? 'Sửa mẫu báo cáo' : 'Tạo báo cáo định kỳ'}
      okText={template ? 'Lưu' : 'Tạo'}
      cancelText="Huỷ"
      confirmLoading={saving}
      onOk={() => void handleSave()}
      onCancel={onClose}
      destroyOnHidden
      width={600}
    >
      <div className="report-tpl-form">
        <div className="report-tpl-section">
          <label className="report-tpl-label">Tên báo cáo</label>
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={100}
            placeholder="Ví dụ: Báo cáo cuối ngày"
          />
        </div>

        {isForum && (
          <div className="report-tpl-section">
            <label className="report-tpl-label" htmlFor="report-template-topic">Chủ đề nhận báo cáo</label>
            <Select
              id="report-template-topic"
              value={selectedTopic?.value ?? null}
              options={topicOptions}
              placeholder="Chủ đề đã lưu"
              loading={topicsLoading}
              onChange={(value: string) => setTopicId(value === TOPIC_GENERAL_KEY ? null : value)}
              style={{ width: '100%' }}
            />
          </div>
        )}

        <div className="report-tpl-section">
          <div className="report-tpl-section-head">
            <label className="report-tpl-label">Câu hỏi ({fields.length}/20)</label>
            <Button
              size="small"
              icon={<PlusOutlined />}
              disabled={fields.length >= 20}
              onClick={addField}
            >
              Thêm câu hỏi
            </Button>
          </div>
          <div className="report-tpl-fields">
            {fields.map((field, index) => (
              <div key={field.id} className="report-tpl-field">
                <div className="report-tpl-field-row">
                  <Input
                    value={field.label}
                    onChange={(e) => updateField(index, { label: e.target.value })}
                    maxLength={200}
                    placeholder={`Câu hỏi ${index + 1}`}
                  />
                  <Select
                    value={field.type}
                    options={FIELD_TYPE_OPTIONS}
                    onChange={(value: ReportFieldType) => updateField(index, { type: value })}
                    style={{ width: 132, flexShrink: 0 }}
                  />
                </div>
                <div className="report-tpl-field-bar">
                  <Checkbox
                    checked={field.required}
                    onChange={(e) => updateField(index, { required: e.target.checked })}
                  >
                    Bắt buộc
                  </Checkbox>
                  <div className="report-tpl-field-actions">
                    <Button
                      type="text"
                      size="small"
                      icon={<ArrowUpOutlined />}
                      disabled={index === 0}
                      aria-label="Lên"
                      onClick={() => moveField(index, -1)}
                    />
                    <Button
                      type="text"
                      size="small"
                      icon={<ArrowDownOutlined />}
                      disabled={index === fields.length - 1}
                      aria-label="Xuống"
                      onClick={() => moveField(index, 1)}
                    />
                    <Button
                      type="text"
                      size="small"
                      danger
                      icon={<DeleteOutlined />}
                      aria-label="Xoá câu hỏi"
                      onClick={() => removeField(index)}
                    />
                  </div>
                </div>
                {isChoiceType(field.type) ? (
                  <div className="report-tpl-options">
                    {field.options.map((opt, optIdx) => (
                      <div key={optIdx} className="report-tpl-option-row">
                        <Input
                          size="small"
                          value={opt}
                          maxLength={100}
                          placeholder={`Lựa chọn ${optIdx + 1}`}
                          onChange={(e) => updateOption(index, optIdx, e.target.value)}
                        />
                        <Button
                          type="text"
                          size="small"
                          icon={<CloseOutlined />}
                          disabled={field.options.length <= 2}
                          aria-label="Xoá lựa chọn"
                          onClick={() => removeOption(index, optIdx)}
                        />
                      </div>
                    ))}
                    <Button
                      type="link"
                      size="small"
                      disabled={field.options.length >= 20}
                      onClick={() => addOption(index)}
                    >
                      + Thêm lựa chọn
                    </Button>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </div>

        <div className="report-tpl-section">
          <label className="report-tpl-label">Chu kỳ</label>
          <Segmented<ReportPeriod>
            options={REPORT_PERIOD_OPTIONS}
            value={period}
            disabled={Boolean(template)}
            onChange={(value) => setPeriod(value)}
          />
        </div>

        {period === 'daily' ? (
          <div className="report-tpl-section">
            <label className="report-tpl-label">Ngày nộp trong tuần</label>
            <Checkbox.Group
              options={WEEKDAY_OPTIONS}
              value={weekdays}
              onChange={(values) => setWeekdays(values as number[])}
            />
          </div>
        ) : period === 'weekly' ? (
          <div className="report-tpl-section">
            <label className="report-tpl-label">Hạn nộp vào</label>
            <Select
              value={weeklyDay}
              options={WEEKDAY_NAME_OPTIONS}
              onChange={(value: number) => setWeeklyDay(value)}
              style={{ width: '100%' }}
            />
          </div>
        ) : (
          <div className="report-tpl-section">
            <label className="report-tpl-label">Hạn nộp vào</label>
            <Select
              value={monthDay}
              options={MONTH_DAY_OPTIONS}
              onChange={(value: number) => setMonthDay(value)}
              style={{ width: '100%' }}
            />
            <small className="report-tpl-note">
              Tháng ít ngày hơn thì hạn là ngày cuối tháng
            </small>
          </div>
        )}

        <div className="report-tpl-schedule-grid">
          <div className="report-tpl-section">
            <label className="report-tpl-label">Giờ hạn (giờ VN)</label>
            <Select
              value={dueTime}
              options={TIME_OPTIONS}
              showSearch
              onChange={(value: string) => setDueTime(value)}
              style={{ width: '100%' }}
            />
          </div>
          <div className="report-tpl-section">
            <label className="report-tpl-label">Nhắc trước hạn</label>
            <Select
              value={remindBefore}
              options={REMIND_OPTIONS}
              onChange={(value: number) => setRemindBefore(value)}
              style={{ width: '100%' }}
            />
          </div>
        </div>

        <div className="report-tpl-section">
          <label className="report-tpl-label">Không cần nộp</label>
          <Select
            mode="multiple"
            allowClear
            value={excludedUserIds}
            options={memberOptions}
            optionFilterProp="label"
            placeholder="Chọn thành viên được miễn (tuỳ chọn)"
            onChange={(values: string[]) => setExcludedUserIds(values)}
            style={{ width: '100%' }}
          />
        </div>

        <div className="report-tpl-section">
          <label className="report-tpl-label">Người nhận báo cáo</label>
          <Select
            mode="multiple"
            allowClear
            value={recipientIds}
            options={memberOptions}
            optionFilterProp="label"
            maxCount={20}
            placeholder="Chọn người nhận (tuỳ chọn)"
            onChange={(values: string[]) => {
              setRecipientIds(values);
              // Bỏ hết người nhận thì bỏ luôn CC: BE không nhận CC khi không có người nhận
              if (values.length === 0) {
                setCcIds([]);
              }
            }}
            style={{ width: '100%' }}
          />
          <small className="report-tpl-note">
            Để trống: bài nộp hiện thành thẻ cho cả nhóm xem
          </small>
        </div>

        <div className="report-tpl-section">
          <label className="report-tpl-label">CC</label>
          <Select
            mode="multiple"
            allowClear
            value={ccIds}
            options={memberOptions}
            optionFilterProp="label"
            maxCount={20}
            disabled={recipientIds.length === 0}
            placeholder={
              recipientIds.length === 0 ? 'Chọn người nhận trước' : 'Chọn người được CC (tuỳ chọn)'
            }
            onChange={(values: string[]) => setCcIds(values)}
            style={{ width: '100%' }}
          />
        </div>
      </div>
    </Modal>
  );
}
