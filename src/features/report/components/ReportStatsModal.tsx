import { BellOutlined, DownloadOutlined } from '@ant-design/icons';
import { Button, DatePicker, Modal, message as antMessage } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { api } from '@/api/client';
import { queryKeys } from '@/api/queryKeys';
import { EmptyState } from '@/components/EmptyState';
import { LoadingState } from '@/components/LoadingState';
import { UserAvatar } from '@/components/UserAvatar';
import { saveFile } from '@/features/docs/utils/saveFile';
import { errorText } from '@/lib/errors';
import { REPORT_EXPORT_DEFAULT_DAYS, REPORT_EXPORT_MAX_DAYS } from '@/lib/reportConstants';
import { addDays, daysBetween, formatAnswer, periodTitle, vnTodayKey } from '@/lib/reports';
import type { ReportStats, ReportTemplateView } from '@/types';

type SubmittedItem = ReportStats['submitted'][number];

/**
 * Một dòng người đã nộp: có thẻ chat thì bấm để nhảy tới thẻ; không có thẻ (chế độ riêng tư)
 * mà đọc được bài thì bấm để mở/đóng câu trả lời ngay dưới dòng.
 */
function SubmittedRow({
  item,
  showLate,
  expanded,
  onToggle,
  onJump,
}: {
  item: SubmittedItem;
  showLate: boolean;
  expanded: boolean;
  onToggle: () => void;
  onJump: () => void;
}) {
  const head = (
    <>
      <UserAvatar size={28} src={item.avatarUrl} name={item.name} zoomable={false} />
      <span className="report-stats-name">{item.name}</span>
      {item.answers === null ? (
        <span className="report-stats-hidden">Chỉ người nhận xem được</span>
      ) : null}
      {showLate && item.late ? <span className="report-card-late">Trễ</span> : null}
    </>
  );
  if (item.messageId) {
    return (
      <button type="button" className="report-stats-row is-clickable" onClick={onJump}>
        {head}
      </button>
    );
  }
  if (!item.answers) {
    return <div className="report-stats-row">{head}</div>;
  }
  return (
    <div className="report-stats-item">
      <button
        type="button"
        className="report-stats-row is-clickable"
        aria-expanded={expanded}
        onClick={onToggle}
      >
        {head}
      </button>
      {expanded ? (
        <div className="report-card-answers report-stats-answers">
          {item.answers.map((answer) => (
            <div key={answer.fieldId} className="report-card-answer">
              <span className="report-card-label">{answer.label}</span>
              <span
                className={
                  answer.type === 'paragraph'
                    ? 'report-card-value is-paragraph'
                    : 'report-card-value'
                }
              >
                {formatAnswer(answer)}
              </span>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function ReportStatsModal({
  open,
  template,
  onClose,
  onJumpMessage,
}: {
  open: boolean;
  template: ReportTemplateView;
  onClose: () => void;
  onJumpMessage: (id: string, createdAt: string) => void;
}) {
  const [date, setDate] = useState('');
  const [reminding, setReminding] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportRange, setExportRange] = useState<[string, string] | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    if (open) {
      setDate('');
      setExpanded(new Set());
    }
  }, [open, template.id]);

  const toggleExpanded = (key: string) => {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const renderSubmitted = (item: SubmittedItem, group: 'all' | 'late') => (
    <SubmittedRow
      key={item.userId}
      item={item}
      showLate={group === 'all'}
      expanded={expanded.has(`${group}:${item.userId}`)}
      onToggle={() => toggleExpanded(`${group}:${item.userId}`)}
      onJump={() => {
        onJumpMessage(item.messageId!, item.submittedAt);
        onClose();
      }}
    />
  );

  const { data: stats, isPending, isError } = useQuery({
    queryKey: queryKeys.reportStats(template.id, date || 'today'),
    queryFn: () => api.getReportStats(template.id, date || undefined),
    enabled: open,
  });

  const lateItems = stats ? stats.submitted.filter((s) => s.late) : [];
  const isCurrentPeriod = Boolean(stats && template.today && stats.date === template.today.date);
  const canRemind =
    isCurrentPeriod && template.access.remind && (stats?.missing.length ?? 0) > 0;

  const handleExport = () => {
    const today = vnTodayKey();
    const [from, to] = exportRange ?? [addDays(today, 1 - REPORT_EXPORT_DEFAULT_DAYS), today];
    if (from > to || daysBetween(from, to) > REPORT_EXPORT_MAX_DAYS) {
      antMessage.error('Khoảng ngày không hợp lệ (tối đa 1 năm).');
      return;
    }
    setExportOpen(false);
    void saveFile({
      url: api.reportExportUrl(template.id, from, to),
      filename: `${template.title}.xlsx`,
    });
  };

  const handleRemind = async () => {
    setReminding(true);
    try {
      const { reminded } = await api.remindReport(template.id);
      antMessage.success(`Đã nhắc ${reminded} người.`);
    } catch (err) {
      antMessage.error(errorText(err, 'Không nhắc được.'));
    } finally {
      setReminding(false);
    }
  };
  const isMonthly = template.period === 'monthly';
  const placeholder =
    template.period === 'weekly'
      ? 'Tuần này'
      : isMonthly
        ? 'Tháng này'
        : `Hôm nay (${vnTodayKey()})`;

  return (
    <Modal
      open={open}
      onCancel={onClose}
      title={`Thống kê · ${template.title}`}
      footer={null}
      destroyOnHidden
      width={480}
    >
      <div className="report-stats-toolbar">
        <DatePicker
          key={`${template.id}-${open ? 'open' : 'closed'}`}
          picker={isMonthly ? 'month' : 'date'}
          format={isMonthly ? 'MM/YYYY' : 'YYYY-MM-DD'}
          placeholder={placeholder}
          allowClear
          onChange={(value) => {
            // Gửi một ngày bất kỳ trong kỳ; BE tự quy về kỳ chứa ngày đó
            setDate(value ? (isMonthly ? value.startOf('month') : value).format('YYYY-MM-DD') : '');
          }}
        />
        {stats ? (
          <span className="report-stats-period">
            {periodTitle(stats.period, stats.periodLabel)}
          </span>
        ) : null}
        {template.access.export ? (
          <Button
            size="small"
            icon={<DownloadOutlined />}
            className="report-stats-export"
            onClick={() => {
              setExportRange(null);
              setExportOpen(true);
            }}
          >
            Xuất Excel
          </Button>
        ) : null}
      </div>

      <Modal
        open={exportOpen}
        title="Xuất Excel"
        okText="Tải về"
        cancelText="Huỷ"
        onOk={handleExport}
        onCancel={() => setExportOpen(false)}
        destroyOnHidden
        width={400}
      >
        <DatePicker.RangePicker
          format="DD/MM/YYYY"
          placeholder={[
            `Từ ${addDays(vnTodayKey(), 1 - REPORT_EXPORT_DEFAULT_DAYS).split('-').reverse().join('/')}`,
            `Đến ${vnTodayKey().split('-').reverse().join('/')}`,
          ]}
          allowClear
          style={{ width: '100%' }}
          onChange={(values) => {
            const [start, end] = values ?? [];
            setExportRange(
              start && end ? [start.format('YYYY-MM-DD'), end.format('YYYY-MM-DD')] : null,
            );
          }}
        />
        <p className="report-tpl-note">Để trống: {REPORT_EXPORT_DEFAULT_DAYS} ngày gần nhất.</p>
      </Modal>

      {isPending ? (
        <LoadingState compact size="small" />
      ) : isError || !stats ? (
        <EmptyState compact title="Không tải được thống kê." />
      ) : !stats.isReportDay ? (
        <EmptyState
          compact
          title={
            template.period === 'daily' ? 'Không phải ngày báo cáo' : 'Kỳ này không tính báo cáo'
          }
        />
      ) : (
        <div className="report-stats-groups">
          <div className="report-stats-group">
            <div className="report-stats-group-head">
              <strong>Đã nộp</strong>
              <span>{stats.submitted.length}</span>
            </div>
            {stats.submitted.length > 0 ? (
              <div className="report-stats-list">
                {stats.submitted.map((item) => renderSubmitted(item, 'all'))}
              </div>
            ) : (
              <p className="report-stats-empty">Chưa có ai nộp</p>
            )}
          </div>

          <div className="report-stats-group">
            <div className="report-stats-group-head">
              <strong>Trễ</strong>
              <span>{lateItems.length}</span>
            </div>
            {lateItems.length > 0 ? (
              <div className="report-stats-list">
                {lateItems.map((item) => renderSubmitted(item, 'late'))}
              </div>
            ) : (
              <p className="report-stats-empty">Không có</p>
            )}
          </div>

          <div className="report-stats-group">
            <div className="report-stats-group-head">
              <strong>Chưa nộp</strong>
              <span>{stats.missing.length}</span>
            </div>
            {canRemind ? (
              <div className="report-stats-remind">
                <Button
                  size="small"
                  icon={<BellOutlined />}
                  loading={reminding}
                  onClick={() => void handleRemind()}
                >
                  Nhắc người chưa nộp
                </Button>
              </div>
            ) : null}
            {stats.missing.length > 0 ? (
              <div className="report-stats-list">
                {stats.missing.map((item) => (
                  <div key={item.userId} className="report-stats-row">
                    <UserAvatar
                      size={28}
                      src={item.avatarUrl}
                      name={item.name}
                      zoomable={false}
                    />
                    <span className="report-stats-name">{item.name}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="report-stats-empty">Không có</p>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
