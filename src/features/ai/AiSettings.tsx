import { useState } from 'react';
import { updateSettings, useSettings } from '@/db/settings';
import { DEFAULT_MODEL, createClient, friendlyError, getApiKey, setApiKey } from '@/ai/client';
import { Panel } from '@/ui/Panel';
import { Button } from '@/ui/Button';
import { Field, Input } from '@/ui/Field';
import { useToast } from '@/ui/Toast';

export function AiSettings({ Toggle }: { Toggle: (p: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) => React.ReactElement }) {
  const settings = useSettings();
  const toast = useToast();
  const [key, setKey] = useState(getApiKey());
  const [show, setShow] = useState(false);
  const [testing, setTesting] = useState(false);

  const saveKey = () => {
    setApiKey(key);
    window.dispatchEvent(new Event('renqing:apikey'));
    toast(key.trim() ? '密钥已保存' : '密钥已清除');
  };

  const test = async () => {
    setApiKey(key);
    window.dispatchEvent(new Event('renqing:apikey'));
    setTesting(true);
    try {
      const client = await createClient();
      if (!client) {
        toast('先填密钥', 'error');
        return;
      }
      const r = await client.messages.create({ model: DEFAULT_MODEL, max_tokens: 32, messages: [{ role: 'user', content: '回复"你好"两个字' }] });
      const text = r.content.find((b) => b.type === 'text');
      toast(text ? '连上了，可以用了' : '连上了');
    } catch (e) {
      toast(friendlyError(e), 'error');
    } finally {
      setTesting(false);
    }
  };

  return (
    <Panel title="高级功能">
      <Toggle label="启用高级功能" hint="笔记整理、人物摘要、星婆婆的命书和求签。关掉也不影响其它功能" checked={settings.aiEnabled} onChange={(v) => updateSettings({ aiEnabled: v })} />
      {settings.aiEnabled && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <Field label="密钥" hint="只保存在这台设备上">
            <div style={{ display: 'flex', gap: 8 }}>
              <Input type={show ? 'text' : 'password'} value={key} onChange={(e) => setKey(e.target.value)} placeholder="粘贴密钥" autoComplete="off" />
              <Button variant="ghost" size="small" onClick={() => setShow((v) => !v)}>
                {show ? '隐藏' : '显示'}
              </Button>
            </div>
          </Field>
          <div style={{ display: 'flex', gap: 8 }}>
            <Button block variant="primary" onClick={saveKey}>
              保存密钥
            </Button>
            <Button block variant="ghost" disabled={testing} onClick={test}>
              {testing ? '测试中…' : '测试连接'}
            </Button>
          </div>
        </div>
      )}
    </Panel>
  );
}
