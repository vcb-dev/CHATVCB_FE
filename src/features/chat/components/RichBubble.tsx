import { fileSrc } from '@/api/client';
import type { ChatMessage, Room } from '@/types';
import { CallCard } from './CallCard';
import { ContactCard } from './ContactCard';
import { LocationCard } from './LocationCard';
import { MeetingCard } from './MeetingCard';
import { RichText } from './RichText';
import { StickerImage } from './StickerImage';

/** Vẽ tin có cấu trúc (`message.rich`). Loại chưa biết thì hiện câu dự phòng BE đã lưu ở `content`. */
export function RichBubble(props: {
  message: ChatMessage;
  currentUserId: string;
  onViewProfile: (userId: string) => void;
  onOpenRoom: (room: Room) => void;
}) {
  const { message } = props;
  const rich = message.rich;
  if (!rich) {
    return null;
  }
  if (rich.type === 'sticker') {
    return <StickerImage id={rich.id} />;
  }
  if (rich.type === 'location') {
    return <LocationCard lat={rich.lat} lng={rich.lng} label={rich.label} />;
  }
  if (rich.type === 'card') {
    return (
      <ContactCard
        userId={rich.userId}
        currentUserId={props.currentUserId}
        onViewProfile={props.onViewProfile}
        onOpenRoom={props.onOpenRoom}
      />
    );
  }
  if (rich.type === 'meeting') {
    return <MeetingCard code={rich.code} title={rich.title} />;
  }
  if (rich.type === 'call') {
    return (
      <CallCard
        roomId={message.roomId}
        callId={rich.callId}
        mode={rich.mode}
        kind={rich.kind}
        status={rich.status}
        durationSec={rich.durationSec}
        mine={message.userId === props.currentUserId}
      />
    );
  }
  if (rich.type === 'noteReply') {
    const mine = message.userId === props.currentUserId;
    return (
      <div className="note-reply-msg">
        <div className="note-reply-quote">
          <span className="note-reply-quote-head">
            {mine ? 'Bạn đã trả lời một ghi chú' : 'Đã trả lời ghi chú của bạn'}
          </span>
          {rich.noteGifUrl ? <img src={fileSrc(rich.noteGifUrl)} alt="GIF" loading="lazy" /> : null}
          {rich.noteText ? <span className="note-reply-quote-text">{rich.noteText}</span> : null}
        </div>
        <RichText text={rich.reply} myHandle="" mentionsEnabled={false} />
      </div>
    );
  }
  return <p className="rich-fallback">{message.content}</p>;
}
