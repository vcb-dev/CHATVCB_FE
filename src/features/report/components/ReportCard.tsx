import { FormOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { useState, type SyntheticEvent } from 'react';
import { api } from '@/api/client';
import { queryKeys } from '@/api/queryKeys';
import { currentPeriodKey, dayMonth, formatAnswer, periodTitle } from '@/lib/reports';
import type { ChatMessage, MessageReport } from '@/types';
import { ReportSubmitModal } from './ReportSubmitModal';

function stop(event: SyntheticEvent) {
  event.stopPropagation();
}

export function ReportCard({ message, userId }: { message: ChatMessage; userId: string }) {
  const report = message.report as MessageReport;
  const [editing, setEditing] = useState(false);
  // Thẻ tạo trước khi có chu kỳ (bản lưu cũ trong máy) coi như báo cáo ngày
  const period = report.period ?? 'daily';
  const canQueryTemplate =
    message.userId === userId && report.date === currentPeriodKey(period);

  const { data: templates } = useQuery({
    queryKey: queryKeys.reportTemplates(message.roomId),
    queryFn: () => api.listReportTemplates(message.roomId),
    enabled: canQueryTemplate,
  });

  const editableTemplate = canQueryTemplate
    ? (templates?.find(
        (t) => t.id === report.templateId && t.today?.date === report.date,
      ) ?? null)
    : null;

  return (
    <div className="task-card report-card" onClick={stop}>
      <div className="task-card-head">
        <span className="task-card-kind report-card-kind">
          <FormOutlined /> {periodTitle(period, report.periodLabel || dayMonth(report.date))}
        </span>
        {report.late ? <span className="report-card-late">Trễ</span> : null}
      </div>
      <strong className="task-card-title">{report.title}</strong>
      <div className="report-card-answers">
        {report.answers.map((answer) => (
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
      {editableTemplate ? (
        <div className="task-card-actions">
          <Button size="small" onClick={() => setEditing(true)}>
            Sửa
          </Button>
        </div>
      ) : null}
      {editing && editableTemplate ? (
        // Portal của modal vẫn nổi bọt qua cây React: chặn lại để không mở menu chuột phải của tin
        <span onClick={stop} onContextMenu={stop}>
          <ReportSubmitModal
            open
            template={editableTemplate}
            onClose={() => setEditing(false)}
          />
        </span>
      ) : null}
    </div>
  );
}
