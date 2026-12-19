import { useState, useEffect } from 'react';
import { getCurrentChapter } from '../lib/chapters';

function pad(n: number) {
  return String(n).padStart(2, '0');
}

export default function ChapterTimer() {
  const [timeLeft, setTimeLeft] = useState<{ days: number; hours: number; minutes: number; seconds: number } | null>(null);

  useEffect(() => {
    // Конец главы берём из src/lib/chapters.ts на каждом тике — при переходе
    // через границу таймер сам переключается на следующую главу.
    const tick = () => {
      const chapter = getCurrentChapter();
      const diff = chapter ? new Date(chapter.endDate).getTime() - Date.now() : 0;
      if (diff <= 0) {
        setTimeLeft({ days: 0, hours: 0, minutes: 0, seconds: 0 });
        return;
      }
      const remaining = Math.ceil(diff / 1000);
      const days = Math.floor(remaining / 86400);
      const hours = Math.floor(remaining / 3600) % 24;
      const minutes = Math.floor(remaining / 60) % 60;
      const seconds = remaining % 60;
      setTimeLeft({ days, hours, minutes, seconds });
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="gc-timer-row">
      <span className="gc-timer-label">До конца главы</span>
      <div className="gc-timer-digits">
        {timeLeft === null ? '···' :
          timeLeft.days + timeLeft.hours + timeLeft.minutes + timeLeft.seconds === 0 ? 'Глава завершена' :
          <>{timeLeft.days} д {pad(timeLeft.hours)}:{pad(timeLeft.minutes)}:{pad(timeLeft.seconds)}</>}
      </div>
    </div>
  );
}