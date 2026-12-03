import { DeleteOutlined, EditOutlined, EyeInvisibleOutlined, MoreOutlined } from '@ant-design/icons';
import { useQueryClient } from '@tanstack/react-query';
import { Button, Dropdown, type MenuProps, Modal, message } from 'antd';
import { api } from '@/api/client';
import { queryKeys } from '@/api/queryKeys';
import { errorText } from '@/lib/errors';
import { NEWS_SOURCE_LABEL } from '@/lib/newsConstants';
import type { NewsFeedPost } from '@/types';
import { NewsSourceIcon } from './NewsSourceIcon';

export function NewsPostMenu(props: {
  post: NewsFeedPost;
  canPublish: boolean;
  canHideGithub: boolean;
  onEdit: (id: string) => void;
}) {
  const { post, canPublish, canHideGithub, onEdit } = props;
  const queryClient = useQueryClient();
  // Bài GitHub do BE tự đăng: sửa thì vô nghĩa, xóa thì 15 phút sau bị đăng lại, nên chỉ cho ẩn
  const isGithub = post.source?.kind === 'github';

  function confirmHide() {
    Modal.confirm({
      title: 'Ẩn bài này khỏi Bản tin?',
      okText: 'Ẩn',
      cancelText: 'Hủy',
      onOk: async () => {
        try {
          await api.hideNewsGithubPost(post.id);
          await queryClient.invalidateQueries({ queryKey: queryKeys.newsLibrary });
        } catch (err) {
          void message.error(errorText(err, 'Không thực hiện được.'));
        }
      },
    });
  }

  function confirmUnpublish() {
    Modal.confirm({
      title: 'Gỡ bài này về nháp?',
      okText: 'Gỡ',
      cancelText: 'Hủy',
      onOk: async () => {
        try {
          await api.unpublishNewsPost(post.id);
          await queryClient.invalidateQueries({ queryKey: queryKeys.newsLibrary });
        } catch (err) {
          void message.error(errorText(err, 'Không thực hiện được.'));
        }
      },
    });
  }

  function confirmDelete() {
    Modal.confirm({
      title: 'Xóa hẳn bài này?',
      okText: 'Xóa',
      okButtonProps: { danger: true },
      cancelText: 'Hủy',
      onOk: async () => {
        try {
          await api.deleteNewsPost(post.id);
          await queryClient.invalidateQueries({ queryKey: queryKeys.newsLibrary });
        } catch (err) {
          void message.error(errorText(err, 'Không thực hiện được.'));
        }
      },
    });
  }

  const items: MenuProps['items'] = [
    ...(post.source
      ? [
          {
            key: 'source',
            label: `Mở trên ${NEWS_SOURCE_LABEL[post.source.kind]}`,
            icon: <NewsSourceIcon kind={post.source.kind} />,
            onClick: () => window.open(post.source!.url, '_blank', 'noreferrer'),
          },
        ]
      : []),
    ...(isGithub && canHideGithub
      ? [
          {
            key: 'hide',
            label: 'Ẩn bài',
            icon: <EyeInvisibleOutlined />,
            onClick: confirmHide,
          },
        ]
      : []),
    ...(canPublish && !isGithub
      ? [
          {
            key: 'edit',
            label: 'Sửa',
            icon: <EditOutlined />,
            onClick: () => onEdit(post.id),
          },
          {
            key: 'unpublish',
            label: 'Gỡ về nháp',
            onClick: confirmUnpublish,
          },
          {
            key: 'delete',
            label: 'Xóa',
            danger: true,
            icon: <DeleteOutlined />,
            onClick: confirmDelete,
          },
        ]
      : []),
  ];

  if (items.length === 0) {
    return null;
  }

  return (
    <Dropdown menu={{ items }} trigger={['click']} placement="bottomRight">
      <Button
        type="text"
        shape="circle"
        icon={<MoreOutlined />}
        aria-label="Tùy chọn bài viết"
      />
    </Dropdown>
  );
}

