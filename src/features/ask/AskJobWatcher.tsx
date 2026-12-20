import { useEffect } from 'react';
import { useToast } from '@/ui/Toast';
import { play } from '@/audio/sound';
import { askJobTitle, onAskJobDone } from '@/fortune/askJobs';

/** 签写完 / 没写成时的全局提示：不管人在哪个页面 */
export function AskJobWatcher() {
  const toast = useToast();
  useEffect(
    () =>
      onAskJobDone((r) => {
        if (r.ok) {
          play('milestone');
          toast(`${askJobTitle(r.job)}写好了，在「帮 TA 看看」里`);
        } else if (!r.aborted) {
          toast(`${askJobTitle(r.job)}没写成：${r.message}`, 'error');
        }
      }),
    [toast],
  );
  return null;
}
